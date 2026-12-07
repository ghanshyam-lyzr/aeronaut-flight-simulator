// Run after check-ultralight.browser.js, five calls, to bound software-WebGL work per tool call.
async (page) => {
  const steps = await page.evaluate(() => window.__sovaTakeoffSteps ?? 0);
  if (steps >= 40) return await page.evaluate(() => sovaValidation.results.at(-1));
  if (steps === 0) { await page.keyboard.down('ShiftLeft'); await page.keyboard.down('KeyS'); }
  await page.evaluate(() => { for (let i = 0; i < 8; i++) __step(); window.__sovaTakeoffSteps = (window.__sovaTakeoffSteps ?? 0) + 8; });
  if (steps + 8 === 40) {
    await page.keyboard.up('KeyS'); await page.keyboard.up('ShiftLeft');
    return await page.evaluate(() => {
      const result = { check: 'ordinary keyboard takeoff from grass', state: aeronaut.getState(), aircraft: aeronaut.getAircraft(), text: structuredClone(__sovaText), errors: [...__sovaErrors] };
      if (result.errors.length || result.state.crashed || result.state.grounded || result.state.stalled || result.state.position[1] < 443) throw new Error(JSON.stringify(result));
      sovaValidation.results.push(result); return result;
    });
  }
  return await page.evaluate(() => ({ steps: __sovaTakeoffSteps, state: aeronaut.getState() }));
}
