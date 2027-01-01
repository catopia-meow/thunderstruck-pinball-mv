// 连撞用的机关。座子不动，画进布景；挨着球的那一截单独成网格，每帧照球路给的行程和受力方向摆。
// 局部坐标里 +x 永远朝着球，原点就是首触那一帧的接触面。
import * as THREE from 'three';
import { Builder, CLS, FX, rng } from './geom.js';
import { INK, bulb, drum } from './kit.js';
import { LAYER } from './art.js';
import { mesh } from './film.js';
import { BAT, stroke, swing, thrust } from './rally.js';
import { clamp, mix, smooth } from './timeline.js';

const TAU = Math.PI * 2;
const FIXED = { cls: CLS.SET, s: 0, n: 0, fx: [0, 0, 0, 0], hub: [0, 0, 0, 0] };
// 柱子底座的剖面，从柱身往外算。又薄又窄，球贴着钢圈时刚好碰不到它
const FOOT = [[0.3, 0], [0.3, 0.04], [0.1, 0.12]];
const name = (n) => n.on ?? n.id ?? `F${n.at}`;

export class Gears {
  // play 是球路，first 是机关表从第几号起用
  constructor(set, C, play, { first = 1, base = 1 } = {}) {
    Object.assign(this, { set, C, play, first, base, moving: [], slots: [], bands: [] });
  }
  hits(id) {
    return this.play.hits.filter((n) => name(n) === id);
  }
  // 球路里提到的机关全搭出来。opts 按机关的名字给单独的尺寸
  all(opts = {}) {
    for (const id of new Set(this.play.hits.map(name))) {
      const { by } = this.hits(id)[0];
      if (this[by]) this[by](id, { ...opts[by], ...opts[id] });
    }
  }
  rally(n) {
    return this.play.list?.find((r) => r.hits.includes(n)) ?? this.play;
  }
  // 占一格机关表，fn(t) 返回 [数, 亮度, 发光, 角度]
  slot(fn) {
    this.slots.push(fn);
    return this.slots.length + this.first - 1;
  }
  vars(t) {
    const out = [];
    this.slots.forEach((fn, i) => (out[i + this.first] = fn(t)));
    for (let i = 0; i < this.first; i++) out[i] ??= [0, 1, 0];
    return out;
  }
  // 登记一截会动的。draw(b) 在原点画，pose(t) 返回 { p, turn, tilt, lean, k, show, cast }：依次绕 z、y、x 轴转，cast 为 false 就不落影
  add(draw, pose) {
    const b = new Builder();
    b.moving = true;
    draw(b);
    this.moving.push([b.geometry(), pose]);
  }
  mount(world) {
    this.parts = this.moving.map(([g, pose]) => {
      const pair = [mesh(g, world.solid), mesh(g, world.cast)];
      world.main.add(pair[0]);
      world.shade.add(pair[1]);
      return [pair, pose];
    });
  }
  pose(t) {
    for (const [pair, pose] of this.parts) {
      const { p, turn = 0, tilt = 0, lean = 0, k = 1, show = true, cast = true } = pose(t);
      const m = new THREE.Matrix4().makeRotationZ(turn);
      if (tilt) m.multiply(new THREE.Matrix4().makeRotationY(tilt));
      if (lean) m.multiply(new THREE.Matrix4().makeRotationX(lean));
      m.scale(new THREE.Vector3(k, k, k)).setPosition(...p);
      for (const o of pair) {
        o.matrix.copy(m);
        o.matrixWorldNeedsUpdate = true;
        o.visible = show && (cast || o === pair[0]);
      }
    }
  }
  // 油墨。lit 的跟着机关自己的亮度走，暗场里撞一下才亮
  ink(b, ink, v, more) {
    return b.set({ ...FIXED, ink, id: this.set.id(), cls: v ? CLS.MECH : CLS.SET, n: v ?? 0, ...more });
  }
  // 挨打之后亮起来的程度。dark 的机关平时只剩轮廓，挨过一下就一直亮着
  glow(hits, opt = {}) {
    return this.slot((t) => {
      const q = stroke(this.rally(hits[0]), hits, t, opt);
      const awake = opt.dark === undefined ? this.base : mix(opt.dark, 1, clamp((t - hits[0].at) / 2));
      return [q.x, awake, q.glow, 0];
    });
  }
  ground(s, side = 1) {
    return this.set.at(s, side).free();
  }
  // 座子跟着 down(t) 整件升降。先记下从哪里画起，画完再调用返回的函数
  sink(b, down) {
    const mark = b.pos.length / 3;
    const v = down && this.slot((t) => [down(t), 1, 0, 0]);
    return () => { for (let i = mark; v && i < b.pos.length / 3; i++) b.fx.splice(i * 4, 4, FX.SINK, v, 1, 0); };
  }
  // 以平面上一点为原点画竖着的件。立面里的件从墙上朝镜头伸出来
  stand(at, n) {
    const { up } = this.rally(n);
    return up === undefined ? (x, y, z) => [at[0] + x, at[1] + y, z] : (x, y, z) => [at[0] + x, up + 0.5 - z, at[1] + y];
  }

  // 主动弹射柱。钢圈和帽子一起朝球顶出去，再缩回来
  post(id, { tall = 1.5, dark, kick = 0.55, hue = 'a', from, down } = {}) {
    const hits = this.hits(id);
    const { at, r } = this.rally(hits[0]).body(hits[0]);
    const { C } = this;
    const v = this.glow(hits, { kick, dark });
    const b = this.ground(at[0]);
    if (from) down = (t) => (grow(t - from) - 1) * (tall + 0.9);
    const still = this.sink(b, down && ((t) => Math.min(0, down(t)))); // 冒出来的时候往上冲过头的是钢圈和帽子，座子不离地
    const put = this.stand(at, hits[0]);
    const draw = this.stand([0, 0], hits[0]);
    const { up } = this.rally(hits[0]);
    this.ink(b, C.c, v).lathe(FOOT.map(([x, z]) => [r + x, z]), 30, put);
    this.ink(b, C.b, v).lathe([[r * 0.62, 0.1], [r * 0.62, tall]], 24, put);
    still();
    const pose = (share) => (t) => {
      const [a, c] = thrust((n) => this.rally(n), hits, t, { kick }).p.map((x, i) => at[i] + x * share);
      return { p: up === undefined ? [a, c, down?.(t) ?? 0] : [a, 0, c + (down?.(t) ?? 0)] };
    };
    // 钢圈在球心的高度上，俯视也看得见它从帽子底下伸出来
    this.add((q) => {
      this.ink(q, C.d, v).lathe([[r - 0.3, 0.3], [r, 0.36], [r, 0.66], [r - 0.3, 0.74]], 32, draw);
      this.ink(q, C.c, v).lathe([[r - 0.32, 0.74], [r - 0.12, 0.76], [r - 0.12, 0.8], [r - 0.36, 0.8]], 32, draw);
    }, pose(1));
    this.add((q) => {
      this.ink(q, C.c, v).lathe([[r * 0.5, tall - 0.16], [r * 0.82, tall - 0.04], [r * 0.82, tall + 0.12]], 30, draw);
      this.ink(q, C[hue], v, { s: 1 }).lathe([[r * 0.82, tall + 0.12], [r * 0.7, tall + 0.24], [r * 0.4, tall + 0.32]], 30, draw);
      this.ink(q, C.c, v, { s: 1 }).lathe([[r * 0.4, tall + 0.32], [0, tall + 0.4]], 24, draw);
    }, pose(0.55));
    return v;
  }
  // 圆楼：城里的弹射柱。齐腰一圈霓虹胶圈朝球顶出去，整栋楼跟着往上一蹦
  tower(id, { tall = 4.2, kick = 0.62, roof = 'a', from } = {}) {
    const hits = this.hits(id);
    const { at, r } = this.rally(hits[0]).body(hits[0]);
    const { C } = this;
    const v = this.glow(hits, { kick });
    const b = this.ground(at[0]);
    this.ink(b, C.c).lathe(FOOT.map(([x, z]) => [r + x, z]), 30, (x, y, z) => [at[0] + x, at[1] + y, z]);
    const up = from === undefined ? () => 0 : (t) => (grow(t - from) - 1) * (tall + 2);
    const jump = (t) => {
      const k = t - (hits.findLast((n) => t > n.at)?.at ?? -1e4);
      return k < 9 ? 0.85 * Math.sin((k / 9) * Math.PI) : k < 15 ? 0.22 * Math.sin(((k - 9) / 6) * Math.PI) : 0;
    };
    const pose = (share, hop) => (t) => {
      return { p: [...thrust((n) => this.rally(n), hits, t, { kick }).p.map((x, i) => at[i] + x * share), up(t) + jump(t) * hop] };
    };
    this.add((q) => {
      this.ink(q, C.d, v, { s: 1 }).lathe([[r - 0.32, 0.26], [r, 0.34], [r, 0.68], [r - 0.32, 0.76]], 34);
      this.ink(q, C.c, v).lathe([[r - 0.34, 0.76], [r - 0.1, 0.78], [r - 0.1, 0.84], [r - 0.36, 0.84]], 34);
    }, pose(1, 0));
    this.add((q) => {
      drum(q, this.set, { r: r - 0.3, z: 0.9, h: tall - 0.9, layer: LAYER.wall + 5, tile: 4.6, seg: 34, fx: FIXED.fx, s: at[0] > 0 ? 1 : 0 });
      this.ink(q, C.c).lathe([[r - 0.05, tall], [r - 0.05, tall + 0.22], [r - 0.4, tall + 0.26]], 34);
      this.ink(q, C[roof], v, { s: 0.8 }).lathe([[r - 0.4, tall + 0.24], [0.34, tall + 1.25], [0.34, tall + 1.4]], 34);
      this.ink(q, C.d, v, { s: 1 }).lathe([[0.34, tall + 1.4], [0.42, tall + 1.7], [0.2, tall + 2], [0, tall + 2.05]], 18);
    }, pose(0.35, 1));
    return v;
  }
  // 被动的小胶桩：只挡一下，不使劲
  peg(id, { tall = 0.95, ink, from } = {}) {
    const { C } = this;
    const [n] = this.hits(id);
    const { at, r } = this.rally(n).body(n);
    const b = this.ground(at[0]);
    const put = this.stand(at, n);
    const still = this.sink(b, from && ((t) => (grow(t - from) - 1) * (tall + 0.4)));
    this.ink(b, C.c).lathe([[r * 0.72, 0], [r * 0.72, 0.28]], 16, put);
    this.ink(b, ink ?? C.d).lathe([[r * 0.72, 0.26], [r, 0.38], [r, 0.62], [r * 0.72, 0.74]], 18, put);
    this.ink(b, C.c).lathe([[r * 0.6, 0.74], [r * 0.6, tall], [0, tall + 0.1]], 16, put);
    still();
  }
  // 软垫：吃掉球的力气，自己往后一缩
  pad(id, { deep = 1.1, tall = 1.3, ink } = {}) {
    const hits = this.hits(id);
    const { C } = this;
    const [h] = hits;
    const spot = this.rally(h).spots[h.on ?? id];
    const half = spot ? Math.hypot(spot.b[0] - spot.a[0], spot.b[1] - spot.a[1]) / 2 : this.rally(h).body(h).half;
    const n = spot ? { q: spot.mid, n: spot.n } : h;
    const v = this.glow(hits, { kick: -0.3, pull: 0 });
    this.add((q) => {
      this.ink(q, ink ?? C.d, v).box(-0.42, -half, 0.12, 0, half, Math.min(0.95, tall - 0.12), { side: { ink: ink ?? C.d } });
      this.ink(q, C.c, v).box(-0.7, -half - 0.12, 0, -0.42, half + 0.12, tall, { side: { ink: C.c } });
      this.ink(q, C.b, v).box(-deep - 0.7, -half - 0.12, 0, -0.7, half + 0.12, tall - 0.3, { side: { ink: C.b } });
      for (const y of [-half * 0.7, 0, half * 0.7]) this.ink(q, C.a, v).lathe([[0.26, tall - 0.3], [0.26, tall - 0.16], [0, tall - 0.12]], 14, (a, b, z) => [a - 0.7 - deep / 2, b + y, z]);
    }, (t) => ({ p: [0, 1].map((i) => n.q[i] + n.n[i] * stroke(this.rally(h), hits, t, { kick: -0.3, pull: 0 }).x).concat(-2.4 * smooth((t - (h.gone ?? 1e9) + 8) / 8)), turn: Math.atan2(n.n[1], n.n[0]) }));
    return v;
  }
  // 斜搁在地上的返听音箱：纸盆先往里凹，再猛地鼓出来。只在立面里用。cap 是正中那片平的占多大，球只能落在这一片上
  cone(id, { r = 2.1, box = 1.5, wide = 5.4, kick = 0.8, pull = 0.5, cap = 0.7, down } = {}) {
    const hits = this.hits(id);
    const { C } = this;
    const { up, spots } = this.rally(hits[0]);
    const { a, b: e } = spots[id];
    const l = Math.hypot(e[0] - a[0], e[1] - a[1]);
    const [T, N] = [[(e[0] - a[0]) / l, 0, (e[1] - a[1]) / l], [-(e[1] - a[1]) / l, 0, (e[0] - a[0]) / l]];
    const c = [(a[0] + e[0]) / 2, up, (a[1] + e[1]) / 2];
    const v = this.glow(hits, { kick, pull });
    const b = this.set.at(c[0], 1).place(c, T, [0, 1, 0], N, 1);
    const w = wide / 2;
    const still = this.sink(b, down);
    this.ink(b, C.b).box(-w, -2.4, -0.6 - box, w, 2.4, -0.6, { top: { ink: C.b2 ?? C.b }, bottom: true });
    for (const [y0, y1] of [[-2.52, -2.3], [2.3, 2.52]]) {
      this.ink(b, C.c).box(-w - 0.12, y0, -0.72, w + 0.12, y1, -0.5).box(-w - 0.12, y0, -0.72 - box, w + 0.12, y1, -0.5 - box);
      for (const x of [-w - 0.12, w - 0.1]) this.ink(b, C.c).box(x, y0, -0.6 - box, x + 0.22, y1, -0.6);
    }
    this.ink(b, C.c).lathe([[r + 0.32, -0.62], [r + 0.32, -0.42], [r, -0.38]], 34);
    still();
    b.free();
    const turn = Math.atan2(T[2], T[0]);
    this.add((q) => {
      q.place([0, 0, 0], [Math.cos(turn), 0, Math.sin(turn)], [0, 1, 0], [-Math.sin(turn), 0, Math.cos(turn)], 1);
      this.ink(q, C.d, v).lathe([[r, -0.4], [r * 0.93, -0.18], [r * (cap + 0.16), -0.42]], 34);
      this.ink(q, C.a2, v).lathe([[r * (cap + 0.16), -0.42], [r * (cap + 0.1), -0.5]], 34);
      this.ink(q, C.a, v, { s: 1 }).lathe([[r * (cap + 0.1), -0.5], [r * (cap + 0.07), -0.16], [r * cap, 0], [r * cap * 0.56, 0]], 34);
      this.ink(q, C.a2, v, { s: 1 }).lathe([[r * cap * 0.56, 0], [0, 0]], 30);
      q.free();
    }, (t) => { const { x } = stroke(this.rally(hits[0]), hits, t, { kick, pull }); return { p: c.map((q, i) => q + N[i] * x + (i === 2 ? down?.(t) ?? 0 : 0)) }; });
    return v;
  }
  // 弹簧跳板：斜着的一块厚板垫在粗弹簧上，球一落上去就被它顶飞。只在立面里用。base 是弹簧脚离板底多远
  hopper(id, { half = 2.5, base = 3, kick = 1.2, pull = 0.9 } = {}) {
    const hits = this.hits(id);
    const { C } = this;
    const [h] = hits;
    const up = this.rally(h).up;
    const N = [h.n[0], 0, h.n[1]];
    const T = [N[2], 0, -N[0]];
    const v = this.glow(hits, { kick, pull });
    const foot = [0, 2].map((i) => (i ? h.q[1] : h.q[0]) - N[i] * (0.5 + base));
    const lie = (b) => b.place([foot[0], up, foot[1]], T, [0, 1, 0], N, 1);
    const b = lie(this.set.at(foot[0], 1));
    this.ink(b, C.c).lathe([[1.75, -0.3], [1.75, 0], [0.4, 0.06]], 26);
    b.free();
    this.add((q) => {
      q.place([0, 0, 0], T, [0, 1, 0], N, 1);
      this.ink(q, C.c, v).box(-half, -1.7, -0.5, half, 1.7, -0.16, { side: { ink: C.c }, bottom: true });
      this.ink(q, C.d, v, { s: 1 }).box(-half, -1.7, -0.16, half, 1.7, 0, { side: { ink: C.d } });
      this.ink(q, C.b, v);
      for (let i = 0; i < 4; i++) { const x = mix(-half, half, (i + 0.25) / 4); q.quad([x, -1.72, -0.5], [x + half * 0.25, -1.72, -0.5], [x + half * 0.37, -1.72, -0.16], [x + half * 0.12, -1.72, -0.16]); }
      q.free();
    }, (t) => { const { x } = stroke(this.rally(h), hits, t, { kick, pull }); return { p: [h.q[0] + N[0] * x, up, h.q[1] + N[2] * x] }; });
    (this.coils ??= []).push({ hits, lie, base, kick, pull, v });
    return v;
  }
  // 球形水箱：立面里的弹射柱，四条腿架着，挨打时整个鼓一圈
  tank(id, { kick = 0.7, leg = 7, hue = 'a' } = {}) {
    const hits = this.hits(id);
    const { C } = this;
    const { at, r } = this.rally(hits[0]).body(hits[0]);
    const { up } = this.rally(hits[0]);
    const v = this.glow(hits, { kick });
    const b = this.set.at(at[0], 1).free();
    this.ink(b, C.c);
    for (const [x, y] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) b.tube([[at[0] + x * r * 0.95, up + y * r * 0.7, at[1] - r - leg], [at[0] + x * r * 0.62, up + y * r * 0.62, at[1] - r * 0.42]], 0.17, 6);
    for (const z of [0.35, 0.7]) this.ink(b, C.c).lathe([[r * mix(0.9, 0.75, z), 0], [r * mix(0.9, 0.75, z) + 0.12, 0.1], [r * mix(0.9, 0.75, z), 0.2]], 24, (x, y, h) => [at[0] + x, up + y, at[1] - r - leg * (1 - z) + h]);
    this.add((q) => {
      const ring = (a, c, ink, more) => this.ink(q, ink, v, more).lathe(Array.from({ length: 9 }, (_, i) => { const e = ((mix(a, c, i / 8) * Math.PI) / 180); return [Math.cos(e) * r, Math.sin(e) * r]; }), 40);
      ring(-90, -16, C[hue], { s: 0.6 });
      ring(-16, 16, C.c, { s: 1 });
      ring(16, 90, C[hue], { s: 0.6 });
      this.ink(q, C.c, v).lathe([[0.4, r - 0.05], [0.4, r + 0.5], [0, r + 0.7]], 14);
    }, (t) => {
      const [x, z] = thrust((n) => this.rally(n), hits, t, { kick }).p;
      const k = t - (hits.findLast((q) => t >= q.at)?.at ?? -1e4);
      return { p: [at[0] + x * 0.6, up, at[1] + z * 0.6], k: 1 + (k < 60 ? 0.16 * Math.sin(Math.min(k / 3, 1) * Math.PI * 0.5) * Math.exp(-k / 9) * Math.cos(k * 0.5) : 0) };
    });
    return v;
  }
  // 一圈矮墙，球贴着里侧滚
  rim({ at, r, tall = 0.62, wide = 0.42 } = {}) {
    const { C } = this;
    const b = this.ground(at[0]);
    const put = (x, y, z) => [at[0] + x, at[1] + y, z];
    this.ink(b, C.d).lathe([[r, 0], [r, tall - 0.14]], 72, put);
    this.ink(b, C.c).lathe([[r + wide, tall], [r - 0.02, tall], [r - 0.02, tall - 0.16]], 72, put);
    this.ink(b, C.b).lathe([[r + wide, 0], [r + wide, tall]], 72, put);
  }
  // 玻璃：球冲着镜头砸上来，留下一片裂纹。裂纹每帧画，碎过就一直在
  glass(id) {
    (this.panes ??= []).push(...this.hits(id));
  }
  crack(b, t, eye) {
    for (const n of this.panes ?? []) {
      const k = t - n.at;
      if (k < 0) continue;
      const c = this.rally(n).put(n.p, 0.5 + (n.high ?? 0));
      const back = c.map((v, i) => v - eye[i]);
      const l = Math.hypot(...back);
      const [f, r] = [back.map((v) => v / l), [back[1] / Math.hypot(back[0], back[1]), -back[0] / Math.hypot(back[0], back[1]), 0]];
      const u = [r[1] * f[2], -r[0] * f[2], r[0] * f[1] - r[1] * f[0]].map((v) => v * Math.sign(r[0] * f[1] - r[1] * f[0] || 1));
      const at = (x, y, o = 0) => c.map((v, i) => v + r[i] * x + u[i] * y - f[i] * (0.5 + o)); // 玻璃贴着球朝镜头的那一头
      const rand = rng(n.at);
      const reach = Math.min(1, k / 3);
      // 正中留一个球大小的洞，裂纹细一点，球在后面看得见
      const arms = Array.from({ length: 9 }, (_, i) => {
        const a = ((i + rand() * 0.7) / 9) * TAU;
        return [0.4, 0.66 + rand() * 0.3, 1 + rand() * 0.5, 1.6 + rand() * 1.2].map((d, j) => [d, a + (rand() - 0.5) * 0.22 * j]);
      });
      const P = ([d, a], side = 0, o = 0) => at(Math.cos(a) * d * reach - Math.sin(a) * side, Math.sin(a) * d * reach + Math.cos(a) * side, o);
      b.free();
      for (const [w, ink, o, id] of [[0.038, INK.black, 0, 11], [0.018, INK.cream, 0.02, 12]]) {
        b.set({ ...FIXED, ink, id, cls: CLS.BURST, s: ink === INK.cream ? 1 : 0 });
        for (const [i, arm] of arms.entries()) {
          for (let j = 0; j < 3; j++) b.quad(P(arm[j], -w * (1 - j / 3.4), o), P(arm[j], w * (1 - j / 3.4), o), P(arm[j + 1], w * (1 - (j + 1) / 3.4), o), P(arm[j + 1], -w * (1 - (j + 1) / 3.4), o));
          for (const j of [0, 2]) {
            if (j && (i * 7 + j * 3 + n.at) % 4 === 0) continue;
            const [p, q] = [arm[j], arms[(i + 1) % 9][j]];
            const e = w * 0.7;
            b.quad(P([p[0] - e, p[1]], 0, o), P([p[0] + e, p[1]], 0, o), P([q[0] + e, q[1]], 0, o), P([q[0] - e, q[1]], 0, o));
          }
        }
      }
    }
  }
  // 横躺的线圈和撞杆：线圈趴在外侧，铁芯朝球猛地捅出来
  plunger(id, { reach = 2.2, k = 1, kick = 0.9, dark, head = 1.05, pull = 0.7 } = {}) {
    const hits = this.hits(id);
    const { C } = this;
    const [h] = hits;
    const spot = this.rally(h).spots[h.on];
    // 打几下的撞杆是圆头，顶点朝着几下受力的中间
    const turn = Math.atan2(hits.reduce((m, q) => m + q.n[1], 0), hits.reduce((m, q) => m + q.n[0], 0));
    const N = [Math.cos(turn), Math.sin(turn)];
    const n = spot ? { q: [spot.x + N[0] * spot.r, spot.y + N[1] * spot.r], n: N } : h;
    const v = this.glow(hits, { kick, pull, dark });
    const [X, Y] = [[Math.cos(turn), Math.sin(turn), 0], [-Math.sin(turn), Math.cos(turn), 0]];
    // 立面里横着装在墙上，杆心对着球心
    const { up } = this.rally(h);
    const seatAt = (x, y) => (up === undefined ? [x, y, 0] : [x, up, y - 0.62]);
    const b = this.set.at(n.q[0], 1).place(seatAt(...n.q), X, Y, [0, 0, 1], 1);
    const lie = (o) => (x, y, z) => [o - z, y * k, 1.02 * k + x * k];
    // 机架和绕线
    this.ink(b, C.b).box(-reach - 5.2 * k, -1.7 * k, 0, -reach + 0.1, 1.7 * k, 0.24, { side: { ink: C.b } });
    for (const x of [0, -4.7 * k]) this.ink(b, C.c).box(-reach + x - 0.24, -1.55 * k, 0, -reach + x, 1.55 * k, 2.3 * k, { side: { ink: C.c } });
    const n0 = 9;
    const ids = [this.set.id(), this.set.id()];
    for (let i = 0; i < n0; i++) {
      const [p, q] = [i, i + 1].map((j) => 0.24 + (j / n0) * (4.46 * k - 0.24));
      this.ink(b, i % 2 ? C.a : C.a2, v, { id: ids[i % 2] }).lathe([[1.02, p], [1.2, mix(p, q, 0.3)], [1.2, mix(p, q, 0.7)], [1.02, q]], 22, lie(-reach));
    }
    this.add((q) => {
      q.place([0, 0, 0]);
      const out = (o) => (x, y, z) => [o - z, y, 0.62 + x];
      this.ink(q, C.c, v).lathe([[0.42, 0.4], [0.42, reach + 5.6 * k]], 18, out(0));
      if (spot) this.ink(q, C.d, v, { s: 1 }).lathe([0, 14, 28, 42].map((a) => [Math.sin((a * Math.PI) / 180) * spot.r, spot.r * (1 - Math.cos((a * Math.PI) / 180))]).concat([[0.42, 0.62]]), 26, (x, y, z) => [-z, y, 0.62 + x * 0.6]);
      else this.ink(q, C.d, v, { s: 1 }).lathe([[0, 0], [head * 0.55, 0], [head * 0.62, 0.1], [head * 0.62, 0.42], [0.42, 0.5]], 26, (x, y, z) => [-z, y * 1.6, 0.62 + x]);
      for (let i = 0; i < 2; i++) this.ink(q, C.d, v).lathe([[0.42, 0], [0.52, 0.04], [0.52, 0.24], [0.42, 0.28]], 18, out(-1 - i * 0.55));
      q.free();
    }, (t) => ({ p: seatAt(...[0, 1].map((i) => n.q[i] + n.n[i] * stroke(this.rally(h), hits, t, { kick, pull }).x)), turn }));
    for (const y of [-1.3, 1.3]) bulb(this.set, b, [-reach - 0.6, y * k, 0.24], 0.17, { group: y > 0 ? 1 : 0 });
    b.free();
    return v;
  }
  // 大针：从画面外捅进来的长撞针。from 那一帧弹进场，几下打在不同地方就在两下之间挪过去
  needle(id, { k = 2.4, tip = INK.red, shaft = INK.cream, kick = 1.1, pull = 1.6, from, far = 14, dark, leave, turn, high = 0 } = {}) {
    const hits = this.hits(id);
    const v = this.glow(hits, { kick, pull, dark });
    const r = hits[0].r ?? 0.42;
    const face = turn === undefined ? Math.atan2(hits[0].n[1], hits[0].n[0]) : (turn * Math.PI) / 180;
    const d = [Math.cos(face), Math.sin(face)];
    const homes = hits.map((n) => this.rally(n).body(n).at);
    this.add((q) => {
      const lie = (o) => (x, y, z) => [r + o - z, y, 0.5 + high + x];
      const part = (ink, list, more) => this.ink(q, ink, v, more).lathe(list.map(([a, z]) => [a, z * k]), 24, lie(0));
      const [n, w] = [r * 1.02, 0.62 * k];
      this.ink(q, INK.cream, v, { s: 0.6 }).lathe([[0, 0], [r * 0.7, r * 0.3], [r, r], [n, 0.52 * k]], 24, lie(0));
      part(INK.blue, [[n, 0.5], [n + 0.13 * k, 0.52], [n + 0.13 * k, 0.72], [n, 0.74]]);
      part(tip, [[n, 0.72], [mix(n, w, 0.5), 0.95]], { s: 0.5 });
      part(INK.cream, [[mix(n, w, 0.5), 0.95], [mix(n, w, 0.8), 1.09]], { s: 0.5 });
      part(tip, [[mix(n, w, 0.8), 1.09], [w, 1.19], [w, 1.62]], { s: 0.5 });
      part(INK.blue, [[w, 1.6], [w + 0.1 * k, 1.62], [w + 0.1 * k, 1.9], [0.36 * k, 1.92]]);
      this.ink(q, shaft, v).lathe([[0.36 * k, 1.8 * k], [0.36 * k, 40]], 20, lie(0));
      for (let i = 0; i < 4; i++) this.ink(q, tip, v).lathe([[0.37 * k, 0], [0.46 * k, 0.05 * k], [0.46 * k, 0.24 * k], [0.37 * k, 0.29 * k]], 20, lie(-(2.2 + i * 0.5) * k));
    }, (t) => {
      let i = 0;
      while (i < hits.length - 1 && t > hits[i].at + 10) i++;
      const last = Math.max(i - 1, 0);
      const go = i ? smooth((t - hits[last].at - 10) / Math.max(4, hits[i].at - hits[last].at - 22)) : 1;
      const { x } = stroke(this.rally(hits[0]), hits, t, { kick, pull });
      const come = from === undefined ? 0 : -far * (1 - clamp((t - from) / 7.5)) ** 3; // 伸到位就停住，不冲过头
      const out = leave !== undefined && t > leave ? -far * clamp((t - leave) / 8) ** 2 : 0;
      return { p: [0, 1].map((j) => mix(homes[last][j], homes[i][j], go) + d[j] * (x + come + out)).concat(0), turn: face };
    });
    return v;
  }
  // 拨板。挨打的那一刻转到球路要的角度，平时垂着，打完再落回去
  bat(on, { rest = 32, over = 26, tall = 1.02, dark, z = 0, home } = {}) {
    const hits = this.hits(on);
    const { C } = this;
    const { x, y, hand } = this.rally(hits[0]).spots[on];
    const v = this.glow(hits, { dark });
    // 板身的朝向：受力方向转回九十度
    const face = (n) => Math.atan2(n.n[1], n.n[0]) - (hand * Math.PI) / 2;
    // home 是板身平着的时候朝哪边，不写就是普通的左板、右板
    const drop = (home === undefined ? (hand > 0 ? 0 : Math.PI) : (home * Math.PI) / 180) - (hand * rest * Math.PI) / 180;
    const way = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
    const lift = (over * Math.PI) / 180;
    const angle = (t) => {
      for (const n of hits) {
        const k = t - n.at;
        const hit = face(n);
        if (k < -5) break;
        if (k < 0) return way(drop, hit, ((k + 5) / 5) ** 2);
        // 往上挥，胶面最多挨着球，不抢到球前头去
        if (k < 9) return hit + hand * Math.min(lift * (1 - (1 - Math.min(k / 3, 1)) ** 2), swing(n, t));
        if (k < 22) return way(hit + hand * lift, drop, clamp((k - 9) / 9) ** 1.5);
      }
      return drop;
    };
    this.add((q) => {
      const loop = (R, r) => {
        const out = [];
        const a = Math.asin((R - r) / BAT.long);
        for (let i = 0; i <= 14; i++) out.push([Math.cos(Math.PI / 2 + a + ((Math.PI - 2 * a) * i) / 14) * R, Math.sin(Math.PI / 2 + a + ((Math.PI - 2 * a) * i) / 14) * R]);
        for (let i = 0; i <= 12; i++) out.push([BAT.long + Math.cos(-Math.PI / 2 - a + ((Math.PI + 2 * a) * i) / 12) * r, Math.sin(-Math.PI / 2 - a + ((Math.PI + 2 * a) * i) / 12) * r]);
        return out;
      };
      this.ink(q, C.d, v).prism(loop(BAT.root, BAT.tip), 0.3, tall - 0.2);
      this.ink(q, C.c, v).prism(loop(BAT.root - 0.18, BAT.tip - 0.17), 0.24, tall, { side: { ink: C.a } });
      this.ink(q, C.a, v, { s: 1 }).lathe([[0.56, tall], [0.56, tall + 0.2], [0.3, tall + 0.34], [0, tall + 0.34]], 20);
      this.ink(q, C.a, v).prism([[1.2, -0.16], [4.2, -0.1], [4.2, 0.1], [1.2, 0.16]], tall, tall + 0.03, { side: false });
    }, (t) => ({ p: [x, y, z], turn: angle(t) }));
    this.ink(this.ground(x), C.b).lathe([[1.25, 0], [1.25, 0.22], [0, 0.22]], 26, (a, b, h) => [x + a, y + b, z + h]);
    return v;
  }
  // 弹弓：两根柱子绷着胶带，胶带被球压凹，再连着里面的推臂一起鼓出去
  // tall 是柱子和顶板多高，low 是整只往台面里沉多少。镜头在弹弓背后的地方沉一点，压在胶带上的球才露得出来。
  // 沉下去的胶带碰的是球的下半截，要往前挪一点才正好挨着
  sling(id, { deep = 2.4, kick = 0.62, dark, open = false, tall = 1.15, low = 0 } = {}) {
    const hits = this.hits(id);
    const { C } = this;
    const n = hits[0];
    const { half } = this.rally(n).body(n);
    const spot = n.on ? this.rally(n).spots[n.on] : null;
    const turn = Math.atan2(n.n[1], n.n[0]);
    const [X, Y] = [[Math.cos(turn), Math.sin(turn), 0], [-Math.sin(turn), Math.cos(turn), 0]];
    // 胶带外皮离中线 0.17。中点在两根柱子正中
    const near = low ? 0.67 - Math.sqrt(0.67 ** 2 - low ** 2) : 0;
    const mid = spot ? [0, 1].map((i) => (spot.a[i] + spot.b[i]) / 2 + n.n[i] * spot.w) : [0, 1].map((i) => n.q[i] + Y[i] * (n.shift ?? 0) + X[i] * near);
    const v = this.glow(hits, { kick, dark });
    const b = this.set.at(mid[0], 1).place([...mid, -low], X, Y, [0, 0, 1], 1);
    const posts = [[-0.45, half], [-0.45, -half], [-0.45 - deep, 0]];
    for (const [x, y] of posts) {
      this.ink(b, C.c).lathe([[0.28, 0], [0.28, tall], [0, tall + 0.1]], 14, (p, q, z) => [x + p, y + q, z]);
      this.ink(b, C.d).lathe([[0.28, 0.3], [0.45, 0.36], [0.45, 0.66], [0.28, 0.72]], 16, (p, q, z) => [x + p, y + q, z]);
    }
    if (!open) {
      const inner = posts.map(([x, y]) => [x * 0.96 - 0.12, y * 0.93]);
      this.ink(b, C.a, v, { s: 0.7 }).prism([inner[0], inner[2], inner[1]], tall, tall + 0.17, { side: { ink: C.b } });
    }
    b.free();
    this.bands.push({ hits, mid, X, Y, half, deep, kick, v, posts, low });
    return v;
  }
  // 弹弓的胶带、跳板的弹簧每帧重画
  draw(b, t) {
    const { C } = this;
    for (const { hits, lie, base, kick, pull, v } of this.coils ?? []) {
      const { x } = stroke(this.rally(hits[0]), hits, t, { kick, pull });
      lie(b);
      const [turns, n] = [3.5, 42];
      this.ink(b, C.a, v, { id: 7, s: 0.5 }).tube(Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * turns * TAU; const r = 1.25 - 0.1 * Math.abs(i / n - 0.5); return [Math.cos(a) * r, Math.sin(a) * r, 0.2 + (i / n) * (base + x - 0.35)]; }), 0.22, 7);
      b.free();
    }
    for (const { hits, mid, X, Y, half, deep, kick, v, low } of this.bands) {
      const n = hits.find((q) => t < q.at + 22) ?? hits.at(-1); // 撞过的管到收回，之后看下一下
      const { x } = stroke(this.rally(n), hits, t, { kick, pull: 0 });
      // 球落在胶带的哪一处
      const y0 = clamp((n.q[0] - mid[0]) * Y[0] + (n.q[1] - mid[1]) * Y[1], -half * 0.8, half * 0.8);
      const at = (y) => { const w = clamp(y > y0 ? (half - y) / (half - y0) : (y + half) / (y0 + half)); return x * Math.sin((w * Math.PI) / 2); };
      b.place([...mid, -low], X, Y, [0, 0, 1], 1);
      const line = Array.from({ length: 17 }, (_, i) => { const y = mix(-half, half, i / 16); return [at(y) - 0.17, y, 0.5]; });
      this.ink(b, C.d, v, { id: 7, s: 0.5 }).tube([[-0.45 - deep - 0.2, -0.2, 0.5], [-0.5, -half - 0.3, 0.5], ...line, [-0.5, half + 0.3, 0.5], [-0.45 - deep - 0.2, 0.2, 0.5]], 0.17, 8);
      // 推臂
      this.ink(b, C.c, v, { id: 8 }).box(-1.1 + Math.min(x, 0) * 0.4, y0 - 0.34, 0.3, -0.36 + Math.max(x, at(y0) * 0.9), y0 + 0.34, 0.72, { side: { ink: C.c } });
      b.free();
    }
  }
}
// 顶上来：十四帧到位，冲过一点再坐稳
export const grow = (k) => {
  if (k <= 0) return 0;
  const x = Math.min(k / 12, 1);
  return k < 12 ? 1.08 * (1 - (1 - x) ** 3) : 1 + 0.08 * Math.cos((k - 12) * 0.4) * Math.exp(-(k - 12) / 6);
};
// 球走过的直线一直留在台面上，一段段连成图形
export function trace(b, play, t, { wide = 0.17, color = INK.cream, lift = 0.02, since = play.from } = {}) {
  if (t <= since) return;
  const pts = play.nodes.filter((n) => n.at >= since && n.at < t).map((n) => n.p).concat([play.spot(t)]);
  b.free().set({ ...FIXED, ink: color, id: 13, cls: CLS.BURST, s: 1 });
  for (let i = 0; i < pts.length - 1; i++) {
    const [p, q] = [pts[i], pts[i + 1]];
    const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (d < 0.05) continue;
    const [x, y] = [((q[0] - p[0]) / d) * wide, ((q[1] - p[1]) / d) * wide];
    b.quad([p[0] - x + y, p[1] - y - x, lift], [q[0] + x + y, q[1] + y - x, lift], [q[0] + x - y, q[1] + y + x, lift], [p[0] - x - y, p[1] - y + x, lift]);
  }
}
// 球身后的拖尾，只在球跑得快的时候才有。贴着台面，越往后越窄
export function wake(b, play, t, { len = 9, wide = 0.4, slow = 0.3, fast = 0.7, inks = [INK.cream, INK.yellow], lift = 0.03, id = 9 } = {}) {
  const r = play.pick ? play.pick(t) : play;
  const pts = [];
  for (let k = 0; k <= len * 2; k++) {
    const u = t - k / 2;
    if (u < r.from) break;
    pts.push([...r.spot(u), r.up === undefined ? 0 : r.deep(u)]);
  }
  const n = pts.length - 1;
  if (n < 2) return;
  b.free();
  for (let i = 0; i < n; i++) {
    const [p, q] = [pts[i], pts[i + 1]];
    const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (d < 1e-4) continue;
    const go = clamp((d * 2 - slow) / (fast - slow));
    if (go <= 0) continue;
    // 每个点取前后两点的方向，相邻两节共用同一条边。急转弯的地方断开
    const side = (j) => {
      const at = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
      const own = at(p, q);
      const [a, b] = [pts[Math.max(j - 1, 0)], pts[Math.min(j + 1, n)]];
      const both = at(a, b);
      const [x, y] = own[0] * both[0] + own[1] * both[1] > 0.9 ? both : own;
      return [-y, x];
    };
    const w = (j) => wide * go * (1 - j / (n + 1)) ** 0.8;
    const P = (o, j, e) => { const [sx, sy] = side(j); return r.up === undefined ? [o[0] + sx * e * w(j), o[1] + sy * e * w(j), lift + o[2] * 0.96] : [o[0] + sx * e * w(j), r.up + 0.3 + o[3], o[1] + sy * e * w(j)]; };
    b.set({ ...FIXED, ink: i / n < 0.45 ? inks[0] : inks[1], id, cls: CLS.BURST, s: 0.9 });
    b.quad(P(q, i + 1, 1), P(q, i + 1, -1), P(p, i, -1), P(p, i, 1));
  }
}
// 球不在一个平面里跑的时候用的拖尾：where(t) 给出球心，带子朝着镜头
export function trail(b, where, t, eye, { len = 9, wide = 0.4, slow = 0.3, fast = 0.7, inks = [INK.cream, INK.yellow], id = 9 } = {}) {
  const pts = Array.from({ length: len * 2 + 1 }, (_, k) => where(t - k / 2));
  const n = pts.length - 1;
  const turn = (a, c) => new THREE.Vector3(...a.map((v, i) => v - c[i]));
  // 每一点上带子往哪边撑开
  const side = pts.map((p, i) => turn(pts[Math.max(i - 1, 0)], pts[Math.min(i + 1, n)]).cross(turn(p, eye)).normalize());
  b.free();
  for (let i = 0; i < n; i++) {
    const [p, q] = [pts[i], pts[i + 1]];
    const go = clamp((turn(p, q).length() * 2 - slow) / (fast - slow));
    if (go <= 0 || side[i].dot(side[i + 1]) < 0.5) continue;
    const P = (o, j, e) => { const back = turn(o, eye).normalize(); const w = wide * go * (1 - j / (n + 1)) ** 0.8 * e; return o.map((v, k) => v + side[j].getComponent(k) * w + back.getComponent(k) * 0.55); };
    b.set({ ...FIXED, ink: i / n < 0.45 ? inks[0] : inks[1], id, cls: CLS.BURST, s: 0.9 });
    b.quad(P(q, i + 1, 1), P(q, i + 1, -1), P(p, i, -1), P(p, i, 1));
  }
}
