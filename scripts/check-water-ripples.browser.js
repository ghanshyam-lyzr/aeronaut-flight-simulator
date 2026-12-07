// Run with browser MCP browser_run_code_unsafe's filename argument against port 5173.
// Optional page.__waterOptions selects quality/weather/view/viewport, label and
// worldUrl (a Vite-served copy of another revision's world.js for matched captures).
// Continuous animation is suspended only in this isolated validation context.
async (page) => {
  const options = {quality:'low',weather:'clear',view:'chase',width:1280,height:800,label:'water',...page.__waterOptions};
  const {quality,weather,view,width,height,label,worldUrl}=options;
  const context=await page.context().browser().newContext({viewport:{width,height},deviceScaleFactor:1});
  await context.addInitScript(({quality,weather,view})=>{
    localStorage.setItem('aeronaut-settings',JSON.stringify({version:2,quality,weather,camera:view,aircraft:'trainer'}));
    window.__realNow=performance.now.bind(performance);
    performance.now=()=>1000;
    window.requestAnimationFrame=()=>0;
  },{quality,weather,view});
  if(worldUrl)await context.route('**/src/world.js*',async route=>{
    const response=await route.fetch({url:worldUrl});await route.fulfill({response});
  });
  await context.route('**/src/main.js*',async route=>{
    const response=await route.fetch(),source=await response.text();
    const probe='window.__waterProbe={renderer,scene,camera,world,flight};window.aeronaut={';
    if(!source.includes('window.aeronaut={'))throw new Error('Missing app diagnostics insertion point');
    await route.fulfill({response,body:source.replace('window.aeronaut={',probe)});
  });
  const p=await context.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  try {
    await p.goto('http://localhost:5173',{waitUntil:'domcontentloaded'});
    await p.waitForFunction(()=>!!window.aeronaut,null,{timeout:90000,polling:100});
    const state=await p.evaluate(()=>{
      performance.now=__realNow;
      aeronaut.setPaused(true);
      document.getElementById('pause-overlay').hidden=true; // Expose the water in the reference image.
      const {renderer,scene,camera,world,flight}=__waterProbe;
      world.update(0,1,flight.state.position);renderer.render(scene,camera);
      return {flight:aeronaut.getState(),camera:{position:camera.position.toArray(),quaternion:camera.quaternion.toArray(),fov:camera.fov},size:renderer.getDrawingBufferSize({set(x,y){this.x=x;this.y=y;return this;},floor(){this.x=Math.floor(this.x);this.y=Math.floor(this.y);return this;}})};
    });
    const screenshot=`/tmp/forge-browser/${label}-${quality}-${weather}-${view}-${width}.png`;
    await p.screenshot({path:screenshot,animations:'disabled',timeout:60000});
    const motion=[];
    for(const time of options.times??[]) {
      await p.evaluate(time=>{const {world,flight,renderer,scene,camera}=__waterProbe;world.update(0,time,flight.state.position);renderer.render(scene,camera);},time);
      const path=screenshot.replace('.png',`-time-${time}.png`);
      await p.screenshot({path,animations:'disabled',timeout:60000});motion.push({time,path});
    }
    if(errors.length)throw new Error(JSON.stringify({errors}));
    if(options.measure===false)return {options,state,screenshot,motion,errors};
    await p.evaluate(()=>{const {world,flight}=__waterProbe;world.update(0,1,flight.state.position);});
    const measurement=await p.evaluate(()=>{
      const {renderer,scene,camera}=__waterProbe,gl=renderer.getContext(),pixel=new Uint8Array(4);
      // A readback forces Chromium to complete GPU work; finish alone can leave
      // misleadingly short command-submission timings on software WebGL.
      const sync=()=>gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
      for(let i=0;i<2;i++){renderer.render(scene,camera);sync();}
      const samples=[];
      for(let i=0;i<5;i++){const start=performance.now();renderer.render(scene,camera);sync();samples.push(performance.now()-start);}
      const sorted=[...samples].sort((a,b)=>a-b);
      const debug=gl.getExtension('WEBGL_debug_renderer_info');
      return {samples,medianMs:sorted[2],render:{...renderer.info.render},resources:{...renderer.info.memory,programs:renderer.info.programs.length},glError:gl.getError(),gpu:gl.getParameter(debug?debug.UNMASKED_RENDERER_WEBGL:gl.RENDERER)};
    });
    if(errors.length||measurement.glError)throw new Error(JSON.stringify({errors,glError:measurement.glError}));
    return {options,state,screenshot,motion,...measurement,errors};
  } finally {await context.close();}
}
