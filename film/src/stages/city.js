// 主歌二。夜城拆成七个样子：从斜上方看的街区、剖开的大楼、迎面后退的大街、屋顶、广告牌、收拢的光圈、末闸。
// 每下低鼓都有机关把球加倍打出去，军鼓上是自然的磕碰。球挨打的同一刻，这一场的布景跟着变。
import { CLS, FX } from '../geom.js';
import { LAYER } from '../art.js';
import { INK, block, card, marquee, seat } from '../kit.js';
import { Rally } from '../rally.js';
import { grow } from '../gear.js';
import { PAL } from './zones.js';
import { square } from './plaza.js';
import { dock, fix, glide, lens, pitched, prop, room, since, strikes, suite, under, washes } from './room.js';
import { soft } from '../cams.js';
import { clamp, mix, smooth } from '../timeline.js';

const { cream, tint, blue, deep, red, rust, yellow, orange } = INK;
const N = PAL.night;
const O = [0, 0, 0, 0];
const rad = (d) => (d * Math.PI) / 180;
const loud = (hits) => hits.filter((h) => h.level !== 'low');
const plain = (b, set, ink, o = {}) => b.set({ ink, id: set.id(), cls: CLS.SET, s: 0, n: 0, fx: O, hub: O, ...o });
const TINTS = { night: [blue, deep, yellow], red: [red, rust, cream], gold: [yellow, orange, blue], paper: [cream, tint, red], ink: [deep, blue, cream] };
// 从 mark 起新画的布景改成跟着机关表 v 的亮度走
const wired = ([b, from], v, hot = 0.3) => {
  for (let i = from; i < b.pos.length / 3; i++) if (b.par[i * 4 + 1] === CLS.SET) [b.par[i * 4 + 1], b.par[i * 4 + 2], b.par[i * 4 + 3]] = [CLS.MECH, hot, v];
};
// 平躺的一张画，正着给南边看
const lying = (b, set, layer, [x0, y0, x1, y1], z, [u0, v0, u1, v1], o = {}) => {
  b.set({ ink: blue, id: set.id(), cls: CLS.SKIN, s: -1, n: layer, fx: O, hub: O, ...o });
  const n = [0, 0, 1];
  b.tri([x0, y0, z], [x1, y0, z], [x1, y1, z], n, n, n, [u0, v0], [u1, v0], [u1, v1]);
  b.tri([x0, y0, z], [x1, y1, z], [x0, y1, z], n, n, n, [u0, v0], [u1, v1], [u0, v1]);
};

// ── 一 街区 ──────────────────────────────────────
// 长焦从斜上方看，一格格房子像琴键。街角的弹弓把球横着打过一整排，矮桩子再把它拨上下一条街。每下重音，房子高低对调
const CITY = { w: 14, h: 8, street: 4 };
const blocks = (enter) => {
  const [from, to] = [7113, 7387];
  const far = 62;
  const D = [Math.cos(rad(49)) * 0.4, -Math.cos(rad(49)) * 0.9165, Math.sin(rad(49))]; // 从球望向镜头的方向
  const pan = glide([[from, 5.2, 1.6], [7176, 0.6, 5], [7330, 0, 31], [to, 0, 38.6]]);
  const cam = (t) => { const [x, y] = pan(t); return fix(D.map((v, i) => v * far + [x, y, 0][i]), [x, y, 0], 13.2); };
  const level = { 7171: 'mid', 7226: 'mid', 7280: 'mid', 7334: 'mid' };
  const [a, h] = [CITY.w / 2, CITY.h];
  const light = { natural: true, show: { quiet: true } }; // 军鼓上在矮桩子上轻轻一磕
  const play = new Rally({ drag: 0.016, nodes: [
    { at: from, p: under(cam(from), enter).slice(0, 2) },
    { at: 7145, p: [-a, 1.3], by: 'peg', ...light },
    { at: 7171, p: [-a, h], by: 'sling', half: 2.3 },
    { at: 7199, p: [a, h], by: 'peg', ...light },
    { at: 7226, p: [a, 2 * h], by: 'sling', half: 2.3 },
    { at: 7253, p: [-a, 2 * h], by: 'peg', ...light },
    { at: 7280, p: [-a, 3 * h], by: 'sling', half: 2.3 },
    { at: 7307, p: [a, 3 * h], by: 'peg', ...light },
    { at: 7334, p: [a, 4 * h], by: 'sling', half: 2.3 },
    { at: 7361, p: [-a, 4 * h], by: 'peg', ...light },
    { at: to, p: [-a, 5 * h] },
  ] });
  const hits = strikes(play, level);
  const turns = loud(hits).map((x) => x.at);
  return { name: 'blocks', play, hits, ...lens(play, hits, [{ from, cam }], enter), stage: (film) => room(film, {
    play, hits, C: N, seed: 91, gear: { sling: { deep: 1.7 } }, key: [-0.55, -0.35, 0.76],
    build(set, g, C) {
      // 两组房子轮流高低，重音上对调
      const slots = [0, 1].map((k) => g.slot((t) => {
        const n = turns.filter((f) => t > f).length;
        const now = (n + k) % 2 ? -1 : 0;
        const go = n ? grow((t - turns[n - 1]) * 1.3) : 1;
        return [mix(-1 - now, now, go), 1, 0, 0];
      }));
      const path = Array.from({ length: to - from }, (_, i) => { const p = play.at(from + i).p; const e = cam(from + i).eye.map((v, k) => v - p[k]); return [p, e.map((v) => v / Math.hypot(...e))]; });
      for (let i = -4; i <= 4; i++) for (let j = -4; j <= 9; j++) {
        const [x0, x1, y0, y1] = [i * CITY.w - 5, i * CITY.w + 5, j * h + CITY.street / 2, (j + 1) * h - CITY.street / 2];
        // 从球望向镜头，视线在这栋楼的地盘上最低有多高，楼就不能高过它
        let top = 9;
        for (const [p, e] of path) {
          let [s0, s1] = [0, 40];
          [[p[0], e[0], x0 - 0.6, x1 + 0.6], [p[1], e[1], y0 - 0.6, y1 + 0.6]].forEach(([o, d, lo, hi]) => { const [u, v] = [(lo - o) / d, (hi - o) / d].sort((m, n) => m - n); [s0, s1] = [Math.max(s0, u), Math.min(s1, v)]; });
          if (s0 < s1) top = Math.min(top, 0.5 + s0 * e[2] - 0.75);
        }
        const tall = Math.min(Math.max(top, 1.1), 3.4 + set.rand() * 4.6);
        const low = Math.min(0.75, tall);
        const kind = set.pick(16);
        const b = set.at(i * CITY.w, 0).free();
        const act = { fx: [FX.SINK, slots[((i + j) % 2 + 2) % 2], tall - low, 0], hub: O };
        const top0 = tall + 0.3;
        block(b, set, { w: 10, d: 4, h: tall, x: i * CITY.w, y: y0, layer: LAYER.wall + set.pick(5), tile: 4, roof: [C.a, yellow, blue, cream][set.pick(4)], trim: cream, s: set.pick(3), ...act });
        lying(b, set, LAYER.board + kind, [x0 + 0.5, y0 + 0.2, x1 - 0.5, y1 - 0.2], top0, [0.02, 0.1, 0.98, 0.9], act);
      }
    },
    look: { floor: [7, 4, 0, 0], sky: { top: blue, low: blue }, ...washes(loud(hits), [TINTS.night, TINTS.gold, TINTS.red, TINTS.paper, TINTS.night], 3) },
  }) };
};

// ── 二 剖开的大楼 ──────────────────────────────────
// 正面剖开的一栋楼，每层都黑着。球滚出楼板掉到下一层，墙上的撞杆在重音上把它捅回去，那一层的灯跟着亮
const FLOOR = { high: 5.7, edge: 4, wall: 10.4, g: 0.034 };
const house = (enter) => {
  const [from, to] = [7387, 7657];
  const { high, edge, wall, g } = FLOOR;
  const drop = Math.sqrt((2 * high) / g);
  const drag = 0.02;
  const beats = [7387, 7441, 7495, 7549, 7603];
  // 从墙边出手，滚过楼板掉一层，落地再滚到对面墙，正好一拍。出手多快由这个定
  const lap = (T) => {
    const go = (v0) => {
      const t1 = -Math.log(1 - (drag * (wall + edge)) / v0) / drag;
      const v1 = v0 * Math.exp(-drag * t1);
      const x2 = edge + v1 * drop;
      return { t1, x2, all: t1 + drop + (wall - x2) / (v1 * 0.8) };
    };
    let [a, b] = [drag * (wall + edge) * 1.02, 2];
    for (let k = 0; k < 60; k++) { const m = (a + b) / 2; if (go(m).all > T) a = m; else b = m; }
    return go(b);
  };
  const last = 27; // 最后一下掉得久，一直掉到街上
  const nodes = beats.flatMap((f, i) => {
    const s = i % 2 ? -1 : 1;
    const z = 0.5 - i * high;
    const hit = { at: f, p: [-s * wall, z], by: 'plunger', id: `w${i}`, n: [s, 0], drag };
    if (i === beats.length - 1) return [hit, { at: to - last, p: [s * edge, z], g: [0, -g], drag: 0 }];
    const { t1, x2 } = lap(beats[i + 1] - f);
    return [hit, { at: f + t1, p: [s * edge, z], g: [0, -g], drag: 0 }, { at: f + t1 + drop, p: [s * x2, z - high], by: 'floor', n: [0, 1], drag: 0.004 }];
  });
  const street = 0.5 - 4 * high - (g * last * last) / 2;
  const play = new Rally({ up: 0, nodes: [...nodes, { at: to, p: [edge + 6.2, street] }] });
  const level = Object.fromEntries(beats.map((f) => [f, 'mid']));
  const ball = (t) => play.at(clamp(t, from, to)).p;
  // 镜头正对着楼，只跟着往下落。最后那一大落镜头不提前收，照着球的势头接着往下
  const fall = (t) => (t <= to ? ball(t) : [0, 0, street - g * last * (t - to) - (g * (t - to) ** 2) / 2]);
  const cam = dock((t) => { const k = smooth((t - 7624) / 38); return pitched([3.6 * k, -25, soft(fall, t, 20)[2] + 0.4 + 3.7 * k], -1.5, 31.5); }, enter, ball, from, 30);
  const hits = strikes(play, level);
  return { name: 'house', play, hits, ...lens(play, hits, [{ from, cam }], enter), stage: (film) => room(film, {
    play, hits, C: N, seed: 92, ground: { x0: -200, x1: 200, y0: -80, y1: 200, z: street - 0.5 }, gear: { plunger: { k: 0.8, reach: 1.4, kick: 1.1 } },
    build(set, gears, C) {
      const inks = [[red, yellow], [yellow, blue], [cream, red], [orange, blue], [blue, yellow]];
      const kinds = ['speaker', 'coil', 'spinner', 'bumper', 'reel', 'target', 'crate'];
      beats.forEach((f, i) => {
        const s = i % 2 ? -1 : 1;
        const z = -i * high;
        const v = gears.slot((t) => [0, t > f ? 1 : 0.2, t > f ? Math.exp(-(t - f - 1) / 14) : 0, 0]);
        const b = set.at(0, 0, '').free();
        // 楼板：从出手的那面墙伸到 edge，前沿一道黄黑
        const [x0, x1] = [-s * (wall + 0.6), s * (edge - 0.1)].sort((m, n) => m - n);
        plain(b, set, blue).box(x0, -1.7, z - 0.55, x1, 3.4, z, { side: { ink: cream }, top: { ink: inks[i][1] }, bottom: true });
        const c = set.at(0, 1).free();
        const mark = since(c, set);
        // 后墙
        plain(c, set, inks[i][0]).box(-wall - 0.6, 3.4, z, wall + 0.6, 3.7, z + high - 0.55, { side: { ink: inks[i][0] } });
        plain(c, set, inks[i][1]);
        for (let k = -4; k <= 4; k++) c.quad([k * 2.4 - 0.5, 3.38, z], [k * 2.4 + 0.5, 3.38, z], [k * 2.4 + 0.5, 3.38, z + high - 0.55], [k * 2.4 - 0.5, 3.38, z + high - 0.55]);
        wired(mark, v);
        // 家具：零件箱里的大件。只摆在有楼板的那一边
        for (let k = 0; k < 3; k++) {
          const x = -s * (8 - k * 4.4);
          const d = seat(set, x, 2.4, 1, { z, k: 0.5 });
          const m = since(d, set);
          prop(set, kinds[(i * 3 + k) % kinds.length], x, 2.4, { C: PAL[['carnival', 'brass', 'signal', 'bone', 'night'][(i + k) % 5]], z, k: 0.5 });
          wired(m, v);
          d.free();
        }
        // 两侧的外墙
        for (const e of [1, -1]) block(set.at(e * 12, 1).free(), set, { w: 7, d: 2, h: high, z, x: e * (wall + 4.1), y: 1.6, layer: LAYER.wall + ((i + (e > 0 ? 0 : 2)) % 5), tile: 5.7, roof: C.a, trim: C.c, s: i, fx: O });
      });
      // 屋顶
      plain(set.at(0, 0).free(), set, red).box(-wall - 0.6, -1.7, high - 0.55, wall + 0.6, 3.7, high, { side: { ink: cream }, bottom: true });
      [-7, 0, 7].forEach((x, i) => prop(set, ['coil', 'lamp', 'spinner'][i], x, 1.4, { C: N, city: true, z: high, k: 0.8 }));
    },
    look: { floor: [3, 4, 0, 0], ground: street - 0.5, sunk: false, squat: 0, sky: (t) => { const n = beats.filter((f) => t > f).length; const [top, low] = [[deep, blue], [blue, tint], [red, orange], [deep, blue], [yellow, orange], [deep, blue]][n]; return { top, low, rays: [0, 0, 22, 0.5], horizon: 0.2 }; }, tints: [yellow, blue, red] },
  }) };
};

// ── 三 大街 ──────────────────────────────────────
// 镜头迎着球往后退。整条街是上坡：球被弹弓往坡上打，越走越慢，绕过下一只弹弓靠街心的端柱，又往回一沉，
// 正面压到胶带上，再被打出去。刚躲开，身后的大闸就砸下来，闸上一个大字
const LANE = 4.2;
const HILL = 0.02;
const avenue = (enter) => {
  const [from, to] = [7657, 8090];
  const stops = [[7711, 16], [7766, 39], [7820, 60], [7847, 69], [7874, 78], [7928, 99], [7982, 120], [8036, 141]];
  const words = ['krak', 'slam', 'klang', null, 'wham', 'thud', 'rattle', 'bang'];
  const end = 161;
  const wide = (t) => mix(55, 44, smooth((t - from) / 44)); // 开头广一点，球和上一镜差不多大
  const first = pitched([0, 0, 4.7], -15.5, wide(from));
  const level = { 7657: 'big', ...Object.fromEntries(stops.map(([f]) => [f, 'mid'])) };
  const start = under(first, enter).slice(0, 2);
  const mid = (t) => soft((k) => play.at(clamp(k, from, to)).p, t, 42)[1];
  const cam = (t) => ({ ...first, fov: wide(t), eye: [0, mid(t) - mix(mid(from), 10.6, smooth((t - from) / 28)), 4.7] });
  const arc = (a, b, h) => (t) => 4 * h * clamp((t - a) / (b - a)) * (1 - clamp((t - a) / (b - a)));
  const play = new Rally({ drag: 0.004, g: [0, HILL], nodes: [
    { at: from, p: start, by: 'street', n: [0, -1], show: { push: [0, 0, 1] }, rise: (t) => arc(from, 7677, 1.7)(t) + arc(7677, 7688, 0.45)(t) + arc(7688, 7694, 0.12)(t) },
    ...stops.flatMap(([f, y], i) => {
      const [p, q] = [[f, y, i], [stops[i + 1]?.[0], stops[i + 1]?.[1], i + 1]].map(([, d, k]) => [(k % 2 ? 1 : -1) * LANE, -d]);
      // 隔得长的两段，坡顶立一根矮桩：球直冲上去，在桩上一磕，横过整条街落到对面的弹弓上
      const rub = [7793, 7901].find((k) => k > f && k < stops[i + 1]?.[0]);
      const e = Math.sign(q[0]);
      // 弹弓往路沿那边挪一点，靠街心的端柱给球让出路来
      return [{ at: f, p, by: 'sling', half: 2.1, shift: i % 2 ? 0.4 : -0.4 }, ...(rub ? [{ at: rub, p: [-e * 2.6, q[1] + 1.1], by: 'peg', natural: true, show: { quiet: true } }] : [])];
    }),
    { at: to, p: [0, -end] },
  ] });
  const hits = strikes(play, level);
  return { name: 'avenue', play, hits, ...lens(play, hits, [{ from, cam }], enter), stage: (film) => room(film, {
    play, hits, C: PAL.neon, seed: 93, ground: { x0: -160, x1: 160, y0: -260, y1: 90 },
    gear: { sling: { deep: 1.6, tall: 0.9 } },
    build(set, g, C) {
      const tones = [[red, yellow], [yellow, red], [blue, red], [cream, blue], [red, cream], [yellow, blue], [cream, red], [blue, yellow]];
      stops.forEach(([f, y0], i) => {
        const y = -y0 + 3;
        const [base, mark] = tones[i];
        // 门楼：两根柱、一道横梁，闸板平时缩在横梁里
        for (const e of [1, -1]) block(set.at(e * 9, e).free(), set, { w: 4, d: 3, h: 13, x: e * 8.4, y: y - 1.5, layer: LAYER.wall + (i % 5), tile: 6, roof: C.a, trim: C.c, s: i, fx: O });
        block(set.at(0, 0).free(), set, { w: 12.9, d: 2.2, h: 3.4, z: 9.2, x: 0, y: y - 1, layer: LAYER.gate + 1, tile: 6, roof: C.a, trim: C.c, s: -1, fx: O });
        if (!words[i]) return;
        const v = g.slot((t) => { const k = t - (f + 1); return [k < 0 ? 0 : -9.2 * Math.min(1, (k / 9) ** 2) + (k > 9 ? 0.5 * Math.abs(Math.sin((k - 9) * 0.4)) * Math.exp(-(k - 9) / 5) : 0), 1, k > 8 ? Math.exp(-(k - 9) / 10) : 0, 0]; });
        const act = { fx: [FX.SINK, v, 1, 0], hub: O };
        const b = set.at(0, 0).free();
        plain(b, set, base, act).box(-6.4, y - 0.25, 9.25, 6.4, y + 0.25, 18.3, { side: { ink: base } });
        plain(b, set, mark, act);
        for (const z of [9.3, 17.4]) b.quad([-6.4, y - 0.27, z], [6.4, y - 0.27, z], [6.4, y - 0.27, z + 0.8], [-6.4, y - 0.27, z + 0.8]);
        card(b, set, { x: 0, y: y - 0.42, z: 10.7, w: 12, h: 6, d: 0.1, layer: LAYER.word + ['bang', 'boom', 'klang', 'krak', 'rattle', 'slam', 'thud', 'wham'].indexOf(words[i]), s: -1, side: mark, ...act });
      });
      for (const e of [1, -1]) for (let y = 40, i = 0; y > -230; y -= 10, i++) {
        const b = set.at(e * 12, e).free();
        block(b, set, { w: 8, d: 9.4, h: 9 + ((i * 7 + (e > 0 ? 0 : 3)) % 5) * 2.4, x: e * 11.4, y, layer: LAYER.wall + set.pick(5), tile: 7, roof: C.a, trim: C.c, s: set.pick(4), fx: O });
        if (i % 2) marquee(seat(set, e * 7, Math.abs(y), Math.sign(y) || 1, { turn: (e > 0 ? -1 : 1) * Math.PI / 2 }), set, set.pick(16), { y: 0, z: 4.6, h: 3, s: set.pick(3), fx: O });
      }
    },
    look: { floor: [2, 7, 0.8, 0], slant: Math.PI / 2, sky: (t) => { const n = stops.filter(([f]) => t > f).length; const [top, low] = [[deep, blue], [red, orange], [deep, blue], [yellow, orange], [blue, tint], [deep, blue], [red, orange], [blue, tint], [yellow, cream]][n]; return { top, low, rays: [0, 0, 20, 0.6], horizon: 0.4 }; }, ...washes(loud(hits).slice(1), [TINTS.night, TINTS.red, TINTS.night, TINTS.gold, TINTS.ink, TINTS.red, TINTS.night, TINTS.gold, TINTS.night], 3.2) },
  }) };
};

// ── 四 屋顶 ──────────────────────────────────────
// 侧面看，两座塔楼夹着一条天。球从街面被弹起来，在左右两边的弹簧跳板之间往上蹦，军鼓上擦过半空的风车。
// 每上一层天色就翻一次。爬到楼顶，月亮升满画面，两只水箱把球接连撞出去
const CLIMB = { x: 8, up: 15, g: 0.024 };
const roofs = (enter) => {
  const [from, to] = [8090, 8441];
  const { x: X, up: H, g } = CLIMB;
  const steps = [[8144, -X, 14.2], [8198, X, 14.2 + H], [8252, -X, 14.2 + H * 2], [8306, X, 14.2 + H * 3], [8360, -X, 14.2 + H * 4]];
  const top = steps.at(-1)[2];
  const tanks = { west: { x: -13.2, y: top + 16, r: 2.3 }, east: { x: 4.6, y: top + 13, r: 2.3 } };
  const wide = (t) => { const z = soft(ball, t, 34)[2]; return pitched([2.4 * clamp((t - 8423) / 18) ** 2, mix(-20, -28.7, smooth((t - from) / 34)), z + 0.6], 0, 30); }; // 最后几帧跟着球往右带一点
  const ball = (t) => play.at(clamp(t, from, to)).p;
  const x0 = (enter[0] - 0.5) * 2 * Math.tan(rad(15)) * (16 / 9) * 20;
  const play = new Rally({ up: 0, g: [0, -g], spots: tanks, nodes: [
    { at: from, p: [x0, 0.5], by: 'hopper', id: 'street', n: [-0.42, 0.907] },
    ...steps.map(([at, x, y]) => ({ at, p: [x, y], by: 'hopper' })),
    { at: 8387, on: 'east', deg: 220, by: 'tank' },
    { at: 8414, on: 'west', deg: -10, by: 'tank' },
    { at: to, p: [9, top + 27] },
  ] });
  const level = { [from]: 'big', ...Object.fromEntries(steps.map(([f]) => [f, 'mid'])), 8387: 'mid', 8414: 'mid' };
  const hits = strikes(play, level);
  const cam = dock(wide, enter, ball, from, 40);
  // 风车立在球路后面，球从它跟前掠过。叶尖正好在军鼓上被球带起的风吹转
  const mills = [8117, 8171, 8225, 8279, 8333].map((f, i) => {
    const p = play.spot(f);
    const v = play.leg(f);
    const go = Math.sign(play.legs[v].v(f)[0]);
    const r = i ? 2.36 : 1.5; // 头一只离左边跳板近，做小一号
    return { f, x: p[0], z: p[1] - r - 0.39, go, r };
  });
  return { name: 'roofs', play, hits, ...lens(play, hits, [{ from, cam }], enter), stage: (film) => room(film, {
    play, hits, C: N, seed: 94, ground: { x0: -200, x1: 200, y0: -80, y1: 260 }, key: [-0.4, -0.62, 0.68],
    gear: { east: { leg: 5.7 }, west: { leg: 8.7, hue: 'd' } },
    build(set, gears, C) {
      // 两座塔楼。跳板从楼身上挑出来
      const cap = top + 5;
      for (const e of [1, -1]) {
        const b = set.at(e * 14, 1).free();
        for (let z = 0, i = 0; z < cap - 1; z += 9, i++) {
          const k = (i + (e > 0 ? 0 : 2)) % 5;
          block(b, set, { w: 11 - (i % 2) * 0.7, d: 9, h: Math.min(9, cap - z) - 0.3, z, x: e * 16, y: 2.6, layer: LAYER.wall + k, tile: 5.4, roof: C.a, trim: C.c, s: i, fx: O });
        }
      }
      steps.forEach(([, x, y], i) => {
        const e = Math.sign(x);
        const [n] = gears.hits(`F${steps[i][0]}`);
        const foot = [n.q[0] - n.n[0] * 3.5, n.q[1] - n.n[1] * 3.5];
        const b = set.at(x, 1).free();
        plain(b, set, C.c).box(Math.min(foot[0] - 2, e * 11), -1.9, foot[1] - 0.95, Math.max(foot[0] + 2, e * 11), 2.6, foot[1] - 0.55, { side: { ink: C.a }, bottom: true });
        plain(b, set, C.b).tube([[foot[0] - e * 1.4, 0.2, foot[1] - 0.9], [e * 10.8, 2.2, foot[1] - 4.4]], 0.24, 8);
        const m = seat(set, e * 11.5, 2.2, 1, { z: y - 11 });
        marquee(m, set, set.pick(16), { y: 0, z: 0, h: 4.2, s: i, fx: O });
        m.free();
      });
      // 横在两座楼之间的钢索和风车
      mills.forEach(({ f, x, z, go, r }, i) => {
        const b = set.at(x, 1).free();
        plain(b, set, C.c).tube([[-10.6, 1.6, z + 1.6], [0, 1.6, z], [10.6, 1.6, z + 1.6]], 0.07, 5);
        const v = gears.slot((t) => [0, 1, t > f ? Math.exp(-(t - f - 1) / 16) : 0, 0]);
        gears.add((q) => {
          for (let j = 0; j < 6; j++) {
            const a = (j / 6) * Math.PI * 2;
            const at = (d, w) => [Math.cos(a + w) * d, Math.sin(a + w) * d];
            gears.ink(q, j % 2 ? [C.a, blue, cream][i % 3] : C.d, v, { s: 1 }).prism([at(0.3, 0), at(r, -0.02), at(r, 0.42), at(r * 0.55, 0.62)], -0.12, 0.12, { map: (p, s, d) => [p, 0.1 - d, s], side: { ink: C.c }, bottom: true });
          }
          gears.ink(q, C.c, v).lathe([[0.46, -0.4], [0.46, 0.4], [0, 0.5]], 18, (p, s, d) => [p, -d, s]);
        }, (t) => { const k = Math.max(0, t - f); return { p: [x, 1.1, z], tilt: rad(-90 + 12) + go * (0.34 * 26 * (1 - Math.exp(-k / 26))) }; });
      });
      // 楼顶。水箱站在挑出来的平台上
      for (const [x0, x1] of [[-17, -10.4], [1.9, 11]]) {
        const b = set.at(x0, 1).free();
        plain(b, set, C.c).box(x0, -2.1, cap - 0.45, x1, 2.6, cap, { side: { ink: C.a }, bottom: true });
        plain(b, set, C.b).tube([[x0 < 0 ? x1 - 0.6 : x0 + 1, 0, cap - 0.4], [x0 < 0 ? -10.9 : 10.6, 2.5, cap - 4]], 0.24, 8);
      }
      for (const e of [1, -1]) {
        prop(set, e > 0 ? 'spinner' : 'coil', e * 15.8, 7.4, { C, city: true, z: cap, k: 0.95 });
      }
      // 远处的城和月亮
      for (let i = -9; i <= 9; i++) block(set.at(i * 7, 1).free(), set, { w: 6, d: 6, h: 14 + ((i * 7 + 70) % 5) * 7, x: i * 7.4, y: 34 + (i % 2) * 5, layer: LAYER.wall + set.pick(5), tile: 7, roof: C.a, trim: C.c, s: i, fx: O });
      const moon = (b, r, x, z, y, ink) => plain(b, set, ink).prism(Array.from({ length: 56 }, (_, i) => [Math.cos((i / 28) * Math.PI) * r, Math.sin((i / 28) * Math.PI) * r]), 0, 0.4, { map: (p, q, d) => [x + p, y - d, z + q], side: { ink: blue } });
      const b = set.at(0, 1).free();
      const [mx, mz, my] = [-2, top + 17, 70];
      moon(b, 21, mx, mz, my, cream);
      for (const [r, x, z] of [[4.2, -9, 6], [2.6, 6, 12], [5.4, 7, -7], [1.8, -4, -12], [2.2, 14, 4], [1.5, -14, -4]]) moon(b, r, mx + x, mz + z, my - 0.6, tint);
    },
    look: { floor: [2, 6, 0, 0], squat: 0, sky: (t) => { const n = steps.filter(([f]) => t > f).length + (t > 8387) + (t > 8414); const [a, b] = [[deep, blue], [red, orange], [blue, tint], [yellow, orange], [deep, blue], [red, rust], [blue, deep], [red, orange]][n]; return { top: a, low: b, rays: [0, 0, 26, 0.5], horizon: 0 }; }, tints: [blue, deep, yellow] },
  }) };
};

// ── 五 广告牌 ────────────────────────────────────
// 球撞倒路口的小牌子，牌子一沉，拽着钢索把大广告牌拉倒。板面拍下来，把底下的球像瓜子一样挤出去，钻过下一块牌子脚下的洞
// 倒下的牌子翻出背面的大字，一块接一块铺成路
const SIGN = { tall: 8.6, pitch: 17, beat: 54, reach: 9.7 };
const boards = (enter) => {
  const [from, to] = [8441, 8713];
  const { tall, pitch, beat, reach } = SIGN;
  // 每一轮：f 撞小牌子，f+27 被大牌子拍走
  const turns = [0, 1, 2, 3, 4].map((i) => ({ f: from + i * beat + (i > 1 ? 1 : 0), s: [8468, 8523, 8577, 8632, 8686][i], foot: i * pitch }));
  turns.forEach((o, i) => (o.f = [8441, 8496, 8550, 8604, 8659][i]));
  const back = 4.6; // 弹回来停在离牌子脚多远
  const nodes = turns.flatMap(({ f, s, foot }) => [
    { at: f, p: [foot + reach - 0.5, 0], by: 'flag', id: `flag${f}`, n: [-1, 0], drag: 0.03, gone: f + 6 }, // 小牌子六帧里沉到地下
    { at: s, p: [foot + back + 0.7, 0], by: 'slab', id: `slab${s}`, n: [Math.cos(rad(-6)), Math.sin(rad(-6))], show: {}, drag: 0.034 },
  ]);
  const play = new Rally({ nodes: [...nodes, { at: to, p: [turns.at(-1).foot + pitch + reach - 1.6, 0] }] });
  // 牌子和地面的夹角。先被钢索拽着加速倒，碰上球以后贴着球往下压，球一出去就拍平
  const lean = ({ f, s, foot }) => (t) => {
    const d = (k) => play.spot(k)[0] - foot;
    const touch = (x) => 2 * Math.atan(0.5 / x);
    if (t <= f) return Math.PI / 2;
    if (t <= s) return mix(Math.PI / 2, touch(d(s)), ((t - f) / (s - f)) ** 2.3);
    let out = s;
    while (d(out) < tall && out < s + 14) out += 0.1;
    if (t < out) return touch(d(t));
    const k = t - out;
    return k < 2 ? touch(tall) * (1 - (k / 2) ** 2) : 0.035 * Math.abs(Math.sin((k - 2) * 0.7)) * Math.exp(-(k - 2) / 4);
  };
  const level = Object.fromEntries(turns.map(({ s }, i) => [s, i === 1 || i === 4 ? 'big' : 'mid']));
  const hits = strikes(play, level);
  const eye = [0.34, -0.83, 0.44];
  const l = Math.hypot(...eye);
  const wide = (t) => { const x = soft((k) => play.at(clamp(k, from - 27, to)).p, t, 40)[0] + 0.6; return fix([x + (eye[0] / l) * 31, (eye[1] / l) * 31 + 1.2, (eye[2] / l) * 31 + 2], [x, 1.2, 2], 26); };
  const cam = dock(wide, enter, (t) => play.at(clamp(t, from, to)).p, from, 34);
  // 球离正在倒下来的那几块板还有多远。板面是绕着牌子脚转的一条直线。立着的时候脚下有洞，球钻得过去
  const clear = (t) => Math.min(...turns.map((o) => { const [d, a] = [play.spot(t)[0] - o.foot, lean(o)(t)]; return t <= o.f || d < 0 || d * Math.cos(a) + 0.5 * Math.sin(a) > tall || t > o.s + 14 ? 9 : d * Math.sin(a) - 0.5 * Math.cos(a) - 0.5; }));
  return { name: 'boards', play, hits, clear, covers: ['slab'], ...lens(play, hits, [{ from, cam }], enter), stage: (film) => room(film, {
    play, hits, C: PAL.day, seed: 95, ground: { x0: -80, x1: 190, y0: -60, y1: 90 }, key: [-0.3, -0.55, 0.78],
    build(set, gears, C) {
      const inks = [[red, yellow], [yellow, blue], [blue, red], [red, cream], [yellow, red]];
      const words = [0, 7, 3, 1, 5];
      turns.forEach((o, i) => {
        const [base, mark] = inks[i];
        const v = gears.slot((t) => [0, 1, t > o.s ? Math.exp(-(t - o.s - 1) / 12) : 0, 0]);
        // 牌子：绕着地上的轴倒，脚下留一个球钻得过去的洞
        const [y0, y1] = [-0.15, 9.2];
        const loop = [[1.05, 0], [y1, 0], [y1, tall], [y0, tall], [y0, 1.5], [1.05, 1.5]];
        const rot = lean(o);
        gears.add((q) => {
          // 局部：x 朝倒下去的方向，z 朝上，贴地那面在 x = 0
          const map = (y, z, d) => [-d, y, z];
          gears.ink(q, base, v, { s: 0.4 }).prism(loop, 0, 0.36, { map, side: { ink: cream }, bottom: false, top: { ink: base } });
          // 朝前的一面：横条和一张画
          const F = (list, x) => list.forEach(([a, b, c, d]) => q.quad([x, a, b], [x, c, b], [x, c, d], [x, a, d]));
          gears.ink(q, base, v, { s: 0.4 });
          q.prism(loop.map(([y, z]) => [-y, z]).reverse(), 0, 0.01, { map: (y, z, d) => [0.001 + d, -y, z], side: false });
          gears.ink(q, mark, v, { s: 0.6 });
          F([[y0, tall - 0.8, y1, tall - 0.3], [y0, 1.7, y1, 2.1]], 0.03);
          const face = (n, pts, uv, nx) => { q.set({ ink: blue, id: set.id(), cls: CLS.SKIN, s: -1, n }); const N = [nx, 0, 0]; q.tri(pts[0], pts[1], pts[2], N, N, N, uv[0], uv[1], uv[2]); q.tri(pts[0], pts[2], pts[3], N, N, N, uv[0], uv[2], uv[3]); };
          face(LAYER.board + ((i * 5 + 2) % 16), [[0.05, y0 + 0.4, 2.6], [0.05, y1 - 0.4, 2.6], [0.05, y1 - 0.4, tall - 1], [0.05, y0 + 0.4, tall - 1]], [[0, 0], [1, 0], [1, 1], [0, 1]], 1);
          // 背面的大字。倒下以后朝上，从左往右读
          const w = tall - 2.1;
          const h = w / 2;
          const c = (y0 + y1) / 2;
          const X = -0.39;
          face(LAYER.word + words[i], [[X, c - h * 0.75, 1.8], [X, c - h * 0.75, 1.8 + w], [X, c + h * 0.75, 1.8 + w], [X, c + h * 0.75, 1.8]], [[0, 0], [1, 0], [1, 1], [0, 1]], -1);
        }, (t) => ({ p: [o.foot, 0, 0.02], tilt: Math.PI / 2 - rot(t) }));
        const b = set.at(o.foot, 1).free();
        for (const y of [1.6, y1 + 0.5]) plain(b, set, blue).lathe([[0.5, 0], [0.5, 0.5], [0, 0.6]], 16, (x, p, z) => [o.foot + x, y + p, z]);
        // 小牌子：挨一下就沉到地里去
        const sunk = gears.slot((t) => [t > o.f ? -2.2 * Math.min(1, ((t - o.f) / 6) ** 1.5) : 0, 1, t > o.f ? Math.exp(-(t - o.f) / 10) : 0, 0]);
        const act = { fx: [FX.SINK, sunk, 1, 0], hub: O };
        const x = o.foot + reach;
        plain(b, set, mark === cream ? yellow : mark, act).box(x, -0.35, 0.1, x + 0.3, 1.55, 1.6, { side: { ink: cream } });
        plain(b, set, blue, act).lathe([[0.62, 0], [0.62, 0.06], [0.3, 0.06], [0.3, 0.12], [0, 0.12]], 24, (p, q, z) => [x - z, 0.6 + p, 0.9 + q]);
        plain(b, set, C.b).box(x - 0.2, -0.6, 0, x + 0.6, 1.8, 0.08, { side: { ink: cream } });
      });
      // 路两边的店面。靠镜头这边只留矮的
      for (let x = -24, i = 0; x < 150; x += 11, i++) {
        block(set.at(x, 1).free(), set, { w: 10.4, d: 8, h: 8 + ((i * 5) % 4) * 2.5, x, y: 11.5, layer: LAYER.wall + (i % 5), tile: 7, roof: C.a, trim: C.c, s: i, fx: O });
        prop(set, ['lamp', 'coil', 'spinner', 'reel'][i % 4], x + 3, -6.6 - (i % 3) * 0.8, { C: PAL[['day', 'night', 'carnival'][i % 3]], k: [0.62, 0.4, 0.5, 0.6][i % 4] });
      }
    },
    sparks(b, t) {
      // 钢索：从小牌子顶上牵到大牌子的上沿
      for (const o of turns) {
        if (t < o.f - 60 || t > o.s) continue;
        const a = lean(o)(t);
        const top = [o.foot + Math.cos(a) * tall * 0.94, 1.6, Math.sin(a) * tall * 0.94];
        const pin = [o.foot + reach + 0.15, 1.2, Math.max(0.05, 1.6 - 2.2 * Math.min(1, (Math.max(t - o.f, 0) / 6) ** 1.5))];
        const slack = Math.max(0, Math.hypot(tall, reach) - Math.hypot(...top.map((q, i) => q - pin[i]))) * 0.12 * (t > o.f + 6 ? 1 : 0);
        b.free().set({ ink: blue, id: 21, cls: CLS.SET, s: 0, n: 0, fx: O, hub: O }).tube(Array.from({ length: 9 }, (_, i) => { const k = i / 8; return top.map((q, j) => mix(q, pin[j], k) - (j === 2 ? slack * Math.sin(k * Math.PI) : 0)); }), 0.07, 5);
      }
    },
    look: { floor: [7, 5, 0, 0], sky: { top: tint, low: cream }, ...washes(hits, [TINTS.paper, TINTS.paper, TINTS.gold, TINTS.gold, TINTS.red, TINTS.red, TINTS.night, TINTS.night, TINTS.gold, TINTS.gold, TINTS.paper], 3.4) },
  }) };
};

// ── 六 末闸 ──────────────────────────────────────
// 一扇光圈一样的大圆闸，八片刀叶每下鼓点收紧一圈。球先撞上闸前的小牌子弹回来，拨板再补一下，从最后剩的那个小孔里钻过去
// 闸在身后收成一点，画面跟着黑下来，正好接停顿
const EYE = { r: 7, list: [[8713, 5.2, 4.3], [8739, 4.3, 3.5], [8766, 3.5, 2.75], [8793, 2.75, 2.05], [8820, 2.05, 1.2], [8847, 1.2, 0]] };
// 光圈的孔有多大
const open = (t) => {
  const i = EYE.list.findLastIndex(([f]) => t >= f);
  if (i < 0) return EYE.list[0][1];
  const [f, a, b] = EYE.list[i];
  const k = clamp((t - f) / 6);
  return Math.max(0, mix(a, b, 1 - (1 - k) ** 3 + 0.18 * Math.sin(k * Math.PI) * (b ? 1 : 0)));
};
// 刀叶绕着外圈上的轴转，刃口离圆心多远由转角定。每片都是刃口在前、身子往后斜，一片压一片
const iris = (set, gears, [x, y, z], inks, edge) => {
  const R = EYE.r;
  const n = 8;
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * Math.PI * 2;
    gears.add((q) => {
      const map = (u, w, d) => [u, 0.09 * w + d, w];
      gears.ink(q, inks[i % inks.length]).prism([[0, 0], [R * 1.04, 0], [R * 0.86, R * 0.5], [R * 0.3, R * 0.86], [-R * 0.2, R * 0.55]], 0, 0.1, { map, side: { ink: edge } });
      // 正面朝镜头这边，刃口一道亮边
      q.quad([0, -0.02, 0], [R * 1.04, -0.02, 0], [R * 0.86, 0.09 * R * 0.5 - 0.02, R * 0.5], [R * 0.3, 0.09 * R * 0.86 - 0.02, R * 0.86]);
      gears.ink(q, edge).quad([0, -0.06, 0], [R * 1.04, -0.06, 0], [R * 1.02, -0.03, 0.26], [0, -0.03, 0.26]);
      for (const u of [0.35, 0.62]) gears.ink(q, edge).lathe([[0.2, 0], [0.2, 0.12], [0, 0.16]], 12, (p, w, d) => [R * u + p, 0.09 * (R * 0.16 + w) - 0.02 - d, R * 0.16 + w]);
    }, (t) => ({ p: [x + Math.cos(a) * R, y, z + Math.sin(a) * R], tilt: Math.PI - a - Math.asin(clamp(open(t) / R)) }));
  }
};
// 闸墙：一面大墙，中间一个圆洞，洞口一圈厚箍
const bulkhead = (set, [x, y, z], { wall, layer, hoop, bolt, low, tile = 7 }) => {
  const R = EYE.r;
  const b = set.at(x, 1).free();
  const ring = Array.from({ length: 60 }, (_, i) => [x + Math.cos((-i / 30) * Math.PI) * R * 0.97, z + Math.sin((-i / 30) * Math.PI) * R * 0.97]);
  const loop = [[-46, low], [46, low], [46, 40], [-46, 40]];
  const map = (u, w, d) => [u, y - d, w];
  if (layer === undefined) plain(b, set, wall).prism(loop, 0, 0.6, { holes: [ring], map });
  else plain(b, set, wall, { cls: CLS.SKIN, s: -1, n: layer }).prism(loop, 0, 0.6, { holes: [ring], map, uv: ([u, w]) => [u / tile + 0.5, w / tile], side: { cls: CLS.SET, s: 0, n: 0 } });
  const put = (u, w, d) => [x + u, y - 0.6 - d, z + w];
  plain(b, set, hoop).lathe([[R * 0.95, -0.5], [R * 0.95, 0.5], [R * 1.16, 0.5], [R * 1.16, 0]], 64, put);
  for (let i = 0; i < 16; i++) {
    const a = ((i + 0.5) / 16) * Math.PI * 2;
    plain(b, set, bolt).lathe([[0.36, 0.5], [0.36, 0.72], [0, 0.8]], 6, (u, w, d) => put(Math.cos(a) * R * 1.055 + u, Math.sin(a) * R * 1.055 + w, d));
  }
};
// 闸前的小牌子，挨一下就沉下去
const target = (set, gears, f, [x, y, z], toward, ink) => {
  const sunk = gears.slot((t) => [t > f ? -2 * Math.min(1, ((t - f) / 5) ** 1.5) : 0, 1, t > f ? Math.exp(-(t - f) / 10) : 0, 0]);
  const act = { fx: [FX.SINK, sunk, 1, 0], hub: O };
  const b = set.at(x, 1).free();
  // 偏在球的一侧，也矮，从背面看过来球还露着大半
  plain(b, set, ink, act).box(x + 0.18, Math.min(y, y + toward * 0.3), z + 0.05, x + 1.9, Math.max(y, y + toward * 0.3), z + 0.9, { side: { ink: cream } });
};
const GATE = { y: 35.5, up: 0.95 }; // 圆闸在哪，圆心离桥面多高
const eyelid = (enter) => {
  const [from, to] = [8713, 8793];
  // 镜头慢几帧跟，球往回沉的时候还留在画面里，看得见它压上左边那只弹弓
  const cam = dock((t) => pitched([0, soft((k) => play.at(clamp(k, from, to)).p, t - 6, 20)[1] - 13, 5.4], -10.5, 42), enter, (t) => play.at(clamp(t, from, to)).p, from, 24);
  const x = (enter[0] - 0.5) * 2 * Math.tan(rad(22.5)) * (16 / 9) * 13;
  const level = { 8739: 'mid', 8766: 'mid' };
  // 桥面也是上坡，球往前冲一阵就慢下来。右边那只弹弓等它绕过近处的端柱、贴上来，横着打回左边；
  // 它在空档里往回一沉，正面压上左边那只，再被一路打向闸口
  const play = new Rally({ drag: 0.004, g: [0, -HILL], nodes: [
    { at: from, p: [x, 0] },
    { at: 8739, p: [4.1, 9], by: 'sling', half: 2 },
    { at: 8766, p: [-4.1, 8.5], by: 'sling', half: 2 },
    { at: to, p: [0, GATE.y - 3.9] },
  ] });
  const hits = strikes(play, level);
  return { name: 'eyelid', play, hits, ...lens(play, hits, [{ from, cam }], enter), stage: (film) => room(film, {
    play, hits, C: N, seed: 96, ground: { x0: -160, x1: 160, y0: -60, y1: GATE.y + 1, z: -9 }, gear: { sling: { deep: 1.3, tall: 0.72, low: 0.3 } }, key: [-0.35, -0.6, 0.72],
    build(set, gears, C) {
      const at = [0, GATE.y, GATE.up];
      // 桥
      const b = set.at(0, 0).free();
      plain(b, set, blue).box(-6.6, -30, -0.9, 6.6, GATE.y - 1.5, 0, { side: { ink: cream }, bottom: true });
      plain(b, set, deep);
      for (let y = -28; y < GATE.y - 4; y += 4) b.quad([-6.6, y, 0.012], [6.6, y, 0.012], [6.6, y + 2, 0.012], [-6.6, y + 2, 0.012]);
      for (const e of [1, -1]) plain(b, set, red).box(Math.min(e * 6.2, e * 6.7), -30, 0, Math.max(e * 6.2, e * 6.7), GATE.y - 3, 0.5, { side: { ink: red } });
      for (let y = -20; y < GATE.y - 4; y += 9) for (const e of [1, -1]) plain(set.at(0, 0).free(), set, C.c).lathe([[0.7, -9], [0.7, -0.9]], 14, (p, q, z) => [e * 5 + p, y + q, z]);
      bulkhead(set, at, { wall: red, layer: LAYER.wall + 2, hoop: cream, bolt: blue, low: -9, tile: 9 });
      iris(set, gears, at, [yellow, red], blue);
      plain(set.at(0, 0).free(), set, INK.black).box(-9, GATE.y + 2.2, -9, 9, GATE.y + 2.4, 10, { side: { ink: INK.black } });
      target(set, gears, to, [0, GATE.y - 3.4, 0], 1, yellow);
      for (const e of [1, -1]) for (let y = -12, i = 0; y < 34; y += 11, i++) {
        const c = set.at(e * 20, e).free();
        block(c, set, { w: 9, d: 9.4, h: 17 + ((i * 7) % 3) * 4, z: -9, x: e * 17, y, layer: LAYER.wall + ((i + (e > 0 ? 0 : 2)) % 5), tile: 7, roof: C.a, trim: C.c, s: i, fx: O });
      }
    },
    look: { floor: [3, 6, 0, 0], ground: -9, sunk: false, squat: 0, sky: (t) => { const [a, b] = t > 8766 ? [yellow, orange] : t > 8739 ? [cream, tint] : [red, orange]; return { top: a, low: b, rays: [0, 0, 24, 0.5], horizon: 0.3 }; }, tints: [blue, deep, yellow] },
  }) };
};
// 闸里面。先只看见圆孔里亮着的外头，球从孔里飞出来，落地那一刻闸合上，全黑
const vault = (enter) => {
  const [from, to] = [8793, 8955];
  const deck = 5; // 外面的桥面比里面的地高多少
  const eye = [0, 0, deck + GATE.up];
  const g = (2 * deck) / 17 ** 2;
  const fly = (t) => { const k = t - 8820; const pass = 10; return k < pass ? deck + 0.4 * smooth(k / pass) : Math.max(0, deck + 0.4 - ((deck + 0.4) / (27 - pass) ** 2) * (k - pass) ** 2); };
  const bounce = (t) => { let [a, n, h] = [8847, 15, 0.9]; for (; n > 3; a += n, n *= 0.6, h *= 0.36) if (t < a + n) return 4 * h * ((t - a) / n) * (1 - (t - a) / n); return 0; };
  const level = { 8820: 'mid', 8847: 'big', 8901: 'mid', 8929: 'mid' };
  const spots = { bat: { x: 3.4, y: 7.7, hand: 1 } };
  const back = glide([[from, -30, 6.2, -5, 24], [8812, -30, 6.2, -6, 24], [8850, -30.5, 6, -11, 24.5], [8900, -39, 4.6, -11.5, 28], [to, -48, 4, -12, 30]]);
  const wide = (t) => { const [y, z, p, f] = back(t); return pitched([0, y, z], p, f); };
  const play = new Rally({ drag: 0.032, spots, nodes: [
    { at: from, p: [0, 3.4], by: 'flag', n: [0, 1], rise: () => deck, high: deck, drag: 0.02, gone: from + 5, show: { stay: false } },
    { at: 8820, on: 'bat', deg: -90, d: 3.4, by: 'bat', rise: fly, high: deck, drag: 0 },
    { at: 8847, p: [0.3, -11.4], by: 'floor', n: [0, 1], rise: bounce, show: { push: [0, 0, 1] } },
    { at: 8901, p: [5, -21.5], by: 'post' },
    { at: 8929, p: [-5, -26], by: 'post' },
    { at: to, p: under(wide(to), [0.42, 0.62]).slice(0, 2) },
  ] });
  const ball = (t) => play.at(clamp(t, from, to)).p;
  const cam = dock(wide, enter, ball, from, 26);
  const hits = strikes(play, level);
  const dark = (t) => {
    if (t < 8847) return 1;
    const flash = [[8874, 0.18, 9], [8901, 0.7, 16], [8929, 0.7, 16]].reduce((m, [f, a, n]) => (t > f ? Math.max(m, a * Math.exp(-(t - f - 1) / n)) : m), 0);
    return Math.max(0.24, flash, 1 - (t - 8847) / 5);
  };
  return { name: 'vault', play, hits, covers: ['floor'], ...lens(play, hits, [{ from, cam }], enter), stage: (film) => room(film, {
    play, hits, C: N, seed: 97, ground: { x0: -46, x1: 46, y0: -90, y1: 0.4 }, key: [-0.3, -0.62, 0.72], gear: { bat: { rest: 30, z: deck, home: 180 } },
    build(set, gears, C) {
      bulkhead(set, eye, { wall: deep, hoop: blue, bolt: cream, low: 0 });
      iris(set, gears, eye, [blue, deep], cream);
      // 孔里看见的外头：桥面、天和拨板
      const b = set.at(0, 0).free();
      const lit = { cls: CLS.BURST, s: 1, id: set.id() }; // 外头不受厅里的光管，条纹之间也不勾线
      plain(b, set, blue, lit).box(-6.6, 1.5, deck - 0.9, 6.6, 60, deck, { side: { ink: red } });
      plain(b, set, red, lit);
      for (let y = 6; y < 58; y += 6) b.quad([-6.6, y, deck + 0.02], [6.6, y, deck + 0.02], [6.6, y + 2, deck + 0.02], [-6.6, y + 2, deck + 0.02]);
      target(set, gears, from, [0, 2.9, deck], -1, yellow);
      // 厅里两排立柱
      for (const e of [1, -1]) for (let y = -6, i = 0; y > -80; y -= 9, i++) {
        const c = set.at(e * 10, e).free();
        plain(c, set, C.a).lathe([[1.5, 0], [1.5, 0.5], [1.05, 0.8], [1.05, 13], [1.6, 13.6], [1.6, 14.4]], 22, (p, q, z) => [e * 9.6 + p, y + q, z]);
        plain(c, set, C.d).lathe([[1.08, 5], [1.08, 6.2]], 22, (p, q, z) => [e * 9.6 + p, y + q, z]);
        block(c, set, { w: 3, d: 8.8, h: 18, x: e * 15, y: y - 4.4, layer: LAYER.wall + 1 + (i % 4), tile: 6, roof: C.a, trim: C.c, s: i, fx: O });
      }
    },
    light: () => 0,
    look: { level: dark, floor: [2, 6, 0, 0], squat: 0, sunk: false, edge: 1, tints: [deep, blue, yellow], sky: (t) => (t < 8847 ? { top: yellow, low: orange, rays: [0, 0, 24, 0.6], horizon: 0.3 } : { top: INK.black, low: INK.black, rays: [0, 0, 18, 0] }) },
  }) };
};
export const city = suite([blocks, house, avenue, roofs, boards, eyelid, vault], () => square.rooms().at(-1).exit);
