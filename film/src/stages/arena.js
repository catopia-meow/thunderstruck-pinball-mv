// 点名段借用的老看台：红轨绕场一圈，满场灯。看台正戏在 bowl.js 和 volley.js。
import { World } from '../world.js';
import { Track } from '../track.js';
import { CLS, FX } from '../geom.js';
import { INK, PART, rail } from '../kit.js';
import { PAL } from './zones.js';
import { DEEP, ROWS, TALL, crowdOf, stand, truss } from './crowd.js';

const { cream, blue, black, red, yellow } = INK;
const TAU = Math.PI * 2;

const RAD = 46; // 红轨绕场的半径
const RIM = 54; // 看台前沿的半径
const LAP = TAU * RAD;
const RING = (() => {
  const k = [[-14, 0, 30], [6, 0, 30], [22, 0, 0], [31, 0, 0], [31 + 25, -96, 0]];
  const s = 56;
  k.push([s + LAP * 2, -96 - 720, 0]);
  return new Track(k, { at: [0, 0, 0], even: true });
})();
{
  const o = RING.at(0).p;
  for (const p of RING.pts) for (let i = 0; i < 3; i++) p[i] -= o[i];
}
const HIGH = RING.at(100).p[2];
// 绕场那一圈的圆心和看台圆心对齐
const MID = (() => {
  const f = RING.at(56 + LAP / 2);
  return [f.p[0] - f.L[0] * RAD, f.p[1] - f.L[1] * RAD];
})();
const angle = (p) => Math.atan2(p[1] - MID[1], p[0] - MID[0]);
// 灯画贴在正对出口的那一面
const FACE = angle([400, 0]);
const BASE = HIGH - 2.4; // 前排的脚和红轨差不多高
const RING_P = (s, q, z) => {
  const a = FACE - s / RAD;
  const r = RIM + q;
  return [MID[0] + Math.cos(a) * r, MID[1] + Math.sin(a) * r, z];
};
const HALF = 0.44; // 灯画占的半张角
const inPicture = (s) => Math.abs(Math.atan2(Math.sin(s / RAD), Math.cos(s / RAD))) < HALF + 0.03;

function buildRing(set, film) {
  const lamps = [];
  rail(set, { from: -10, to: 56 + LAP - 0.2, guard: 0.3, under: 1 });
  stand(set, RING_P, { from: -LAP / 2, to: LAP / 2, lamps, skip: inPicture, seed: 17, gap: 0.92, step: 3.6, boards: LAP / 32, base: BASE });
  // 灯画：一百二十列、五十四行
  const [nx, ny] = [128, 58];
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const [x, y] = [(i + 0.5) / nx, (j + 0.5) / ny];
    const s = (x * 2 - 1) * HALF * RAD;
    const [v, hue] = film.shapes.map(x, 1 - y);
    lamps.push([...RING_P(s, 1 + y * (ROWS * DEEP - 1), BASE + 1.3 + y * ROWS * TALL), s, ((i * 7 + j * 13) % 29) / 29, v, 1, hue]);
  }
  // 舞台：棋盘地板，正中掀开一个 14 D 的口子
  const cut = 7;
  {
    const b = set.at(0, 0).free();
    const n = [0, 0, 1];
    b.set({ ink: blue, id: 1, cls: CLS.GROUND, s: 0, n: 0, fx: [0, 0, 0, 0], hub: [0, 0, 0, 0] });
    const g = 7;
    for (let x = -6; x < 7; x++) for (let y = -6; y < 7; y++) {
      if (Math.hypot(x, y) > 5.6 || (Math.abs(x) < 1 && Math.abs(y) < 1)) continue;
      const [x0, y0, x1, y1] = [(x - 0.5) * 2 * g, (y - 0.5) * 2 * g, (x + 0.5) * 2 * g, (y + 0.5) * 2 * g];
      const c = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
      const w = c.map(([p, q]) => [p, q, 0]);
      const t = c.map(([p, q]) => [p + 700, q + 700]);
      b.tri(w[0], w[1], w[2], n, n, n, t[0], t[1], t[2]);
      b.tri(w[0], w[2], w[3], n, n, n, t[0], t[2], t[3]);
    }
    b.set({ ink: black, id: set.id(), cls: CLS.SET }).lathe([[80, -4], [RIM + 1, -4]], 60);
    b.set({ ink: red, id: set.id() }).lathe([[80, -4.2], [79, -4.2]], 40);
    // 口子四边
    b.set({ ink: yellow, id: set.id(), n: 1 });
    for (const [x0, y0, x1, y1] of [[-cut - 0.5, -cut - 0.5, cut + 0.5, -cut], [-cut - 0.5, cut, cut + 0.5, cut + 0.5], [-cut - 0.5, -cut, -cut, cut], [cut, -cut, cut + 0.5, cut]]) b.box(x0, y0, -0.8, x1, y1, 0.12, { side: { ink: red } });
  }
  // 两扇活板往两边掀开
  for (const e of [1, -1]) {
    const b = set.at(0, 0);
    b.place([0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]);
    const act = { fx: [FX.SWING, e > 0 ? 3 : 4, 1, 0], hub: [0, e * cut, 0, 0] };
    b.set({ ink: cream, id: set.id(), cls: CLS.SET, s: 0, n: 1, ...act }).box(-cut, e > 0 ? 0 : -cut, 0, cut, e > 0 ? cut : 0, 0.35, { bottom: true, side: { ink: red } });
    for (const [r0, r1, z] of [[3.6, 4.8, -0.04], [1.2, 2.4, -0.04], [3.6, 4.8, 0.39], [1.2, 2.4, 0.39]]) {
      b.set({ ink: red, id: set.id() });
      for (let k = 0; k < 20; k++) {
        const [p, q] = [(k / 20) * Math.PI * e, ((k + 1) / 20) * Math.PI * e];
        const P = (a, r) => [Math.cos(a) * r, Math.sin(a) * r, z];
        b.quad(P(p, r0), P(q, r0), P(q, r1), P(p, r1));
      }
    }
    b.free();
  }
  // 轨道两侧的铁罐灯座
  for (let i = 5; i * 12 < 56 + LAP; i++) for (const v of [-13, 5.4]) {
    const p = RING.map(i * 12, v, -HIGH);
    const b = set.at(i * 12, 0).free();
    b.set({ ink: black, id: set.id(), cls: CLS.SET, s: 0, n: 0, fx: [0, 0, 0, 0], hub: [0, 0, 0, 0] }).lathe([[1.7, 0], [1.7, 0.9], [2, 1], [2, 1.5]], 16, (x, y, z) => [p[0] + x, p[1] + y, z]);
    b.set({ ink: yellow, id: set.id(), n: 1 }).lathe([[2, 1.5], [1.5, 1.5]], 16, (x, y, z) => [p[0] + x, p[1] + y, z]);
  }
  // 轨道下的立柱，两边的喇叭塔
  for (let s = 9; s < 56 + LAP; s += 7.3) {
    const f = RING.at(s);
    if (f.p[2] < 1.6) continue;
    const b = set.at(s, 0).free();
    b.set({ ink: cream, id: set.id(), cls: CLS.SET, s: 0, n: 0, fx: [0, 0, 0, 0] });
    for (const v of [1.1, -1.1]) b.tube([RING.map(s, v, -1), [...RING.map(s, v * 1.7, 0).slice(0, 2), Math.hypot(...f.p.slice(0, 2)) > 78 ? -4 : 0]], 0.2, 6);
  }
  const pa = (x, y, turn, k = 1.5) => {
    const b = set.at(x + 3000, 1);
    b.place([x, y, 0], [Math.cos(turn), Math.sin(turn), 0], [-Math.sin(turn), Math.cos(turn), 0], [0, 0, 1], k);
    b.at = { s: 0, side: 1 };
    PART.speaker(set, b, PAL.neon, true);
  };
  pa(15, 13, 0.3, 1.2);
  pa(13, -14, Math.PI - 0.3, 1.2);
  // 舞台中央背靠背四座喇叭塔，从哪一面看都是正脸
  const [cx, cy] = [MID[0] - 15, MID[1] - 6];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.5;
    pa(cx + Math.cos(a) * 1.5, cy + Math.sin(a) * 1.5, a - Math.PI / 2, 1.5);
  }
  // 屋顶灯架
  const top = 40;
  for (let i = 0; i < 12; i++) {
    const [p, q] = [(i / 12) * TAU, ((i + 1) / 12) * TAU];
    const at = (a, r, z) => [MID[0] + Math.cos(a) * r, MID[1] + Math.sin(a) * r, z];
    truss(set, at(p, 58, top - 4), at(q, 58, top - 4), { hang: 6 });
    if (i % 2 === 0) truss(set, at(p, 58, top - 4), at(p, 14, top + 3), { hang: 7 });
  }
  set.crowd = lamps;
}

const roof = (t, l, c) => {
  if (l.kind === 'rail') {
    const d = l.s - c.ball.s;
    const run = (((l.i - Math.floor(t / 2)) % 4) + 4) % 4;
    return d > -2 && d < 26 ? (1 - Math.max(0, d) / 28) * [1.1, 0.75, 0.5, 0.35][run] : 0.1;
  }
  return (c.snaps + (l.group ?? 0)) % 2 ? 0.55 + 0.55 * Math.exp(-c.sSnap / 9) : 0.28 + 0.3 * Math.exp(-c.sLow / 8);
};

export const arena = (film) => new World(film, crowdOf({
  track: RING, seed: 101, half: 1.5, build: buildRing, light: roof,
  // 舞台正中那两扇活板一直敞着
  vars: () => { const v = Array.from({ length: 6 }, () => [0, 1, 0]); v[3] = [-2.3, 1, 0]; v[4] = [2.3, 1, 0]; return v; },
  look: {
    level: (t) => {
      const [, q, hard] = film.score.beat(film.score.low, t);
      return Math.min(1, 0.6 + 0.24 * hard * Math.min(1, q / 3) * Math.exp(-Math.max(0, q - 3) / 9));
    },
    floor: [3, 7, 0, 0.5], tints: [blue, cream, red], margin: 0, ground: 0,
    sky: { top: black, low: [1, 0, 0, 0.35], horizon: 0.55 }, rush: 0.05, streak: 0.8,
  },
  pose(w, t, _, ball) {
    const c = w.crowd.uniforms;
    c.uLap.value = LAP;
    const s = (FACE - angle(ball.p)) * RAD;
    // 灯浪跑在球前面一点
    const lows = film.score.beat(film.score.low, t);
    c.uCrowd.value.set(s + 9, 16, 0.42 + 0.14 * Math.exp(-lows[1] / 9), 0.95);
    c.uSides.value.set(1, 1);
  },
}));
// 跟在主球后面的两颗，亮度低一档
export const follow = (track, s, late = 0) => [[3.4, 1], [6.3, 2]].map(([d, skin]) => ({ p: track.map(s - d - late, skin === 1 ? 0.35 : -0.35, 0.5), skin, lead: 0, light: 0.72 }));
