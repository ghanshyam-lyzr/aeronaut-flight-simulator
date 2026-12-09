// The navigation map's canvas: cached terrain tiles from the world's own height
// function, airports with their runways, named places, the route to the
// destination, the flight trail and the aircraft. The arithmetic lives in
// navigation.js; this file only draws. One tile cache serves every map.
import { WORLD } from './regions.js';
import { chartRoads } from './world.js';
import { VORS, NDBS, ILS_APPROACHES, ILS, NM, airwayLegs, courseText } from './navaids.js';
import { mapAirports, mapPlaces, mapSymbols, cableHazards, runwayBoxes, airportLabelOffsets, chartRails, RAIL_SPAN, SYMBOL_KINDS, SYMBOL_SPAN, CABLE_SPAN, frameView, placeLabels, edgePointer, scaleBar, tileLevel, tilesFor, parentTile, rasterTile, TILE_PIXELS, ZOOM_SPANS } from './navigation.js';

// ---- Tile cache ---------------------------------------------------------------

const KEEP = 700;              // Tiles kept (32 px each: about 3 MB of canvas).
class TileCache {
  constructor() { this.tiles = new Map(); this.heightAt = null; }
  get(key) { const c = this.tiles.get(key); if (c) { this.tiles.delete(key); this.tiles.set(key, c); } return c; }
  build(t) {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = TILE_PIXELS;
    canvas.getContext('2d').putImageData(new ImageData(rasterTile(t, this.heightAt), TILE_PIXELS), 0, 0);
    this.tiles.set(t.key, canvas);
    // Forget the least recently drawn tiles, but never the coarse levels every view falls back on.
    for (const key of this.tiles.keys()) { if (this.tiles.size <= KEEP) break; if (Number(key[0]) > 2) this.tiles.delete(key); }
    return canvas;
  }
}
const cache = new TileCache();

// ---- Drawing ------------------------------------------------------------------

const token = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const widths = new Map();
function textWidth(ctx, text) {
  const key = `${ctx.font}|${text}`;
  if (!widths.has(key)) widths.set(key, ctx.measureText(text).width);
  return widths.get(key);
}

/**
 * A map on a canvas. `options.heightAt` is the world's height function;
 * `options.compact` marks the small in-flight map (identifiers only, fewer
 * places, room kept for the north arrow).
 */

const CABLE_RED = 'hsl(4 78% 62%)', ROAD_SPAN = 60000;
// Radio aids in the colours aeronautical charts give them: VORs and airways in
// blue, NDBs in magenta, the ILS feathers in pale ivory.
const VOR_BLUE = 'hsl(204 82% 72%)', AIRWAY = 'hsl(204 60% 72% / .5)', NDB_MAGENTA = 'hsl(316 62% 72%)', FEATHER = 'hsl(60 9% 96% / .8)';
// The compass rose round each VOR is drawn 5 NM in radius, between these sizes in pixels.
const ROSE = Object.freeze({ radius: 5 * NM, min: 30, max: 96 });

/** A VOR/DME: a hexagon with a centre dot in a square. */
function drawVor(ctx, x, y) {
  ctx.save(); ctx.translate(x, y); ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.rect(-6.5, -6.5, 13, 13);
  for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; i ? ctx.lineTo(Math.cos(a) * 5, Math.sin(a) * 5) : ctx.moveTo(5, 0); }
  ctx.closePath();
  ctx.strokeStyle = 'hsl(210 8% 9% / .8)'; ctx.lineWidth = 3.4; ctx.stroke();
  ctx.strokeStyle = VOR_BLUE; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = VOR_BLUE; ctx.beginPath(); ctx.arc(0, 0, 1.6, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

/** A compass rose of `r` px, north up: a tick every 10° (5° when large), longer every 30°, cardinal figures. */
function drawRose(ctx, x, y, r) {
  ctx.save(); ctx.translate(x, y);
  ctx.strokeStyle = 'hsl(204 82% 72% / .55)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
  const step = r > 60 ? 5 : 10;
  ctx.beginPath();
  for (let d = 0; d < 360; d += step) {
    const a = d * Math.PI / 180, len = d % 30 === 0 ? 7 : d % 10 === 0 ? 4.5 : 2.5, sx = Math.sin(a), cy = -Math.cos(a);
    ctx.moveTo(sx * r, cy * r); ctx.lineTo(sx * (r - len), cy * (r - len));
  }
  ctx.stroke();
  // North: an arrowhead on the rim; the other cardinals as charts number them.
  ctx.fillStyle = 'hsl(204 82% 72% / .8)';
  ctx.beginPath(); ctx.moveTo(0, -r - 6); ctx.lineTo(3.5, -r + 1); ctx.lineTo(-3.5, -r + 1); ctx.closePath(); ctx.fill();
  if (r >= 44) {
    ctx.font = `500 10px 'Barlow Condensed', sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const [d, t] of [[90, '9'], [180, '18'], [270, '27']]) { const a = d * Math.PI / 180; ctx.fillText(t, Math.sin(a) * (r - 13), -Math.cos(a) * (r - 13)); }
  }
  ctx.restore();
}

/** An NDB: a centre dot in rings of stipple, in magenta. */
function drawNdb(ctx, x, y) {
  ctx.save(); ctx.translate(x, y); ctx.fillStyle = NDB_MAGENTA;
  ctx.beginPath(); ctx.arc(0, 0, 2.2, 0, Math.PI * 2); ctx.fill();
  for (const [r, n] of [[4.6, 10], [7.2, 16]]) for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2; ctx.beginPath(); ctx.arc(Math.cos(a) * r, Math.sin(a) * r, .85, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

/** A localizer feather: from the threshold out along the approach, split down its course, one half shaded. */
function drawFeather(ctx, t, f) {
  const dx = f[0] - t[0], dy = f[1] - t[1], len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len, w = Math.min(8, Math.max(3.5, len * .07));
  // The feather's tail is notched a little, as charts draw it.
  const tail = [f[0] - ux * w * .9, f[1] - uy * w * .9], left = [f[0] - uy * w, f[1] + ux * w], right = [f[0] + uy * w, f[1] - ux * w];
  ctx.save(); ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(...t); ctx.lineTo(...left); ctx.lineTo(...tail); ctx.lineTo(...right); ctx.closePath();
  ctx.strokeStyle = 'hsl(210 8% 9% / .7)'; ctx.lineWidth = 3; ctx.stroke();
  ctx.strokeStyle = FEATHER; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(...t); ctx.lineTo(...left); ctx.lineTo(...tail); ctx.closePath(); ctx.fillStyle = 'hsl(60 9% 96% / .5)'; ctx.fill();
  ctx.restore();
}

/** A landmark's chart symbol, about 11 px across, centred on (x, y). */
function drawSymbol(ctx, kind, x, y) {
  ctx.save(); ctx.translate(x, y); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.beginPath();
  if (kind === 'lighthouse') {
    // A star with a flash: the chart sign for a light.
    for (let i = 0; i < 10; i++) { const r = i % 2 ? 2 : 5.2, a = i * Math.PI / 5 - Math.PI / 2; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    ctx.closePath();
    ctx.fillStyle = 'hsl(48 96% 64%)';
  } else if (kind === 'tower') {
    // A ruined keep: a tall block with a broken top.
    ctx.moveTo(-3, 5); ctx.lineTo(-3, -4); ctx.lineTo(-1, -5.5); ctx.lineTo(.5, -3); ctx.lineTo(3, -4.5); ctx.lineTo(3, 5); ctx.closePath();
    ctx.fillStyle = 'hsl(30 18% 70%)';
  } else if (kind === 'observatory') {
    // A dome on a base.
    ctx.moveTo(-5, 4.5); ctx.lineTo(-5, 1.5); ctx.lineTo(-4, 1.5); ctx.arc(0, 1.5, 4, Math.PI, 0); ctx.lineTo(5, 1.5); ctx.lineTo(5, 4.5); ctx.closePath();
    ctx.fillStyle = 'hsl(200 15% 88%)';
  } else if (kind === 'abbey') {
    // A cross, as charts mark a church or monastery.
    ctx.moveTo(-1.4, -5.5); ctx.lineTo(1.4, -5.5); ctx.lineTo(1.4, -2.6); ctx.lineTo(4.2, -2.6); ctx.lineTo(4.2, .2); ctx.lineTo(1.4, .2); ctx.lineTo(1.4, 5.5);
    ctx.lineTo(-1.4, 5.5); ctx.lineTo(-1.4, .2); ctx.lineTo(-4.2, .2); ctx.lineTo(-4.2, -2.6); ctx.lineTo(-1.4, -2.6); ctx.closePath();
    ctx.fillStyle = 'hsl(36 40% 86%)';
  } else if (kind === 'castle') {
    // A keep with three merlons.
    ctx.moveTo(-5, 4.5); ctx.lineTo(-5, -4.5); ctx.lineTo(-3, -4.5); ctx.lineTo(-3, -2.5); ctx.lineTo(-1, -2.5); ctx.lineTo(-1, -4.5); ctx.lineTo(1, -4.5);
    ctx.lineTo(1, -2.5); ctx.lineTo(3, -2.5); ctx.lineTo(3, -4.5); ctx.lineTo(5, -4.5); ctx.lineTo(5, 4.5); ctx.closePath();
    ctx.fillStyle = 'hsl(30 30% 78%)';
  } else {
    // An anchor: ring, shank and arms.
    ctx.arc(0, -3.6, 1.6, 0, Math.PI * 2); ctx.moveTo(0, -2); ctx.lineTo(0, 4.6); ctx.moveTo(-2.6, -.6); ctx.lineTo(2.6, -.6);
    ctx.moveTo(-4.4, 1.6); ctx.quadraticCurveTo(-3.6, 4.8, 0, 4.8); ctx.quadraticCurveTo(3.6, 4.8, 4.4, 1.6);
    ctx.strokeStyle = 'hsl(210 8% 9% / .75)'; ctx.lineWidth = 3.4; ctx.stroke();
    ctx.strokeStyle = 'hsl(199 70% 74%)'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.restore();
    return;
  }
  ctx.strokeStyle = 'hsl(210 8% 9% / .75)'; ctx.lineWidth = 1.6; ctx.stroke(); ctx.fill();
  ctx.restore();
}

export class NavigationMap {
  constructor(canvas, { heightAt, compact = false, quality = 'high' }) {
    cache.heightAt = heightAt;
    this.canvas = canvas; this.ctx = canvas.getContext('2d'); this.compact = compact; this.view = null; this.pending = 0;
    this.places = mapPlaces(); this.symbols = mapSymbols(); this.cables = cableHazards(); this.roads = chartRoads(); this.rails = chartRails();
    this.colors = { accent: token('--accent'), ink: token('--background'), ivory: token('--foreground'), muted: token('--muted') };
    // The canvas's CSS size as the browser reports it after each layout. The HUD
    // has just rewritten its readouts when the map draws, so reading clientWidth
    // there forced a whole-page layout in the middle of every UI update.
    this.laidOut = null;
    if (typeof ResizeObserver === 'function') new ResizeObserver(([entry]) => { this.laidOut = entry.contentRect; }).observe(canvas);
    this.setQuality(quality);
  }

  setQuality(quality) { this.quality = quality; this.width = 0; }

  // Matches the backing store to the canvas's CSS size; true when it is laid out.
  fit() {
    // Until the first report, or while the map is hidden (just shown again), ask the canvas itself.
    const box = this.laidOut?.width && this.laidOut.height ? this.laidOut : { width: this.canvas.clientWidth, height: this.canvas.clientHeight };
    const w = Math.round(box.width), h = Math.round(box.height);
    if (!w || !h) return false;
    const dpr = Math.min(devicePixelRatio || 1, this.quality === 'low' ? 1 : 2);
    if (w !== this.width || h !== this.height || dpr !== this.dpr) {
      Object.assign(this, { width: w, height: h, dpr });
      this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr);
    }
    return true;
  }

  /**
   * Draw. `scene` = { framing (navigation state, updated in place), aircraft
   * { x, z, heading }, destination (navigationDestination) or null, trail [{x, z}],
   * budget (ms of terrain sampling allowed this call) }. Returns the view drawn.
   */
  draw({ framing, aircraft, destination, trail = [], budget, replay = null, mission = null }) {
    if (!this.fit()) return null;
    const { ctx, width, height, compact, colors } = this, low = this.quality === 'low';
    const view = this.view = frameView(framing, width, height, aircraft, destination, compact ? 20 : 34);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = colors.ink; ctx.fillRect(0, 0, width, height);
    // The chart samples a little coarser than its pixels; low quality samples a quarter as much again.
    this.drawTerrain(view, budget ?? (low ? 3 : 6), (compact ? 1 : 1.5) * (low ? 2 : 1));

    // The world's edge, where the terrain ends.
    const [ex0, ez0] = view.project(WORLD.minX, WORLD.minZ), [ex1, ez1] = view.project(WORLD.maxX, WORLD.maxZ);
    ctx.strokeStyle = 'hsl(60 9% 96% / .18)'; ctx.lineWidth = 1; ctx.strokeRect(ex0 + .5, ez0 + .5, ex1 - ex0 - 1, ez1 - ez0 - 1);

    const plane = view.project(aircraft.x, aircraft.z), reserved = [];
    if (compact) reserved.push({ x: width - 34, y: 0, w: 34, h: 40 });
    const scale = scaleBar(view.mpp, compact ? 56 : 90);
    ctx.font = `500 11px 'DM Sans', sans-serif`;
    const scaleBox = { x: width - 10 - Math.max(scale.px, textWidth(ctx, scale.label)), y: height - 26, w: Math.max(scale.px, textWidth(ctx, scale.label)) + 10, h: 26 };
    reserved.push(scaleBox, { x: plane[0] - 11, y: plane[1] - 11, w: 22, h: 22 });

    // Route: a quiet line from the aircraft to the destination, and the
    // destination runway's extended centreline toward its threshold.
    if (destination) {
      const d = view.project(destination.x, destination.z);
      ctx.save(); ctx.setLineDash([2, 4]); ctx.lineWidth = 1.25; ctx.strokeStyle = 'hsl(60 9% 96% / .55)';
      ctx.beginPath(); ctx.moveTo(...plane); ctx.lineTo(...d); ctx.stroke();
      if (destination.threshold) {
        const t = view.project(destination.threshold.x, destination.threshold.z), out = 3000;
        const o = view.project(destination.threshold.x - Math.sin(destination.heading) * out, destination.threshold.z + Math.cos(destination.heading) * out);
        ctx.setLineDash([5, 4]); ctx.strokeStyle = 'hsl(77 88% 67% / .45)'; ctx.beginPath(); ctx.moveTo(...o); ctx.lineTo(...t); ctx.stroke();
      }
      ctx.restore();
    }

    // A past flight from the flight log, when one is being shown: dotted ivory, a muted start and an end dot in its
    // outcome's tone (replay = { points: [[x, z]], color }).
    if (replay?.points?.length >= 2) {
      const pts = replay.points.map(([x, z]) => view.project(x, z));
      ctx.save(); ctx.strokeStyle = 'hsl(60 9% 96% / .78)'; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.setLineDash([1, 5]);
      ctx.beginPath(); pts.forEach((q, i) => i ? ctx.lineTo(...q) : ctx.moveTo(...q)); ctx.stroke(); ctx.setLineDash([]);
      const dot = (q, r, fill) => { ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(q[0], q[1], r, 0, Math.PI * 2); ctx.fill(); };
      dot(pts[0], 3.5, colors.muted ?? 'hsl(210 5% 68%)'); dot(pts[pts.length - 1], 4.5, replay.color ?? 'hsl(60 9% 96%)');
      ctx.restore();
    }

    // Flight trail since the last start, as before: dashed chartreuse.
    ctx.save(); ctx.strokeStyle = 'hsl(77 88% 67% / .6)'; ctx.lineWidth = 1.5; ctx.setLineDash([5, 5]); ctx.beginPath();
    const stride = low && trail.length > 600 ? 2 : 1;
    trail.forEach((p, i) => { if (i % stride && i !== trail.length - 1) return; const q = view.project(p.x, p.z); i ? ctx.lineTo(...q) : ctx.moveTo(...q); });
    if (trail.length) ctx.lineTo(...plane);
    ctx.stroke(); ctx.restore();

    // Roads, thin and pale, and their bridges drawn bold with a tick at each end,
    // from ROAD_SPAN in (half that on the minimap); only runs in view are traced.
    const labels = [], span = view.mpp * Math.min(width, height);
    if (span <= (compact ? ROAD_SPAN / 2 : ROAD_SPAN)) {
      const { x: x0, z: z0 } = view.unproject(-10, -10), { x: x1, z: z1 } = view.unproject(width + 10, height + 10);
      const seen = r => r.maxX >= Math.min(x0, x1) && r.minX <= Math.max(x0, x1) && r.maxZ >= Math.min(z0, z1) && r.minZ <= Math.max(z0, z1);
      const trace = r => { ctx.beginPath(); r.points.forEach(([x, z], i) => { const q = view.project(x, z); i ? ctx.lineTo(...q) : ctx.moveTo(...q); }); ctx.stroke(); };
      ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.strokeStyle = 'hsl(38 22% 80% / .5)'; ctx.lineWidth = span > ROAD_SPAN / 2 ? 1 : 1.4;
      for (const r of this.roads.roads) if (seen(r)) trace(r);
      for (const r of this.roads.bridges) if (seen(r)) {
        ctx.strokeStyle = 'hsl(210 8% 9% / .75)'; ctx.lineWidth = 4.5; trace(r);
        ctx.strokeStyle = 'hsl(38 30% 92%)'; ctx.lineWidth = 2; trace(r);
        // Bridge ticks: short wings splaying out at each bank, as charts draw them, once the bridge is long enough to show them.
        if (Math.hypot(r.maxX - r.minX, r.maxZ - r.minZ) / view.mpp < 24) continue;
        const ends = [[r.points[0], r.points[1]], [r.points.at(-1), r.points.at(-2)]];
        for (const [[ax, az], [bx, bz]] of ends) {
          const a = view.project(ax, az), b = view.project(bx, bz), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l;
          for (const k of [-1, 1]) { ctx.beginPath(); ctx.moveTo(a[0] - uy * k * 3, a[1] + ux * k * 3); ctx.lineTo(a[0] - uy * k * 6 - ux * 3, a[1] + ux * k * 6 - uy * 3); ctx.stroke(); }
        }
      }
      ctx.restore();
    }

    // Railways, as charts draw them: a dark line broken by pale dashes.
    if (span <= RAIL_SPAN) for (const rail of this.rails) {
      ctx.save(); ctx.lineJoin = 'round';
      const trace = () => { ctx.beginPath(); rail.points.forEach(([x, z], i) => { const q = view.project(x, z); i ? ctx.lineTo(...q) : ctx.moveTo(...q); }); ctx.stroke(); };
      ctx.strokeStyle = 'hsl(210 8% 9% / .85)'; ctx.lineWidth = 3.2; trace();
      ctx.strokeStyle = 'hsl(38 30% 92%)'; ctx.lineWidth = 1.6; ctx.setLineDash([5, 5]); trace();
      // Stations: a small pale square on the line.
      ctx.setLineDash([]); ctx.lineWidth = 1.4; ctx.strokeStyle = 'hsl(210 8% 9% / .85)'; ctx.fillStyle = 'hsl(38 30% 92%)';
      for (const [x, z] of rail.stations) { const q = view.project(x, z); ctx.fillRect(q[0] - 3, q[1] - 3, 6, 6); ctx.strokeRect(q[0] - 3, q[1] - 3, 6, 6); reserved.push({ x: q[0] - 4, y: q[1] - 4, w: 8, h: 8 }); }
      ctx.restore();
    }

    // Cable lines, as charts mark them: a line with a cross at every pylon and a bar
    // at each station, in hazard red, from as far out as CABLE_SPAN.
    if (span <= CABLE_SPAN) for (const cable of this.cables) {
      const points = cable.points.map(p => view.project(p.x, p.z));
      if (points.every(([x, y]) => x < -20 || y < -20 || x > width + 20 || y > height + 20)) continue;
      ctx.save(); ctx.lineCap = 'round';
      for (const [w, style] of [[4, 'hsl(210 8% 9% / .6)'], [1.6, CABLE_RED]]) {
        ctx.lineWidth = w; ctx.strokeStyle = style; ctx.beginPath(); points.forEach((q, i) => i ? ctx.lineTo(...q) : ctx.moveTo(...q)); ctx.stroke();
      }
      const [a, b] = [points[0], points.at(-1)], length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / length, ny = (b[0] - a[0]) / length;
      ctx.strokeStyle = CABLE_RED; ctx.lineWidth = 1.4;
      for (const [i, q] of points.entries()) {
        const station = i === 0 || i === points.length - 1, r = station ? 5 : 2.6;
        if (!station && length / points.length < 7) continue;
        ctx.beginPath();
        if (station) { ctx.moveTo(q[0] - nx * r, q[1] - ny * r); ctx.lineTo(q[0] + nx * r, q[1] + ny * r); }
        else { ctx.moveTo(q[0] - r, q[1] - r); ctx.lineTo(q[0] + r, q[1] + r); ctx.moveTo(q[0] + r, q[1] - r); ctx.lineTo(q[0] - r, q[1] + r); }
        ctx.stroke();
      }
      ctx.restore();
      for (const q of [a, b]) reserved.push({ x: q[0] - 5, y: q[1] - 5, w: 10, h: 10 });
    }
    // Radio aids (src/navaids.js), as aeronautical charts draw them: the airways between
    // the VORs with their course, distance and minimum altitude, a compass rose round
    // each VOR, the NDBs' stipple and the ILS feathers on the approaches.
    const legs = this.legs ??= airwayLegs(), roseR = Math.min(ROSE.max, ROSE.radius / view.mpp), inView = (q, m = 0) => q[0] > -m && q[1] > -m && q[0] < width + m && q[1] < height + m;
    if (!compact) {
      ctx.save(); ctx.lineCap = 'round'; ctx.strokeStyle = AIRWAY; ctx.lineWidth = 1.6;
      for (const leg of legs) {
        const a = view.project(leg.from.x, leg.from.z), b = view.project(leg.to.x, leg.to.z), px = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (!inView(a, px) && !inView(b, px)) continue;
        // From the rose's rim on, so the airway never crosses the figures.
        const gap = roseR >= ROSE.min ? roseR : 8, ux = (b[0] - a[0]) / px, uy = (b[1] - a[1]) / px;
        if (px <= gap * 2) continue;
        ctx.beginPath(); ctx.moveTo(a[0] + ux * gap, a[1] + uy * gap); ctx.lineTo(b[0] - ux * gap, b[1] - uy * gap); ctx.stroke();
        if (px < 150) continue;
        const text = `${leg.airway}  ${courseText(leg.course)}°  ${Math.round(leg.distance)} NM  MEA ${leg.mea}`;
        ctx.font = `500 11px 'Barlow Condensed', sans-serif`;
        labels.push({ id: `airway-${leg.airway}-${leg.from.ident}`, text, font: ctx.font, w: textWidth(ctx, text) + 8, h: 15, x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2,
          priority: 4, color: VOR_BLUE, boxed: 'hsl(204 60% 72% / .55)', offsets: [[-(textWidth(ctx, text) + 8) / 2, -7.5], [-(textWidth(ctx, text) + 8) / 2, 6], [-(textWidth(ctx, text) + 8) / 2, -21]] });
      }
      ctx.restore();
    }
    for (const ils of ILS_APPROACHES) {
      const t = view.project(ils.threshold.x, ils.threshold.z), f = view.project(ils.threshold.x - Math.sin(ils.course) * ILS.feather, ils.threshold.z + Math.cos(ils.course) * ILS.feather);
      if (Math.hypot(f[0] - t[0], f[1] - t[1]) < 18 || (!inView(t, 20) && !inView(f, 20))) continue;
      drawFeather(ctx, t, f);
      if (compact) continue;
      const text = `${ils.ident} ${ils.freq.toFixed(2)}  ${courseText(ils.course)}°`;
      ctx.font = `500 11px 'Barlow Condensed', sans-serif`;
      labels.push({ id: `ils-${ils.ident}`, text, font: ctx.font, w: textWidth(ctx, text) + 4, h: 13, x: (t[0] * .3 + f[0] * .7), y: (t[1] * .3 + f[1] * .7), priority: 5, gap: 8, color: 'hsl(60 9% 96% / .8)' });
    }
    for (const ndb of NDBS) {
      const q = view.project(ndb.x, ndb.z);
      if (!inView(q, 10) || span > 90000) continue;
      // Drawn under the labels and keeping no room of its own: a field's name nearby matters more.
      drawNdb(ctx, ...q);
      if (compact) continue;
      const text = `${ndb.ident} ${ndb.freq}`;
      ctx.font = `500 11px 'Barlow Condensed', sans-serif`;
      labels.push({ id: `ndb-${ndb.ident}`, text, font: ctx.font, w: textWidth(ctx, text) + 4, h: 13, x: q[0], y: q[1], priority: 5, gap: 9, color: NDB_MAGENTA });
    }
    for (const vor of VORS) {
      const q = view.project(vor.x, vor.z);
      if (!inView(q, roseR + 10)) continue;
      if (!compact && roseR >= ROSE.min) { drawRose(ctx, ...q, roseR); reserved.push({ x: q[0] - roseR - 6, y: q[1] - roseR - 8, w: 12, h: 10 }); }
      drawVor(ctx, ...q);
      reserved.push({ x: q[0] - 8, y: q[1] - 8, w: 16, h: 16 });
      if (compact) continue;
      const text = `${vor.name.toUpperCase()}  ${vor.freq.toFixed(1)}  ${vor.ident}`;
      ctx.font = `600 11px 'Barlow Condensed', sans-serif`;
      labels.push({ id: `vor-${vor.ident}`, text, font: ctx.font, w: textWidth(ctx, text) + 8, h: 15, x: q[0], y: q[1], priority: 3, gap: 11, color: VOR_BLUE, boxed: VOR_BLUE });
    }

    // Lighthouses, castle and harbour: small chart symbols.
    if (span <= SYMBOL_SPAN) for (const sym of this.symbols) {
      const q = view.project(sym.x, sym.z);
      if (q[0] < -10 || q[1] < -10 || q[0] > width + 10 || q[1] > height + 10) continue;
      drawSymbol(ctx, sym.kind, q[0], q[1]);
      reserved.push({ x: q[0] - 6, y: q[1] - 6, w: 12, h: 12 });
    }

    // Airports: each runway to scale (never shorter than 10 px) along its heading.
    for (const a of mapAirports(destination?.id)) {
      const p = view.project(a.x, a.z), dest = a.id === destination?.id, len = Math.max(10, a.runwayLength / view.mpp) / 2;
      if (p[0] < -40 || p[1] < -40 || p[0] > width + 40 || p[1] > height + 40) continue;
      ctx.save(); ctx.translate(...p); ctx.rotate(a.heading); ctx.lineCap = 'round';
      ctx.strokeStyle = 'hsl(210 8% 9% / .7)'; ctx.lineWidth = dest ? 6 : 5; ctx.beginPath(); ctx.moveTo(0, -len); ctx.lineTo(0, len); ctx.stroke();
      ctx.strokeStyle = dest ? colors.accent : 'hsl(60 9% 96% / .9)'; ctx.lineWidth = dest ? 3 : 2.5; ctx.beginPath(); ctx.moveTo(0, -len); ctx.lineTo(0, len); ctx.stroke();
      ctx.restore();
      if (dest) { ctx.strokeStyle = colors.accent; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(...p, Math.max(9, len + 4), 0, Math.PI * 2); ctx.stroke(); }
      const r = dest ? Math.max(9, len + 4) : Math.min(len, 8);
      reserved.push({ x: p[0] - r, y: p[1] - r, w: r * 2, h: r * 2 }, ...runwayBoxes(p[0], p[1], a.heading, len));
      const text = compact ? a.ident : `${a.name} · ${a.ident}`;
      ctx.font = compact ? `500 13px 'Barlow Condensed', sans-serif` : `500 12px 'DM Sans', sans-serif`;
      const tw = textWidth(ctx, text) + 4;
      labels.push({ id: a.id, text, font: ctx.font, w: tw, h: 14, x: p[0], y: p[1], offsets: airportLabelOffsets(tw, 14, r + 3, Math.max(r, len) + 6), priority: dest ? 0 : 1,
        color: dest ? colors.accent : colors.ivory });
    }

    // The mission underway (src/mission-map.js): its route as a quiet dotted line through every objective, each drawn as
    // a numbered beacon (waypoints, hover and set-down spots) or a gate bar across its heading. The next objective is
    // chartreuse with a halo, passed ones fade, later ones are ivory; landing objectives are their airports, drawn above.
    if (mission) {
      const pts = mission.route.map(([x, z]) => view.project(x, z));
      ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.setLineDash([2, 5]); ctx.lineWidth = 1.25; ctx.strokeStyle = 'hsl(60 9% 96% / .45)';
      ctx.beginPath(); pts.forEach((q, i) => i ? ctx.lineTo(...q) : ctx.moveTo(...q)); ctx.stroke(); ctx.setLineDash([]);
      for (const o of mission.objectives) {
        if (o.airport) continue;
        const q = view.project(o.x, o.z);
        if (q[0] < -20 || q[1] < -20 || q[0] > width + 20 || q[1] > height + 20) continue;
        const next = o.state === 'next', done = o.state === 'done', color = next ? colors.accent : done ? 'hsl(210 5% 55%)' : colors.ivory;
        if (o.kind === 'gate') {
          const half = Math.max(5, (o.width ?? 140) / view.mpp / 2), dx = Math.cos(o.heading) * half, dy = Math.sin(o.heading) * half;
          ctx.strokeStyle = colors.ink; ctx.lineWidth = next ? 6 : 5; ctx.beginPath(); ctx.moveTo(q[0] - dx, q[1] - dy); ctx.lineTo(q[0] + dx, q[1] + dy); ctx.stroke();
          ctx.strokeStyle = color; ctx.lineWidth = next ? 3 : 2; ctx.beginPath(); ctx.moveTo(q[0] - dx, q[1] - dy); ctx.lineTo(q[0] + dx, q[1] + dy); ctx.stroke();
        } else {
          const r = next ? 6 : 4.5;
          ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(q[0], q[1], r, 0, Math.PI * 2); ctx.fillStyle = done ? color : colors.ink; ctx.fill(); ctx.strokeStyle = color; ctx.stroke();
          if (!done) { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(q[0], q[1], 1.8, 0, Math.PI * 2); ctx.fill(); }
        }
        if (next) { ctx.strokeStyle = 'hsl(77 88% 67% / .45)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(q[0], q[1], 11, 0, Math.PI * 2); ctx.stroke(); }
        reserved.push({ x: q[0] - 12, y: q[1] - 12, w: 24, h: 24 });
        if (done && compact) continue;
        const text = compact ? String(o.number) : `${o.number} · ${o.name}`;
        ctx.font = `500 ${compact ? 12 : 11}px 'Barlow Condensed', sans-serif`;
        labels.push({ id: `objective-${o.index}`, text, font: ctx.font, w: textWidth(ctx, text) + 4, h: 13, x: q[0], y: q[1], priority: next ? -1 : done ? 4 : 1, gap: 12, color });
      }
      ctx.restore();
    }

    // Named places, by priority and only at the spans where they help.
    const maxPlaces = compact ? (low ? 2 : 4) : low ? 10 : 24;
    let count = 0;
    for (const p of this.places) {
      if (span < (compact ? Math.max(p.minSpan, 6000) : p.minSpan) || span > (compact ? p.maxSpan * .6 : p.maxSpan)) continue;
      if (compact && p.priority > 5) continue;
      const q = view.project(p.x, p.z);
      if (q[0] < 0 || q[1] < 0 || q[0] > width || q[1] > height) continue;
      if (count++ >= maxPlaces) break;
      const region = p.kind === 'region';
      ctx.font = region ? `500 11px 'DM Sans', sans-serif` : `400 11px 'DM Sans', sans-serif`;
      const symbol = SYMBOL_KINDS.includes(p.kind) || ['cablecar', 'gondola', 'station'].includes(p.kind);
      labels.push({ id: p.name, text: p.name, font: ctx.font, w: textWidth(ctx, p.name) + 4, h: 13, x: q[0], y: q[1], priority: 2 + p.priority, gap: symbol ? 9 : undefined,
        color: region ? 'hsl(60 9% 96% / .7)' : 'hsl(60 9% 96% / .85)', dot: !region && !symbol, offsets: region ? [[-(textWidth(ctx, p.name) + 4) / 2, -6.5]] : undefined });
    }

    // Pointers to a destination (and, once panned away, the aircraft) beyond the edge.
    const pointers = [];
    if (destination) { const e = edgePointer(view, destination.x, destination.z, 12); if (e) pointers.push({ ...e, color: colors.accent, text: destination.ident }); }
    { const e = edgePointer(view, aircraft.x, aircraft.z, 12); if (e) pointers.push({ ...e, color: colors.ivory, text: '' }); }
    for (const e of pointers) {
      reserved.push({ x: e.x - 9, y: e.y - 9, w: 18, h: 18 });
      ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(e.angle); ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(6, 4); ctx.lineTo(0, 1); ctx.lineTo(-6, 4); ctx.closePath();
      ctx.fillStyle = e.color; ctx.strokeStyle = colors.ink; ctx.lineWidth = 1.5; ctx.fill(); ctx.stroke(); ctx.restore();
      if (e.text) {
        ctx.font = `500 13px 'Barlow Condensed', sans-serif`;
        // Labels on the pointer's inner side, so they never run off the map.
        const w = textWidth(ctx, e.text) + 4, ox = e.x > width / 2 ? -w - 12 : 12, oy = e.y > height / 2 ? -20 : 6;
        labels.push({ id: 'pointer', text: e.text, font: ctx.font, w, h: 14, x: e.x, y: e.y, priority: -1, color: e.color, offsets: [[ox, oy], [ox, -7]] });
      }
    }

    for (const l of placeLabels(labels, width, height, reserved, 3)) {
      if (l.dot) { ctx.fillStyle = 'hsl(60 9% 96% / .7)'; ctx.beginPath(); ctx.arc(l.x, l.y, 1.8, 0, Math.PI * 2); ctx.fill(); }
      // A radio aid's frequency box: dark, ruled in its colour.
      if (l.boxed) { ctx.fillStyle = 'hsl(210 8% 9% / .82)'; ctx.fillRect(l.box.x, l.box.y, l.box.w, l.box.h); ctx.strokeStyle = l.boxed; ctx.lineWidth = 1; ctx.strokeRect(l.box.x + .5, l.box.y + .5, l.box.w - 1, l.box.h - 1); }
      ctx.font = l.font; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      const tx = l.box.x + (l.boxed ? 4 : 2);
      ctx.strokeStyle = 'hsl(210 8% 9% / .72)'; ctx.lineWidth = 3; ctx.strokeText(l.text, tx, l.box.y + l.box.h / 2);
      ctx.fillStyle = l.color; ctx.fillText(l.text, tx, l.box.y + l.box.h / 2);
    }

    // The aircraft, nose along its heading.
    ctx.save(); ctx.translate(...plane); ctx.rotate(aircraft.heading); ctx.beginPath();
    ctx.moveTo(0, -11); ctx.lineTo(7, 9); ctx.lineTo(0, 5); ctx.lineTo(-7, 9); ctx.closePath();
    ctx.fillStyle = colors.accent; ctx.strokeStyle = colors.ink; ctx.lineWidth = 2; ctx.fill(); ctx.stroke(); ctx.restore();

    // Scale bar, true to the view drawn.
    ctx.font = `500 11px 'DM Sans', sans-serif`; ctx.textBaseline = 'alphabetic';
    const sx = width - 10 - scale.px, sy = height - 8;
    ctx.strokeStyle = colors.ink; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + scale.px, sy); ctx.stroke();
    ctx.strokeStyle = colors.ivory; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(sx, sy - 3); ctx.lineTo(sx, sy); ctx.lineTo(sx + scale.px, sy); ctx.lineTo(sx + scale.px, sy - 3); ctx.stroke();
    const lw = textWidth(ctx, scale.label);
    ctx.strokeStyle = 'hsl(210 8% 9% / .72)'; ctx.lineWidth = 3; ctx.strokeText(scale.label, width - 10 - lw, sy - 6);
    ctx.fillStyle = colors.ivory; ctx.fillText(scale.label, width - 10 - lw, sy - 6);
    this.scale = scale;
    return view;
  }

  // Terrain: the tiles at the view's level, each drawn from the cache or, until
  // it is sampled, from the nearest coarser tile. New tiles are sampled centre
  // first within the time budget, so a map update never stalls a frame.
  drawTerrain(view, budget, detail) {
    const { ctx } = this, level = tileLevel(view.mpp, detail), start = performance.now();
    let pending = 0;
    ctx.imageSmoothingEnabled = true;
    // Coarse fallbacks first: build levels 0–2 under the view if missing (cheap, and kept for good).
    for (let l = 0; l <= Math.min(2, level); l++) for (const t of tilesFor(view, l)) if (!cache.get(t.key)) cache.build(t);
    for (const t of tilesFor(view, level)) {
      let canvas = cache.get(t.key);
      if (!canvas && performance.now() - start < budget) canvas = cache.build(t);
      const [x0, y0] = view.project(t.minX, t.minZ), [x1, y1] = view.project(t.minX + t.size, t.minZ + t.size);
      const dx = Math.floor(x0), dy = Math.floor(y0), dw = Math.ceil(x1) - dx, dh = Math.ceil(y1) - dy;
      if (canvas) { ctx.drawImage(canvas, dx, dy, dw, dh); continue; }
      pending++;
      // Walk up to a cached ancestor and draw the part of it this tile covers.
      let p = t, sx = 0, sy = 0, s = TILE_PIXELS;
      while ((p = parentTile(p))) {
        s /= 2; sx = sx / 2 + p.qi * TILE_PIXELS / 2; sy = sy / 2 + p.qj * TILE_PIXELS / 2;
        const c = cache.get(p.key);
        if (c) { ctx.drawImage(c, sx, sy, s, s, dx, dy, dw, dh); break; }
      }
    }
    this.pending = pending;
  }

  /** The airport id under a CSS-pixel point of the last view, or null. */
  airportAt(px, py, radius = 18) {
    if (!this.view) return null;
    let best = null, bestD = radius;
    for (const a of mapAirports()) {
      const [x, y] = this.view.project(a.x, a.z), d = Math.hypot(px - x, py - y);
      if (d < bestD) { best = a.id; bestD = d; }
    }
    return best;
  }
}

export { ZOOM_SPANS };
