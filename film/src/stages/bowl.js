// 球场。球顶穿舞台地板，从正上方看下去是一张平平的靶纸。球每落一下，外面几圈就升高一层，
// 镜头压低以后才看出来，靶纸原来是坐满人的看台。靶心是一面鼓，两边半坡各架一把会转向的弹弓，球在当中对打。
// 最后被鼓打上天，掉进人堆里，让观众一只只手拍着走。
import * as THREE from 'three';
import { CLS, rng } from '../geom.js';
import { INK } from '../kit.js';
import { Rally, stroke } from '../rally.js';
import { PAL, RAYS } from './zones.js';
import { Crowd, fan } from './crowd.js';
import { volley } from './volley.js';
import { barrel, towerExit } from './tower.js';
import { dock, glide, lens, pitched, room, strikes, suite, washes } from './room.js';
import { clamp, mix, smooth } from '../timeline.js';

const { cream, tint, blue, deep, black, red, rust, yellow, orange } = INK;
const O = [0, 0, 0, 0];
const rad = (d) => (d * Math.PI) / 180;
const face = (b, P, n, uv = []) => { b.tri(P[0], P[1], P[2], n, n, n, uv[0], uv[1], uv[2]); b.tri(P[0], P[2], P[3], n, n, n, uv[0], uv[2], uv[3]); };

// ── 靶纸和看台 ─────────────────────────────────
export const B = { HIT: 13387, FROM: 13390, SHOOT: 13586, FRONT: 13613, ABOVE: 13720, TO: 13826 };
const [WIDE, STEP, RINGS] = [1.9, 1.6, 12]; // 每圈多宽，升起来每层多高，一共几圈
const edge = (j) => (j + 0.5) * WIDE; // 第 j 圈从哪里起，和台面同心圈的色边对齐
const [A0, A1] = [rad(-14), rad(194)]; // 看台从哪边到哪边。前面那一块一直是平地，只画着圈
// 球先后落在第几圈、哪个方向。每落一下，这一圈和外面几圈一起升一层
const LANDS = [[13453, 1, 20], [13480, 2, 170], [13507, 3, 25], [13533, 4, 164], [13560, 5, 23]].map(([at, j, deg]) => {
  const r = edge(j + 0.5);
  return { at, j, p: [Math.cos(rad(deg)) * r, Math.sin(rad(deg)) * r] };
});
const FIRST = 13426;
const pop = (k) => (k <= 0 ? 0 : k < 14 ? 1.08 * (1 - (1 - k / 14) ** 3) : 1 + 0.08 * Math.cos((k - 14) * 0.35) * Math.exp(-(k - 14) / 7));
const wake = (j) => B.SHOOT + (j - LANDS.length - 1) * 2.5;
// 第 j 圈这时候有多高
const high = (j, t) => {
  if (j < 1) return 0;
  let n = pop(t - FIRST);
  for (const l of LANDS) if (j >= l.j) n += pop(t - l.at);
  for (let i = LANDS.length + 1; i <= j; i++) n += pop(t - wake(i)); // 剩下的在头一发弹弓打出去时一口气全立起来
  return n * STEP;
};
const ringOf = ([x, y]) => { const a = Math.atan2(y, x); const in0 = a >= A0 || a <= A1 - Math.PI * 2; return in0 ? clamp(Math.floor(Math.hypot(x, y) / WIDE - 0.5), 0, RINGS) : 0; };

// ── 球路 ─────────────────────────────────────
// 抛起来的高度：从 z0 到 z1，g 是往下的加速度
const arc = (t0, z0, t1, z1, g) => { const T = t1 - t0; const v = (z1 - z0) / T + (g * T) / 2; return (t) => z0 + v * (t - t0) - (g * (t - t0) ** 2) / 2; };
const G = 0.034;
const DRUM = { r: 1.72, h: 1.4 };
const bowl = (enter) => {
  const [X, Z] = [8.4, 10.8]; // 弹弓打到球的地方
  const stops = [{ at: FIRST, j: 0, p: [0, 0] }, ...LANDS];
  const hop = new Rally({ drag: 0.03, nodes: [
    { at: B.FROM, p: [0, 0], rise: arc(B.HIT, 0, FIRST, 0, 0.046) },
    ...stops.map((s, i) => {
      const next = stops[i + 1];
      const o = { at: s.at, p: s.p, by: s.j ? 'ring' : 'drum', j: s.j };
      return next ? { ...o, rise: arc(s.at, s.j * STEP, next.at, next.j * STEP, 0.05) } : { ...o, drag: 0.06, rise: arc(s.at, s.j * STEP, B.SHOOT, Z - 0.5, 0.022) };
    }),
    { at: B.SHOOT, p: [-X, 0] },
  ] });
  const side = (at, s) => ({ at, p: [s * X, Z], by: 'turret', id: s > 0 ? 'R' : 'L' });
  const drum = (at, o) => ({ at, p: [0, 0.5], by: 'drum', ...o });
  const duel = new Rally({ up: 0, g: [0, -G], drag: 0.045, nodes: [
    { ...side(B.SHOOT, -1), n: [0.95, 0.31] }, side(B.FRONT, 1), drum(13639), side(13666, -1), side(13692, 1), side(B.ABOVE, -1), side(13746, 1), side(13773, -1),
    drum(13800, { g: [0, -0.02], drag: 0.02 }), { at: B.TO, p: [-0.8, 15] },
  ] });
  const pick = (t) => (t < B.SHOOT ? hop : duel);
  const spot = (t) => pick(t).at(t).p;
  const play = {
    list: [hop, duel], from: hop.from, to: duel.to, hits: [...hop.hits, ...duel.hits], pick, spot,
    at: (t) => { const q = pick(t).at(t); const [x, y] = q.p; return { ...q, shade: [x, y, high(ringOf([x, y]), t)] }; },
  };
  const v3 = (t) => { const [a, b] = [spot(t - 0.02), spot(t + 0.02)]; return b.map((x, i) => (x - a[i]) / 0.04); };
  for (const n of hop.hits) {
    const [a, b] = [v3(n.at - 0.05), v3(n.at + 0.05)];
    const d = b.map((x, i) => x - a[i]);
    const l = Math.hypot(...d);
    n.show = { p: [n.p[0], n.p[1], n.j * STEP + 0.02], push: d.map((x) => x / l) };
  }
  const level = { [FIRST]: 'mid', [B.SHOOT]: 'big', 13692: 'mid', 13746: 'mid', 13800: 'mid' };
  const hits = strikes(play, level);

  // ── 镜头 ──
  // 每项是 [俯角, 视角, 画面在 aim 处多高, aim]
  const frame = ([pitch, fov, tall, x, y, z]) => {
    const far = tall / 2 / Math.tan(rad(fov) / 2);
    return pitched([x, y - Math.cos(rad(pitch)) * far, z - Math.sin(rad(pitch)) * far], pitch, fov);
  };
  // 头一帧和上一镜对称：刚才从底下斜着看靶心，现在从上面斜着看，靶子在画面里一样扁
  const p0 = spot(B.FROM);
  const [tilt0, tall0] = [-23, 12.6];
  const [dx, dy] = [(enter[0] - 0.5) * tall0 * (16 / 9), (0.49 - enter[1]) * tall0]; // 多让一点，上一镜还在震
  const aim0 = [p0[0] - dx, p0[1] + Math.sin(rad(tilt0)) * dy, p0[2] - Math.cos(rad(tilt0)) * dy];
  const path = glide([[B.FROM, tilt0, 13, tall0, ...aim0], [13404, -54, 12.6, 13.6, 0, 1.4, 4], [13430, -88, 12, 14.4, 0, 0, 0], [13498, -88, 12, 14.4, 0, 0, 0], [13540, -52, 24, 15.4, 0, 3, 5.6], [13578, -15, 40, 16.4, 0, 4.4, 7.4], [B.FRONT, -13, 40, 17, 0, 4.4, 7.8]]);
  const over = (t) => frame(path(t));
  const front = frame([-7, 33, 15.8, 0, 0, 7]);
  // 从上面看：球落回鼓面时镜头跟着压低，再等它迎面冲上来
  const down = glide([[B.ABOVE, 15, 10], [13768, 15, 10], [13800, 12.5, 4], [B.TO, 12.5, 4]]);
  const above = (t) => { const [tall, z] = down(t); return frame([-88, 34, tall, 0, 0, z]); };
  const cams = [{ from: B.FROM, cam: over }];
  const at = (list, t) => lens({ ...play, to: t }, hits, list, enter).exit;
  cams.push({ from: B.FRONT, cam: dock(front, at(cams, B.FRONT), spot, B.FRONT, 22) });
  cams.push({ from: B.ABOVE, cam: dock(above, at(cams, B.ABOVE), spot, B.ABOVE, 22) });

  const strong = hits.filter((h) => h.at <= B.SHOOT || h.level !== 'low');
  // 球底离脚下那一圈有多高，连同旁边半个球径里更高的那一圈的边
  const clear = (t) => {
    if (t >= B.SHOOT) return 9;
    const [x, y, z] = play.at(t).p;
    const floor = high(ringOf([x, y]), t);
    const rim = Array.from({ length: 16 }, (_, i) => (i / 8) * Math.PI).map((a) => { const [c, s] = [Math.cos(a), Math.sin(a)]; for (let d = 0.1; d < 0.5; d += 0.1) { const h = high(ringOf([x + c * d, y + s * d]), t); if (h > floor + 0.01) return Math.hypot(d, Math.max(z - h, 0)) - 0.5; } return 9; });
    return Math.min(z - 0.5 - floor, ...rim);
  };
  return { name: 'bowl', play, hits, clear, covers: ['ring', 'drum'], ...lens(play, hits, cams, enter), stage: (film) => room(film, {
    play, hits, C: PAL.neon, seed: 113, tail: { len: 10 },
    build(set, gears) {
      // 球低低掠过的地方不站人
      const low = [];
      for (let t = 13500; t < B.TO; t++) { const { p, shade } = play.at(t); if (p[2] - shade[2] < 3.4) low.push(p); }
      gears.crowds = Array.from({ length: RINGS }, (_, i) => terrace(set, gears, i + 1, low));
      pit(set, gears, play);
    },
    extra(w, gears) { w.crowd = new Crowd(w, film, gears.crowds); },
    sparks(b, t) { if (t > RISEUP) turrets(b, t, duel); },
    pose(w, t, shot, ball) {
      const c = w.crowd.uniforms;
      gearsShow(w, t);
      const h = hits.findLast((q) => q.at < t) ?? { at: t, p: [0, 0, 0] };
      c.uCrowd.value.set(2 + (t - h.at) * 1.1, 4.5, t < B.SHOOT ? 0.5 : 0.4, 0.8);
      const s = t < B.SHOOT ? 0 : Math.sign(h.p[0]) * Math.exp(-(t - h.at) / 22);
      c.uSides.value.set(1 - Math.max(0, s) * 0.55, 1 + Math.min(0, s) * 0.55);
      c.uClear.value.set(...ball.p, 2.2);
    },
    look: {
      floor: [9, WIDE * 2, 0, 0], hub: [0, 0], level: 1, squat: 0, sunk: false,
      sky: (t) => ({ top: black, low: red, horizon: 0.42, rays: RAYS(18, 0.9), turn: t * 0.002 }),
      ...washes(strong, [[cream, red, yellow], [red, cream, yellow], [cream, red, blue], [red, yellow, cream], [cream, orange, red], [orange, red, cream], [red, orange, cream], [blue, rust, cream], [rust, blue, yellow], [blue, rust, cream], [red, blue, yellow]], 2.2),
    },
  }) };
  function gearsShow(w, t) {
    for (let i = 0; i < RINGS; i++) w.crowd.lift(i, high(i + 1, t), t > bornAt(i + 1));
  }
};
// 这一圈的人几时站起来
const bornAt = (j) => Math.max((LANDS[j - 1]?.at ?? wake(j)) + 2, 13500 + j * 5); // 平着看的时候先藏着

// 一圈看台：台面、前沿的护墙、两头的断面、一排举灯的人
function terrace(set, gears, j, low) {
  const [r0, r1] = [edge(j), edge(j + 1)];
  const n = 96;
  const at = (u, r, z = 0) => { const a = mix(A0, A1, u); return [Math.cos(a) * r, Math.sin(a) * r, z]; };
  const paint = (b, ink, o) => b.set({ ink, id: set.id(), cls: CLS.SET, s: 0, n: 0, fx: O, hub: O, ...o });
  gears.add((b) => {
    const up = [0, 0, 1];
    b.set({ ink: O, id: 1, cls: CLS.GROUND, s: 0, n: 1, fx: O, hub: O });
    for (let i = 0; i < n; i++) {
      const P = [at(i / n, r0), at(i / n, r1), at((i + 1) / n, r1), at((i + 1) / n, r0)];
      face(b, P, up, P.map((p) => p.slice(0, 2)));
    }
    // 前沿：一道米白的边，下面是护墙
    const [lip, wall] = [set.id(), set.id()];
    const deepIn = j % 2 ? blue : deep;
    for (let i = 0; i < n; i++) {
      const [p, q] = [at(i / n, r0), at((i + 1) / n, r0)];
      const m = at((i + 0.5) / n, 1).map((x, k) => (k < 2 ? -x : 0));
      b.set({ ink: cream, id: lip, cls: CLS.SET, s: 0, n: 0 });
      face(b, [[p[0], p[1], -0.25], [q[0], q[1], -0.25], [q[0], q[1], -0.03], [p[0], p[1], -0.03]], m);
      b.set({ ink: deepIn, id: wall });
      face(b, [[p[0], p[1], -STEP * 2.6], [q[0], q[1], -STEP * 2.6], [q[0], q[1], -0.25], [p[0], p[1], -0.25]], m);
    }
    // 两头的断面
    for (const u of [0, 1]) {
      const [p, q] = [at(u, r0), at(u, r1)];
      paint(b, j % 2 ? red : tint);
      face(b, [[p[0], p[1], -30], [q[0], q[1], -30], [q[0], q[1], -0.27], [p[0], p[1], -0.27]], [0, -1, 0]);
      paint(b, cream);
      face(b, [[p[0], p[1] - 0.02, -0.27], [q[0], q[1] - 0.02, -0.27], [q[0], q[1] - 0.02, -0.04], [p[0], p[1] - 0.02, -0.04]], [0, -1, 0]);
    }
    // 过道，从里到外一条直线，平着看就是靶纸上的准线
    for (let k = 0; k < 7; k++) {
      const a = rad(15 + k * 25);
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const w = 0.32;
      const Q = [[r0, -w], [r1, -w], [r1, w], [r0, w]].map(([x, y]) => [x * c - y * s, x * s + y * c, 0.03]);
      paint(b, cream, { id: 14 });
      face(b, Q, up);
      const S = [[r0 - 0.04, -w, -STEP], [r0 - 0.04, w, -STEP], [r0 - 0.04, w, 0.03], [r0 - 0.04, -w, 0.03]].map(([x, y, z]) => [x * c - y * s, x * s + y * c, z]);
      face(b, S, [-c, -s, 0]);
    }
  }, (t) => ({ p: [0, 0, high(j, t)], cast: false }));
  // 人和灯
  const lamps = [];
  const r = rng(40 + j);
  const clear = (a, m) => {
    const p = [Math.cos(a) * m, Math.sin(a) * m];
    if (low.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1.2)) return false;
    if (j > 2 && j < 8 && Math.abs(p[1]) < 2.6) return false; // 弹弓架在这里
    for (let k = 0; k < 7; k++) if (Math.abs(Math.sin(a - rad(15 + k * 25))) * m < 0.5) return false;
    return true;
  };
  gears.add((b) => {
    for (const [row, m] of j > 6 ? [[0, r0 + 0.5], [1, r0 + 1.35]] : [[0, r0 + 0.9]]) {
      const count = Math.floor(((A1 - A0) * m) / 1.5);
      for (let i = 0; i < count; i++) {
        const a = mix(A0, A1, (i + 0.5 + (r() - 0.5) * 0.4) / count);
        if (!clear(a, m)) continue;
        const Y = [Math.cos(a) * 0.35, Math.sin(a) * 0.35 + 0.65];
        const l = Math.hypot(...Y);
        const [cx, sy] = Y.map((x) => x / l);
        const p = [Math.cos(a) * m, Math.sin(a) * m, 0];
        b.place(p, [sy, -cx, 0], [cx, sy, 0], [0, 0, 1], 1);
        const w = fan(b, set, r, 2.1 + r() * 0.4, { ink: [black, deep, blue][Math.floor(r() * 3)], s: 1 });
        lamps.push([...w, m, 0.4 + r() * 0.6, -1, p[0] < 0 ? 1 : -1, r() < 0.62 ? 0 : r() < 0.6 ? 1 : 2]);
        b.free();
      }
      if (row) break;
    }
  }, (t) => ({ p: [0, 0, high(j, t) - 2.6 * (1 - Math.min(1, pop(t - bornAt(j))))], show: t > bornAt(j), cast: false }));
  return lamps;
}
// 靶心那面鼓，和刚被顶开、又合上的两扇活板
function pit(set, gears, play) {
  const mine = play.hits.filter((n) => n.by === 'drum');
  const v = gears.glow(mine, { kick: 0.6, pull: 0.3 });
  gears.add((b) => barrel(b, set, { v, ...DRUM, shell: red, hoop: red, cord: cream }), (t) => ({ p: [0, 0, 0.01 + stroke(play.pick(t), mine.filter((n) => play.pick(t).hits.includes(n)), t, { kick: 0.6, pull: 0.3 }).x - 2 * (1 - smooth((t - 13400) / 14))], show: t > 13400, cast: false }));
  // 洞口和活板
  const paint = (b, ink) => b.set({ ink, id: set.id(), cls: CLS.SET, s: 0, n: 0, fx: O, hub: O });
  gears.add((b) => paint(b, black).lathe([[0, 0.01], [WIDE, 0.01]], 40), (t) => ({ p: [0, 0, 0], show: t < 13416, cast: false }));
  for (const e of [1, -1]) gears.add((b) => {
    for (const [r0, r1, ink] of [[0, 0.62, yellow], [0.62, 1.25, cream], [1.25, WIDE, red]]) for (const z of [0, 0.16]) {
      paint(b, ink);
      for (let k = 0; k < 16; k++) {
        const P = (i, r) => { const a = (i / 16) * Math.PI * e; return [Math.cos(a) * r, Math.sin(a) * r - e * WIDE, z]; };
        b.quad(P(k, r0), P(k, r1), P(k + 1, r1), P(k + 1, r0));
      }
    }
  }, (t) => ({ p: [0, e * WIDE, 0.05], lean: e * 2.1 * (1 - smooth((t - 13396) / 14)), show: t < 13418, cast: false }));
}

// ── 弹弓炮台 ───────────────────────────────────
// 每打一下就转过去对准下一颗来球。胶带、底座每帧重画
const RISEUP = 13562;
function turrets(b, t, duel) {
  for (const id of ['L', 'R']) {
    const mine = duel.hits.filter((n) => n.id === id);
    const i = Math.max(0, mine.findIndex((n) => t < n.at + 9));
    const next = t < mine.at(-1).at + 9 ? mine[i] : mine.at(-1);
    const last = mine[Math.max(0, mine.indexOf(next) - 1)];
    const k = last === next ? 1 : smooth((t - last.at - 9) / Math.max(1, Math.min(14, next.at - last.at - 11)));
    const [q, n] = [0, 1].map((w) => [0, 1].map((e) => (w ? mix(last.n[e], next.n[e], k) : mix(last.q[e], next.q[e], k))));
    const l = Math.hypot(...n);
    const [nx, nz] = n.map((e) => e / l);
    const up = pop(t - RISEUP);
    const { x, glow = 0 } = stroke(duel, mine, t, { kick: 1, pull: 0.5 });
    const [half, back] = [2.2, 2.3];
    const mid = [q[0], q[1] - 9 * (1 - up)];
    b.place([mid[0], 0.5, mid[1]], [nx, 0, nz], [-nz, 0, nx], [0, -1, 0], 1);
    const ink = (c, o) => b.set({ ink: c, id: 60, cls: CLS.SET, s: 0, n: 0, fx: O, hub: O, ...o });
    const posts = [[-0.45, half], [-0.45, -half], [-0.45 - back, 0]];
    for (const [px, py] of posts) ink(cream, { id: 61 }).lathe([[0.36, -0.2], [0.36, 1.1], [0, 1.2]], 14, (p, r, z) => [px + p, py + r, z]);
    const hot = glow > 0.4 || (t > (last.at ?? 0) && t < last.at + 4);
    ink(hot ? cream : yellow, { id: 62 }).prism([[-0.6, half * 0.86], [-0.5 - back * 0.9, 0], [-0.6, -half * 0.86]], 0.9, 1.05, { side: { ink: red } });
    const bend = (y) => x * Math.sin(((1 - Math.abs(y) / half) * Math.PI) / 2);
    const line = Array.from({ length: 13 }, (_, w) => { const y = mix(-half, half, w / 12); return [bend(y) - 0.17, y, 0.5]; });
    ink(red, { id: 63 }).tube([[-0.45 - back - 0.2, -0.2, 0.5], [-0.5, -half - 0.32, 0.5], ...line, [-0.5, half + 0.32, 0.5], [-0.45 - back - 0.2, 0.2, 0.5]], 0.2, 8);
    ink(cream, { id: 64 }).box(-1.3 + Math.min(x, 0) * 0.4, -0.36, 0.28, -0.36 + bend(0) * 0.9, 0.36, 0.74, { side: { ink: cream } });
    b.free();
    // 转轴和立柱
    const c = [mid[0] - nx * 1.3, mid[1] - nz * 1.3];
    ink(blue, { id: 65 }).tube([[c[0], 1, c[1]], [c[0] + Math.sign(c[0]) * 0.5, 1.2, c[1] - 9]], 0.5, 10);
    ink(cream, { id: 66 }).lathe([[0.9, 0], [0.9, 0.3], [0, 0.32]], 18, (p, r, z) => [c[0] + p, 0.75 - z, c[1] + r]);
  }
}

export const stadium = suite([bowl, volley], () => towerExit());
