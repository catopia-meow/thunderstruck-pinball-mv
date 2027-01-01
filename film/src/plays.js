// 台面上三场戏的球路和机关动作：主歌一、第二次副歌的俯瞰、终段的后退和断电。三场用同一张总平面，主歌一放大了拍。
// 撞点从重音帧和受力面反解，球速的改变量沿着受力面的法线。改了总平面要重解。
import { Travel } from './score.js';
import { BOB, NOSE, ZOOM } from './plan.js';
import { DOOR, Route, along, blade, contacts, curve, driven, field, glide, lanes, part, path, roll, run, shoot, staged, strikes, wall } from './route.js';
import { clamp, mix, smooth } from './timeline.js';

const rad = (d) => (d * Math.PI) / 180;
// 沿轨跑的时候，低鼓上蹿一下。起止时刻不变
const pulse = (score, t0, t1, k) => { const go = new Travel(score, [[t0, t0], [t1, t1]], { surge: k }); return (t) => go.at(clamp(t, t0, t1)); };
// 针从 a 帧起用 n 帧伸出，b 帧起收回
const pop = (t, a, b, n = 6, m = 7) => (t < b ? 1 - (1 - clamp((t - a) / n)) ** 1.8 : 1 - smooth((t - b) / m));
// 回收门的那一横贴着球面，被顶到多高，单位是度。y 是球心在门的来路一侧多远。够不着球就是 -1
const lifted = (y) => {
  const [k, z] = [DOOR.half + 0.5, DOOR.top - 0.5];
  const r = Math.hypot(y, z);
  const c = (r * r + DOOR.long ** 2 - k * k) / (2 * r * DOOR.long);
  return c > 1 ? -1 : (Math.atan2(-y, z) + Math.acos(c)) / rad(1);
};
// 门垂着的时候，球从来路碰上它，球心在哪
const GATE_IN = part('gate').y + Math.sqrt((DOOR.half + 0.5) ** 2 - (0.5 - DOOR.top + DOOR.long) ** 2);
// 球过去以后，门自己落下来晃几下
const door = (route, times) => (t) => {
  let v = 0;
  for (const at of times) {
    if (t < at) continue;
    let last = at;
    for (let k = at; k <= Math.min(t, at + 40); k += 0.25) if (lifted(route.spot(k)[1] - part('gate').y) >= 0) last = k;
    const [now, top] = [t, last].map((k) => lifted(route.spot(k)[1] - part('gate').y));
    v = now >= 0 ? now : top * Math.exp(-(t - last) / 9) * Math.cos((t - last) * 0.33);
  }
  return v;
};

// 弹簧推杆。球滚到座上停一下，at 帧被推出去
export const SEAT = 1.7; // 停在推杆前的球心
export const plunger = (kicks) => (t) => {
  let v = 0;
  for (const at of kicks) { const k = t - at; if (k > -18 && k < 40) v = k < -2 ? -0.5 * smooth((k + 18) / 12) : k < 0 ? 0.25 * k : k < 2 ? 0.21 * k : 0.42 * Math.exp(-(k - 2) / 7) * Math.cos((k - 2) * 0.6); }
  return SEAT - 0.5 + v;
};

// 升降柱：a 帧起从台面里升起来，升到 h 高，b 帧起落回去
const rise = (t, a, b, h) => (t < a ? -0.1 : t < b ? mix(-0.1, h, 1 - (1 - clamp((t - a) / 7)) ** 2.4) : mix(h, -0.1, smooth((t - b) / 9)));

// ── 俯瞰：F9761 撞上主撞针弹回坡道，绕过机头弯慢下来，被侧针顶进弹射区。胶圈桩、计分轮、音箱、升降柱一样接一样，
// 每下都在它快停的时候再抽一把，最狠的是计分轮，球横穿整张台面。升降柱把球送到左拨板上，磕一下，再被一板打回坡道 ──
function over(score) {
  const [c, L] = [contacts(1), lanes(1)];
  const { orbit, ramp } = L;
  const { rally, blades, legs } = field(1, [
    { at: 9823, p: c.nose, by: 'side', g: [-0.0005, 0], drag: 0.06 },
    { at: 9850, kick: 0.6, on: 'C', deg: -7.2, by: 'post', g: [-0.0031, 0], drag: 0.06 },
    { at: 9878, on: 'wheel', deg: 177.53, by: 'wheel', g: [0, 0], drag: 0.085 },
    { at: 9906, on: 'speaker', u: 0.516, by: 'cone', g: [-0.0027, 0], drag: 0.06 },
    { at: 9932, on: 'P', deg: 199.4, by: 'post', g: [-0.006, 0], drag: 0.06 },
    { at: 9960, on: 'left', u: 0.74, by: 'rest', rub: 1.08, g: [-0.005, 0], drag: 0.01 },
    { at: 9986, shot: 0, d: 2.45, by: 'left', g: [0, 0], drag: 0 },
    { at: 9999, p: [16.4, 8] },
  ]);
  const route = new Route([
    run(ramp, 9740, 4, 9761, -0.6, -0.1, -0.3),
    run(ramp, 9761, -0.6, 9764, -0.6, 0), // 撞上顿三帧，和停顿段最后一镜接上
    ...glide(9764, [[ramp, -0.6, ramp.length], [orbit, orbit.near(37, 13), orbit.near(...c.nose)]], 9823, 1.05, 0.24),
    ...legs,
    run(ramp, 9999, 0, 10068, 18.6, 0.41, 0.4),
    run(ramp, 10068, 18.6, 10080, 23.4, 0.4, 0.4),
  ], 1);
  return {
    route, zoom: 1, from: 9761, to: 10068, struck: rally.hits.map((n) => [n, rally]),
    hits: [[9761, '主撞针'], [9823, '侧针'], [9850, '胶圈桩'], [9878, '计分轮'], [9906, '音箱'], [9932, '升降柱'], [9960, '左拨板'], [9986, '左拨板']],
    state: {
      flip: (i, t) => blade(i, ...blades[i])(t),
      // 球一离开坡道口，主撞针就退到台面以下，一直到片尾都不再伸出来
      up: (id, t, n) => (id === 'mainpin' ? mix(1.8, -0.1, smooth((t - 9766) / 9)) : id === 'rise' && n ? rise(t, 9912, 9948, 1.5) : -0.1),
      side: (t) => (t < 9800 ? 0 : pop(t, 9812, 9834)), gate: () => 0, plunger: () => SEAT - 0.5,
    },
  };
}

// ── 终段：第一轮从侧针打进弹射区，胶圈桩、音箱、计分轮、弹弓隔着台面对打，左拨板把球送上坡；坡顶差一口气，被踢板抽过去，
// 绕一大圈落进回收槽。推杆再送一程，路边的踢板一下下抽着它跑回侧针。第二轮更重，拨板一记长射，计分轮和音箱来回轰，
// 最后撞上从头顶放下来的倾斜摆锤，摆杆碰到铜圈，断电。球顺坡滚回失灵的拨板，从缺口落进回收门 ──
// 摆锤：F16768 起从头顶放下来，正好挡在球回来的路上。F16819 挨了一下往后荡开，摆杆磕在铜圈上，再慢慢停住。返回离台面多高、荡开多远
export const bob = (t) => {
  const k = clamp((t - 16768) / 17);
  const z = t < 16768 ? 60 : 16 * (1 - k) ** 2 + (t > 16785 ? 0.5 * Math.exp(-(t - 16785) / 5) * Math.abs(Math.sin((t - 16785) * 0.45)) : 0);
  const n = t - 16819;
  return [z + 0.08, n <= 0 ? 0 : n < 2 ? 0.36 * n : 0.72 * Math.exp(-(n - 2) / 34) * Math.cos((n - 2) * 0.155)];
};
function back(score) {
  const [c, L] = [contacts(1), lanes(1)];
  const { orbit, ramp, slot } = L;
  const nose = orbit.near(...c.nose);
  const go = (drag, k = 0) => ({ drag, g: [-k, 0] });
  const one = field(1, [
    { at: 16055, p: c.nose, by: 'side', ...go(0.04513, 0.00137) },
    { at: 16069.97, on: 'skirt', u: 0.4322, by: 'skirt', soft: 0.6614, rub: 0.1, ...go(0.01482, 0.00005) },
    { at: 16082, on: 'C', deg: 215.81, by: 'post', ...go(0.05000, 0.00000) },
    { at: 16109, on: 'speaker', u: 0.6623, by: 'cone', ...go(0.03999, 0.00452) },
    { at: 16117.5, on: 'skirt', u: 0.3085, by: 'skirt', soft: 0.4528, rub: 0.1, ...go(0.05000, 0.00407) },
    { at: 16135, on: 'wheel', deg: 201.80, by: 'wheel', ...go(0.00598, 0.00408) },
    { at: 16137.73, on: 'skirt', u: 0.6118, by: 'skirt', soft: 0.5464, rub: 0.1, ...go(0.04198, 0.00020) },
    { at: 16161, on: 'targets', u: 0.9390, by: 'targets', ...go(0.02092, 0.00193) },
    { at: 16187, on: 'sling', u: 0.7735, by: 'sling', ...go(0.05000, 0.00156) },
    { at: 16194.75, on: 'inlane', u: 0.0534, by: 'inlane', soft: 0.4500, rub: 0.1, ...go(0.05000, 0.00107) },
    { at: 16214, shot: 0, d: 2.173, by: 'left', ...go(0) },
    { at: 16224, p: [16.4, 8] },
  ]);
  const two = field(1, [
    { at: 16555, p: c.nose, by: 'side', ...go(0.06, 0.00167) },
    { at: 16582, on: 'C', deg: 331.96, by: 'post', ...go(0.06, 0.00649) },
    { at: 16595, on: 'skirt', u: 0.7112, by: 'skirt', soft: 0.5533, rub: 0.1, ...go(0.06, 0.0065) },
    { at: 16608, on: 'wheel', deg: 207.99, by: 'wheel', ...go(0.06, 0.00305) },
    { at: 16610.08, on: 'skirt', u: 0.6545, by: 'skirt', soft: 0.5372, rub: 0.1, ...go(0.04006, 0.00629) },
    { at: 16634, on: 'targets', u: 0.9471, by: 'targets', ...go(0.0366, 0.00407) },
    { at: 16660, on: 'sling', u: 0.4847, by: 'sling', kick: 0.6, ...go(0.06, 0.00218) },
    { at: 16687, on: 'left', u: 0.13, by: 'rest', rub: 1, ...go(0.01, 0.005) },
    { at: 16713, shot: 0, d: 1.2, by: 'left', ...go(0.03000, 0.00600) },
    { at: 16739, on: 'wheel', deg: 183.85, by: 'wheel', ...go(0.05000, 0.00000) },
    { at: 16766, on: 'speaker', u: 0.9148, by: 'cone', ...go(0.05000, 0.00600) },
    { at: 16770.06, on: 'skirt', u: 0.0976, by: 'skirt', soft: 0.5260, rub: 0.1, ...go(0.05000, 0.00600) },
    { at: 16793, on: 'wheel', deg: 181.90, by: 'wheel', ...go(0.01400, 0.00000) },
    { at: 16819, p: [BOB.x + Math.sqrt((0.5 + BOB.r) ** 2 - 0.06 ** 2), BOB.y - 0.06] },
  ]);
  // 坡道爬到坡顶差一口气，往回溜之前被路边的踢板抽过去。机头弯外侧那根两趟都用，所以两趟挨抽的地方一样
  const [crest, bend] = [9.3, 33.1];
  const [low, high] = [[slot, SEAT - 0.5, slot.length], [orbit, orbit.near(18, 3.2), nose]];
  const join = orbit.near(37, 13);
  const push = staged(16267, [[ramp, crest, ramp.length], [orbit, join, bend]], [[16267.001, -1, 0]], 16292, { drag: 0.03, wide: 0.12, side1: -0.12 });
  const over = staged(16292, [[orbit, bend, orbit.length]], [[16292.001, -1, 0]], 16378, { drag: 0.012, wide: 0.12, side0: -0.12 });
  const [s0, s1] = [SEAT - 0.5, slot.length - (SEAT - 0.5) - high[1]];
  const lap = staged(16423, [low, high], [[16449, -1, 13.4 - s0], [16476, -1, s1 + 11.6], [16502, -1, s1 + 20.6], [16529, -1, s1 + bend]], 16555, { drag: 0.03, wide: 0.12 });
  // 断电以后：从摆锤上轻轻弹开，往上坡蹭一小截再顺坡滚回来，贴着失灵的拨板滑到尖上，从两板之间掉下去
  const start = two.rally.nodes.at(-1).p;
  const home = roll(16819, start, 16965, c.left(240, 1), { a: [-0.0018, 0] });
  const v0 = along(240, home.v(16965)) * 0.8;
  const slide = (t) => 1 + v0 * (t - 16965) + 0.0002 * (t - 16965) ** 2;
  let tip = 16965;
  while (slide(tip) < 2.65) tip += 0.05;
  const v = v0 + 0.0004 * (tip - 16965);
  const route = new Route([
    ...glide(15960, [[orbit, orbit.near(18.9, 3.2) - 7, nose]], 16055, 0.5, 0.42, pulse(score, 15960, 16055, 0.9)),
    ...one.legs,
    run(ramp, 16224, 0, 16267, crest, 0.62, 0.02), ...push.slice(-2), ...over.slice(-1),
    curve(16378, [2.7, 10.4], [0, -over.last], 16397, [2.55, GATE_IN], [0, -0.33]),
    curve(16397, [2.55, GATE_IN], [0, -0.2], 16410, [2.45, 1.52], [-0.05, -0.02]),
    curve(16410, [2.45, 1.52], [-0.05, 0], 16420, [SEAT, 1.5], [-0.08, 0]),
    curve(16420, [SEAT, 1.5], [0, 0], 16423, [SEAT, 1.5], [0, 0]),
    ...lap,
    ...two.legs,
    home,
    path(16965, tip, (t) => c.left(240, slide(t))),
    curve(tip, c.left(240, 2.65), [-0.5 * v, -0.866 * v], 17000, [8.6, 6.98], [-0.12, -0.012]),
    curve(17000, [8.6, 6.98], [-0.12, -0.012], 17043, [2.221, 5.5], [-0.14, -0.06]),
    curve(17043, [2.221, 5.5], [0.025, -0.08], 17069, [2.5, GATE_IN], [0, -0.11]),
    curve(17069, [2.5, GATE_IN], [0, -0.09], 17085, [2.75, 1.5], [0.116, -0.02]),
    run(slot, 17085, 2.25, 17120, 5.7, 0.116, 0.09),
  ], 1);
  const swing = door(route, [16397, 17069]);
  const name = (n) => ({ side: '侧针', skirt: '坡道裙板', wheel: '计分轮', cone: '音箱', targets: '落靶', sling: '右侧弹弓', inlane: '拨板导轨', left: '左拨板', rest: '左拨板', post: '胶圈桩' }[n.by]);
  return {
    route, zoom: 1, from: 15976, to: 17085,
    struck: [one, two].flatMap((f) => f.rally.hits.map((n) => [n, f.rally])),
    paddles: [[16267, 0.02, push.speeds[0][2]], [16292, push.last, over.speeds[0][2]], ...lap.speeds],
    hits: [...[...one.rally.hits, ...two.rally.hits].map((n) => [n.at, name(n), Boolean(n.soft)]), [16397, '回收门'], [16423, '推杆'], [16819, '倾斜摆锤'], [16965, '左拨板'], [17069, '回收门']].sort((p, q) => p[0] - q[0]),
    state: {
      flip: (i, t) => blade(i, ...one.blades[i], ...two.blades[i])(t),
      up: () => -0.1,
      side: (t) => Math.max(...[16055, 16555].map((k) => (t < k - 12 ? 0 : pop(t, k - 11, k + 11)))),
      gate: swing, plunger: plunger([16423]), bob,
    },
  };
}

// ── 主歌一：路边的小拨板一下下抽着球绕到岔口，侧针把它砸进弹射区，在两根升降柱、胶圈桩和计分轮之间连撞，
// 轰一声被音箱顶回来，再被挡针一记打回拨板，险些落进缺口，缓过来打上坡道，坡顶还差一口气，被踢板送过去 ──
// 每一串里主动的机关打一下就猛冲出去，两下重音之间让球在裙板、导轨、护栏上自己弹一次
function yard(score) {
  const zoom = ZOOM;
  const [c, L] = [contacts(zoom), lanes(zoom)];
  const { slot, orbit, ramp } = L;
  const mid = c.nose[1];
  // 侧针从外侧斜着捅下来，捅到球的那一刻伸出几分
  const nose = [26.9, mid];
  const [ux, uy] = [NOSE.tip[0] - NOSE.from[0], NOSE.tip[1] - NOSE.from[1]];
  const near = (k) => { const [x, y] = NOSE.at(k); return Math.hypot(nose[0] - x, nose[1] - y) - NOSE.r - c.beta; };
  let [lo, hi] = [0.2, 0.95];
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (near(m) > 0) lo = m; else hi = m; }
  const poke = lo;
  const top = NOSE.at(poke);
  const n0 = [nose[0] - top[0], nose[1] - top[1]].map((v) => v / Math.hypot(nose[0] - top[0], nose[1] - top[1]));

  const lane = driven(3880, [[slot, 3.3 * zoom, slot.length], [orbit, orbit.near(18 * zoom, 3.2 * zoom), orbit.near(nose[0] * zoom, nose[1] * zoom)]], 4283, 0.5,
    [[3958, -1, 1.1], [4012, 1], [4067, -1], [4121, 1], [4174, -1, 0.9], [4228, 1, 0.9]], { drag: 0.022 });
  const [gx] = [-0.0008];
  const slope = { g: [gx, 0], drag: 0.02 };
  const soft = 0.7;
  const pit = field(zoom, [
    { at: 4283, p: nose, by: 'side', n: n0 },
    { at: 4305, on: 'skirt', u: 0.6, by: 'skirt', soft },
    // 三根柱子 54 帧里连打五下。每根的撞环要 20 帧才缩回去，下一根接上时上一根还顶在外头。打完猛冲出去，一路慢下来
    { at: 4336, on: 'C', deg: -45, by: 'post', rest: 20 }, { at: 4350, on: 'E', deg: 200, by: 'post', rest: 20 }, { at: 4364, on: 'A', deg: -35, by: 'post', rest: 20 },
    { at: 4377, on: 'E', deg: 150, by: 'post', rest: 20 }, { at: 4390, on: 'C', deg: 10, by: 'post', rest: 20, drag: 0.05 },
    { at: 4417, on: 'skirt', u: 0.68, by: 'bar', kick: 0.5, drag: 0.045 }, // 裙板里的弹条把它反打回来
    { at: 4444, on: 'wheel', deg: 190, by: 'wheel' },
    { at: 4498, on: 'P', deg: 0, by: 'post' },
    { at: 4511, on: 'skirt', u: 0.3, by: 'skirt', soft: 0.8 },
    { at: 4553, on: 'E', deg: 230, by: 'post' },
    { at: 4570, on: 'skirt', u: 0.6, by: 'skirt', soft },
    { at: 4607, on: 'C', deg: -46, by: 'post' },
    { at: 4628, on: 'skirt', u: 0.62, by: 'skirt', soft },
    { at: 4660, on: 'wheel', deg: 185, by: 'wheel' },
    { at: 4714, on: 'speaker', u: 0.35, by: 'cone' },
    { at: 4752, on: 'skirt', u: 0.61, by: 'skirt' },
    { at: 4768, on: 'wheel', deg: 213, by: 'wheel' },
    { at: 4772, on: 'skirt', u: 0.69, by: 'skirt', soft },
    { at: 4795, on: 'P', deg: 0, by: 'post', pull: 0, kick: 0.12 }, // 柱子没使劲，球自己弹开
    { at: 4822, on: 'C', deg: 230, by: 'post' },
    { at: 4841, on: 'skirt', u: 0.28, by: 'skirt', soft },
    { at: 4876, on: 'P', deg: 0, by: 'post' },
    { at: 4903, on: 'E', deg: 225, by: 'post' },
    { at: 4914, on: 'skirt', u: 0.55, by: 'skirt', soft },
    { at: 4930, on: 'C', deg: -70, by: 'post', drag: 0.045 },
    { at: 4953, on: 'skirt', u: 0.65, by: 'skirt', soft },
    { at: 4984, on: 'wheel', deg: 190, by: 'wheel' },
    { at: 5039, d: 1.7, shot: 0, by: 'left' },
    { at: 5057, on: 'lip', u: 0.8, by: 'lip', soft },
    { at: 5092, d: 1.4, shot: 1, by: 'right' },
    { at: 5146, on: 'stop', deg: 166, by: 'stop' },
    { at: 5167, p: c.left(240, 0.3), by: 'left' },
  ], slope);
  // 挡针把球打回来，落在左拨板根上，小跳两下，顺着板面往下滚，滚到半截被抽出去
  const [d0, d1] = [0.3, 1.9];
  const fall = pit.rally.legs.at(-1).v(5167);
  const [v0, v1] = [Math.max(0.03, along(240, fall)), 0.045];
  const rolling = (t) => { const [n, k] = [5199 - 5167, (t - 5167) / 32]; return mix(d0, d1, k * k * (3 - 2 * k)) + n * k * (1 - k) * ((1 - k) * v0 - k * v1); };
  const hop = (t, at, n, h) => { const k = clamp((t - at) / n); return 4 * h * k * (1 - k); };
  const flat = [Math.cos(rad(-30)), Math.sin(rad(-30))]; // 垂着的板面朝哪
  const land = (t) => { const [x, y] = c.left(240, rolling(t)); const h = hop(t, 5167, 11, 0.24) + hop(t, 5178, 7, 0.07); return [x + flat[0] * h, y + flat[1] * h]; };
  const gate = field(zoom, [
    { at: 5199, d: d1, shot: 0, by: 'left', slide: v1 },
    { at: 5243, on: 'lip', u: 0.5, by: 'lip', soft },
    { at: 5254, on: 'sling', u: 0.85, by: 'sling' },
    { at: 5282, on: 'inlane', u: 0.3, by: 'inlane', soft },
    { at: 5308, d: 1.2, shot: 0, by: 'left' },
    { at: 5324, on: 'stop', deg: 183, by: 'stop', soft: 0.85, drag: 0.034 },
    { at: 5361, d: 2.45, shot: 1, by: 'right', g: [-0.0085, 0], drag: 0, hold: 16, back: 18 },
    { at: 5416, p: c.left(295, 1.3), by: 'left' },
  ], slope);
  const go = shoot(0, { at: 5578, d: 1.9, to: [16.4, 8], till: 5604, a: [-0.001, 0], zoom, hold: 14, back: 20 });
  // 左拨板抬起来接球，F5497 放下。F5524、5551 各颠球一下，第三次落回来正好挨上 F5578 那记重的
  const grip = { turn: (t) => (t < 5361 ? 0 : t < 5497 ? 55 * (1 - (1 - clamp((t - 5361) / 9)) ** 2) : 55 * (1 - smooth((t - 5497) / 11))) };
  const HOP = 0.52; // 颠起来多高，按总平面算
  const PAT = [[5500, 0], [5524, 0.42], [5551, 1.1], [5578, 1.9]]; // 每次落在板上离转轴多远
  const pat = PAT.slice(1, 3).map(([at, d]) => { const deg = ((4 * HOP) / 27 / (d + 0.1)) * 0.8 * 57.3; return { turn: (t) => { const k = t - at; return k < 0 || k > 16 ? 0 : k < 2.4 ? deg * k : deg * 2.4 * (1 - smooth((k - 2.4) / 13)); } }; });
  // 接住以后先轻轻弹一下，顺着板面滚向转轴，夹在拨板和导轨之间停住
  const guide = wall('inlane');
  const gap = (d) => { const [x, y] = c.left(295, d); const [[ax, ay], [bx, by]] = guide.line; return Math.abs((x - ax) * (by - ay) - (y - ay) * (bx - ax)) / Math.hypot(bx - ax, by - ay) - guide.w - c.beta; };
  let [rest, clear] = [0, 1.3];
  for (let k = 0; k < 40; k++) { const m = (rest + clear) / 2; if (gap(m) > 0) clear = m; else rest = m; }
  rest = clear;
  const cradle = c.left(295, rest);
  const up = [Math.cos(rad(25)), Math.sin(rad(25))]; // 抬起的板面朝哪
  const slide = Math.max(-0.04, along(295, gate.rally.legs.at(-1).v(5416)));
  const settle = (t) => {
    const k = (t - 5416) / 54;
    const d = mix(1.3, rest, k * k * (3 - 2 * k)) + 54 * k * (1 - k) * ((1 - k) * slide + k * 0.012);
    const [x, y] = c.left(295, d);
    const h = hop(t, 5416, 20, 0.16) + hop(t, 5436, 11, 0.05);
    return [x + up[0] * h, y + up[1] * h];
  };
  // 顶到导轨，往回轻弹一下再停稳
  const still = (t) => { const [x, y] = c.left(295, rest + hop(t, 5470, 14, 0.09) + hop(t, 5484, 9, 0.03)); return [x, y]; };
  // 板子放下以后先绕过转轴，再沿板面滚下来
  const [px, py] = [10.4, 10.55];
  const R = 0.53 + c.beta;
  const [r0, turn] = [Math.hypot(cradle[0] - px, cradle[1] - py), Math.atan2(cradle[1] - py, cradle[0] - px)];
  const level = c.left(240, 0);
  const arc = R * (turn - Math.atan2(level[1] - py, level[0] - px));
  const down = (t) => { const s = (arc + PAT[1][1]) * smooth((t - PAT[0][0]) / 24); const [r, a] = [mix(r0, R, smooth(s / arc)), turn - s / R]; return s < arc ? [px + Math.cos(a) * r, py + Math.sin(a) * r] : c.left(240, s - arc); };
  // 颠起来的那两下：离开板面再落回来，顺着坡往板尖挪
  const toss = (i) => (t) => {
    const [[t0, d0], [t1, d1]] = [PAT[i], PAT[i + 1]];
    const k = (t - t0) / (t1 - t0);
    const [x, y] = c.left(240, mix(d0, d1, k * (0.25 + 0.75 * k)));
    const h = 4 * HOP * k * (1 - k);
    return [x + flat[0] * h, y + flat[1] * h];
  };
  // 上坡越滚越慢，差一点上不去，往回溜了一截，一边溜一边靠到坡边的踢板上，F5739 被它抽过坡顶
  const crest = driven(5739, [[ramp, 9.1 * zoom, 19 * zoom]], 5806, 0, [[5739.001, -1]], { drag: 0.012, side0: -0.72 });
  const route = new Route([
    ...lane, ...pit.legs, path(5167, 5199, land), ...gate.legs,
    path(5416, 5470, settle), path(5470, 5500, still), path(5500, 5524, down), path(5524, 5551, toss(1)), path(5551, 5578, toss(2)),
    ...go.legs,
    run(ramp, 5604, 0, 5700, 9.5 * zoom, 0.6, 0), { ...run(ramp, 5700, 9.5 * zoom, 5739, 9.1 * zoom, 0, -0.045), side: (t) => -0.72 * smooth((t - 5700) / 39) },
    ...crest.slice(-1),
  ], zoom);
  const paddles = [...lane.speeds, ...crest.speeds.map(([, a, b]) => [5739, a, b])];
  return {
    route, zoom, from: 3891, to: 5794, nose, cradle, paddles,
    struck: [pit, gate].flatMap((f) => f.rally.hits.map((n) => [n, f.rally])),
    // 第四次撞响计分轮，坡道通了。C04 挡针抬起来又断掉，C05 才放行
    open: (t) => (t >= 4984 && t < 5119) || t >= 5551,
    hits: [[4283, '侧针'], ...[...pit.rally.hits, ...gate.rally.hits].filter((n) => n.at > 4283 && n.at !== 5416).map((n) => [n.at, { skirt: '坡道裙板', bar: '裙板弹条', wheel: '计分轮', cone: '音箱', lip: '坡道口护栏', sling: '右侧弹弓', inlane: '拨板导轨', stop: '挡针', left: '左拨板', right: '右拨板' }[n.by] ?? (n.on === 'E' || n.on === 'P' ? '升降柱' : '胶圈桩'), Boolean(n.soft) || [4752, 4795, 5167].includes(n.at)]),
      [5416, '左拨板'], [5470, '拨板导轨'], [5524, '左拨板'], [5551, '左拨板'], [5578, '左拨板']],
    state: {
      flip: (i, t) => blade(i, ...(i ? [...pit.blades[1], ...gate.blades[1]] : [...pit.blades[0], ...gate.blades[0], grip, ...pat, go]))(t),
      up: (id, t, n) => (id === 'stop' ? rise(t, 5119, 5551, 1.35) : id === 'rise' ? (n ? Math.max(rise(t, 4470, 4516, 1.5), rise(t, 4776, 4884, 1.5)) : rise(t, 4256, 5000, 1.5)) : -0.1),
      // 侧针先探个头，F4283 猛地捅下来
      side: (t) => (t < 4256 || t > 4316 ? 0 : t < 4277 ? 0.3 * (1 - (1 - clamp((t - 4256) / 8)) ** 2) : t < 4283 ? mix(0.3, poke, ((t - 4277) / 6) ** 3) : t < 4286 ? mix(poke, 1.12, 1 - (1 - (t - 4283) / 3) ** 2) : 1.12 * (1 - smooth((t - 4296) / 12))),
      gate: () => 0,
    },
  };
}

let memo;
// 接触表 hits 每项 [帧, 撞什么, 是不是自然回弹]。
// met 之外再给一个量缝隙的函数：第 m 次接触的那个面，t 帧离球面还有多远
const met = (play) => ({ ...play, met: strikes(play), gaps: (m, t) => { const [x, y] = play.route.spot(t); return m.from.gap(x, y, t) * play.zoom; } });
export const plays = (score) => (memo?.score === score ? memo : (memo = { score, over: met(over(score)), back: met(back(score)), yard: met(yard(score)) }));
