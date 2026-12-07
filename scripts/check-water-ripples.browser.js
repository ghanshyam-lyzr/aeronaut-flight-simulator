// Run with browser MCP browser_run_code_unsafe's filename argument against port 5173.
// Optional page.__waterOptions selects quality/weather/view/viewport, label and
// worldUrl (a Vite-served copy of another revision's world.js for matched captures).
// captureBaseline retains its actual shader on page; compareBaseline alternates
// that shader with the candidate in one renderer. temporal is restricted to the
// documented default low/chase camera, where its water-only crop is valid.
// Continuous animation is suspended only in this isolated validation context.
async (page) => {
  const options = {quality:'low',weather:'clear',view:'chase',width:1280,height:800,label:'water',...page.__waterOptions};
  const {quality,weather,view,width,height,label,worldUrl}=options;
  if(options.temporal&&!(quality==='low'&&weather==='clear'&&view==='chase'&&width===1280&&height===800))throw new Error('Temporal crop requires low/clear/chase at 1280x800');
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
    if(options.captureBaseline)page.__waterBaselineShader=await p.evaluate(()=>{
      let lake;__waterProbe.scene.traverse(o=>{if(o.material?.uniforms?.waterColor)lake=o;});
      if(!lake)throw new Error('Water mesh missing');return lake.material.fragmentShader;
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
    if(options.compareBaseline){
      if(!page.__waterBaselineShader)throw new Error('Capture the actual baseline shader first');
      const comparison=await p.evaluate(async ({baselineShader,measureTemporal})=>{
        const {renderer,scene,camera,world,flight}=__waterProbe,gl=renderer.getContext(),pixel=new Uint8Array(4);
        world.update(0,1,flight.state.position);
        let lake;scene.traverse(o=>{if(o.material?.uniforms?.waterColor)lake=o;});
        if(!lake)throw new Error('Water mesh missing');
        const after=lake.material,before=after.clone();before.fragmentShader=baselineShader;
        if(before.fragmentShader===after.fragmentShader)throw new Error('Baseline and candidate shaders are identical');
        const hash=async source=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(source))),n=>n.toString(16).padStart(2,'0')).join('');
        const shaders={before:await hash(before.fragmentShader),after:await hash(after.fragmentShader)};
        const sync=()=>gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
        const samples=[],temporal={};
        try{
          for(const material of [before,after]){lake.material=material;for(let i=0;i<3;i++){renderer.render(scene,camera);sync();}}
          // ABBA blocks balance order and keep the camera, uniforms, world and
          // all non-water resources in the very same browser/renderer context.
          for(let block=0;block<5;block++)for(const variant of ['before','after','after','before']){
            lake.material=variant==='before'?before:after;
            const start=performance.now();renderer.render(scene,camera);sync();
            samples.push({block,variant,ms:performance.now()-start,render:{...renderer.info.render},resources:{...renderer.info.memory,programs:renderer.info.programs.length},glError:gl.getError()});
          }
          // Foreground water, clear of the aircraft, shore and HUD in the
          // default low/chase 1280x800 case. Fixed 30 Hz world-time increments
          // measure temporal contrast only, not actual frame pacing.
          if(measureTemporal){
            const roi={x:Math.floor(gl.drawingBufferWidth*.27),y:Math.floor(gl.drawingBufferHeight*.24),width:Math.floor(gl.drawingBufferWidth*.17),height:Math.floor(gl.drawingBufferHeight*.09)};
            temporal.roi=roi;temporal.times=[1,1+1/30,1+2/30,1+3/30];
            for(const variant of ['before','after']){
              lake.material=variant==='before'?before:after;
              let previous;const deltas=[];
              for(const time of temporal.times){
                __waterProbe.world.update(0,time,__waterProbe.flight.state.position);renderer.render(scene,camera);
                const pixels=new Uint8Array(roi.width*roi.height*4);gl.readPixels(roi.x,roi.y,roi.width,roi.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
                if(previous){let sum=0;for(let i=0;i<pixels.length;i++)if(i%4!==3)sum+=Math.abs(pixels[i]-previous[i]);deltas.push(sum/(roi.width*roi.height*3));}
                previous=pixels;
              }
              temporal[variant]={meanAbsoluteRGBChanges:deltas};
            }
          }
        }finally{lake.material=after;before.dispose();}
        const debug=gl.getExtension('WEBGL_debug_renderer_info');
        return {shaders,samples,temporal,glError:gl.getError(),gpu:gl.getParameter(debug?debug.UNMASKED_RENDERER_WEBGL:gl.RENDERER)};
      },{baselineShader:page.__waterBaselineShader,measureTemporal:!!options.temporal});
      if(errors.length||comparison.glError||comparison.samples.some(s=>s.glError))throw new Error('Paired render comparison produced GL/browser errors');
      return {options,state,screenshot,motion,comparison,errors};
    }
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
