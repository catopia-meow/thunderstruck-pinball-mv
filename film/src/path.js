// 出膛段的球路。单位是球径 D，平面坐标 x 向右、y 沿台面上坡、z 垂直台面。
// 加速度取真机 6.5 度坡面上滚动钢球的数值，三次首触的帧号由坡度和机关行程解出。
import { EV, DESIGN, ROWS, clamp, mix, ramp } from './timeline.js';

const rad = (d) => (d * Math.PI) / 180;
export const BALL_MM = 27;
export const G = ((9.81 * Math.sin(rad(6.5)) * 5) / 7 / (BALL_MM / 1000)) / 3600;

const dir = (deg) => [Math.cos(rad(deg)), Math.sin(rad(deg))];
const add = (p, d, s) => [p[0] + d[0] * s, p[1] + d[1] * s];

export const SLOT_DEG = 35; // 发射槽朝右上
export const DROP_DEG = -55; // 第一枚针到第二枚针
export const CLIMB_DEG = 73; // 第二枚针之后上行
export const FALL_DEG = -40; // 弯顶之后斜落
export const EXIT_DEG = 45; // 第三枚针之后离开
export const SLOT_LEN = 10.4;
export const PRESS = 0.6; // 针被压进去的行程
export const BEND_R = 2;
const PUSH = 4; // 弹簧推球的帧数

export const S = [0, 0];
export const A = add(S, dir(SLOT_DEG), SLOT_LEN);
export const A2 = add(A, dir(SLOT_DEG), PRESS);

const aSlot = G * Math.sin(rad(SLOT_DEG));
const nCoast = EV.HIT1 - EV.RELEASE - PUSH;
const vSlot = (SLOT_LEN + 0.5 * aSlot * nCoast ** 2) / (nCoast + PUSH / 2);

const aDrop = G * -Math.sin(rad(DROP_DEG));
const nDrop = EV.HIT2 - DESIGN.ROLL;
export const B = add(A2, dir(DROP_DEG), 0.5 * aDrop * nDrop ** 2);
const vDrop = aDrop * nDrop;

// 第二枚针竖直上顶，球原有的向右速度不变
const FREE = EV.HIT2 + 4;
const vx = vDrop * Math.cos(rad(DROP_DEG));
const vClimb = vx / Math.cos(rad(CLIMB_DEG));
const nLeg = EV.SWEEP - FREE;
const LEG = vClimb * nLeg - 0.5 * G * Math.sin(rad(CLIMB_DEG)) * nLeg ** 2;

// 上行直段、弯顶、斜落直段，按能量守恒逐步积分
const ARC = BEND_R * rad(CLIMB_DEG - FALL_DEG);
function headingAt(s) {
  if (s < LEG) return rad(CLIMB_DEG);
  if (s < LEG + ARC) return rad(CLIMB_DEG) - (s - LEG) / BEND_R;
  return rad(FALL_DEG);
}
const SUB = 200;
const flight = [];
{
  const frames = EV.HIT3 - FREE;
  let x = B[0];
  let y = B[1];
  let s = 0;
  const dt = 1 / SUB;
  for (let i = 0; i <= frames * SUB; i++) {
    const v = Math.sqrt(Math.max(vClimb ** 2 - 2 * G * (y - B[1]), 1e-9));
    if (i % 10 === 0) flight.push([x, y, v, s]);
    // 中点法
    const h1 = headingAt(s + (v * dt) / 2);
    s += v * dt;
    x += v * dt * Math.cos(h1);
    y += v * dt * Math.sin(h1);
  }
}
const FLIGHT_RATE = SUB / 10;
export const C = flight.at(-1).slice(0, 2);
const vHit3 = flight.at(-1)[2];
const LEAVE = EV.HIT3 + 4;
const vExit = (vHit3 * Math.cos(rad(FALL_DEG))) / Math.cos(rad(EXIT_DEG));
const aExit = G * Math.sin(rad(EXIT_DEG));

// 压进机关再弹回：每帧相对首触点的位移。前 3 帧减速压到底，第 4 帧以离开速度经过首触点
const PRESS_KEYS = [0, 0.25, 0.46, PRESS, 0];
function pressAt(k) {
  if (k <= 0 || k >= 4) return 0;
  const i = Math.floor(k);
  return mix(PRESS_KEYS[i], PRESS_KEYS[i + 1], k - i);
}

// 弹簧座：每排第一盏灯亮起时棘轮咬紧一格，一格比一格狠。咬第八格之前，球还差最后一格
const NOTCH = [0.05, 0.06, 0.07, 0.085, 0.1, 0.11, 0.12, 0.13];
export function seatOffset(t) {
  let off = 0;
  NOTCH.forEach((n, i) => {
    const k = t - ROWS[i][0];
    off += k < 1 ? n : k < 3 ? mix(n, -0.385 * n, (k - 1) / 2) : k < 6 ? mix(-0.385 * n, 0, (k - 3) / 3) : 0;
  });
  if (t >= EV.TREMBLE && t < EV.LAST_LAMP) {
    const grow = clamp((t - EV.TREMBLE) / (EV.LAST_LAMP - EV.TREMBLE));
    off += 0.016 * (0.35 + grow) * Math.sin((t - EV.TREMBLE) * 2.1);
  }
  return off;
}

// 收尾：球沿发射槽往上滚，离槽口 1 D 时停住，再倒着滚回来，砸进松开的弹簧座。上下走同一条抛物线
const REST = NOTCH.reduce((m, n) => m + n, 0); // 弹簧全松时座的位置
const TOP = SLOT_LEN - 1;
const FROM = 1.2;
const ROOT = (Math.sqrt(2 * (TOP - FROM)) + Math.sqrt(2 * (TOP - REST))) / (EV.CUP - DESIGN.BACK);
const PEAK = DESIGN.BACK + Math.sqrt(2 * (TOP - FROM)) / ROOT;
const SINK = 0.6; // 砸下去以后弹簧不再弹起来
const sunk = (t) => (t <= EV.CUP ? 0 : SINK * (1 - Math.exp(-(t - EV.CUP) / 5)));
export const endOffset = (t) => (t <= EV.CUP ? TOP - 0.5 * (ROOT * (t - PEAK)) ** 2 : REST - sunk(t));
// 离弹簧座还有多远。砸进去以后球和座一起往下沉
export const cupGap = (t) => (t <= EV.CUP ? endOffset(t) - REST : 0);
// 球经过路程 s 的帧号：上去和回来
export const passes = (s) => { const k = Math.sqrt(2 * Math.max(TOP - s, 0)) / ROOT; return [PEAK - k, PEAK + k]; };

export function ballAt(t) {
  if (t >= DESIGN.BACK) return add(S, dir(SLOT_DEG), endOffset(t));
  if (t <= EV.RELEASE) return add(S, dir(SLOT_DEG), seatOffset(t));
  if (t <= EV.HIT1) {
    const k = t - EV.RELEASE;
    const s = k <= PUSH ? (0.5 * vSlot * k * k) / PUSH : (vSlot * PUSH) / 2 + vSlot * (k - PUSH) - 0.5 * aSlot * (k - PUSH) ** 2;
    return add(S, dir(SLOT_DEG), s);
  }
  if (t <= DESIGN.ROLL) {
    const e = 1 - (1 - clamp((t - EV.HIT1) / 4)) ** 2;
    return add(A, dir(SLOT_DEG), PRESS * e);
  }
  if (t <= EV.HIT2) return add(A2, dir(DROP_DEG), 0.5 * aDrop * (t - DESIGN.ROLL) ** 2);
  if (t <= FREE) return [B[0], B[1] - pressAt(t - EV.HIT2)];
  if (t <= EV.HIT3) {
    const u = (t - FREE) * FLIGHT_RATE;
    const i = Math.min(Math.floor(u), flight.length - 2);
    return [mix(flight[i][0], flight[i + 1][0], u - i), mix(flight[i][1], flight[i + 1][1], u - i)];
  }
  if (t <= LEAVE) return [C[0], C[1] - pressAt(t - EV.HIT3)];
  const k = t - LEAVE;
  return add(C, dir(EXIT_DEG), vExit * k - 0.5 * aExit * k * k);
}

// 撞针。返回针尖相对首触点位置的位移，正值朝球路，负值退回座内。
const OUT = 2; // 伸出长度
const spring = (k, amp, decay, rate) => (k <= 0 ? 0 : amp * Math.exp(-k / decay) * Math.sin(k * rate));
function pop(k) {
  if (k <= 0) return -OUT;
  if (k < 6) return -OUT * (1 - k / 6) ** 1.6;
  return spring(k - 6, 0.09, 4, 0.9);
}
export const PINS = [
  { at: A, axis: SLOT_DEG + 180, start: EV.RELEASE, hit: EV.HIT1 },
  { at: B, axis: 90, start: EV.RELEASE, hit: EV.HIT2 },
  { at: C, axis: 90, start: EV.PIN3, hit: EV.HIT3 },
];
export function pinAt(i, t) {
  const p = PINS[i];
  if (t < p.hit) return pop(t - p.start);
  const k = t - p.hit;
  if (i === 0) {
    if (t <= DESIGN.ROLL) return -PRESS * (1 - (1 - clamp(k / 4)) ** 2);
    const free = DESIGN.ROLL + 17; // 球横向让开以后才弹回
    if (t < free) return -PRESS;
    const j = t - free;
    if (t < 1880) return -PRESS * Math.exp(-j / 1.6) * Math.cos(j * 1.1);
    return -OUT * clamp((t - 1880) / 10);
  }
  if (k <= 4) return -pressAt(k);
  // 从压到底算起反顶 1.2 D：针贴着球往上送，到首触点前 0.6 D 停住，球继续离开
  const lift = ballAt(t)[1] - p.at[1];
  const settle = lift < PRESS ? 0 : -spring(k - 5, 0.1, 3.5, 1.2);
  const back = i === 1 ? EV.SWEEP : EV.HIT3 + 40;
  if (t < back) return Math.min(PRESS, lift) + Math.min(settle, 0);
  return mix(PRESS, -OUT, clamp((t - back) / 6));
}

// 弹簧座位置：推球 4 帧后停住并回弹，之后被球抛下
export function cupAt(t) {
  if (t >= DESIGN.BACK) return REST - sunk(t);
  if (t <= EV.RELEASE) return seatOffset(t);
  const k = t - EV.RELEASE;
  const stop = (vSlot * PUSH) / 2;
  if (k <= PUSH) return (0.5 * vSlot * k * k) / PUSH;
  return stop + 0.42 * Math.exp(-(k - PUSH) / 9) * Math.sin((k - PUSH) * 0.95);
}

// 槽口弹片，返回转轴和尖端。装在够靠后的地方，甩过来时尖端扫不到球
export function flapAt(t) {
  const swing = rad(SLOT_DEG + mix(2, 74, t < DESIGN.BACK ? ramp(t, EV.HIT1 + 3, EV.HIT1 + 9) : 0));
  const [c, s] = dir(SLOT_DEG);
  const hinge = [c * 8.8 + s * 0.84, s * 8.8 - c * 0.84];
  return [hinge, [hinge[0] + 1.6 * Math.cos(swing), hinge[1] + 1.6 * Math.sin(swing)]];
}

// 槽道中心线，用于生成槽底和红边。压针的行程在拐点外留出口袋。
export function centreline() {
  const line = [add(S, dir(SLOT_DEG), -6), A2, B];
  const drop = [B, [B[0], B[1] - PRESS]];
  const climb = [];
  for (let i = 0; i < flight.length; i += 12) climb.push(flight[i].slice(0, 2));
  climb.push(C);
  const press3 = [C, [C[0], C[1] - PRESS]];
  const exit = [C, add(C, dir(EXIT_DEG), 34)];
  return [line, drop, climb, press3, exit];
}

// 沿轨路程，从弹簧座算起。灯浪和红边的亮度都按它排布
const L_SLOT = SLOT_LEN + PRESS;
export const S_B = L_SLOT + 0.5 * aDrop * nDrop ** 2;
export const S_C = S_B + flight.at(-1)[3];
export const ROUTE = (() => {
  const pts = [[...add(S, dir(SLOT_DEG), -6), -6], [...A2, L_SLOT], [...B, S_B]];
  for (let i = 12; i < flight.length; i += 12) pts.push([flight[i][0], flight[i][1], S_B + flight[i][3]]);
  pts.push([...C, S_C], [...add(C, dir(EXIT_DEG), 34), S_C + 34]);
  return pts;
})();
export function travelAt(t) {
  const p = ballAt(t);
  const far = (q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  if (t >= DESIGN.BACK) return endOffset(t);
  if (t <= DESIGN.ROLL) return Math.min((p[0] - S[0]) / Math.cos(rad(SLOT_DEG)), L_SLOT);
  if (t <= EV.HIT2) return L_SLOT + far(A2);
  if (t <= FREE) return S_B;
  if (t <= EV.HIT3) {
    const u = Math.min((t - FREE) * FLIGHT_RATE, flight.length - 1);
    const i = Math.min(Math.floor(u), flight.length - 2);
    return S_B + mix(flight[i][3], flight[i + 1][3], u - i);
  }
  return t <= LEAVE ? S_C : S_C + far(C);
}
// 当前这段红轨的走向，角度
export const railHeading = (t) => (t <= EV.HIT1 || t >= DESIGN.BACK ? SLOT_DEG : t <= EV.HIT2 ? DROP_DEG : t <= DESIGN.APEX ? CLIMB_DEG : t <= EV.HIT3 ? FALL_DEG : EXIT_DEG);
// 球面倒影里红边的走向，只看这一帧。球停着的时候没有速度可取，用它滚来的那段轨，
// 蓄力和顶住第一枚针时都是发射槽，真正往下滚了才转成下坡
export function rollAt(t) {
  const [p, q] = [ballAt(t - 0.5), ballAt(t + 0.5)];
  const d = [q[0] - p[0], q[1] - p[1]];
  const l = Math.hypot(...d);
  return l > 1e-3 ? [d[0] / l, d[1] / l] : dir(t <= DESIGN.ROLL ? SLOT_DEG : railHeading(t));
}
export function nearestTravel(x, y) {
  let best = Infinity;
  let s = 0;
  for (let i = 0; i < ROUTE.length - 1; i++) {
    const [ax, ay, as] = ROUTE[i];
    const [bx, by, bs] = ROUTE[i + 1];
    const dx = bx - ax;
    const dy = by - ay;
    const w = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1));
    const d = Math.hypot(x - ax - w * dx, y - ay - w * dy);
    if (d < best) [best, s] = [d, mix(as, bs, w)];
  }
  return s;
}
