// 主歌一。同一张台面放大 ZOOM 倍。球被轨边的踢板一下下抽到岔口，侧针砸进弹射区连撞，音箱把它轰回来，坡道通了又被挡针打回拨板，
// 险些漏进缺口，救回来再打上坡道。机位尽量不动，让球自己从画面这头跑到那头。每下重音，整张台面的颜色从撞点荡开换一套。
import { World, aimAt, seen } from '../world.js';
import { Kicks } from '../kicks.js';
import { washes } from './room.js';
import { thunder } from './thunder.js';
import { flow, lerp, match, pan, ride, settle, shed, slide, soft, still, turn } from '../cams.js';
import { CLS } from '../geom.js';
import { INK, bulb } from '../kit.js';
import { LAYER } from '../art.js';
import { PAL, RAYS } from './zones.js';
import { FIELD, TRACK, ZOOM, orbit } from '../plan.js';
import { plays } from '../plays.js';
import { Rails, V, gears, lamplight, playfield, trail } from '../playfield.js';
import { clamp, mix, smooth } from '../timeline.js';

const { cream, tint, blue, deep, black, red, yellow } = INK;
export const RAIL = new Rails(ZOOM);
export const yardBall = (score, t) => RAIL.ball(plays(score).yard, t);
const O = [0, 0, 0, 0];
// 总平面上的一点换成场景坐标，z 仍按真球径量
export const at = (x, y, z = 0) => [x * ZOOM, y * ZOOM, z];

// 轨边的踢板，抽在球当时所在的那条轨上
let kicks;
const kickers = (score) => (kicks ??= (() => {
  const { route, paddles } = plays(score).yard;
  return new Kicks(paddles.map(([f], i) => {
    const b = route.at(f);
    return { at: f, s: b.s, v: b.side, side: Math.sign(b.side), map: (s, v, z) => b.lane.map(s, v, z) };
  }), { first: V.KICK, slots: 8, bent: true });
})());

// ── 布景 ──────────────────────────────────────────
function build(set, score) {
  playfield(set, { zoom: ZOOM, C: PAL.yard, city: false });
  kickers(score).build(set, (s, o) => set.at(o[0], 0));
  const [W, H] = [FIELD.w * ZOOM, FIELD.h * ZOOM];
  const edge = 9; // 台面到机台内壁的距离
  const free = (x, side = 0) => set.at(x, side).free();
  // 台面外沿的木框和落边
  for (const [x0, y0, x1, y1] of [[-3, -1.2, W + 3, 0], [-3, H, W + 3, H + 1.2], [-3, 0, 0, H], [W, 0, W + 3, H]]) for (let x = x0; x < x1; x += 16) {
    free(x).set({ ink: red, id: 5, cls: CLS.SET, s: 0, n: 0.6, fx: O, hub: O }).box(x, y0, -0.5, Math.min(x + 16, x1), y1, 0.22, { side: { ink: red }, top: { ink: red } });
  }
  // 框外一圈低一截的台面和四面内壁，内壁贴侧板画
  {
    const b = free(W / 2);
    b.set({ ink: blue, id: 6, cls: CLS.SET, s: 0, n: 0, fx: O, hub: O });
    b.quad([-edge - 40, -edge - 2, -0.6], [W + edge + 2, -edge - 2, -0.6], [W + edge + 2, H + edge + 2, -0.6], [-edge - 40, H + edge + 2, -0.6]);
  }
  const wall = ([x0, y0], [x1, y1], h, u0) => {
    const l = Math.hypot(x1 - x0, y1 - y0);
    const n = [(y1 - y0) / l, (x0 - x1) / l, 0];
    for (let s = 0; s < l; s += 8) {
      const e = Math.min(s + 8, l);
      const P = (k, z) => [mix(x0, x1, k / l), mix(y0, y1, k / l), z];
      const b = free(P(s, 0)[0]);
      const [a, c, v] = [u0 + s / 44, u0 + e / 44, (h * 16) / 9 / 44];
      b.set({ ink: blue, id: 7, cls: CLS.SKIN, s: 0, n: LAYER.panel, fx: O, hub: O });
      b.tri(P(s, -1), P(e, -1), P(e, h), n, n, n, [a, 0], [c, 0], [c, v]);
      b.tri(P(s, -1), P(e, h), P(s, h), n, n, n, [a, 0], [c, v], [a, v]);
      b.set({ ink: cream, id: 8, cls: CLS.SET, s: 0, n: 0 });
      const I = (k, z) => { const p = P(k, z); return [p[0] + n[0] * 0.4, p[1] + n[1] * 0.4, z]; };
      b.quad(I(s, h - 0.7), I(e, h - 0.7), I(e, h), I(s, h));
      b.quad(I(s, h), I(e, h), P(e, h), P(s, h));
    }
    for (let s = 3; s < l; s += 5.5) {
      const p = [mix(x0, x1, s / l) + n[0] * 0.6, mix(y0, y1, s / l) + n[1] * 0.6];
      const b = free(p[0]);
      b.at = { s: p[0], side: 0 };
      bulb(set, b, [p[0], p[1], h - 1.9], 0.34, { kind: 'wall', group: Math.round(s / 5.5) % 2, bare: true });
    }
  };
  const [xa, xb, ya, yb] = [-edge - 30, W + edge, -edge, H + edge];
  wall([xb, ya], [xb, yb], 24.7, 0.3);
  wall([xb, yb], [xa, yb], 24.7, 0);
  wall([xa, ya], [xb, ya], 24.7, 0.5);
  wall([xa, yb], [xa, ya], 24.7, 0.2);
}

// ── 灯和颜色 ──────────────────────────────────────
// 灯排逐段引路：每记重音，前面一段灯点亮，亮到球下一记重音要到的地方再往前一截
let lead;
const guide = (score) => (lead ??= (() => {
  const { slot, orbit: o } = RAIL.lanes;
  const from = o.near(...at(18, 3.2));
  const way = (s) => (s >= 1000 - 100 ? slot.length + s - 1000 - from : s); // 两条轨接成一条路
  const beats = [...score.low, ...score.snap].map((a) => a.f).filter((f) => f >= 3890 && f <= 4300).sort((a, b) => a - b);
  const reach = beats.map((f, i) => [f, way(yardBall(score, Math.min(4282, beats[i + 1] ?? f)).s) + 15]);
  return { way, at: (t) => reach.reduce((m, [f, u]) => (f <= t ? Math.max(m, mix(m, u, Math.min(1, (t - f + 1) / 4))) : m), 24) };
})());
const PHRASE = { C01: 3891, C02: 4256, C03: 4688, C04: 5119, C05: 5551 };

// 台面的几套颜色，[底, 花]。每下重音换到下一套
const NIGHT = [blue, yellow];
const DUSK = [deep, cream];
const DAY = [cream, blue];
const SUN = [yellow, blue];
const HOT = [red, cream];
const NEG = [blue, cream];
const FLIPS = [
  [3891, NIGHT], [3958, DUSK], [4012, NIGHT], [4067, DUSK], [4121, NIGHT], [4174, DUSK], [4228, NIGHT],
  [4256, DAY], [4283, SUN], [4336, DAY], [4390, SUN], [4444, HOT], [4498, DAY], [4553, SUN], [4607, NEG], [4660, SUN],
  [4688, HOT], [4714, DAY], [4768, SUN], [4822, DAY], [4876, HOT], [4930, DAY], [4984, NEG], [5039, SUN], [5092, DAY],
  [5119, DUSK], [5146, NIGHT], [5199, DUSK], [5254, NIGHT], [5308, DUSK], [5361, NIGHT], [5416, DUSK], [5470, NIGHT], [5524, DUSK],
  [5551, SUN], [5578, HOT], [5632, SUN], [5739, DAY],
];

export const yard = (film) => {
  const { score } = film;
  const play = plays(score).yard;
  const K = kickers(score);
  const BIG = { 4283: 'big', 4714: 'big', 5146: 'big', 5578: 'big' };
  const HARD = new Set([4336, 4390, 4444, 4498, 4553, 4607, 4660, 4768, 4822, 4876, 4930, 4984, 5039, 5092, 5199, 5254, 5308, 5361, 5524]);
  // 颜色从撞点荡开。没有球撞的那几下，从机关或者画面正中荡
  const from = { 4256: at(26.8, 18.2), 4688: at(14.3, 11.8), 5119: at(16.9, 8), 5551: at(16.9, 8), 5632: at(20, 8) };
  const spot = (f) => from[f] ?? yardBall(score, f).p;
  const wash = washes(FLIPS.map(([f]) => ({ at: f, p: spot(f) })), [FLIPS[0][1], ...FLIPS.map(([, c]) => c)].map(([a, b]) => [a, b, cream]), 2.6);
  return new World(film, {
    track: RAIL, seed: 33, half: TRACK.half * ZOOM, build: (set) => build(set, score), key: [-0.52, -0.3, 0.8],
    hits: [
      ...K.hits(Object.fromEntries(play.paddles.map(([f]) => [f, 'mid']))),
      // 自然回弹不爆花，免得和重音抢
      ...play.met.filter((m) => !play.hits.find(([f]) => f === m.at)[2] && m.what !== '拨板导轨')
        .map((m) => ({ at: m.at, level: BIG[m.at] ?? (HARD.has(m.at) ? 'mid' : 'low'), stay: m.at !== 5308, push: [...m.normal, 0], p: m.p, size: BIG[m.at] ? 3.6 : HARD.has(m.at) ? 2.8 : 2 })),
    ].sort((a, b) => a.at - b.at),
    vars: (t) => K.vars(t, gears(play, t, { score })),
    // 球在开放区里走过的路留一道深蓝的印子，拐过几次弯一眼看得出来
    sparks: (b, t) => { const on = smooth((t - 4283) / 12) * (1 - smooth((t - 5600) / 12)); const line = t > PHRASE.C04 && t < PHRASE.C05 ? cream : deep; if (on > 0.05) trail(b, play, t, 9 * on, 0.26, { inks: [line, line], cls: CLS.SET, last: 80 }); },
    light: (t, l, c) => {
      if (l.kind === 'rail' && t < PHRASE.C02 + 27) {
        const g = guide(score);
        const [u, b] = [g.way(l.s), g.way(c.ball.s)];
        if (l.s >= 1900) return 0.12;
        if (u < b) return Math.max(0.2, 1 - (b - u) / 16);
        return u < g.at(t) ? 1.05 - 0.02 * (u - b) : 0.08;
      }
      const v = lamplight(play, t, l, c);
      const dim = 1 - 0.65 * (smooth((t - PHRASE.C04) / 6) - smooth((t - PHRASE.C05) / 6));
      if (l.kind === 'rail') return 0.3 * dim;
      if (v !== undefined) return ['path', 'drain', 'pop', 'count'].includes(l.kind) ? v : v * dim;
      return dim * ((c.snaps + (l.group ?? 0)) % 2 ? 0.5 + 0.55 * Math.exp(-c.sSnap / 9) : 0.24);
    },
    look: {
      mono: true, paint: true, sunk: true, margin: -9, floor: [2, 7, 0.7, 0], edge: 1, ground: 0, streak: 0.8, rush: 0, ...wash,
      // 每句的头一下，整张台面的明暗跟着翻
      level: (t) => {
        const [, k, hard] = score.beat(score.low, t);
        const hit = hard * Math.min(1, k / 2) * Math.exp(-Math.max(0, k - 2) / 9);
        const base = t < PHRASE.C02 ? 0.62 : t < PHRASE.C04 ? 0.9 : mix(0.9, 0.58, smooth((t - PHRASE.C04) / 6)) + 0.34 * smooth((t - PHRASE.C05) / 6);
        return Math.min(1, base + 0.2 * hit);
      },
      sky: (t) => (t < PHRASE.C02 ? { top: deep, low: blue, horizon: 0.3 } : t < PHRASE.C04 ? { top: tint, low: cream, rays: RAYS(26), horizon: 0.35 } : { top: deep, low: blue, horizon: 0.3 }),
    },
  });
};

// ── 机位 ──────────────────────────────────────────
const CUT = { lane: 3891, bend: 4067, fork: 4256, wheel: 4444, cone: 4634, bird: 4768, gate: 5066, drain: 5281, shoot: 5443, out: 5794 };
let cams;
const CAM = (score) => (cams ??= (() => {
  const ball = (t) => yardBall(score, t).p;
  // 接在 prev 后面的定镜：刀口那一帧，球落在同一处
  const after = (prev, t, eye, fov) => match(prev, ball(t), eye, fov);
  // 斜着往下看弹射区：外轨和侧针在顶上，两根升降柱和胶圈桩围成一圈，裙板在脚下
  const fork = still(at(27.0, 2.6, 23), at(27.0, 13.6, 0), 21.6);
  // 坡道比台面高出一截，要看得见球打在裙板上，镜头悬在弹射区正上方往下看，上下两头的柱子和裙板都在画面里
  // 球冲到顶上那几根柱子时跟着挪一点点
  const pit = (t) => { const d = 0.3 * (soft(ball, Math.min(t, CUT.wheel), 24)[1] / ZOOM - 11.7); return still(at(26.7, 11.2 + d, 19.7), at(26.7, 11.65 + d, 0), 43.4); };
  // 正上方再歪一点，左边的升降柱到右边的计分轮都在画面里
  const wheel = still(at(24.4, 10.7, 25), at(24.4, 11.1, 0), 35.5, -0.12);
  // 站在坡道口，一头是音箱，一头是计分轮
  const [cone, bell] = [[15.0, 11.7, 1.6, 46], [28.0, 10.9, 0.8, 27]].map(([x, y, z, fov]) => still(at(17.2, 8.5, 5), at(x, y, z), fov));
  // 两块拨板、中间的缺口、坡道口和挡针都在画面里
  const gate = still(at(1.1, 6.9, 20), at(12.5, 7.1, 0), 22);
  // 从缺口里往外看，球要是漏下来就砸在镜头上
  const drain = after(gate, CUT.drain, at(6.0, 7.0, 4.6), 36.4);
  // 球从左尖弹到右尖，镜头跟着升上来，越过抬着的左拨板看它落稳
  const above = still(at(5.4, 4.8, 13), at(11.2, 8, 0), 32);
  // 站在台面右侧，左拨板在画面左边，坡道口在右边，球停在拨板靠镜头这一侧
  const shoot = still(at(15.4, -0.4, 11), at(13.1, 9.1, 0), 25);
  // 侧面看坡道。球翻过坡顶，镜头再起步跟着它往前走
  const [climb, away] = [25.9, 32.6].map((x) => still(at(x, -0.2, 12), at(x, 8, 3), 37));
  return { score, ball, fork, pit, wheel, cone, bell, gate, drain, above, shoot, climb, away };
})());
const VIEW = {
  // 台面外侧看外轨。镜头匀匀地往前挪，只有球的一半快，球挨一下就在画面里往前猛冲一截，再慢下来等下一下
  lane: (t, b, c) => settle(aimAt(lane(CUT.lane).eye, c.ball(CUT.lane), thunder.rooms().at(-1).exit, 44), lane(t), b.p, smooth((t - CUT.lane) / 30)),
  // 站在机头弯里侧转着看它绕过去。镜头对着前后匀开的那条线，先等在前面，再落到后面
  bend(t, b, c) {
    const eye = at(31.2, 10.6, 9.5);
    const aim = soft(c.ball, t + flow(t, [[CUT.bend, 26], [4150, 4], [4256, -8]])[0], 26);
    const cam = aimAt(eye, aim, [0.5, 0.56], 41.2);
    return settle(match(lane(CUT.bend), b.p, eye, 44), cam, b.p, smooth((t - CUT.bend) / 26));
  },
  // 外轨上的球从右边进来，侧针砸下来以后镜头才往下挪，看它在一圈柱子里连撞
  fork: (t, b, c) => settle(match(VIEW.bend(CUT.fork, { p: c.ball(CUT.fork) }, c), c.ball(CUT.fork), c.fork.eye, 21.6), turn(c.fork, c.pit(t), smooth((t - 4285) / 24)), b.p, smooth((t - CUT.fork) / 18)),
  wheel: (t, b, c) => join(c.wheel, b.p, seen(c.pit(CUT.wheel), b.p), (t - CUT.wheel) / 22),
  // 球从远处滚过来，擦着镜头冲向音箱。镜头跟着甩过去停住，纸盆往里吸，球挨一下弹走，镜头再甩回去看它撞响计分轮
  cone(t, b, c) {
    if (t < 4706) return ride(t, [4662, 4704], (k) => settle(match(c.wheel, c.ball(CUT.cone), c.cone.eye, 30), c.bell, c.ball(k), smooth((k - CUT.cone) / 20)), () => c.cone, c.ball, { via: [[4686, 0.76, 0.72]] });
    // 纸盆顶出去以前就起步，半路上放宽一点，球从镜头跟前掠过也不出画
    const k = clamp((t - 4708) / 40);
    const cam = turn(c.cone, c.bell, smooth(k ** 0.8));
    return { ...cam, fov: cam.fov + 14 * Math.sin(Math.PI * k) ** 2 };
  },
  // 正上方，跟后面的俯瞰同一个朝向，球自己从右打到左、再被弹回右边
  bird: (t, b, c) => bird(t, b, c),
  gate: (t, b, c) => settle(match(bird(CUT.gate, { p: c.ball(CUT.gate) }, c), c.ball(CUT.gate), c.gate.eye, 21), c.gate, b.p, smooth((t - CUT.gate) / 24)),
  drain: (t, b, c) => settle(c.drain, c.above, b.p, smooth((t - 5330) / 40)),
  // 球打出去的那一刻镜头也放开，跟着往坡道那边挪，挪到坡顶对面停住，看它一点点慢下来
  shoot(t, b, c) {
    if (t < 5576) return settle(match(c.above, b.p, c.shoot.eye, 25), c.shoot, b.p, smooth((t - CUT.shoot) / 24));
    return t < 5736 ? settle(c.shoot, c.climb, b.p, smooth((t - 5576) / 112)) : settle(c.climb, c.away, b.p, smooth((t - 5736) / 58));
  },
};
function lane(t) {
  const k = (t - 3891) / (CUT.bend - 3891);
  const x = mix(18, 56, k);
  return still([x, -9, mix(6.4, 7.6, k)], [x + 2.5, 6, 0.6], 44);
}
function bird(t, b, c) {
  // 压低了用广角看，镜头只跟球一小截
  const cam = (f) => {
    const x = mix(24.6, soft(c.ball, Math.min(f, 4984), 20)[0] / ZOOM, 0.36);
    const [k1] = pan(f, [[4980, 0], [5046, 1]]);
    return still(at(mix(x, 13.6, k1), mix(8.9, 7.4, k1), mix(11.5, 19, k1)), at(mix(x, 13.4, k1), mix(11.0, 8.2, k1), 0), mix(60, 44, k1));
  };
  const p = c.ball(CUT.bird);
  return shed(cam(t), () => [cam(CUT.bird), p], seen(c.bell, p), (t - CUT.bird) / 30);
}
// 俯视的镜头接刀：刀口上球留在原处 xy，镜头再平移到位
function join(cam, p, xy, k) {
  return k < 1 ? slide(cam, p, lerp(xy, seen(cam, p), smooth(k))) : cam;
}
export const YARD_CUTS = ['lane', 'bend', 'fork', 'wheel', 'cone', 'bird', 'gate', 'drain', 'shoot'].map((k) => [CUT[k], k]);
export const yardShot = (score, view) => ({ set: 'yard', right: true, ball: (t) => yardBall(score, t), view: (t) => VIEW[view](t, yardBall(score, t), CAM(score)) });
// 最后一帧球在画面哪里，给下一场接
export const yardEnd = (score) => { const b = yardBall(score, CUT.out); return seen(VIEW.shoot(CUT.out, b, CAM(score)), b.p); };
