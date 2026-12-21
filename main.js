// 相馬野馬追 ― 神旗争奪戦
// 雲雀ヶ原祭場地で、花火から舞い降りる御神旗を騎馬武者たちが奪い合う。
import * as THREE from 'three';

// =====================================================================
// 定数・地形
// =====================================================================
const FIELD_A = 115;            // 祭場地（楕円馬場）の東西半径
const FIELD_B = 78;             // 南北半径
const HILL = { x: 0, z: -128, r: 46, h: 24 };   // 本陣山（北側）
const SUMMIT = { x: 0, z: -128, r: 8.5 };       // 頂の本陣
// 羊腸の坂（つづら折りの登り道）
const PATH_PTS = [
  [0, -66], [0, -84], [-17, -92], [15, -99], [-12, -106], [7, -112], [0, -119], [0, -124],
];
const NUM_AI = 40;
const FLAG_COLORS = [0xf2c200, 0x1f5fd0]; // 御神旗（二本）
const FALL_SPEED = 3.0;
const GRAV = 9.8;

const GOU = [
  { name: '宇多郷', color: '#c62828' },
  { name: '北郷', color: '#1e4fa3' },
  { name: '中ノ郷', color: '#2e8b3a' },
  { name: '小高郷', color: '#7b2d91' },
  { name: '標葉郷', color: '#d4880f' },
];
const SURNAMES = ['相馬', '門馬', '木幡', '佐藤', '志賀', '岡田', '泉田', '堀内', '大和田', '青田', '西', '鈴木', '高野', '只野', '荒',
  '標葉', '黒木', '中村', '新妻', '大内', '紺野', '渡部', '今野', '松本'];
const GIVEN = ['五郎', '新左衛門', '弥太郎', '主水', '左近', '源八', '兵庫', '小太郎', '与一', '平馬', '次郎兵衛', '勘解由',
  '内膳', '右京', '孫六', '数馬', '甚五郎', '十兵衛', '隼人', '帯刀'];

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);
function angDiff(a, b) { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; }

function ovalR(x, z) { return Math.sqrt((x / FIELD_A) ** 2 + (z / FIELD_B) ** 2); }
function hillH(x, z) {
  const d = Math.hypot(x - HILL.x, z - HILL.z);
  if (d >= HILL.r) return 0;
  const t = Math.min(1, (1 - d / HILL.r) / 0.8);
  return HILL.h * smooth(t);
}
function heightAt(x, z) {
  let h = 0;
  const r = ovalR(x, z);
  if (r > 1.07) h = 7 * smooth(Math.min(1, (r - 1.07) / 0.3)); // 観覧席の土手
  // 本陣山への通路は土手を切り通す
  if (Math.abs(x) < 14 && z < -60 && z > -100) h *= smooth(clamp((Math.abs(x) - 7) / 7, 0, 1));
  return Math.max(h, hillH(x, z));
}

// 坂道（細分化したポリライン）
const PATH = [];
for (let i = 0; i < PATH_PTS.length - 1; i++) {
  const [x0, z0] = PATH_PTS[i], [x1, z1] = PATH_PTS[i + 1];
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 1.5));
  for (let k = 0; k < n; k++) PATH.push(new THREE.Vector2(lerp(x0, x1, k / n), lerp(z0, z1, k / n)));
}
PATH.push(new THREE.Vector2(...PATH_PTS[PATH_PTS.length - 1]));
function distToPath(x, z) {
  let best = 1e9;
  for (let i = 0; i < PATH.length - 1; i++) {
    const a = PATH[i], b = PATH[i + 1];
    const abx = b.x - a.x, abz = b.y - a.y;
    const t = clamp(((x - a.x) * abx + (z - a.y) * abz) / (abx * abx + abz * abz), 0, 1);
    best = Math.min(best, Math.hypot(x - (a.x + abx * t), z - (a.y + abz * t)));
  }
  return best;
}
function inSummit(x, z) { return Math.hypot(x - SUMMIT.x, z - SUMMIT.z) < SUMMIT.r; }
function allowed(x, z) {
  if (ovalR(x, z) <= 1.03) return true;
  if (Math.abs(x) < 7 && z < -60 && z > -96) return true;        // 坂への入口
  if (Math.hypot(x - HILL.x, z - HILL.z) < HILL.r * 0.95 && z < -82) return true; // 本陣山
  return false;
}
// 斜面で道を外れると藪で減速
function terrainSpeedFactor(x, z) {
  if (hillH(x, z) < 1.2 || inSummit(x, z)) return 1;
  return distToPath(x, z) < 3.2 ? 0.85 : 0.28;
}

// =====================================================================
// レンダラ・シーン
// =====================================================================
const app = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const FOG_COLOR = new THREE.Color(0xcfe0ea);
scene.fog = new THREE.Fog(FOG_COLOR, 260, 1150);
scene.background = FOG_COLOR;

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.3, 2500);
camera.position.set(0, 30, 120);

// 空
{
  const geo = new THREE.SphereGeometry(1600, 32, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(0x3d7fd1) }, bottom: { value: new THREE.Color(0xd4e4ee) } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader: `uniform vec3 top; uniform vec3 bottom; varying vec3 vP;
      void main(){ float h = clamp(vP.y*1.6, 0.0, 1.0); vec3 c = mix(bottom, top, pow(h, 0.7));
      gl_FragColor = vec4(c, 1.0); }`,
  });
  scene.add(new THREE.Mesh(geo, mat));
  // 夏雲
  const cloudTex = makeSoftTexture(255, 255, 255);
  for (let i = 0; i < 26; i++) {
    const a = rand(0, Math.PI * 2), d = rand(500, 1100);
    const grp = new THREE.Group();
    for (let k = 0; k < 6; k++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex, fog: false, opacity: 0.85, depthWrite: false }));
      s.scale.setScalar(rand(60, 130));
      s.position.set(rand(-90, 90), rand(-15, 25), rand(-30, 30));
      grp.add(s);
    }
    grp.position.set(Math.cos(a) * d, rand(150, 320), Math.sin(a) * d);
    scene.add(grp);
  }
}

scene.add(new THREE.HemisphereLight(0xcfe6ff, 0x5d7040, 1.25));
const sun = new THREE.DirectionalLight(0xfff1d6, 2.4);
sun.position.set(80, 140, 60);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
const SC = sun.shadow.camera;
SC.left = -55; SC.right = 55; SC.top = 55; SC.bottom = -55; SC.near = 10; SC.far = 400;
sun.shadow.bias = -0.0005;
scene.add(sun, sun.target);

// =====================================================================
// テクスチャ生成
// =====================================================================
function makeSoftTexture(r, g, b) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d');
  const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, `rgba(${r},${g},${b},1)`);
  gr.addColorStop(0.5, `rgba(${r},${g},${b},.55)`);
  gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
  x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const SMOKE_TEX = makeSoftTexture(255, 255, 255);

const SASHI_COLORS = ['#b71c1c', '#0d2a5c', '#111111', '#f4f1e6', '#d9a21b', '#1d5e2a', '#5b1f73', '#c2571a', '#2a6fb0'];
const SASHI_KANJI = ['勝', '武', '八幡', '龍', '義', '誠', '風', '忠', '大吉', '南無', '妙見', '毘', '一', '丸', '駒', '光'];
function drawKuyou(x, cx, cy, R, col) { // 九曜紋
  x.fillStyle = col;
  x.beginPath(); x.arc(cx, cy, R * 0.34, 0, Math.PI * 2); x.fill();
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    x.beginPath(); x.arc(cx + Math.cos(a) * R * 0.7, cy + Math.sin(a) * R * 0.7, R * 0.2, 0, Math.PI * 2); x.fill();
  }
}
function makeSashimonoTexture(gouColor) {
  const W = 96, H = 288;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  let bg = pick(SASHI_COLORS), fg = pick(SASHI_COLORS);
  while (fg === bg) fg = pick(SASHI_COLORS);
  x.fillStyle = bg; x.fillRect(0, 0, W, H);
  const type = (Math.random() * 6) | 0;
  if (type === 0) { x.fillStyle = fg; x.fillRect(W / 2, 0, W / 2, H); }
  else if (type === 1) { x.fillStyle = fg; x.beginPath(); x.arc(W / 2, H * 0.45, W * 0.33, 0, Math.PI * 2); x.fill(); }
  else if (type === 2) { x.fillStyle = fg; for (let i = 0; i < 3; i++) x.fillRect(0, H * (0.2 + i * 0.25), W, H * 0.1); }
  else if (type === 3) { x.fillStyle = fg; x.beginPath(); x.moveTo(0, 0); x.lineTo(W, 0); x.lineTo(0, H); x.fill(); }
  else if (type === 4) { drawKuyou(x, W / 2, H * 0.42, W * 0.42, fg); }
  const k = pick(SASHI_KANJI);
  if (type !== 4 && Math.random() < 0.75) {
    x.fillStyle = (type === 1) ? bg : fg; if (type === 0 || type === 3) x.fillStyle = '#ffffff';
    x.font = `bold ${k.length > 1 ? 52 : 66}px "Hiragino Mincho ProN","Yu Mincho","Noto Serif JP",serif`;
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.lineWidth = 4; x.strokeStyle = 'rgba(0,0,0,.45)';
    for (let i = 0; i < k.length; i++) {
      const yy = H * (k.length > 1 ? 0.33 + i * 0.27 : 0.46);
      x.strokeText(k[i], W / 2, yy); x.fillText(k[i], W / 2, yy);
    }
  }
  // 郷の識別帯
  x.fillStyle = gouColor; x.fillRect(0, 0, W, 18);
  x.fillStyle = '#ffffff'; x.fillRect(0, 18, W, 3);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function makeJinmakuTexture() { // 本陣の陣幕（相馬家の九曜）
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const x = c.getContext('2d');
  for (let i = 0; i < 5; i++) { x.fillStyle = i % 2 ? '#1b1b1b' : '#f3efe4'; x.fillRect(i * 512 / 5, 0, 512 / 5 + 1, 128); }
  for (let i = 0; i < 5; i += 2) {
    x.fillStyle = '#f3efe4'; x.beginPath(); x.arc(i * 512 / 5 + 51, 64, 44, 0, Math.PI * 2); x.fill();
    drawKuyou(x, i * 512 / 5 + 51, 64, 40, '#1b1b1b');
  }
  for (let i = 1; i < 5; i += 2) { drawKuyou(x, i * 512 / 5 + 51, 64, 40, '#f3efe4'); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t;
}
function makeNoboriTexture(text, bg, fg) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 320;
  const x = c.getContext('2d');
  x.fillStyle = bg; x.fillRect(0, 0, 64, 320);
  x.fillStyle = fg; x.font = 'bold 46px "Hiragino Mincho ProN","Yu Mincho",serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  [...text].forEach((ch, i) => x.fillText(ch, 32, 40 + i * 54));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// =====================================================================
// 地形・祭場地
// =====================================================================
const matCache = new Map();
function lam(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshLambertMaterial({ color, ...opts }));
  return matCache.get(key);
}

{
  const size = 760, seg = 230;
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0, -60);
  const pos = geo.attributes.position;
  const cols = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  const grassA = new THREE.Color(0x5f8f34), grassB = new THREE.Color(0x7aa642), dirt = new THREE.Color(0xa88a5c),
    bank = new THREE.Color(0x4f7d2e), hill = new THREE.Color(0x3f6b2a);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const y = heightAt(x, z);
    pos.setY(i, y);
    const r = ovalR(x, z);
    const n = Math.sin(x * 0.13) * Math.cos(z * 0.11) * 0.5 + Math.sin(x * 0.53 + z * 0.31) * 0.25 + Math.random() * 0.25;
    c.copy(grassA).lerp(grassB, clamp(n + 0.4, 0, 1));
    if (r > 0.86 && r < 1.02) c.lerp(dirt, smooth(clamp(1 - Math.abs(r - 0.94) / 0.08, 0, 1)) * 0.92); // 馬場（走路）
    if (r > 1.07) c.lerp(bank, 0.6);
    if (hillH(x, z) > 0.5) c.lerp(hill, 0.7);
    if (Math.abs(x) < 7 && z < -66 && z > -90) c.lerp(dirt, 0.6);
    // 中央の踏み荒らされた芝
    c.lerp(dirt, clamp(1 - Math.hypot(x, z) / 35, 0, 1) * 0.35);
    cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  const ground = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
  ground.receiveShadow = true;
  scene.add(ground);

  // 遠景の田畑
  const far = new THREE.Mesh(new THREE.RingGeometry(360, 1600, 64, 1).rotateX(-Math.PI / 2), lam(0x6c9440));
  far.position.y = 6.85; scene.add(far);
  // 遠くの阿武隈の山並み
  const mGeo = new THREE.ConeGeometry(1, 1, 7);
  for (let i = 0; i < 42; i++) {
    const a = (i / 42) * Math.PI * 2 + rand(-0.05, 0.05);
    const d = rand(650, 900);
    const m = new THREE.Mesh(mGeo, lam(i % 3 ? 0x587a66 : 0x4f6e5f, { flatShading: true }));
    m.scale.set(rand(140, 260), rand(40, a > Math.PI ? 130 : 70), rand(140, 260));
    m.position.set(Math.cos(a) * d, 0, Math.sin(a) * d);
    m.position.y = m.scale.y / 2 + 4;
    scene.add(m);
  }
}

// 羊腸の坂（道）
{
  const verts = [], idx = [];
  const W = 2.6;
  for (let i = 0; i < PATH.length; i++) {
    const p = PATH[i];
    const q = PATH[Math.min(i + 1, PATH.length - 1)], o = PATH[Math.max(i - 1, 0)];
    const dx = q.x - o.x, dz = q.y - o.y, L = Math.hypot(dx, dz) || 1;
    const nx = -dz / L, nz = dx / L;
    for (const s of [-1, 1]) {
      const x = p.x + nx * W * s, z = p.y + nz * W * s;
      verts.push(x, heightAt(x, z) + 0.12, z);
    }
    if (i < PATH.length - 1) { const b = i * 2; idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  g.setIndex(idx); g.computeVertexNormals();
  const road = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0xc2a26a, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }));
  road.receiveShadow = true;
  scene.add(road);
}

// 柵（外ラチ）
{
  const posts = [], N = 220;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const x = Math.cos(a) * FIELD_A * 1.04, z = Math.sin(a) * FIELD_B * 1.04;
    if (Math.abs(x) < 10 && z < 0) { posts.push(null); continue; }
    posts.push(new THREE.Vector3(x, heightAt(x, z), z));
  }
  const pm = new THREE.InstancedMesh(new THREE.BoxGeometry(0.18, 1.3, 0.18).translate(0, 0.65, 0), lam(0xf4f4f0), N);
  const rm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.12, 0.08), lam(0xffffff), N * 2);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  let pc = 0, rc = 0;
  for (let i = 0; i < N; i++) {
    const p = posts[i], n = posts[(i + 1) % N];
    if (!p) continue;
    m.makeTranslation(p.x, p.y, p.z); pm.setMatrixAt(pc++, m);
    if (!n) continue;
    const mid = p.clone().add(n).multiplyScalar(0.5);
    const ang = Math.atan2(n.z - p.z, n.x - p.x);
    q.setFromAxisAngle(up, -ang);
    for (const hh of [0.65, 1.2]) {
      s.set(p.distanceTo(n), 1, 1);
      m.compose(new THREE.Vector3(mid.x, mid.y + hh, mid.z), q, s); rm.setMatrixAt(rc++, m);
    }
  }
  pm.count = pc; rm.count = rc;
  pm.castShadow = rm.castShadow = true;
  scene.add(pm, rm);
}

// 観客（土手の上）・テント・木々
{
  const pos = [];
  for (let tries = 0; pos.length < 3600 && tries < 20000; tries++) {
    const a = rand(0, Math.PI * 2), r = rand(1.11, 1.42);
    const x = Math.cos(a) * FIELD_A * r, z = Math.sin(a) * FIELD_B * r;
    if (Math.hypot(x - HILL.x, z - HILL.z) < HILL.r + 6) continue;
    if (Math.abs(x) < 16 && z < 0) continue;
    pos.push([x, z]);
  }
  const geo = new THREE.CapsuleGeometry(0.22, 1.0, 2, 6).translate(0, 0.72, 0);
  const im = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial(), pos.length);
  const m = new THREE.Matrix4(), col = new THREE.Color();
  const palette = [0xffffff, 0xe8e2d0, 0x2a3e6a, 0xc23b3b, 0x333333, 0xf0d060, 0x6da0d8, 0xf2a0b0, 0x5a8a50, 0x996633];
  pos.forEach(([x, z], i) => {
    m.makeTranslation(x, heightAt(x, z), z);
    im.setMatrixAt(i, m);
    im.setColorAt(i, col.setHex(pick(palette)));
  });
  scene.add(im);
  // 日傘
  const ug = new THREE.ConeGeometry(0.75, 0.35, 8).translate(0, 2.1, 0);
  const um = new THREE.InstancedMesh(ug, new THREE.MeshLambertMaterial(), 380);
  for (let i = 0; i < 380; i++) {
    const [x, z] = pick(pos);
    m.makeTranslation(x + 0.2, heightAt(x, z), z);
    um.setMatrixAt(i, m); um.setColorAt(i, col.setHex(pick([0xffffff, 0xff8fa8, 0x89b4f0, 0xf6d36a, 0x222222])));
  }
  scene.add(um);
  // テント
  for (let i = 0; i < 14; i++) {
    const a = rand(0.15, Math.PI - 0.15);
    const x = Math.cos(a) * FIELD_A * 1.5, z = Math.sin(a) * FIELD_B * 1.5;
    const g = new THREE.Group();
    const roof = new THREE.Mesh(new THREE.BoxGeometry(8, 0.3, 5), lam(i % 2 ? 0xffffff : 0x2c5aa0));
    roof.position.y = 3; roof.castShadow = true; g.add(roof);
    for (const [px, pz] of [[-3.8, -2.3], [3.8, -2.3], [-3.8, 2.3], [3.8, 2.3]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3), lam(0x999999)); leg.position.set(px, 1.5, pz); g.add(leg);
    }
    g.position.set(x, heightAt(x, z), z); g.rotation.y = -a + Math.PI / 2;
    scene.add(g);
  }
  // 木々（松・杉）
  const trees = [];
  for (let tries = 0; trees.length < 520 && tries < 6000; tries++) {
    const a = rand(0, Math.PI * 2), r = rand(1.5, 2.6);
    let x = Math.cos(a) * FIELD_A * r, z = Math.sin(a) * FIELD_B * r;
    if (Math.random() < 0.45) { // 本陣山の木立
      const aa = rand(0, Math.PI * 2), rr = rand(10, HILL.r * 0.95);
      x = HILL.x + Math.cos(aa) * rr; z = HILL.z + Math.sin(aa) * rr;
      if (distToPath(x, z) < 10 || Math.hypot(x - SUMMIT.x, z - SUMMIT.z) < SUMMIT.r + 6) continue;
      if (z > HILL.z + 20 && Math.abs(x) < 26) continue; // 坂の正面は開ける
    }
    trees.push([x, z, rand(0.8, 1.5)]);
  }
  const cone = new THREE.ConeGeometry(2.2, 7, 7).translate(0, 7, 0);
  const trunk = new THREE.CylinderGeometry(0.25, 0.35, 4, 5).translate(0, 2, 0);
  const cm = new THREE.InstancedMesh(cone, new THREE.MeshLambertMaterial(), trees.length);
  const tm = new THREE.InstancedMesh(trunk, lam(0x5b3a22), trees.length);
  const q = new THREE.Quaternion();
  trees.forEach(([x, z, s], i) => {
    m.compose(new THREE.Vector3(x, heightAt(x, z) - 0.2, z), q, new THREE.Vector3(s, s * rand(0.9, 1.3), s));
    cm.setMatrixAt(i, m); tm.setMatrixAt(i, m);
    cm.setColorAt(i, col.setHSL(rand(0.27, 0.33), rand(0.35, 0.5), rand(0.18, 0.27)));
  });
  cm.castShadow = true;
  scene.add(cm, tm);
}

// 本陣（陣幕・総大将・幟）
const honjin = new THREE.Group();
{
  const y0 = heightAt(SUMMIT.x, SUMMIT.z);
  honjin.position.set(SUMMIT.x, y0, SUMMIT.z);
  const tex = makeJinmakuTexture();
  const R = 7;
  const mak = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 2.0, 40, 1, true, Math.PI * 0.12, Math.PI * 1.76),
    new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide }));
  tex.repeat.set(6, 1);
  mak.position.y = 1.6; mak.castShadow = true;
  honjin.add(mak);
  // 床几に座す総大将
  const gen = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.9, 0.5), lam(0x2a1a10)); body.position.y = 0.95; gen.add(body);
  const jin = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.7, 0.55), lam(0xb8221a)); jin.position.y = 1.1; gen.add(jin); // 陣羽織
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 8), lam(0xe0b890)); head.position.y = 1.62; gen.add(head);
  const kab = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), lam(0x1a1a1a)); kab.position.y = 1.66; gen.add(kab);
  const mae = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.035, 6, 20, Math.PI), lam(0xe8c04a, { emissive: 0x332200 }));
  mae.position.set(0, 1.95, 0.18); gen.add(mae);
  const stool = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.5, 0.5), lam(0x3a2a1a)); stool.position.y = 0.25; gen.add(stool);
  gen.position.set(0, 0, -3.2);
  honjin.add(gen);
  // 床几の侍従
  for (const sx of [-2, 2]) {
    const g2 = gen.clone(); g2.position.set(sx, 0, -2.4); g2.scale.setScalar(0.92);
    g2.children[1].material = lam(0x2a3a6a); honjin.add(g2);
  }
  // 幟旗
  const nobori = [['相馬野馬追', '#f3efe4', '#111'], ['総大将', '#1b1b1b', '#f3efe4'], ['御本陣', '#f3efe4', '#a01010'], ['妙見', '#a01010', '#fff']];
  nobori.forEach(([t, bg, fg], i) => {
    const a = Math.PI * (1.15 + i * 0.23);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 7), lam(0x3a2a18));
    const px = Math.cos(a) * (R + 1), pz = Math.sin(a) * (R + 1);
    pole.position.set(px, 3.5, pz); honjin.add(pole);
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(1, 5), new THREE.MeshLambertMaterial({ map: makeNoboriTexture(t, bg, fg), side: THREE.DoubleSide }));
    fl.position.set(px + 0.55, 4.3, pz); fl.lookAt(0, 4.3, 0); fl.position.x = px; fl.translateX(0.55);
    honjin.add(fl);
  });
  scene.add(honjin);
  // 目印の光柱（奉納先）
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(SUMMIT.r * 0.7, SUMMIT.r * 0.7, 0.15, 32),
    new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.35, depthWrite: false }));
  beacon.position.set(SUMMIT.x, y0 + 0.1, SUMMIT.z);
  scene.add(beacon);
}

// 打ち上げ場（中央）
const LAUNCH = new THREE.Vector3(0, 0, 0);
{
  const g = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 1.1, 10), lam(0x3b2c1c));
    t.position.set(Math.cos(i * 1.25) * 0.6, 0.55, Math.sin(i * 1.25) * 0.6); t.rotation.z = rand(-0.08, 0.08);
    g.add(t);
  }
  const box = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.3, 2.2), lam(0x6b4a2b)); box.position.y = 0.15; g.add(box);
  scene.add(g);
}

// =====================================================================
// サウンド（Web Audio 合成）
// =====================================================================
const Sound = {
  ctx: null, master: null, noise: null, muted: false,
  init() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.master.gain.value = 0.75; this.master.connect(this.ctx.destination);
    const len = this.ctx.sampleRate * 2;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    // 群衆のざわめき
    const n = this.ctx.createBufferSource(); n.buffer = this.noise; n.loop = true;
    const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 0.5;
    this.amb = this.ctx.createGain(); this.amb.gain.value = 0.035;
    n.connect(bp).connect(this.amb).connect(this.master); n.start();
  },
  toggle() { if (!this.ctx) return; this.muted = !this.muted; this.master.gain.value = this.muted ? 0 : 0.75; },
  env(g, t, a, peak, dec) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); },
  conch(delay = 0) { // 法螺貝
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime + delay;
    const out = c.createGain(); out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(0.32, t + 0.35); out.gain.setValueAtTime(0.32, t + 1.9);
    out.gain.exponentialRampToValueAtTime(0.0001, t + 2.7);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1100; lp.Q.value = 2;
    lp.connect(out).connect(this.master);
    const lfo = c.createOscillator(); lfo.frequency.value = 5.2; const lg = c.createGain(); lg.gain.value = 3; lfo.connect(lg);
    for (const [mul, vol] of [[1, 0.6], [2, 0.25], [3, 0.1]]) {
      const o = c.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(170 * mul, t); o.frequency.linearRampToValueAtTime(196 * mul, t + 0.4);
      o.frequency.setValueAtTime(196 * mul, t + 1.8); o.frequency.linearRampToValueAtTime(186 * mul, t + 2.7);
      lg.connect(o.frequency);
      const g = c.createGain(); g.gain.value = vol; o.connect(g).connect(lp); o.start(t); o.stop(t + 2.8);
    }
    lfo.start(t); lfo.stop(t + 2.8);
  },
  launch() {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.25);
    const g = c.createGain(); this.env(g, t, 0.005, 0.6, 0.3); o.connect(g).connect(this.master); o.start(t); o.stop(t + 0.4);
    // 昇り笛
    const w = c.createOscillator(); w.type = 'triangle'; w.frequency.setValueAtTime(900, t + 0.1); w.frequency.linearRampToValueAtTime(1700, t + 2.0);
    const wg = c.createGain(); wg.gain.setValueAtTime(0.0001, t); wg.gain.linearRampToValueAtTime(0.05, t + 0.3); wg.gain.linearRampToValueAtTime(0.0001, t + 2.1);
    w.connect(wg).connect(this.master); w.start(t); w.stop(t + 2.2);
  },
  boom(delay, vol) { // 雷（昼花火の炸裂音）
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime + delay;
    const n = c.createBufferSource(); n.buffer = this.noise;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(2500, t); lp.frequency.exponentialRampToValueAtTime(200, t + 1.2);
    const g = c.createGain(); this.env(g, t, 0.004, vol, 1.6); n.connect(lp).connect(g).connect(this.master); n.start(t); n.stop(t + 2);
    const o = c.createOscillator(); o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(30, t + 0.8);
    const og = c.createGain(); this.env(og, t, 0.004, vol * 1.2, 0.9); o.connect(og).connect(this.master); o.start(t); o.stop(t + 1);
  },
  hoof(vol) {
    if (!this.ctx || vol < 0.01) return; const c = this.ctx, t = c.currentTime;
    const n = c.createBufferSource(); n.buffer = this.noise;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = rand(250, 420); bp.Q.value = 1.5;
    const g = c.createGain(); this.env(g, t, 0.003, vol, 0.07); n.connect(bp).connect(g).connect(this.master);
    n.start(t, Math.random()); n.stop(t + 0.1);
  },
  whip() {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime;
    const n = c.createBufferSource(); n.buffer = this.noise;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.setValueAtTime(800, t); hp.frequency.linearRampToValueAtTime(3500, t + 0.15);
    const g = c.createGain(); this.env(g, t, 0.06, 0.18, 0.12); n.connect(hp).connect(g).connect(this.master); n.start(t, Math.random()); n.stop(t + 0.3);
  },
  cheer(vol = 0.25) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime;
    const n = c.createBufferSource(); n.buffer = this.noise;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1000; bp.Q.value = 0.4;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.35); g.gain.exponentialRampToValueAtTime(0.0001, t + 3);
    n.connect(bp).connect(g).connect(this.master); n.start(t, Math.random()); n.stop(t + 3.1);
  },
  taiko(delay = 0) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator(); o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(55, t + 0.3);
    const g = c.createGain(); this.env(g, t, 0.004, 0.5, 0.5); o.connect(g).connect(this.master); o.start(t); o.stop(t + 0.6);
  },
};

// =====================================================================
// パーティクル（煙・土埃）
// =====================================================================
class Particles {
  constructor(count, tex, blending = THREE.NormalBlending) {
    this.items = [];
    for (let i = 0; i < count; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0, blending }));
      s.visible = false; scene.add(s);
      this.items.push({ s, life: 0, max: 1, v: new THREE.Vector3(), g0: 1, g1: 1, a: 1, drag: 0 });
    }
    this.i = 0;
  }
  emit(p, v, life, size0, size1, color, alpha = 1, drag = 0) {
    const it = this.items[this.i]; this.i = (this.i + 1) % this.items.length;
    it.s.position.copy(p); it.v.copy(v); it.life = 0; it.max = life; it.g0 = size0; it.g1 = size1; it.a = alpha; it.drag = drag;
    it.s.material.color.set(color); it.s.visible = true;
  }
  update(dt, wind) {
    for (const it of this.items) {
      if (!it.s.visible) continue;
      it.life += dt;
      const t = it.life / it.max;
      if (t >= 1) { it.s.visible = false; continue; }
      it.v.multiplyScalar(Math.exp(-it.drag * dt));
      if (wind) { it.v.x += (wind.x - it.v.x) * 0.3 * dt; it.v.z += (wind.y - it.v.z) * 0.3 * dt; }
      it.s.position.addScaledVector(it.v, dt);
      it.s.scale.setScalar(lerp(it.g0, it.g1, Math.sqrt(t)));
      it.s.material.opacity = it.a * (t < 0.1 ? t / 0.1 : 1 - (t - 0.1) / 0.9);
    }
  }
}
const smoke = new Particles(420, SMOKE_TEX);
const dust = new Particles(260, SMOKE_TEX);

// =====================================================================
// 騎馬武者
// =====================================================================
const G = {
  body: new THREE.CapsuleGeometry(0.42, 1.05, 4, 10).rotateX(Math.PI / 2),
  neck: new THREE.CylinderGeometry(0.2, 0.32, 0.95, 8),
  head: new THREE.BoxGeometry(0.26, 0.3, 0.66),
  ear: new THREE.ConeGeometry(0.05, 0.14, 4),
  leg: new THREE.CylinderGeometry(0.075, 0.06, 1.12, 6).translate(0, -0.56, 0),
  hoof: new THREE.CylinderGeometry(0.08, 0.09, 0.1, 6),
  tail: new THREE.CylinderGeometry(0.05, 0.13, 0.95, 6).translate(0, -0.47, 0),
  mane: new THREE.BoxGeometry(0.06, 0.18, 0.8),
  saddle: new THREE.BoxGeometry(0.75, 0.14, 0.75),
  cloth: new THREE.BoxGeometry(0.9, 0.5, 0.82),
  tassel: new THREE.SphereGeometry(0.09, 6, 5),
  breast: new THREE.TorusGeometry(0.5, 0.045, 5, 16, Math.PI),
  torso: new THREE.BoxGeometry(0.5, 0.58, 0.34),
  kusazuri: new THREE.CylinderGeometry(0.28, 0.42, 0.38, 8),
  thigh: new THREE.BoxGeometry(0.16, 0.16, 0.5),
  shin: new THREE.BoxGeometry(0.14, 0.5, 0.15),
  face: new THREE.SphereGeometry(0.13, 10, 8),
  kabuto: new THREE.SphereGeometry(0.19, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
  fukikaeshi: new THREE.CylinderGeometry(0.27, 0.3, 0.1, 12, 1, true),
  maedate: new THREE.TorusGeometry(0.22, 0.025, 5, 16, Math.PI),
  sode: new THREE.BoxGeometry(0.1, 0.32, 0.26),
  arm: new THREE.BoxGeometry(0.12, 0.6, 0.12).translate(0, -0.3, 0),
  whip: new THREE.CylinderGeometry(0.012, 0.02, 1.25, 4).translate(0, -0.62, 0),
  pole: new THREE.CylinderGeometry(0.025, 0.03, 3.0, 5),
  sashi: new THREE.PlaneGeometry(0.55, 1.6),
  ring: new THREE.RingGeometry(1.4, 1.8, 28).rotateX(-Math.PI / 2),
};
const HORSE_COATS = [0x5a3418, 0x7a4520, 0x2a1a12, 0x141010, 0x8b5a2b, 0xb8b0a8, 0x6e3b1e];
const ARMOR = [0x1a1a1a, 0x2a1a14, 0x6a1410, 0x1d2238, 0x3a2a12];

class Rider {
  constructor(gouIdx, isPlayer = false) {
    this.gou = gouIdx;
    this.isPlayer = isPlayer;
    this.name = isPlayer ? 'あなた' : pick(SURNAMES) + pick(GIVEN);
    this.pos = new THREE.Vector3();
    this.heading = 0; this.speed = 0; this.targetSpeed = 0;
    this.maxSpeed = isPlayer ? 11 : rand(9.5, 12.5);
    this.skill = isPlayer ? 1 : rand(0.35, 1);
    this.phase = rand(0, 10);
    this.swingT = -1; this.swingCD = 0;
    this.carrying = null;
    this.route = -1; this.returning = false;
    this.stamina = 1;
    this.thinkT = rand(0, 0.5);
    this.target = null; this.goal = new THREE.Vector2();
    this.home = new THREE.Vector2(rand(-45, 45), rand(-30, 30));
    this.score = 0;
    this.build();
  }
  build() {
    const gc = new THREE.Color(GOU[this.gou].color);
    const root = this.root = new THREE.Group();
    root.rotation.order = 'YXZ';
    const body = this.bodyG = new THREE.Group(); root.add(body);
    const coat = lam(pick(HORSE_COATS));
    const dark = lam(0x161210);
    const cast = (m) => { m.castShadow = true; return m; };
    // 馬
    const b = cast(new THREE.Mesh(G.body, coat)); b.position.set(0, 1.42, 0); body.add(b);
    const neckG = new THREE.Group(); neckG.position.set(0, 1.65, 0.72); neckG.rotation.x = 0.62; body.add(neckG);
    const n = cast(new THREE.Mesh(G.neck, coat)); n.position.y = 0.4; neckG.add(n);
    const mane = new THREE.Mesh(G.mane, dark); mane.position.set(0, 0.42, -0.2); mane.rotation.x = Math.PI / 2 - 0.05; mane.scale.z = 1.1; neckG.add(mane);
    const h = cast(new THREE.Mesh(G.head, coat)); h.position.set(0, 0.88, 0.2); h.rotation.x = 0.35; neckG.add(h);
    for (const s of [-1, 1]) { const e = new THREE.Mesh(G.ear, coat); e.position.set(0.08 * s, 1.05, -0.05); neckG.add(e); }
    // 面掛・房（野馬追の馬具は華やか）
    const omo = new THREE.Mesh(G.tassel, lam(0xd02020)); omo.position.set(0, 0.95, 0.35); omo.scale.set(1.6, 1, 1.6); neckG.add(omo);
    const tail = this.tail = cast(new THREE.Mesh(G.tail, dark)); tail.position.set(0, 1.6, -0.95); tail.rotation.x = -0.5; body.add(tail);
    this.legs = [];
    for (const [x, z] of [[0.2, 0.62], [-0.2, 0.62], [0.2, -0.62], [-0.2, -0.62]]) {
      const lg = new THREE.Group(); lg.position.set(x, 1.15, z);
      const l = cast(new THREE.Mesh(G.leg, coat)); lg.add(l);
      const hf = new THREE.Mesh(G.hoof, dark); hf.position.y = -1.1; lg.add(hf);
      body.add(lg); this.legs.push(lg);
    }
    const cloth = new THREE.Mesh(G.cloth, lam(gc.getHex())); cloth.position.set(0, 1.62, -0.05); body.add(cloth);
    const sad = new THREE.Mesh(G.saddle, lam(0x3a1a0a)); sad.position.set(0, 1.9, 0); body.add(sad);
    const br = new THREE.Mesh(G.breast, lam(0xc81e1e)); br.position.set(0, 1.42, 0.62); br.rotation.set(Math.PI / 2, 0, 0); body.add(br);
    for (let i = 0; i < 5; i++) { // 尻繋の房
      const t = new THREE.Mesh(G.tassel, lam(0xd8261e)); t.position.set(Math.cos(i / 4 * Math.PI) * 0.42, 1.35 - Math.sin(i / 4 * Math.PI) * 0.15, -0.72); body.add(t);
    }
    // 武者
    const rider = this.riderG = new THREE.Group(); rider.position.y = 1.95; body.add(rider);
    const armor = lam(pick(ARMOR));
    const odoshi = lam(gc.clone().lerp(new THREE.Color(0xffffff), 0.1).getHex());
    const t = cast(new THREE.Mesh(G.torso, armor)); t.position.y = 0.38; rider.add(t);
    const lace = new THREE.Mesh(G.torso, odoshi); lace.scale.set(1.04, 0.35, 1.06); lace.position.y = 0.25; rider.add(lace);
    const kz = new THREE.Mesh(G.kusazuri, odoshi); kz.position.y = 0.02; rider.add(kz);
    for (const s of [-1, 1]) {
      const th = new THREE.Mesh(G.thigh, armor); th.position.set(0.3 * s, -0.02, 0.15); rider.add(th);
      const sh = new THREE.Mesh(G.shin, armor); sh.position.set(0.36 * s, -0.3, 0.35); rider.add(sh);
      const so = new THREE.Mesh(G.sode, odoshi); so.position.set(0.32 * s, 0.52, 0); rider.add(so);
    }
    const face = new THREE.Mesh(G.face, lam(0xd9ad85)); face.position.y = 0.82; rider.add(face);
    const kb = cast(new THREE.Mesh(G.kabuto, armor)); kb.position.y = 0.86; rider.add(kb);
    const fk = new THREE.Mesh(G.fukikaeshi, armor); fk.position.y = 0.82; rider.add(fk);
    const md = new THREE.Mesh(G.maedate, lam(0xe2b84a, { emissive: 0x2a1c00 })); md.position.set(0, 1.0, 0.16); md.rotation.y = 0; rider.add(md);
    // 左腕（手綱）
    const la = new THREE.Group(); la.position.set(0.3, 0.6, 0.05); la.rotation.x = -0.9; rider.add(la);
    la.add(new THREE.Mesh(G.arm, armor));
    // 右腕（鞭）
    const ra = this.rArm = new THREE.Group(); ra.position.set(-0.3, 0.6, 0.05); ra.rotation.x = -0.8; rider.add(ra);
    ra.add(new THREE.Mesh(G.arm, armor));
    const wp = new THREE.Mesh(G.whip, lam(0x2a1a0e)); wp.position.y = -0.58; ra.add(wp);
    this.tip = new THREE.Object3D(); this.tip.position.y = -1.85; ra.add(this.tip);
    // 旗指物
    const sp = this.sashiG = new THREE.Group(); sp.position.set(0, 0.35, -0.22); rider.add(sp);
    const pole = new THREE.Mesh(G.pole, lam(0x2a1a0e)); pole.position.y = 1.3; sp.add(pole);
    this.sashiTex = makeSashimonoTexture(GOU[this.gou].color);
    const fl = cast(new THREE.Mesh(G.sashi, new THREE.MeshLambertMaterial({ map: this.sashiTex, side: THREE.DoubleSide })));
    fl.position.set(0, 1.85, -0.29); fl.rotation.y = Math.PI / 2; sp.add(fl);
    this.sashiFlag = fl;
    if (this.isPlayer) {
      const ring = new THREE.Mesh(G.ring, new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.55, depthWrite: false }));
      ring.position.y = 0.08; root.add(ring);
    }
    scene.add(root);
  }
  get dir() { return new THREE.Vector2(Math.sin(this.heading), Math.cos(this.heading)); }
  reachOf(flag) {
    const reach = this.isPlayer ? 3.3 : 2.7;
    const dx = flag.pos.x - this.pos.x, dz = flag.pos.z - this.pos.z;
    const dh = Math.hypot(dx, dz);
    const rel = flag.pos.y - this.pos.y;
    if (flag.state === 'air') return dh < reach && rel > 0.6 && rel < 5.6;
    if (flag.state === 'ground') return dh < 2.4;
    return false;
  }
  swing() {
    if (this.swingCD > 0 || this.carrying) return false;
    this.swingT = 0; this.swingCD = this.isPlayer ? 0.55 : rand(0.6, 1.1);
    if (this.isPlayer || this.pos.distanceTo(camera.position) < 25) Sound.whip();
    // 届く旗を探す
    let best = null, bd = 1e9;
    for (const f of flags) {
      if (f.state === 'held' || f.state === 'done') continue;
      if (!this.reachOf(f)) continue;
      const d = Math.hypot(f.pos.x - this.pos.x, f.pos.z - this.pos.z);
      if (d < bd) { bd = d; best = f; }
    }
    if (best) best.attempt(this);
    return true;
  }
  move(dt) {
    // 地形制約と移動
    this.speed = lerp(this.speed, this.targetSpeed, 1 - Math.exp(-dt * 2.2));
    const f = terrainSpeedFactor(this.pos.x, this.pos.z);
    const v = this.speed * f;
    const nx = this.pos.x + Math.sin(this.heading) * v * dt;
    const nz = this.pos.z + Math.cos(this.heading) * v * dt;
    if (allowed(nx, nz)) { this.pos.x = nx; this.pos.z = nz; }
    else if (allowed(nx, this.pos.z)) { this.pos.x = nx; this.speed *= 0.97; }
    else if (allowed(this.pos.x, nz)) { this.pos.z = nz; this.speed *= 0.97; }
    else { this.speed *= 0.5; if (!this.isPlayer) this.heading += 2.5 * dt; }
    this.pos.y = heightAt(this.pos.x, this.pos.z);
    this.effSpeed = v;
  }
  animate(dt, t) {
    const v = this.effSpeed || 0;
    const amp = clamp(v / 11, 0, 1);
    this.phase += dt * (2.2 + v * 0.55);
    const p = this.phase;
    // 襲歩（ギャロップ）の脚運び
    const offs = [0, 0.35, Math.PI * 0.9, Math.PI * 0.9 + 0.35];
    this.legs.forEach((lg, i) => { lg.rotation.x = Math.sin(p + offs[i]) * (0.15 + 0.6 * amp); });
    this.bodyG.position.y = Math.abs(Math.sin(p)) * 0.14 * amp;
    this.bodyG.rotation.x = Math.sin(p + 0.6) * 0.05 * amp;
    this.tail.rotation.x = -0.5 - amp * 0.7 + Math.sin(p * 0.5) * 0.1;
    this.riderG.rotation.x = 0.15 * amp;
    // 傾斜に合わせて馬体を傾ける
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const hf = heightAt(this.pos.x + fx, this.pos.z + fz), hb = heightAt(this.pos.x - fx, this.pos.z - fz);
    this.root.rotation.x = lerp(this.root.rotation.x, -Math.atan2(hf - hb, 2), 0.2);
    this.root.rotation.y = this.heading;
    this.root.rotation.z = lerp(this.root.rotation.z, -(this.turnRate || 0) * 0.08 * amp, 0.1);
    this.root.position.copy(this.pos);
    // 旗指物がなびく
    this.sashiFlag.rotation.y = Math.PI / 2 + Math.sin(t * 7 + this.phase) * 0.12 * (0.3 + amp);
    this.sashiG.rotation.x = -0.08 * amp + Math.sin(p) * 0.03;
    // 鞭
    if (this.swingT >= 0) {
      this.swingT += dt;
      const s = this.swingT / 0.45;
      if (s >= 1) this.swingT = -1;
      else { this.rArm.rotation.x = -0.9 - 2.3 * Math.sin(Math.PI * s); this.rArm.rotation.z = Math.sin(s * Math.PI * 2) * 0.6; }
    } else if (this.carrying) {
      this.rArm.rotation.x = lerp(this.rArm.rotation.x, -2.95, 0.2); this.rArm.rotation.z = 0;
    } else {
      const want = (this.target && this.target.state === 'air' && this.target.pos.y - this.pos.y < 14) ? -2.4 : -0.8;
      this.rArm.rotation.x = lerp(this.rArm.rotation.x, want + Math.sin(p) * 0.05, 0.08); this.rArm.rotation.z *= 0.9;
    }
    this.swingCD -= dt;
  }
}

// =====================================================================
// 御神旗
// =====================================================================
const FLAG_GEO_BASE = new THREE.PlaneGeometry(0.6, 2.8, 2, 16).translate(0, -1.4, 0);
class ShinkiFlag {
  constructor(colorHex, pos, vel) {
    this.color = colorHex;
    this.pos = pos.clone(); this.vel = vel.clone();
    this.state = 'air';
    this.holder = null;
    this.t = rand(0, 10);
    this.spin = rand(-1, 1);
    this.geo = FLAG_GEO_BASE.clone();
    this.base = Float32Array.from(this.geo.attributes.position.array);
    this.group = new THREE.Group();
    const c = document.createElement('canvas'); c.width = 32; c.height = 160;
    const x = c.getContext('2d'); const col = new THREE.Color(colorHex);
    x.fillStyle = '#' + col.getHexString(); x.fillRect(0, 0, 32, 160);
    x.fillStyle = 'rgba(255,255,255,.85)'; x.fillRect(0, 0, 32, 8);
    x.strokeStyle = 'rgba(0,0,0,.25)'; x.lineWidth = 3; x.strokeRect(1, 1, 30, 158);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    this.mesh = new THREE.Mesh(this.geo, new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide, emissive: colorHex, emissiveIntensity: 0.25 }));
    this.mesh.castShadow = true;
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.8), lam(0xeeeeee)); rod.rotation.z = Math.PI / 2;
    this.group.add(this.mesh, rod);
    scene.add(this.group);
    // 落下地点の目安
    this.marker = new THREE.Mesh(new THREE.RingGeometry(1.6, 2.2, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.4, depthWrite: false }));
    scene.add(this.marker);
    this.attempts = [];
  }
  attempt(rider) {
    // 周囲で同時に鞭を振る者がいれば競り合い
    const rivals = riders.filter(r => r !== rider && !r.carrying && r.reachOf(this) && r.swingT >= 0 && r.swingT < 0.4).length;
    const near = riders.filter(r => r !== rider && !r.carrying && r.reachOf(this)).length;
    let p = rider.isPlayer ? 0.82 : 0.45 + rider.skill * 0.35;
    if (this.state === 'ground') p = 0.95;
    p /= (1 + rivals * 0.8 + near * 0.15);
    if (Math.random() < p) { this.grab(rider); return; }
    if (this.state === 'air' && (rivals > 0 || Math.random() < 0.35)) {
      // 鞭に弾かれて舞い上がる
      this.vel.y = rand(2.5, 5.5); this.vel.x += rand(-2.5, 2.5); this.vel.z += rand(-2.5, 2.5);
      if (rider.isPlayer || near > 0 && this.pos.distanceTo(player.pos) < 30) log('御神旗が鞭に弾かれ再び舞い上がる！', '#ffd');
    }
  }
  grab(rider) {
    this.state = 'held'; this.holder = rider; rider.carrying = this; rider.route = -1; rider.target = null;
    this.marker.visible = false;
    const who = `${GOU[rider.gou].name}・${rider.name}`;
    if (rider.isPlayer) {
      log('御神旗を獲得！　羊腸の坂を登り本陣へ奉納せよ！', '#ffe76a', true);
      showBanner('御神旗 獲得！'); Sound.cheer(0.4);
    } else {
      log(`${who}、${this.color === FLAG_COLORS[0] ? '黄' : '青'}の御神旗を獲得！`, GOU[rider.gou].color);
      Sound.cheer(0.12);
    }
  }
  update(dt, wind) {
    this.t += dt;
    if (this.state === 'air') {
      // 空気抵抗で終端速度に近づき、風に流される
      const flutter = Math.sin(this.t * 1.7) * 1.2;
      this.vel.y += -GRAV * dt;
      if (this.vel.y < -FALL_SPEED) this.vel.y += (-FALL_SPEED - this.vel.y) * (1 - Math.exp(-dt * 4));
      const wx = wind.x + flutter * Math.cos(this.t * 0.7), wz = wind.y + flutter * Math.sin(this.t * 0.9);
      this.vel.x += (wx - this.vel.x) * (1 - Math.exp(-dt * 0.8));
      this.vel.z += (wz - this.vel.z) * (1 - Math.exp(-dt * 0.8));
      this.pos.addScaledVector(this.vel, dt);
      // 場外へは流れすぎない
      const r = ovalR(this.pos.x, this.pos.z);
      if (r > 0.95) { this.vel.x -= this.pos.x / FIELD_A * dt * 6; this.vel.z -= this.pos.z / FIELD_B * dt * 6; }
      const gy = heightAt(this.pos.x, this.pos.z);
      if (this.pos.y < gy + 0.4) { this.pos.y = gy + 0.05; this.state = 'ground'; this.vel.set(0, 0, 0); }
      this.group.position.copy(this.pos);
      this.group.rotation.set(Math.sin(this.t * 1.3) * 0.25, this.group.rotation.y + this.spin * dt, Math.sin(this.t * 1.1) * 0.2);
      this.wave(1);
      this.marker.position.set(this.pos.x, gy + 0.1, this.pos.z);
      this.marker.material.opacity = clamp(0.65 - (this.pos.y - gy) / 120, 0.18, 0.6);
    } else if (this.state === 'ground') {
      this.group.position.copy(this.pos);
      this.group.rotation.set(-Math.PI / 2, this.group.rotation.y, 0);
      this.wave(0.15);
      this.marker.position.set(this.pos.x, this.pos.y + 0.05, this.pos.z);
    } else if (this.state === 'held') {
      const h = this.holder;
      h.tip.getWorldPosition(this.group.position);
      const sp = h.effSpeed || 0;
      this.group.rotation.set(clamp(sp * 0.09, 0, 1.3), h.heading, 0, 'YXZ');
      this.wave(1.3);
    }
  }
  wave(k) {
    const a = this.geo.attributes.position, b = this.base;
    for (let i = 0; i < a.count; i++) {
      const y = b[i * 3 + 1], x = b[i * 3];
      const v = -y / 2.8;
      a.setZ(i, Math.sin(this.t * 6 + v * 5 + x * 2) * 0.22 * v * k);
      a.setX(i, x + Math.sin(this.t * 3 + v * 3) * 0.12 * v * k);
    }
    a.needsUpdate = true;
    this.geo.computeVertexNormals();
  }
  remove() {
    scene.remove(this.group); scene.remove(this.marker);
    this.geo.dispose(); this.state = 'done';
  }
}

// =====================================================================
// 花火（昼花火）
// =====================================================================
const shells = [];
function launchShell() {
  const s = {
    pos: LAUNCH.clone().add(new THREE.Vector3(rand(-1, 1), 1, rand(-1, 1))),
    vel: new THREE.Vector3(rand(-1, 1), 27, rand(-1, 1)),
    t: 0, trail: 0,
  };
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.25, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffe0a0 }));
  m.position.copy(s.pos); scene.add(m); s.mesh = m;
  shells.push(s);
  Sound.launch();
  for (let i = 0; i < 10; i++) smoke.emit(LAUNCH.clone().setY(1), new THREE.Vector3(rand(-2, 2), rand(1, 4), rand(-2, 2)), rand(2, 3.5), 2, 6, 0xdddddd, 0.7, 1);
}
function updateShells(dt) {
  for (let i = shells.length - 1; i >= 0; i--) {
    const s = shells[i];
    s.t += dt;
    s.vel.y -= 9.8 * dt * 0.5;
    s.pos.addScaledVector(s.vel, dt);
    s.mesh.position.copy(s.pos);
    s.trail -= dt;
    if (s.trail <= 0) { s.trail = 0.03; smoke.emit(s.pos, new THREE.Vector3(rand(-0.3, 0.3), 0, rand(-0.3, 0.3)), 2.5, 0.8, 2.6, 0xeeeeee, 0.6, 0.5); }
    if (s.vel.y < 6 || s.t > 3) { // 炸裂
      scene.remove(s.mesh); shells.splice(i, 1);
      const p = s.pos;
      const cols = [0xffffff, 0xffffff, 0xffd9e8, 0xfff2b0, 0xd8f0ff];
      for (let k = 0; k < 55; k++) {
        const d = new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(rand(6, 16));
        smoke.emit(p, d, rand(5, 8), 4, rand(12, 20), pick(cols), 0.9, 1.4);
      }
      for (let k = 0; k < 14; k++) {
        const d = new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(rand(18, 28));
        smoke.emit(p, d, 0.5, 2, 4, 0xfff0a0, 1, 4);
      }
      const dist = p.distanceTo(camera.position);
      Sound.boom(dist / 340, clamp(140 / dist, 0.2, 0.9));
      // 二本の御神旗が舞い降りる
      FLAG_COLORS.forEach((c, j) => {
        const sgn = j ? 1 : -1;
        const f = new ShinkiFlag(c, p, new THREE.Vector3(sgn * rand(2, 4), rand(1, 3), rand(-2, 2)));
        flags.push(f);
      });
      log(`花火炸裂！　二本の御神旗が舞い降りる（${state.shellNo}発目）`, '#fff');
    }
  }
}

// =====================================================================
// 状態
// =====================================================================
let riders = [], flags = [], player = null;
const state = {
  phase: 'title', time: 0, shellNo: 0, totalShells: 10, nextShell: 0, interval: 12,
  playerGou: 0, gouScores: [0, 0, 0, 0, 0], wind: new THREE.Vector2(1, 0), endTimer: 0, lookUp: false,
};

function resetGame() {
  for (const r of riders) scene.remove(r.root);
  for (const f of flags) if (f.state !== 'done') f.remove();
  riders = []; flags = [];
  for (const s of shells) scene.remove(s.mesh); shells.length = 0;
  state.gouScores = [0, 0, 0, 0, 0];
  state.shellNo = 0; state.time = 0; state.endTimer = 0; state.quiet = 0;
  player = new Rider(state.playerGou, true);
  player.pos.set(0, 0, 55); player.heading = Math.PI;
  riders.push(player);
  for (let i = 0; i < NUM_AI; i++) {
    const g = i % 5;
    const r = new Rider(g);
    const a = rand(0, Math.PI * 2), d = rand(10, 50);
    r.pos.set(Math.cos(a) * d * 1.4, 0, Math.sin(a) * d);
    r.heading = rand(0, Math.PI * 2);
    riders.push(r);
  }
  for (const r of riders) r.pos.y = heightAt(r.pos.x, r.pos.z);
  newWind();
  logEl.innerHTML = '';
  updateHUDStatic();
}
function newWind() {
  const a = rand(0, Math.PI * 2), s = rand(0.4, 3.0);
  state.wind.set(Math.cos(a) * s, Math.sin(a) * s);
  const dirs = ['北', '北東', '東', '南東', '南', '南西', '西', '北西'];
  // 風が吹いてくる方角（-z が北）
  const from = Math.atan2(-state.wind.x, state.wind.y); // 0=北
  const idx = ((Math.round(from / (Math.PI / 4)) % 8) + 8) % 8;
  document.getElementById('windText').textContent = `${dirs[idx]}の風 ${s.toFixed(1)}m/s`;
}

// =====================================================================
// AI
// =====================================================================
function routeIndexFor(r) {
  // 道のうち現在地に最も近い点から登る
  let best = 0, bd = 1e9;
  for (let i = 0; i < PATH.length; i++) {
    const d = Math.hypot(PATH[i].x - r.pos.x, PATH[i].y - r.pos.z);
    if (d < bd) { bd = d; best = i; }
  }
  return bd > 12 ? 0 : best;
}
function steerTo(r, gx, gz, dt, spd) {
  const want = Math.atan2(gx - r.pos.x, gz - r.pos.z);
  const d = angDiff(r.heading, want);
  const maxTurn = (2.6 - clamp(r.speed / 14, 0, 1) * 1.1) * dt;
  const turn = clamp(d, -maxTurn, maxTurn);
  r.heading += turn; r.turnRate = turn / dt;
  r.targetSpeed = Math.abs(d) > 1.6 ? Math.min(spd, 4) : spd;
}
function updateAI(r, dt) {
  r.thinkT -= dt;
  if (r.carrying) { followRoute(r, dt, true); return; }
  if (r.returning) { followRoute(r, dt, false); return; }
  if (r.thinkT <= 0) {
    r.thinkT = rand(0.3, 0.7);
    let best = null, bs = 1e9;
    for (const f of flags) {
      if (f.state !== 'air' && f.state !== 'ground') continue;
      const tReach = f.state === 'air' ? Math.max(0, (f.pos.y - r.pos.y - 3.5) / FALL_SPEED) : 0;
      const px = f.pos.x + f.vel.x * Math.min(tReach, 6), pz = f.pos.z + f.vel.z * Math.min(tReach, 6);
      const d = Math.hypot(px - r.pos.x, pz - r.pos.z) * rand(0.8, 1.25);
      if (d < bs) { bs = d; best = f; r.goal.set(px, pz); }
    }
    r.target = best;
    r.idleT = (r.idleT || 0) - 0.5;
    if (!best && r.idleT <= 0) { r.idleT = rand(3, 8); r.goal.copy(r.home).add(new THREE.Vector2(rand(-8, 8), rand(-8, 8))); }
  }
  const f = r.target;
  if (f && (f.state === 'air' || f.state === 'ground')) {
    let gx = r.goal.x, gz = r.goal.y;
    const dh = Math.hypot(f.pos.x - r.pos.x, f.pos.z - r.pos.z);
    if (dh < 10) { gx = f.pos.x; gz = f.pos.z; }
    const rel = f.pos.y - r.pos.y;
    const dist = Math.hypot(gx - r.pos.x, gz - r.pos.z);
    const spd = dist > 18 ? r.maxSpeed : lerp(2.5, r.maxSpeed, dist / 18);
    steerTo(r, gx, gz, dt, spd);
    if (r.reachOf(f) && Math.random() < dt * (3 + r.skill * 4) * (rel < 4.8 ? 1 : 0.3)) r.swing();
  } else {
    const d = Math.hypot(r.goal.x - r.pos.x, r.goal.y - r.pos.z);
    steerTo(r, r.goal.x, r.goal.y, dt, d > 6 ? 4.5 : 1.2);
  }
}
function followRoute(r, dt, up) {
  if (r.route < 0) r.route = up ? routeIndexFor(r) : PATH.length - 1;
  const wp = PATH[r.route];
  const d = Math.hypot(wp.x - r.pos.x, wp.y - r.pos.z);
  steerTo(r, wp.x, wp.y, dt, r.route === 0 && up && d > 20 ? r.maxSpeed : 7);
  if (d < 2.5) {
    r.route += up ? 1 : -1;
    if (up && r.route >= PATH.length) { r.route = PATH.length - 1; }
    if (!up && r.route < 0) { r.returning = false; r.route = -1; r.home.set(rand(-45, 45), rand(-30, 30)); }
  }
  if (up && inSummit(r.pos.x, r.pos.z)) present(r);
}
function present(r) {
  const f = r.carrying; if (!f) return;
  f.remove(); r.carrying = null; r.score++;
  state.gouScores[r.gou]++;
  r.returning = !r.isPlayer; r.route = -1;
  Sound.taiko(); Sound.taiko(0.25);
  if (r.isPlayer) {
    showBanner('奉納！　御神酒を賜る'); Sound.cheer(0.5);
    log(`本陣にて御神旗を奉納。総大将より御神酒を賜った！（通算 ${r.score} 旗）`, '#ffe76a', true);
  } else {
    log(`${GOU[r.gou].name}・${r.name}、本陣に御神旗を奉納`, GOU[r.gou].color);
  }
  updateHUDStatic();
}

// 騎馬同士の押し合い
function separate() {
  for (let i = 0; i < riders.length; i++) {
    const a = riders[i];
    for (let j = i + 1; j < riders.length; j++) {
      const b = riders[j];
      const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > 4.4 || d2 < 1e-6) continue;
      if (hillH(a.pos.x, a.pos.z) > 1 && hillH(b.pos.x, b.pos.z) > 1) continue; // 坂道ではすれ違い
      const d = Math.sqrt(d2), push = (2.1 - d) * 0.5;
      const ux = dx / d, uz = dz / d;
      if (allowed(a.pos.x - ux * push, a.pos.z - uz * push)) { a.pos.x -= ux * push; a.pos.z -= uz * push; }
      if (allowed(b.pos.x + ux * push, b.pos.z + uz * push)) { b.pos.x += ux * push; b.pos.z += uz * push; }
    }
  }
}

// =====================================================================
// 入力
// =====================================================================
const keys = {};
const touch = { active: false, x: 0, y: 0, dash: false, id: null };
addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (state.phase !== 'title' && state.phase !== 'result') {
    if (e.code === 'Space') { e.preventDefault(); if (player && !e.repeat) player.swing(); }
    if (e.code === 'KeyF') state.lookUp = !state.lookUp;
    if (e.code === 'KeyM') Sound.toggle();
  }
  if (e.code.startsWith('Arrow')) e.preventDefault();
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
let camDist = 13;
addEventListener('wheel', (e) => { camDist = clamp(camDist + e.deltaY * 0.01, 7, 34); }, { passive: true });

const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
if (isTouch) document.body.classList.add('touch');
{
  const stick = document.getElementById('stick'), knob = document.getElementById('knob');
  const upd = (t) => {
    const r = stick.getBoundingClientRect();
    let x = (t.clientX - (r.left + r.width / 2)) / (r.width / 2), y = (t.clientY - (r.top + r.height / 2)) / (r.height / 2);
    const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
    touch.x = x; touch.y = y;
    knob.style.left = (45 + x * 45) + 'px'; knob.style.top = (45 + y * 45) + 'px';
  };
  stick.addEventListener('touchstart', (e) => { e.preventDefault(); const t = e.changedTouches[0]; touch.id = t.identifier; touch.active = true; upd(t); }, { passive: false });
  stick.addEventListener('touchmove', (e) => { e.preventDefault(); for (const t of e.changedTouches) if (t.identifier === touch.id) upd(t); }, { passive: false });
  const end = (e) => { for (const t of e.changedTouches) if (t.identifier === touch.id) { touch.active = false; touch.x = touch.y = 0; knob.style.left = knob.style.top = '45px'; } };
  stick.addEventListener('touchend', end); stick.addEventListener('touchcancel', end);
  const btn = (id, down, up) => {
    const b = document.getElementById(id);
    b.addEventListener('touchstart', (e) => { e.preventDefault(); down(); }, { passive: false });
    if (up) b.addEventListener('touchend', (e) => { e.preventDefault(); up(); }, { passive: false });
    b.addEventListener('mousedown', down); if (up) b.addEventListener('mouseup', up);
  };
  btn('btnWhip', () => player && player.swing());
  btn('btnDash', () => { touch.dash = true; }, () => { touch.dash = false; });
  btn('btnLook', () => { state.lookUp = !state.lookUp; });
}

function updatePlayer(dt) {
  const p = player;
  const dashing = (keys.ShiftLeft || keys.ShiftRight || touch.dash) && p.stamina > 0.02;
  const top = dashing ? 16 : p.maxSpeed;
  if (touch.active && (Math.abs(touch.x) + Math.abs(touch.y) > 0.15)) {
    // スティックはカメラ基準の方向
    const camYaw = Math.atan2(player.pos.x - camera.position.x, player.pos.z - camera.position.z);
    const want = camYaw + Math.atan2(-touch.x, -touch.y);
    const d = angDiff(p.heading, want);
    const mt = 2.4 * dt; const turn = clamp(d, -mt, mt); p.heading += turn; p.turnRate = turn / dt;
    p.targetSpeed = top * clamp(Math.hypot(touch.x, touch.y), 0, 1);
  } else {
    const fwd = keys.ArrowUp || keys.KeyW, back = keys.ArrowDown || keys.KeyS;
    const left = keys.ArrowLeft || keys.KeyA, right = keys.ArrowRight || keys.KeyD;
    const tr = (2.5 - clamp(p.speed / 16, 0, 1) * 0.9);
    const turn = ((left ? 1 : 0) - (right ? 1 : 0)) * tr;
    p.heading += turn * dt; p.turnRate = turn;
    if (fwd) p.targetSpeed = top; else if (back) p.targetSpeed = 0; else p.targetSpeed = Math.max(0, Math.min(p.targetSpeed, p.speed) - dt * 4);
  }
  if (dashing && p.speed > 8) p.stamina = Math.max(0, p.stamina - dt * 0.2);
  else p.stamina = Math.min(1, p.stamina + dt * 0.11);
  if (p.carrying && inSummit(p.pos.x, p.pos.z)) present(p);
}

// =====================================================================
// カメラ
// =====================================================================
const camPos = new THREE.Vector3(0, 20, 90), camLook = new THREE.Vector3();
function nearestFlag(from) {
  let best = null, bd = 1e9;
  for (const f of flags) {
    if (f.state !== 'air' && f.state !== 'ground') continue;
    const d = Math.hypot(f.pos.x - from.x, f.pos.z - from.z);
    if (d < bd) { bd = d; best = f; }
  }
  return best;
}
function updateCamera(dt) {
  const p = player;
  const fx = Math.sin(p.heading), fz = Math.cos(p.heading);
  const tgtFlag = nearestFlag(p.pos);
  let look = new THREE.Vector3(p.pos.x + fx * 4, p.pos.y + 2.6, p.pos.z + fz * 4);
  let height = 4.2 + camDist * 0.22;
  if (state.lookUp && tgtFlag) {
    const fl = tgtFlag.pos.clone();
    look.lerp(fl, 0.65);
    height = 2.5 + camDist * 0.1;
  }
  const want = new THREE.Vector3(p.pos.x - fx * camDist, p.pos.y + height, p.pos.z - fz * camDist);
  const gh = heightAt(want.x, want.z) + 1.5;
  if (want.y < gh) want.y = gh;
  camPos.lerp(want, 1 - Math.exp(-dt * 4));
  camLook.lerp(look, 1 - Math.exp(-dt * 6));
  camera.position.copy(camPos);
  camera.lookAt(camLook);
  sun.position.set(p.pos.x + 60, p.pos.y + 120, p.pos.z + 45);
  sun.target.position.copy(p.pos);
}
// タイトル画面の周回カメラ
function updateTitleCamera(t) {
  const a = t * 0.05;
  camera.position.set(Math.cos(a) * 95, 28, Math.sin(a) * 75 + 10);
  camera.lookAt(0, 6, -30);
}

// =====================================================================
// HUD
// =====================================================================
const logEl = document.getElementById('log');
function log(msg, color = '#fff', big = false) {
  const d = document.createElement('div');
  d.textContent = msg; d.style.color = color; if (big) d.style.fontWeight = 'bold';
  logEl.appendChild(d);
  while (logEl.children.length > 5) logEl.removeChild(logEl.firstChild);
  setTimeout(() => { d.style.opacity = '0'; setTimeout(() => d.remove(), 1000); }, 6000);
}
let bannerTimer = null;
function showBanner(text, ms = 2200) {
  const b = document.getElementById('banner');
  b.textContent = text; b.classList.remove('hidden');
  clearTimeout(bannerTimer); bannerTimer = setTimeout(() => b.classList.add('hidden'), ms);
}
function updateHUDStatic() {
  document.getElementById('shellNo').textContent = state.shellNo;
  document.getElementById('shellTotal').textContent = state.totalShells;
  document.getElementById('playerScore').textContent = player ? player.score : 0;
  const order = GOU.map((g, i) => i).sort((a, b) => state.gouScores[b] - state.gouScores[a]);
  document.getElementById('gouBoard').innerHTML = '<div style="color:#d9b46c">郷別 奉納数</div>' + order.map(i =>
    `<div class="${i === state.playerGou ? 'me' : ''}"><span class="sw" style="background:${GOU[i].color}"></span>${GOU[i].name}　${state.gouScores[i]}</div>`).join('');
}
const markerEls = [];
const arrowEl = document.getElementById('arrow'), guideText = document.getElementById('guideText');
const reachEl = document.getElementById('reach'), carryEl = document.getElementById('carrying');
const mm = document.getElementById('minimap'), mctx = mm.getContext('2d');
function updateHUD() {
  const p = player;
  // 案内矢印
  let tx, tz, label;
  if (p.carrying) {
    const idx = routeIndexFor(p);
    const wp = PATH[Math.min(PATH.length - 1, idx + (Math.hypot(PATH[idx].x - p.pos.x, PATH[idx].y - p.pos.z) < 6 ? 3 : 0))];
    tx = wp.x; tz = wp.y;
    label = `本陣へ奉納せよ　${Math.round(Math.hypot(SUMMIT.x - p.pos.x, SUMMIT.z - p.pos.z))}m`;
  } else {
    const f = nearestFlag(p.pos);
    if (f) {
      tx = f.pos.x; tz = f.pos.z;
      const h = Math.max(0, f.pos.y - heightAt(f.pos.x, f.pos.z));
      label = `御神旗まで ${Math.round(Math.hypot(tx - p.pos.x, tz - p.pos.z))}m　高さ ${h.toFixed(0)}m`;
    } else if (state.phase === 'battle' && state.shellNo < state.totalShells) {
      label = `次の花火まで ${Math.max(0, state.nextShell - state.time).toFixed(0)} 秒`;
    } else label = '';
  }
  if (tx !== undefined) {
    const v = new THREE.Vector3(tx - camera.position.x, 0, tz - camera.position.z);
    const fwd = new THREE.Vector3(); camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const ang = Math.atan2(v.dot(right), v.dot(fwd));
    arrowEl.style.transform = `rotate(${ang}rad)`; arrowEl.style.visibility = 'visible';
  } else arrowEl.style.visibility = 'hidden';
  guideText.textContent = label;
  // 届く表示
  const canReach = !p.carrying && flags.some(f => (f.state === 'air' || f.state === 'ground') && p.reachOf(f));
  reachEl.classList.toggle('hidden', !canReach);
  if (isTouch) reachEl.textContent = '届く！　鞭を振れ';
  carryEl.classList.toggle('hidden', !p.carrying);
  document.getElementById('staminaBar').style.width = (p.stamina * 100) + '%';
  // 画面上の旗マーカー
  const active = flags.filter(f => f.state !== 'done');
  while (markerEls.length < active.length) {
    const d = document.createElement('div'); d.className = 'mk'; document.getElementById('markers').appendChild(d); markerEls.push(d);
  }
  markerEls.forEach((el, i) => {
    const f = active[i];
    if (!f) { el.style.display = 'none'; return; }
    const v = f.pos.clone(); v.y += 0.6; v.project(camera);
    if (v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1) { el.style.display = 'none'; return; }
    el.style.display = 'block';
    el.style.left = ((v.x + 1) / 2 * innerWidth) + 'px';
    el.style.top = ((1 - v.y) / 2 * innerHeight) + 'px';
    const c = '#' + new THREE.Color(f.color).getHexString();
    const d = Math.round(f.pos.distanceTo(p.pos));
    el.style.color = c;
    el.innerHTML = f.state === 'held' ? (f.holder === p ? '' : `${GOU[f.holder.gou].name}<br>▼`) : `御神旗 ${d}m<br>▼`;
  });
  drawMinimap();
}
function drawMinimap() {
  const W = mm.width, H = mm.height;
  const sx = (x) => W / 2 + x * 0.68, sz = (z) => H * 0.62 + z * 0.68;
  mctx.clearRect(0, 0, W, H);
  mctx.fillStyle = 'rgba(70,110,40,.75)'; mctx.beginPath(); mctx.ellipse(sx(0), sz(0), FIELD_A * 0.68, FIELD_B * 0.68, 0, 0, Math.PI * 2); mctx.fill();
  mctx.strokeStyle = 'rgba(190,160,110,.9)'; mctx.lineWidth = 4; mctx.beginPath(); mctx.ellipse(sx(0), sz(0), FIELD_A * 0.64, FIELD_B * 0.64, 0, 0, Math.PI * 2); mctx.stroke();
  mctx.fillStyle = 'rgba(40,80,30,.9)'; mctx.beginPath(); mctx.arc(sx(HILL.x), sz(HILL.z), HILL.r * 0.68 * 0.9, 0, Math.PI * 2); mctx.fill();
  mctx.strokeStyle = '#d8b878'; mctx.lineWidth = 2; mctx.beginPath();
  PATH.forEach((q, i) => i ? mctx.lineTo(sx(q.x), sz(q.y)) : mctx.moveTo(sx(q.x), sz(q.y))); mctx.stroke();
  mctx.fillStyle = '#fff3b0'; mctx.beginPath(); mctx.arc(sx(SUMMIT.x), sz(SUMMIT.z), 4, 0, Math.PI * 2); mctx.fill();
  mctx.fillStyle = '#fff'; mctx.font = '10px sans-serif'; mctx.fillText('本陣', sx(SUMMIT.x) + 6, sz(SUMMIT.z) + 3);
  for (const r of riders) {
    if (r === player) continue;
    mctx.fillStyle = GOU[r.gou].color; mctx.fillRect(sx(r.pos.x) - 1.5, sz(r.pos.z) - 1.5, 3, 3);
  }
  const blink = (performance.now() / 250 | 0) % 2;
  for (const f of flags) {
    if (f.state === 'done') continue;
    mctx.fillStyle = '#' + new THREE.Color(f.color).getHexString();
    const s = f.state === 'held' ? 4 : (blink ? 6 : 4);
    mctx.fillRect(sx(f.pos.x) - s / 2, sz(f.pos.z) - s / 2, s, s);
  }
  // 自分
  const p = player;
  mctx.save(); mctx.translate(sx(p.pos.x), sz(p.pos.z)); mctx.rotate(-p.heading + Math.PI);
  mctx.fillStyle = '#fff'; mctx.strokeStyle = '#000'; mctx.lineWidth = 1;
  mctx.beginPath(); mctx.moveTo(0, -6); mctx.lineTo(4, 4); mctx.lineTo(-4, 4); mctx.closePath(); mctx.fill(); mctx.stroke();
  mctx.restore();
}

// =====================================================================
// 進行
// =====================================================================
function startGame() {
  Sound.init();
  resetGame();
  state.phase = 'intro'; state.time = 0;
  state.nextShell = 6;
  document.getElementById('title').classList.add('hidden');
  document.getElementById('result').classList.add('hidden');
  document.getElementById('hud').classList.remove('hidden');
  document.getElementById('touch').classList.toggle('hidden', !isTouch);
  camPos.set(player.pos.x, player.pos.y + 6, player.pos.z + 14);
  showBanner('法螺貝の音を合図に　神旗争奪戦　開始', 3200);
  Sound.conch(0.2); Sound.conch(3.2);
  log('総大将の命により、雲雀ヶ原にて神旗争奪戦を執り行う。', '#ffe');
}
function finishGame() {
  state.phase = 'result';
  const order = GOU.map((g, i) => i).sort((a, b) => state.gouScores[b] - state.gouScores[a]);
  const s = player.score;
  const title = s >= 4 ? '一騎当千の猛将' : s >= 2 ? '誉れ高き騎馬武者' : s === 1 ? '御神旗奉納の栄誉' : '次こそは御神旗を';
  document.getElementById('resultTitle').textContent = `あなたの奉納数　${s} 旗　―　${title}`;
  const top = riders.slice().sort((a, b) => b.score - a.score).slice(0, 3).filter(r => r.score > 0);
  document.getElementById('resultBody').innerHTML =
    '<table>' + order.map((i, k) => `<tr class="${i === state.playerGou ? 'me' : ''}"><td>${k + 1}位</td><td><span style="color:${GOU[i].color}">■</span> ${GOU[i].name}</td><td>${state.gouScores[i]} 旗</td></tr>`).join('') + '</table>' +
    (top.length ? '<div style="font-size:14px;color:#d9b46c">最多奉納　' + top.map(r => `${GOU[r.gou].name}・${r.name}（${r.score}）`).join('　') + '</div>' : '');
  document.getElementById('result').classList.remove('hidden');
  document.getElementById('touch').classList.add('hidden');
  Sound.conch();
}

function update(dt, t) {
  state.time += dt;
  if (state.phase === 'intro' && state.time > 3) state.phase = 'battle';
  if (state.phase === 'battle') {
    if (state.shellNo < state.totalShells && state.time >= state.nextShell) {
      state.shellNo++; state.nextShell = state.time + state.interval;
      if (state.shellNo > 1 && Math.random() < 0.5) newWind();
      launchShell();
      updateHUDStatic();
    }
    if (state.shellNo >= state.totalShells && shells.length === 0) {
      const live = flags.some(f => f.state !== 'done');
      state.endTimer += dt;
      state.quiet = live ? 0 : (state.quiet || 0) + dt;
      if (state.quiet > 2.5 || state.endTimer > 90) {
        state.phase = 'ending'; state.endT = state.time; showBanner('神旗争奪戦　これにて終了', 3000);
      }
    }
  }
  if (state.phase === 'ending' && state.time - state.endT > 3.2) finishGame();

  updatePlayer(dt);
  for (const r of riders) if (!r.isPlayer) updateAI(r, dt);
  for (const r of riders) r.move(dt);
  separate();
  for (const r of riders) r.animate(dt, t);
  updateShells(dt);
  for (const f of flags) if (f.state !== 'done') f.update(dt, state.wind);
  flags = flags.filter(f => f.state !== 'done');
  smoke.update(dt, state.wind);
  dust.update(dt, null);
  // 土埃と蹄の音
  for (const r of riders) {
    const v = r.effSpeed || 0;
    if (v > 6 && hillH(r.pos.x, r.pos.z) < 1 && r.pos.distanceTo(camera.position) < 70 && Math.random() < dt * v * 0.35) {
      dust.emit(new THREE.Vector3(r.pos.x - Math.sin(r.heading) * 1.2, r.pos.y + 0.3, r.pos.z - Math.cos(r.heading) * 1.2),
        new THREE.Vector3(rand(-0.5, 0.5), rand(0.5, 1.2), rand(-0.5, 0.5)), rand(1, 1.8), 0.8, 3, 0xc8b08a, 0.45, 1);
    }
  }
  const pv = player.effSpeed || 0;
  player.hoofAcc = (player.hoofAcc || 0) + dt * (2.2 + pv * 0.55) / (Math.PI * 2) * 4;
  if (player.hoofAcc > 1) { player.hoofAcc -= 1; if (pv > 1) Sound.hoof(clamp(pv / 16, 0, 1) * 0.35); }
  updateCamera(dt);
  updateHUD();
}

// =====================================================================
// タイトル画面
// =====================================================================
{
  const gs = document.getElementById('gouSelect');
  GOU.forEach((g, i) => {
    const b = document.createElement('button');
    b.innerHTML = `<span style="color:${g.color}">■</span> ${g.name}`;
    if (i === 0) b.classList.add('sel');
    b.onclick = () => { [...gs.children].forEach(c => c.classList.remove('sel')); b.classList.add('sel'); state.playerGou = i; };
    gs.appendChild(b);
  });
  const ss = document.getElementById('shellSelect');
  [...ss.children].forEach(b => b.onclick = () => { [...ss.children].forEach(c => c.classList.remove('sel')); b.classList.add('sel'); state.totalShells = +b.dataset.n; });
  document.getElementById('startBtn').onclick = startGame;
  document.getElementById('againBtn').onclick = () => {
    document.getElementById('result').classList.add('hidden');
    document.getElementById('title').classList.remove('hidden');
    document.getElementById('hud').classList.add('hidden');
    state.phase = 'title';
  };
}

// タイトル背景用に武者を走らせておく
const demo = [];
for (let i = 0; i < 24; i++) {
  const r = new Rider(i % 5); const a = rand(0, Math.PI * 2);
  r.pos.set(Math.cos(a) * rand(10, 60), 0, Math.sin(a) * rand(10, 45)); r.heading = rand(0, 6.28); demo.push(r);
}

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

let last = performance.now(), demoFlagT = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  const t = now / 1000;
  if (state.phase === 'title' || state.phase === 'result') {
    if (state.phase === 'title') {
      if (demo[0].root.parent !== scene) demo.forEach(r => scene.add(r.root));
      if (riders.length) { for (const r of riders) scene.remove(r.root); for (const f of flags) if (f.state !== 'done') f.remove(); riders = []; flags = []; }
      for (const r of demo) {
        r.thinkT -= dt;
        if (r.thinkT <= 0) { r.thinkT = rand(2, 5); r.goal.set(rand(-80, 80), rand(-55, 55)); }
        steerTo(r, r.goal.x, r.goal.y, dt, 9); r.move(dt); r.animate(dt, t);
      }
      demoFlagT -= dt;
      if (demoFlagT <= 0) { demoFlagT = 9; state.shellNo = 0; launchShell(); }
      updateShells(dt);
      for (const f of flags) { f.update(dt, state.wind); if (f.state === 'ground') f.remove(); }
      flags = flags.filter(f => f.state !== 'done');
      smoke.update(dt, state.wind);
      updateTitleCamera(t);
    } else {
      // 結果画面の背後でも場面は動き続ける
      for (const r of riders) if (!r.isPlayer) updateAI(r, dt);
      for (const r of riders) { r.move(dt); r.animate(dt, t); }
      smoke.update(dt, state.wind);
    }
  } else {
    if (demo[0].root.parent === scene) demo.forEach(r => scene.remove(r.root));
    update(dt, t);
  }
  renderer.render(scene, camera);
}
requestAnimationFrame(loop);

// デバッグ用（?debug でのみ公開）
if (new URLSearchParams(location.search).has('debug')) {
  window.__nomaoi = { state, update, startGame, get riders() { return riders; }, get flags() { return flags; }, get player() { return player; } };
}
