/**
 * Trình xem nhân vật 3D (Three.js). Module này chỉ được nạp bằng dynamic import từ Character3D.
 * - MỘT WebGLRenderer/canvas dùng chung; canvas gắn vào view mở sau cùng, trả lại view trước khi đóng.
 * - Quy ước GLB: clip tên chứa idle/walk/run/attack; vật liệu tên chứa skin|hair|body|legs|accent;
 *   node tên `outfit_<outfitId>` hoặc `outfit_<tier>` chỉ hiện khi bộ đồ tương ứng đang mặc.
 */
import {
  AmbientLight, AnimationAction, AnimationClip, AnimationMixer, Box3, CanvasTexture, Clock, Color, DirectionalLight, HemisphereLight,
  LoopOnce, Material, Mesh, MeshBasicMaterial, Object3D, PerspectiveCamera, PlaneGeometry, Scene, Texture, Vector3, WebGLRenderer,
} from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { getOutfit, lookOf } from '@/data/characters';
import { isWeakDevice } from '../format';

export type AnimName = 'idle' | 'walk' | 'run' | 'attack';
export interface Look { characterId: string; outfitId: string }
export interface ViewHandle { clips: AnimName[]; setLook(l: Look): void; play(a: AnimName): void; dispose(): void }

const MAX_TRIS = 24000, MAX_TEX = 1024;
const ANIM_RE: Record<AnimName, RegExp> = { idle: /idle|stand/i, walk: /walk/i, run: /run|sprint/i, attack: /attack|punch|slash|shoot|strike|hit/i };
const ROLE_RE: [keyof Pick<ReturnType<typeof lookOf>, 'skin' | 'hair' | 'accent' | 'legs' | 'body'>, RegExp][] = [
  ['skin', /skin|face|head/i], ['hair', /hair/i], ['accent', /accent|trim|belt|metal/i], ['legs', /leg|pant|trouser/i], ['body', /body|cloth|outfit|shirt|jacket|torso|suit/i],
];

interface View {
  container: HTMLElement; scene: Scene; camera: PerspectiveCamera; root: Object3D; mixer: AnimationMixer;
  actions: Partial<Record<AnimName, AnimationAction>>; cur: AnimName; yaw: number; w: number; h: number; mats: Material[]; undrag: () => void;
}

/* ---------- Renderer dùng chung ---------- */
let renderer: WebGLRenderer | null = null;
const stack: View[] = [];
let raf = 0, last = 0;
const clock = new Clock();
let shadowTex: CanvasTexture | null = null;

const dpr = () => Math.min(window.devicePixelRatio || 1, matchMedia('(pointer: coarse)').matches ? 1.5 : 2);
const active = () => stack[stack.length - 1];

function ensureRenderer(): WebGLRenderer {
  if (renderer) return renderer;
  const r = new WebGLRenderer({ alpha: true, antialias: !isWeakDevice(), powerPreference: 'low-power' });
  r.setClearAlpha(0);
  r.setPixelRatio(dpr());
  Object.assign(r.domElement.style, { display: 'block', width: '100%', height: '100%' });
  document.addEventListener('visibilitychange', kick);
  renderer = r;
  return r;
}

function attach() {
  const v = active();
  if (!renderer || !v) return;
  if (renderer.domElement.parentElement !== v.container) v.container.appendChild(renderer.domElement);
  v.w = v.h = 0;
  kick();
}

function frame(now: number) {
  raf = 0;
  const v = active();
  if (!renderer || !v || document.hidden) return;
  raf = requestAnimationFrame(frame);
  if (isWeakDevice() && now - last < 33) return; // máy yếu: ~30fps
  last = now;
  v.mixer.update(Math.min(clock.getDelta(), 0.1));
  const w = v.container.clientWidth, h = v.container.clientHeight;
  if (w && h && (w !== v.w || h !== v.h)) { v.w = w; v.h = h; renderer.setSize(w, h, false); v.camera.aspect = w / h; v.camera.updateProjectionMatrix(); }
  v.root.rotation.y = v.yaw;
  renderer.render(v.scene, v.camera);
}
function kick() {
  if (!raf && renderer && active() && !document.hidden) { clock.getDelta(); raf = requestAnimationFrame(frame); }
  if (document.hidden && raf) { cancelAnimationFrame(raf); raf = 0; }
}

function shutdownRenderer() {
  if (raf) cancelAnimationFrame(raf);
  raf = 0;
  document.removeEventListener('visibilitychange', kick);
  shadowTex?.dispose(); shadowTex = null;
  if (renderer) { renderer.domElement.remove(); renderer.dispose(); renderer.forceContextLoss(); renderer = null; }
}

/* ---------- Cache GLB (đếm tham chiếu) ---------- */
const cache = new Map<string, { p: Promise<GLTF>; refs: number }>();

function capTextures(m: Material) {
  for (const k of Object.keys(m)) {
    const t = (m as unknown as Record<string, unknown>)[k];
    if (!(t instanceof Texture) || !t.image) continue;
    const img = t.image as { width: number; height: number; close?: () => void };
    if (img.width <= MAX_TEX && img.height <= MAX_TEX) continue;
    const s = MAX_TEX / Math.max(img.width, img.height);
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.width * s)); c.height = Math.max(1, Math.round(img.height * s));
    c.getContext('2d')?.drawImage(img as unknown as CanvasImageSource, 0, 0, c.width, c.height);
    img.close?.();
    t.image = c; t.needsUpdate = true;
  }
}

async function loadGltf(url: string): Promise<GLTF> {
  const res = await fetch(url);
  if (!res.ok) throw new Error('model missing');
  const buf = await res.arrayBuffer();
  if (new TextDecoder().decode(buf.slice(0, 4)) !== 'glTF') throw new Error('not glb');
  const gltf = await new GLTFLoader().parseAsync(buf, url.slice(0, url.lastIndexOf('/') + 1));
  let tris = 0;
  gltf.scene.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    tris += (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3;
    (Array.isArray(m.material) ? m.material : [m.material]).forEach(capTextures);
  });
  if (tris > MAX_TRIS) { disposeTree(gltf.scene); throw new Error(`model too heavy (${Math.round(tris)} tris)`); }
  return gltf;
}

function disposeTree(root: Object3D) {
  root.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    m.geometry.dispose();
    (Array.isArray(m.material) ? m.material : [m.material]).forEach((mt) => {
      for (const v of Object.values(mt)) if (v instanceof Texture) v.dispose();
      mt.dispose();
    });
  });
}

function acquire(url: string): Promise<GLTF> {
  let e = cache.get(url);
  if (!e) { e = { p: loadGltf(url), refs: 0 }; cache.set(url, e); e.p.catch(() => cache.delete(url)); }
  e.refs++;
  return e.p;
}
function release(url: string) {
  const e = cache.get(url);
  if (!e || --e.refs > 0) return;
  cache.delete(url);
  void e.p.then((g) => disposeTree(g.scene), () => {});
}

/* ---------- View ---------- */
function applyLook(v: View, l: Look) {
  const pal = lookOf(l.characterId, l.outfitId), o = getOutfit(l.outfitId);
  v.root.traverse((n) => {
    const mesh = n as Mesh;
    if (mesh.isMesh) {
      for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        const role = ROLE_RE.find(([, re]) => re.test(m.name) || re.test(mesh.name));
        const mm = m as Material & { color?: Color; map?: Texture | null };
        if (role && mm.color) { mm.color.set(pal[role[0]]); if (mm.map) mm.color.lerp(new Color(1, 1, 1), 0.5); }
      }
    }
    if (/^outfit_/i.test(n.name)) {
      const k = n.name.slice(7).toLowerCase();
      n.visible = !!o && (k === o.id.toLowerCase() || k === o.tier);
    }
  });
}

function play(v: View, a: AnimName) {
  const next = v.actions[a], prev = v.actions[v.cur];
  if (!next || next === prev) return;
  next.reset().play();
  prev?.crossFadeTo(next, 0.25, false);
  if (a !== 'attack') next.fadeIn(0.25);
  v.cur = a;
}

function makeShadow(): Mesh {
  if (!shadowTex) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d')!, gr = g.createRadialGradient(32, 32, 2, 32, 32, 30);
    gr.addColorStop(0, 'rgba(0,0,0,.65)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    shadowTex = new CanvasTexture(c);
  }
  const m = new Mesh(new PlaneGeometry(1.6, 1.6), new MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.01;
  return m;
}

export async function mountView(container: HTMLElement, url: string, look: Look): Promise<ViewHandle> {
  const gltf = await acquire(url).catch((e) => { release(url); throw e; });
  try { ensureRenderer(); } catch (e) { release(url); throw e; }

  const scene = new Scene();
  scene.add(new HemisphereLight(0xcfd8e6, 0x2a2018, 0.9), new AmbientLight(0xffffff, 0.25));
  const key = new DirectionalLight(0xffffff, 2.2); key.position.set(2, 3, 3);
  const rim = new DirectionalLight(0xff9a5a, 3); rim.position.set(-2.5, 2, -3); // ánh sáng viền
  const rim2 = new DirectionalLight(0x6ab4ff, 1.6); rim2.position.set(3, 1.5, -2.5);
  scene.add(key, rim, rim2, makeShadow());

  const root = cloneSkinned(gltf.scene);
  const mats: Material[] = [];
  root.traverse((n) => {
    const m = n as Mesh;
    if (!m.isMesh) return;
    m.frustumCulled = false;
    const own = Array.isArray(m.material) ? m.material.map((x) => x.clone()) : m.material.clone(); // vật liệu riêng để đổi màu
    m.material = own;
    mats.push(...(Array.isArray(own) ? own : [own]));
  });
  const box = new Box3().setFromObject(root), size = box.getSize(new Vector3()), ctr = box.getCenter(new Vector3());
  const s = 1.8 / (size.y || 1);
  const holder = new Object3D();
  root.scale.setScalar(s); root.position.set(-ctr.x * s, -box.min.y * s, -ctr.z * s);
  holder.add(root);
  scene.add(holder);

  const camera = new PerspectiveCamera(30, 1, 0.1, 50);
  camera.position.set(0, 1.1, 5.6); camera.lookAt(0, 0.9, 0);

  const mixer = new AnimationMixer(root);
  const actions: View['actions'] = {};
  for (const a of Object.keys(ANIM_RE) as AnimName[]) {
    const clip: AnimationClip | undefined = gltf.animations.find((c) => ANIM_RE[a].test(c.name));
    if (clip) { const ac = mixer.clipAction(clip); if (a === 'attack') { ac.setLoop(LoopOnce, 1); ac.clampWhenFinished = true; } actions[a] = ac; }
  }
  const v: View = { container, scene, camera, root: holder, mixer, actions, cur: 'idle', yaw: 0.35, w: 0, h: 0, mats, undrag: () => {} };
  mixer.addEventListener('finished', () => play(v, 'idle'));
  actions.idle?.play();

  // Kéo để xoay
  let px = 0, drag = false;
  const down = (e: PointerEvent) => { drag = true; px = e.clientX; container.setPointerCapture(e.pointerId); };
  const move = (e: PointerEvent) => { if (drag) { v.yaw += (e.clientX - px) * 0.012; px = e.clientX; } };
  const up = () => { drag = false; };
  container.style.touchAction = 'pan-y';
  container.addEventListener('pointerdown', down); container.addEventListener('pointermove', move);
  container.addEventListener('pointerup', up); container.addEventListener('pointercancel', up);
  v.undrag = () => {
    container.removeEventListener('pointerdown', down); container.removeEventListener('pointermove', move);
    container.removeEventListener('pointerup', up); container.removeEventListener('pointercancel', up);
  };

  applyLook(v, look);
  stack.push(v);
  attach();

  return {
    clips: (Object.keys(actions) as AnimName[]),
    setLook: (l) => applyLook(v, l),
    play: (a) => play(v, a),
    dispose() {
      const i = stack.indexOf(v);
      if (i < 0) return;
      stack.splice(i, 1);
      v.undrag();
      mixer.stopAllAction(); mixer.uncacheRoot(root);
      holder.removeFromParent();
      scene.children.forEach((c) => { const m = c as Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as Material).dispose(); } });
      mats.forEach((m) => m.dispose());
      release(url);
      if (!stack.length) shutdownRenderer(); else attach();
    },
  };
}
