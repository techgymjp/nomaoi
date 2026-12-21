// 自然物（木々・地面の質感・山並み）を手続き的に生成する
import * as THREE from 'three';

const rand = (a, b) => a + Math.random() * (b - a);
export const windUniform = { value: 0 };

// ---------------------------------------------------------------------
// ノイズ
// ---------------------------------------------------------------------
function hash(x, y) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y, oct = 4) { let s = 0, a = 0.5, f = 1; for (let i = 0; i < oct; i++) { s += vnoise(x * f, y * f) * a; f *= 2; a *= 0.5; } return s; }

function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// ---------------------------------------------------------------------
// 葉のテクスチャ（透過）。左下 16px 四方は樹冠の芯用の不透明な暗色
// ---------------------------------------------------------------------
function needleTexture(base, light) {
  return canvasTex(256, 256, (x, W, H) => {
    x.clearRect(0, 0, W, H);
    // 針葉の房を何本も描く
    for (let s = 0; s < 42; s++) {
      const cx = rand(40, 216), cy = rand(40, 216), ang = rand(0, Math.PI * 2), len = rand(40, 80);
      const ex = cx + Math.cos(ang) * len, ey = cy + Math.sin(ang) * len;
      x.strokeStyle = 'rgba(60,40,25,0.9)'; x.lineWidth = 2.5;
      x.beginPath(); x.moveTo(cx, cy); x.lineTo(ex, ey); x.stroke();
      for (let k = 0; k < 95; k++) {
        const t = Math.random();
        const px = cx + (ex - cx) * t, py = cy + (ey - cy) * t;
        const a = ang + (Math.random() < 0.5 ? 1 : -1) * rand(0.3, 1.2);
        const l = rand(14, 28) * (1 - t * 0.4);
        const c = Math.random() < 0.3 ? light : base;
        x.strokeStyle = `rgb(${c[0] + rand(-15, 15) | 0},${c[1] + rand(-15, 15) | 0},${c[2] + rand(-10, 10) | 0})`;
        x.lineWidth = rand(1.5, 2.6);
        x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke();
      }
    }
    x.fillStyle = `rgb(${base[0] * 0.55 | 0},${base[1] * 0.55 | 0},${base[2] * 0.55 | 0})`; x.fillRect(0, H - 16, 16, 16);
  });
}
function leafTexture(base, light) {
  return canvasTex(256, 256, (x, W, H) => {
    x.clearRect(0, 0, W, H);
    for (let i = 0; i < 520; i++) {
      const cx = rand(16, 240), cy = rand(16, 240);
      const d = Math.hypot(cx - 128, cy - 128); if (d > 118 && Math.random() < 0.8) continue;
      const c = Math.random() < 0.35 ? light : base;
      const sh = rand(0.75, 1.15);
      x.fillStyle = `rgb(${c[0] * sh | 0},${c[1] * sh | 0},${c[2] * sh | 0})`;
      x.save(); x.translate(cx, cy); x.rotate(rand(0, Math.PI * 2));
      x.beginPath(); x.ellipse(0, 0, rand(4, 7), rand(8, 13), 0, 0, Math.PI * 2); x.fill();
      x.strokeStyle = 'rgba(0,0,0,.18)'; x.lineWidth = 0.8; x.beginPath(); x.moveTo(0, -10); x.lineTo(0, 10); x.stroke();
      x.restore();
    }
    x.fillStyle = `rgb(${base[0] * 0.5 | 0},${base[1] * 0.5 | 0},${base[2] * 0.5 | 0})`; x.fillRect(0, H - 16, 16, 16);
  });
}
function barkTexture(base, kind) {
  const t = canvasTex(128, 256, (x, W, H) => {
    x.fillStyle = `rgb(${base.join(',')})`; x.fillRect(0, 0, W, H);
    if (kind === 'cedar') { // スギ：縦に裂ける繊維状の樹皮
      for (let i = 0; i < 160; i++) {
        const px = rand(0, W), sh = rand(0.6, 1.3);
        x.strokeStyle = `rgba(${base[0] * sh | 0},${base[1] * sh | 0},${base[2] * sh | 0},0.8)`;
        x.lineWidth = rand(1, 4);
        x.beginPath(); x.moveTo(px, 0);
        for (let y = 0; y <= H; y += 16) x.lineTo(px + Math.sin(y * 0.05 + i) * 3, y);
        x.stroke();
      }
    } else { // マツ：亀甲状に割れた樹皮
      for (let i = 0; i < 90; i++) {
        const px = rand(0, W), py = rand(0, H), w = rand(14, 30), h = rand(18, 40), sh = rand(0.75, 1.25);
        x.fillStyle = `rgb(${base[0] * sh | 0},${base[1] * sh | 0},${base[2] * sh | 0})`;
        x.beginPath(); x.moveTo(px, py - h / 2); x.lineTo(px + w / 2, py); x.lineTo(px, py + h / 2); x.lineTo(px - w / 2, py); x.closePath(); x.fill();
        x.strokeStyle = 'rgba(20,12,8,.7)'; x.lineWidth = 1.5; x.stroke();
      }
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// 地面の細部（草の葉先・土の粒）。頂点色に乗算する明るめのグレー
let detailCanvas = null;
export function groundDetailTexture() {
  if (detailCanvas) {
    const t = new THREE.CanvasTexture(detailCanvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  }
  const t = canvasTex(512, 512, (x, W, H) => {
    const img = x.createImageData(W, H);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const n = fbm(i / 18, j / 18, 3) * 0.6 + Math.random() * 0.4;
      const v = 175 + n * 80;
      const k = (j * W + i) * 4;
      img.data[k] = v; img.data[k + 1] = v; img.data[k + 2] = v * 0.95; img.data[k + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    for (let i = 0; i < 9000; i++) { // 草の葉
      const px = rand(0, W), py = rand(0, H), l = rand(3, 9), a = rand(-0.5, 0.5) - Math.PI / 2;
      const v = Math.random() < 0.5 ? rand(120, 170) : rand(225, 255);
      x.strokeStyle = `rgba(${v},${v},${v * 0.9},0.55)`; x.lineWidth = 1;
      x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke();
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  detailCanvas = t.image;
  return t;
}

// ---------------------------------------------------------------------
// ジオメトリの結合（position / normal / uv / index）
// ---------------------------------------------------------------------
function merge(geos) {
  let nv = 0, ni = 0;
  for (const g of geos) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2);
  const idx = new Uint32Array(ni);
  let vo = 0, io = 0;
  for (const g of geos) {
    const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
    pos.set(p.array, vo * 3); nor.set(n.array, vo * 3); if (u) uv.set(u.array, vo * 2);
    if (g.index) { for (let i = 0; i < g.index.count; i++) idx[io + i] = g.index.array[i] + vo; io += g.index.count; }
    else { for (let i = 0; i < p.count; i++) idx[io + i] = i + vo; io += p.count; }
    vo += p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  out.computeBoundingSphere();
  return out;
}

// 葉の板（カード）。法線を樹冠の外向きにして、ふんわりした陰影にする
function card(size, center, pos, look, crownC, upBias = 0.35) {
  const g = new THREE.PlaneGeometry(size, size);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(look, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1, 0)));
  const rot = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), rand(0, Math.PI * 2));
  q.multiply(rot);
  m.compose(pos, q, new THREE.Vector3(1, 1, 1));
  g.applyMatrix4(m);
  const p = g.attributes.position, n = g.attributes.normal, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.set(p.getX(i), p.getY(i), p.getZ(i)).sub(crownC).normalize();
    v.y += upBias; v.normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}
// 芯（不透明部分）。UVをテクスチャ左下の暗色に寄せる
function core(geo, crownC) {
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.03, 0.03);
  const p = geo.attributes.position, n = geo.attributes.normal, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const d = (fbm(p.getX(i) * 0.9 + 3, p.getY(i) * 0.9 + p.getZ(i) * 0.7, 2) - 0.5) * 0.5;
    v.set(p.getX(i), p.getY(i), p.getZ(i)).sub(crownC);
    const L = v.length(); v.normalize();
    p.setXYZ(i, crownC.x + v.x * L * (1 + d), crownC.y + v.y * L * (1 + d), crownC.z + v.z * L * (1 + d));
    v.y += 0.3; v.normalize(); n.setXYZ(i, v.x, v.y, v.z);
  }
  return geo;
}
function limb(r0, r1, a, b) { // a→b の枝（円柱）
  const dir = new THREE.Vector3().subVectors(b, a); const len = dir.length();
  const g = new THREE.CylinderGeometry(r1, r0, len, 7, 1, true).translate(0, len / 2, 0);
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * len / 3);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  g.applyQuaternion(q); g.translate(a.x, a.y, a.z);
  return g;
}

// ---------------------------------------------------------------------
// 樹種ごとの樹形
// ---------------------------------------------------------------------
// スギ：まっすぐ高く、円錐形の濃い樹冠
function cedar() {
  const H = rand(15, 20), wood = [], leaf = [];
  wood.push(limb(0.38, 0.06, new THREE.Vector3(0, -0.5, 0), new THREE.Vector3(0, H, 0)));
  const y0 = H * rand(0.3, 0.4);
  const crownC = new THREE.Vector3(0, (y0 + H) / 2, 0);
  const coreG = new THREE.ConeGeometry(2.7 * (H / 18), H - y0 + 0.5, 9, 4).translate(0, (y0 + H) / 2, 0);
  leaf.push(core(coreG, crownC));
  for (let y = y0; y < H; y += 0.7) {
    const t = (y - y0) / (H - y0), R = (1 - t) * 2.8 * (H / 18) + 0.35;
    const n = Math.max(2, Math.round(R * 3));
    for (let k = 0; k < n; k++) {
      const a = rand(0, Math.PI * 2), rr = R * rand(0.7, 1.05);
      const p = new THREE.Vector3(Math.cos(a) * rr, y + rand(-0.2, 0.2), Math.sin(a) * rr);
      const out = new THREE.Vector3(Math.cos(a), rand(-0.6, 0.1), Math.sin(a));
      leaf.push(card(rand(2.4, 3.3), crownC, p, out, new THREE.Vector3(0, y + 1, 0), 0.25));
    }
  }
  return { wood: merge(wood), leaf: merge(leaf) };
}
// クロマツ：くねった幹と、枝先の平たい葉の塊
function pine() {
  const H = rand(9, 13), wood = [], leaf = [];
  const lean = new THREE.Vector3(rand(-1, 1), 0, rand(-1, 1)).normalize().multiplyScalar(rand(0.8, 2.2));
  let prev = new THREE.Vector3(0, -0.4, 0);
  const pts = [prev];
  for (let i = 1; i <= 5; i++) {
    const t = i / 5;
    const p = new THREE.Vector3(lean.x * t + rand(-0.4, 0.4), H * 0.72 * t, lean.z * t + rand(-0.4, 0.4));
    wood.push(limb(0.34 * (1 - (i - 1) / 6), 0.34 * (1 - i / 6), prev, p)); prev = p; pts.push(p);
  }
  const pads = 4 + (Math.random() * 4 | 0);
  for (let i = 0; i < pads; i++) {
    const base = pts[2 + (Math.random() * 4 | 0)];
    const a = rand(0, Math.PI * 2), L = rand(1.5, 3.8);
    const end = new THREE.Vector3(base.x + Math.cos(a) * L, base.y + rand(0.3, 1.8), base.z + Math.sin(a) * L);
    if (i === 0) end.set(prev.x + rand(-0.5, 0.5), H * rand(0.85, 0.95), prev.z + rand(-0.5, 0.5));
    wood.push(limb(0.14, 0.05, base, end));
    const R = rand(1.3, 2.2), c = end.clone().add(new THREE.Vector3(0, 0.3, 0));
    const cg = new THREE.SphereGeometry(R * 0.95, 7, 4).scale(1, 0.42, 1).translate(c.x, c.y, c.z);
    leaf.push(core(cg, c));
    for (let k = 0; k < 16; k++) {
      const aa = rand(0, Math.PI * 2), rr = R * Math.sqrt(Math.random());
      const p = new THREE.Vector3(c.x + Math.cos(aa) * rr, c.y + rand(-0.25, 0.45), c.z + Math.sin(aa) * rr);
      const out = new THREE.Vector3(Math.cos(aa) * 0.5, rand(0.6, 1.4), Math.sin(aa) * 0.5);
      leaf.push(card(rand(1.7, 2.5), c, p, out, c, 0.5));
    }
  }
  return { wood: merge(wood), leaf: merge(leaf) };
}
// 広葉樹（ケヤキ・コナラなど）：枝分かれして丸い樹冠
function broadleaf() {
  const H = rand(10, 14), wood = [], leaf = [];
  const top = new THREE.Vector3(rand(-0.3, 0.3), H * 0.4, rand(-0.3, 0.3));
  wood.push(limb(0.42, 0.28, new THREE.Vector3(0, -0.4, 0), top));
  const crownC = new THREE.Vector3(top.x, H * 0.68, top.z);
  const n = 5 + (Math.random() * 3 | 0);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rand(-0.3, 0.3);
    const end = new THREE.Vector3(top.x + Math.cos(a) * rand(2, 3.6), H * rand(0.62, 0.88), top.z + Math.sin(a) * rand(2, 3.6));
    wood.push(limb(0.2, 0.07, top, end));
    const R = rand(1.9, 2.7);
    const cg = new THREE.IcosahedronGeometry(R * 0.92, 0).translate(end.x, end.y + 0.4, end.z);
    leaf.push(core(cg, crownC));
    for (let k = 0; k < 16; k++) {
      const d = new THREE.Vector3(rand(-1, 1), rand(-0.6, 1), rand(-1, 1)).normalize();
      const p = end.clone().add(new THREE.Vector3(0, 0.4, 0)).addScaledVector(d, R * rand(0.6, 1.0));
      leaf.push(card(rand(2.3, 3.1), crownC, p, d, crownC, 0.3));
    }
  }
  const cg = new THREE.IcosahedronGeometry(2.2, 1).translate(crownC.x, crownC.y + 1.2, crownC.z);
  leaf.push(core(cg, crownC));
  return { wood: merge(wood), leaf: merge(leaf) };
}

// 葉の材質（風で揺れる）
function leafMaterial(map) {
  const m = new THREE.MeshLambertMaterial({ map, alphaTest: 0.45, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uWind = windUniform;
    sh.vertexShader = 'uniform float uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        float ph = instanceMatrix[3].x * 0.21 + instanceMatrix[3].z * 0.17;
      #else
        float ph = 0.0;
      #endif
      float hk = max(0.0, position.y - 3.0) * 0.022;
      transformed.x += (sin(uWind * 1.1 + ph) * 0.6 + sin(uWind * 2.7 + ph * 1.7 + position.y) * 0.25) * hk;
      transformed.z += (cos(uWind * 0.9 + ph) * 0.5 + sin(uWind * 3.1 + position.x * 2.0) * 0.2) * hk;`);
  };
  return m;
}

// ---------------------------------------------------------------------
// 森を作る。placements: [{x, y, z, kind: 'cedar'|'pine'|'broad', s}]
// ---------------------------------------------------------------------
export function buildForest(scene, placements, castShadow = true) {
  const species = {
    cedar: { make: cedar, variants: 4, leaf: leafMaterial(needleTexture([38, 70, 40], [70, 104, 58])), bark: barkTexture([105, 62, 40], 'cedar'), hue: [0.28, 0.36] },
    pine: { make: pine, variants: 5, leaf: leafMaterial(needleTexture([42, 78, 38], [88, 120, 60])), bark: barkTexture([92, 78, 66], 'pine'), hue: [0.24, 0.32] },
    broad: { make: broadleaf, variants: 4, leaf: leafMaterial(leafTexture([66, 110, 44], [122, 160, 70])), bark: barkTexture([98, 90, 80], 'pine'), hue: [0.2, 0.3] },
  };
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
  for (const [kind, sp] of Object.entries(species)) {
    const list = placements.filter(p => p.kind === kind);
    if (!list.length) continue;
    const barkMat = new THREE.MeshLambertMaterial({ map: sp.bark });
    for (let v = 0; v < sp.variants; v++) {
      const sub = list.filter((_, i) => i % sp.variants === v);
      if (!sub.length) continue;
      const g = sp.make();
      const wm = new THREE.InstancedMesh(g.wood, barkMat, sub.length);
      const lm = new THREE.InstancedMesh(g.leaf, sp.leaf, sub.length);
      sub.forEach((p, i) => {
        q.setFromAxisAngle(up, rand(0, Math.PI * 2));
        m.compose(new THREE.Vector3(p.x, p.y, p.z), q, new THREE.Vector3(p.s, p.s * rand(0.9, 1.15), p.s));
        wm.setMatrixAt(i, m); lm.setMatrixAt(i, m);
        lm.setColorAt(i, col.setRGB(rand(0.85, 1.08), rand(0.92, 1.1), rand(0.82, 1.0)));
      });
      wm.castShadow = lm.castShadow = castShadow; lm.receiveShadow = true;
      wm.computeBoundingSphere(); lm.computeBoundingSphere();
      scene.add(wm, lm);
    }
  }
}

// ---------------------------------------------------------------------
// 遠くの山並み（阿武隈高地）
// ---------------------------------------------------------------------
export function buildMountains(scene) {
  const segA = 360, segR = 14, r0 = 480, r1 = 1150;
  const pos = [], cols = [], idx = [];
  const near = new THREE.Color(0x3f6140), far = new THREE.Color(0x7d97a6), c = new THREE.Color();
  for (let j = 0; j <= segR; j++) {
    const t = j / segR, r = r0 + (r1 - r0) * t;
    for (let i = 0; i <= segA; i++) {
      const a = (i / segA) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      // 西側（a>π、z<0 の背後）ほど山が高い
      const ridge = fbm(ca * 3 + 10, sa * 3 + t * 2.5, 5);
      const westness = 0.55 + 0.45 * Math.max(0, -Math.cos(a - Math.PI * 1.25));
      const prof = Math.sin(Math.min(1, t * 1.25) * Math.PI) ** 0.8;
      const h = 4 + prof * (60 + ridge * 230 * westness) * (t < 0.08 ? t / 0.08 : 1);
      pos.push(ca * r, h, sa * r * 0.95 - 60);
      c.copy(near).lerp(far, Math.min(1, t * 1.2 + (h / 300) * 0.3));
      c.multiplyScalar(0.85 + fbm(ca * 20, sa * 20 + t * 10, 2) * 0.3);
      cols.push(c.r, c.g, c.b);
    }
  }
  for (let j = 0; j < segR; j++) for (let i = 0; i < segA; i++) {
    const a = j * (segA + 1) + i, b = a + segA + 1;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  g.setIndex(idx); g.computeVertexNormals();
  scene.add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true })));
}
