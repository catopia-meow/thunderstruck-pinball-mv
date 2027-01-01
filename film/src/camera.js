// 前奏、出膛和收尾的镜头。相机始终在球路右侧。前奏从球面起，棘轮咬一格就后退一步，退到俯视 55 度。
import { EV, DESIGN, ROWS, clamp, mix, ramp } from './timeline.js';
import { A, B, C, ballAt } from './path.js';

// 看点 x、y，距离，俯角
const STEPS = [
  [-0.7, 1.9, 5.9, 20], [-0.4, 2.1, 6.7, 24], [0.2, 2.2, 7.9, 29], [1.2, 2.2, 9.3, 35], [2.6, 2.1, 10.9, 42], [3.8, 2.05, 12.7, 49], [4.7, 2.1, 14.2, 55],
];
const WIDE = [6.4, 2.5, 17, 55];
const N_LOCK = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2 - 0.35, 13, 55];
const q = ballAt(EV.PIN3);
const THIRD = [(q[0] + C[0]) / 2 + 0.35, (q[1] + C[1]) / 2 - 0.45, 13.6, 55];
const lerp = (a, b, w) => a.map((v, i) => mix(v, b[i], w));
const follow = (t) => {
  const b = ballAt(t);
  return [b[0] + 1.2, b[1] - 0.6, 13, 55];
};
// 第三下打完镜头不追，看着球自己冲到右上角，刀口上停在画面 (0.72, 0.30)
const leave = (t) => {
  const b = ballAt(t);
  return [b[0] - 4.1, b[1] - 3.35, 14.6, 55];
};

// 两格之间慢慢漂四分之一步，咬下一格时十八帧退到位
function intro(t) {
  const i = Math.max(0, ROWS.findLastIndex((r) => r[0] <= t));
  if (i >= STEPS.length - 1) return lerp(drift(STEPS.length - 2, 1), STEPS.at(-1), snap(t - ROWS[STEPS.length - 1][0]));
  const now = drift(i, clamp((t - ROWS[i][0]) / (ROWS[i + 1][0] - ROWS[i][0])));
  return i ? lerp(drift(i - 1, 1), now, snap(t - ROWS[i][0])) : now;
}
const drift = (i, w) => lerp(STEPS[i], STEPS[i + 1], 0.25 * w);
const snap = (k) => 1 - (1 - clamp(k / 18)) ** 3;

// 收尾：远远看着球滚上去，再跟着它退回开场的构图
const NEAR = [1.67, 1.33, 13.4, 50];
const FAR = [4.6, 2.6, 13.4, 50];
const HOME = (() => { const [a, b] = [ballAt(0), ballAt(EV.OUT)]; const h = STEPS[0]; return [h[0] + b[0] - a[0], h[1] + b[1] - a[1], h[2], h[3]]; })();

export function cameraAt(t) {
  let k;
  if (t >= DESIGN.BACK) k = lerp(lerp(NEAR, FAR, ramp(t, DESIGN.BACK - 40, 17215)), HOME, ramp(t, 17215, EV.CUP + 30));
  else if (t < 1470) k = intro(t);
  else if (t <= EV.LAST_LAMP) k = lerp(STEPS.at(-1), WIDE, ramp(t, 1470, EV.LAST_LAMP - 20));
  else if (t <= EV.RELEASE) k = WIDE;
  else if (t <= EV.HIT2 + 4) k = lerp(WIDE, N_LOCK, ramp(t, EV.RELEASE, DESIGN.LOCK));
  else if (t <= DESIGN.LOCK3) {
    k = lerp(N_LOCK, follow(t), ramp(t, EV.HIT2 + 4, EV.HIT2 + 38));
    k = lerp(k, THIRD, ramp(t, DESIGN.LOCK3 - 39, DESIGN.LOCK3));
  } else if (t <= EV.HIT3 + 4) k = THIRD;
  else k = lerp(THIRD, leave(t), ramp(t, EV.HIT3 + 4, EV.HIT3 + 46));
  const punch = 2.6 * ramp(t, DESIGN.KICK - 1, DESIGN.KICK + 5) * (1 - ramp(t, DESIGN.KICK + 5, DESIGN.KICK + 42));
  return { x: k[0], y: k[1], dist: k[2], pitch: k[3], yaw: 90, fov: 40 + punch };
}
