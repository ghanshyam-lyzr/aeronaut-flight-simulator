// Run verify(page) with a Playwright Page while npm run dev serves the repository.
// No Playwright dependency is added to the product. See DESIGN.md for the MCP invocation.
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const directory = fileURLToPath(new URL('./', import.meta.url));

export async function verify(page, baseURL = 'http://localhost:5173') {
  const checks = [];
  const errors = [];
  const onError = error => errors.push(error.message);
  page.on('pageerror', onError);
  const check = (condition, name) => { if (!condition) throw new Error(name); checks.push(name); };
  const current = () => page.locator('#current-aircraft').innerText();
  const inspect = () => page.locator('#detail-name').innerText();
  const rows = () => page.locator('[data-aircraft]');
  const capture = name => page.screenshot({ path: `${directory}screenshots/${name}.png` });
  await mkdir(`${directory}screenshots`, { recursive: true });
  try {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`${baseURL}/docs/concepts/aircraft-finder/`, { waitUntil: 'networkidle' });
    const storage = await page.evaluate(() => JSON.stringify({ local: { ...localStorage }, session: { ...sessionStorage } }));
    check(await rows().count() === 21 && await current() === 'Vela J8', 'Full fleet and explicit current aircraft on entry');
    check(await page.locator('#switch-aircraft').isDisabled(), 'Current aircraft cannot be switched to again');
    await page.locator('#aircraft-search').fill('MÍRA t2');
    check(await rows().count() === 1 && await rows().first().getAttribute('data-aircraft') === 'trainer', 'Search handles multiple terms, case and diacritics');
    await page.locator('#aircraft-search').focus();
    await page.keyboard.press('Tab');
    check(await page.evaluate(() => document.activeElement.dataset.family) === 'all', 'Keyboard moves from search into family controls');
    await page.getByRole('button', { name: 'Jets', exact: true }).click();
    check(await rows().count() === 0 && await page.locator('#empty-state').isVisible(), 'Family and search combine into an honest empty state');
    check(await inspect() === 'Vela J8' && await current() === 'Vela J8', 'Filtering does not silently change inspection or current aircraft');
    await page.getByRole('button', { name: 'Show all aircraft', exact: true }).click();
    check(await rows().count() === 21 && await page.locator('#aircraft-search').evaluate(node => node === document.activeElement), 'Empty-state recovery resets filters and restores search focus');
    await page.getByRole('button', { name: 'Helicopters', exact: true }).click();
    check(await rows().count() === 3, 'Helicopter family includes all three rotorcraft');
    await page.locator('[data-aircraft=helicopter]').click();
    const metrics = await page.locator('.metrics').innerText();
    check(metrics.includes('58%') && metrics.includes('Fixed') && !metrics.includes('kt'), 'Helicopter details show hover collective and fixed gear, not an approach speed');
    await page.getByRole('button', { name: 'Jets', exact: true }).click();
    check(await rows().count() === 7, 'Jet family includes regional, cityliner and fighter types');
    await page.getByRole('button', { name: 'Propeller', exact: true }).click();
    check(await rows().count() === 11, 'Propeller family includes turboprops and the motorglider');
    const trainer = page.locator('[data-aircraft=trainer]');
    await trainer.focus(); await page.keyboard.press('Enter');
    check(await inspect() === 'Mira T2' && await current() === 'Vela J8', 'Keyboard inspection leaves current aircraft unchanged');
    check(await trainer.getAttribute('aria-pressed') === 'true' && await trainer.evaluate(node => node === document.activeElement), 'Inspection updates pressed semantics and preserves result focus');
    await page.getByRole('link', { name: 'Read details of inspected aircraft' }).click();
    check(await page.locator('#aircraft-details').evaluate(node => node === document.activeElement), 'Read-details link moves focus past results');
    await page.locator('#switch-aircraft').focus(); await page.keyboard.press('Enter');
    check(await page.locator('#switch-dialog').isVisible() && await page.evaluate(() => document.activeElement.value) === 'cancel', 'Switch opens a native modal with cancel focused');
    check((await page.locator('#confirm-description').innerText()).includes('flight will be saved'), 'Confirmation names the flight-reset consequence');
    await page.keyboard.press('Tab');
    check(await page.evaluate(() => document.activeElement.id) === 'confirm-switch', 'Confirmation action is keyboard reachable');
    await page.keyboard.press('Escape');
    check(!await page.locator('#switch-dialog').isVisible() && await current() === 'Vela J8', 'Escape cancels without switching');
    check(await page.locator('#switch-aircraft').evaluate(node => node === document.activeElement), 'Cancelled switch returns focus to its trigger');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab'); await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.getElementById('current-aircraft').textContent === 'Mira T2');
    check(await current() === 'Mira T2' && await page.locator('#switch-aircraft').isDisabled(), 'Confirmed keyboard switch updates only the page-local current aircraft');
    check(await page.locator('#aircraft-details').evaluate(node => node === document.activeElement), 'Confirmed switch moves focus to details rather than a disabled trigger');
    await page.locator('#aircraft-search').fill('<img src=x onerror=alert(1)>');
    check(await rows().count() === 0 && await page.locator('#aircraft-list img').count() === 0, 'Search text remains data and empty results retain the inspected aircraft');
    await page.getByRole('button', { name: 'Clear filters', exact: true }).click();
    check(await current() === 'Mira T2' && await inspect() === 'Mira T2', 'Clearing filters retains confirmed current and inspected aircraft');
    check(storage === await page.evaluate(() => JSON.stringify({ local: { ...localStorage }, session: { ...sessionStorage } })), 'Prototype interactions do not write localStorage or sessionStorage');
    check(await page.evaluate(() => !('aeronaut' in window)), 'Prototype does not load the live simulator runtime');
    await page.getByRole('button', { name: 'Helicopters', exact: true }).click();
    await page.locator('[data-aircraft=tandem]').click();
    check((await page.locator('.metrics').innerText()).includes('66%'), 'Long helicopter guidance uses fleet-derived tuning');
    // Reset only this page's mock current aircraft so captures show inspection before switching.
    await page.reload({ waitUntil: 'networkidle' });
    const contrast = await page.evaluate(() => {
      const luminance = rgb => rgb.map(v => { const c = v / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }).reduce((n, c, i) => n + c * [.2126, .7152, .0722][i], 0);
      const color = token => { const probe = document.createElement('span'); probe.style.color = `var(${token})`; document.body.append(probe); const rgb = getComputedStyle(probe).color.match(/[\d.]+/g).slice(0, 3).map(Number); probe.remove(); return luminance(rgb); };
      return [['--foreground', '--background'], ['--muted', '--surface'], ['--accent', '--selection'], ['--accent-ink', '--accent']].map(([text, background]) => { const a = color(text), b = color(background); return { text, background, ratio: (Math.max(a, b) + .05) / (Math.min(a, b) + .05) }; });
    });
    check(contrast.every(pair => pair.ratio >= 4.5), 'Primary, muted, selected and button text token pairs meet 4.5:1 contrast');
    const layouts = [];
    for (const [width, height, name] of [[1600, 900, 'desktop'], [1280, 800, 'laptop'], [390, 844, 'phone']]) {
      await page.setViewportSize({ width, height });
      await page.getByRole('button', { name: 'Propeller', exact: true }).click();
      await page.locator('[data-aircraft=trainer]').click();
      await page.evaluate(() => scrollTo(0, 0));
      const dimensions = await page.evaluate(() => ({ width: innerWidth, scrollWidth: document.documentElement.scrollWidth }));
      check(dimensions.scrollWidth === width, `No horizontal overflow at ${width} × ${height}`);
      const search = await page.locator('#aircraft-search').boundingBox();
      check(search.y + search.height < height, `Search visible on entry at ${width} × ${height}`);
      if (width > 700) {
        const button = await page.locator('#switch-aircraft').boundingBox();
        check(button.y + button.height <= height, `Switch action fits first screen at ${width} × ${height}`);
      }
      await capture(`finder-${name}`);
      layouts.push(dimensions);
    }
    await page.getByRole('link', { name: 'Read details of inspected aircraft' }).click();
    await capture('finder-phone-details');
    await page.getByRole('button', { name: 'Helicopters', exact: true }).click();
    await page.locator('[data-aircraft=tandem]').click();
    await page.locator('#switch-aircraft').click();
    const modal = await page.locator('#switch-dialog').boundingBox();
    check(modal.x >= 0 && modal.x + modal.width <= 390 && modal.y >= 0 && modal.y + modal.height <= 844, 'Phone confirmation fits the viewport with long aircraft name');
    await capture('finder-phone-confirmation');
    await page.keyboard.press('Escape');
    await page.setViewportSize({ width: 390, height: 500 });
    await page.locator('#switch-aircraft').click();
    const confirm = await page.locator('#confirm-switch').boundingBox();
    check(confirm.y >= 0 && confirm.y + confirm.height <= 500, 'Confirmation remains reachable in a short phone viewport');
    await page.keyboard.press('Escape');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('#aircraft-search').fill('no-such-aircraft');
    await page.evaluate(() => scrollTo(0, 0));
    await capture('finder-phone-empty');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    check(await page.locator('#switch-aircraft').evaluate(node => getComputedStyle(node).transitionDuration) === '0s', 'Reduced-motion preference removes control transitions');
    check(errors.length === 0, 'No browser page errors during concept checks');
    const result = { time: new Date().toISOString(), checks, passed: checks.length, layouts, contrast, pageErrors: errors,
      limitations: ['Page-local switching only; no flight or activity integration.', 'Screen reader and physical touch device not available.', 'Baseline scenery draws suppressed after headless SwiftShader stalls; concept checked without WebGL.'] };
    await writeFile(`${directory}validation.json`, JSON.stringify(result, null, 2) + '\n');
    return result;
  } finally { page.off('pageerror', onError); }
}
