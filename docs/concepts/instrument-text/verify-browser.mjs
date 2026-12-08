// Invoke verify(page) using a Playwright Page; save its returned JSON beside this file.
export async function verify(page, base='http://localhost:5173', directory='/workspace/repo/docs/concepts/instrument-text/screenshots') {
  const checks=[], layouts=[], errors=[];
  const check=(name,passed)=>checks.push({name,passed:!!passed});
  const onError=e=>errors.push(e.message); page.on('pageerror',onError);
  await page.addInitScript(()=>{
    window.textProposalEvidence={storageWrites:0,audioContexts:0};
    for(const name of ['setItem','removeItem','clear']) {const old=Storage.prototype[name]; Storage.prototype[name]=function(...args){window.textProposalEvidence.storageWrites++;return old.apply(this,args);};}
    if(window.AudioContext) window.AudioContext=new Proxy(window.AudioContext,{construct(target,args){window.textProposalEvidence.audioContexts++;return Reflect.construct(target,args);}});
  });
  const ready=()=>page.waitForFunction(()=>!!window.instrumentTextSample&&document.fonts.status==='loaded');
  const state=()=>page.evaluate(()=>window.instrumentTextSample());
  const storage=()=>page.evaluate(()=>JSON.stringify({local:{...localStorage},session:{...sessionStorage}}));
  await page.setViewportSize({width:1280,height:800});
  await page.goto(`${base}/docs/concepts/instrument-text/`,{waitUntil:'domcontentloaded'}); await ready();
  const before=await storage();
  check('Default text is initially selected', (await state()).size==='default');
  await page.locator('[value=default]').focus(); await page.keyboard.press('ArrowRight');
  check('Native arrow-key selection chooses Larger and retains radio focus', (await state()).size==='larger'&&await page.locator('[value=larger]').evaluate(e=>e===document.activeElement));
  await page.keyboard.press('Tab');
  check('Tab reaches fixture selector after the radio group', await page.locator('#fixture').evaluate(e=>e===document.activeElement));
  await page.locator('[data-target=heading]').focus(); await page.keyboard.press('Enter');
  check('Keyboard opens named heading dialog and focuses input',await page.getByRole('dialog',{name:'Sample heading target'}).isVisible()&&await page.locator('#target-input').evaluate(e=>e===document.activeElement));
  await page.locator('#target-input').fill('357'); await page.getByRole('button',{name:'Use sample target'}).click();
  check('Applying a sample target returns focus to its opener', (await state()).targets.heading===357&&await page.locator('[data-target=heading]').evaluate(e=>e===document.activeElement));
  await page.locator('[data-target=altitude]').click(); await page.locator('#target-input').fill('60001');
  check('Native altitude bound rejects a value above the sample maximum',await page.locator('#target-input').evaluate(e=>!e.checkValidity()));
  await page.locator('#target-input').fill('60000'); await page.getByRole('button',{name:'Use sample target'}).click();
  await page.locator('[data-target=heading]').click(); await page.locator('#target-input').fill('90'); await page.keyboard.press('Escape');
  check('Escape cancels without changing target and restores focus',(await state()).targets.heading===357&&await page.locator('[data-target=heading]').evaluate(e=>e===document.activeElement));
  await page.locator('#sample-power').focus(); await page.keyboard.press('ArrowRight');
  check('Native keyboard range updates the sample power output',(await state()).power===73&&await page.locator('#power-value').innerText()==='73');
  await page.locator('#sample-pause').click();
  const retained=await state();
  await page.locator('[value=default]').check(); await page.locator('[value=larger]').check();
  check('Text changes retain sample targets, pause state, fixture and power',JSON.stringify({...await state(),size:null})===JSON.stringify({...retained,size:null}));
  await page.locator('#fixture').selectOption('helicopter');
  check('Aircraft fixture uses Collective and retains independent targets',(await page.locator('#power-label').innerText())==='Collective'&&(await state()).targets.altitude===60000);
  await page.locator('#sample-pause').click();
  for(const [name,width,height] of [['desktop',1600,900],['laptop',1280,800],['phone',390,844],['small-phone',320,568],['zoom-layout-proxy',640,400],['landscape',844,390]]) {
    await page.setViewportSize({width,height});
    for(const fixture of ['jet','helicopter','stress']) {
      await page.locator('#fixture').selectOption(fixture);
      const numericSizes=[];
      for(const size of ['default','larger']) {
        await page.locator(`[value=${size}]`).check(); await page.evaluate(()=>scrollTo(0,0));
        const layout=await page.evaluate(()=>{
          const rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height};};
          const visible=e=>!!e.getBoundingClientRect().height&&getComputedStyle(e).visibility!=='hidden';
          const text=[];
          for(const el of document.querySelectorAll('.strip .label,.strip .support,.strip .unit,.strip .target,.reading>span:first-child')) {
            if(!visible(el)) continue;
            const range=document.createRange(); range.selectNodeContents(el);
            const bounds=el.closest('.instrument,.actions').getBoundingClientRect();
            const fragments=[...range.getClientRects()].filter(r=>r.width>0&&r.height>0);
            text.push({text:el.textContent,fontSize:getComputedStyle(el).fontSize,contained:fragments.every(r=>r.left>=bounds.left-1&&r.right<=bounds.right+1&&r.top>=bounds.top-2&&r.bottom<=bounds.bottom+2),scrollFits:el.scrollWidth<=el.clientWidth+1||getComputedStyle(el).display==='inline'});
          }
          return {width:innerWidth,height:innerHeight,scrollWidth:document.documentElement.scrollWidth,strip:rect(document.querySelector('.strip')),warning:rect(document.querySelector('.warning')),mission:rect(document.querySelector('.mission')),touch:rect(document.querySelector('.touch-area')),text,targets:[...document.querySelectorAll('.strip button,.strip input')].filter(visible).map(e=>({name:e.textContent||e.id,...rect(e)})),numericSizes:[...document.querySelectorAll('.reading')].filter(visible).map(e=>getComputedStyle(e).fontSize),supportSizes:[...document.querySelectorAll('.strip .label,.strip .unit,.strip .support,.strip .target')].filter(visible).map(e=>getComputedStyle(e).fontSize)};
        });
        layouts.push({name,fixture,size,...layout}); numericSizes.push(layout.numericSizes);
        const tag=`${name}/${fixture}/${size}`;
        check(`${tag}: labels, units, readings and targets fit without horizontal overflow`,layout.scrollWidth<=width&&layout.text.every(t=>t.contained&&t.scrollFits));
        check(`${tag}: warning and mission clear the strip, touch area has reserved gap`,layout.strip.y>=layout.warning.bottom+16&&layout.strip.y>=layout.mission.bottom+16&&(!layout.touch.height||layout.strip.y>=layout.touch.bottom+15));
        check(`${tag}: actions remain at least 44px high and contained`,layout.targets.every(t=>t.height>=44&&t.x>=layout.strip.x&&t.right<=layout.strip.right&&t.y>=layout.strip.y&&t.bottom<=layout.strip.bottom));
        check(`${tag}: supporting text uses the chosen size`,layout.supportSizes.every(s=>s===(size==='larger'?'14px':'11px')));
        if(fixture==='stress'&&size==='larger'&&['desktop','laptop','phone','zoom-layout-proxy'].includes(name)) await page.screenshot({path:`${directory}/larger-${name}.png`,fullPage:true});
        if(['laptop','phone'].includes(name)&&fixture==='jet') await page.screenshot({path:`${directory}/${size}-jet-${name}.png`,fullPage:true});
      }
      check(`${name}/${fixture}: numeric type sizes stay unchanged`,JSON.stringify(numericSizes[0])===JSON.stringify(numericSizes[1]));
    }
  }
  await page.setViewportSize({width:320,height:568}); await page.locator('[data-target=altitude]').focus(); await page.keyboard.press('Enter');
  check('Small phone can open the target dialog by keyboard',await page.getByRole('dialog',{name:'Sample altitude target'}).isVisible());
  await page.screenshot({path:`${directory}/target-small-phone.png`,fullPage:true});
  await page.locator('#target-input').fill('12500'); await page.getByRole('button',{name:'Use sample target'}).click();
  check('Small phone can apply a target and return to the strip',(await state()).targets.altitude===12500&&await page.locator('[data-target=altitude]').evaluate(e=>e===document.activeElement));
  await page.locator('#sample-pause').focus();
  check('Short-screen action is reachable by document scrolling',await page.locator('#sample-pause').evaluate(e=>{const r=e.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight;}));
  const accessibility=await page.locator('body').ariaSnapshot();
  check('Accessibility tree exposes text-size group, fixtures and sample scope',accessibility.includes('Instrument text')&&accessibility.includes('Larger')&&accessibility.includes('Frozen sample instruments')&&accessibility.includes('No flight controls'));
  await page.emulateMedia({reducedMotion:'reduce'});
  check('Reduced motion uses no animations',await page.evaluate(()=>document.getAnimations().length===0));
  const contrast=await page.evaluate(()=>{
    const luminance=c=>c.match(/[\d.]+/g).slice(0,3).map(Number).map(n=>{const v=n/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
    const color=t=>{const e=document.createElement('span');e.style.color=`var(${t})`;document.body.append(e);const c=getComputedStyle(e).color;e.remove();return c;};
    return [['--foreground','--surface'],['--muted','--surface'],['--muted','--background'],['--accent','--surface'],['--foreground','--danger']].map(([text,background])=>{const a=luminance(color(text)),b=luminance(color(background));return {text,background,ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05)};});
  });
  check('Sampled text and focus tokens meet 4.5:1 contrast',contrast.every(c=>c.ratio>=4.5));
  await page.reload({waitUntil:'domcontentloaded'}); await ready();
  check('Reload returns to Default without retaining sample targets',(await state()).size==='default'&&(await state()).targets.heading===null&&(await state()).targets.altitude===null);
  const isolation=await page.evaluate(()=>({...window.textProposalEvidence,simulatorLoaded:!!window.aeronaut,resources:performance.getEntriesByType('resource').filter(r=>/engine\.wasm|\/src\/main\.js/.test(r.name)).map(r=>r.name)}));
  check('No storage writes, audio contexts, simulator or WASM load',before===await storage()&&isolation.storageWrites===0&&isolation.audioContexts===0&&!isolation.simulatorLoaded&&isolation.resources.length===0);
  check('No page errors',errors.length===0);
  page.off('pageerror',onError); await page.emulateMedia({reducedMotion:'no-preference'});
  return {date:new Date().toISOString(),method:'Frozen DOM layout and native controls only. 640×400 is a CSS-space proxy for 200% zoom on a 1280×800 viewport; actual browser zoom, device scaling, live flight and reading benefit are untested.',checks,layouts,accessibility,contrast,isolation,errors,passed:checks.every(c=>c.passed)};
}
