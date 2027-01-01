// 奖杯和两张脸共用的一条轮廓。绕中轴转一圈是奖杯，左右各描一遍，外面就是两张面对面的侧脸。
import { mix } from '../timeline.js';

export const TALL = 10; // 奖杯多高
// 从下到上 [高, 离中轴多远]：底座是脖子，两道箍是下巴和嘴唇，杯柱最细的地方是鼻尖，杯口是额头
const KEY = [
  [0, 3.8], [0.35, 3.72], [0.8, 3.2], [1.3, 2.7], [1.7, 1.95], [2.05, 1.5], [2.5, 1.38], [2.85, 1.62], [3.1, 1.9], [3.4, 1.62], [3.65, 1.38], [3.9, 1.5],
  [4.05, 1.78], [4.2, 1.52], [4.5, 1.3], [4.8, 1.5], [5.05, 1.78], [5.2, 1.6], [5.32, 0.95], [5.5, 0.44], [5.75, 0.38], [6.1, 0.72], [6.7, 1.32], [7.2, 1.85], [7.55, 2.22], [7.9, 2.26], [8.25, 2.1], [8.7, 2.16], [9.3, 2.5], [9.75, 2.95], [10, 3.25],
];
// 过每个点的平滑曲线，不会冲过头
const slope = KEY.map((_, i) => {
  if (!i || i === KEY.length - 1) return 0;
  const [a, b] = [[i - 1, i], [i, i + 1]].map(([p, q]) => (KEY[q][1] - KEY[p][1]) / (KEY[q][0] - KEY[p][0]));
  return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
});
export function half(z) {
  if (z <= KEY[0][0]) return KEY[0][1];
  if (z >= TALL) return KEY.at(-1)[1];
  const i = KEY.findIndex(([q]) => q > z) - 1;
  const [[z0, x0], [z1, x1]] = [KEY[i], KEY[i + 1]];
  const [T, k] = [z1 - z0, (z - z0) / (z1 - z0)];
  return x0 * (1 + 2 * k) * (1 - k) ** 2 + slope[i] * T * k * (1 - k) ** 2 + x1 * k * k * (3 - 2 * k) - slope[i + 1] * T * k * k * (1 - k);
}
// 从 z0 到 z1 描一段轮廓
export const outline = (z0 = 0, z1 = TALL, step = 0.08) => { const n = Math.ceil((z1 - z0) / step); return Array.from({ length: n + 1 }, (_, i) => { const z = mix(z0, z1, i / n); return [half(z), z]; }); };
// 球掉进杯子，卡在鼻尖上面：球心停在多高
export const REST = (() => {
  for (let c = 7.4; c > 5.6; c -= 0.002) for (const [x, z] of outline(5.5, 8, 0.02)) if (Math.hypot(x, z - c) < 0.5) return c;
  return 6;
})();
