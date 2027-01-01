// 停顿段。黑里只有球和两条红边。三组强奏每组四下：球撞翻路牌，红边往两旁撑开，左右各挨一下，第四下被猛地打出去，
// 天色跟着一级级亮起来，整条街亮出剪影，然后又暗下去。
// 第三组最后一下把球踢上弧坡，近乎停住，坡底顶起主撞针，球掉头滚下去撞上。
import { World, aimAt } from '../world.js';
import { Track } from '../track.js';
import { CLS, FX } from '../geom.js';
import { INK, PART, block, bulb, card, floor, marquee, rail, seat, skyline } from '../kit.js';
import { LAYER } from '../art.js';
import { Travel } from '../score.js';
import { Gears, trace, wake } from '../gear.js';
import { BAT, Rally, coast } from '../rally.js';
import { PAL } from './zones.js';
import { glide, strikes } from './room.js';
import { clamp, mix, smooth } from '../timeline.js';

const { cream, tint, blue, deep, red, rust, yellow, orange, pink } = INK;
export const P = { SIGN: 9088, FLAP: 9306, GATE: 9521, HOLD: 9604, STOP: 9716, PIN: 9730, HIT: 9761 };
const S = { SIGN: 66, FLAP: 176, GATE: 286, TOP: 350, HIT: 342.6 };
const HUB = S.HIT - 2.146; // 主撞针的轴心。针是竖直的，路面是斜的，球先碰到的是针身上那圈黄箍的下沿
const SWAY = 0.96; // 球往两边偏多少
// 三块牌挨撞的是下角或下沿。out 是内沿离球心往外多少，up 是底边比球心高多少，正面那块左右都盖过球，out 随便取个大负数。
// 镜头在球的右后方，只有碰在球的上缘，才看得见前一帧还有缝、当帧贴上
const EDGE = { SIGN: { out: -0.1, up: 0.47 }, FLAP: { out: 0.32, up: 0.3 }, GATE: { out: -9, up: 0.47 } };
// 球偏到 v 时，碰上那条边的一点比球心靠前多少。偏得不够就碰不到
const reach = ({ out, up }, v) => {
  const d = 0.25 - Math.max(0, SWAY + out - v) ** 2 - up ** 2;
  return d > 0 ? Math.sqrt(d) : -9;
};
const TRACK = new Track([[-40, 0, 0], [20, 0, 0], [60, -8, 0], [120, 6, 0], [180, 10, 0], [240, -8, 0], [290, 0, 0], [322, 0, 0], [338, 0, 11], [380, 0, 17], [420, 0, 17]]);
const N = PAL.night;

// ── 球路 ────────────────────────────────────────
// 三组连撞。at 是四下的帧号，stops 是那一刻球的路程和偏向（左正），第一下撞的是牌子，后三下是 by 写的机关。out 是第四下打出去的球速。
// hill 是后三段路的路面各往前抬多少：球冲过下一只机关，再往回一沉，正面压上去
const BAYS = [
  { at: [P.SIGN, 9116, 9144, 9172], by: 'post', stops: [[S.SIGN, SWAY], [71.6, -2.9], [77.2, 2.9], [84.2, -2.7]], out: 1.16, hill: [0, 0.01, 0.02] },
  { at: [P.FLAP, 9334, 9361, 9389], by: 'sling', stops: [[S.FLAP, -SWAY], [181.8, 2.9], [187.4, -2.9], [194.4, 2.7]], out: 1.16, hill: [0.02, 0.02, 0.02] },
  { at: [P.GATE, 9549, 9577, P.HOLD], by: 'needle', stops: [[S.GATE, 0], [291, 1.7], [295.4, -2.5], [300.6, 0.3]], out: 1.02 },
];
const OPEN = BAYS.map(({ stops }) => [stops[0][0] + 1.2, stops[3][0] + 16]); // 红边撑开的那一段路
const swell = (s) => OPEN.reduce((w, [a, b]) => Math.max(w, 5.4 * smooth((s - a) / 4.5) * smooth((b - s) / 10)), 0); // 每边多让出多少
const DRAG = 0.012; // 湾里滚着慢下来的阻力
const ebb = (c, k) => (1 - Math.exp(-c * k)) / c;
// 打出去的球一路被阻力拖慢，正好在 T 帧以后走完 far，求阻力
const drag = (v, T, far) => { let [a, b] = [1e-5, 0.2]; for (let k = 0; k < 50; k++) { const m = (a + b) / 2; if (v * ebb(m, T) > far) a = m; else b = m; } return (a + b) / 2; };
const RUNS = BAYS.slice(0, 2).map(({ at, stops, out }, i) => ({ from: at[3], to: BAYS[i + 1].at[0], s: stops[3][0], out, c: drag(out, BAYS[i + 1].at[0] - at[3], BAYS[i + 1].stops[0][0] - stops[3][0]) }));
const LOOPS = BAYS.flatMap(({ at, stops, hill }) => (hill ?? []).flatMap((g, i) => (g ? [coast(at[i], stops[i], at[i + 1], stops[i + 1], [-g, 0], DRAG)] : [])));
const CLIMB = (S.TOP - 300.6) / (P.STOP - P.HOLD); // 上坡的平均球速
let lead; // 进第一块牌子之前的那一段
export const pauseTravel = (score) => {
  if (lead?.score !== score) lead = Object.assign(new Travel(score, [[8940, -6], [P.SIGN, S.SIGN]]), { score });
  const run = lead;
  return {
    at: (t) => {
      if (t < P.SIGN) return run.at(t);
      const loop = LOOPS.find(({ t0, t1 }) => t >= t0 && t < t1);
      if (loop) return loop.at(t)[0];
      for (const { at, stops } of BAYS) for (let i = 0; i < 3; i++) if (t >= at[i] && t < at[i + 1]) return mix(stops[i][0], stops[i + 1][0], ebb(DRAG, t - at[i]) / ebb(DRAG, at[i + 1] - at[i]));
      for (const q of RUNS) if (t >= q.from && t < q.to) return q.s + q.out * ebb(q.c, t - q.from);
      if (t < P.STOP) return S.TOP - (S.TOP - 300.6) * (1 - (t - P.HOLD) / (P.STOP - P.HOLD)) ** (BAYS[2].out / CLIMB);
      const k = clamp((t - P.STOP - 4) / (P.HIT - P.STOP - 4));
      return S.TOP - (S.TOP - S.HIT) * k * k;
    },
  };
};
export const pauseSide = (t) => {
  const near = (at, to, n = 40) => to * clamp((t - (at - n)) / n) ** 1.5; // 撞牌之前往那一边靠
  if (t < P.SIGN) return near(P.SIGN, SWAY, 34);
  for (const { at, stops } of BAYS) for (let i = 0; i < 3; i++) if (t >= at[i] && t < at[i + 1]) return mix(stops[i][1], stops[i + 1][1], ebb(DRAG, t - at[i]) / ebb(DRAG, at[i + 1] - at[i]));
  const i = t < P.FLAP ? 0 : t < P.GATE ? 1 : 2;
  const back = BAYS[i].stops[3][1] * (1 - clamp((t - BAYS[i].at[3]) / 36)) ** 2;
  return back + (i ? 0 : near(P.FLAP, -SWAY));
};
const spotAt = (score, t) => TRACK.map(pauseTravel(score).at(t), pauseSide(t), 0.5);
export const pauseBall = (score) => (t) => { const s = pauseTravel(score).at(t); const f = TRACK.at(s); return { s, p: TRACK.map(s, pauseSide(t), 0.5), f, lift: 0 }; };
// 后三下的机关照球路反推受力方向和位置
let made;
export const pauseRally = (score) => {
  if (made?.score === score) return made;
  const way = (t) => spotAt(score, t);
  const nodes = [{ at: P.SIGN, p: way(P.SIGN).slice(0, 2), way }];
  for (const { at, by, stops } of BAYS) {
    if (at[0] !== P.SIGN) nodes.push({ at: at[0], p: way(at[0]).slice(0, 2), way });
    at.slice(1).forEach((f, i) => nodes.push({ at: f, p: way(f).slice(0, 2), way, by, road: stops[i + 1][0], ...(by === 'needle' && { r: 0.55 }), ...(by === 'sling' && { half: 2.3, shift: [1, -1, 1.1][i] }) }));
  }
  // 最后一下是大拨板，把球踢上坡
  const last = nodes.at(-1);
  const [a, b] = [way(last.at - 0.02), way(last.at + 0.02)].map((p, i) => p.map((v, k) => (v - way(last.at)[k]) * (i ? 50 : -50)));
  const deg = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const d = 3.5;
  const [c, e] = [[Math.cos(deg), Math.sin(deg)], [-Math.sin(deg), Math.cos(deg)]];
  const wide = mix(BAT.root, BAT.tip, d / BAT.long) / Math.cos(Math.asin((BAT.root - BAT.tip) / BAT.long));
  Object.assign(last, { by: 'bat', on: 'kick', deg: (deg * 180) / Math.PI, d });
  const spots = { kick: { x: last.p[0] - e[0] * d - c[0] * (wide + 0.5), y: last.p[1] - e[1] * d - c[1] * (wide + 0.5), hand: -1 } };
  nodes.push({ at: P.STOP, p: way(P.STOP).slice(0, 2) });
  made = new Rally({ nodes, spots });
  made.score = score;
  return made;
};

const plate = (set, s, v, side, w, h, z, front, back, fx, hub, shift = 0, rise = 0, y = 0) => {
  const b = seat(set, s, v, side, { base: true });
  // 局部 +x 沿行进方向。牌面立着、正对来球
  const yaw = set.track.at(s).yaw + (side < 0 ? Math.PI : 0);
  const L = [-Math.sin(yaw), Math.cos(yaw), 0];
  const o = b.world([0, 0, 0]);
  const T = [Math.cos(yaw) * side, Math.sin(yaw) * side, 0];
  // 换一套坐标架：x 朝画面右，y 朝行进方向
  const X = [L[0] * -side, L[1] * -side, 0];
  b.place(o, X, T, [0, 0, 1]);
  b.at = { s, side };
  const lift = rise ? { fx: [FX.GROW, rise, 0, 0], hub: [0, 0, 0, 0] } : { fx, hub };
  card(b, set, { x: 0, y, z, w, h, d: 0.22, layer: LAYER.gate + front + shift, back: LAYER.gate + back + shift, s: rise ? -1 : 0, side: cream, ...lift });
  return b;
};

// 红边往两旁撑开又收拢的那一段，剖面和 rail() 的矮红边一样
function bay(set, [a, b], gears) {
  // 大撞针从街边伸进来的地方，红边断开一截
  const doors = gears.play.hits.filter((n) => n.by === 'needle').map((n) => { const s = n.road; const f = TRACK.at(s); const [u, v] = [f.T, f.L].map((e) => e[0] * n.n[0] + e[1] * n.n[1]); const far = (6.9 - Math.abs(pauseSide(n.at))) / Math.abs(v); return [s - u * far, -Math.sign(v)]; });
  const M = (s, v, z) => [...TRACK.map(s, v, z), s];
  const E = 0.17;
  for (let s = Math.floor(a * 2) / 2; s < b; s += 0.5) {
    const g = set.at(s, 0).free();
    const e = s + 0.5;
    const [h, k] = [s, e].map((x) => 1.5 + swell(x));
    const strip = (pts, style) => {
      g.set({ fx: [0, 0, 0, 0], hub: [0, 0, 0, 0], ...style });
      for (let i = 0; i < pts.length - 1; i++) g.quad(M(s, pts[i][0](h), pts[i][1]), M(s, pts[i + 1][0](h), pts[i + 1][1]), M(e, pts[i + 1][0](k), pts[i + 1][1]), M(e, pts[i][0](k), pts[i][1]));
    };
    strip([[(x) => x, 0], [(x) => -x, 0]], { ink: deep, id: 2, cls: CLS.TROUGH, s: 0, n: 0 });
    for (const d of [1, -1]) {
      if (doors.some(([p, w]) => w === d && Math.abs(s + 0.25 - p) < 1.5)) continue;
      const wall = [[(x) => d * x, 0], [(x) => d * x, 0.34], [(x) => d * (x + E), 0.34], [(x) => d * (x + E), -0.12]];
      strip(d > 0 ? wall.reverse() : wall, { ink: red, id: 3, cls: CLS.EDGE, s: 0, n: 0 });
    }
  }
  // 沿着撑开的红边一溜灯
  for (const side of [1, -1]) for (let s = a + 1, i = 0; s < b; s += 1.7, i++) if (!doors.some(([p, w]) => w === side && Math.abs(s - p) < 1.7)) bulb(set, seat(set, s, 1.5 + swell(s) + 0.5, side, { base: true }), [0, 0, 0.02], 0.15, { kind: 'rail', i, right: false, fx: [0, 0, 0, 0] });
}
const inBay = (s, pad = 0) => OPEN.some(([a, b]) => s >= Math.floor(a * 2) / 2 - pad && s < b + pad);

function build(set, film, gears) {
  rail(set, { from: -38, to: 400, guard: 0.3, skip: (s) => Math.abs(s - HUB) < 1.3 || inBay(s) });
  for (const o of OPEN) bay(set, o, gears);
  floor(set, { from: -38, to: 420, wide: 60 });
  gears.all({ post: { kick: 0.7 }, sling: { deep: 2.2, kick: 0.8, tall: 0.72, low: 0.3 }, needle: { k: 1.7, pull: 1.4, kick: 0.5 }, bat: { z: -0.24 } });
  for (const side of [1, -1]) {
    let i = 0;
    for (let s = -30; s < 330; s += 7.5, i++) {
      if ((side > 0 && Math.abs(s - S.SIGN - 3) < 8) || (side < 0 && Math.abs(s - S.FLAP - 3) < 8) || (side < 0 && s > 306)) continue;
      const b = seat(set, s, 6.5 + (i % 3) * 1.4 + (inBay(s, 5) ? 6.4 : 0), side);
      if (i % 4 === 3) PART.bumper(set, b, N, true);
      else {
        const h = 5 + ((i * 5) % 7) * 1.4;
        block(b, set, { w: 6, d: 5, h, layer: LAYER.wall + [0, 1, 4, 5][i % 4], tile: 7, roof: blue, trim: cream, s: i });
        if (i % 3 === 0) marquee(b, set, set.pick(16), { y: -0.6, z: h * 0.4, h: 2.4, s: i });
      }
    }
    skyline(set, { from: -40, to: 420, v: 20, side, C: N, tall: 20 });
  }
  // 三块牌。左右两块的铰链在外沿，转过去落到路外，露出背面的拟声词。正前方那块绕上沿翻上去。
  // 挨撞的那条边包一道米白窄条，撞之前先接住一点弱光，越靠近受力处越宽
  const w = 3.6;
  const swinging = (k, n, side, wide, tall, layer, hub, strip) => {
    const { out, up } = EDGE[k];
    const z = 0.5 + up;
    const fx = [FX.SWING, n, 1, 0];
    const b = plate(set, S[k] + reach(EDGE[k], SWAY), k === 'GATE' ? 0 : SWAY + out + wide / 2, side, wide, tall, z, layer, layer + 1, fx, hub(z), 0, 0, 0.01);
    b.set({ ink: cream, id: set.id(), cls: CLS.MECH, s: 0, n, fx, hub: hub(z) });
    b.prism(strip.map(([x, y]) => [x, z + y]), -0.24, 0, { map: (x, y, d) => [x, -d, y] });
  };
  const corner = [[w / 2, 0], [w / 2, w], [w / 2 - 0.03, w], [w / 2 - 0.12, 0.12], [w / 2 - 0.9, 0.03], [w / 2 - 0.9, 0]];
  swinging('SIGN', 3, 1, w, w, 0, () => [-w / 2, 0, 0, 99], corner);
  swinging('FLAP', 4, -1, w, w, 2, () => [w / 2, 0, 0, 99], corner.map(([x, y]) => [-x, y]).reverse());
  swinging('GATE', 5, 1, 3.5, 3.1, 4, (z) => [0, 0, z + 3.12, 0], [[-1.75, 0], [1.75, 0], [1.75, 0.03], [0, 0.13], [-1.75, 0.03]]);
  const post = (s, v, side, ink, top) => seat(set, s, v, side, { base: true }).set({ ink, id: set.id(), cls: CLS.SET, s: 0, n: ink === red ? 0.1 : 0, fx: [0, 0, 0, 0] }).lathe([[0.26, -0.1], [0.26, top - 0.6], [0.45, top - 0.5], [0.45, top - 0.2], [0, top]], 14);
  for (const side of [1, -1]) post(S.GATE + 0.6, 2.05, side, red, 6.8);
  post(S.SIGN + 0.3, SWAY + EDGE.SIGN.out + w + 0.3, 1, blue, 5.2);
  post(S.FLAP + 0.3, SWAY + EDGE.FLAP.out + w + 0.3, -1, blue, 5.1);
  // 第四下把球打出去的同时，拟声词从街边弹起来，正对镜头
  // 牌子底边比镜头高，立柱落在路外侧，球和镜头从下面钻过去
  const word = (s, v, side, at, n, h, z = 4.7) => {
    plate(set, s, v, side, h * 2, h, z, 0, 0, [0, 0, 0, 0], [0, 0, 0, 0], LAYER.word + n - LAYER.gate, at);
    const b = seat(set, s + 0.3, 7.4, side, { base: true });
    b.set({ ink: blue, id: set.id(), cls: CLS.SET, s: 0, n: 0, fx: [FX.GROW, at, 0, 0], hub: [0, 0, 0, 0] }).lathe([[0.2, 0], [0.2, 4.9]], 10);
  };
  word(S.SIGN + 52, 2.6, -1, 9172, 0, 4, 4.1);
  word(S.FLAP + 54, 2.6, 1, 9389, 2, 4, 4.1);
  word(S.GATE + 45, 0, 1, P.HOLD, 7, 5.4);
  // 主撞针：三个球粗，米白身、红头、一圈黄
  const b = seat(set, HUB, 0, 1, { base: true });
  const up = { cls: CLS.MECH, s: 0, n: 8, fx: [FX.LIFT, P.PIN, 5.2, 0], hub: [0, 0, 0, 0] };
  const rise = (ink, prof) => b.set({ ink, id: set.id(), ...up }).lathe(prof, 36);
  rise(cream, [[1.42, -4], [1.42, 2.3]]);
  rise(yellow, [[1.52, 1.0], [1.52, 1.5], [1.42, 1.5]]);
  rise(red, [[1.42, 2.3], [1.62, 2.5], [1.62, 3.1], [1.2, 3.55], [0, 3.8]]);
}

const since = (t, f) => (t < f ? 1e4 : t - f);
// 四下打过去，天色一级比一级亮，最后一下最亮，然后慢慢暗回去。三组各用一套颜色
const SKY = [[red, orange, yellow, cream], [blue, tint, pink, cream], [rust, red, orange, yellow]];
const STEP = [[0.5, 0.66, 0.82, 1], [0.7, 0.8, 0.9, 1], [0.5, 0.66, 0.82, 1]];
const FLASH = BAYS.flatMap(({ at }, i) => at.map((f, j) => [f, SKY[i][j], STEP[i][j], j < 3 ? 160 : 34]));
const glow = (t) => {
  const f = FLASH.findLast(([at]) => t > at);
  return f ? [f[2] * Math.exp(-(t - f[0] - 1) / f[3]), f[1]] : [0, cream];
};
const level = (t) => (t < 8967 ? 0.5 * (1 - smooth((t - 8955) / 12)) : 0.02 + 0.34 * glow(t)[0]);
// 即将挨撞的那条边，从首触前十二帧起接住一点弱光，撞完跟整条街一个亮度
const lit = (t, f) => (t > f ? level(t) : Math.max(level(t), 0.5 * smooth((t - f + 12) / 9)));
// 湾里的机关：球到之前半秒慢慢显出来，四下打完再跟着天色暗下去
const alive = (t) => BAYS.reduce((m, { at }) => Math.max(m, 0.75 * smooth((t - at[0] + 40) / 30) * (1 - smooth((t - at[3] - 6) / 50))), level(t));
const spin = (k, to) => (k <= 1 || k > 900 ? 0 : to * (1 - Math.exp(-(k - 1) / 5.5) * Math.cos((k - 1) * 0.34)));

// 爆花从碰上的那一点炸开
const hit = (k, v, dir) => {
  const f = TRACK.at(S[k]);
  const e = EDGE[k];
  return { at: P[k], s: S[k], level: 'mid', dir, p: [0, 1, 2].map((i) => f.p[i] + f.L[i] * v + f.U[i] * (0.5 + e.up) + f.T[i] * reach(e, SWAY)) };
};
const HITS = [
  hit('SIGN', SWAY, [-0.75, 0.66]), hit('FLAP', -SWAY - EDGE.FLAP.out, [0.8, 0.6]), hit('GATE', 0, [0.1, 1]),
  { at: P.HIT, s: S.HIT, level: 'big', dir: [-0.95, 0.1], p: (() => { const f = TRACK.at(S.HIT); return [0, 1, 2].map((i) => f.p[i] + f.U[i] * 0.5 - f.T[i] * 0.5); })() },
];

const LEVEL = Object.fromEntries(BAYS.flatMap(({ at }) => [[at[1], 'mid'], [at[2], 'mid'], [at[3], 'big']]));
export const pause = (film) => {
  const play = pauseRally(film.score);
  let gears;
  return new World(film, {
  track: TRACK, seed: 51, half: 1.5, hits: [...HITS, ...strikes(play, LEVEL).map((h, i) => ({ ...h, s: play.hits[i].road, plate: false, stay: false }))].sort((a, b) => a.at - b.at),
  build: (set) => build(set, film, (gears = new Gears(set, N, play, { first: 9 }))),
  extra: (w) => gears.mount(w),
  pose: (w, t) => gears.pose(t),
  sparks: (b, t) => {
    gears.draw(b, t);
    if (t < P.STOP) wake(b, play, t, { len: 11, slow: 0.45, fast: 0.95 });
    // 四下之间走过的直线留在路面上，连成一道闪电
    const q = BAYS.find(({ at }) => t > at[0] && t < at[3] + 12);
    if (q) trace(b, play, t, { since: q.at[0], wide: 0.2, color: t < q.at[3] ? yellow : cream });
  },
  light: (t, l, c) => {
    if (l.kind === 'rail') {
      const d = l.s - c.ball.s;
      const on = t < P.HOLD ? 0.5 : 0.5 * (1 - smooth((t - P.HOLD) / 90));
      return d > -1 && d < 14 ? on * (1 - d / 16) : 0;
    }
    return 0;
  },
  vars: (t) => {
    const v = gears.vars(t).map((q, i) => (i < 9 ? q : [q[0], Math.max(alive(t) * q[1], q[2]), q[2], q[3]]));
    v[3] = [spin(since(t, P.SIGN), 2.3), lit(t, P.SIGN), 0];
    v[4] = [spin(since(t, P.FLAP), -2.3), lit(t, P.FLAP), 0];
    v[5] = [spin(since(t, P.GATE), 2.9), lit(t, P.GATE), 0];
    v[8] = [0, t < P.PIN ? 0 : 1, 0];
    return v;
  },
  look: {
    level, floor: [1, 6, 0, 0], tints: [blue, cream, yellow], edge: 1,
    sky: (t) => {
      const [k, c] = glow(t);
      const ink = [...c.slice(0, 3), 1 - k];
      return { top: ink, low: ink, rays: [0, 0, 18, 0.0] };
    },
  },
  });
};

// 一镜到底。镜头慢半拍，跟的是球前面三十帧里的平均位置：连撞时球自己在画面里左右跑，被打出去先冲远，镜头再赶上
const LAG = 30;
const late = (f, t) => { let v = 0; for (let k = 0; k <= LAG; k++) v += f(Math.max(t - k, 8940)); return v / (LAG + 1); };
// 每项 [帧, 在球后多远, 偏左, 高, 球在画面的 x, y, 视角]。三次撞牌的那一刻在右后方近处，看得见受力的那条边
const KEYS = glide([
  [8955, 5.7, -1.9, 1.9, 0.42, 0.62, 58], [9024, 10, 1.6, 2.9, 0.68, 0.5, 52], [9074, 6, -1.9, 2, 0.45, 0.61, 58], [9092, 5.7, -1.9, 1.9, 0.42, 0.62, 58],
  [9130, 7.4, -0.6, 3.4, 0.48, 0.62, 58], [9172, 7.2, 0.2, 3.4, 0.5, 0.62, 55], [9194, 4.6, 0.8, 2.6, 0.46, 0.62, 52], [9246, 9.4, 2, 3, 0.32, 0.55, 52],
  [9292, 6, -1.5, 3.2, 0.42, 0.6, 55], [9310, 6, -1.5, 3.2, 0.42, 0.6, 55], [9346, 7.4, 0.2, 3.6, 0.52, 0.62, 57], [9389, 7.2, -0.2, 3.4, 0.5, 0.62, 55], [9411, 4.6, -0.6, 2.6, 0.54, 0.62, 52],
  [9460, 10.4, 1.8, 2.7, 0.68, 0.53, 51], [9506, 5.8, -1.9, 1.9, 0.43, 0.62, 58], [9526, 5.7, -1.9, 1.9, 0.42, 0.62, 58], [9562, 7.4, -1.6, 3.2, 0.48, 0.62, 57], [9604, 7, -2, 3.7, 0.46, 0.6, 56],
]);
// 最后一下以后绕到侧面。球停在画面右侧，坡底和主撞针都在画面里
const side = (t, s, p) => {
  const k = smooth((t - P.HOLD) / 100);
  const m = smooth((t - P.STOP) / (P.HIT - P.STOP));
  const f = TRACK.at(s);
  const at = [mix(-3.4, 0.4, k), mix(-7, -8.6, k), mix(2.4, 1.7, k)];
  const [T, L] = [[Math.cos(f.yaw), Math.sin(f.yaw), 0], [-Math.sin(f.yaw), Math.cos(f.yaw), 0]];
  return { eye: [0, 1, 2].map((i) => f.p[i] + T[i] * at[0] + L[i] * at[1] + (i === 2 ? at[2] : 0)), p, xy: [mix(mix(0.42, 0.6, k), 0.44, m), mix(0.6, 0.56, k)], fov: mix(50, 46, k) };
};
let gap; // 撞牌那几帧，平均位置比球落后多少
export const pauseView = (t, w) => {
  const { at } = pauseTravel(w.film.score);
  gap ??= glide([[8955, at(8955) - late(at, 8955)], ...[P.SIGN, P.FLAP, P.GATE].flatMap((f) => [[f, at(f) - late(at, f)], [f + 26, 2.4], [f + 84, 2.6], ...(f < P.GATE ? [[f + 160, 7]] : [])])]);
  const [back, left, up, x, y, fov] = KEYS(Math.min(t, P.HOLD));
  const s = late(at, t) + gap(Math.min(t, P.HOLD))[0];
  const v = late(pauseSide, t) + (pauseSide(t) - late(pauseSide, t)) * (1 - smooth((Math.min(...[P.SIGN, P.FLAP, P.GATE].map((f) => Math.abs(t - f - 4))) - 4) / 22));
  const a = { eye: TRACK.map(s - back, v * 0.6 + left, up), p: TRACK.map(s, v * 0.6, 0.5), xy: [x, y], fov };
  const k = smooth((t - P.HOLD + 6) / 80);
  const b = k > 0 ? side(t, at(t), TRACK.map(at(t), pauseSide(t), 0.5)) : a;
  const [eye, p, xy] = ['eye', 'p', 'xy'].map((q) => a[q].map((u, i) => mix(u, b[q][i], k)));
  return aimAt(eye, p, xy, mix(a.fov, b.fov, k) + (w.punch ?? 0));
};
export const CONTACTS = (score) => {
  const go = pauseTravel(score);
  const plate = (k, name) => ({ at: P[k], name, gap: (t) => S[k] + reach(EDGE[k], SWAY) - go.at(t) - reach(EDGE[k], Math.abs(pauseSide(t))) });
  const play = pauseRally(score);
  const NAME = { post: '主动弹射柱', sling: '斜弹弓', needle: '大撞针', bat: '大拨板' };
  return [
    plate('SIGN', '左侧牌子的下角'), plate('FLAP', '右侧牌子的下角'), plate('GATE', '正面牌子的下沿'),
    ...play.hits.map((n) => ({ at: n.at, name: NAME[n.by], gap: (t) => { const p = play.spot(t); return (p[0] - n.p[0]) * n.n[0] + (p[1] - n.p[1]) * n.n[1]; } })),
    { at: P.HIT, name: '主撞针', gap: (t) => go.at(t) - S.HIT },
  ].sort((a, b) => a.at - b.at);
};
