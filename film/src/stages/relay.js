// 接力。一条没有颜色的环形跑道，一台转盘，三颗球轮流领跑。
// 路程 0 是入口槽里的接触位置，OUT 是出口槽，跑完一圈 LAP 又回到入口。
// F11151 起先从后台看过来：过道尽头一扇门，门外一束光照着转盘。镜头先到转盘前停好，
// 球在 F11287 顶开门口的活门，爬一道缓坡，在坡顶差点停住。F11501 它碰上横在轨上的一根拨杆开关，灯从转盘往外亮，球翻过坡顶，自己滚下来撞上。
// 第一下撞不开，弹回坡上，F11716 被坡顶的单向门挡住，地上的黑白从那里荡开、整个对调，再滚下来就撞开了。
import { World, aimAt, seen } from '../world.js';
import { Track } from '../track.js';
import { CLS, FX } from '../geom.js';
import { INK, PART, block, bulb, floor, rail, seat } from '../kit.js';
import { LAYER } from '../art.js';
import { Coast, Travel } from '../score.js';
import { flow, lerp, ride, still } from '../cams.js';
import { glide } from './room.js';
import { aisle, backstageEnd } from './backstage.js';
import { PAL } from './zones.js';
import { clamp, mix, smooth } from '../timeline.js';

const { cream, tint, blue, deep, black, yellow, red } = INK;
export const R = { DOOR: 11151, PARK: 11287, IN: 11501, REFUSE: 11609, TOP: 11716, PASS: [11823, 12038, 12251], RELIT: 11904, BACK: 12358 };
const SEAT = 2.1; // 球心到转盘中心
const OUT = SEAT * 2;
const ROD = 27; // 锁杆比交棒早抬起的帧数
const STROKE = 0.5;
// 交棒后依次复位：锤退回、锁杆落下、转盘转 90 度，从首触算起的起止帧。
// 第一次让人看全，赶在黄球进弯前做完，红球坐到出口正好压着 F11851 的军鼓
const LATER = { hammer: [10, 20], rod: [14, 21], turn: [24, 46] };
const RESET = [{ hammer: [3, 8], rod: [5, 10], turn: [10, 28] }, LATER, LATER];

// 环线：两条直道、两个半圈，尾巴并进引道，坡度也和引道一样。
// 跑完一圈要正好回到入口槽，所以先搭一遍量出差多少，再改对面直道的长度、第二个半圈的长度和上坡角
const [S1, C, S3] = [14.4, 28.4, 13.5];
const circuit = ([S2, C2, up]) => {
  const [a, b] = [S1 + C, S1 + C + S2];
  const lap = b + C2 + S3;
  const track = new Track([[OUT, 0, 0], [S1, 0, 0], [a, 180, 0], [a + 4, 180, up], [b - 5, 180, up], [b, 180, -3], [b + C2, 360, -3], [lap - 1.5, 360, -3], [lap, 360, 0]], { at: [SEAT, 0, 0] });
  return { track, lap, bend: b, off: [0, 1, 2].map((i) => track.at(lap).p[i] - [-SEAT, 0, 0][i]) };
};
let size = [28, C, 5];
for (let n = 0; n < 6; n++) {
  const [x, y, z] = circuit(size).off;
  size = [size[0] + x, size[1] + (y * Math.PI) / 2, size[2] - (z / (size[0] - 5)) * 57.3];
}
const { track: LOOP, lap: LAP, bend: BEND } = circuit(size);
// 引道，路程 0 正好落在入口槽里。knots 只写入口以前的
const lead = (knots) => {
  const track = new Track([...knots, [-1.5, 0, -3], [0, 0, 0], [OUT, 0, 0]], { at: [-SEAT + knots[0][0], 0, 0] });
  const [x, , z] = track.at(0).p;
  for (const p of track.pts) {
    p[0] -= x + SEAT;
    p[2] -= z;
  }
  return track;
};
const FEED = lead([[-160, 0, 0], [-58, 0, 0], [-54, 0, 0.85], [-32, 0, 0.85], [-25, 0, -3]]);
// 交棒以后镜头再也不看上游，那一头换回一段平直的引道
const PLAIN = lead([[-80, 0, 0], [-40, 0, 0], [-34, 0, -3]]);
const NEAR = -25.5; // 从这里往下两种引道一样
const WALL = -66; // 后台和大厅之间那道墙
// s 小于 OUT 走引道和转盘，其余走环线
const place = (s) => (s < OUT ? FEED : LOOP).at(s);
export const TRACK = { at: place, map: (s, v, z = 0) => (s < OUT ? FEED : LOOP).map(s, v, z), heading: (s, back = 3, ahead = 6) => {
  let [y, q] = [0, 0];
  for (let i = 0; i < 7; i++) {
    const f = place(Math.min(LAP, mix(s - back, s + ahead, i / 6)));
    y += f.yaw / 7;
    q += f.pitch / 7;
  }
  return [y, q];
} };

const M = PAL.paper;
// 第几次交棒之后
const count = (t) => R.PASS.filter((f) => t >= f).length;
const during = (k, [a, b]) => smooth((k - a) / (b - a));
const turned = (t) => R.PASS.reduce((m, f, i) => m + during(t - f, RESET[i].turn), 0) * (Math.PI / 2);
// 锤：首触后两帧滑到底，停一停再沿原路退回
const hammer = (t) => {
  const at = [R.REFUSE, ...R.PASS];
  const i = at.findIndex((f) => t > f && t < f + 24);
  if (i < 0) return 0;
  const k = t - at[i];
  const [far, home] = i ? [STROKE, RESET[i - 1].hammer] : [STROKE * 0.98, [3, 10]];
  return k <= 2 ? (far * k) / 2 : far * (1 - during(k, home));
};
// 锁杆：0 落下，1 抬起
const rod = (t) => {
  let v = 0;
  R.PASS.forEach((f, i) => {
    v = Math.max(v, Math.min(smooth((t - f + ROD) / 6), 1 - during(t - f, RESET[i].rod)));
  });
  return v;
};
const shake = (t) => (t <= R.REFUSE + 2 ? 0 : 0.16 * Math.exp(-(t - R.REFUSE - 2) / 7) * Math.sin((t - R.REFUSE - 2) * 1.3));

const keys = (f, end, s) => [[f + 2, OUT, 0.2], [f + 12, OUT + 8.6, 0.8], [end, s, 0.8]];
let runs;
// 出后台，上缓坡，在坡顶几乎停住，翻过去以后顺着三度的坡越滚越快
const ROLL = new Coast([[R.DOOR - 2, 0.26], [11300, 0.24], [11475, 0.05], [R.IN, 0.07], [R.REFUSE, 0.45]], [R.REFUSE, 0]);
const travel = (score) => (runs ??= {
  laps: [new Travel(score, keys(R.PASS[0], R.PASS[1], LAP)), new Travel(score, keys(R.PASS[1], R.PASS[2], LAP)), new Travel(score, keys(R.PASS[2], 12380, OUT + 64))],
});
// 银球撞不开，弹回坡上，到坡顶还有一点劲，磕在单向门上弹回来，再滚下来。前后两段是同一道坡上的两条抛物线
const HIGH = 21.6; // 磕门的时候球心退了多远
const SLOPE = 0.0027; // 坡把球往下拉的劲
const T0 = R.REFUSE + 3;
const back = (t) => {
  if (t <= T0 || t >= R.PASS[0]) return 0;
  const up = t < R.TOP;
  const [k, n] = up ? [t - T0, R.TOP - T0] : [R.PASS[0] - t, R.PASS[0] - R.TOP];
  return -((HIGH * k) / n + (SLOPE / 2) * k * (n - k));
};

// 两道活门：门口一道，坡顶一道。球从后面来就把它顶开，从前面回来过不去。球面碰到的是门下沿那根横杆，要让出它的粗细
const SWING = { long: 1.3, high: 1.72, r: 0.06 };
const REACH = 0.5 + SWING.r;
const DOORS = [ROLL.at(R.PARK) + REACH, -HIGH - REACH];
const flap = (t, i) => {
  const x = ROLL.at(Math.min(t, R.REFUSE)) - DOORS[i];
  const reach = 1.15;
  const lift = (u) => Math.atan2(u, SWING.high - 0.5) + Math.asin(REACH / Math.hypot(u, SWING.high - 0.5));
  let a = x < -REACH ? 0 : x < reach ? lift(x) : null;
  if (a === null) { const k = t - ROLL.when(DOORS[i] + reach); a = lift(reach) * Math.exp(-k / 11) * Math.cos(k * 0.42); }
  // 球退回来磕上它，它往后一颤把球挡回去，始终在球的那一头
  const k = t - R.TOP;
  return a - (i && k > 0 ? 0.22 * Math.exp(-k / 7) * Math.abs(Math.sin(Math.min(k * 0.5, 40))) : 0);
};
// 坡顶的拨杆开关：转轴在轨的左侧，杆子横在球前面，球推着它转开，推到头就停在那里
const LEVER = { v: 1.15, long: 1.75, r: 0.07, at: ROLL.at(R.IN) + 0.5 }; // 杆子要够长，头上那颗圆球落在球的外侧，不然先碰到的是它
const thrown = (t) => {
  const touch = 0.5 + LEVER.r;
  const open = (x) => Math.asin(touch / Math.hypot(LEVER.v, x)) - Math.atan2(-x, LEVER.v);
  const x = ROLL.at(Math.min(t, R.REFUSE)) - LEVER.at - LEVER.r;
  if (x <= -touch) return 0;
  if (x < 0.85) return open(x);
  const k = t - ROLL.when(LEVER.at + LEVER.r + 0.85);
  return 1.75 - (1.75 - open(0.85)) * Math.exp(-k / 5) * Math.cos(k * 0.5);
};
// 上坡路上四片棘爪，朝坡顶翘着。球压平它滚过去，它在球后面弹起来，球就退不回去了
const PAWL = { at: [11395, 11422, 11449, 11475], lean: 0.8, long: 0.6 };
const PAWLS = PAWL.at.map((f) => ROLL.at(f) + 0.5 * Math.tan(PAWL.lean / 2));
const pawl = (t, i) => {
  const x = ROLL.at(Math.min(t, R.REFUSE)) - PAWLS[i];
  const free = Math.sqrt((PAWL.long + 0.5) ** 2 - 0.25); // 球走到这里才让开它的尖
  if (x < free) return x > 0 ? 0 : Math.min(PAWL.lean, 2 * Math.atan(-x / 0.5));
  const k = t - ROLL.when(PAWLS[i] + free);
  return PAWL.lean * (1 - Math.exp(-k / 3) * Math.cos(k * 0.8));
};
// 领跑球的路程
export function front(score, t) {
  const n = count(t);
  if (n === 0) return t < R.REFUSE ? ROLL.at(t) : back(t);
  return t < R.PASS[n - 1] + 2 ? OUT : travel(score).laps[n - 1].at(t);
}
const spot = (phi) => [Math.cos(phi) * SEAT, Math.sin(phi) * SEAT, 0.5];
const onTrack = (s) => {
  const f = place(s);
  return [0, 1, 2].map((i) => f.p[i] + f.U[i] * 0.5);
};
// 三颗球各在哪，领跑的排第一
export function balls(score, t) {
  const n = count(t);
  const a = turned(t);
  const jam = t > R.REFUSE + 1 && t < R.REFUSE + 14 ? 0.1 * Math.sin(((t - R.REFUSE - 1) / 13) * Math.PI) : 0;
  const s = front(score, t);
  // 名次：0 银、1 黄、2 红。每次交棒往后轮一位
  const who = n % 3;
  const f = n ? R.PASS[n - 1] : -999;
  const k = t - f;
  // 撞完两帧里锤还没碰到出口球，画面主角跟着锤滑过去
  const give = n ? clamp((k - 1) / 5) : 1;
  const head = { p: n && k < 2 ? spot(0) : onTrack(s), skin: who, lead: give, light: mix(0.7, 1, give), s };
  const old = { p: spot(Math.PI + a - (n - 1) * (Math.PI / 2)), skin: (who + 2) % 3, lead: 1 - give, light: mix(1, 0.6, clamp((k - 1) / 14)) };
  // 等着的那颗：交棒前在出口，交棒后由转盘从近处送到出口
  if (!n) {
    return [head, { p: [SEAT + jam, 0, 0.5], skin: 1, lead: 0, light: 0.7 }, { p: spot(-Math.PI / 2), skin: 2, lead: 0, light: 0.6 }];
  }
  // 第一次复位在画面里从头看到尾，红球跟着盘走的时候亮一点，出画以后再暗回去
  const shown = n === 1 ? during(k, [4, 12]) - during(k, [60, 88]) : 0;
  const next = { p: spot(-Math.PI / 2 + a - (n - 1) * (Math.PI / 2)), skin: (who + 1) % 3, lead: 0, light: mix(0.66, 0.9, shown) };
  return [head, next, old];
}

function build(set) {
  const gate = (s) => s > -0.95 && s < OUT + 0.95;
  const plain = { half: 1.5, guard: 0.3, ink: cream, under: 0.9 };
  const at = set.track;
  set.track = PLAIN;
  // 交棒以后才在场的东西，和只在交棒以前在场的
  const late = { ...set, at: (s, side) => set.at(s, side, s < NEAR ? 'late' : '') };
  // 环线从左后方并进引道。并线那一段，两条轨夹在中间的红边都要拆掉
  const lane = (x) => {
    let y = 99;
    for (let s = LAP - S3 - 16; s < LAP; s += 0.25) if (LOOP.at(s).p[0] <= x) y = LOOP.at(s).p[1];
    return y;
  };
  const merge = (s) => LOOP.at(s).p[1] < 0.06 && s > BEND + 8;
  rail(late, { ...plain, from: -78, to: OUT, skip: gate, open: (s, side) => side > 0 && s < -6 && lane(PLAIN.at(s).p[0]) > 0.06 && lane(PLAIN.at(s).p[0]) < 3.5 });
  set.track = LOOP;
  rail(set, { ...plain, from: OUT, to: LAP, skip: (s) => gate(s) || merge(s), open: (s, side) => side < 0 && s > BEND + 8 && LOOP.map(s, -1.6)[1] < 1.6 });
  set.track = at;
  const Z = -0.95;
  const free = (x, y, turn = 0, k = 1, act) => {
    const b = set.at(x + 500, 1, act);
    b.place([x, y, Z], [Math.cos(turn), Math.sin(turn), 0], [-Math.sin(turn), Math.cos(turn), 0], [0, 0, 1], k);
    b.at = { s: x, side: 1 };
    return b;
  };
  // 地面：黑场上几道同心的跑道线
  {
    const b = set.at(0, 0).free();
    const n = [0, 0, 1];
    b.set({ ink: blue, id: 1, cls: CLS.GROUND, s: 0, n: 0, fx: [0, 0, 0, 0], hub: [0, 0, 0, 0] });
    const q = [[-130, -70], [110, -70], [110, 90], [-130, 90]];
    const P = q.map(([x, y]) => [x, y, Z]);
    b.tri(P[0], P[1], P[2], n, n, n, ...[0, 1, 2].map((i) => [q[i][0], q[i][1] + 200]));
    b.tri(P[0], P[2], P[3], n, n, n, ...[0, 2, 3].map((i) => [q[i][0], q[i][1] + 200]));
  }
  // 转盘
  {
    const b = set.at(0, 0);
    b.place([0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]);
    const spin = { fx: [FX.SWING, 3, 1, 0], hub: [0, 0, 0, 99] };
    const loop = [];
    const [Q, q] = [3, 0.6];
    const open = Math.asin(q / Q);
    for (let i = 0; i < 4; i++) {
      const c = (i * Math.PI) / 2;
      const [cx, cy] = [Math.cos(c), Math.sin(c)];
      // 缺口朝外开，里面是半圆
      for (let j = 0; j <= 10; j++) {
        const a = Math.PI / 2 + (j / 10) * Math.PI;
        const [u, v] = [SEAT + Math.cos(a) * q, -Math.sin(a) * q];
        loop.push([cx * u - cy * v, cy * u + cx * v]);
      }
      for (let j = 0; j <= 12; j++) {
        const a = c + open + (j / 12) * (Math.PI / 2 - 2 * open);
        loop.push([Math.cos(a) * Q, Math.sin(a) * Q]);
      }
    }
    b.set({ ink: black, id: set.id(), cls: CLS.MECH, s: 0, n: 2, fx: [0, 0, 0, 0] }).lathe([[3.35, -0.95], [3.35, 0.02], [3.1, 0.02]], 48);
    b.set({ ink: deep, id: set.id() }).lathe([[3.1, 0], [0, 0.001]], 48);
    b.set({ ink: black, id: set.id(), ...spin }).prism(loop, 0, 0.4, { side: { ink: cream } });
    // 盘面四道米白辐条，转起来看得见
    for (let i = 0; i < 4; i++) {
      const c = Math.PI / 4 + (i * Math.PI) / 2;
      const [x, y] = [Math.cos(c), Math.sin(c)];
      const P = (u, v) => [x * u - y * v, y * u + x * v, 0.412];
      b.set({ ink: cream, id: set.id(), ...spin });
      b.quad(P(1.5, -0.14), P(2.8, -0.3), P(2.8, 0.3), P(1.5, 0.14));
    }
    // 传力锤：两头两个锤面，中间一根杆，架在固定的导轨上
    const slide = { fx: [FX.SLIDE, 4, 1, 0], hub: [0, 0, 0, 0], cls: CLS.MECH, s: 0, n: 2 };
    b.set({ ink: cream, id: set.id(), ...slide });
    for (const [a, c] of [[0.5 - SEAT, -1.0], [0.52, SEAT - 0.5 - STROKE]]) b.box(a, -0.42, 0.41, c, 0.42, 0.74, { side: { ink: cream } });
    b.set({ ink: cream, id: set.id() }).box(-1.12, -0.17, 0.46, 0.64, 0.17, 0.68);
    b.set({ ink: blue, id: set.id(), fx: [0, 0, 0, 0] });
    for (const x of [-0.72, 0.24]) {
      b.box(x - 0.12, -0.55, 0.4, x + 0.12, -0.24, 0.78);
      b.box(x - 0.12, 0.24, 0.4, x + 0.12, 0.55, 0.78);
      b.set({ ink: tint }).box(x - 0.16, -0.6, 0.78, x + 0.16, 0.6, 0.86).set({ ink: blue });
    }
    // 锁杆：横在出口前面，绕远侧的立柱往上抬
    const lift = { fx: [FX.SWING, 5, 1, 0], hub: [2.84, 1.95, 0.5, 0] };
    b.set({ ink: cream, id: set.id(), cls: CLS.MECH, s: 0, n: 2, ...lift }).box(2.74, -1.45, 0.36, 2.96, 1.95, 0.66, { side: { ink: cream } });
    b.set({ ink: black, id: set.id(), ...lift });
    for (const y of [-1.1, -0.3, 0.5, 1.3]) b.box(2.72, y - 0.16, 0.34, 2.98, y + 0.16, 0.68, { side: { ink: black } });
    b.set({ ink: blue, id: set.id(), fx: [0, 0, 0, 0] }).lathe([[0.36, -0.95], [0.36, 0.9], [0.2, 1.05], [0, 1.05]], 14, (x, y, z) => [2.85 + x, 2.05 + y, z]);
    b.set({ ink: blue, id: set.id() }).lathe([[0.24, -0.95], [0.24, 0.34]], 12, (x, y, z) => [2.85 + x, -1.62 + y, z]);
    b.free();
  }
  // 活门：轨道两边各一根短柱，横杆上吊一排细杆，隔着它也看得见球
  DOORS.forEach((s, i) => {
    const f = FEED.at(s);
    const b = set.at(s, 0, 'early');
    b.place(f.p, f.T, f.L, f.U);
    const { long, high } = SWING;
    const bar = { cls: CLS.MECH, s: 0, n: 2, fx: [0, 0, 0, 0], hub: [0, 0, 0, 0] };
    for (const y of [-1.32, 1.32]) b.set({ ink: cream, id: set.id(), ...bar }).lathe([[0.09, -0.1], [0.09, high + 0.12], [0.3, high + 0.16], [0.3, high + 0.34], [0, high + 0.4]], 12, (x, q, z) => [x, y + q, z]);
    b.set({ ink: cream, id: set.id() }).tube([[0, -1.3, high], [0, 1.3, high]], 0.1, 8);
    const turn = { cls: CLS.MECH, s: 0, n: 2, fx: [FX.SPIN, 6 + i, -1, 0], hub: [0, 0, high, Math.PI / 2] };
    b.set({ ink: cream, id: set.id(), ...turn });
    for (const y of [-1, 0, 1]) b.tube([[0, y, high], [0, y, high - long + 0.05]], 0.05, 6);
    b.set({ id: set.id() }).tube([[0, -1.04, high - long + 0.05], [0, 1.04, high - long + 0.05]], SWING.r, 6);
    b.free();
  });
  PAWLS.forEach((s, i) => {
    const f = FEED.at(s);
    const b = set.at(s, 0, 'early');
    b.place(f.p, f.T, f.L, f.U);
    // 压平以后和轨面一样齐，球从上面滚过去不会陷
    const fold = { cls: CLS.MECH, s: 0.4, n: 9 + i, fx: [FX.SPIN, 9 + i, -1, 0], hub: [0, 0, 0, Math.PI / 2] };
    b.set({ ink: cream, id: set.id(), ...fold }).box(0, -1.3, -0.05, PAWL.long, 1.3, 0.012, { side: { ink: cream }, bottom: true });
    b.set({ ink: blue, id: set.id(), ...fold });
    for (const y of [-0.65, 0, 0.65]) b.box(0.1, y - 0.1, 0.012, PAWL.long - 0.1, y + 0.1, 0.024, { side: { ink: blue } });
    b.at = { s, side: 0 };
    for (const y of [-1.8, 1.8]) bulb(set, b, [0.1, y, 0.36], 0.2, { kind: 'pawl', i, fx: [0, 0, 0, 0] });
    b.free();
  });
  {
    const f = FEED.at(LEVER.at + LEVER.r);
    const b = set.at(LEVER.at, 0, 'early');
    b.place(f.p, f.T, f.L, f.U);
    const { v, long, r } = LEVER;
    b.set({ ink: blue, id: set.id(), cls: CLS.MECH, s: 0, n: 2, fx: [0, 0, 0, 0], hub: [0, 0, 0, 0] }).lathe([[0.3, -0.1], [0.3, 0.2], [0.17, 0.26], [0.17, 0.72]], 14, (x, y, z) => [x, v + y, z]);
    const swing = { cls: CLS.MECH, s: 0, n: 2, fx: [FX.SWING, 8, 1, 0], hub: [0, v, 0, 99] };
    b.set({ ink: cream, id: set.id(), ...swing }).tube([[0, v, 0.5], [0, v - long, 0.5]], r, 8);
    b.set({ ink: cream, id: set.id() }).lathe([[0, -0.2], [0.14, -0.14], [0.2, 0], [0.14, 0.14], [0, 0.2]], 14, (x, y, z) => [x, v - long + y, 0.5 + z]);
    b.at = { s: LEVER.at, side: 0 };
    bulb(set, b, [0, v, 0.72], 0.2, { kind: 'lever', fx: [0, 0, 0, 0] });
    b.free();
  }
  // 环内环外的布景，只用米白和墨蓝。大灯泡跟着跑道灯换色
  const big = (s, v, side) => {
    const tr = s < OUT ? PLAIN : LOOP;
    const o = tr.map(s, v * side, 0);
    const act = o[0] < WALL + 4 ? 'late' : undefined;
    const b = free(o[0], o[1], 0, 1.15, act);
    PART.lamp(set, b, M, false, {});
    Object.assign(set.lamps.at(-1), { s, kind: 'big' });
  };
  // 环内两排，灯泡和胶圈桩错开。转盘旁边空出来。右侧和环线外侧十来个球径留给镜头
  for (let i = 0; i < 14; i++) {
    const [x, y] = [-21 + i * 3, i % 2 ? 7.7 : 4.2];
    if (y < 5 && Math.abs(x) < 5) continue;
    if (i % 4 === 0 || i % 4 === 3) PART.bumper(set, free(x, y, 0, 0.72), M, false);
    else {
      PART.lamp(set, free(x, y, 0, 1), M, false, {});
      Object.assign(set.lamps.at(-1), { s: y < 5 ? (x > 0 ? x + SEAT : LAP + x + SEAT) : S1 + C + 12 - x, kind: 'big' });
    }
  }
  for (let s = -72; s < -39; s += 6.2) big(s, 4.6, 1); // 坡顶那一截空着，球在那里慢下来，旁边不放和它一样大的灯泡
  for (let i = 0; i < 6; i++) big(S1 + 2 + i * 5, 13, -1);
  for (let i = 0; i < 9; i++) {
    const b = free(-58 + i * 13, 30 + (i % 2) * 3, Math.PI);
    PART.speaker(set, b, M, false);
    b.place([-58 + i * 13, 31 + (i % 2) * 3, Z + 5.1], [-1, 0, 0], [0, -1, 0], [0, 0, 1]);
    PART.speaker(set, b, M, false);
  }
  for (let i = 0; i < 4; i++) PART.coil(set, free(-62 + i * 7, 12 + (i % 2) * 7, 0, 1), M, false);
  for (let i = 0; i < 7; i++) {
    PART.speaker(set, free(43 + (i % 2) * 3, -14 + i * 7, Math.PI / 2 + Math.PI), M, false);
    PART.speaker(set, free(-70 - (i % 2) * 3, -8 + i * 7, Math.PI / 2, 1, 'late'), M, false);
  }
  for (let i = 0; i < 14; i++) block(free(-80 + i * 12, 44 + (i % 3) * 4, Math.PI), set, { w: 9, d: 5, h: 12 + ((i * 5) % 7) * 2, layer: LAYER.wall + [1, 0, 4][i % 3], tile: 9, roof: blue, trim: cream });
  wings(set, plain, Z);
}

// 上游：一段后台过道，一道墙，墙上开着门。第一次交棒以前在场
function wings(all, plain, Z) {
  const set = { ...all, track: FEED, at: (s, side) => all.at(s, side, 'early') };
  const at = (x) => x + SEAT;
  rail(set, { ...plain, from: -150, to: NEAR });
  for (const side of [1, -1]) aisle(set, { from: -146, to: WALL - 6, z: Z, side, at, i: side > 0 ? 1 : 3 });
  // 地面往上游接一块
  {
    const b = set.at(-120, 0).free();
    const n = [0, 0, 1];
    b.set({ ink: blue, id: 1, cls: CLS.GROUND, s: 0, n: 0, fx: [0, 0, 0, 0], hub: [0, 0, 0, 0] });
    const q = [[-190, -70], [-130, -70], [-130, 90], [-190, 90]];
    const P = q.map(([x, y]) => [x, y, Z]);
    b.tri(P[0], P[1], P[2], n, n, n, ...[0, 1, 2].map((i) => [q[i][0], q[i][1] + 200]));
    b.tri(P[0], P[2], P[3], n, n, n, ...[0, 2, 3].map((i) => [q[i][0], q[i][1] + 200]));
  }
  // 墙朝大厅那面是黑的，门洞镶一道米白边
  const b = set.at(WALL, 0);
  const paint = (ink, o = {}) => b.set({ ink, id: set.id(), cls: CLS.SET, s: 0, n: 0, fx: [0, 0, 0, 0], hub: [0, 0, 0, 0], ...o });
  b.place([WALL, 0, Z], [0, -1, 0], [1, 0, 0], [0, 0, 1]);
  const [w, h, top] = [7.6, 9, 16];
  paint(deep);
  for (const d of [-1, 1]) b.box(Math.min(d * w, d * 46), -0.5, 0, Math.max(d * w, d * 46), 0.5, top);
  b.box(-w, -0.5, h, w, 0.5, top);
  paint(cream);
  for (const y of [-0.75, 0.5]) {
    for (const d of [-1, 1]) b.box(d * w - 0.28, y, 0, d * w + 0.28, y + 0.25, h + 0.28);
    b.box(-w, y, h - 0.28, w, y + 0.25, h + 0.28);
  }
  // 门两边各一叠喇叭，朝着大厅
  for (const d of [-1, 1]) for (let i = 0; i < 4; i++) for (const z of [0, 5.1]) {
    const c = set.at(WALL + 4, 1);
    c.place([WALL + 3 + (i % 2) * 1.5, d * (12 + i * 6), Z + z], [0, 1, 0], [-1, 0, 0], [0, 0, 1]);
    c.at = { s: at(WALL + 4), side: 1 };
    PART.speaker(set, c, M, false);
  }
}

// 开场只有转盘在一圈光里。F11501 光圈从转盘往外扩，扫到哪里亮到哪里
const POOL = 8.6;
const pool = (t) => (t < R.IN ? POOL : POOL + (t - R.IN) * 1.9);
// 灯还没扫过来的时候，一束追光跟着爬坡的球
const follow = (t) => (t >= R.PARK && t < R.REFUSE ? [...onTrack(ROLL.at(t)).slice(0, 2), 2.1, -0.6] : [0, 0, 0, 0]);
const wipe = (t) => (t >= R.PARK && pool(t) < 190 ? [0, 0, pool(t), mix(0.46, 0.2, smooth((t - R.PARK) / 130))] : [0, 0, 0, 0]);
// 灯从撞点往两边换色。1 黄、2 红、0 米白
const HUE = [2, 0, 1];
function light(t, l, c) {
  const s = l.s;
  if (l.kind === 'lever') return [t > R.IN ? 1.2 : 0.1, 2];
  if (l.kind === 'pawl') { const k = t - PAWL.at[l.i]; return [k > 0 ? 0.75 + 0.5 * Math.exp(-(k - 1) / 8) : 0.1, 2]; } // 压过一片亮一对
  if (l.kind !== 'rail' && l.kind !== 'big') return 0;
  // 光圈扫到以前，只有球前面几盏轨灯轮着亮
  const swept = t - R.IN - (Math.hypot(l.p[0], l.p[1]) - POOL) / 1.9;
  if (t < R.REFUSE && swept < 0) {
    const d = s - c.ball.s;
    const run = (((l.i - Math.floor(t / 2)) % 4) + 4) % 4;
    return [l.kind === 'rail' && d > -2 && d < 26 ? (1 - Math.max(0, d) / 28) * [1.1, 0.7, 0.45, 0.3][run] : 0.08, 2];
  }
  // 离转盘多远，沿跑道两个方向取近的
  const d = s < OUT ? -s : Math.min(s - OUT, LAP - s);
  let n = 0;
  let wave = 0;
  R.PASS.forEach((f, i) => {
    const k = t - f - 1 - d / 1.5;
    if (k >= 0) {
      n = i + 1;
      wave = Math.exp(-k / 9);
    }
  });
  const hue = HUE[n % 3];
  if (t < R.REFUSE) wave = Math.exp(-swept / 9);
  const ahead = s < OUT && c.ball.s > OUT ? s + LAP - c.ball.s : s - c.ball.s;
  const run = ahead > -3 && ahead < 26 ? 0.85 * (1 - Math.max(0, ahead) / 30) : 0;
  const steady = Math.max(0.42 + 0.12 * Math.exp(-c.sLow / 8), run);
  if (l.kind === 'rail') return [Math.max(steady, wave * 1.2), hue];
  // 第一次交棒的远景里黄球小，黄色的大灯泡会抢眼。亮波扫过就退成素玻璃，镜头追上黄球后跟着 F11904 的军鼓一起亮回来
  const calm = t < R.RELIT ? during(t - R.PASS[0], [4, 12]) : 0;
  return [Math.max(steady * (1 - calm), wave * 1.2) + 0.12 * (1 - calm), hue];
}

// 爆花用新主球的颜色，撞不开那次只有米白
const hit = (at, ink, o = {}) => ({ at, level: 'mid', dir: [0.8, 0.6], p: [-SEAT + 0.5, 0, 0.5], s: 0, size: 1.8, inks: [tint, ink, cream], ...o });
// 第一次镜头不跟着黄球走，爆花留在银球和锤之间，抬高一点露出盘面
export const HITS = [hit(R.IN, blue, { level: 'low', push: [1, 0, 0], p: FEED.map(LEVER.at, 0, 0.5), s: LEVER.at, size: 1.3, stay: true }), hit(R.REFUSE, blue, { push: [1, 0, 0] }), hit(R.PASS[0], yellow, { p: [-SEAT + 0.5, 0, 0.8], stay: true }), hit(R.PASS[1], red), hit(R.PASS[2], blue)];

export const relay = (film) => new World(film, {
  track: TRACK, seed: 31, half: 1.5, build, light, hits: HITS,
  vars: (t) => {
    const v = Array.from({ length: 9 }, () => [0, 1, 0]);
    v[3] = [turned(t), 1, 0];
    v[4] = [hammer(t), 1, 0];
    v[5] = [-1.42 * rod(t) + shake(t), 1, 0];
    v[6] = [flap(t, 0), 1, 0];
    v[7] = [flap(t, 1), 1, 0];
    v[8] = [thrown(t), 1, 0];
    PAWL.at.forEach((f, i) => (v[9 + i] = [pawl(t, i), 1, t > f ? Math.exp(-(t - f - 1) / 9) : 0]));
    return v;
  },
  balls: (t) => balls(film.score, t),
  on: (act, t) => (act === 'late') === t >= R.PASS[0],
  sparks: beam,
  look: { mono: true, level: (t) => (t < R.PARK ? 0.46 : 0.8), floor: [6, 6, 0, 0], tints: (t) => (t < R.PASS[0] ? [tint, blue, cream] : [blue, tint, cream]), wash, margin: 0, ground: -0.95, wipe, follow, sky: (t) => (t < R.IN ? DARK : { top: cream, low: tint, rays: [0, 0, 30, 1], horizon: 0.3 }) },
});
// F11716 地上的黑白从坡顶荡开、对调，第一次交棒又从转盘荡回来
function wash(t) {
  if (t <= R.TOP) return null;
  const back = t > R.PASS[0];
  const [x, y] = back ? [-SEAT, 0] : FEED.at(DOORS[1]).p;
  return { p: [x, y + 200], r: (t - (back ? R.PASS[0] : R.TOP)) * 2.6, a: back ? tint : blue, b: back ? blue : tint };
}
const DARK = { top: deep, low: blue, rays: [0, 0, 26, 0], horizon: 0.25 };
// 从后台望出去的那束光：一片斜边的亮面，立在转盘后面
function beam(b, t) {
  if (t >= R.PARK) return;
  b.free();
  const X = 9;
  const [lo, hi] = [-0.94, 60];
  const at = (k, d, x = X) => [x, d * mix(POOL, 0.8, k), mix(lo, hi, k)];
  for (const [w, ink, dx] of [[1, tint, 0.4], [0.72, cream, 0]]) {
    b.set({ ink, id: dx ? 226 : 227, cls: CLS.BURST, s: dx ? 0 : 1, n: 0, fx: [0, 0, 0, 0], hub: [0, 0, 0, 0] });
    b.quad(at(0, w, X + dx), at(0, -w, X + dx), at(1, -w, X + dx), at(1, w, X + dx));
  }
}

// 镜头先到：从门口一路退到转盘右前方停死，整段坡道和两颗等着的球都在画面里，球自己滚进来、撞上、弹回去。
// 第一次交棒用长焦双人景：镜头趁银球第二次滚下来，绕着转盘转到右后方，转盘整台留在左下，黄球沿暗轨往右上跑，
// 红球在出口坐稳以后，镜头才绕过弯道外侧追上黄球。后两次不等机关，球在画面里先往前蹿再被追上
const PAIR = { at: [-10.8, -27, 17.6], fov: 19, xy: [0.22, 0.71], pan: [0.1, 0.77], swing: [-92, -5], shift: [4, 40], out: [32, 88] };
const LOCK = 11475; // 停死的那一帧，球刚爬到坡顶
let fixed;
const CAM = () => (fixed ??= {
  door: aimAt([-116.4, -3.2, 5.4], onTrack(ROLL.at(R.DOOR)), backstageEnd(), 16.2),
  park: still([43.1, -38.8, 23.4], [-11.4, 0, 0.75], 10.6),
  pair: aimAt([-SEAT + PAIR.at[0], PAIR.at[1], PAIR.at[2]], [-SEAT, 0, 0.5], PAIR.xy, PAIR.fov),
});
const catchUp = 26;
// 绕圈的时候球不钉在画面一处：先跑到前头，再落到后头，交棒之前回到老地方。每项 [帧, 球在画面的 x, y]
const HOME = [0.42, 0.6];
const ROAM = glide([[R.PASS[0] + 88, ...HOME], [11968, 0.66, 0.5], [12030, ...HOME], [R.PASS[1] + catchUp, ...HOME], [12112, 0.68, 0.5], [12182, 0.24, 0.63], [12242, ...HOME], [R.PASS[2] + catchUp, ...HOME], [12322, 0.62, 0.52], [R.BACK, 0.42, 0.6]]);
// 从 a 换到 b：眼睛绕着球走，方位、俯角、距离、焦距和球在画面里的位置一起过渡
const polar = ([x, y, z]) => [Math.atan2(y, x), Math.atan2(z, Math.hypot(x, y)), Math.log(Math.hypot(x, y, z))];
const lens = (fov) => Math.log(Math.tan((fov * Math.PI) / 360));
const between = (a, b, m) => {
  const [p, q] = [polar(a.at), polar(b.at)];
  const [az, el, r] = p.map((x, i) => mix(x, q[i], m));
  const far = Math.exp(r);
  return {
    at: [Math.cos(az) * Math.cos(el) * far, Math.sin(az) * Math.cos(el) * far, Math.sin(el) * far],
    fov: (Math.atan(Math.exp(mix(lens(a.fov), lens(b.fov), m))) * 360) / Math.PI,
    xy: a.xy.map((x, i) => mix(x, b.xy[i], m)),
  };
};
// 从门口一路退到 park。眼位走关键帧，球在画面里的大小和位置慢慢换成 park 里的样子
const wide = (cam, p) => 540 / Math.tan((cam.fov * Math.PI) / 360) / Math.hypot(...p.map((v, i) => v - cam.eye[i]));
function arrive(t) {
  const { park, door } = CAM();
  const p = onTrack(ROLL.at(t));
  const eye = flow(t, [[R.PARK, -43.6, -3.2, 3], [11340, -22, -13, 7.5], [11404, 13, -29.5, 15.5], [LOCK, ...park.eye]]);
  const k = smooth((t - R.PARK) / (LOCK - R.PARK));
  const px = mix(94, wide(park, p), Math.sqrt(k));
  const far = Math.hypot(...p.map((v, i) => v - eye[i]));
  return aimAt(eye, p, lerp(seen(door, onTrack(ROLL.at(R.PARK))), seen(park, p), k), (Math.atan(540 / px / far) * 360) / Math.PI);
}
export const doorView = () => CAM().door;
export function relayView(t, w, cam) {
  const score = w.film.score;
  const n = count(t);
  const seat = [-SEAT, 0, 0];
  if (n === 0) {
    if (t < LOCK) return arrive(t);
    const { park, pair } = CAM();
    const off = (cam) => ({ at: cam.eye.map((x, i) => x - seat[i]), fov: cam.fov, xy: [0, 0] });
    const eye = (k) => between(off(park), off(pair), during(k - R.PASS[0], PAIR.swing)).at.map((x, i) => x + seat[i]);
    return ride(t, PAIR.swing.map((k) => R.PASS[0] + k), () => park, () => pair, (k) => onTrack(front(score, k)), { eye, via: [[11780, 0.19, 0.72], [11802, 0.17, 0.8]] });
  }
  const s = front(score, t);
  let foot = place(clamp(s, 0, LAP)).p;
  let [yaw] = TRACK.heading(s);
  let g = { ...cam, xy: ROAM(t) };
  const k = t - R.PASS[Math.max(n, 1) - 1];
  if (n === 1 && k < PAIR.out[1]) {
    const eye = seat.map((x, i) => x + PAIR.at[i]);
    const m = during(k, PAIR.shift);
    const held = aimAt(eye, [seat[0], seat[1], 0.5], PAIR.xy.map((x, i) => mix(x, PAIR.pan[i], m)), PAIR.fov);
    const go = during(k, PAIR.out);
    yaw *= go;
    g = between({ at: eye.map((x, i) => x - foot[i]), fov: PAIR.fov, xy: seen(held, [foot[0], foot[1], foot[2] + 0.5]) }, g, go);
  } else if (n > 1 && k < catchUp) {
    const m = smooth(k / catchUp) ** 0.8;
    foot = foot.map((x, i) => mix(seat[i], x, m));
    yaw *= m;
  }
  const [c, q] = [Math.cos(yaw), Math.sin(yaw)];
  const [a, b, h] = g.at;
  const eye = [foot[0] + c * a - q * b, foot[1] + q * a + c * b, foot[2] + h];
  return aimAt(eye, [foot[0], foot[1], foot[2] + 0.5], g.xy, g.fov + (w.punch ?? 0) * (g.fov / cam.fov));
}
export const RELAY_CAM = { wide: { at: [-7.6, -6.6, 8], fov: 42 }, near: { at: [-6.8, -5.6, 6.2], fov: 44 }, low: { at: [-6.5, -5.1, 5], fov: 47 } };
export const relayShot = (cam) => ({ right: true, view: (t, w) => relayView(t, w, RELAY_CAM[cam]) });
export const relayBall = (score) => (t) => {
  const s = front(score, t);
  const f = place(clamp(s, -150, LAP));
  return { s, p: balls(score, t)[0].p, f, lift: 0 };
};
export const CONTACTS = (score) => [{ at: R.PARK, name: '顶开活门', gap: (t) => DOORS[0] - REACH - ROLL.at(t) }, ...PAWL.at.map((at, i) => ({ at, name: '压过棘爪', gap: (t) => (PAWLS[i] - ROLL.at(t)) * Math.sin(PAWL.lean) + 0.5 * Math.cos(PAWL.lean) - 0.5 })), { at: R.IN, name: '碰倒拨杆开关', gap: (t) => LEVER.at - 0.5 - ROLL.at(t) }, { at: R.TOP, name: '单向门挡住', gap: (t) => front(score, t) - DOORS[1] - REACH }, ...[R.REFUSE, ...R.PASS].map((at) => ({ at, name: at === R.REFUSE ? '锤撞不开' : '交棒', gap: (t) => {
  const [head, , old] = balls(score, t);
  const { p } = t < at || at === R.REFUSE ? head : old;
  return Math.hypot(p[0] + SEAT, p[1]);
} }))];
