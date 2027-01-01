// 追拍场景的骨架：一条三维红轨，两侧的布景，锁在球上的镜头。
// 每场戏给一份 spec：红轨走向、布景、灯怎么亮、撞击和颜色。画面仍只由帧号决定。
import * as THREE from 'three';
import * as W from './world-shaders.js';
import { Builder, CLS, rng } from './geom.js';
import { frame } from './track.js';
import { react, ring } from './hits.js';
import { INK } from './kit.js';
import { clamp, mix } from './timeline.js';
import { Halos, V4, mesh, rad, u } from './film.js';

const add = (p, d, s) => [p[0] + d[0] * s, p[1] + d[1] * s, p[2] + d[2] * s];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const norm = (v) => {
  const l = Math.hypot(...v) || 1;
  return v.map((x) => x / l);
};

// 五个机位。at 是相对球底的前后、左右（左正）、高低，xy 是球在画面里的位置，从左上角量起。key 是主光从哪来：右、前、上
export const RIG = {
  chase: { at: [-6, -1.5, 3.2], fov: 55, xy: [0.42, 0.6], key: [-0.45, -0.5, 0.74] },
  street: { at: [-5.7, -1.9, 1.9], fov: 58, xy: [0.42, 0.62], key: [-0.45, -0.5, 0.74] },
  low: { at: [-2.6, -4.4, 1.15], fov: 52, xy: [0.42, 0.6], key: [0.55, -0.35, 0.75] },
  front: { at: [6.2, -3.2, 1.5], fov: 48, xy: [0.42, 0.6], key: [0.45, 0.5, 0.74] },
  top: { at: [-5.5, -6.5, 9.5], fov: 40, xy: [0.42, 0.6], key: [-0.46, 0.2, 0.86] },
};
// 摆正镜头，让 target 正好落在画面的 xy 处
export function aimAt(eye, target, xy, fov, roll = 0, aspect = 16 / 9) {
  const h = Math.tan(rad(fov) / 2);
  const [a, b] = [(xy[0] * 2 - 1) * h * aspect, (1 - xy[1] * 2) * h];
  const [c, s] = [Math.cos(roll), Math.sin(roll)];
  const n = Math.hypot(a, b, 1);
  const [x, y, z] = [(a * c - b * s) / n, (a * s + b * c) / n, 1 / n];
  const d = norm(sub(target, eye));
  const p = Math.asin(clamp(d[2] / Math.hypot(y, z), -1, 1)) - Math.atan2(y, z);
  const w = Math.atan2(d[1], d[0]) + Math.atan2(x, z * Math.cos(p) - y * Math.sin(p));
  const [cw, sw, cp, sp] = [Math.cos(w), Math.sin(w), Math.cos(p), Math.sin(p)];
  const [r0, u0] = [[sw, -cw, 0], [-cw * sp, -sw * sp, cp]];
  return {
    eye, fov,
    right: new THREE.Vector3(...r0.map((v, i) => v * c + u0[i] * s)),
    up: new THREE.Vector3(...r0.map((v, i) => -v * s + u0[i] * c)),
    back: new THREE.Vector3(-cw * cp, -sw * cp, -sp),
  };
}

// 反过来问 p 落在画面哪里
export function seen(cam, p, aspect = 16 / 9) {
  const d = new THREE.Vector3(...sub(p, cam.eye));
  const h = -d.dot(cam.back) * Math.tan(rad(cam.fov) / 2) * 2;
  return [0.5 + d.dot(cam.right) / h / aspect, 0.5 - d.dot(cam.up) / h];
}

const LAMP_SIDE = 64;
const MAX_HALO = 420;
const CHUNK = 20;

export class World {
  constructor(film, spec) {
    Object.assign(this, { film, spec, track: spec.track });
    const art = film.art;
    this.lampTex = new THREE.DataTexture(new Float32Array(LAMP_SIDE * LAMP_SIDE * 4), LAMP_SIDE, LAMP_SIDE, THREE.RGBAFormat, THREE.FloatType);
    this.uniforms = {
      uLampTex: u(this.lampTex), uBeat: u(new THREE.Vector4()), uSquat: u(0), uPump: u(0), uNow: u(0), uWipe: u(new THREE.Vector4()), uFollow: u(new THREE.Vector4()), uVar: u(V4(W.VARS)),
      uLevel: u(1), uEdge: u(1), uBallS: u(0), uPlate: film.uPlate, uAlt: u(0), uLead: u(0), uOff: u(0), uWaves: u(V4(4)), uShock: u(V4(3)), uShade: u(new THREE.Vector3()),
      uEye: film.uEye, uKey: u(new THREE.Vector3(0, 0, 1)), uGround: u(0), uSunk: u(0), uFloor: u(new THREE.Vector4(2, 6, 1, 0.5)), uMargin: u(3.1), uMono: u(0), uPaint: u(0), uHub: u(new THREE.Vector4()), uWash: u(new THREE.Vector3()), uWashA: u(new THREE.Vector4()), uWashB: u(new THREE.Vector4()),
      uTintA: u(new THREE.Vector4(1, 0, 0, 0)), uTintB: u(new THREE.Vector4()), uTintC: u(new THREE.Vector4(0, 0, 1, 0)),
      uBoards: art.boards, uWalls: art.walls, uCards: art.cards, uPanel: art.panel, uField: art.field, uGlass: art.glass, ...film.uOther,
    };
    const { uniforms } = this;
    this.solid = film.raw({ vertexShader: W.worldVert, fragmentShader: W.worldFrag, uniforms, side: THREE.DoubleSide });
    this.cast = film.raw({ vertexShader: W.worldShadowVert, fragmentShader: 'precision highp float; uniform float uSunk; in float vDeep; out vec4 o; void main(){ if(uSunk>.5 && vDeep<-.15) discard; o = vec4(0.,0.,0.,1.); }', uniforms, side: THREE.DoubleSide, depthTest: false, depthWrite: false });
    this.main = new THREE.Scene();
    this.shade = new THREE.Scene();
    this.glow = new THREE.Scene();
    this.lamps = [];
    // 布景沿红轨分段，画面外的整段不画。side 0 是红轨和台面，1 和 -1 是左右布景。低机位和迎面机位时右侧要空出来
    const parts = new Map();
    const set = {
      lamps: this.lamps, track: spec.track, shapes: film.shapes, rand: rng(spec.seed ?? 1), id: ids(),
      // act 是第几批布景，spec.on(act, 帧号) 说它在不在场，上面的灯跟着一起灭。不写就一直在
      at: (s, side = 0, act = '') => {
        const key = `${act} ${side} ${Math.floor(s / CHUNK)}`;
        if (!parts.has(key)) parts.set(key, Object.assign(new Builder(), { moving: true, side, act }));
        return parts.get(key);
      },
    };
    // 抽一款，尽量不和刚抽过的重样
    const past = [];
    set.pick = (n) => {
      let k;
      do k = Math.floor(set.rand() * n); while (past.slice(-Math.min(5, n - 1)).includes(k));
      past.push(k);
      return k;
    };
    spec.build(set, film);
    this.right = [];
    this.acts = [];
    for (const b of parts.values()) {
      if (!b.pos.length) continue;
      const g = b.geometry();
      g.computeBoundingSphere();
      g.boundingSphere.radius += 5; // 给零件的动作留余量
      const list = [mesh(g, this.solid)];
      this.main.add(list[0]);
      if (b.side) {
        list.push(mesh(g, this.cast));
        this.shade.add(list[1]);
      }
      for (const o of list) o.frustumCulled = true;
      if (b.side < 0) this.right.push(...list);
      if (b.act) this.acts.push([b.act, b.side, list]);
    }
    this.sparks = mesh(new THREE.BufferGeometry(), this.solid);
    this.main.add(this.sparks);
    this.halos = new Halos(film.mLight, MAX_HALO * 2);
    this.glow.add(this.halos.mesh);
    spec.extra?.(this, film);
  }

  // 主球这一帧在哪。z 已经抬到球心
  ball(t, shot) {
    if (shot.ball) return shot.ball(t);
    const s = shot.travel.at(t);
    const f = this.track.at(s);
    const lift = shot.lift?.(t) ?? 0;
    const side = shot.side?.(t) ?? 0;
    return { s, p: add(add(f.p, f.U, 0.5 + lift), f.L, side), f, lift };
  }

  view(t, shot) {
    if (shot.view) return shot.view(t, this);
    const g = typeof shot.rig === 'function' ? shot.rig(t) : { ...RIG[shot.rig], ...shot.cam };
    const b = this.ball(t, shot);
    const [yaw, pitch] = this.track.heading(b.s);
    const f = frame(yaw, pitch * 0.55);
    const dolly = g.dolly ? g.dolly(t) : 0;
    const foot = add(b.p, f.U, -0.5 - (b.lift ?? 0) * (g.ride ?? 0.5));
    const k = 1 + dolly;
    let eye = add(add(add(foot, f.T, g.at[0] * k), f.L, g.at[1] * k), [0, 0, 1], g.at[2] * k);
    const low = foot[2] + (g.floor ?? 0.35);
    if (eye[2] < low) eye = [eye[0], eye[1], low];
    return aimAt(eye, b.p, g.xy, g.fov + (this.punch ?? 0), rad(g.roll ?? 0));
  }

  probe(t, shot) {
    const b = this.ball(t, shot);
    return add(b.p, b.f.U, -0.5);
  }

  // 速度线从行进方向的消失点放射出来
  lines(t, shot, p) {
    const b = this.ball(t, shot);
    const v = new THREE.Vector3(...b.f.T).transformDirection(this.film.camera.matrixWorldInverse);
    const e = this.film.camera.projectionMatrix.elements;
    const z = Math.abs(v.z) < 0.02 ? 0.02 * Math.sign(v.z || 1) : v.z;
    const { width, height, scale } = this.film;
    p.uFocus.value.set((((v.x / -z) * e[0]) * 0.5 + 0.5) * width / scale, (((v.y / -z) * e[5]) * 0.5 + 0.5) * height / scale, 1);
  }

  pose(t, shot) {
    const { spec, uniforms: q, film } = this;
    const score = film.score;
    const look = { ...spec.look, ...shot.look };
    const ball = this.ball(t, shot);
    // 布景演到哪一刻。点名段借用别处的场面时和片子的时间对不上，要单独给
    const now = shot.clock?.(t) ?? t;
    const [snaps, sSnap, wSnap] = score.beat(score.snap, t);
    const [lows, sLow, wLow] = score.beat(score.low, t);
    q.uBeat.value.set(snaps, sSnap, lows, sLow);
    q.uNow.value = now;
    const squat = score.squat(t);
    q.uSquat.value = 0.34 * squat * (look.squat ?? 1);
    q.uPump.value = 0.42 * squat;
    this.punch = (look.punch ?? 1.6) * wLow * Math.exp(-sLow / 9) * Math.min(1, sLow / 3);
    // 撞击给了受力方向 push 的，按这一帧的镜头换成画面上的方向
    const cam = this.view(t, shot);
    const onScreen = (v) => [cam.right, cam.up].map((e) => e.x * v[0] + e.y * v[1] + e.z * v[2]);
    const hits = (shot.hits ?? spec.hits ?? []).filter((h) => t >= h.at - 1 && t < h.at + 90).map((h) => (h.push ? { ...h, dir: onScreen(h.push) } : h));
    const hit = react(t, hits);
    // 重鼓带一点竖向后坐
    if (wLow > 0.9 && sLow >= 1) hit.kick[1] -= ring(sLow, 3.2, 1.25) * 5 * (look.squat ?? 1);

    const vars = spec.vars?.(now, shot, ball) ?? [];
    q.uVar.value.forEach((v, i) => v.set(...(vars[i] ?? [0, 1, 0]), 0));
    q.uLevel.value = typeof look.level === 'function' ? look.level(now) : look.level ?? 1;
    q.uEdge.value = look.edge ?? 1;
    q.uBallS.value = ball.s;
    q.uAlt.value = 0;
    q.uOff.value = look.off?.(now) ? 1 : 0;
    q.uWipe.value.set(...(look.wipe?.(now) ?? [0, 0, 0, 0]));
    q.uFollow.value.set(...(look.follow?.(now) ?? [0, 0, 0, 0]));
    q.uFloor.value.set(...((typeof look.floor === 'function' ? look.floor(now) : look.floor) ?? [2, 6, 1, 0.5]));
    q.uHub.value.set(...(look.hub ?? [0, 0]), look.slant ?? 0, look.slant === undefined ? 0 : 1);
    q.uMargin.value = look.margin ?? 3.1;
    q.uMono.value = typeof look.mono === 'function' ? look.mono(now) : look.mono ? 1 : 0;
    q.uPaint.value = (typeof look.paint === 'function' ? look.paint(now) : look.paint) ? 1 : 0; // 台面彩绘只留画稿，颜色用 tints 和 wash 给的
    const tint = (k, v) => q[k].value.set(...v);
    const T = (typeof look.tints === 'function' ? look.tints(now) : look.tints) ?? [[1, 0, 0, 0], [0, 0, 0, 0], [0, 0, 1, 0]];
    tint('uTintA', T[0]);
    tint('uTintB', T[1]);
    tint('uTintC', T[2]);
    // 重音把台面的颜色从撞点荡开。{ p 圆心, r 荡到多远, a, b 换成的两色 }
    const wash = look.wash?.(now);
    q.uWash.value.set(...(wash ? [wash.p[0], wash.p[1], wash.r] : [0, 0, 0]));
    if (wash) { tint('uWashA', wash.a); tint('uWashB', wash.b); }
    q.uGround.value = look.ground ?? 0;
    q.uSunk.value = look.sunk ? 1 : 0; // 沉到台面底下的东西不再落影
    // 主光跟着机位走。给了 spec.key 的场地光从固定方向来，球在里面怎么拐弯都不变
    if (spec.key) q.uKey.value.set(...norm(typeof spec.key === 'function' ? spec.key(now) : spec.key));
    else {
      const key = (RIG[shot.rig] ?? RIG.chase).key;
      const c = frame(this.track.heading(shot.travel ? shot.travel.at(shot.from) : ball.s)[0]);
      q.uKey.value.set(...norm(add(add([0, 0, key[2]], c.L, -key[0]), c.T, key[1])));
    }
    q.uShade.value.set(...(ball.shade ?? add(ball.p, ball.f.U, -0.5)));

    const waves = [];
    for (const h of hits) {
      const k = t - h.at;
      if (k >= 1 && k <= 34) for (const d of [1, -1]) waves.push([(h.s ?? ball.s) + d * k * 1.3, 2.2, 0.9 * (1 - k / 40)]);
    }
    q.uWaves.value.forEach((v, i) => v.set(...(waves[i] ?? [0, 1, 0]), 0));
    // 红轨只为最近三次撞击跳
    const from = Math.max(0, hits.length - 3);
    q.uShock.value.forEach((v, i) => v.set(...(hits[from + i] ? [...hits[from + i].p, hit.shock[from + i][0]] : [0, 0, -99, 0])));

    // 灯
    const lamp = this.lampTex.image.data;
    const near = [];
    const { eye } = cam;
    this.lamps.forEach((l, i) => {
      const r = l.act && !spec.on(l.act, now) ? 0 : (shot.light ?? spec.light ?? running)(now, l, { ball, score, snaps, sSnap, lows, sLow, squat, hits });
      const [a, hue] = Array.isArray(r) ? r : [r, l.red ? 1 : 0];
      const v = clamp(a, 0, 1.3);
      lamp[i * 4] = v;
      lamp[i * 4 + 1] = hue;
      const d = Math.hypot(l.p[0] - eye[0], l.p[1] - eye[1], l.p[2] - eye[2]);
      if (v > 0.06 && d < 60 && (!l.right || this.showRight(shot))) near.push([d, l, v, hue]);
    });
    this.lampTex.needsUpdate = true;
    near.sort((a, b) => a[0] - b[0]);
    this.halos.begin();
    for (const [, l, v, hue] of near.slice(0, MAX_HALO)) {
      const r = l.r ?? 0.13;
      this.halos.put([l.p[0], l.p[1], l.p[2] - (l.high ?? r) + 0.05, r * 15], [v * 0.5, 0, 0, 0]);
      this.halos.put([l.p[0], l.p[1], l.p[2], r * 6.2], [hue > 1 ? v * 0.8 : 0, hue === 0 ? v * 0.5 : 0, hue === 1 ? v * 0.5 : 0, 1]);
    }
    this.halos.end();
    for (const o of this.right) o.visible = this.showRight(shot);
    for (const [act, side, list] of this.acts) for (const o of list) o.visible = spec.on(act, now) && (side >= 0 || this.showRight(shot));

    const sparks = new Builder();
    sparks.moving = true;
    for (const h of hits) burst(sparks, h, t, eye, ball.p);
    spec.sparks?.(sparks, now, shot, this);
    this.sparks.visible = sparks.pos.length > 0;
    if (this.sparks.visible) {
      this.sparks.geometry.dispose();
      this.sparks.geometry = sparks.geometry();
    }
    spec.pose?.(this, now, shot, ball);

    const glow = near
      .map(([, l, v]) => [Math.hypot(l.p[0] - ball.p[0], l.p[1] - ball.p[1], l.p[2] - ball.p[2]), l, v])
      .filter((o) => o[0] < 12)
      .sort((a, b) => a[0] / a[2] - b[0] / b[2])
      .slice(0, 16)
      .map(([, l, v]) => [...l.p, v]);
    const big = hits.find((h) => h.level === 'big' && !h.quiet && h.plate !== false && (t === h.at + 1 || t === h.at + 2));
    const balls = shot.balls?.(t, ball, this) ?? spec.balls?.(t, shot, ball) ?? [{ p: ball.p }];
    return {
      hit, glow, plate: Boolean(big), set: q.uLevel.value, guard: look.edge ?? 1, half: ball.free ? 9 : spec.half ?? 1.5, travel: ball.f.T, up: ball.f.U, balls,
      burst: big && { at: big.p, size: t === big.at + 1 ? 2480 : 2720 }, fade: look.fade,
      sky: typeof look.sky === 'function' ? look.sky(now) : look.sky, streak: look.streak, rush: (look.rush ?? 0.12) + 0.22 * wLow * Math.exp(-sLow / 7),
      pen: look.pen?.(now),
    };
  }
  showRight(shot) {
    return shot.right ?? ['chase', 'street', 'top'].includes(shot.rig);
  }
  dispose() {
    for (const s of [this.main, this.shade]) s.traverse((o) => o.geometry?.dispose());
    this.halos.geometry.dispose();
    this.solid.dispose();
    this.cast.dispose();
    this.lampTex.dispose();
  }
}

// 拨弦对应的灯：始终跑在球前面几个球径，一盏追一盏
export function running(t, l, { ball, sSnap, sLow, snaps }) {
  if (l.kind === 'rail') {
    const d = l.s - ball.s;
    if (d < -2 || d > 22) return 0.1;
    const step = (((l.i - Math.floor(t / 2)) % 4) + 4) % 4;
    return (d < 1 ? 0.55 * (1 + d / 3) : 1 - d / 24) * [1.15, 0.7, 0.42, 0.3][step];
  }
  // 布景上的灯分两组，跟脆击换班
  const mine = (snaps + (l.group ?? 0)) % 2;
  return mine ? 0.5 + 0.6 * Math.exp(-sSnap / 10) : 0.22 + 0.25 * Math.exp(-sLow / 8);
}

// 勾线编号，10 到 240 轮着用
function ids() {
  let n = 9;
  return () => (n = n >= 199 ? 10 : n + 1);
}

// 远景里标出主球的四角星芒，r 是长角的长度。平时贴在球底下的台面上，拨板和零件都压在它上面。glint 是断电后球上那点反光，朝着镜头，衬在球后面。
// 编号借用灯海那一段，远处不再另勾墨线
export function star(b, p, eye, r, turn = 0, glint = false) {
  const back = norm(sub(p, eye));
  const right = norm([back[1], -back[0], 0]);
  const up = glint ? [right[1] * back[2] - right[2] * back[1], right[2] * back[0] - right[0] * back[2], right[0] * back[1] - right[1] * back[0]] : norm([back[0], back[1], 0]);
  const lay = (scale, off, ink, id) => {
    b.set({ ink, id, cls: CLS.BURST, s: ink[0] + ink[2] ? 0 : 1, n: glint ? 3.5 : 0.24, fx: [0, 0, 0, 0], hub: [0, 0, 0, 0] });
    const o = glint ? add(p, back, 0.9 - off) : [p[0], p[1], p[2] - 0.45 + off];
    const pts = Array.from({ length: 8 }, (_, i) => {
      const a = turn + (i / 8) * Math.PI * 2;
      const m = r * scale * (i % 2 ? (glint ? 0.13 : 0.44) : 1);
      return add(add(o, right, Math.cos(a) * m), up, Math.sin(a) * m);
    });
    pts.forEach((q, i) => b.tri(o, q, pts[(i + 1) % 8]));
  };
  if (glint) return lay(1, 0.1, [0, 0, 0, 0], 232);
  lay(1.22, 0, [1, 0, 0, 1], 230);
  lay(1, 0.05, [0, 0, 1, 0], 231);
  lay(0.62, 0.1, [0, 0, 0, 0], 232);
}

// 天边的闪电。foot 是落点，tall 是从多高劈下来。三帧劈到底，第六帧起变细散掉。k 是低鼓过了几帧
export function strike(b, eye, foot, tall, k, seed) {
  if (k < 1 || k > 13) return;
  const r = rng(seed);
  const l = Math.hypot(foot[0] - eye[0], foot[1] - eye[1]);
  const [dx, dy] = [(foot[0] - eye[0]) / l, (foot[1] - eye[1]) / l];
  const thin = 1 - Math.max(0, k - 6) / 8;
  const bolt = (x0, y0, x1, y1, n, wide) => {
    const kink = Array.from({ length: n + 1 }, (_, i) => [mix(x0, x1, i / n) + (i && i < n ? (i % 2 ? 1 : -1) * (0.05 + 0.07 * r()) : 0), mix(y0, y1, i / n) + (i % 2 ? 0.03 : 0)]);
    const reach = k < 3 ? Math.ceil((n * k) / 3) : n;
    for (const [q, [grow, ink]] of [[1.7, INK.black], [1, INK.yellow], [0.42, INK.cream]].entries()) {
      b.set({ ink, id: 233 + q, cls: CLS.BURST, s: q ? 1 : 0, n: 0, fx: [0, 0, 0, 0], hub: [0, 0, 0, 0] });
      const P = ([x, y], i, side) => {
        const w = wide * thin * (1 - (0.85 * i) / n) + (q ? 0 : 0.005);
        return [foot[0] + dy * (x + side * w * grow) * tall - dx * q, foot[1] - dx * (x + side * w * grow) * tall - dy * q, foot[2] + y * tall];
      };
      for (let i = 0; i < reach; i++) b.quad(P(kink[i], i, -1), P(kink[i], i, 1), P(kink[i + 1], i + 1, 1), P(kink[i + 1], i + 1, -1));
    }
    return kink;
  };
  const main = bolt((r() - 0.5) * 0.5, 1, 0, 0, 7, 0.048);
  if (k > 1) bolt(...main[2 + Math.floor(r() * 2)], main[3][0] + (r() < 0.5 ? -0.3 : 0.3), 0.22 + r() * 0.2, 4, 0.026);
}

// 撞点的爆花，朝着镜头，垫在球的后面。首触当帧没有，后一帧才炸开
const GROW = [0.8, 1, 1, 0.94, 0.8, 0.6, 0.38, 0.18];
export function burst(b, h, t, eye, ball) {
  const k = t - h.at - 1;
  // 自然回弹碰上的时刻不在整帧上，不爆花，免得和重音抢
  if (k < 0 || k >= GROW.length || h.quiet || !Number.isInteger(k)) return;
  const back = norm(sub(h.p, eye));
  const right = norm([back[1], -back[0], 0]);
  const up = [right[1] * back[2] - right[2] * back[1], right[2] * back[0] - right[0] * back[2], right[0] * back[1] - right[1] * back[0]];
  const r = rng(500 + h.at + (k >> 1));
  const n = 13;
  const R = Array.from({ length: n * 2 }, () => (h.size ?? (h.level === 'big' ? 3.1 : 2)) * GROW[k] * (0.72 + r() * 0.5));
  const a0 = r() * 6;
  // 球往远处跑的时候，爆花跟着退到球后面，大小照透视补上。stay 的留在撞点
  const near = Math.hypot(...sub(h.p, eye));
  const deep = Math.max(near + 0.62, Math.hypot(...sub(h.stay ? h.p : ball ?? h.p, eye)) + 0.8);
  const c = add(eye, back, deep);
  const zoom = deep / (near + 0.62);
  const lay = (scale, off, ink, id) => {
    b.set({ ink, id, cls: CLS.BURST, s: ink[1] + ink[2] ? 0 : 1, n: 0, fx: [0, 0, 0, 0] });
    const o = add(c, back, -off);
    const pts = R.map((q, i) => {
      const a = a0 + (i / (n * 2)) * Math.PI * 2;
      const m = (i % 2 ? 0.56 : 1) * q * scale * zoom;
      return add(add(o, right, Math.cos(a) * m), up, Math.sin(a) * m);
    });
    pts.forEach((p, i) => b.tri(o, p, pts[(i + 1) % pts.length]));
  };
  const [i0, i1, i2] = h.inks ?? [[0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 0]];
  lay(1, 0, i0, 238);
  lay(0.8, 0.03, i1, 239);
  lay(0.5, 0.06, i2, 240);
}
