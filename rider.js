// 騎馬武者と馬のモデル（手続き生成）と歩様アニメーション
import * as THREE from 'three';

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[(Math.random() * a.length) | 0];
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;

// =====================================================================
// 共有アトラス（小札と威糸・毛並み・金属・無地・組紐）
// 色は頂点色で与え、テクスチャは陰影と細部だけを担う
// =====================================================================
const R = {
  LACE: [0, 0.5, 0.5, 1],
  HAIR: [0.5, 0.5, 1, 1],
  PLAIN: [0.03, 0.03, 0.22, 0.22],
  METAL: [0.28, 0.03, 0.47, 0.22],
  CORD: [0.5, 0, 1, 0.5],
};
function makeAtlas() {
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, S, S);
  // 小札（こざね）と威糸（おどしいと）：左上 512x512
  x.fillStyle = '#e6e6e6'; x.fillRect(0, 0, 512, 512);
  const rows = 10, rh = 512 / rows;
  for (let r = 0; r < rows; r++) {
    const y0 = r * rh;
    // 縦に並ぶ威糸（組紐の斜め模様）
    for (let cx = 0; cx < 512; cx += 12) {
      x.fillStyle = '#f2f2f2'; x.fillRect(cx + 1, y0, 9, rh);
      x.strokeStyle = 'rgba(0,0,0,.16)'; x.lineWidth = 1.2;
      for (let yy = y0; yy < y0 + rh; yy += 4) { x.beginPath(); x.moveTo(cx + 1, yy); x.lineTo(cx + 10, yy + 3); x.stroke(); }
      x.fillStyle = 'rgba(0,0,0,.45)'; x.fillRect(cx + 10, y0, 2, rh);
    }
    // 漆塗りの小札頭（黒い帯）と光沢
    x.fillStyle = '#151515'; x.fillRect(0, y0, 512, rh * 0.2);
    x.fillStyle = 'rgba(255,255,255,.35)'; x.fillRect(0, y0 + 2, 512, 2);
    for (let cx = 6; cx < 512; cx += 12) { x.fillStyle = '#d8c070'; x.fillRect(cx, y0 + rh * 0.08, 2, 2); }
  }
  // 毛並み：右上
  x.fillStyle = '#ececec'; x.fillRect(512, 0, 512, 512);
  for (let i = 0; i < 6000; i++) {
    const px = 512 + Math.random() * 512, py = Math.random() * 512, v = 200 + Math.random() * 55 | 0;
    x.strokeStyle = `rgba(${v},${v},${v},.5)`; x.lineWidth = 1;
    x.beginPath(); x.moveTo(px, py); x.lineTo(px + rand(-2, 2), py + rand(6, 16)); x.stroke();
  }
  // 金属（鉄錆地・漆）：左下の一部
  const mx = 0.28 * S, my = S - 0.22 * S, mw = 0.19 * S;
  x.fillStyle = '#c8c8c8'; x.fillRect(mx, my, mw, mw);
  for (let i = 0; i < 1500; i++) { const v = 150 + Math.random() * 100 | 0; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(mx + Math.random() * mw, my + Math.random() * mw, 2, 2); }
  // 組紐：右下
  x.fillStyle = '#eeeeee'; x.fillRect(512, 512, 512, 512);
  x.strokeStyle = 'rgba(0,0,0,.18)'; x.lineWidth = 3;
  for (let i = -512; i < 512; i += 10) { x.beginPath(); x.moveTo(512 + i, 512); x.lineTo(512 + i + 512, 1024); x.stroke(); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
let SHARED = null;
function sharedMaterial() {
  if (!SHARED) SHARED = new THREE.MeshStandardMaterial({ map: makeAtlas(), vertexColors: true, roughness: 0.62, metalness: 0.04 });
  return SHARED;
}

// =====================================================================
// ジオメトリ道具
// =====================================================================
// 断面（楕円）を経路に沿って並べた筒。sections: [{c, rx, ry}]
function smoothSections(secs, k) {
  if (secs.length < 3 || k <= 1) return secs;
  const cc = new THREE.CatmullRomCurve3(secs.map(s => s.c), false, 'centripetal');
  const rc = new THREE.CatmullRomCurve3(secs.map((s, i) => V(s.rx, s.ry, i)), false, 'catmullrom', 0.5);
  const n = (secs.length - 1) * k + 1, out = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const r = rc.getPoint(t);
    out.push({ c: cc.getPoint(t), rx: Math.max(0.005, r.x), ry: Math.max(0.005, r.y) });
  }
  return out;
}
function loft(sections, radial = 12, caps = true, side = V(1, 0, 0), k = 3) {
  sections = smoothSections(sections, k);
  const pos = [], uv = [], idx = [];
  const n = sections.length;
  for (let j = 0; j < n; j++) {
    const s = sections[j];
    const a = sections[Math.max(0, j - 1)].c, b = sections[Math.min(n - 1, j + 1)].c;
    const T = b.clone().sub(a).normalize();
    const X = side.clone().addScaledVector(T, -side.dot(T)).normalize();
    const Y = new THREE.Vector3().crossVectors(T, X).normalize();
    for (let i = 0; i <= radial; i++) {
      const ang = (i / radial) * TAU;
      const p = s.c.clone().addScaledVector(X, Math.cos(ang) * s.rx).addScaledVector(Y, Math.sin(ang) * s.ry);
      pos.push(p.x, p.y, p.z); uv.push(i / radial, j / (n - 1));
    }
  }
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < radial; i++) {
    const a = j * (radial + 1) + i, b = a + radial + 1;
    idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  if (caps) {
    for (const [j, flip] of [[0, true], [n - 1, false]]) {
      const ci = pos.length / 3; const c = sections[j].c;
      pos.push(c.x, c.y, c.z); uv.push(0.5, j / (n - 1));
      for (let i = 0; i < radial; i++) {
        const a = j * (radial + 1) + i;
        if (flip) idx.push(ci, a + 1, a); else idx.push(ci, a, a + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
const S = (x, y, z, rx, ry) => ({ c: V(x, y, z), rx, ry });

// 部品：色（固定色 or 頂点ごとの関数）とアトラス領域を与える
function part(g, color, region = R.PLAIN) {
  if (g.index === null) g.setIndex([...Array(g.attributes.position.count).keys()]);
  const n = g.attributes.position.count;
  const uv = g.attributes.uv;
  const [u0, v0, u1, v1] = region;
  for (let i = 0; i < n; i++) {
    const u = THREE.MathUtils.clamp(uv.getX(i) % 1.0001, 0, 1), v = THREE.MathUtils.clamp(uv.getY(i) % 1.0001, 0, 1);
    uv.setXY(i, u0 + u * (u1 - u0), v0 + v * (v1 - v0));
  }
  const col = new Float32Array(n * 3), c = new THREE.Color(), p = new THREE.Vector3(), nn = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    if (typeof color === 'function') {
      p.fromBufferAttribute(g.attributes.position, i); nn.fromBufferAttribute(g.attributes.normal, i);
      c.copy(color(p, nn));
    } else c.set(color);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
function merge(geos) {
  let nv = 0, ni = 0;
  for (const g of geos) { nv += g.attributes.position.count; ni += g.index.count; }
  const out = { position: new Float32Array(nv * 3), normal: new Float32Array(nv * 3), uv: new Float32Array(nv * 2), color: new Float32Array(nv * 3) };
  const idx = new Uint32Array(ni);
  let vo = 0, io = 0;
  for (const g of geos) {
    out.position.set(g.attributes.position.array, vo * 3);
    out.normal.set(g.attributes.normal.array, vo * 3);
    out.uv.set(g.attributes.uv.array, vo * 2);
    out.color.set(g.attributes.color.array, vo * 3);
    for (let i = 0; i < g.index.count; i++) idx[io + i] = g.index.array[i] + vo;
    io += g.index.count; vo += g.attributes.position.count;
  }
  const m = new THREE.BufferGeometry();
  for (const [k, a] of Object.entries(out)) m.setAttribute(k, new THREE.BufferAttribute(a, k === 'uv' ? 2 : 3));
  m.setIndex(new THREE.BufferAttribute(idx, 1));
  m.computeBoundingSphere();
  return m;
}
function xf(g, { p = V(0, 0, 0), r = [0, 0, 0], s = [1, 1, 1] } = {}) {
  g.applyMatrix4(new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), V(...s)));
  return g;
}
// 2点を結ぶ円柱
function rod(a, b, r0, r1 = r0, seg = 6) {
  const d = b.clone().sub(a), L = d.length();
  const g = new THREE.CylinderGeometry(r1, r0, L, seg, 1, false).translate(0, L / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()));
  return g.translate(a.x, a.y, a.z);
}
function tube(points, r, seg = 24) {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), seg, r, 5, false);
}
// 房（ふさ）：根元が細く、先に広がる毛束
function tassel(p, len, r) {
  return new THREE.ConeGeometry(r, len, 7, 1).rotateX(Math.PI).translate(p.x, p.y - len / 2, p.z);
}
function mesh(geo, cast = true) {
  const m = new THREE.Mesh(geo, sharedMaterial());
  m.castShadow = cast; m.receiveShadow = false;
  return m;
}

// =====================================================================
// 毛色
// =====================================================================
const COATS = [
  { name: '鹿毛', body: 0x6e3a1c, points: 0x16100c, mane: 0x16100c, w: 4 },
  { name: '黒鹿毛', body: 0x3a2114, points: 0x110c09, mane: 0x110c09, w: 3 },
  { name: '栗毛', body: 0x8e4f22, points: 0x8e4f22, mane: 0xa8682e, w: 3 },
  { name: '栃栗毛', body: 0x5a2e16, points: 0x5a2e16, mane: 0x6a3a1c, w: 1 },
  { name: '青毛', body: 0x261d18, points: 0x14100d, mane: 0x0d0b0a, w: 2 },
  { name: '芦毛', body: 0xb3ada6, points: 0x8a8580, mane: 0x9a958f, w: 2 },
];
function pickCoat() {
  const tot = COATS.reduce((s, c) => s + c.w, 0); let r = Math.random() * tot;
  for (const c of COATS) { r -= c.w; if (r <= 0) return c; }
  return COATS[0];
}
const TACK_COLORS = [0xb81c1c, 0xc8461a, 0x7a1f8f, 0xd8a21b, 0x1d5aa8, 0xb81c1c, 0xc41e3a];

// =====================================================================
// 馬
// =====================================================================
function buildHorse(root, opt) {
  const coat = opt.coat;
  const body = new THREE.Color(coat.body), pts = new THREE.Color(coat.points), mane = new THREE.Color(coat.mane);
  const tack = new THREE.Color(opt.tackColor), lacquer = new THREE.Color(0x15110e), gold = new THREE.Color(0xc9a043);
  const white = new THREE.Color(0xeeeae2);
  const shade = (p) => body.clone().multiplyScalar(0.92 + Math.min(0.16, Math.max(-0.1, (p.y - 1.25) * 0.35)));

  const bodyG = new THREE.Group(); root.add(bodyG);
  const parts = [];
  // 胴：臀部から胸まで（上端・下端・半幅）
  const torso = [[-0.9, 1.47, 1.25, 0.1], [-0.82, 1.55, 1.07, 0.24], [-0.64, 1.58, 0.98, 0.3], [-0.42, 1.55, 0.99, 0.29],
    [-0.15, 1.52, 0.92, 0.3], [0.15, 1.53, 0.88, 0.31], [0.4, 1.58, 0.88, 0.29], [0.6, 1.63, 0.95, 0.25],
    [0.75, 1.58, 1.05, 0.21], [0.86, 1.45, 1.14, 0.15], [0.92, 1.33, 1.22, 0.06]];
  parts.push(part(loft(torso.map(([z, t, b, w]) => S(0, (t + b) / 2, z, w, (t - b) / 2)), 22, true, V(1, 0, 0), 4), shade, R.HAIR));
  // 鞍下（郷の色）・鞍（前輪・後輪）・障泥（あおり）
  parts.push(part(xf(new THREE.BoxGeometry(0.7, 0.05, 0.62), { p: V(0, 1.585, 0.08) }), new THREE.Color(opt.gouColor)));
  parts.push(part(xf(new THREE.BoxGeometry(0.34, 0.07, 0.44), { p: V(0, 1.64, 0.08) }), lacquer, R.METAL));
  for (const [z, h] of [[0.31, 1.0], [-0.15, 1.15]]) {
    parts.push(part(xf(new THREE.TorusGeometry(0.2, 0.035, 6, 14, Math.PI), { p: V(0, 1.56, z), s: [1, h, 1] }), lacquer, R.METAL));
    parts.push(part(xf(new THREE.TorusGeometry(0.2, 0.012, 4, 14, Math.PI), { p: V(0, 1.56, z + 0.03), s: [1.02, h * 1.02, 1] }), gold));
  }
  for (const sx of [-1, 1]) {
    const aori = xf(new THREE.BoxGeometry(0.03, 0.55, 0.5, 1, 4, 4), { p: V(sx * 0.335, 1.26, 0.06), r: [0, 0, sx * 0.08] });
    parts.push(part(aori, (p) => new THREE.Color(0x2a1a10).multiplyScalar(0.8 + Math.abs(Math.sin(p.z * 30 + p.y * 18)) * 0.3), R.HAIR));
  }
  // 胸繋（むながい）と尻繋（しりがい）、華やかな房
  const strap = (points) => parts.push(part(tube(points, 0.022), tack, R.CORD));
  strap([V(0.3, 1.5, 0.32), V(0.27, 1.27, 0.66), V(0, 1.16, 0.87), V(-0.27, 1.27, 0.66), V(-0.3, 1.5, 0.32)]);
  strap([V(0.3, 1.55, -0.18), V(0.33, 1.4, -0.58), V(0.22, 1.36, -0.84), V(0, 1.42, -0.92), V(-0.22, 1.36, -0.84), V(-0.33, 1.4, -0.58), V(-0.3, 1.55, -0.18)]);
  const tc = (p) => tack.clone().multiplyScalar(0.75 + Math.random() * 0.35);
  for (let i = 0; i < 5; i++) {
    const a = (i / 4 - 0.5) * 1.6;
    parts.push(part(tassel(V(Math.sin(a) * 0.3, 1.17 + Math.abs(a) * 0.08, 0.86 - Math.abs(a) * 0.12), 0.26, 0.06), tc, R.CORD));
  }
  for (const sx of [-1, 1]) for (let i = 0; i < 6; i++) {
    const t = i / 5;
    const p = V(sx * (0.33 - t * 0.12), 1.4 - Math.sin(t * Math.PI) * 0.03, -0.3 - t * 0.55);
    parts.push(part(tassel(p, 0.3 + Math.random() * 0.1, 0.065), tc, R.CORD));
  }
  bodyG.add(mesh(merge(parts)));

  // 首と頭
  const neckG = new THREE.Group(); neckG.position.set(0, 1.45, 0.72); bodyG.add(neckG);
  const np = [];
  const neck = [S(0, -0.08, -0.05, 0.18, 0.3), S(0, 0.15, 0.13, 0.15, 0.25), S(0, 0.38, 0.27, 0.13, 0.2), S(0, 0.56, 0.37, 0.115, 0.16), S(0, 0.68, 0.44, 0.105, 0.135)];
  np.push(part(loft(neck, 18), shade, R.HAIR));
  const blaze = Math.random() < 0.4;
  const headCol = (p, n) => (blaze && Math.abs(p.x) < 0.03 && n.z > 0.2 && n.y > -0.3) ? white : body.clone().multiplyScalar(0.95);
  const head = [S(0, 0.7, 0.45, 0.1, 0.14), S(0, 0.665, 0.56, 0.12, 0.165), S(0, 0.57, 0.67, 0.1, 0.13), S(0, 0.43, 0.77, 0.083, 0.105), S(0, 0.31, 0.84, 0.078, 0.095), S(0, 0.25, 0.87, 0.05, 0.06)];
  np.push(part(loft(head, 16), headCol, R.HAIR));
  // 耳・目
  for (const sx of [-1, 1]) {
    np.push(part(xf(new THREE.ConeGeometry(0.035, 0.13, 6), { p: V(sx * 0.06, 0.83, 0.47), r: [-0.3, 0, sx * -0.25] }), body));
    np.push(part(xf(new THREE.SphereGeometry(0.022, 6, 4), { p: V(sx * 0.098, 0.64, 0.6) }), new THREE.Color(0x0a0807)));
  }
  // たてがみと前髪
  const crest = [V(0, 0.8, 0.43), V(0, 0.62, 0.33), V(0, 0.4, 0.2), V(0, 0.16, 0.02), V(0, 0.0, -0.12)];
  for (let i = 0; i < crest.length - 1; i++) {
    const a = crest[i].clone().add(V(0.025, 0, -0.03)), b = crest[i + 1].clone().add(V(0.025, 0, -0.03));
    np.push(part(rod(a, b, 0.05, 0.06, 5), mane, R.HAIR));
  }
  np.push(part(xf(new THREE.ConeGeometry(0.05, 0.16, 6), { p: V(0, 0.75, 0.56), r: [2.2, 0, 0] }), mane, R.HAIR));
  // 面繋（おもがい）・鼻革・額の房
  np.push(part(xf(new THREE.TorusGeometry(0.092, 0.014, 4, 16), { p: V(0, 0.43, 0.78), r: [-0.95, 0, 0], s: [1, 1.15, 1] }), tack, R.CORD));
  np.push(part(xf(new THREE.TorusGeometry(0.115, 0.014, 4, 16), { p: V(0, 0.66, 0.5), r: [0.25, 0, 0], s: [1, 1.25, 1] }), tack, R.CORD));
  np.push(part(rod(V(0.1, 0.66, 0.52), V(0.08, 0.43, 0.8), 0.012), tack, R.CORD));
  np.push(part(rod(V(-0.1, 0.66, 0.52), V(-0.08, 0.43, 0.8), 0.012), tack, R.CORD));
  np.push(part(tassel(V(0, 0.7, 0.62), 0.16, 0.05), tc, R.CORD));
  np.push(part(tassel(V(0, 0.46, 0.66), 0.22, 0.055), tc, R.CORD));
  neckG.add(mesh(merge(np)));
  neckG.userData.bit = V(0, 0.32, 0.86);

  // 尾
  const tailG = new THREE.Group(); tailG.position.set(0, 1.47, -0.9); bodyG.add(tailG);
  tailG.add(mesh(merge([part(loft([S(0, 0, 0, 0.05, 0.05), S(0, -0.12, -0.08, 0.06, 0.05), S(0, -0.4, -0.13, 0.1, 0.06), S(0, -0.75, -0.12, 0.12, 0.05), S(0, -1.0, -0.08, 0.06, 0.03)], 8), mane, R.HAIR)])));

  // 脚（上腕/下腿・管・繋ぎと蹄）
  const sock = Math.random() < 0.35 ? (Math.random() * 4 | 0) : -1;
  const legs = [];
  const defs = [
    { id: 'LF', x: 0.15, y: 1.01, z: 0.55, front: true }, { id: 'RF', x: -0.15, y: 1.01, z: 0.55, front: true },
    { id: 'LH', x: 0.17, y: 0.99, z: -0.45, front: false }, { id: 'RH', x: -0.17, y: 0.99, z: -0.45, front: false },
  ];
  defs.forEach((d, li) => {
    const lowCol = (p) => {
      const c = (coat.points !== coat.body) ? pts.clone() : body.clone().multiplyScalar(0.92);
      return c;
    };
    const up = new THREE.Group(); up.position.set(d.x, d.y, d.z); bodyG.add(up);
    let upGeo, lowLen, kneeP;
    if (d.front) {
      upGeo = loft([S(0, 0.18, 0, 0.1, 0.16), S(0, 0, 0.01, 0.085, 0.11), S(0, -0.18, 0.01, 0.068, 0.08), S(0, -0.34, 0.015, 0.055, 0.06), S(0, -0.46, 0.02, 0.05, 0.058)], 10);
      kneeP = V(0, -0.46, 0.02); lowLen = 0.33;
    } else {
      upGeo = loft([S(0, 0.24, 0.06, 0.12, 0.2), S(0, 0, 0, 0.09, 0.14), S(0, -0.2, -0.08, 0.068, 0.1), S(0, -0.42, -0.16, 0.05, 0.075)], 10);
      kneeP = V(0, -0.42, -0.16); lowLen = 0.36;
    }
    up.add(mesh(merge([part(upGeo, (p) => (d.front || p.y > -0.3) ? shade(V(0, 1.1 + p.y, 0)) : lowCol(p), R.HAIR)])));
    const low = new THREE.Group(); low.position.copy(kneeP); up.add(low);
    low.add(mesh(merge([part(loft([S(0, 0.02, 0, 0.05, 0.06), S(0, -0.06, 0, 0.044, 0.052), S(0, -lowLen + 0.05, 0, 0.042, 0.05), S(0, -lowLen, 0, 0.05, 0.062)], 8), lowCol, R.HAIR)])));
    const fet = new THREE.Group(); fet.position.set(0, -lowLen, 0); low.add(fet);
    const isSock = sock >= 0 && (li === sock || (sock === 3 && li === 2));
    fet.add(mesh(merge([
      part(loft([S(0, 0.01, 0, 0.048, 0.058), S(0, -0.07, 0.025, 0.042, 0.048), S(0, -0.12, 0.05, 0.045, 0.05)], 8), isSock ? white : lowCol(V()), R.HAIR),
      part(xf(new THREE.CylinderGeometry(0.052, 0.068, 0.09, 10), { p: V(0, -0.16, 0.065), r: [0.25, 0, 0] }), new THREE.Color(0x26201b), R.METAL),
    ])));
    legs.push({ ...d, up, low, fet, off: 0 });
  });
  return { bodyG, neckG, tailG, legs };
}

// =====================================================================
// 騎馬武者
// =====================================================================
const ARMOR_LACE = [0xb3201b, 0x1d3f8a, 0x1a1a1a, 0xe8e4da, 0x6b2a8a, 0x2a6a3a, 0xd28a1a, 0x8a1f1f, 0x2b4f7a];
const HAKAMA = [0x2a2a3a, 0x4a3a2a, 0x6a2a2a, 0x2a3a2a, 0x3a3a4a];

function buildWarrior(horseBody, opt) {
  const lace = new THREE.Color(opt.lace), lacquer = new THREE.Color(0x14110f), iron = new THREE.Color(0x2d2b29);
  const gold = new THREE.Color(0xd2a63e), skin = new THREE.Color(0xd2a07a), hakama = new THREE.Color(pick(HAKAMA));
  const gou = new THREE.Color(opt.gouColor);
  const riderG = new THREE.Group(); riderG.position.set(0, 1.7, 0.06); horseBody.add(riderG);
  const P = [];
  // 胴（小札の威し）
  P.push(part(loft([S(0, 0.04, 0, 0.16, 0.12), S(0, 0.16, 0.0, 0.17, 0.125), S(0, 0.3, 0.01, 0.195, 0.14), S(0, 0.42, 0.0, 0.205, 0.14), S(0, 0.5, -0.01, 0.17, 0.12)], 14, true), lace, R.LACE));
  P.push(part(xf(new THREE.BoxGeometry(0.3, 0.08, 0.05), { p: V(0, 0.47, 0.13), r: [-0.2, 0, 0] }), lacquer, R.METAL)); // 胸板
  P.push(part(xf(new THREE.TorusGeometry(0.155, 0.022, 5, 16), { p: V(0, 0.06, 0), r: [Math.PI / 2, 0, 0], s: [1, 0.78, 1] }), gou, R.CORD)); // 上帯
  // 草摺（くさずり）
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.5;
    const g = xf(new THREE.BoxGeometry(0.17, 0.26, 0.02, 1, 3, 1), { p: V(Math.sin(a) * 0.19, -0.08, Math.cos(a) * 0.15), r: [Math.cos(a) * 0.35, a, -Math.sin(a) * 0.35] });
    P.push(part(g, lace, R.LACE));
  }
  // 袖（そで）
  for (const sx of [-1, 1]) {
    const g = new THREE.CylinderGeometry(0.33, 0.33, 0.3, 8, 3, true, -0.35, 0.7);
    xf(g, { p: V(sx * -0.08, 0.35, 0), r: [0, sx > 0 ? Math.PI / 2 : -Math.PI / 2, sx * 0.15] });
    P.push(part(g, lace, R.LACE));
  }
  // 首・顔・面頬
  P.push(part(rod(V(0, 0.5, 0), V(0, 0.62, 0.01), 0.055), skin));
  P.push(part(xf(new THREE.SphereGeometry(0.1, 12, 9), { p: V(0, 0.7, 0.01), s: [0.92, 1.08, 1] }), skin));
  const menpo = Math.random() < 0.6;
  if (menpo) P.push(part(xf(new THREE.SphereGeometry(0.104, 10, 6, Math.PI / 2 - 1.2, 2.4, Math.PI * 0.5, Math.PI * 0.42), { p: V(0, 0.7, 0.015) }), Math.random() < 0.5 ? new THREE.Color(0x5a1410) : lacquer, R.METAL));
  // 兜：鉢・錣・吹返し・前立
  P.push(part(xf(new THREE.SphereGeometry(0.125, 14, 8, 0, TAU, 0, Math.PI * 0.52), { p: V(0, 0.75, 0), s: [1, 0.95, 1.1] }), iron, R.METAL));
  for (let k = 0; k < 16; k++) { // 篠垂・筋
    const a = (k / 16) * TAU;
    P.push(part(xf(new THREE.TorusGeometry(0.126, 0.004, 3, 10, Math.PI / 2), { p: V(0, 0.75, 0), r: [0, a, Math.PI / 2], s: [1.1, 0.95, 1] }), gold));
  }
  for (let k = 0; k < 3; k++) {
    const g = new THREE.CylinderGeometry(0.15 + k * 0.035, 0.18 + k * 0.035, 0.065, 14, 1, true, Math.PI * 0.72, Math.PI * 1.56);
    P.push(part(xf(g, { p: V(0, 0.74 - k * 0.055, -0.01) }), k === 0 ? lacquer : lace, k === 0 ? R.METAL : R.LACE));
  }
  for (const sx of [-1, 1]) P.push(part(xf(new THREE.BoxGeometry(0.02, 0.07, 0.06), { p: V(sx * 0.15, 0.74, 0.09), r: [0, sx * 0.6, 0] }), lacquer, R.METAL));
  const crestType = Math.random();
  if (crestType < 0.45) { // 三日月
    P.push(part(xf(new THREE.TorusGeometry(0.2, 0.018, 5, 20, Math.PI * 0.9), { p: V(0, 1.0, 0.13), r: [0, 0, Math.PI * 1.05] }), gold));
  } else if (crestType < 0.8) { // 鍬形
    for (const sx of [-1, 1]) P.push(part(tube([V(sx * 0.03, 0.8, 0.13), V(sx * 0.12, 0.9, 0.15), V(sx * 0.17, 1.04, 0.14)], 0.012, 8), gold));
    P.push(part(xf(new THREE.CircleGeometry(0.035, 10), { p: V(0, 0.82, 0.135) }), gold));
  } else { // 日輪
    P.push(part(xf(new THREE.CylinderGeometry(0.08, 0.08, 0.01, 18), { p: V(0, 0.9, 0.11), r: [Math.PI / 2, 0, 0] }), Math.random() < 0.5 ? gold : new THREE.Color(0xc41e1e)));
  }
  // 脚：佩楯・臑当・鐙（あぶみ）
  for (const sx of [-1, 1]) {
    const hip = V(sx * 0.13, 0.02, 0.02), knee = V(sx * 0.37, -0.2, 0.3), ankle = V(sx * 0.38, -0.6, 0.16);
    P.push(part(rod(hip, knee, 0.085, 0.07, 8), hakama));
    P.push(part(xf(new THREE.BoxGeometry(0.17, 0.03, 0.28), { p: hip.clone().lerp(knee, 0.5).add(V(sx * 0.04, 0.06, 0)), r: [0.6, 0, sx * -0.5] }), lace, R.LACE));
    P.push(part(rod(knee, ankle, 0.062, 0.05, 8), hakama));
    P.push(part(rod(knee.clone().add(V(0, -0.03, 0.03)), ankle.clone().add(V(0, 0.05, 0.03)), 0.068, 0.058, 8), iron, R.METAL));
    P.push(part(xf(new THREE.BoxGeometry(0.1, 0.07, 0.26), { p: ankle.clone().add(V(0, -0.05, 0.05)) }), lacquer, R.METAL));
    P.push(part(rod(ankle.clone().add(V(-sx * 0.02, 0.0, 0.0)), V(sx * 0.3, 0.0, 0.08), 0.008), new THREE.Color(0x2a1a10)));
  }
  // 旗指物の受筒と竿
  P.push(part(rod(V(0, 0.15, -0.16), V(0, 0.55, -0.19), 0.03), lacquer, R.METAL));
  P.push(part(rod(V(0, 0.15, -0.19), V(0, 2.75, -0.24), 0.018, 0.013, 5), new THREE.Color(0x2a1d12)));
  P.push(part(rod(V(0, 2.65, -0.235), V(-0.55, 2.65, -0.235), 0.012, 0.01, 4), new THREE.Color(0x2a1d12)));
  riderG.add(mesh(merge(P)));

  // 腕（肩→肘→手）
  const arm = (sx) => {
    const sh = new THREE.Group(); sh.position.set(sx * 0.2, 0.44, 0); riderG.add(sh);
    sh.add(mesh(merge([part(rod(V(0, 0.02, 0), V(0, -0.27, 0), 0.058, 0.05, 8), new THREE.Color(0x24211f), R.METAL),
      part(xf(new THREE.SphereGeometry(0.075, 8, 6), { p: V(0, 0, 0) }), lace, R.LACE)])));
    const el = new THREE.Group(); el.position.set(0, -0.27, 0); sh.add(el);
    const fp = [part(rod(V(0, 0, 0), V(0, -0.25, 0), 0.048, 0.04, 8), iron, R.METAL),
      part(xf(new THREE.SphereGeometry(0.045, 8, 6), { p: V(0, -0.29, 0), s: [0.9, 1.1, 0.8] }), new THREE.Color(0x1e1a17))];
    el.add(mesh(merge(fp)));
    const hand = new THREE.Group(); hand.position.set(0, -0.29, 0); el.add(hand);
    return { sh, el, hand };
  };
  const L = arm(1), Rr = arm(-1);
  // 鞭
  Rr.hand.add(mesh(merge([part(rod(V(0, 0, 0), V(0, -1.25, 0.05), 0.014, 0.008, 5), new THREE.Color(0x3a2414))])));
  const tip = new THREE.Object3D(); tip.position.set(0, -1.25, 0.05); Rr.hand.add(tip);

  // 旗指物の布（風になびく）
  const flagGeo = new THREE.PlaneGeometry(0.52, 1.45, 8, 12).translate(-0.27, 1.9, -0.24);
  const uniforms = { uTime: { value: 0 }, uSpeed: { value: 0 }, uPhase: { value: rand(0, 10) } };
  const flagMat = new THREE.MeshLambertMaterial({ map: opt.sashiTex, side: THREE.DoubleSide });
  flagMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = 'uniform float uTime; uniform float uSpeed; uniform float uPhase;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float d = clamp(-position.x / 0.54, 0.0, 1.0);
      float h = (2.62 - position.y) / 1.45;
      float w = sin(uTime * (5.0 + uSpeed * 4.0) + uPhase - d * 4.0 + position.y * 2.2);
      transformed.z += w * 0.07 * d * (0.4 + uSpeed) - d * d * uSpeed * 0.28 - h * uSpeed * 0.05;
      transformed.x += sin(uTime * 3.0 + uPhase + h * 3.0) * 0.02 * d;`);
  };
  const flag = new THREE.Mesh(flagGeo, flagMat); flag.castShadow = true;
  riderG.add(flag);
  return { riderG, L, R: Rr, tip, flag, flagUniforms: uniforms };
}

// =====================================================================
// 組み立て
// =====================================================================
export function buildHorseRider({ gouColor, sashiTex }) {
  const root = new THREE.Group(); root.rotation.order = 'YXZ';
  const horse = buildHorse(root, { coat: pickCoat(), tackColor: pick(TACK_COLORS), gouColor });
  const w = buildWarrior(horse.bodyG, { lace: Math.random() < 0.5 ? gouColor : pick(ARMOR_LACE), gouColor, sashiTex });
  // 手綱（くつわ→左手）
  const reinGeo = new THREE.BufferGeometry().setFromPoints([V(), V(), V()]);
  const reins = new THREE.Line(reinGeo, new THREE.LineBasicMaterial({ color: 0x3a1a0e }));
  reins.frustumCulled = false;
  return { root, ...horse, ...w, reins, gait: { phase: rand(0, 1) }, footfalls: [] };
}

// 歩様：常歩・速歩・襲歩（左手前の回転襲歩ふう）の脚の位相
const GAITS = {
  walk: { LF: 0.25, RF: 0.75, LH: 0.0, RH: 0.5 },
  trot: { LF: 0.0, RF: 0.5, LH: 0.5, RH: 0.0 },
  gallop: { LF: 0.42, RF: 0.52, LH: 0.0, RH: 0.1 },
};
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
export function animateRig(rig, dt, t, v, o) {
  const g = rig.gait;
  const gait = v < 2.0 ? 'walk' : v < 6.5 ? 'trot' : 'gallop';
  g.name = gait;
  const amp = v < 0.3 ? 0 : gait === 'walk' ? 0.32 : gait === 'trot' ? 0.42 : 0.62;
  const freq = v < 0.3 ? 0 : gait === 'walk' ? 0.55 + v * 0.25 : gait === 'trot' ? 1.25 + (v - 2) * 0.04 : 1.75 + (v - 6.5) * 0.035;
  g.phase = (g.phase + dt * freq) % 1;
  g.amp = (g.amp || 0) + (amp - (g.amp || 0)) * Math.min(1, dt * 4);
  const A = g.amp;
  const target = GAITS[gait];
  rig.legs.forEach((L, i) => {
    let d = target[L.id] - L.off; d -= Math.round(d);
    L.off += d * Math.min(1, dt * 3);
    // 着地（位相が 0.5 を越えた瞬間）を記録して蹄の音に使う
    const fr = ((g.phase + L.off) % 1 + 1) % 1;
    if (A > 0.05 && L.prevFr !== undefined && L.prevFr < 0.5 && fr >= 0.5) rig.footfalls.push(L.front ? (L.x > 0 ? -0.25 : 0.25) : (L.x > 0 ? -0.35 : 0.35));
    L.prevFr = fr;
    const ph = (g.phase + L.off) * TAU;
    const s = Math.sin(ph), c = Math.cos(ph), sw = Math.max(0, c);
    if (L.front) {
      L.up.rotation.x = -A * s * 0.85;
      L.low.rotation.x = sw * A * 2.1;
      L.fet.rotation.x = sw * A * 1.0 - (1 - sw) * A * 0.3;
    } else {
      L.up.rotation.x = -A * s * 0.75 + 0.05;
      L.low.rotation.x = -sw * A * 1.5 + 0.08;
      L.fet.rotation.x = sw * A * 1.1 - (1 - sw) * A * 0.25;
    }
  });
  const ph = g.phase * TAU;
  const gal = gait === 'gallop' ? 1 : 0;
  rig.bodyG.position.y = (gal ? Math.sin(ph * 1 + 1.2) * 0.07 : Math.abs(Math.sin(ph * 2)) * 0.035) * (A / 0.6);
  rig.bodyG.rotation.x = (gal ? Math.sin(ph + 0.3) * 0.07 : 0) * (A / 0.6);
  rig.neckG.rotation.x = 0.05 + Math.sin(ph * (gal ? 1 : 2) + 2.0) * 0.1 * A - Math.min(0.25, v * 0.015);
  rig.tailG.rotation.x = -0.25 - Math.min(0.9, v * 0.06) + Math.sin(t * 3 + ph) * 0.06;
  rig.tailG.rotation.z = Math.sin(t * 1.7) * 0.08;
  // 武者：速いほど前傾し、襲歩では鐙に立って揺れを吸収
  const lean = 0.08 + Math.min(0.32, v * 0.025);
  rig.riderG.rotation.x += (lean - rig.riderG.rotation.x) * Math.min(1, dt * 4);
  rig.riderG.position.y = 1.7 + (gal ? 0.05 + Math.sin(ph + 2.6) * 0.035 : Math.abs(Math.sin(ph * 2)) * 0.02 * A);
  rig.riderG.rotation.z = (o.turn || 0) * 0.05;
  // 左手は手綱
  rig.L.sh.rotation.set(-0.75 - lean * 0.5, 0, -0.15);
  rig.L.el.rotation.set(-0.9, 0, 0);
  // 右手（鞭）
  const Rr = rig.R;
  if (o.swing >= 0) {
    const s = o.swing;
    Rr.sh.rotation.set(-0.9 - 2.3 * Math.sin(Math.PI * s), 0, 0.25 + Math.sin(s * TAU) * 0.6);
    Rr.el.rotation.set(-0.4 + Math.sin(Math.PI * s) * 0.3, 0, 0);
  } else if (o.carrying) {
    Rr.sh.rotation.x += (-2.95 - Rr.sh.rotation.x) * 0.2; Rr.sh.rotation.z = 0.15;
    Rr.el.rotation.x += (-0.1 - Rr.el.rotation.x) * 0.2;
  } else {
    const want = o.reach ? -2.4 : -0.55;
    Rr.sh.rotation.x += (want + Math.sin(ph) * 0.04 - Rr.sh.rotation.x) * 0.08;
    Rr.sh.rotation.z += (0.2 - Rr.sh.rotation.z) * 0.1;
    Rr.el.rotation.x += ((o.reach ? -0.2 : -0.9) - Rr.el.rotation.x) * 0.1;
  }
  // 旗指物
  rig.flagUniforms.uTime.value = t;
  rig.flagUniforms.uSpeed.value += (Math.min(1.4, v / 10) - rig.flagUniforms.uSpeed.value) * Math.min(1, dt * 2);
  // 手綱（近くの騎馬だけ更新）
  if (o.near) {
    rig.reins.visible = true;
    rig.neckG.localToWorld(_a.copy(rig.neckG.userData.bit).add(V(0.09, 0, 0)));
    rig.neckG.localToWorld(_b.copy(rig.neckG.userData.bit).add(V(-0.09, 0, 0)));
    rig.L.hand.getWorldPosition(_c);
    const p = rig.reins.geometry.attributes.position;
    p.setXYZ(0, _a.x, _a.y, _a.z); p.setXYZ(1, _c.x, _c.y, _c.z); p.setXYZ(2, _b.x, _b.y, _b.z);
    p.needsUpdate = true;
  } else rig.reins.visible = false;
}
