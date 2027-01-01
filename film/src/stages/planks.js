// 引桥。翻过坡顶是一串大翘板：球滚过支点，板子在军鼓上啪地翻下去，挡在前面的那一截一落，后面的景才露出来。
// 尽头是一支大节拍器，摆锤左右轮着砸两块短翘板，把球从画面一头抛到另一头。
// 球一直受着同一个重力，上坡慢、下坡快，翘板多长、支点多高都从球路反推，所以每次翻板正好落在军鼓上。
import { aimAt, seen } from '../world.js';
import { carry, pan, soft, still } from '../cams.js';
import { CLS, FX } from '../geom.js';
import { INK, bulb } from '../kit.js';
import { Kicks } from '../kicks.js';
import { Rally, relay } from '../rally.js';
import { PAL } from './zones.js';
import { prop, room, strikes, under, washes } from './room.js';
import { clamp, mix, smooth } from '../timeline.js';

const { cream, tint, blue, deep, red, rust, yellow, orange, pink } = INK;
const rad = (d) => (d * Math.PI) / 180;
const [LEAN, STEEP] = [rad(16), rad(22)]; // 长翘板和短翘板各斜多少
const [PULL, FALL, DRAG] = [0.034, 0.022, 0.004]; // 滚动时的重力、腾空时的重力、阻力
const TIP = 9; // 翻一次板几帧
const R = 0.5;
const STEP = 1 / 8;
const PASS = 0.27; // 过支点时的球速

export const KICK = 5794;
export const SLAMS = [5848, 5901, 5955, 6010, 6063, 6118];
export const TICKS = [6172, 6280, 6387]; // 摆锤砸到翘板
const LANDS = [6225, 6333];
const [BELL, OUT] = [6414, 6440];
const CUT = { ride: KICK, pass: 5983, tick: 6172 };

// 翘板从一头翻到另一头，砸到底弹两下。返回前头翘起多少，-1 到 1
const flop = (t, at) => {
  const k = t - at;
  if (k <= -TIP) return 1;
  if (k < 0) return 1 - 2 * ((k + TIP) / TIP) ** 2;
  return -1 + 0.08 * Math.abs(Math.sin(k * 0.42)) * Math.exp(-k / 6);
};
// 在一块翘板上滚。tilt(t) 是倾角，球在支点前 u 处，朝前为正。dir 是 -1 时把时间倒过来算
function roll(tilt, t, u, v, stop, dir = 1) {
  const out = [[t, u, v]];
  const w = (x) => (tilt(x + 0.05) - tilt(x - 0.05)) / 0.1;
  const a = (x, p, q) => p * w(x) ** 2 - PULL * Math.sin(tilt(x)) - DRAG * q;
  while (!stop(t, u, v) && out.length < 2000) {
    const h = STEP * dir;
    const [um, vm] = [u + (v * h) / 2, v + (a(t, u, v) * h) / 2];
    u += vm * h;
    v += a(t + h / 2, um, vm) * h;
    t += h;
    out.push([t, u, v]);
  }
  return out;
}
const pick = (list, t) => {
  const i = clamp(Math.floor((t - list[0][0]) / STEP), 0, list.length - 2);
  const k = clamp((t - list[i][0]) / STEP);
  return list[i].map((x, j) => mix(x, list[i + 1][j], k));
};
// 翘板面上离支点 u 处，球心在哪
const put = ([x, z], u, a, h = R) => [x + u * Math.cos(a) - h * Math.sin(a), z + u * Math.sin(a) + h * Math.cos(a)];

let made;
export const bridge = () => (made ??= (() => {
  const [up, turn] = [LEAN, 0.985]; // 谷底有一小截弯板接着，只丢一点速度
  const tilt = (at) => (t) => LEAN * flop(t, at);
  const bend = R * Math.tan(LEAN); // 两块板夹成的谷里，球心比谷底先拐
  const climb = (at) => roll(() => up, at - TIP, 0, PASS, (t, u) => u < -30, -1).reverse(); // 上坡那一段从支点倒着往回算
  // 第一段是平的，踢板抽一下送上第一块板
  const arm = 18.5;
  const rise = climb(SLAMS[0]).filter(([, u]) => u >= -arm + R * Math.tan(LEAN / 2));
  const [t1, , v1] = rise[0];
  const grow = (n) => (Math.exp(DRAG * n) - 1) / DRAG;
  const [v0, flat] = [v1 * Math.exp(DRAG * (t1 - KICK)), v1 * grow(t1 - KICK)];
  const legs = [{ t0: KICK, t1, at: (t) => [((1 - Math.exp(-DRAG * (t - KICK))) / DRAG) * v0, R] }];
  let foot = [flat + R * Math.tan(LEAN / 2), 0];
  const planks = [];
  let before = rise;
  SLAMS.forEach((at, i) => {
    const left = -before[0][1] + (i ? bend : R * Math.tan(LEAN / 2));
    const p = [foot[0] + left * Math.cos(up), foot[1] + left * Math.sin(up)];
    const down = roll(tilt(at), at - TIP, 0, PASS, (t) => t > at + 60);
    const next = SLAMS[i + 1];
    let [end, after, lose] = [0, null, turn];
    if (next) after = climb(next);
    else {
      // 最后一块接着短翘板：冲上去一截，再退回谷底，正好赶上摆锤砸下来
      lose = 0.97;
      after = roll(() => STEEP, TICKS[0], 0, -0.2, () => false, -1);
    }
    if (next) {
      // 下坡的球速和上坡要的球速，在哪一刻碰上，谷底就在哪一刻
      let [a, b] = [at - TIP + 1, next - TIP - 1];
      for (let k = 0; k < 40; k++) { const m = (a + b) / 2; if (pick(down, m)[2] * lose < pick(after, m)[2]) a = m; else b = m; }
      end = a;
    } else {
      // 退回来用的时间由冲上去的速度定，试到两头接上
      let [a, b] = [at - TIP + 4, TICKS[0] - 4];
      const trip = (m) => roll(() => STEEP, m, 0, pick(down, m)[2] * lose, (t, u, v) => t > m + 1 && u <= 0);
      for (let k = 0; k < 40; k++) { const m = (a + b) / 2; const go = trip(m); if (go.at(-1)[0] < TICKS[0]) a = m; else b = m; }
      end = a;
      after = trip(end);
    }
    const right = pick(down, end)[1] + (next ? bend : R * Math.tan((LEAN + STEEP) / 2));
    planks.push({ at, p, left, right, tilt: tilt(at) });
    const from = before;
    const t0 = legs.at(-1).t1;
    legs.push({ t0, t1: at - TIP, at: (t) => put(p, pick(from, t)[1], up) });
    legs.push({ t0: at - TIP, t1: end, at: (t) => put(p, pick(down, t)[1], tilt(at)(t)) });
    foot = [p[0] + right * Math.cos(up), p[1] - right * Math.sin(up)];
    if (next) before = after.filter(([t]) => t >= end - STEP);
    else {
      const e = R * Math.tan((LEAN + STEEP) / 2);
      legs.push({ t0: end, t1: TICKS[0], at: (t) => put(foot, pick(after, t)[1] + e, STEEP) });
    }
  });
  const go = (t) => legs.find((l) => t < l.t1) ?? legs.at(-1);
  const at = (t) => go(t).at(clamp(t, legs[0].t0, legs.at(-1).t1));
  return { planks, legs, foot, flat, v0, at, seams: legs.map((l) => l.t0).slice(1) };
})());

// ── 节拍器 ────────────────────────────────────────
// 短翘板的臂长、两边支点离正中多远、摆杆多长
const ARM = 4.2;
const METRO = (() => {
  const reach = 3.7;
  const half = reach + 2 * ARM * Math.cos(STEEP);
  return { half, side: reach + ARM * Math.cos(STEEP), rod: 6.6 };
})();
const metro = () => {
  const { foot } = bridge();
  const mid = foot[0] + METRO.half;
  const high = foot[1] + ARM * Math.sin(STEEP);
  return { mid, high, foot };
};
// 短翘板朝外那一头翘起多少，左右各一块。摆锤砸下去朝外那头猛地扬起来，球落上去又压回去
const rock = (side) => (t) => {
  const list = side < 0 ? [[TICKS[0], 1], [LANDS[1], -1], [TICKS[2], 1]] : [[LANDS[0], -1], [TICKS[1], 1]];
  let v = side < 0 ? -1 : 1;
  for (const [at, to] of list) {
    const k = t - at;
    if (k <= 0) break;
    const n = to > 0 ? 3 : 5;
    v = k < n ? mix(-to, to, (k / n) ** 1.5) : to * (1 - 0.12 * Math.abs(Math.sin((k - n) * 0.45)) * Math.exp(-(k - n) / 6));
  }
  return v;
};
// 摆锤偏向哪边，弧度，朝右为正。砸到的那一刻锤头正好碰着翘板里侧那一头
const TURN = 0.62;
const swing = (t) => {
  const keys = [[TICKS[0] - 107, 1], [TICKS[0], -1], [TICKS[1], 1], [TICKS[2], -1], [TICKS[2] + 107, 1]];
  let i = 0;
  while (i < keys.length - 2 && keys[i + 1][0] <= t) i++;
  const [[a, u], [b, v]] = [keys[i], keys[i + 1]];
  const k = clamp((t - a) / (b - a));
  // 砸完弹开一点，慢慢荡过正中，临到头猛地加速
  const w = k < 0.12 ? 0.1 * Math.sin((k / 0.12) * Math.PI * 0.5) : 0.1 + 0.9 * ((k - 0.12) / 0.88) ** 2.4;
  return TURN * mix(u, v, w);
};

let path;
export const run = () => (path ??= (() => {
  const { at, legs, v0 } = bridge();
  const { mid, high } = metro();
  const way = at;
  // 翻板的那几下受力点画在板子砸到底的那一头
  const chain = new Rally({ up: 0, nodes: [
    { at: KICK, p: at(KICK), by: 'arm', n: [1, 0], way, show: { stay: false } }, // 爆花跟在球后面，不挡着球
    ...SLAMS.map((f, i) => { const { p, right } = bridge().planks[i]; return { at: f, p: at(f), by: 'plank', n: [0, 1], way, show: { p: [p[0] + right * Math.cos(LEAN), -1.6, p[1] - right * Math.sin(LEAN) - 0.2] } }; }),
    { at: TICKS[0], p: at(TICKS[0]) },
  ] });
  // 落在短翘板支点外侧一点，跟着板子往外滚，滚到头刚好挨下一锤
  const ride = (side, t0, t1) => {
    const p = [mid + side * METRO.side, high];
    const lean = (t) => -STEEP * rock(side)(t); // 朝外低为正
    const end = ARM - 0.2; // 再往外就碰上旁边那块长翘板了
    const go = roll((t) => -lean(t), t0, 0.9, 0.05, (t, u) => u > end || t > t1);
    const hit = go.at(-1)[0];
    // 滚到头碰一下挡边，弹回来一点再贴住
    const u = (t) => (t < hit ? pick(go, t)[1] : end - 0.7 * Math.sin(clamp((t - hit) / (t1 - hit)) * Math.PI) * (1 - clamp((t - hit) / (t1 - hit)) * 0.4));
    return (t) => { const a = -lean(t); const w = u(t); return [p[0] + side * (w * Math.cos(a) - R * Math.sin(a)), p[1] + w * Math.sin(a) + R * Math.cos(a)]; };
  };
  const [a, b] = [ride(1, LANDS[0], TICKS[1]), ride(-1, LANDS[1], TICKS[2])];
  const jump = { g: [0, -FALL], drag: 0.003 };
  // 挨了铃弹下来，拐着弯冲镜头飞，最后几帧正对着镜头，在画面里只变大不挪窝，好接下一镜
  const near = (t) => -14.5 * ((t - BELL) / (OUT - BELL)) ** 1.25;
  const out = (t) => {
    const k = t - BELL;
    const [x, , z] = under(metroCam(), [0.36, 0.52], { y: near(t) });
    const w = smooth((k - 2) / 21);
    return [mix(mid - 1.19 - 0.19 * k * Math.exp(-k / 14), x, w), mix(high + 10.19 + 0.03 * k - 0.3 * FALL * k * k, z, w)];
  };
  const toss = new Rally({ up: 0, nodes: [
    { at: TICKS[0], p: at(TICKS[0]), by: 'plank', id: 'L', ...jump },
    { at: LANDS[0], p: a(LANDS[0]), by: 'plank', id: 'R', n: [0, 1], way: a },
    { at: TICKS[1], p: a(TICKS[1]), by: 'plank', id: 'R', ...jump },
    { at: LANDS[1], p: b(LANDS[1]), by: 'plank', id: 'L', n: [0, 1], way: b },
    { at: TICKS[2], p: b(TICKS[2]), by: 'plank', id: 'L', ...jump },
    { at: BELL, p: out(BELL), id: 'bell', by: 'post', r: 1.3, deep: near, way: out },
    { at: OUT, p: out(OUT) },
  ] });
  return Object.assign(relay(chain, toss), { v0, legs });
})());
// 画出来的短翘板。挨了锤的头几帧板面贴着球底往上托，托到头球才离板
const seesaw = (side) => (t) => {
  const v = rock(side)(t);
  const at = TICKS.findLast((f) => t > f);
  if (!at || t > at + 9 || (at === TICKS[1] ? 1 : -1) !== side) return v;
  const { mid, high } = metro();
  const [x, , z] = run().at(t).p;
  const [u, w] = [side * (x - mid) - METRO.side, z - high];
  return Math.min(v, (Math.atan2(w, u) - Math.asin(R / Math.hypot(u, w))) / STEEP);
};
// 球面离最近一块翘板、离摆锤还有多远。自查用
export const plankClear = (t) => {
  const [x, y, z] = run().at(t).p;
  if (Math.abs(y) > 2.2) return 9; // 最后朝镜头飞出来，早离开板子的宽度了
  const { mid, high } = metro();
  const off = (dx, dz, a, l, r) => {
    const [u, h] = [dx * Math.cos(a) + dz * Math.sin(a), dz * Math.cos(a) - dx * Math.sin(a)];
    return Math.hypot(Math.max(-l - u, u - r, 0), Math.max(h, -0.4 - h, 0)) - (h > -0.4 && h < 0 && u > -l && u < r ? 1 : 0) - R;
  };
  const bob = [mid + Math.sin(swing(t)) * METRO.rod, high - 3.2 + Math.cos(swing(t)) * METRO.rod];
  return Math.min(
    ...bridge().planks.map((o) => off(x - o.p[0], z - o.p[1], o.tilt(t), o.left, o.right)),
    ...[-1, 1].map((s) => off(s * (x - mid) - METRO.side, z - high, STEEP * seesaw(s)(t), ARM, ARM)),
    Math.hypot(x - bob[0], z - bob[1]) - 1.5 - R,
  );
};

// ── 布景 ──────────────────────────────────────────
const LEVEL = { [KICK]: 'mid', ...Object.fromEntries(SLAMS.map((f) => [f, 'mid'])), [TICKS[0]]: 'big', [LANDS[0]]: 'mid', [TICKS[1]]: 'mid', [LANDS[1]]: 'mid', [TICKS[2]]: 'big', [BELL]: 'low' };
const GROUND = -9;
const WIDE = 3; // 长翘板半宽
// 每翻一次板换一套天地：天上、天边、地面底和花
const WORLDS = [
  [KICK, [red, orange], [red, rust]], [5848, [deep, blue], [blue, deep]], [5901, [yellow, cream], [yellow, orange]], [5955, [blue, tint], [cream, tint]],
  [6010, [orange, yellow], [red, orange]], [6063, [deep, blue], [blue, deep]], [6118, [cream, pink], [red, rust]],
  [6172, [yellow, orange], [yellow, orange]], [6225, [blue, deep], [blue, deep]], [6280, [red, orange], [red, rust]], [6333, [cream, tint], [blue, tint]], [6387, [deep, blue], [blue, deep]],
];
const worldAt = (t) => WORLDS.findLast(([f]) => t > f) ?? WORLDS[0];
const TOPS = [[yellow, red], [cream, blue], [red, cream], [blue, yellow], [cream, red], [yellow, blue]]; // 板面底色和箭头

let hitsOf;
export const planks = (film) => {
  const play = run();
  const { planks: list, flat } = bridge();
  const { mid, high } = metro();
  const hits = (hitsOf ??= strikes(play, LEVEL));
  const arm = new Kicks([{ at: KICK, s: 0, v: 0, side: 1, map: (s, v, z) => [s, v, z] }], { first: 1, slots: 1 });
  let slots;
  // 一块翘板。局部 x 沿板，支点在原点，整块按机关表绕横轴转
  const plank = (set, b, v, [x, z], [l, r], [base, mark], wide, { cup = 0, dir = 1 } = {}) => {
    const act = { fx: [FX.SPIN, v, -1, 0], hub: [x, 0, z, Math.PI / 2] };
    const on = (px, py, pz) => [x + px, py, z + pz];
    const lay = (ink, x0, y0, x1, y1, z0, z1, more) => b.set({ ink, id: set.id(), cls: CLS.SET, s: 0, n: 0, ...act, ...more }).prism([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], z0, z1, { map: on, bottom: true });
    lay(base, -l + 0.12, -wide, r - 0.12, wide, -0.4, 0);
    // 朝前的箭头，和两道夹着球的钢条
    b.set({ ink: mark, id: set.id() });
    for (let u = -l + 1.2; u < r - 2; u += 2.6) {
      for (const s of [1, -1]) b.prism([[u, s * 0.62], [u + 1.1, s * 0.62], [u + 0.2, s * (wide - 0.3)], [u - 0.9, s * (wide - 0.3)]].slice()[s > 0 ? 'slice' : 'reverse'](), 0.01, 0.03, { map: on, side: false });
    }
    b.set({ ink: red, id: set.id(), cls: CLS.MECH, s: 0.6, n: v });
    for (const s of [1, -1]) b.tube([[x - l + 0.2, s * 0.56, z + 0.1], [x + r - 0.2, s * 0.56, z + 0.1]], 0.1, 6);
    b.set({ ink: cream, id: set.id(), cls: CLS.SET, s: 0, n: 0 });
    for (const s of [1, -1]) b.prism([[-l + 0.1, s * wide - 0.12], [r - 0.1, s * wide - 0.12], [r - 0.1, s * wide + 0.12], [-l + 0.1, s * wide + 0.12]], -0.5, 0.16, { map: on });
    if (cup) b.set({ ink: red, id: set.id(), cls: CLS.MECH, s: 1, n: v }).prism([[dir * (r - 0.5), -0.9], [dir * (r - 0.5) + 0.4, -0.9], [dir * (r - 0.5) + 0.4, 0.9], [dir * (r - 0.5), 0.9]], 0, 0.7, { map: on });
    // 支点：横轴和两副撑脚不动
    const rest = { fx: [0, 0, 0, 0], hub: [0, 0, 0, 0] };
    b.set({ ink: red, id: set.id(), cls: CLS.MECH, s: 1, n: v, ...rest }).lathe([[0.62, -wide - 0.5], [0.62, wide + 0.5]], 18, (p, q, h) => [x + p, h, z - 0.72 + q]);
    b.set({ ink: yellow, id: set.id(), cls: CLS.MECH, s: 1, n: v });
    for (const s of [1, -1]) b.lathe([[0.9, 0], [0.9, 0.3], [0, 0.3]], 20, (p, q, h) => [x + p, s * (wide + 0.5 + h), z - 0.72 + q]);
  };
  const legs = (set, b, x, z, wide, ink = blue) => {
    b.set({ ink, id: set.id(), cls: CLS.SET, s: 0, n: 0, fx: [0, 0, 0, 0], hub: [0, 0, 0, 0] });
    for (const s of [1, -1]) for (const d of [1, -1]) b.tube([[x, s * (wide + 0.2), z - 0.7], [x + d * 2.4, s * (wide + 1), GROUND]], 0.22, 8);
    b.set({ ink: cream, id: set.id() });
    for (const s of [1, -1]) b.tube([[x - 1.5, s * (wide + 0.7), mix(z - 0.7, GROUND, 0.62)], [x + 1.5, s * (wide + 0.7), mix(z - 0.7, GROUND, 0.62)]], 0.14, 6);
  };
  // 板子砸下来顶着的胶墩
  const stop = (set, b, x, z, wide, f) => {
    for (const s of [1, -1]) {
      const at = (p, q, h) => [x + p, s * (wide - 0.7) + q, h];
      b.set({ ink: blue, id: set.id(), cls: CLS.SET, s: 0, n: 0, fx: [0, 0, 0, 0], hub: [0, 0, 0, 0] }).lathe([[0.34, GROUND], [0.34, z - 0.9]], 12, at);
      b.set({ ink: red, id: set.id() }).lathe([[0.62, z - 1.2], [0.7, z - 1], [0.7, z - 0.7], [0, z - 0.62]], 16, at);
      bulb(set, b, [x, s * (wide + 1.1), z - 0.9], 0.3, { kind: 'slam', f });
      b.set({ ink: cream, id: set.id(), cls: CLS.SET, s: 0, n: 0 }).lathe([[0.12, GROUND], [0.12, z - 0.9]], 8, (p, q, h) => [x + p, s * (wide + 1.1) + q, h]);
    }
  };
  return room(film, {
    play, hits, C: PAL.carnival, seed: 71, gear: { bell: { hue: 'd', kick: 0.5, down: (t) => (t < CUT.pass ? 80 : 0) } }, ground: { x0: -300, x1: 900, y0: -600, y1: 600, z: GROUND },
    build(set, g) {
      arm.build(set, (s) => set.at(s, 0));
      slots = {
        list: list.map((o) => g.slot((t) => [o.tilt(t), 1, t > o.at ? Math.exp(-(t - o.at) / 14) : 0, 0])),
        side: [-1, 1].map((s) => g.slot((t) => { const at = [...TICKS, ...LANDS].filter((f) => t > f).at(-1) ?? -1e4; return [-s * STEEP * -seesaw(s)(t), 1, Math.exp(-(t - at) / 14), 0]; })),
        rod: g.slot((t) => { const at = TICKS.findLast((f) => t > f) ?? -1e4; return [swing(t), 1, Math.exp(-(t - at) / 12), 0]; }),
      };
      const free = (x, side = 0) => set.at(x, side).free();
      // 起头那截平台
      {
        const b = free(0);
        b.set({ ink: cream, id: set.id(), cls: CLS.SET, s: 0, n: 0, fx: [0, 0, 0, 0], hub: [0, 0, 0, 0] }).box(-30, -WIDE, -0.4, flat + 0.05, WIDE, 0, { side: { ink: blue } });
        b.set({ ink: red, id: set.id() });
        for (const s of [1, -1]) b.tube([[-30, s * 0.56, 0.1], [flat, s * 0.56, 0.1]], 0.1, 6);
        b.set({ ink: blue, id: set.id() });
        for (let u = -28; u < flat - 2; u += 2.6) for (const s of [1, -1]) b.prism([[u, s * 0.62], [u + 1.1, s * 0.62], [u + 0.2, s * (WIDE - 0.3)], [u - 0.9, s * (WIDE - 0.3)]], 0.01, 0.03, { side: false });
        for (const x of [-22, -8, flat - 2]) legs(set, b, x, 0.3, WIDE - 0.6);
      }
      list.forEach((o, i) => {
        const b = free(o.p[0]);
        plank(set, b, slots.list[i], o.p, [o.left, o.right], TOPS[i % TOPS.length], WIDE);
        legs(set, b, o.p[0], o.p[1], WIDE);
        stop(set, b, o.p[0] + (o.right - 1.1) * Math.cos(LEAN), o.p[1] - (o.right - 1.1) * Math.sin(LEAN), WIDE, o.at);
        // 翻下去的同一刻，前面两侧弹出一批大零件
        const kinds = ['coil', 'speaker', 'bumper', 'spinner', 'reel', 'target'];
        // 镜头从第四块板起站在右边，那边空出来
        for (const side of i < 2 ? [1, -1] : [1]) for (let k = 0; k < 3; k++) {
          const x = o.p[0] + 17 + k * 7 + (side > 0 ? 0 : 3);
          if (x > mid - 14) continue;
          prop(set, kinds[(i + k + (side > 0 ? 0 : 2)) % kinds.length], x, side * (10 + (k % 2) * 6), { C: PAL[['carnival', 'brass', 'signal', 'bone'][(i + k) % 4]], k: 2.3, z: GROUND, turn: -side * 0.4, at: o.at, rigid: true });
        }
      });
      // 节拍器：两块短翘板、正中的摆锤
      [-1, 1].forEach((s, i) => {
        const x = mid + s * METRO.side;
        const b = free(x);
        plank(set, b, slots.side[i], [x, high], [ARM, ARM], [cream, red], 1.7);
        legs(set, b, x, high, 1.7);
        stop(set, b, x + s * (ARM - 0.5) * Math.cos(STEEP), high - (ARM - 0.5) * Math.sin(STEEP), 1.7, s < 0 ? LANDS[1] : LANDS[0]);
      });
      {
        const b = free(mid);
        const z0 = high - 3.2;
        const act = { fx: [FX.SPIN, slots.rod, 1, 0], hub: [mid, 0, z0, Math.PI / 2] };
        const bar = (p, q, h) => [mid + p, q, z0 + h];
        b.set({ ink: cream, id: set.id(), cls: CLS.SET, s: 0, n: 0, ...act }).box(mid - 0.26, -0.26, z0, mid + 0.26, 0.26, z0 + METRO.rod);
        b.set({ ink: red, id: set.id(), cls: CLS.MECH, s: 1, n: slots.rod }).lathe([[0, -1.2], [1.5, -1.2], [1.5, 1.2], [0, 1.2]], 30, (p, q, h) => bar(p, h, METRO.rod + q));
        b.set({ ink: yellow, id: set.id() }).lathe([[1.0, -1.26], [1.0, 1.26]], 26, (p, q, h) => bar(p, h, METRO.rod + q));
        for (const s of [1, -1]) b.set({ ink: yellow, id: set.id() }).lathe([[0.95, 0], [0.95, 0.12], [0, 0.12]], 26, (p, q, h) => bar(p, s * (1.2 + h), METRO.rod + q));
        // 底座：一座上窄下宽的木箱
        b.set({ ink: blue, id: set.id(), cls: CLS.SET, s: 0, n: 0, fx: [0, 0, 0, 0], hub: [0, 0, 0, 0] }).prism([[mid - 3.4, GROUND], [mid + 3.4, GROUND], [mid + 1.5, z0 + 0.8], [mid - 1.5, z0 + 0.8]], -1.6, 1.6, { map: (x, z, y) => [x, -y, z], side: { ink: deep }, bottom: true });
        b.set({ ink: yellow, id: set.id() }).lathe([[0.8, 1.6], [0.8, 1.9], [0, 1.9]], 24, (p, q, h) => [mid + p, -h, z0 + q]);
      }
    },
    vars: (t, v) => arm.vars(t, v),
    light: (t, l, c) => (l.kind === 'slam' ? (t > l.f ? 0.5 + 0.7 * Math.exp(-(t - l.f) / 16) : 0.12) : 0.3 + 0.5 * Math.exp(-c.sSnap / 10)),
    look: {
      floor: [2, 6, 0.6, 0], slant: 0.6, ground: GROUND, sunk: false, squat: 0.2,
      sky: (t) => { const [, [top, low]] = worldAt(t); return { top, low, rays: [0, 0, 24, t > 6172 ? 0.8 : 0.45], horizon: 0.4 }; },
      ...washes(WORLDS.slice(1).map(([at]) => ({ at, p: play.at(at).p })), WORLDS.map(([, , [a, b]]) => [a, b, cream]), 3.4),
    },
  });
};

// ── 机位 ──────────────────────────────────────────
const ball = (t) => run().at(clamp(t, KICK, OUT)).p;
const metroCam = () => { const { mid, high } = metro(); return still([mid + 0.4, -27, high + 5.6], [mid, 0, high + 4.1], 31); };
const VIEW = {
  // 跟在后面，镜头匀着走，球自己往前蹿、往后退。前面那块板翘着，挡住大半个画面，翻下去才看得见后头
  ride(t) {
    const [x, , z] = soft(ball, t, 30);
    const far = mix(12, 8.2, smooth((t - KICK) / 60));
    // 每翻一块板，镜头换到另一侧，球就从画面这边过到那边
    const [y] = pan(t, [[KICK, -3.4], [5842, -3.4], [5878, 3.6], [5896, 3.6], [5932, -3.6], [5950, -3.6], [5984, 3.6]]);
    return aimAt([x - far, y, z + 4.1], [x + 7, y * 0.44, z + 0.4], [0.5, 0.5], 50);
  },
  // 站在第五块板旁边，看它从一头冲到另一头，板子就在脸前翻下去
  pass(t) {
    const { p } = bridge().planks[4];
    // 先吊高了越过翘着的那一截看见球，再落到板边
    const eye = [p[0] + 1.5, -15, p[1] + pan(t, [[CUT.pass, 11.5], [6000, 10.5], [6042, 4.2]])[0]];
    // 镜头匀着摇。球冲下坡时抢到右边，爬坡时又落回左边
    const aim = soft(ball, t, 54);
    const far = Math.hypot(...aim.map((v, i) => v - eye[i]));
    const px = 74 + 90 * Math.exp(-(((t - 6060) / 34) ** 2));
    const [x] = pan(t, [[5996, 0.5], [6012, 0.42], [6038, 0.57], [6064, 0.42], [6092, 0.57], [6119, 0.44], [6140, 0.56]]);
    return aimAt(eye, aim, [x, 0.56], (Math.atan(540 / (px * far)) * 360) / Math.PI);
  },
  tick: () => metroCam(),
};
export const PLANK_CUTS = [[CUT.ride, 'ride'], [CUT.pass, 'pass'], [CUT.tick, 'tick']];
const HOLD = 26;
export const plankView = (view, before) => (t) => {
  const p = ball(t);
  if (view === 'ride') return carry(VIEW.ride(t), p, before(), (t - CUT.ride) / HOLD);
  if (view === 'pass') {
    const at = CUT.pass;
    const cam = carry(VIEW.pass(t), p, seen(VIEW.ride(at), ball(at)), (t - at) / HOLD);
    // 快到头时镜头先一步甩到节拍器那边，球落在画面左沿
    return carry(cam, p, seen(metroCam(), ball(CUT.tick)), (CUT.tick - t) / 34);
  }
  return VIEW.tick(t);
};
export const plankShot = (view, before) => ({ set: 'planks', rig: 'top', right: true, ball: (t) => run().at(t), view: plankView(view, before), hits: (hitsOf ??= strikes(run(), LEVEL)) });
export const plankEnd = () => seen(metroCam(), ball(OUT - 0.01));
