/**
 * Chế độ xem hành tinh cho Bản đồ (Three.js). Chỉ được nạp bằng dynamic import từ MapScreen.
 * - MỘT WebGLRenderer dùng chung (singleton): tạo mới thì hủy bản cũ; dispose đầy đủ khi đóng.
 * - Texture 2048x1024 vẽ từ dữ liệu bản đồ (địa hình, vùng, lãnh thổ, sương mù); chỉ vẽ lại khi dữ liệu đổi.
 * - Bản đồ chiếm mảnh 120°x120° (vĩ độ ±60°) của quả cầu; phần còn lại là đại dương.
 */
import {
  AdditiveBlending, AmbientLight, BackSide, BufferGeometry, CanvasTexture, Color, DirectionalLight, Float32BufferAttribute, Group,
  Material, Mesh, MeshLambertMaterial, MeshStandardMaterial, PerspectiveCamera, Points, PointsMaterial, Raycaster, Scene, ShaderMaterial,
  SphereGeometry, SRGBColorSpace, Sprite, SpriteMaterial, Texture, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { BALANCE, ZONES } from '@/core/balance';
import { seededRng } from '@/core/rng';
import { POI_KIND, ROAD, TERRAIN, TERRITORIES, TERRITORY_MAP, WORLD, ZONE_MAP, cellHash, idx, type Poi } from '@/data/worldMap';
import { lightAt } from '@/systems/clock';

export interface PlanetData {
  explored: readonly number[]; seen: readonly number[]; pois: readonly Poi[]; party: { x: number; y: number }; allianceId: string | null; cycleT: number;
}
export interface PlanetOpts {
  container: HTMLElement;
  getData(): PlanetData;
  /** 'space': bay từ ngoài không gian xuống căn cứ · 'out': lùi ra từ bản đồ phẳng. */
  mode: 'space' | 'out';
  start: { x: number; y: number };
  weak: boolean;
  onPick(poiId: string): void;
  onHome(): void;
  /** Zoom đủ gần: tâm (ô), zoom (px/ô) của bản đồ phẳng tương ứng. */
  onNear(c: { x: number; y: number; zoom: number }): void;
}
export interface PlanetHandle { zoom(f: number): void; flyHome(): void; dispose(): void }

const { cols: COLS, rows: ROWS } = WORLD;
const FOV = 45, TILT = (55 * Math.PI) / 180, NEAR_D = 0.5, MIN_D = 0.36, MAX_D = 6.5, HOME_D = 0.85;
const U0 = 1 / 3, US = 1 / 3, V0 = 1 / 6, VS = 2 / 3, TW = 2048, TH = 1024;
const CELL_RAD = (2 * Math.PI) / 3 / COLS;
const TAU = Math.PI * 2;
const Y = new Vector3(0, 1, 0);
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const smooth = (x: number) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };

const uvDir = (u: number, v: number, out: Vector3): Vector3 => {
  const p = TAU * u, t = Math.PI * v;
  return out.set(-Math.cos(p) * Math.sin(t), Math.cos(t), Math.sin(p) * Math.sin(t));
};
const cellDir = (x: number, y: number, out = new Vector3()): Vector3 => uvDir(U0 + (x / COLS) * US, V0 + (y / ROWS) * VS, out);
function dirCell(d: Vector3): { x: number; y: number } {
  let p = Math.atan2(d.z, -d.x); if (p < 0) p += TAU;
  const v = Math.acos(clamp(d.y / d.length(), -1, 1)) / Math.PI;
  return { x: ((p / TAU - U0) / US) * COLS, y: ((v - V0) / VS) * ROWS };
}

/* ---------- Renderer dùng chung ---------- */
let active: { dispose(): void } | null = null;

/* ---------- Texture ---------- */
const canvas2d = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const PX = (TW * US) / COLS; // px mỗi ô trên texture
const patch = { x: TW * U0, y: TH * V0, w: TW * US, h: TH * VS };
const feather = (x: number, y: number) => clamp(Math.min(x, y, COLS - 1 - x, ROWS - 1 - y) / 3, 0, 1);

/** Lớp tĩnh (đại dương + địa hình + đường): vẽ một lần. */
function buildStatic(): HTMLCanvasElement {
  const c = canvas2d(TW, TH), g = c.getContext('2d')!, rng = seededRng(WORLD.seed + 77);
  g.fillStyle = '#0c2236'; g.fillRect(0, 0, TW, TH);
  for (let i = 0; i < 420; i++) {
    const x = rng() * TW, y = rng() * TH, r = 20 + rng() * 90;
    g.fillStyle = `hsla(${200 + rng() * 15} 45% ${14 + rng() * 10}% / .12)`; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  }
  // địa hình 2x2 mỗi ô, alpha giảm dần ở rìa để hòa vào đại dương
  const N = COLS * 2, t = canvas2d(N, ROWS * 2), tg = t.getContext('2d')!;
  for (let y = 0; y < ROWS * 2; y++) for (let x = 0; x < COLS * 2; x++) {
    const cx = x >> 1, cy = y >> 1, i = idx(cx, cy), ty = TERRAIN[i], j = cellHash(x, y, 1), j2 = cellHash(x, y, 2);
    const col = ty === 3 ? `hsl(205 ${45 + j * 10}% ${22 + j2 * 6}%)`
      : ty === 2 ? `hsl(${128 + j * 14} ${36 + j2 * 10}% ${19 + j * 6}%)`
        : ty === 1 ? `hsl(${40 + j * 10} 6% ${27 + j2 * 7}%)`
          : j > 0.55 ? `hsl(${92 + j2 * 20} ${28 + j * 10}% ${24 + j2 * 6}%)` : `hsl(${34 + j2 * 10} ${22 + j * 8}% ${24 + j * 6}%)`;
    tg.fillStyle = col; tg.fillRect(x, y, 1, 1);
    tg.globalAlpha = 0.2; tg.fillStyle = ZONES[ZONE_MAP[i]].color; tg.fillRect(x, y, 1, 1); tg.globalAlpha = 1;
  }
  const im = tg.getImageData(0, 0, N, ROWS * 2);
  for (let y = 0; y < ROWS * 2; y++) for (let x = 0; x < N; x++) im.data[(y * N + x) * 4 + 3] = Math.round(255 * feather(x >> 1, y >> 1));
  tg.putImageData(im, 0, 0);
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.drawImage(t, patch.x, patch.y, patch.w, patch.h);
  // đường nhựa
  const road = (x: number, y: number) => x >= 0 && y >= 0 && x < COLS && y < ROWS && ROAD[idx(x, y)] === 1;
  g.lineCap = 'round'; g.strokeStyle = '#3b3e43'; g.lineWidth = PX * 0.34;
  g.beginPath();
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    if (!road(x, y)) continue;
    const ax = patch.x + (x + 0.5) * PX, ay = patch.y + (y + 0.5) * PX;
    g.moveTo(ax, ay); g.lineTo(ax + 0.01, ay);
    for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) if (road(x + dx, y + dy)) { g.moveTo(ax, ay); g.lineTo(ax + dx * PX, ay + dy * PX); }
  }
  g.stroke();
  return c;
}

/** Vẽ lại texture đầy đủ từ lớp tĩnh + lãnh thổ + sương mù. */
function paint(tex: CanvasTexture, staticC: HTMLCanvasElement, fogC: HTMLCanvasElement, d: PlanetData) {
  const c = tex.image as HTMLCanvasElement, g = c.getContext('2d')!, seen = new Set(d.explored), sig = new Set(d.seen);
  g.clearRect(0, 0, TW, TH); g.drawImage(staticC, 0, 0);
  g.imageSmoothingEnabled = true;
  // lãnh thổ: tô nhạt + viền
  g.lineWidth = 2.5;
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const i = idx(x, y), o = TERRITORY_MAP[i];
    if (o < 0 || !seen.has(i)) continue;
    const col = TERRITORIES[o].color, px = patch.x + x * PX, py = patch.y + y * PX;
    g.globalAlpha = 0.28; g.fillStyle = col; g.fillRect(px, py, PX + 0.5, PX + 0.5); g.globalAlpha = 0.95; g.strokeStyle = col; g.beginPath();
    const same = (nx: number, ny: number) => nx >= 0 && ny >= 0 && nx < COLS && ny < ROWS && TERRITORY_MAP[idx(nx, ny)] === o;
    if (!same(x - 1, y)) { g.moveTo(px, py); g.lineTo(px, py + PX); }
    if (!same(x + 1, y)) { g.moveTo(px + PX, py); g.lineTo(px + PX, py + PX); }
    if (!same(x, y - 1)) { g.moveTo(px, py); g.lineTo(px + PX, py); }
    if (!same(x, y + 1)) { g.moveTo(px, py + PX); g.lineTo(px + PX, py + PX); }
    g.stroke();
  }
  g.globalAlpha = 1;
  // sương mù: 3 lớp giống bản đồ phẳng, làm mịn khi phóng lên
  const fg = fogC.getContext('2d')!, im = fg.createImageData(COLS, ROWS);
  for (let i = 0; i < COLS * ROWS; i++) {
    const o = i * 4, f = feather(i % COLS, Math.floor(i / COLS));
    im.data[o] = 7; im.data[o + 1] = 10; im.data[o + 2] = 14; im.data[o + 3] = Math.round((seen.has(i) ? 0 : sig.has(i) ? 190 : 252) * f);
  }
  fg.putImageData(im, 0, 0);
  g.drawImage(fogC, patch.x, patch.y, patch.w, patch.h);
  tex.needsUpdate = true;
}

function buildClouds(): CanvasTexture {
  const W = 512, H = 256, c = canvas2d(W, H), g = c.getContext('2d')!, rng = seededRng(WORLD.seed + 5);
  for (let i = 0; i < 70; i++) {
    const x = rng() * W, y = H * (0.12 + rng() * 0.76), r = 14 + rng() * 34;
    for (const ox of [-W, 0, W]) {
      const gr = g.createRadialGradient(x + ox, y, 0, x + ox, y, r);
      gr.addColorStop(0, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(x + ox - r, y - r, r * 2, r * 2);
    }
  }
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; return t;
}

/* ---------- Biểu tượng ---------- */
function badgeTex(icon: string, color: string, dim: boolean, big = false): CanvasTexture {
  const S = 96, c = canvas2d(S, S), g = c.getContext('2d')!, m = S / 2;
  if (big) { const gr = g.createRadialGradient(m, m, 0, m, m, m); gr.addColorStop(0, 'rgba(255,225,120,.9)'); gr.addColorStop(1, 'rgba(255,225,120,0)'); g.fillStyle = gr; g.fillRect(0, 0, S, S); }
  g.globalAlpha = dim ? 0.55 : 1;
  g.beginPath(); g.arc(m, m, 34, 0, TAU); g.fillStyle = 'rgba(10,14,10,.88)'; g.fill(); g.lineWidth = 5; g.strokeStyle = color; g.stroke();
  g.font = '40px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(icon, m, m + 2);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; return t;
}

const ATMO_VERT = 'varying vec3 vN; void main(){ vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }';
const ATMO_FRAG = 'varying vec3 vN; uniform vec3 uColor; uniform float uStrength; void main(){ float rim = clamp(-vN.z, 0.0, 1.0); float a = pow(clamp(rim / 0.45, 0.0, 1.0), 2.0); gl_FragColor = vec4(uColor * a * uStrength, 1.0); }';

export function createPlanet(o: PlanetOpts): PlanetHandle {
  active?.dispose();
  const { container } = o, coarse = matchMedia('(pointer: coarse)').matches;
  const renderer = new WebGLRenderer({ antialias: !o.weak, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, coarse ? 1.5 : o.weak ? 1.5 : 2));
  renderer.outputColorSpace = SRGBColorSpace;
  Object.assign(renderer.domElement.style, { display: 'block', width: '100%', height: '100%', touchAction: 'none', cursor: 'grab' });
  container.appendChild(renderer.domElement);

  const scene = new Scene(); scene.background = new Color('#02040a');
  const camera = new PerspectiveCamera(FOV, 1, 0.02, 80);
  const disposables: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(x: T): T => { disposables.push(x); return x; };

  // quả cầu + texture
  const staticC = buildStatic(), fogC = canvas2d(COLS, ROWS);
  const tex = own(new CanvasTexture(canvas2d(TW, TH))); tex.colorSpace = SRGBColorSpace; tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  const planet = new Mesh(own(new SphereGeometry(1, o.weak ? 64 : 96, o.weak ? 40 : 64)), own(new MeshStandardMaterial({ map: tex, roughness: 0.95, metalness: 0 })));
  scene.add(planet);
  const cloudTex = own(buildClouds());
  const clouds = new Mesh(own(new SphereGeometry(1.014, 48, 32)), own(new MeshLambertMaterial({ map: cloudTex, transparent: true, opacity: 0.6, depthWrite: false })));
  scene.add(clouds);
  const atmoMat = own(new ShaderMaterial({ vertexShader: ATMO_VERT, fragmentShader: ATMO_FRAG, uniforms: { uColor: { value: new Color('#5aa8ff') }, uStrength: { value: 0.9 } }, side: BackSide, blending: AdditiveBlending, transparent: true, depthWrite: false }));
  scene.add(new Mesh(own(new SphereGeometry(1.13, 48, 32)), atmoMat));
  { // sao
    const rng = seededRng(WORLD.seed + 9), p: number[] = [];
    for (let i = 0; i < 500; i++) { const v = new Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize().multiplyScalar(40); p.push(v.x, v.y, v.z); }
    const geo = own(new BufferGeometry()); geo.setAttribute('position', new Float32BufferAttribute(p, 3));
    scene.add(new Points(geo, own(new PointsMaterial({ size: 1.6, sizeAttenuation: false, color: '#cfd8ff', transparent: true, opacity: 0.8 }))));
  }
  const sun = new DirectionalLight('#ffffff', 2.6), amb = new AmbientLight('#ffffff', 0.5);
  scene.add(sun, amb);

  // biểu tượng
  const markers = new Group(); scene.add(markers);
  interface Mk { sprite: Sprite; dir: Vector3; poiId: string | null; home: boolean; far: boolean }
  let mk: Mk[] = [];
  const texCache = new Map<string, CanvasTexture>();
  const badge = (icon: string, color: string, dim: boolean, big = false) => {
    const k = `${icon}|${color}|${dim}|${big}`; let t = texCache.get(k);
    if (!t) { t = badgeTex(icon, color, dim, big); texCache.set(k, t); }
    return t;
  };
  const addMk = (x: number, y: number, t: Texture, poiId: string | null, home: boolean, far: boolean, order: number) => {
    const s = new Sprite(new SpriteMaterial({ map: t, depthTest: false, transparent: true }));
    s.renderOrder = order; markers.add(s);
    mk.push({ sprite: s, dir: cellDir(x + 0.5, y + 0.5), poiId, home, far });
    s.position.copy(mk[mk.length - 1].dir).multiplyScalar(1.004);
  };
  const clearMk = () => { for (const m of mk) { markers.remove(m.sprite); m.sprite.material.dispose(); } mk = []; };

  // dữ liệu → texture/biểu tượng: chỉ làm lại khi tham chiếu đổi
  let sExp: unknown = null, sSeen: unknown = null, sAl: unknown = '?', sPois: unknown = null, sParty = '';
  const sync = (d: PlanetData) => {
    if (d.explored !== sExp || d.seen !== sSeen || d.allianceId !== sAl) { sExp = d.explored; sSeen = d.seen; sAl = d.allianceId; paint(tex, staticC, fogC, d); sPois = null; }
    const pk = `${d.party.x},${d.party.y}`;
    if (d.pois !== sPois || pk !== sParty) {
      sPois = d.pois; sParty = pk; clearMk();
      const seen = new Set(d.explored), sig = new Set(d.seen);
      for (const p of d.pois) {
        const i = idx(p.x, p.y);
        if (!seen.has(i) && !sig.has(i)) continue;
        if (!seen.has(i)) { addMk(p.x, p.y, badge('?', '#8a93a0', true), p.id, false, false, 5); continue; }
        const def = POI_KIND[p.kind], tr = p.kind === 'alliance' ? TERRITORIES.find((q) => q.flag.id === p.id) : undefined;
        addMk(p.x, p.y, badge(p.icon ?? def.icon, tr?.color ?? def.color, false), p.id, false, false, 5);
      }
      if (d.party.x !== WORLD.home.x || d.party.y !== WORLD.home.y) addMk(d.party.x, d.party.y, badge('👤', '#ffd25a', false), null, false, false, 7);
      addMk(WORLD.home.x, WORLD.home.y, badge('🏠', '#ffd25a', false, true), null, true, true, 8);
    }
  };

  // camera: focus = điểm trên mặt cầu nhìn vào giữa màn hình
  const focus = cellDir(o.start.x, o.start.y), homeDir = cellDir(WORLD.home.x + 0.5, WORLD.home.y + 0.5);
  let dist = o.mode === 'space' ? 7 : 0.56;
  let vE = 0, vN = 0, w = 0, h = 0, disposed = false, fired = false;
  const tiltOf = (d: number) => TILT * (1 - smooth((d - 1.0) / 1.8));
  const east = new Vector3(), north = new Vector3(), tmp = new Vector3();
  const frameAt = (f: Vector3) => { east.crossVectors(Y, f).normalize(); north.crossVectors(f, east).normalize(); };
  const place = () => {
    focus.normalize(); if (Math.abs(focus.y) > 0.97) { focus.y = Math.sign(focus.y) * 0.97; focus.normalize(); }
    frameAt(focus);
    const t = tiltOf(dist);
    camera.position.copy(focus).addScaledVector(focus, Math.cos(t) * dist).addScaledVector(north, -Math.sin(t) * dist);
    camera.up.copy(north); camera.lookAt(focus);
  };

  // chuyến bay mượt (ease in-out, nội suy d theo log)
  let flight: { t0: number; ms: number; f0: Vector3; f1: Vector3; d0: number; d1: number } | null = null;
  const flyTo = (f1: Vector3, d1: number, ms: number) => { flight = { t0: performance.now(), ms, f0: focus.clone(), f1: f1.clone().normalize(), d0: dist, d1 }; vE = vN = 0; };
  if (o.mode === 'space') {
    focus.applyAxisAngle(Y, 1.1); flyTo(cellDir(o.start.x + 0.5, o.start.y + 0.5), HOME_D, 3600);
    focus.copy(flight!.f0);
  } else { focus.copy(cellDir(o.start.x, o.start.y)); flyTo(focus, 1.8, 1200); }
  place();

  /* ---------- Vòng lặp ---------- */
  let raf = 0, last = 0;
  const frame = (now: number) => {
    raf = 0;
    if (disposed || document.hidden) return;
    raf = requestAnimationFrame(frame);
    if (o.weak && now - last < 33) return;
    const dt = Math.min(now - (last || now), 50); last = now;
    const cw = container.clientWidth, ch = container.clientHeight;
    if (cw && ch && (cw !== w || ch !== h)) { w = cw; h = ch; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
    const d = o.getData();
    sync(d);
    if (flight) {
      const k = clamp((now - flight.t0) / flight.ms, 0, 1), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      focus.copy(flight.f0).lerp(flight.f1, e).normalize();
      dist = Math.exp(Math.log(flight.d0) + (Math.log(flight.d1) - Math.log(flight.d0)) * e);
      if (k >= 1) flight = null;
    } else if (!ptr.size && (Math.abs(vE) + Math.abs(vN) > 1e-6)) {
      frameAt(focus); focus.addScaledVector(east, vE * dt).addScaledVector(north, vN * dt);
      const f = Math.pow(0.992, dt); vE *= f; vN *= f;
    }
    // giới hạn zoom: ngoài mảnh bản đồ thì không zoom sát hơn
    const c = dirCell(focus), inside = c.x > 1 && c.y > 1 && c.x < COLS - 1 && c.y < ROWS - 1;
    if (!flight) dist = clamp(dist, inside ? MIN_D : 0.5, MAX_D);
    place();
    // ngày-đêm: mặt trời vòng qua kinh tuyến của căn cứ theo độ sáng của game
    const L = lightAt(d.cycleT), cosT = clamp(((L - 0.12) / 0.88) * 2 - 1, -1, 1), sinT = Math.sqrt(1 - cosT * cosT) * (d.cycleT < BALANCE.cycle.daySec / 2 ? 1 : -1);
    frameAt(homeDir);
    tmp.copy(homeDir).multiplyScalar(cosT).addScaledVector(east, sinT * 0.85).addScaledVector(north, sinT * 0.35);
    sun.position.copy(tmp).normalize().multiplyScalar(10);
    const day = (L - 0.12) / 0.88;
    sun.color.set('#ffb070').lerp(new Color('#ffffff'), smooth(day * 1.6)); sun.intensity = 2.8 * smooth(0.25 + (cosT + 1) * 0.5 * 1.5);
    amb.color.set('#3a4a86').lerp(new Color('#ffffff'), day); amb.intensity = 0.55 + 0.35 * day;
    atmoMat.uniforms.uColor.value.set('#2a3f80').lerp(new Color('#5aa8ff'), day);
    atmoMat.uniforms.uStrength.value = 0.35 + 0.55 * smooth((dist - 0.6) / 1.2);
    clouds.rotation.y += dt * 0.000006;
    // biểu tượng: kích thước ~px cố định, ẩn phía sau đường chân trời
    const unit = h > 0 ? (2 * dist * Math.tan((FOV * Math.PI) / 360)) / h : 0.001, showPois = dist < 2.8, camLen = camera.position.length();
    for (const m of mk) {
      const px = m.home ? 54 : 34, s = px * unit * (m.home && dist > 1.5 ? Math.min(2.5, dist / 1.5) : 1);
      m.sprite.scale.set(s, s, 1);
      m.sprite.visible = (m.far || showPois) && m.dir.dot(camera.position) > 1 + (camLen - 1) * 0.02;
    }
    // zoom đủ gần (và đang trong mảnh bản đồ) → crossfade sang bản đồ phẳng
    if (!fired && !flight && dist < NEAR_D && inside) {
      fired = true;
      o.onNear({ x: clamp(c.x, 0, COLS), y: clamp(c.y, 0, ROWS), zoom: h / ((2 * dist * Math.tan((FOV * Math.PI) / 360)) / CELL_RAD) });
    }
    renderer.render(scene, camera);
  };
  const kick = () => {
    if (document.hidden) { if (raf) { cancelAnimationFrame(raf); raf = 0; } return; }
    last = 0; if (!raf && !disposed) raf = requestAnimationFrame(frame);
  };
  document.addEventListener('visibilitychange', kick);
  kick();

  /* ---------- Điều khiển ---------- */
  const cv = renderer.domElement, ptr = new Map<number, { x: number; y: number }>(), ray = new Raycaster(), ndc = new Vector2();
  let moved = 0, pinch = 0, lastMove = 0, lastTap = { t: 0, x: 0, y: 0 };
  const pos = (e: PointerEvent) => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const spread = () => { const [a, b] = [...ptr.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  const arcPerPx = () => (2 * Math.tan((FOV * Math.PI) / 360) * Math.max(dist, 0.35)) / Math.max(1, h);
  const down = (e: PointerEvent) => {
    cv.setPointerCapture(e.pointerId); ptr.set(e.pointerId, pos(e)); flight = null; vE = vN = 0;
    if (ptr.size === 1) { moved = 0; cv.style.cursor = 'grabbing'; }
    if (ptr.size === 2) { pinch = spread(); moved = 99; }
  };
  const move = (e: PointerEvent) => {
    const prev = ptr.get(e.pointerId); if (!prev) return;
    const cur = pos(e); ptr.set(e.pointerId, cur);
    if (ptr.size === 1) {
      moved += Math.abs(cur.x - prev.x) + Math.abs(cur.y - prev.y);
      if (moved > 8) {
        const k = arcPerPx(), dx = -(cur.x - prev.x) * k, dy = (cur.y - prev.y) * k, dt = Math.max(1, e.timeStamp - lastMove); lastMove = e.timeStamp;
        frameAt(focus); focus.addScaledVector(east, dx).addScaledVector(north, dy); focus.normalize();
        vE = vE * 0.5 + (dx / dt) * 0.5; vN = vN * 0.5 + (dy / dt) * 0.5;
      }
    } else if (ptr.size === 2) {
      const s = spread(); if (pinch > 0) dist = clamp(dist * (pinch / s), 0.3, MAX_D); pinch = s;
    }
  };
  const up = (e: PointerEvent) => {
    const was = ptr.size, p = ptr.get(e.pointerId); ptr.delete(e.pointerId); cv.style.cursor = 'grab';
    if (was !== 1 || !p) return;
    if (moved > 8) { if (e.timeStamp - lastMove > 80) vE = vN = 0; return; }
    if (e.timeStamp - lastTap.t < 320 && Math.hypot(p.x - lastTap.x, p.y - lastTap.y) < 24) { lastTap.t = 0; flyTo(homeDir, Math.min(dist, HOME_D), 1100); return; }
    lastTap = { t: e.timeStamp, x: p.x, y: p.y };
    ndc.set((p.x / w) * 2 - 1, -(p.y / h) * 2 + 1); ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObject(planet)[0]; if (!hit) return;
    const dir = hit.point.clone().normalize(), tol = Math.max(0.012, 0.035 * dist);
    let best: Mk | null = null, bd = tol;
    for (const m of mk) { if (!m.sprite.visible) continue; const a = Math.acos(clamp(m.dir.dot(dir), -1, 1)); if (a < bd && (m.home || m.poiId)) { best = m; bd = a; } }
    if (best) { if (best.home) o.onHome(); else if (best.poiId) o.onPick(best.poiId); }
  };
  const cancel = (e: PointerEvent) => { ptr.delete(e.pointerId); };
  const wheel = (e: WheelEvent) => { e.preventDefault(); flight = null; dist = clamp(dist * Math.exp(e.deltaY * 0.0015), 0.3, MAX_D); };
  cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move); cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', cancel); cv.addEventListener('wheel', wheel, { passive: false });

  const handle: PlanetHandle = {
    zoom: (f) => { flight = null; dist = clamp(dist / f, 0.3, MAX_D); },
    flyHome: () => flyTo(homeDir, HOME_D, 1100),
    dispose: () => {
      if (disposed) return;
      disposed = true; if (active === handle) active = null;
      cancelAnimationFrame(raf); raf = 0;
      document.removeEventListener('visibilitychange', kick);
      cv.removeEventListener('pointerdown', down); cv.removeEventListener('pointermove', move); cv.removeEventListener('pointerup', up);
      cv.removeEventListener('pointercancel', cancel); cv.removeEventListener('wheel', wheel);
      clearMk(); for (const t of texCache.values()) t.dispose(); texCache.clear();
      for (const x of disposables) x.dispose();
      scene.traverse((n) => { const m = (n as Mesh).material as Material | Material[] | undefined; if (m) (Array.isArray(m) ? m : [m]).forEach((q) => q.dispose()); });
      renderer.dispose(); renderer.forceContextLoss(); cv.remove();
    },
  };
  active = handle;
  return handle;
}
