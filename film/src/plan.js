// 台面总平面。单位是球径 D，40 × 19，原点在左下角，x 朝机头，也就是上坡方向，y 朝机台左侧。
// 俯瞰、收尾和主歌放大的台面共享同一组轮廓，底图与球路也从这里取数。
export const FIELD = { w: 40, h: 19 };
// 红轨：内槽半宽、红边外沿
export const TRACK = { half: 0.62, edge: 0.8, clear: 1.05 };
// 主歌一把同一张台面放大这么多倍来拍，零件之间的比例不变，球仍是一个 D
export const ZOOM = 2.42;

// 折点和转角半径。
// 发射槽从左下角的弹簧座起，出槽并进外轨。外轨走下边直道、机头弯、上边直道，到左端弯下来，落进回收槽。
// 坡道口正对两块拨板，球打得准就从这里上坡，绕回机头弯。
const SLOT = [[0.5, 1.5, 0], [10.6, 1.5, 3], [13.6, 3.2, 3], [18, 3.2, 0]];
const ORBIT = [[16, 3.2, 0], [37, 3.2, 3], [37, 17.7, 2.8], [2.7, 17.7, 2.8], [2.7, 10.4, 0]];
const RAMP = [[16.4, 8, 0], [37, 8, 3.2], [37, 13, 0]];

// 折线加转角半径，铺成一串细点
export function round(list, step = 0.1) {
  const n = list.length;
  const out = [];
  const line = (a, b) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const k = Math.max(1, Math.round(l / step));
    for (let i = 0; i < k; i++) out.push([a[0] + ((b[0] - a[0]) * i) / k, a[1] + ((b[1] - a[1]) * i) / k]);
  };
  const corner = (i) => {
    const [p, q, r] = [list[i - 1], list[i], list[i + 1]];
    const u = [p[0] - q[0], p[1] - q[1]];
    const v = [r[0] - q[0], r[1] - q[1]];
    const [lu, lv] = [Math.hypot(...u), Math.hypot(...v)];
    const a = Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1]) / lu / lv)));
    const t = Math.min(q[2] / Math.tan(a / 2), lu * 0.48, lv * 0.48);
    return { in: [q[0] + (u[0] / lu) * t, q[1] + (u[1] / lu) * t], out: [q[0] + (v[0] / lv) * t, q[1] + (v[1] / lv) * t], q };
  };
  const C = list.map((_, i) => (i > 0 && i < n - 1 ? corner(i) : { in: list[i], out: list[i], q: list[i] }));
  for (let i = 0; i < n - 1; i++) {
    const [a, b] = [C[i], C[i + 1]];
    line(a.out, b.in);
    // 转角用二次曲线，和圆角差别看不出来
    if (i + 1 < n - 1) for (let k = 0; k < 24; k++) {
      const w = k / 24;
      out.push([0, 1].map((d) => (1 - w) ** 2 * b.in[d] + 2 * w * (1 - w) * b.q[d] + w * w * b.out[d]));
    }
  }
  out.push(list.at(-1).slice(0, 2));
  return out;
}
export const slot = round(SLOT);
export const orbit = round(ORBIT);
export const ramp = round(RAMP);
export const lengths = (l) => l.reduce((m, p, i) => (m.push(i ? m[i - 1] + Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) : 0), m), []);

// 坡道离台面多高，按沿坡道的路程算：先爬上来，过了坡顶走平，进弯时落回外轨
export const RISE = { up: [1.2, 10.4], down: [13.4, 20.4], top: 1.6, soft: 1.6 };

// 红边断开的地方。side 1 是行进方向的左侧，也就是朝台面里的一侧
export const GAPS = {
  fork: { rail: 'orbit', side: 1, x: [25.9, 28.5], y: [16, 18] }, // 岔口，球从这里进开放弹射区
  merge: { rail: 'orbit', side: 1, x: [36, 37], y: [7.2, 12.9] }, // 坡道并进机头弯，两条轨夹在中间的红边都拆掉
  join: { rail: 'ramp', side: -1, x: [36.1, 38], y: [7, 13.2] },
  start: { rail: 'orbit', side: 1, x: [15.9, 18], y: [3, 4] },
  gate: { rail: 'slot', side: 1, x: [1.65, 3.45], y: [2, 3] }, // 回收门
};

// 两块拨板。pivot 是转轴，rest 是断电时的朝向，stroke 是抬起的角度，long 是转轴到尖端圆心，R、r 是两头的半径
export const FLIPPERS = [
  { id: 'left', pivot: [10.4, 10.55], rest: 240, stroke: 55, long: 2.7, R: 0.53, r: 0.29 },
  { id: 'right', pivot: [10.4, 3.55], rest: 120, stroke: -55, long: 2.7, R: 0.53, r: 0.29 },
];
// 侧针的针头：圆头，半径 r。从外轨外侧斜着伸进来，全伸出时球沿轨滚来正好撞在它的侧面，被推向岔口
export const NOSE = { r: 0.3, tip: [26.84, 17.93], from: [26.5, 19.2], at: (k) => [0, 1].map((i) => NOSE.from[i] + (NOSE.tip[i] - NOSE.from[i]) * k) };
// 导轨和胶圈：弹射区两侧的边、回收槽的边。w 是半厚
export const WALLS = [
  { id: 'kick', line: [[21.4, 16.8], [19.65, 15.0]], w: 0.14 }, // 外轨到落靶
  { id: 'link', line: [[15.55, 13.15], [14.8, 13.3]], w: 0.14 }, // 落靶到音箱
  { id: 'inlane', line: [[13.8, 10.3], [10.95, 10.95]], w: 0.14 }, // 音箱下沿到左拨板的转轴，把滚下来的球领到拨板上
  { id: 'skirt', line: [[17.2, 8.71], [33.2, 8.71]], w: 0.09 }, // 坡道朝里一侧的裙板，从台面立到坡道底，外面包胶圈
  { id: 'lip', line: [[16.4, 7.05], [16.15, 4.05]], w: 0.14 }, // 坡道口下沿到外轨，把线圈隔在外面
  { id: 'sling', line: [[15.9, 4.95], [12.7, 4.3], [12.2, 3.75]], w: 0.16 }, // 右侧弹弓
  { id: 'upper', line: [[9.75, 11.0], [3.55, 10.55]], w: 0.14 }, // 回收槽上沿
  { id: 'lower', line: [[9.35, 4.1], [8.75, 5.0], [3.95, 5.0], [3.6, 4.6], [3.6, 2.75]], w: 0.14 }, // 回收槽下沿，隔开灯排
  { id: 'back', line: [[1.9, 10.4], [1.62, 9], [1.55, 2.75]], w: 0.14 }, // 回收槽底
];

// 要避让的立体件。r 是圆的半径，w、h 是矩形，占地都含底座。over 的横跨红轨，flush 的和台面齐平
export const PARTS = [
  { id: 'lamps', name: '灯排', x: 6.25, y: 3.72, w: 4.9, h: 2 },
  { id: 'flipper', name: '拨板', x: 9.65, y: 9.3, w: 3.5, h: 1.1, turn: 240 },
  { id: 'flipper', name: '拨板', x: 9.65, y: 4.8, w: 3.5, h: 1.1, turn: 120 },
  { id: 'coil', name: '线圈，水塔', x: 18.4, y: 5.8, r: 1.35 },
  { id: 'coil', name: '线圈，水塔', x: 21.8, y: 5.8, r: 1.35 },
  { id: 'spinner', name: '转片架，翻面幕墙', x: 27.5, y: 5.5, w: 4.2, h: 1.4 },
  { id: 'bat', name: '拨板道岔，开合桥', x: 32.8, y: 5.6, w: 4.4, h: 1.2, turn: 200 },
  { id: 'pins', name: '针林，立柱', x: 35.1, y: 13.1, w: 1.2, h: 3.2, n: 3 },
  { id: 'pins', name: '针林，立柱', x: 38.8, y: 10.4, w: 1.2, h: 5.4, n: 5 },
  { id: 'bulbs', name: '灯泡巷，路灯', x: 31.8, y: 15.4, w: 6, h: 1.3 },
  { id: 'bumper', name: '胶圈桩，圆楼', x: 24.9, y: 15.8, r: 1.1 },
  { id: 'bumper', name: '胶圈桩，圆楼', x: 23.7, y: 13.1, r: 1.1 },
  { id: 'bumper', name: '胶圈桩，圆楼', x: 22.5, y: 15.8, r: 1.1 },
  { id: 'speaker', name: '喇叭，音箱楼', x: 13.6, y: 12, w: 3.2, h: 1.5, turn: 78 },
  { id: 'targets', name: '落靶，招牌', x: 17.45, y: 14, w: 4.3, h: 0.8, turn: 30 },
  { id: 'signs', name: '招牌街', x: 9.4, y: 15.3, w: 7.6, h: 1.1 },
  { id: 'arch', name: '歪拱门，桥塔', x: 28.4, y: 8, w: 0.5, h: 1.9, over: true }, // 立在坡顶两条红边上，球从门里过。再往机头挪就会挡住弯道上的球
  { id: 'side', name: '侧针', x: 26.7, y: 18.5, r: 0.4, over: true },
  { id: 'mainpin', name: '主撞针', x: 14.7, y: 8, r: 0.6, flush: true },
  { id: 'stop', name: '挡针', x: 16.9, y: 8, r: 0.32, flush: true },
  { id: 'rise', name: '升降柱', x: 28.7, y: 12.9, r: 0.7, flush: true }, // 平时和台面齐平，主歌一里升起来当主动弹射柱
  { id: 'rise', name: '升降柱', x: 18.6, y: 11.1, r: 0.7, flush: true },
  { id: 'wheel', name: '计分轮', x: 31.4, y: 11.2, r: 1.9 },
  { id: 'gate', name: '回收门', x: 2.55, y: 2.5, w: 1.8, h: 0.24 },
];
// 裙板弹条：坡道裙板上一截会自己弹出来的胶条，平时和两边的胶圈齐平。half 是半长
export const BAR = { x: 28.62, half: 0.62 };
// 倾斜摆锤，只在终段从头顶放下来。r 是球碰上的那一截有多粗
export const BOB = { x: 17.0, y: 11.6, r: 0.25 };
// 街道中线和路宽，画在台面上，不挡球
export const STREETS = [
  { line: [[24.6, 4.3], [24.6, 7]], w: 1 },
  { line: [[30.2, 7], [30.2, 4.3]], w: 1 },
  { line: [[28.2, 9.3], [28.2, 14.4]], w: 1 },
  { line: [[17.4, 10.3], [28.6, 10.3]], w: 1.1 },
  { line: [[4.4, 13.1], [12.4, 13.1]], w: 0.9 },
];
// 站得下楼的街区，中心和长宽
export const BLOCKS = [
  { x: 32.3, y: 13.9, w: 3.2, h: 0.9 }, { x: 6.2, y: 11.9, w: 3.4, h: 1 }, { x: 9.8, y: 12.05, w: 2, h: 0.8 }, { x: 15.6, y: 15.7, w: 2.4, h: 1 },
  { x: 24.6, y: 5.6, w: 1.6, h: 1.4 },
];
// 嵌在台面里的平灯，跟台面齐平，球从上面滚过去。每串一条弧或一条直线，按顺序追着亮。turn 有值的是箭头，指向那个方向
const arc = (x, y, r, a0, a1, n) => Array.from({ length: n }, (_, i) => { const a = ((a0 + ((a1 - a0) * i) / (n - 1)) * Math.PI) / 180; return [x + Math.cos(a) * r, y + Math.sin(a) * r]; });
const row = ([x0, y0], [x1, y1], n) => Array.from({ length: n }, (_, i) => [x0 + ((x1 - x0) * i) / (n - 1), y0 + ((y1 - y0) * i) / (n - 1)]);
export const INSERTS = [
  { id: 'wheel', at: arc(31.4, 11.2, 2.44, 232, 126, 6), r: 0.17 }, // 计分轮朝外的半圈
  { id: 'speaker', at: row([21.0, 12.55], [16.6, 12.2], 5), r: 0.3, turn: 185 }, // 指向音箱
  { id: 'pit', at: row([27.3, 16.4], [26.5, 13.0], 4), r: 0.17 }, // 岔口落下来的路
  { id: 'fan', at: arc(13.6, 12, 4.2, -62, -28, 5), r: 0.17 }, // 音箱下面一把扇子
  { id: 'hall', at: arc(20.4, 15.2, 1.5, 200, 330, 5), r: 0.17 }, // 落靶和胶圈桩之间
];
