// Instrument weather: a solid overcast deck over the selected field, for flying an approach in cloud. Its sunlit top
// stretches to the horizon (the peaks pierce it), its grey base hangs a few hundred feet above the runway, and inside
// the layer a whiteout veil hides the world, so only the instruments help. It is its own scene group and DOM layer:
// the shared cloud renderer and haze are untouched.
import * as THREE from 'three';
import './imc.css';
import { IMC_BASE, IMC_TOPS, cloudDepth } from './imc-layer.js';

export { IMC_BASE, IMC_TOPS, cloudDepth };

// A soft, tileable cloud texture drawn on a canvas: overlapping puffs, light on top, darker underneath.
function cloudTexture(light, shade, seed) {
  const size = 512, c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  g.fillStyle = shade; g.fillRect(0, 0, size, size);
  let r = seed;
  const rand = () => (r = (r * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 260; i++) {
    const x = rand() * size, y = rand() * size, rad = 20 + rand() * 70;
    for (const [dx, dy] of [[0, 0], [size, 0], [-size, 0], [0, size], [0, -size]]) {
      const grad = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, rad);
      grad.addColorStop(0, light); grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad; g.beginPath(); g.arc(x + dx, y + dy, rad, 0, Math.PI * 2); g.fill();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(36, 36);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class CloudDeck {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.name = 'imc-cloud-deck';
    this.group.visible = false;
    const plane = new THREE.PlaneGeometry(90000, 90000).rotateX(-Math.PI / 2);
    // The tops: bright, sunlit and opaque. The base: a darker grey ceiling seen from below.
    this.top = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ map: cloudTexture('rgba(255,255,255,0.95)', '#e9edf2', 7), fog: false }));
    this.base = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ map: cloudTexture('rgba(150,156,166,0.9)', '#8d949e', 11), side: THREE.BackSide, fog: false }));
    this.top.renderOrder = this.base.renderOrder = -1;
    this.group.add(this.top, this.base);
    scene.add(this.group);
    this.veil = document.createElement('div');
    this.veil.className = 'imc-veil';
    this.veil.setAttribute('aria-hidden', 'true');
    document.body.append(this.veil);
    this.layer = null;
  }

  /** Sets the overcast over a field ({ elevation }) or clears it (null). */
  set(field) {
    this.layer = field ? { base: field.elevation + IMC_BASE, tops: field.elevation + IMC_TOPS } : null;
    this.group.visible = !!this.layer;
    if (this.layer) { this.top.position.y = this.layer.tops; this.base.position.y = this.layer.base; }
    if (!this.layer) this.veil.style.opacity = '0';
    return this.layer;
  }

  get active() { return !!this.layer; }

  /** Follows the camera (the planes are effectively infinite) and veils the view inside the layer. */
  update(camera) {
    if (!this.layer) return 0;
    this.group.position.x = camera.position.x; this.group.position.z = camera.position.z;
    // Keep the texture fixed to the world while the planes follow the camera.
    for (const mesh of [this.top, this.base]) {
      const map = mesh.material.map;
      map.offset.set(camera.position.x / 90000 * map.repeat.x, -camera.position.z / 90000 * map.repeat.y);
    }
    const depth = cloudDepth(camera.position.y, this.layer.base, this.layer.tops);
    this.veil.style.opacity = String(depth * 0.96);
    this.veil.classList.toggle('deep', depth >= 1);
    return depth;
  }
}
