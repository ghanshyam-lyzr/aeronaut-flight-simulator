// Invoke with a Playwright Page; save the returned report beside this file.
export async function verify(page, base = 'http://localhost:5173', directory = '/workspace/repo/docs/concepts/bounded-live-map/screenshots') {
  const checks = [], layouts = [], samples = [], errors = [];
  const check = (name, passed) => checks.push({ name, passed: !!passed });
  const onError = e => errors.push(e.message); page.on('pageerror',onError);
  await page.addInitScript(() => {
    window.mapProposalEvidence = { storageWrites: 0, audioContexts: 0 };
    for(const name of ['setItem','removeItem','clear']) {const old=Storage.prototype[name];Storage.prototype[name]=function(...args){window.mapProposalEvidence.storageWrites++;return old.apply(this,args);};}
    if(window.AudioContext) window.AudioContext=new Proxy(window.AudioContext,{construct(target,args){window.mapProposalEvidence.audioContexts++;return Reflect.construct(target,args);}});
  });
  const settled = () => page.waitForFunction(() => window.mapAreaSample && !window.mapAreaSample().refining);
  const sample = () => page.evaluate(() => window.mapAreaSample());
  const storage = () => page.evaluate(() => JSON.stringify({ local:{...localStorage},session:{...sessionStorage} }));
  await page.bringToFront(); await page.setViewportSize({width:1280,height:800});
  await page.goto(`${base}/docs/concepts/bounded-live-map/`,{waitUntil:'domcontentloaded'}); await settled();
  const before = await storage(), initial = await sample(); samples.push({name:'initial-compact',...initial});
  check('Starts compact and outside the chart', !initial.enlarged && !initial.chartOpen && await page.locator('#flight-status').innerText()==='Sample · Flying');
  check('Map provides destination and ground-motion text alternative', (await page.locator('#map-reading').innerText()).includes('QAAF') && (await page.locator('#map-reading').innerText()).includes('Track 360°') && (await page.locator('#canvas').getAttribute('aria-label')).includes('Alpine Field'));
  await page.screenshot({path:`${directory}/compact-laptop.png`,fullPage:true});
  await page.locator('#size').focus(); await page.keyboard.press('Enter'); await settled();
  const enlarged=await sample(); samples.push({name:'enlarged-laptop',...enlarged});
  check('Keyboard enlargement changes area without changing sample pause state', enlarged.enlarged && !enlarged.chartOpen && enlarged.width>initial.width && enlarged.height>initial.height && await page.locator('#flight-status').innerText()==='Sample · Flying');
  check('Size retains aircraft, destination, trail and selected framing', JSON.stringify(enlarged.aircraft)===JSON.stringify(initial.aircraft) && enlarged.destination===initial.destination && JSON.stringify(enlarged.trail)===JSON.stringify(initial.trail) && enlarged.framing.framing===initial.framing.framing);
  check('Size action remains focused and names its return effect', await page.locator('#size').evaluate(el=>el===document.activeElement) && await page.locator('#size').getAttribute('aria-label')==='Compact map' && await page.locator('#size').getAttribute('aria-pressed')==='true');
  await page.keyboard.press('Tab');
  check('Tab reaches native framing select after size', await page.locator('#framing').evaluate(el=>el===document.activeElement));
  await page.locator('#warning-toggle').check();
  for(const [name,width,height] of [['desktop',1600,900],['laptop',1280,800],['boundary',1200,768]]) {
    await page.setViewportSize({width,height}); await settled();
    const layout=await page.evaluate(()=>{ const r=s=>{const e=document.querySelector(s),b=e.getBoundingClientRect();return {x:b.x,y:b.y,right:b.right,bottom:b.bottom,width:b.width,height:b.height};};return {width:innerWidth,scrollWidth:document.documentElement.scrollWidth,map:r('#map'),instruments:r('.instruments'),warning:r('#warning'),environment:r('.environment'),mission:r('.mission'),targets:[...document.querySelectorAll('.review-tools a,.review-tools label,.map button,.map select')].map(e=>({label:e.id||e.textContent.trim(),height:e.getBoundingClientRect().height}))};});
    const disjoint=(a,b)=>a.right<=b.x||b.right<=a.x||a.bottom<=b.y||b.bottom<=a.y;
    layouts.push({name,...layout});
    check(`${name}: map clears sample warning, mission, weather and instruments`, ['warning','mission','environment','instruments'].every(key=>disjoint(layout.map,layout[key])));
    check(`${name}: no horizontal overflow and all control hit areas reach 44px`, layout.scrollWidth<=width && layout.targets.every(t=>t.height>=44));
    const s=await sample();
    check(`${name}: canvas backing store follows CSS dimensions`, s.backingWidth===Math.round(s.width*s.dpr) && s.backingHeight===Math.round(s.height*s.dpr) && s.dpr===1);
    if(name!=='boundary') await page.screenshot({path:`${directory}/enlarged-${name}.png`,fullPage:true});
  }
  for(const mode of ['route','follow','world']) {
    await page.locator('#framing').selectOption(mode); await settled();
    const a=await sample(); await page.locator('#size').click(); await settled(); await page.locator('#size').click(); await settled(); const b=await sample();
    check(`${mode}: repeated size changes retain the framing and destination`, b.framing.framing===mode && a.destination===b.destination && JSON.stringify(a.aircraft)===JSON.stringify(b.aircraft));
    if(mode==='follow') check('Aircraft framing retains requested zoom through size changes', a.framing.zoom===b.framing.zoom);
  }
  await page.locator('#zoom-in').click(); await settled();
  check('Existing zoom behavior switches to aircraft framing explicitly', await page.locator('#framing').inputValue()==='follow' && (await sample()).framing.framing==='follow');
  await page.locator('#framing').selectOption('route'); await settled();
  await page.locator('#chart-open').focus(); await page.keyboard.press('Enter'); await settled();
  samples.push({name:'sample-chart',...await sample()});
  check('Separate chart action opens a paused modal with focus inside', await page.getByRole('dialog',{name:'Navigation chart'}).isVisible() && (await sample()).chartOpen && await page.locator('#flight-status').innerText()==='Sample · Paused' && await page.locator('#chart-close').evaluate(el=>el===document.activeElement));
  await page.screenshot({path:`${directory}/chart-laptop.png`,fullPage:true});
  await page.keyboard.press('Escape'); await page.waitForFunction(()=>!window.mapAreaSample().chartOpen); await settled();
  check('Escape returns focus and restores the previous enlarged area', (await sample()).enlarged && await page.locator('#chart-open').evaluate(el=>el===document.activeElement) && await page.locator('#flight-status').innerText()==='Sample · Flying');
  await page.locator('#size').focus(); await page.setViewportSize({width:1280,height:720}); await settled();
  await page.waitForFunction(()=>!window.mapAreaSample().enlarged && document.querySelector('#size').getAttribute('aria-disabled')==='true');
  check('Short-height fallback compacts and preserves size-control focus', !(await sample()).enlarged && await page.locator('#size').getAttribute('aria-disabled')==='true' && await page.locator('#size').evaluate(el=>el===document.activeElement) && (await page.locator('#announcement').innerText()).includes('returned to compact'));
  await page.setViewportSize({width:1280,height:800}); await settled();
  await page.waitForFunction(()=>document.querySelector('#size').getAttribute('aria-disabled')==='false');
  check('Growing the viewport never automatically re-enlarges', !(await sample()).enlarged);
  for(const [name,width,height] of [['phone',390,844],['small-phone',320,568]]) {
    await page.setViewportSize({width,height}); await settled(); await page.evaluate(()=>scrollTo(0,0));
    await page.locator('#size').focus(); await page.keyboard.press('Enter');
    check(`${name}: enlargement stays unavailable with an explanation`, !(await sample()).enlarged && await page.locator('#size').getAttribute('aria-disabled')==='true' && (await page.locator('#size-note').innerText()).includes('Compact view fits'));
    check(`${name}: no horizontal overflow`, await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.locator('#chart-open').scrollIntoViewIfNeeded();
    check(`${name}: chart action remains reachable by document scrolling`, await page.locator('#chart-open').evaluate(el=>{const r=el.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight;}));
    if(name==='phone') await page.screenshot({path:`${directory}/compact-phone.png`,fullPage:true});
  }
  const accessibility=await page.locator('body').ariaSnapshot();
  check('Accessibility tree exposes size, scope, warning and readings', accessibility.includes('Enlarge map') && accessibility.includes('TERRAIN') && accessibility.includes('Frozen sample instruments') && accessibility.includes('Open chart · pauses flight'));
  await page.emulateMedia({reducedMotion:'reduce'});
  check('Reduced motion retains controls without animations', await page.locator('#size').isVisible() && await page.evaluate(()=>document.getAnimations().length===0));
  const contrast=await page.evaluate(()=>{const lum=c=>c.match(/[\d.]+/g).slice(0,3).map(Number).map(n=>{const v=n/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);const color=t=>{const e=document.createElement('span');e.style.color=`var(${t})`;document.body.append(e);const c=getComputedStyle(e).color;e.remove();return c;};return [['--foreground','--surface'],['--muted','--surface'],['--muted','--background'],['--foreground','--danger'],['--accent','--surface']].map(([text,background])=>{const a=lum(color(text)),b=lum(color(background));return {text,background,ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05)};});});
  check('Sampled text and focus tokens meet 4.5:1 contrast', contrast.every(c=>c.ratio>=4.5));
  const isolation=await page.evaluate(()=>({...window.mapProposalEvidence,simulatorLoaded:!!window.aeronaut,resources:performance.getEntriesByType('resource').filter(r=>/engine\.wasm|\/src\/main\.js/.test(r.name)).map(r=>r.name)}));
  check('No storage changes, audio context, simulator or WASM load', before===await storage() && isolation.storageWrites===0 && isolation.audioContexts===0 && !isolation.simulatorLoaded && isolation.resources.length===0);
  check('No page errors', errors.length===0);
  page.off('pageerror',onError); await page.emulateMedia({reducedMotion:'no-preference'});
  return {date:new Date().toISOString(),checks,layouts,samples,accessibility,contrast,isolation,errors,method:'Frozen low-quality 2D canvas layout sample. Backing dimensions are observations, not hardware performance or live-flight proof.',passed:checks.every(c=>c.passed)};
}
