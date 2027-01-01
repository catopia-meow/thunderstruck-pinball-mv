// 连撞时先停好镜头，让钢珠穿过画面，保留观众判断速度的参照。
import * as THREE from 'three';
import { aimAt, seen } from './world.js';
import { clamp, mix, smooth } from './timeline.js';

export const lerp = (a, b, k) => a.map((x, i) => mix(x, b[i], k));
// 定镜：从 eye 看向 aim，aim 在画面正中
export const still = (eye, aim, fov, roll = 0) => aimAt(eye, aim, [0.5, 0.5], fov, roll);
// p 落在画面哪里，不收边。快到镜头侧面和背后时也给得出一个连续的数，归到它所在的那一侧
export function glimpse(cam, p, aspect = 16 / 9) {
  const d = new THREE.Vector3(...p.map((v, i) => v - cam.eye[i]));
  const [x, y, z] = [d.dot(cam.right), d.dot(cam.up), -d.dot(cam.back)];
  const h = Math.max(z, 0.35 * Math.hypot(x, z)) * Math.tan((cam.fov * Math.PI) / 360) * 2;
  return [0.5 + x / h / aspect, 0.5 - y / h];
}
// 朝哪看：水平角和俯仰角
export const gaze = (cam) => [Math.atan2(-cam.back.y, -cam.back.x), Math.asin(clamp(-cam.back.z, -1, 1))];
// 从 from 转到 to，眼位另给。只混朝向和视角，球在画面里的位置由它自己走出来
export const turn = (from, to, k, eye = lerp(from.eye, to.eye, k)) => {
  const [[a, b], [c, d]] = [gaze(from), gaze(to)];
  const [yaw, pitch] = [a + Math.atan2(Math.sin(c - a), Math.cos(c - a)) * k, mix(b, d, k)];
  const q = Math.cos(pitch);
  return still(eye, [eye[0] + Math.cos(yaw) * q, eye[1] + Math.sin(yaw) * q, eye[2] + Math.sin(pitch)], mix(from.fov, to.fov, k));
};
// 离边框近了才往里收，收得平滑：里面八成不动，最多到 95%
const keep = (x) => {
  const v = x - 0.5;
  const over = Math.abs(v) - 0.4;
  return over <= 0 ? x : 0.5 + Math.sign(v) * (0.4 + 0.05 * Math.tanh(over / 0.05));
};
// 两个机位之间过渡，镜头自己转自己的，k 从 0 到 1。球快出画时让一让，把它留在画面里
export const settle = (from, to, p, k) => {
  if (k <= 0) return from;
  if (k >= 1) return to;
  const c = turn(from, to, k);
  const at = glimpse(c, p);
  const hold = smooth(Math.min(k, 1 - k) / 0.15);
  const xy = at.map((x) => mix(x, keep(x), hold));
  return xy[0] === at[0] && xy[1] === at[1] ? c : aimAt(c.eye, p, xy, c.fov);
};
// 也是两个机位之间过渡，由球带着走：t0 起步，t1 停稳。球在画面里的位置和快慢两头都接得上，所以镜头不顿。
// from、to 是 t → 机位，ball 是 t → 球心，via 是中途想让球待的地方，每项 [帧, x, y]
export function ride(t, [t0, t1], from, to, ball, { via = [], eye } = {}) {
  if (t <= t0) return from(t);
  if (t >= t1) return to(t);
  const at = (cam, k) => seen(cam(k), ball(k));
  const less = (a, b) => a.map((x, i) => x - b[i]);
  const [a, b] = [at(from, t0), at(to, t1)];
  const xy = flow(t, [[t0, ...a], ...via, [t1, ...b]], less(at(from, t0 + 1), a), less(b, at(to, t1 - 1)));
  const [c, d, k] = [from(t), to(t), smooth((t - t0) / (t1 - t0))];
  return aimAt(eye ? eye(t) : lerp(c.eye, d.eye, k), ball(t), xy, mix(c.fov, d.fov, k));
}
// 从头顶落到球后面，t0 起步，t1 停稳。转角、俯角、远近各自匀着变，眼位由它们反推。直接混眼位的话，镜头离开头顶那几帧画面会猛地甩过头
export function swoop(t, [t0, t1], from, to, ball, aspect = 16 / 9) {
  if (t <= t0) return from(t);
  if (t >= t1) return to(t);
  const at = (cam, k) => seen(cam(k), ball(k));
  const [p, a, b, a1, b1] = [ball(t), at(from, t0), at(to, t1), at(from, t0 + 1), at(to, t1 - 1)];
  const [x, y] = flow(t, [[t0, ...a], [t1, ...b]], a.map((v, i) => a1[i] - v), b.map((v, i) => v - b1[i]));
  const [c, d, k] = [from(t), to(t), smooth((t - t0) / (t1 - t0))];
  const far = (cam) => Math.log(Math.hypot(...p.map((v, i) => v - cam.eye[i])));
  const cam = turn(c, d, k, [0, 0, 0]);
  const h = Math.tan((cam.fov * Math.PI) / 360);
  const ray = cam.back.clone().negate().addScaledVector(cam.right, (x * 2 - 1) * h * aspect).addScaledVector(cam.up, (1 - y * 2) * h).normalize();
  const n = Math.exp(mix(far(c), far(d), k));
  return { ...cam, eye: p.map((v, i) => v - ray.getComponent(i) * n) };
}
// 球弹来弹去的时候，镜头跟的是前后 n 帧匀开的那条线，不跟着抖
export const soft = (ball, t, n) => {
  let [sum, all] = [[0, 0, 0], 0];
  for (let i = -n; i <= n; i++) {
    const w = 1 + Math.cos((Math.PI * i) / (n + 1));
    sum = sum.map((x, j) => x + ball(t + i)[j] * w);
    all += w;
  }
  return sum.map((x) => x / all);
};
// 换个机位，球还留在画面里原来那一处。刀口两侧用它接
export const match = (prev, p, eye, fov) => aimAt(eye, p, seen(prev, p), fov);
// 刀口接球：k 是 0 时球落在画面 xy，到 1 时放回镜头自己的取景。倒着用就是临走之前把球送到下一镜要的地方
export const carry = (cam, p, xy, k) => (k >= 1 ? cam : aimAt(cam.eye, p, lerp(xy, seen(cam, p), smooth(k)), cam.fov));
// 朝向不变，把机位平行挪一挪，让 p 落到画面的 xy。俯视换镜头时用，免得画面打转
export function slide(cam, p, [x, y], aspect = 16 / 9) {
  const h = -new THREE.Vector3(...p.map((v, i) => v - cam.eye[i])).dot(cam.back) * Math.tan((cam.fov * Math.PI) / 360) * 2;
  const [u, v] = seen(cam, p);
  const [a, b] = [(u - x) * h * aspect, (y - v) * h];
  return { ...cam, eye: cam.eye.map((e, i) => e + cam.right.getComponent(i) * a + cam.up.getComponent(i) * b) };
}
// 刀口接球，但不粘着球：first 是刀口那一帧的 [取景, 球心]，要球落在画面 xy，差的那一截平移一点点收掉。球在这期间照样弹来弹去，镜头不跟着顿
export const shed = (cam, first, xy, k) => {
  if (k >= 1) return cam;
  const [c, p] = first();
  const to = slide(c, p, xy).eye;
  return { ...cam, eye: cam.eye.map((e, i) => e + (to[i] - c.eye[i]) * (1 - smooth(k))) };
};
// 跟在球旁边：f、l、z 是相对球底的前后、左右（左正）、高低，yaw 是行进方向
export const beside = (b, yaw, [f, l, z], fov, xy) => {
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
  return aimAt([b.p[0] + c * f - s * l, b.p[1] + s * f + c * l, b.p[2] - 0.5 + z], b.p, xy, fov);
};
// 关键帧之间平滑过渡。keys 每项 [帧, 数, 数……]
export const pan = (t, keys) => {
  let i = 0;
  while (i < keys.length - 2 && keys[i + 1][0] <= t) i++;
  const [[a, ...u], [b, ...v]] = [keys[i], keys[i + 1]];
  return lerp(u, v, smooth((t - a) / (b - a)));
};
// 也是关键帧，经过中间几帧时不停步。头尾停住，或者按给定的快慢 head、tail 接上
export const flow = (t, keys, head = [], tail = []) => {
  let i = 0;
  while (i < keys.length - 2 && keys[i + 1][0] <= t) i++;
  const lean = (j, n) => {
    if (j < 1) return head[n - 1] ?? 0;
    if (j > keys.length - 2) return tail[n - 1] ?? 0;
    return (keys[j + 1][n] - keys[j - 1][n]) / (keys[j + 1][0] - keys[j - 1][0]);
  };
  const [a, b] = [keys[i], keys[i + 1]];
  const d = b[0] - a[0];
  const k = clamp((t - a[0]) / d);
  return a.slice(1).map((_, m) => {
    const n = m + 1;
    return mix(a[n], b[n], k * k * (3 - 2 * k)) + d * k * (1 - k) * ((1 - k) * lean(i, n) - k * lean(i + 1, n));
  });
};
