// Invoke verify(page) with a Playwright Page and save its returned JSON.
export async function verify(page, base='http://localhost:5173', directory='/workspace/repo/docs/concepts/mouse-response/screenshots') {
  const checks=[], layouts=[], errors=[];
  const check=(name,passed)=>checks.push({name,passed:!!passed});
  const onError=e=>errors.push(e.message); page.on('pageerror',onError);
  await page.addInitScript(()=>{
    window.mouseProposalEvidence={storageWrites:0,audioContexts:0};
    for(const name of ['setItem','removeItem','clear']) {
      const old=Storage.prototype[name]; Storage.prototype[name]=function(...args){window.mouseProposalEvidence.storageWrites++;return old.apply(this,args);};
    }
    if(window.AudioContext) window.AudioContext=new Proxy(window.AudioContext,{construct(target,args){window.mouseProposalEvidence.audioContexts++;return Reflect.construct(target,args);}});
  });
  const ready=()=>page.waitForFunction(()=>!!window.mouseResponseSample&&document.fonts.status==='loaded');
  const state=()=>page.evaluate(()=>window.mouseResponseSample());
  const storage=()=>page.evaluate(()=>JSON.stringify({local:{...localStorage},session:{...sessionStorage}}));
  const centred=s=>!s.dragging&&s.input===0&&s.target===0;
  const setSlider=async value=>{await page.locator('#position').evaluate((e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));},value);};
  await page.setViewportSize({width:1280,height:800});
  await page.goto(`${base}/docs/concepts/mouse-response/`,{waitUntil:'domcontentloaded'}); await ready();
  const before=await storage();
  check('Starts at Default and centre',centred(await state())&&(await state()).mode==='default');
  await page.locator('[value=default]').focus(); await page.keyboard.press('ArrowRight');
  check('Native radio arrow selects Fine centre and retains focus',(await state()).mode==='fine'&&await page.locator('[value=fine]').evaluate(e=>e===document.activeElement));
  await page.keyboard.press('Tab');
  check('Tab reaches Reset after the radio group',await page.locator('#reset').evaluate(e=>e===document.activeElement));
  await page.keyboard.press('Tab');
  check('Next Tab reaches the labelled position range',await page.locator('#position').evaluate(e=>e===document.activeElement));
  await page.keyboard.press('End');
  check('Keyboard End reaches full target',(await state()).input===1&&(await state()).target===1);
  await page.keyboard.press('Home');
  check('Keyboard Home reaches full left target',(await state()).input===-1&&(await state()).target===-1);
  await page.keyboard.press('ArrowRight');
  check('Native range arrow moves one percent',(await state()).input===-.99&&Math.abs((await state()).target+.9801)<1e-12);
  await setSlider(50);
  check('Half-travel Fine centre reads +50% position and +25% target',await page.locator('#position-value').innerText()==='+50%'&&await page.locator('#target-value').innerText()==='+25%');
  await page.locator('[value=default]').check();
  check('Changing mapping centres the held comparison and announces it',centred(await state())&&(await page.locator('#announcement').innerText()).includes('Default selected. Preview centred.'));
  await setSlider(50);
  check('Default half travel reads the same target',await page.locator('#target-value').innerText()==='+50%');
  await page.locator('#reset').focus(); await page.keyboard.press('Enter');
  check('Keyboard Reset returns to Default/centre and retains button focus',centred(await state())&&(await state()).mode==='default'&&await page.locator('#reset').evaluate(e=>e===document.activeElement));
  const startDrag=async()=>{
    await page.locator('#rail').scrollIntoViewIfNeeded();
    await page.locator('#rail').evaluate(e=>e.addEventListener('pointerdown',event=>{window.lastProposalPointer=event.pointerId;},{once:true}));
    const r=await page.locator('#rail').boundingBox();
    await page.mouse.move(r.x+r.width*.65,r.y+r.height*.5); await page.mouse.down();
    // Process the pending capture on a subsequent real pointer event before
    // testing loss; releasing pending capture alone produces no loss event.
    await page.mouse.move(r.x+r.width*.65+1,r.y+r.height*.5);
    return r;
  };
  let r=await startDrag();
  check('Actual primary mouse drag captures and maps about the rail centre',(await state()).dragging&&Math.abs((await state()).input-.5)<.01&&await page.locator('#rail').evaluate(e=>e.hasPointerCapture(window.lastProposalPointer)));
  await page.mouse.move(r.x+r.width+15,r.y+r.height*.5);
  check('Captured drag beyond the rail clamps to full target',(await state()).dragging&&(await state()).target===1);
  await page.mouse.up();
  check('Actual release outside the rail clears target and capture',centred(await state())&&!await page.locator('#rail').evaluate(e=>e.hasPointerCapture(window.lastProposalPointer)));
  await startDrag();
  await page.locator('#rail').evaluate(e=>e.dispatchEvent(new PointerEvent('pointercancel',{pointerId:window.lastProposalPointer,pointerType:'mouse',isPrimary:true})));
  check('Injected pointercancel clears an actual active drag',centred(await state())); await page.mouse.up();
  r=await startDrag();
  await page.locator('#rail').evaluate(e=>e.releasePointerCapture(window.lastProposalPointer)); await page.mouse.move(r.x+r.width*.6,r.y+r.height*.5);
  check('Actual lost capture clears target',centred(await state())); await page.mouse.up();
  await startDrag(); await page.evaluate(()=>dispatchEvent(new Event('blur')));
  check('Injected blur clears an actual active drag',centred(await state())); await page.mouse.up();
  await startDrag();
  await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));delete document.hidden;});
  check('Injected hidden-document event clears an actual active drag',centred(await state())); await page.mouse.up();
  await startDrag(); await page.setViewportSize({width:1279,height:800});
  await page.waitForFunction(()=>!window.mouseResponseSample().dragging);
  check('Real viewport resize clears active drag',centred(await state())); await page.mouse.up();
  await startDrag(); await page.locator('[value=default]').focus(); await page.keyboard.press('ArrowRight');
  check('Native mode change clears active drag and capture',centred(await state())&&(await state()).mode==='fine'&&!await page.locator('#rail').evaluate(e=>e.hasPointerCapture(window.lastProposalPointer))); await page.mouse.up();
  await page.locator('#reset').click();
  r=await page.locator('#rail').boundingBox(); await page.mouse.click(r.x+r.width*.65,r.y+r.height*.5,{button:'right'});
  check('Secondary mouse button does not begin a drag',centred(await state())); await page.keyboard.press('Escape');
  // Injected touch event tests only the type guard, not native mobile scrolling.
  await page.locator('#rail').dispatchEvent('pointerdown',{pointerId:9,pointerType:'touch',button:0,isPrimary:true});
  check('Injected touch is ignored by the mouse/pen rail',centred(await state()));
  for(const [name,width,height] of [['desktop',1600,900],['laptop',1280,800],['phone',390,844],['small-phone',320,568],['landscape',844,390],['zoom-layout-proxy',640,400]]) {
    await page.setViewportSize({width,height});
    for(const mode of ['default','fine']) {
      await page.locator(`[value=${mode}]`).check(); await setSlider(50); await page.evaluate(()=>scrollTo(0,0));
      const layout=await page.evaluate(()=>{
        const rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height};};
        const text=[...document.querySelectorAll('main p,main h1,main h2,main h3,legend,.choice strong,.choice span span,.readouts span,output,.scale span,.slider-control label,main button')].map(e=>{
          const range=document.createRange();range.selectNodeContents(e);const panel=e.closest('.panel')||document.querySelector('main'),r=panel.getBoundingClientRect();
          return {text:e.textContent,contained:[...range.getClientRects()].filter(t=>t.width&&t.height).every(t=>t.left>=r.left-1&&t.right<=r.right+1),fontSize:getComputedStyle(e).fontSize};
        });
        return {width:innerWidth,height:innerHeight,scrollWidth:document.documentElement.scrollWidth,text,settings:rect(document.querySelector('.settings')),preview:rect(document.querySelector('.preview')),targets:[...document.querySelectorAll('a,button,.choice,#position')].map(e=>({name:e.textContent.trim()||e.id,...rect(e)}))};
      });
      layouts.push({name,mode,...layout});
      check(`${name}/${mode}: no horizontal overflow or panel text clipping`,layout.scrollWidth<=width&&layout.text.every(e=>e.contained));
      check(`${name}/${mode}: native controls and links have 44px targets`,layout.targets.every(e=>e.height>=44&&e.width>=44&&e.x>=0&&e.right<=width));
      check(`${name}/${mode}: settings and preview follow responsive reading order`,width<=760?layout.preview.y>=layout.settings.bottom:layout.preview.x>=layout.settings.right);
      if(['desktop','laptop','phone'].includes(name)) await page.screenshot({path:`${directory}/${name}-${mode}.png`,fullPage:true});
    }
  }
  await page.setViewportSize({width:390,height:844}); await page.locator('#position').focus();
  check('Phone keyboard can scroll the range into view',await page.locator('#position').evaluate(e=>{const r=e.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight;}));
  check('Changing pointer readouts are not live-announced',await page.locator('output').evaluateAll(es=>es.every(e=>e.getAttribute('aria-live')==='off')));
  const accessibility=await page.locator('body').ariaSnapshot();
  check('Accessibility tree exposes response choice, named outputs and scope',accessibility.includes('Position response')&&accessibility.includes('Fine centre')&&accessibility.includes('Mouse position')&&accessibility.includes('Stick target')&&accessibility.includes('No flight controls'));
  await page.emulateMedia({reducedMotion:'reduce'});
  check('No animations, including reduced-motion mode',await page.evaluate(()=>document.getAnimations().length===0));
  const contrast=await page.evaluate(()=>{
    const lum=hex=>{const rgb=hex.match(/\w\w/g).map(n=>parseInt(n,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return rgb.reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);};
    return [['text/panel','f0f0e7','202627',4.5],['muted/panel','b1b9bb','202627',4.5],['muted/review','b1b9bb','282f30',4.5],['muted/selected','b1b9bb','2b3427',4.5],['lime/panel','d0f65a','202627',4.5],['rail boundary','677374','202627',3],['button boundary','758181','202627',3]].map(([name,a,b,minimum])=>({name,ratio:(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05),minimum}));
  });
  check('Sampled text and essential control boundaries meet contrast minimums',contrast.every(c=>c.ratio>=c.minimum));
  await page.reload({waitUntil:'domcontentloaded'}); await ready();
  check('Reload returns to Default/centre',centred(await state())&&(await state()).mode==='default');
  const isolation=await page.evaluate(()=>({...window.mouseProposalEvidence,simulatorLoaded:!!window.aeronaut,resources:performance.getEntriesByType('resource').filter(r=>/engine\.wasm|\/src\/(main|controls|settings)\.js/.test(r.name)).map(r=>r.name)}));
  check('No storage writes, audio contexts or simulator resources',before===await storage()&&isolation.storageWrites===0&&isolation.audioContexts===0&&!isolation.simulatorLoaded&&isolation.resources.length===0);
  check('No page errors',errors.length===0);
  page.off('pageerror',onError); await page.emulateMedia({reducedMotion:'no-preference'});
  return {date:new Date().toISOString(),method:'Chromium native mouse capture, keyboard and CSS layouts. Pointercancel, blur, hidden-document and touch-type checks inject events and do not prove operating-system/device behavior. 640×400 is a CSS-space proxy for 200% zoom, not browser zoom. No pilot study, pen hardware or real touch scrolling.',checks,layouts,accessibility,contrast,isolation,errors,passed:checks.every(c=>c.passed)};
}
