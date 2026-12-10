// A moving map for the cockpit displays: terrain shaded by its height against the aircraft (the terrain display's
// greens, yellow and red), the airports with their runways, the VORs and NDBs, the station NAV1 is tuned to with
// its course, and the destination with its track, all heading-up around the aircraft. One map draws into any
// canvas region: the glass deck's navigation display, the dial deck's GPS and the fighter's situation display.

const NM = 1852;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

/** Topographic tints by height above sea level (metres): valley green, upland olive, mountain brown, high grey, snow. */
export const TERRAIN_TINTS = Object.freeze([[0, '#3f7a36'], [300, '#6f8f3c'], [800, '#9c8550'], [1500, '#86847e'], [2500, '#d9d9d4']]);
/** Terrain alerts against the aircraft (metres): at or above it red, within this far below it yellow; yellow is held off while landing. */
export const TERRAIN_ALERT = Object.freeze({ red: '#c8322a', yellow: '#d2b22a', caution: 100, landingBand: 250 });
/** Where the terrain tile is resampled: once the aircraft has moved this share of the range, or climbed this far. */
export const TILE_REFRESH = Object.freeze({ move: 0.15, climb: 120 });

export function terrainTone(height, altitude, landing = false) {
  if (height >= altitude - 10) return TERRAIN_ALERT.red;
  if (!landing && height >= altitude - TERRAIN_ALERT.caution) return TERRAIN_ALERT.yellow;
  let tone = TERRAIN_TINTS[0][1];
  for (const [from, tint] of TERRAIN_TINTS) if (height >= from) tone = tint;
  return tone;
}

/** A point's offset from the aircraft (metres, +x east, +z south) to display pixels, heading-up with north rotated away. */
export function project(dx, dz, heading, scale) {
  const cos = Math.cos(heading), sin = Math.sin(heading);
  // World forward for heading h is (sin h, -cos h); rotate the world by -h so forward points up the display (-y).
  const ex = dx * cos + dz * sin, ey = -dx * sin + dz * cos;
  return { x: ex * scale, y: ey * scale };
}

export class MovingMap {
  constructor({ samples = 56 } = {}) {
    this.samples = samples; this.tile = null; this.tileAt = null; this.heightCalls = 0;
  }
  /** The north-up terrain tile around (x, z) for the range, resampled only when the aircraft has moved on or changed height. */
  terrainTile(world, x, z, altitude, rangeM, gearDown = false) {
    const n = this.samples, span = rangeM * 2.2, at = this.tileAt;
    if (at && at.span === span && at.gearDown === gearDown && Math.hypot(at.x - x, at.z - z) < rangeM * TILE_REFRESH.move && Math.abs(at.altitude - altitude) < TILE_REFRESH.climb) return this.tile;
    if (!this.tile) {
      if (typeof document === 'undefined') return null;
      this.tile = document.createElement('canvas'); this.tile.width = this.tile.height = n;
    }
    const ctx = this.tile.getContext('2d'), raw = ctx.createImageData ? ctx.createImageData(n, n) : null, image = raw?.data ? raw : null;
    const cell = span / n, x0 = x - span / 2, z0 = z - span / 2, heights = new Float32Array(n * n);
    let lowest = Infinity;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const h = Number(world.heightAt(x0 + (i + 0.5) * cell, z0 + (j + 0.5) * cell)) || 0; this.heightCalls++; heights[j * n + i] = h; if (h < lowest) lowest = h; }
    // Low over the valley floor with the gear down, the floor is where you are going: no caution for it.
    const landing = gearDown || altitude - lowest < TERRAIN_ALERT.landingBand;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const h = heights[j * n + i], tone = terrainTone(h, altitude, landing), shade = 0.8 + 0.2 * Math.sin((i + j) * 0.7) * 0.15;
      if (image) { const k = (j * n + i) * 4, r = parseInt(tone.slice(1, 3), 16), g = parseInt(tone.slice(3, 5), 16), b = parseInt(tone.slice(5, 7), 16); image.data[k] = r * shade; image.data[k + 1] = g * shade; image.data[k + 2] = b * shade; image.data[k + 3] = 255; }
      else { ctx.fillStyle = tone; ctx.fillRect(i, j, 1, 1); }
    }
    if (image) ctx.putImageData(image, 0, 0);
    this.tileAt = { x, z, altitude, span, gearDown, landing };
    return this.tile;
  }
  /**
   * Draws the map centred on (cx, cy) with `radius` pixels for `rangeNm`. `state` is the flight state, `world`
   * { heightAt, airports, navaids }, `nav` the NAV1 snapshot { tuned, course }, `destination` { dx, dz, name }.
   * The caller clips to the display's arc or circle and draws its own compass and aircraft symbol.
   */
  draw(ctx, { cx, cy, radius, rangeNm = 10, state, world, nav = null, destination = null, text }) {
    const x = Number(state?.position?.x) || 0, z = Number(state?.position?.z) || 0, altitude = Number(state?.position?.y) || 0, heading = Number(state?.heading) || 0;
    const rangeM = rangeNm * NM, scale = radius / rangeM;
    const drawn = { airports: [], navaids: [], tuned: null };
    if (world?.heightAt) {
      const tile = this.terrainTile(world, x, z, altitude, rangeM, !!state?.gearDown);
      if (tile) {
        const px = rangeM * 2.2 * scale;
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(-heading); ctx.imageSmoothingEnabled = true; ctx.globalAlpha = 0.85;
        const at = this.tileAt, off = project(at.x - x, at.z - z, 0, scale);
        ctx.drawImage(tile, off.x - px / 2, off.y - px / 2, px, px);
        ctx.restore();
      }
    }
    const inRange = (ax, az) => Math.hypot(ax - x, az - z) < rangeM * 1.15;
    for (const a of world?.airports ?? []) {
      if (!inRange(a.x, a.z)) continue;
      const p = project(a.x - x, a.z - z, heading, scale), runway = clamp((a.runwayLength || 1000) * scale, 10, radius);
      ctx.save(); ctx.translate(cx + p.x, cy + p.y); ctx.rotate((a.heading || 0) - heading);
      ctx.fillStyle = '#e8e8e2'; ctx.fillRect(-2.5, -runway / 2, 5, runway); ctx.restore();
      if (text) text(ctx, a.ident || a.id, cx + p.x + 10, cy + p.y - 10, 11, '#e8e8e2', 'left');
      drawn.airports.push(a.ident || a.id);
    }
    for (const n of world?.navaids ?? []) {
      if (!inRange(n.x, n.z)) continue;
      const p = project(n.x - x, n.z - z, heading, scale), tuned = nav?.tuned && nav.tuned === n.ident, color = tuned ? '#5ad7ff' : '#9fb0ff';
      ctx.strokeStyle = color; ctx.lineWidth = tuned ? 2.5 : 1.5; ctx.beginPath();
      if (n.kind === 'vor') { for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3, vx = cx + p.x + Math.cos(a) * 7, vy = cy + p.y + Math.sin(a) * 7; k ? ctx.lineTo(vx, vy) : ctx.moveTo(vx, vy); } ctx.closePath(); ctx.stroke(); ctx.fillStyle = color; ctx.beginPath(); ctx.arc(cx + p.x, cy + p.y, 1.8, 0, Math.PI * 2); ctx.fill(); }
      else { ctx.setLineDash([2, 3]); ctx.arc(cx + p.x, cy + p.y, 6, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = color; ctx.beginPath(); ctx.arc(cx + p.x, cy + p.y, 1.8, 0, Math.PI * 2); ctx.fill(); }
      if (text) text(ctx, n.ident, cx + p.x + 9, cy + p.y + 9, 10, color, 'left');
      if (tuned) {
        // The selected course through the station, as the HSI flies it.
        const course = (Number(nav.course) || 0) - heading, len = radius * 1.4;
        ctx.save(); ctx.translate(cx + p.x, cy + p.y); ctx.rotate(course); ctx.setLineDash([6, 4]); ctx.strokeStyle = color; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(0, len); ctx.lineTo(0, -len); ctx.stroke(); ctx.setLineDash([]); ctx.restore();
        drawn.tuned = n.ident;
      }
      drawn.navaids.push(n.ident);
    }
    if (destination) {
      const p = project(destination.dx, destination.dz, heading, scale), d = Math.hypot(p.x, p.y), k = d > radius ? radius / d : 1, px = p.x * k, py = p.y * k;
      ctx.setLineDash([8, 6]); ctx.strokeStyle = '#ff5ddc'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + px, cy + py); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#ff5ddc'; ctx.beginPath(); ctx.moveTo(cx + px, cy + py - 9); ctx.lineTo(cx + px + 9, cy + py); ctx.lineTo(cx + px, cy + py + 9); ctx.lineTo(cx + px - 9, cy + py); ctx.closePath(); ctx.fill();
      if (text && destination.name) text(ctx, destination.name, cx + px, cy + py - 16, 12, '#ff5ddc');
    }
    return drawn;
  }
}
