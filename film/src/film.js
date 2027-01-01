// 出片程序。draw(帧号) 只看帧号，不记前一帧。
// 这里管印刷流程：多个子帧加网累加，再套色、错版、叠上主球。每场戏的布景、机关和镜头在 stages/ 里。
import * as THREE from 'three';
import * as S from './shaders.js';
import { ID } from './shots/launch.js';
import { clamp } from './timeline.js';
import * as P from './path.js';
import { SHEET, loadShapes, loadSheets } from './art.js';
import { Score } from './score.js';
import { edit, shotAt, openStage } from './edl.js';

export const rad = (d) => (d * Math.PI) / 180;
export const KEY = new THREE.Vector3(-0.46, 0.38, 0.8).normalize();
const SHUTTER = 0.42; // 快门开合占一帧的比例
const KEEP = 3; // 同时留着几场布景
export const V4 = (n) => Array.from({ length: n }, () => new THREE.Vector4());
export const u = (v) => ({ value: v });

export class Film {
  static async open(canvas, size) {
    const [shapes, sheets, score] = await Promise.all([loadShapes(), loadSheets(P.centreline()), Score.load()]);
    return new Film(canvas, size, shapes, sheets, score);
  }

  constructor(canvas, { width = 1920, height = 1080, samples = 8 }, shapes, sheets, score) {
    Object.assign(this, { width, height, samples, shapes, score, shots: edit(score), scale: height / 1080, stages: new Map() });
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' }));
    r.setPixelRatio(1);
    r.setSize(width, height, false);
    r.autoClear = false;
    r.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.camera = new THREE.PerspectiveCamera(40, width / height, 0.5, 240);
    this.camera.matrixAutoUpdate = this.camera.matrixWorldAutoUpdate = false;
    this.targets();
    this.art = Object.fromEntries(Object.entries(sheets).map(([k, s]) => [k, u(this.texture(s, s.options))]));
    this.materials();
  }

  targets() {
    const { width: w, height: h } = this;
    const near = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, stencilBuffer: false };
    this.rtScene = new THREE.WebGLRenderTarget(w, h, { ...near, count: 3 });
    this.rtScene.textures[1].type = THREE.HalfFloatType;
    const soft = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
    this.rtLight = new THREE.WebGLRenderTarget(w >> 2, h >> 2, { ...soft, type: THREE.HalfFloatType });
    this.rtShadow = new THREE.WebGLRenderTarget(w >> 1, h >> 1, soft);
    this.rtPlates = new THREE.WebGLRenderTarget(w, h, { ...soft, type: THREE.HalfFloatType });
  }

  texture({ data, width, height, depth }, { format = THREE.RGBAFormat, wrap = THREE.ClampToEdgeWrapping } = {}) {
    const t = depth ? new THREE.DataArrayTexture(data, width, height, depth) : new THREE.DataTexture(data, width, height);
    t.format = format;
    t.wrapS = t.wrapT = wrap;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
  }

  raw(o) {
    return new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, ...o });
  }

  materials() {
    const res = new THREE.Vector2(this.width, this.height);
    this.uL = { uRight: u(new THREE.Vector3()), uUp: u(new THREE.Vector3()) };
    this.mLight = this.raw({
      vertexShader: S.lightVert, fragmentShader: S.lightFrag, uniforms: this.uL,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    });
    this.uEye = u(new THREE.Vector3());
    this.uPlate = u(0);
    // 画中画：另一镜某一帧的画面，印在牌子、纸和玻璃碎片上。不用的时候挂一张空图
    this.blank = new THREE.DataTexture(new Uint8Array(4), 1, 1);
    this.blank.needsUpdate = true;
    this.uOther = { tOInk: u(this.blank), tOGeo: u(this.blank), tOLit: u(this.blank), tOLight: u(this.blank), tOShadow: u(this.blank), uOSkyTop: u(new THREE.Vector4()), uOSkyLow: u(new THREE.Vector4()), uORays: u(new THREE.Vector4()), uOTurn: u(new THREE.Vector2()) };
    this.uP = {
      tInk: u(this.rtScene.textures[0]), tGeo: u(this.rtScene.textures[1]), tLit: u(this.rtScene.textures[2]),
      tLight: u(this.rtLight.texture), tShadow: u(this.rtShadow.texture),
      uRes: u(res), uMotion: u(new THREE.Vector2(1, 0)), uStreak: u(0), uFocus: u(new THREE.Vector3()),
      uPitch: u(11), uPlate: this.uPlate, uGroundId: u(ID.GROUND), uTroughId: u(ID.TROUGH), uScale: u(this.scale), uGain: u(1),
      uSkyTop: u(new THREE.Vector4(0, 0, 0, 1)), uSkyLow: u(new THREE.Vector4(0, 0, 0, 1)), uRays: u(new THREE.Vector4()), uHorizon: u(0), uRayTurn: u(0), uRush: u(0.22), uPen: u(1),
    };
    this.mPrint = this.raw({
      vertexShader: S.quadVert, fragmentShader: S.printFrag, uniforms: this.uP,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true, depthTest: false, depthWrite: false,
    });
    this.uC = {
      tPlates: u(this.rtPlates.texture), tGeo: this.uP.tGeo, tLit: this.uP.tLit, uRes: u(res), uScale: u(this.scale),
      uShiftB: u(new THREE.Vector2()), uShiftR: u(new THREE.Vector2()), uShiftY: u(new THREE.Vector2()), uBurst: u(new THREE.Vector3()), uStrokes: this.art.strokes,
      uPlate: this.uPlate, uSet: u(0), uGuard: u(0), uHalf: u(0.78), uFade: u(new THREE.Vector4(1, 1, 1, 1)), uBlack: u(0),
      uInvView: u(new THREE.Matrix4()), uLens: u(new THREE.Vector4()), uEye: this.uEye, uTravel: u(new THREE.Vector3(1, 0, 0)), uUpBall: u(new THREE.Vector3(0, 0, 1)),
      uBalls: u(V4(3)), uSkins: u(V4(3)), uGlow: u(V4(16)), uArt: this.art.ground, uSheet: u(new THREE.Vector4(SHEET.x, SHEET.y, SHEET.w, SHEET.h)),
    };
    this.mCompose = this.raw({ vertexShader: S.quadVert, fragmentShader: S.composeFrag, uniforms: this.uC, depthTest: false, depthWrite: false });
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.quad = mesh(tri, this.mPrint);
    this.flat = new THREE.Scene();
    this.flat.add(this.quad);
    this.flatCam = new THREE.Camera();
  }

  // 当前镜头用哪场布景。用不着的拆掉，最多留三场
  stage(shot) {
    let s = this.stages.get(shot.set);
    if (!s) s = openStage(shot.set, this);
    this.stages.delete(shot.set);
    this.stages.set(shot.set, s);
    if (this.stages.size > KEEP) {
      const [old, gone] = this.stages.entries().next().value;
      this.stages.delete(old);
      gone.dispose();
    }
    return s;
  }

  // 相机矩阵。sx、sy 是画面平移的像素，用来做抖动和后坐
  aim(view, sx = 0, sy = 0) {
    const c = this.camera;
    c.position.set(...view.eye);
    c.matrix.makeBasis(view.right, view.up, view.back).setPosition(c.position);
    c.matrixWorld.copy(c.matrix);
    c.matrixWorldInverse.copy(c.matrix).invert();
    c.fov = view.fov;
    c.far = view.far ?? 240;
    c.updateProjectionMatrix();
    const e = c.projectionMatrix.elements;
    e[8] = (-2 * sx * this.scale) / this.width;
    e[9] = (-2 * sy * this.scale) / this.height;
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    const half = Math.tan(rad(view.fov) / 2);
    this.uC.uLens.value.set(half * c.aspect, half, e[8], e[9]);
  }

  project(x, y, z) {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    return [(v.x * 0.5 + 0.5) * this.width, (v.y * 0.5 + 0.5) * this.height];
  }

  pass(scene, camera, target, clear, alpha = 0) {
    const r = this.renderer;
    r.setRenderTarget(target);
    if (clear) {
      r.setClearColor(0x000000, alpha);
      r.clear(true, true, false);
    }
    r.render(scene, camera);
  }
  full(material, target, clear) {
    this.quad.material = material;
    this.pass(this.flat, this.flatCam, target, clear);
  }

  // 先把第 f 帧的布景画好存着，球不在里面。画它的时候不能同时拿它当贴图
  peek(f) {
    const q = this.uOther;
    const put = (list) => ['tOInk', 'tOGeo', 'tOLit', 'tOLight', 'tOShadow'].forEach((k, i) => (q[k].value = list?.[i] ?? this.blank));
    put();
    if (f === undefined) return;
    // 印在纸上以后镜头会凑近看，画得密一倍
    this.rtOther ??= [this.rtScene, this.rtLight, this.rtShadow].map((r, i) => { const c = r.clone(); if (!i) c.setSize(this.width * 2, this.height * 2); return c; });
    const [scene, light, shadow] = this.rtOther;
    const shot = shotAt(this.shots, f);
    const stage = this.stage(shot);
    const sky = stage.pose(f, shot).sky ?? NIGHT;
    stage.uniforms.uShade.value.z = -999; // 球不在画里，它的影子也不要
    q.uOSkyTop.value.set(...sky.top);
    q.uOSkyLow.value.set(...sky.low);
    q.uORays.value.set(...(sky.rays ?? [0, 0, 0, 0]));
    q.uOTurn.value.set(sky.horizon ?? 0, sky.turn ?? 0);
    this.aim(stage.view(clamp(f, shot.from, shot.to - 0.01), shot));
    this.lookFrom();
    this.pass(stage.main, this.camera, scene, true);
    this.pass(stage.glow, this.camera, light, true);
    this.pass(stage.shade, this.camera, shadow, true);
    put([...scene.textures, light.texture, shadow.texture]);
  }
  lookFrom() {
    this.uEye.value.copy(this.camera.position);
    this.uL.uRight.value.setFromMatrixColumn(this.camera.matrixWorld, 0);
    this.uL.uUp.value.setFromMatrixColumn(this.camera.matrixWorld, 1);
  }

  draw(t, shot = shotAt(this.shots, t)) {
    if (this.rtOther || shot.window) this.peek(shot.window?.(t));
    const stage = (this.now = this.stage(shot));
    const look = stage.pose(t, shot);
    const view = (s) => stage.view(clamp(s, shot.from, shot.to - 0.01), shot);
    const { hit, balls } = look;
    const [kx, ky] = hit.kick;
    this.uPlate.value = look.plate ? 1 : 0;

    // 背景在画面上的速度，决定网点收成线的程度
    const still = stage.probe(t, shot);
    const at = (s) => {
      this.aim(view(s));
      return this.project(...still);
    };
    const [a, b] = [at(t - 0.5), at(t + 0.5)];
    const speed = Math.hypot(b[0] - a[0], b[1] - a[1]) / this.scale;
    const s = clamp((speed - 9) / 16);
    const p = this.uP;
    p.uStreak.value = s * s * (3 - 2 * s) * (look.streak ?? 1);
    this.aim(view(t));
    stage.lines(t, shot, p);
    this.speed = speed;
    const sky = look.sky ?? NIGHT;
    p.uSkyTop.value.set(...sky.top);
    p.uSkyLow.value.set(...sky.low);
    p.uRays.value.set(...(sky.rays ?? [0, 0, 0, 0]));
    p.uRayTurn.value = sky.turn ?? 0;
    p.uHorizon.value = sky.horizon ?? 0;
    p.uRush.value = look.rush ?? 0.22;
    p.uPen.value = look.pen ?? 1;

    // 背景越快，子帧越密，免得拖影分层
    const N = Math.min(this.samples * 2, Math.max(this.samples, this.samples < 6 ? 0 : Math.ceil(speed * SHUTTER * 0.8) + 2));
    p.uGain.value = 1 / N;
    for (let i = 0; i < N; i++) {
      const last = i === N - 1;
      // 末一个子帧用准确机位，供主球遮挡
      const jx = last ? 0 : halton(i + 1, 2) - 0.5;
      const jy = last ? 0 : halton(i + 1, 3) - 0.5;
      const dt = last ? 0 : ((i + 0.5) / N - 0.5) * SHUTTER;
      this.aim(view(t + dt), kx + jx / this.scale, ky + jy / this.scale);
      this.lookFrom();
      this.pass(stage.main, this.camera, this.rtScene, true);
      this.pass(stage.glow, this.camera, this.rtLight, true);
      this.pass(stage.shade, this.camera, this.rtShadow, true);
      this.full(this.mPrint, this.rtPlates, i === 0);
    }

    const c = this.uC;
    c.uShiftB.value.set(...hit.blue);
    c.uShiftR.value.set(...hit.red);
    c.uShiftY.value.set(...hit.yellow);
    c.uInvView.value.copy(this.camera.matrixWorld);
    c.uSet.value = look.set;
    c.uGuard.value = look.guard;
    c.uHalf.value = look.half ?? 0.78;
    c.uFade.value.set(...(look.fade ?? [1, 1, 1, 1]));
    c.uBlack.value = look.black ?? 0;
    c.uTravel.value.set(...look.travel);
    c.uUpBall.value.set(...(look.up ?? [0, 0, 1]));
    for (let i = 0; i < 3; i++) {
      const q = balls[i];
      c.uBalls.value[i].set(...(q ? [...q.p, 1] : [0, 0, 0, 0]));
      c.uSkins.value[i].set(q?.skin ?? 0, q?.lead ?? 1, q?.light ?? 1, 0);
    }
    if (look.burst) c.uBurst.value.set(...this.project(...look.burst.at), look.burst.size * this.scale);
    c.uGlow.value.forEach((v, i) => v.set(...(look.glow[i] ?? [0, 0, 0, 0])));
    this.full(this.mCompose, null, true);
    return this;
  }

  // 量主球：画面位置、直径（换算到 1080p）和没被挡住的比例
  measure(t, shot = shotAt(this.shots, t)) {
    this.draw(t, shot);
    const [bx, by, bz] = [0, 1, 2].map((k) => this.uC.uBalls.value[0].getComponent(k));
    const c = new THREE.Vector3(bx, by, bz);
    const [x, y] = this.project(bx, by, bz);
    const eye = this.camera.position;
    const L = eye.distanceTo(c);
    const half = Math.ceil((0.62 * this.height) / (2 * this.uC.uLens.value.y * L));
    const [x0, y0] = [Math.max(0, Math.round(x) - half), Math.max(0, Math.round(y) - half)];
    const [w, h] = [Math.min(this.width - x0, half * 2), Math.min(this.height - y0, half * 2)];
    const buf = new Uint16Array(w * h * 4);
    this.renderer.readRenderTargetPixels(this.rtScene, x0, y0, w, h, buf, undefined, 1);
    const ray = new THREE.Vector3();
    let all = 0;
    let seen = 0;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      ray.set(((x0 + i + 0.5) / this.width) * 2 - 1, ((y0 + j + 0.5) / this.height) * 2 - 1, 0.5).unproject(this.camera).sub(eye).normalize();
      const b = ray.dot(c.clone().sub(eye));
      if (L * L - b * b > 0.25) continue;
      all++;
      const k = (j * w + i) * 4;
      if (THREE.DataUtils.fromHalfFloat(buf[k + 3]) < 0.5 || THREE.DataUtils.fromHalfFloat(buf[k + 2]) >= L - 0.4) seen++;
    }
    return { f: t, x: x / this.width, y: 1 - y / this.height, d: (2 * Math.sqrt(all / Math.PI)) / this.scale, seen: seen / all };
  }

  read(buffer = new Uint8Array(this.width * this.height * 4)) {
    const gl = this.renderer.getContext();
    this.renderer.setRenderTarget(null);
    gl.readPixels(0, 0, this.width, this.height, gl.RGBA, gl.UNSIGNED_BYTE, buffer);
    return buffer;
  }
}

const NIGHT = { top: [0, 0, 0, 1], low: [0, 0, 0, 1] };

export function mesh(g, m) {
  const o = new THREE.Mesh(g, m);
  o.frustumCulled = false;
  o.matrixAutoUpdate = false;
  return o;
}

// 灯光片：每盏灯一片贴地光斑、一片朝镜头的光晕
export class Halos {
  constructor(material, n) {
    const g = (this.geometry = new THREE.InstancedBufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setAttribute('iPos', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4));
    g.setAttribute('iAmp', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4));
    this.mesh = mesh(g, material);
  }
  begin() {
    this.n = 0;
  }
  put(pos, amp) {
    if ((this.n + 1) * 4 > this.geometry.attributes.iPos.array.length) return;
    this.geometry.attributes.iPos.array.set(pos, this.n * 4);
    this.geometry.attributes.iAmp.array.set(amp, this.n * 4);
    this.n++;
  }
  end() {
    this.geometry.instanceCount = this.n;
    this.geometry.attributes.iPos.needsUpdate = true;
    this.geometry.attributes.iAmp.needsUpdate = true;
  }
}

function halton(i, base) {
  let f = 1;
  let r = 0;
  while (i > 0) {
    f /= base;
    r += f * (i % base);
    i = Math.floor(i / base);
  }
  return r;
}
