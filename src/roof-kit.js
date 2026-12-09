// Roofs with real coverings for the house kit (house-kit.js) and the city's
// houses (city-scenery.js): one atlas of three 64-pixel tiles (pantiles,
// slates, wooden shingles) in luminance, so the instance's own roof colour is
// the tint, repeated once per 2.4 m of slope and ridge through a per-instance
// `facade` attribute (repeats across the slope, repeats along the ridge, the
// tile's row). The unit roof shapes carry uvs for it: u across each slope, v
// along the ridge.
import * as THREE from 'three';

const TILE = 64, ROWS = 3;
export const ROOF_ROW = Object.freeze({ tile: 0, slate: 1, shingle: 2 });
export const ROOF_TILE = 2.4;

const hash = (x, y) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };

/** The atlas: pantiles in curved rows, staggered slates, staggered wooden shakes. */
export function roofTexture() {
  const data = new Uint8Array(TILE * TILE * ROWS * 4);
  for (let y = 0; y < TILE * ROWS; y++) for (let x = 0; x < TILE; x++) {
    const row = Math.floor(y / TILE), yy = y % TILE;
    let l;
    if (row === ROOF_ROW.tile) {
      // Pantiles: 8-pixel courses, each tile a curve across, alternate courses shifted by half a tile.
      const shift = ((yy >> 3) & 1) * 4, joint = (yy & 7) === 0 || (yy & 7) === 1;
      l = joint ? 118 : 196 + 46 * Math.cos((x + shift) / 8 * Math.PI * 2) - ((yy & 7) === 7 ? 22 : 0);
    } else if (row === ROOF_ROW.slate) {
      // Slates 16 wide and 8 high, staggered, with dark joints and a little variation slate to slate.
      const shift = ((yy >> 3) & 1) * 8, joint = (yy & 7) === 0 || ((x + shift) & 15) === 0;
      l = joint ? 112 : 206 + (hash((x + shift) >> 4, yy >> 3) - .5) * 34;
    } else {
      // Wooden shakes 8 wide and 16 high, staggered, grained along their length.
      const shift = ((yy >> 4) & 1) * 4, joint = (yy & 15) === 0 || ((x + shift) & 7) === 0;
      l = joint ? 98 : 192 + (hash((x + shift) >> 3, yy >> 4) - .5) * 30 + ((x & 1) ? 8 : -8);
    }
    const k = (y * TILE + x) * 4, v = Math.max(0, Math.min(255, Math.round(l)));
    data[k] = v; data[k + 1] = v; data[k + 2] = v; data[k + 3] = 255;
  }
  const texture = new THREE.DataTexture(data, TILE, TILE * ROWS);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter; texture.magFilter = THREE.LinearFilter; texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/** A standard material for instanced roofs: `facade` = (repeats across the slope, repeats along the ridge, tile row) per instance. */
export function roofMaterial(options = {}) {
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .9, side: THREE.DoubleSide, map: roofTexture(), ...options });
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 facade;\nvarying float vRoofRow;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n vMapUv = uv * facade.xy; vRoofRow = facade.z;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vRoofRow;')
      .replace('#include <map_fragment>', `
      #ifdef USE_MAP
      {
        vec2 fuv = vMapUv; fuv.y = (vRoofRow + fract(fuv.y)) / ${ROWS}.;
        diffuseColor *= texture2D( map, fuv );
      }
      #endif`);
  };
  material.customProgramCacheKey = () => 'roof-atlas';
  return material;
}

// The unit roofs: ridge along z at height .55, eaves at ±.6 (a tenth past a
// unit box), a gable with full-length ridge or a hip with the ridge shortened
// to the middle half; u runs up each slope, v along the ridge.
function shape(triangles) {
  const positions = [], uvs = [];
  for (const [p, uv] of triangles) { positions.push(...p); uvs.push(...uv); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.computeVertexNormals();
  return g;
}
export function roofShape(hip = false) {
  const r = hip ? .3 : .6, L = [-.6, 0, -.6], R = [.6, 0, -.6], l = [-.6, 0, .6], rr = [.6, 0, .6], A = [0, .55, -r], B = [0, .55, r];
  const ends = hip
    ? [[L, [0, 0]], [R, [1, 0]], [A, [.5, 1]], [l, [1, 0]], [B, [.5, 1]], [rr, [0, 0]]]
    : [[L, [0, 0]], [R, [1, 0]], [A, [.5, .1]], [l, [1, 0]], [B, [.5, .1]], [rr, [0, 0]]];
  return shape([
    ...ends,
    [L, [0, 0]], [A, [1, 0]], [B, [1, 1]], [L, [0, 0]], [B, [1, 1]], [l, [0, 1]],
    [R, [0, 0]], [rr, [0, 1]], [B, [1, 1]], [R, [0, 0]], [B, [1, 1]], [A, [1, 0]],
  ]);
}

/** The facade repeats for a roof `w` across (eaves to eaves), `rise` high and `d` long, with tile `row`. */
export function roofRepeats(w, rise, d, row) {
  return [Math.max(1, Math.round(Math.hypot(w / 2, rise) / ROOF_TILE)), Math.max(1, Math.round(d / ROOF_TILE)), row];
}
