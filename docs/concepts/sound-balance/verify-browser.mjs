// Invoke with a Playwright Page and persist the returned evidence beside this file.
export async function verify(page, base = 'http://localhost:5173', directory = '/workspace/repo/docs/concepts/sound-balance/screenshots') {
  const checks = [], layouts = [], errors = [];
  const check = (name, passed) => checks.push({ name, passed: !!passed });
  const onError = error => errors.push(error.message); page.on('pageerror', onError);
  await page.addInitScript(() => {
    window.soundProposalEvidence = { audioContexts: 0, storageWrites: 0 };
    for (const key of ['AudioContext', 'webkitAudioContext']) if (window[key]) {
      window[key] = new Proxy(window[key], { construct(target, args) { window.soundProposalEvidence.audioContexts++; return Reflect.construct(target, args); } });
    }
    for (const key of ['setItem', 'removeItem', 'clear']) {
      const original = Storage.prototype[key];
      Storage.prototype[key] = function(...args) { window.soundProposalEvidence.storageWrites++; return original.apply(this, args); };
    }
  });
  await page.bringToFront(); await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`${base}/docs/concepts/sound-balance/`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelector('#master-value')?.textContent === '100%' && document.fonts.status === 'loaded');
  const storage = () => page.evaluate(() => JSON.stringify({ local: { ...localStorage }, session: { ...sessionStorage } }));
  const before = await storage();
  check('Existing muted default is explicit and both settings start at 100%', !await page.getByRole('checkbox', { name: 'Flight sound' }).isChecked() && await page.locator('#continuous-value').innerText() === '100%' && await page.locator('#scope-title').innerText() === 'All sound off');
  check('One native control per setting with descriptions', await page.getByRole('slider', { name: 'Master volume' }).count() === 1 && await page.getByRole('slider', { name: 'Engine and wind' }).count() === 1 && (await page.locator('#continuous-help').innerText()).includes('Warning horns and touchdown'));
  await page.locator('#flight-sound').focus(); await page.keyboard.press('Space');
  check('Space enables sound and retains control focus', await page.locator('#flight-sound').isChecked() && await page.locator('#flight-sound').evaluate(el => el === document.activeElement));
  await page.keyboard.press('Tab');
  check('Tab reaches master before subordinate level', await page.locator('#master').evaluate(el => el === document.activeElement));
  await page.keyboard.press('ArrowLeft');
  check('Arrow key updates master setting and accessible value', await page.locator('#master-value').innerText() === '95%' && await page.locator('#master').getAttribute('aria-valuetext') === '95% setting');
  await page.keyboard.press('Home');
  check('Master zero clearly silences warning and continuous routes', await page.locator('#scope-title').innerText() === 'All sound silent' && (await page.locator('#continuous-scope').innerText()).includes('Master at 0%') && (await page.locator('#cues-scope').innerText()).includes('Master at 0%'));
  await page.screenshot({ path: `${directory}/master-zero-laptop.png`, fullPage: true });
  await page.keyboard.press('End'); await page.keyboard.press('Tab');
  check('Tab reaches Engine and wind next', await page.locator('#continuous').evaluate(el => el === document.activeElement));
  await page.keyboard.press('Home');
  check('Continuous zero leaves warnings following master', await page.locator('#scope-title').innerText() === 'Background sound off' && (await page.locator('#continuous-scope').innerText()).startsWith('Silent') && (await page.locator('#cues-scope').innerText()).startsWith('Follows master'));
  await page.screenshot({ path: `${directory}/background-off-laptop.png`, fullPage: true });
  const set = async (id, value) => page.locator(`#${id}`).evaluate((el, value) => { el.value = value; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }, value);
  await set('master', '75'); await set('continuous', '30');
  check('Editing sustained sound preserves the master value', await page.locator('#master-value').innerText() === '75%' && await page.locator('#continuous-value').innerText() === '30%');
  for (const [name, width, height] of [['desktop',1600,900], ['laptop',1280,800], ['phone',390,844]]) {
    await page.setViewportSize({ width, height }); await page.evaluate(() => scrollTo(0,0));
    const layout = await page.evaluate(() => ({ width: innerWidth, scrollWidth: document.documentElement.scrollWidth, targets: [...document.querySelectorAll('button,a,input[type=range],.toggle')].map(el => ({ label: el.id || el.textContent.trim(), height: el.getBoundingClientRect().height })) }));
    layouts.push({ name, ...layout });
    check(`${name}: no horizontal overflow`, layout.scrollWidth <= width);
    check(`${name}: interactive hit areas reach 44px`, layout.targets.every(t => t.height >= 44));
    await page.screenshot({ path: `${directory}/balance-${name}.png`, fullPage: true });
  }
  await page.locator('#flight-sound').uncheck();
  check('Mute retains the mix but describes every sound as silent', await page.locator('#master').inputValue() === '75' && await page.locator('#continuous').inputValue() === '30' && (await page.locator('#cues-scope').innerText()).includes('Silent') && (await page.locator('#continuous-scope').innerText()).includes('Silent'));
  await page.screenshot({ path: `${directory}/muted-phone.png`, fullPage: true });
  await set('continuous', '20'); await page.locator('#flight-sound').check();
  check('Levels can be prepared while muted and survive enabling sound', await page.locator('#continuous-value').innerText() === '20%' && await page.locator('#master-value').innerText() === '75%' && await page.locator('#scope-title').innerText() === 'Sound on');
  const accessibility = await page.locator('main').ariaSnapshot();
  check('Accessibility tree names ranges, values and visual-warning scope', accessibility.includes('slider "Master volume"') && accessibility.includes('slider "Engine and wind"') && accessibility.includes('20% setting') && accessibility.includes('Visual warnings stay visible'));
  await page.locator('#restore').focus(); await page.keyboard.press('Enter');
  check('Keyboard restore returns real muted defaults and retains focus', !await page.locator('#flight-sound').isChecked() && await page.locator('#master-value').innerText() === '100%' && await page.locator('#continuous-value').innerText() === '100%' && await page.locator('#restore').evaluate(el => el === document.activeElement));
  await page.setViewportSize({ width: 320, height: 568 });
  check('Small phone has no horizontal overflow', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.locator('#restore').scrollIntoViewIfNeeded();
  check('Small-phone restore is reachable by document scrolling', await page.locator('#restore').evaluate(el => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  check('Reduced motion has no animation and retains controls', await page.locator('#restore').isVisible() && await page.evaluate(() => document.getAnimations().length === 0));
  const contrast = await page.evaluate(() => {
    const lum = c => c.match(/[\d.]+/g).slice(0,3).map(Number).map(n => { const v=n/255; return v<=.04045?v/12.92:((v+.055)/1.055)**2.4; }).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
    const color = token => { const e=document.createElement('span'); e.style.color=`var(${token})`; document.body.append(e); const c=getComputedStyle(e).color; e.remove(); return c; };
    return [['--foreground','--background'],['--foreground','--surface'],['--muted','--surface'],['--muted','--background'],['--accent','--surface']].map(([text,background])=>{ const a=lum(color(text)),b=lum(color(background)); return {text,background,ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05)}; });
  });
  check('Sampled text and focus tokens meet 4.5:1', contrast.every(p => p.ratio >= 4.5));
  const isolation = await page.evaluate(() => ({ ...window.soundProposalEvidence, simulatorLoaded: !!window.aeronaut, resources: performance.getEntriesByType('resource').filter(e => /engine\.wasm|\/src\/main\.js/.test(e.name)).map(e => e.name) }));
  check('No storage changes, audio contexts, simulator or WASM loads', before === await storage() && isolation.storageWrites === 0 && isolation.audioContexts === 0 && !isolation.simulatorLoaded && isolation.resources.length === 0);
  check('No page errors', errors.length === 0);
  page.off('pageerror', onError); await page.emulateMedia({ reducedMotion: 'no-preference' });
  return { date: new Date().toISOString(), checks, layouts, accessibility, contrast, isolation, errors, passed: checks.every(c => c.passed) };
}
