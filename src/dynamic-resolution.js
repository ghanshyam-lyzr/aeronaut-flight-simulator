// Dynamic resolution: when the frames take longer than the quality's budget, the
// world is drawn at fewer pixels (a lower pixel ratio, scaled up by the browser),
// and when there is room again it climbs back to the quality's own sharpness.
// The pixel count goes with the square of the scale, and the GPU's per-pixel work
// (terrain textures, volumetric clouds, water) with it, so a step of 10% in scale
// takes about a fifth off a fill-bound frame.
//
// A frame cannot be timed faster than the display shows it (requestAnimationFrame
// waits for vsync), so the way back up is a probe: after a stretch on budget it
// tries a step sharper, and if that misses the budget it steps back and waits
// longer before trying again.

export const DYNAMIC_RESOLUTION = Object.freeze({
  // Frame budget (ms): 60 fps on Balanced and High, 30 on Performance.
  budget: Object.freeze({ high: 1000 / 60, medium: 1000 / 60, low: 1000 / 30 }),
  min: .55,            // lowest scale of the quality's own pixel ratio
  down: .1,            // a step down
  up: .05,             // a probe up
  settle: 1.5,         // seconds of frames between decisions
  over: 1.15,          // average frame time over budget × this steps down
  calm: 4,             // seconds on budget before probing up; doubles after each failed probe, up to 60
});

/**
 * `renderer` gets setPixelRatio(base × scale). `enabled: false` keeps the scale at 1
 * (software renderers, where every frame is slow, and test captures).
 */
export function createDynamicResolution(renderer, { enabled = true } = {}) {
  const D = DYNAMIC_RESOLUTION;
  let base = 1, quality = 'high', scale = 1, sum = 0, count = 0, elapsed = 0, onBudget = 0, calm = D.calm, probed = false;
  const apply = () => renderer.setPixelRatio(base * scale);
  return {
    /** The quality's own pixel ratio; the scale starts again from full sharpness. */
    setBase(ratio, value = quality) { base = ratio; quality = value; scale = 1; calm = D.calm; probed = false; sum = count = elapsed = onBudget = 0; apply(); },
    /**
     * One drawn frame `ms` after the previous one, while flying. Long gaps (a pause, a
     * hidden tab, a one-off stall) are ignored. True when the resolution changed.
     */
    frame(ms) {
      if (!enabled || !(ms > 0) || ms > 250) return false;
      sum += ms; count++; elapsed += ms / 1000;
      if (elapsed < D.settle) return false;
      const average = sum / count, budget = D.budget[quality] ?? D.budget.high;
      sum = count = elapsed = 0;
      let next = scale;
      if (average > budget * D.over) {
        // Over budget: a step down, or after a failed probe back to where it held, and a longer wait before the next.
        next = Math.max(D.min, Math.round((scale - (probed ? D.up : D.down)) * 100) / 100);
        if (probed) calm = Math.min(60, calm * 2);
        probed = false; onBudget = 0;
      } else {
        probed = false;
        if (scale < 1 && (onBudget += D.settle) >= calm) { next = Math.min(1, Math.round((scale + D.up) * 100) / 100); probed = true; onBudget = 0; }
      }
      if (next === scale) return false;
      scale = next; apply();
      return true;
    },
    get scale() { return scale; },
    get enabled() { return enabled; },
  };
}

/** True for software WebGL (SwiftShader, llvmpipe), where every frame is slow and the resolution stays put. */
export function softwareRenderer(renderer) {
  try {
    const gl = renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    return /swiftshader|llvmpipe|software|basic render/i.test(name);
  } catch { return false; }
}
