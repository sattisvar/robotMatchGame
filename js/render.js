// three.js view of the world. The model (sim.js) changes instantly; the view eases toward it.
import * as THREE from '../vendor/three.module.min.js';

const HEX = { red: 0xe5484d, blue: 0x3b82f6, green: 0x30a46c, yellow: 0xf5c518, purple: 0x8e4ec6, orange: 0xf76b15, white: 0xf2f2f2, black: 0x26262b, pink: 0xf472b6, gray: 0x8b8d98 };
const CHIP_HEX = { sequencer: 0x3b82f6, coref: 0xf472b6, spatial: 0x30a46c, quant: 0xf5c518, logic: 0x8e4ec6, memory: 0xf76b15, fuzzy: 0x2dd4bf, gauge: 0xa3e635 };
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.1, ...o });
const mesh = (geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; return o; };
const box = (w, h, d, m, x, y, z) => mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z);
const cyl = (r1, r2, h, m, x, y, z, seg = 20) => mesh(new THREE.CylinderGeometry(r1, r2, h, seg), m, x, y, z);

export class View {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
    this.scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x39405a, 1.15));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(4, 9, 5); sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8 });
    this.scene.add(sun);
    this.root = new THREE.Group(); this.scene.add(this.root);
    this.orbit = { az: 0, pol: 0.82, dist: 12 };
    this.fx = { name: null, t: 0 };
    this.clock = new THREE.Clock();
    this.bindOrbit();
    const loop = () => { this.frame(); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }
  bindOrbit() {
    const c = this.canvas; let drag = null;
    c.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; c.setPointerCapture(e.pointerId); });
    c.addEventListener('pointermove', (e) => {
      if (!drag) return;
      this.orbit.az -= (e.clientX - drag.x) * 0.006;
      this.orbit.pol = Math.min(1.35, Math.max(0.3, this.orbit.pol - (e.clientY - drag.y) * 0.005));
      this.orbit.az = Math.max(-1.2, Math.min(1.2, this.orbit.az));
      drag = { x: e.clientX, y: e.clientY };
    });
    c.addEventListener('pointerup', () => { drag = null; });
    c.addEventListener('wheel', (e) => { e.preventDefault(); this.orbit.dist = Math.min(26, Math.max(5, this.orbit.dist + e.deltaY * 0.01)); }, { passive: false });
  }
  // rows past the ground floor belong to the mezzanine: same place on the map, one storey up
  pos(x, y) { const gh = this.world.gh, up = y > gh; return new THREE.Vector3(x - this.world.w / 2 + 0.5, up ? ELEV : 0, (up ? y - gh - 1 : y) - gh / 2 + 0.5); }

  load(world) {
    this.world = world; this.dead = false;
    this.root.clear();
    this.ents = new Map();
    const w = world.w, h = world.gh;
    this.root.add(box(w + 0.5, 0.3, h + 0.5, mat(0x2b3150), 0, -0.2, 0));
    const tA = mat(0xcfd6ea), tB = mat(0xbcc5de);
    // mezzanine: see-through deck on posts, so robots underneath stay visible
    if (world.h > h) {
      const deck = mat(0x7fd3ff, { transparent: true, opacity: 0.38, roughness: 0.2, metalness: 0.3 }), rim = mat(0x39406a), up = (x, y) => y > h && y < world.h && x >= 0 && x < w && !world.walls.has(x + ',' + y);
      for (let x = 0; x < w; x++) for (let y = h + 1; y < world.h; y++) {
        if (!up(x, y) || (world.lift && x === world.lift.u.x && y === world.lift.u.y)) continue;
        const p = this.pos(x, y), t = box(0.98, 0.08, 0.98, deck, p.x, ELEV - 0.05, p.z); t.castShadow = false; this.root.add(t);
        for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) if (!up(x + dx, y) && !up(x, y + dy) && !up(x + dx, y + dy)) this.root.add(box(0.1, ELEV - 0.1, 0.1, rim, p.x + dx * 0.44, (ELEV - 0.1) / 2, p.z + dy * 0.44));
      }
      if (world.lift) { const p = this.pos(world.lift.g.x, world.lift.g.y); for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) this.root.add(box(0.06, ELEV + 0.5, 0.06, mat(0xf2c037), p.x + dx * 0.47, (ELEV + 0.5) / 2, p.z + dy * 0.47)); }
    }
    for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) {
      const p = this.pos(x, y);
      if (world.walls.has(x + ',' + y)) this.root.add(box(1, 0.9, 1, mat(0x4a5280), p.x, 0.45, p.z));
      else { const t = box(0.96, 0.06, 0.96, (x + y) % 2 ? tA : tB, p.x, -0.03, p.z); t.castShadow = false; this.root.add(t); }
    }
    this.fog = [];
    if (world.def.sight) for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) {
      if (world.walls.has(x + ',' + y)) continue;
      const p = this.pos(x, y), f = box(0.98, 0.03, 0.98, mat(0x0b0e1a, { transparent: true, opacity: 0.78 }), p.x, 0.015, p.z);
      f.castShadow = false; f.userData.key = x + ',' + y; this.root.add(f); this.fog.push(f);
    }
    for (const e of world.ents) {
      const g = this.buildEnt(e);
      g.position.copy(this.pos(e.x, e.y));
      this.root.add(g); this.ents.set(e.id, g);
    }
    this.bots = world.all().map((r, i) => {
      const g = this.buildRobot(i ? r.tint : 0xff8a3d);
      if (i) g.scale.setScalar(1.15);
      g.position.copy(this.pos(r.x, r.y)); g.rotation.y = -r.dir * Math.PI / 2;
      this.root.add(g);
      const tag = i ? nameTag(r.name) : null;
      if (tag) { tag.visible = false; this.root.add(tag); }
      return { r, g, tag, fx: { name: null, t: 0 } };
    });
    this.robot = this.bots[0].g;
    this.orbit.dist = Math.max(w * 1.2, h * 1.95) + 2;
    // turn the camera a little when a door sits in a north–south wall, so it isn't seen edge-on
    this.orbit.az = world.ents.some((e) => e.type === 'door' && e.vert) ? -0.5 : 0;
    this.syncParts(true);
  }
  buildEnt(e) {
    const g = new THREE.Group();
    const cm = mat(HEX[e.color] ?? 0x9aa0b4);
    g.userData.cm = cm;
    switch (e.type) {
      case 'pad': { const p = box(0.86, 0.05, 0.86, cm, 0, 0.03, 0); p.castShadow = false; cm.emissive = new THREE.Color(HEX[e.color]); cm.emissiveIntensity = 0.25; g.add(p); break; }
      case 'plate': { const p = box(0.8, 0.08, 0.8, cm, 0, 0.05, 0); p.castShadow = false; g.add(box(0.9, 0.04, 0.9, mat(0x3a3f55), 0, 0.02, 0), p); g.userData.top = p; break; }
      case 'window': {
        const wm = mat(0x4a5280), glass = mat(0x9fd8ff, { transparent: true, opacity: 0.45, emissive: 0x2a6ea8, emissiveIntensity: 0.5, roughness: 0.1, metalness: 0.2 });
        const pane = box(1, 0.52, 0.5, glass, 0, 0.54, 0); pane.castShadow = false;
        g.add(box(1, 0.28, 1, wm, 0, 0.14, 0), box(1, 0.1, 0.7, wm, 0, 0.85, 0), pane);
        if (e.vert) g.rotation.y = Math.PI / 2;
        break;
      }
      case 'lift': { const top = box(0.92, 0.1, 0.92, mat(0xf2c037), 0, 0.03, 0); top.castShadow = false; g.add(top, box(0.94, 0.04, 0.14, mat(0x20232f), 0, 0.07, 0.3), box(0.94, 0.04, 0.14, mat(0x20232f), 0, 0.07, -0.3)); break; }
      case 'button': g.add(cyl(0.3, 0.34, 0.08, mat(0x555b75), 0, 0.04, 0), cyl(0.2, 0.2, 0.1, cm, 0, 0.11, 0)); break;
      case 'door': {
        const pm = mat(0x6b7299);
        g.add(box(0.14, 1.1, 0.5, pm, -0.43, 0.55, 0), box(0.14, 1.1, 0.5, pm, 0.43, 0.55, 0), box(1, 0.14, 0.5, pm, 0, 1.12, 0));
        const panel = box(0.72, 1.0, 0.22, mat(0xf5a524, { metalness: 0.3 }), 0, 0.5, 0);
        g.add(panel); g.userData.panel = panel;
        if (e.vert) g.rotation.y = Math.PI / 2;
        break;
      }
      case 'crate': g.add(box(0.62, 0.62, 0.62, cm, 0, 0.31, 0), box(0.66, 0.08, 0.66, mat(0x3a3f55), 0, 0.31, 0)); break;
      case 'ball': { const r = e.size === 'big' ? 0.34 : 0.24; g.add(mesh(new THREE.SphereGeometry(r, 24, 16), cm, 0, r, 0)); break; }
      case 'battery': cm.color.set(0x1f9d55); g.add(cyl(0.16, 0.16, 0.42, cm, 0, 0.21, 0), cyl(0.165, 0.165, 0.1, mat(0xf5c518), 0, 0.4, 0), cyl(0.06, 0.06, 0.06, mat(0xcccccc, { metalness: 0.8 }), 0, 0.48, 0)); break;
      case 'bin': {
        cm.color.set(HEX[e.color] ?? 0x4f5670); cm.side = THREE.DoubleSide;
        g.add(mesh(new THREE.CylinderGeometry(0.4, 0.3, 0.6, 24, 1, true), cm, 0, 0.3, 0), cyl(0.3, 0.3, 0.04, cm, 0, 0.02, 0), mesh(new THREE.TorusGeometry(0.4, 0.035, 8, 24).rotateX(Math.PI / 2), mat(0x2c3044), 0, 0.6, 0));
        break;
      }
      case 'lamp': {
        const glow = e.color ? HEX[e.color] : 0xffd76a, bm = mat(e.color ? new THREE.Color(glow).multiplyScalar(0.35) : 0x777777, { emissive: glow, emissiveIntensity: 0 });
        g.add(cyl(0.2, 0.26, 0.08, mat(0x3a3f55), 0, 0.04, 0), cyl(0.04, 0.04, 0.8, mat(0x3a3f55), 0, 0.45, 0), mesh(new THREE.SphereGeometry(0.2, 20, 14), bm, 0, 0.95, 0));
        const light = new THREE.PointLight(glow, 0, 5); light.position.y = 1; g.add(light);
        g.userData.bulb = bm; g.userData.light = light;
        break;
      }
      case 'plant': g.add(cyl(0.22, 0.16, 0.3, mat(0xb5651d), 0, 0.15, 0), mesh(new THREE.SphereGeometry(0.3, 12, 10), mat(0x2f9e44), 0, 0.55, 0), mesh(new THREE.SphereGeometry(0.2, 12, 10), mat(0x40c057), 0.12, 0.82, 0.05)); break;
    }
    return g;
  }
  buildRobot(tint) {
    const g = new THREE.Group(), body = new THREE.Group(), P = {};
    const steel = mat(0xe9edf7, { metalness: 0.35, roughness: 0.4 }), dark = mat(0x2c3044), accent = mat(tint);
    body.add(box(0.5, 0.4, 0.46, steel, 0, 0.2, 0), box(0.52, 0.06, 0.48, accent, 0, 0.05, 0), box(0.38, 0.28, 0.36, steel, 0, 0.56, 0), box(0.2, 0.04, 0.2, dark, 0, 0.41, 0));
    P.wheels = new THREE.Group();
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) P.wheels.add(mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.08, 16).rotateZ(Math.PI / 2), dark, sx * 0.3, -0.03, sz * 0.15));
    P.camera = new THREE.Group();
    P.camera.add(mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.06, 20).rotateX(Math.PI / 2), dark, 0, 0.58, -0.2), mesh(new THREE.SphereGeometry(0.065, 16, 12), mat(0x22d3ee, { emissive: 0x22d3ee, emissiveIntensity: 0.9 }), 0, 0.58, -0.22));
    P.arm = new THREE.Group();
    P.arm.add(box(0.08, 0.08, 0.08, dark, 0.29, 0.3, 0), box(0.07, 0.07, 0.4, accent, 0.33, 0.3, -0.2), box(0.03, 0.12, 0.1, dark, 0.28, 0.3, -0.44), box(0.03, 0.12, 0.1, dark, 0.38, 0.3, -0.44));
    P.speaker = new THREE.Group();
    P.speaker.add(cyl(0.012, 0.012, 0.22, dark, 0.1, 0.8, 0.08, 8), mesh(new THREE.SphereGeometry(0.04, 10, 8), mat(0xe5484d, { emissive: 0xe5484d, emissiveIntensity: 0.6 }), 0.1, 0.92, 0.08), mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.02, 16).rotateX(Math.PI / 2), dark, 0, 0.22, -0.235));
    P.sprayer = new THREE.Group();
    P.sprayer.add(cyl(0.07, 0.07, 0.2, mat(0x8e4ec6), -0.31, 0.3, 0), mesh(new THREE.CylinderGeometry(0.02, 0.04, 0.14, 10).rotateX(Math.PI / 2), dark, -0.31, 0.38, -0.12));
    P.radio = new THREE.Group();
    P.radio.add(cyl(0.012, 0.012, 0.34, dark, 0.14, 0.87, 0.1), mesh(new THREE.SphereGeometry(0.04, 10, 8), mat(0x51cf66, { emissive: 0x51cf66, emissiveIntensity: 1 }), 0.14, 1.05, 0.1));
    Object.keys(CHIP_HEX).forEach((k, i) => { P[k] = box(0.07, 0.07, 0.03, mat(CHIP_HEX[k], { emissive: CHIP_HEX[k], emissiveIntensity: 0.8 }), -0.15 + (i % 4) * 0.1, 0.3 - Math.floor(i / 4) * 0.1, 0.24); });
    for (const p of Object.values(P)) { body.add(p); p.visible = false; p.scale.setScalar(0.001); }
    g.add(body);
    g.scale.setScalar(1.4);
    g.userData = { body, P };
    return g;
  }
  syncParts(instant) {
    for (const b of this.bots) for (const [k, o] of Object.entries(b.g.userData.P)) {
      const on = b.r.parts.has(k);
      o.userData.target = on ? 1 : 0.001;
      if (on) o.visible = true;
      if (instant) { o.scale.setScalar(o.userData.target); o.visible = on; }
    }
  }
  event(name, data, r) { const b = this.bots.find((x) => x.r === r) || this.bots[0]; b.fx = { name, t: 0 }; }
  headScreen() {
    const v = this.robot.position.clone(); v.y += 1.6; v.project(this.camera);
    const r = this.canvas.getBoundingClientRect();
    return { x: (v.x * 0.5 + 0.5) * r.width, y: (-v.y * 0.5 + 0.5) * r.height };
  }
  frame() {
    const c = this.canvas, wpx = c.clientWidth, hpx = c.clientHeight;
    if (!wpx || !hpx) return;
    if (c.width !== Math.floor(wpx * this.renderer.getPixelRatio()) || this._h !== hpx) { this.renderer.setSize(wpx, hpx, false); this._h = hpx; this.camera.aspect = wpx / hpx; }
    const dt = Math.min(this.clock.getDelta(), 0.05), k = 1 - Math.exp(-dt * 12), o = this.orbit;
    // keep the whole room in view on narrow screens
    const dist = o.dist * Math.max(1, 1.15 / this.camera.aspect);
    this.camera.position.set(Math.sin(o.az) * Math.sin(o.pol) * dist, Math.cos(o.pol) * dist, Math.cos(o.az) * Math.sin(o.pol) * dist);
    this.camera.lookAt(0, 0, 0);
    this.camera.updateProjectionMatrix();
    if (!this.world) return;
    const w = this.world;
    for (const bt of this.bots) {
    const r = bt.r, R = bt.g, { body, P } = R.userData, main = bt === this.bots[0];
    // name tag: shown when Bolt sees the robot, or senses it by radio
    if (bt.tag) { bt.tag.visible = w.hears(w.robot, r) || (w.robot.parts.has('camera') && (!w.def.sight || w.sees(w.robot, r.x, r.y))); bt.tag.position.set(R.position.x, R.position.y + 1.75, R.position.z); }
    R.position.lerp(this.pos(r.x, r.y), k);
    let target = -r.dir * Math.PI / 2, d = target - R.rotation.y;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    R.rotation.y += d * k;
    for (const p of Object.values(P)) { const s = p.scale.x + (p.userData.target - p.scale.x) * k; p.scale.setScalar(s); if (s < 0.01 && p.userData.target < 0.01) p.visible = false; }
    const lift = r.parts.has('wheels') ? 0.16 : 0;
    bt.lift = lift;
    bt.fx.t += dt;
    let by = lift, shake = 0;
    const f = bt.fx;
    if (f.name === 'happy' || f.name === 'dance' || f.name === 'win') { if (f.t < 1.2) by += Math.abs(Math.sin(f.t * 10)) * 0.18; else f.name = null; }
    else if (f.name === 'error' || f.name === 'sad') { if (f.t < 0.5) shake = Math.sin(f.t * 50) * 0.04; else f.name = null; }
    else if (f.name === 'radio') { if (f.t < 0.9) by += Math.sin(f.t * 14) * 0.03 + 0.05; else f.name = null; }
    else if (f.name === 'ask') { if (f.t < 0.8) body.rotation.z = Math.sin(f.t * 8) * 0.12; else { f.name = null; body.rotation.z = 0; } }
    body.position.y += (by - body.position.y) * Math.min(1, k * 2);
    body.position.x = shake;
    body.rotation.x += ((main && this.dead ? 0.35 : 0) - body.rotation.x) * k;
    }
    for (const e of w.ents) {
      const g = this.ents.get(e.id);
      if (w.def.sight) g.visible = w.robot.known.has(e.id);
      let tp = this.pos(e.x, e.y), ts = 1;
      if (e.held) { const hb = this.bots.find((b) => b.r === e.holder) || this.bots[0], R = hb.g, lift = hb.lift || 0; tp = R.position.clone().add(new THREE.Vector3(0.46, 0.5 + lift * 1.4, -0.66).multiplyScalar(R.scale.x / 1.4).applyAxisAngle(new THREE.Vector3(0, 1, 0), R.rotation.y)); ts = 0.6; }
      else if (e.inBin) { tp.y += 0.15; ts = 0.45; }
      g.position.lerp(tp, e.held ? Math.min(1, k * 2.5) : k);
      g.scale.setScalar(g.scale.x + (ts - g.scale.x) * k);
      if (e.type !== 'battery' && e.type !== 'bin' && e.type !== 'door' && e.type !== 'lamp' && e.type !== 'plant' && e.type !== 'window' && e.type !== 'lift') g.userData.cm.color.lerp(new THREE.Color(HEX[e.color] ?? 0x9aa0b4), k);
      if (e.type === 'battery') g.userData.cm.color.lerp(new THREE.Color(e.empty ? 0x5b6072 : 0x1f9d55), k);
      if (e.type === 'bin' && e.color) g.userData.cm.color.lerp(new THREE.Color(HEX[e.color]), k);
      if (e.type === 'plate') { const p = g.userData.top; p.position.y += ((e.pressed ? 0.025 : 0.05) - p.position.y) * k; g.userData.cm.emissive.copy(g.userData.cm.color); g.userData.cm.emissiveIntensity = e.pressed ? 0.7 : 0.05; }
      if (e.type === 'button' && e.on != null) { g.userData.cm.emissive.copy(g.userData.cm.color); g.userData.cm.emissiveIntensity = e.on ? 0.9 : 0; }
      if (e.type === 'pad') g.userData.cm.emissive.copy(g.userData.cm.color);
      if (e.type === 'door') { const p = g.userData.panel; p.position.y += ((e.open ? -0.46 : 0.5) - p.position.y) * k; }
      if (e.type === 'lamp') { g.userData.bulb.emissiveIntensity += ((e.on ? 1.6 : 0) - g.userData.bulb.emissiveIntensity) * k; g.userData.light.intensity += ((e.on ? 6 : 0) - g.userData.light.intensity) * k; }
    }
    for (const f of this.fog) f.visible = !w.robot.cells.has(f.userData.key);
    this.renderer.render(this.scene, this.camera);
  }
}

const ELEV = 1.9;
function nameTag(name) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const x = c.getContext('2d');
  x.font = '600 34px system-ui, sans-serif';
  const tw = Math.min(236, x.measureText(name).width + 44);
  x.fillStyle = 'rgba(11,14,26,.82)'; x.beginPath(); x.roundRect((256 - tw) / 2, 6, tw, 52, 26); x.fill();
  x.fillStyle = '#e8ecff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(name, 128, 34, 220);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
  sp.scale.set(1.6, 0.4, 1); sp.renderOrder = 10;
  return sp;
}
