// 人浪。球掉进前排，被一排举起来的大拳头当排球拍：一路小跳跑到头，一记长抛拍回去，再跑一遍。
// 后来大伙从人堆里举起一座奖杯，球在杯口左右各磕一下，掉进杯子里。灯跟着全灭，只剩这座杯。
import { CLS, rng } from '../geom.js';
import { INK } from '../kit.js';
import { Rally, stroke } from '../rally.js';
import { PAL, RAYS } from './zones.js';
import { Crowd, fan, stand } from './crowd.js';
import { REST, TALL, half, outline } from './vase.js';
import { dock, glide, lens, pitched, room, strikes } from './room.js';
import { clamp, mix, smooth } from '../timeline.js';

const { cream, tint, blue, deep, black, red, rust, yellow, orange } = INK;
const O = [0, 0, 0, 0];
const rad = (d) => (d * Math.PI) / 180;
export const H = { FROM: 13826, LOB: 13907, BACK: 13961, LIFT: 14067, DARK: 14147, TO: 14174 };
export const BASE = 5; // 奖杯举到多高
// 正面平视的取景：画面在 y=0 那一面有多高，正中看着哪里
export const CUP = { fov: 28, tall: 15, z: BASE + 6.7 };
export const straight = (pitch, fov, tall, x, z) => {
  const far = tall / 2 / Math.tan(rad(fov) / 2);
  return pitched([x, -Math.cos(rad(pitch)) * far, z - Math.sin(rad(pitch)) * far], pitch, fov);
};

// 一座奖杯，杯底在原点。外形就是那两张脸中间空出来的一块
export function goblet(b, set, v) {
  const paint = (ink, o) => b.set({ ink, id: set.id(), cls: CLS.MECH, s: 0, n: v, fx: O, hub: O, ...o });
  const band = (ink, z0, z1) => paint(ink).lathe(outline(z0, z1), 48);
  paint(red).lathe([[0, 0], [half(0), 0]], 48);
  band(red, 0, 0.8);
  band(yellow, 0.8, 2.05);
  band(red, 2.05, 2.85);
  band(yellow, 2.85, 3.4);
  band(orange, 3.4, 3.9);
  band(yellow, 3.9, 4.25);
  band(orange, 4.25, 4.8);
  band(yellow, 4.8, 9.5);
  band(cream, 9.5, TALL);
  paint(orange).lathe([...outline(5.8, TALL).reverse().map(([r, z]) => [Math.max(r - 0.16, 0.01), z]), [0, 5.8]], 48);
}

// 全场熄灯以后只剩一片发亮的杯影，压在球的身后
export function shape(b, set) {
  const loop = [...outline(0, TALL), ...outline(0, TALL).reverse().map(([x, z]) => [-x, z])];
  b.set({ ink: yellow, id: 21, cls: CLS.BURST, s: 1, n: 0, fx: O, hub: O }).prism(loop, -0.6, -0.55, { map: (x, z, y) => [x, -y, z], side: false });
}
const RIM = half(TALL);
export const volley = (enter) => {
  const floor = 4.7; // 拳头把球拍起来时球心多高
  const fist = (at, id, o) => ({ at, p: [id * 4.35, floor], by: 'fist', id, ...o });
  const long = { g: [0, -0.02], drag: 0.012 };
  const play = new Rally({ up: 0, g: [0, -0.05], drag: 0.045, nodes: [
    fist(H.FROM, -1, { n: [0.16, 0.987] }), fist(13853, 0), fist(13880, 1), fist(H.LOB, 2, long),
    fist(H.BACK, -2), fist(13987, -1), fist(14014, 0), fist(14040, 1), fist(H.LIFT, 2, { g: [0, -0.013], drag: 0.012 }),
    { at: 14120, p: [-RIM, BASE + TALL + 0.5], by: 'rim', g: [0, -0.02], drag: 0 },
    { at: H.DARK, p: [RIM, BASE + TALL + 0.5], by: 'rim', g: [0, -0.02], drag: 0 },
    { at: H.TO, p: [0, BASE + REST] },
  ] });
  const level = { [H.FROM]: 'mid', [H.LOB]: 'mid', [H.BACK]: 'mid', [H.LIFT]: 'mid', [H.DARK]: 'mid' };
  const hits = strikes(play, level);
  const path = glide([[H.FROM, 2, 9.2, -1, 6], [13872, 2, 12.7, 0, 6.8], [H.LIFT, 2, 12.7, 0, 6.8], [14112, 0, CUP.tall, 0, CUP.z], [H.TO, 0, CUP.tall, 0, CUP.z]]);
  const cam = (t) => { const [pitch, tall, x, z] = path(t); return straight(pitch, CUP.fov, tall, x, z); };
  const up = (t) => { const k = (t - H.LIFT) / 40; return k <= 0 ? -9 : BASE - 14 * (1 - smooth(k)) ** 2; }; // 奖杯升到多高
  // 球面离奖杯的轮廓还有多远
  const clear = (t) => {
    if (t <= H.LIFT) return 9;
    const [x, , z] = play.at(t).p;
    const y = z - up(t);
    return Math.min(...outline(0, TALL, 0.1).map(([r, q]) => Math.hypot(Math.abs(x) - r, y - q))) - 0.5;
  };
  return { name: 'volley', play, hits, clear, covers: ['rim'], ...lens(play, hits, [{ from: H.FROM, cam: dock(cam, enter, (t) => play.at(t).p, H.FROM, 24), calm: [H.DARK, H.TO - 2] }], enter), stage: (film) => {
    const { score } = film;
    const lit = (t) => 1 - 0.97 * smooth((t - H.DARK) / 3);
    return room(film, {
      play, hits, C: PAL.neon, seed: 131, ground: null, tail: { len: 10 },
      build(set, gears) {
        const lamps = [];
        // 远处一整面看台
        stand(set, (s, q, z) => [s, 24 + q, z], { from: -48, to: 48, lamps, base: -7, seed: 7, gap: 1.15, step: 4, boards: 12 });
        // 前面三排人
        const r = rng(9);
        [[1.7, -0.7, black], [3.9, 0.5, deep], [6.3, 1.7, rust], [8.9, 2.9, blue]].forEach(([y, z, ink], row) => {
          for (let x = -17 + (row % 2) * 1.3; x < 17; x += 2.7) {
            const b = set.at(0, 1).place([x + (r() - 0.5) * 0.7, y, z], [1, 0, 0], [0, 1, 0], [0, 0, 1], 1);
            fan(b, set, r, 4.6 + r() * 0.8, { ink, s: 1 });
            b.free();
          }
        });
        fists(set, gears, play, score, lit);
        const v = gears.slot((t) => [0, 1, 0.5 * Math.exp(-Math.max(0, t - H.LIFT) / 14), 0]);
        gears.add((b) => goblet(b, set, v), (t) => ({ p: [0, 0, up(t)], tilt: 0.09 * Math.sin((t - H.LIFT) * 0.16) * (1 - smooth((t - 14090) / 24)), show: t > H.LIFT && t <= H.DARK, cast: false }));
        gears.add((b) => shape(b, set), (t) => ({ p: [0, 0, BASE], show: t > H.DARK, cast: false }));
        gears.lamps = lamps;
      },
      extra(w, gears) { w.crowd = new Crowd(w, film, [gears.lamps]); },
      pose(w, t, shot, ball) {
        const c = w.crowd.uniforms;
        c.uCrowd.value.set(ball.p[0] * 1.9, 13, 0.32, 0.85); // 球到哪里，哪一片的灯就亮起来
        c.uSides.value.set(lit(t), lit(t));
        c.uClear.value.set(...ball.p, 1.4);
      },
      look: {
        level: lit, squat: 0, sunk: false,
        sky: (t) => {
          const i = [H.FROM, H.LOB, H.BACK, H.LIFT, H.DARK].findLastIndex((f) => t > f);
          const [top, low] = [[black, red], [black, red], [red, orange], [deep, tint], [red, rust], [black, black]][i + 1];
          return { top, low, horizon: 0.3, rays: RAYS(20, 1), turn: t * 0.0016 };
        },
      },
    });
  } };
};

// 一排大拳头，跟着低鼓一起往上顶。轮到谁，谁就把球拍走
const PAINT = [red, yellow, cream, orange, red, yellow, cream, orange, red];
function fists(set, gears, play, score, lit) {
  for (let i = 0; i < 9; i++) {
    const id = (i - 4) / 2;
    const mine = play.hits.filter((n) => n.by === 'fist' && n.id === id);
    const opt = { kick: 1.1, pull: 1 };
    const v = gears.slot((t) => [0, lit(t), mine.length ? stroke(play, mine, t, opt).glow : 0, 0]);
    const ink = PAINT[i];
    gears.add((b) => glove(b, set, ink, v), (t) => {
      const [, q] = score.beat(score.low, t);
      const bob = -0.95 + 0.75 * Math.sin(clamp((q - (i * 5) % 7) / 15) * Math.PI);
      const sway = 0.1 * Math.sin(t * 0.07 + i * 2.1);
      const home = [id * 4.35, 4.2];
      if (!mine.length) return { p: [home[0], 0, home[1] + bob], tilt: sway, cast: false };
      const n = mine.find((m) => t < m.at + 13) ?? mine.at(-1);
      const k = t - n.at;
      const w = k < 0 ? smooth((k + 15) / 9) : 1 - smooth((k - 9) / 12);
      const { x } = stroke(play, mine, t, opt);
      const at = [n.q[0] + n.n[0] * x, n.q[1] + n.n[1] * x];
      return { p: [mix(home[0], at[0], w), 0, mix(home[1] + bob, at[1], w)], tilt: mix(sway, Math.atan2(n.n[0], n.n[1]), w), cast: false };
    });
  }
}
// 泡沫大拳头：指节朝上，原点在指节正中
function glove(b, set, ink, v) {
  const paint = (c, o) => b.set({ ink: c, id: set.id(), cls: CLS.MECH, s: 0, n: v, fx: O, hub: O, ...o });
  const flat = (x, y, z) => [x, -z, y];
  const round = (cx, cz, rx, rz, a0, a1, n = 6) => Array.from({ length: n + 1 }, (_, i) => { const a = rad(mix(a0, a1, i / n)); return [cx + Math.cos(a) * rx, cz + Math.sin(a) * rz]; });
  const body = [...round(0.62, -1.25, 0.33, 0.3, -90, 0), ...round(0.55, -0.24, 0.42, 0.24, 0, 90), ...round(-0.55, -0.24, 0.42, 0.24, 90, 180), ...round(-0.62, -1.25, 0.33, 0.3, 180, 270)];
  paint(ink).prism(body, -0.62, 0.55, { map: flat, bottom: true, side: { ink } });
  // 四根手指和压在外面的大拇指
  paint(ink);
  for (let k = 0; k < 4; k++) { const x = -0.69 + k * 0.46; b.prism([...round(x, -0.8, 0.21, 0.16, 180, 360, 5), ...round(x, -0.22, 0.21, 0.18, 0, 180, 5)], 0.55, 0.78, { map: flat, side: { ink } }); b.set({ id: set.id() }); }
  paint(ink).prism([...round(0.42, -1.02, 0.24, 0.2, -90, 90, 6), ...round(-0.62, -1.02, 0.24, 0.2, 90, 270, 6)], 0.78, 1.0, { map: flat, side: { ink } });
  // 袖口和胳膊
  paint(ink === red ? cream : red).lathe([[0.62, -2.0], [0.7, -1.95], [0.7, -1.6], [0.6, -1.5]], 20);
  paint(ink === cream ? deep : blue).lathe([[0.5, -12], [0.46, -2]], 16);
}
