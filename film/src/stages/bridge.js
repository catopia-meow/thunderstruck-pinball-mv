// 开合桥。桥板就是放大的拨板，铰链在路程 −1 处。球压上去的同时桥板往上一抽，把球扇过 40 D 的缺口。
// F10530 离板，F10557 过顶，F10584 贴回对岸同一条红轨。
import { World, aimAt } from '../world.js';
import { soft } from '../cams.js';
import { glide } from './room.js';
import { Track } from '../track.js';
import { CLS, FX } from '../geom.js';
import { INK, PART, block, bulb, card, marquee, rail, seat } from '../kit.js';
import { LAYER } from '../art.js';
import { PAL, RAYS } from './zones.js';
import { mix, smooth } from '../timeline.js';

const { cream, tint, blue, deep, black, red, yellow, orange } = INK;
export const B = { FROM: 10503, UP: 10530, TOP: 10557, DOWN: 10584, TO: 10610 };
const GAP = 40;
const HINGE = [-1.2, GAP + 5.2];
const LONG = 8;
const APEX = 9;
const TRACK = new Track([[-160, 0], [220, 0]], { at: [-160, 0, 0] });
const WATER = -13;
const C = PAL.day;

// 桥板抬起的角度，弧度。对岸那块平放着，球落下时往下一沉
const swing = (t) => {
  const k = t - (B.UP - 3);
  if (k <= 0) return 0;
  if (k < 7) return 0.52 * smooth(k / 7);
  return 0.52 - 0.07 * Math.exp(-(k - 7) / 9) * Math.sin((k - 7) * 0.8); // 甩出去以后先往回一挫，球还没飞过桥板的头，不能再往上追
};
const dip = (t) => {
  const k = t - B.DOWN;
  return k <= 0 ? 0 : -0.13 * Math.exp(-k / 7) * Math.sin(Math.min(k * 0.62, 40));
};

// 侧面看是一枚拨板：铰链处一个大圆，往外收细。局部 x 朝桥外、y 是高、拉伸方向是桥宽
function leaf(set, s, dir, v) {
  const b = seat(set, s, 0, 1, { base: true });
  const act = { fx: [FX.SWING, v, dir, 0], hub: [0, 0, -1.25, Math.PI / 2] };
  const [R, r] = [2.5, 0.62];
  const side = (grow) => {
    const out = [];
    const t = Math.asin((R - r) / LONG);
    for (let i = 0; i <= 20; i++) {
      const a = Math.PI / 2 + t + ((Math.PI - 2 * t) * i) / 20;
      out.push([Math.cos(a) * R * grow, Math.sin(a) * R * grow]);
    }
    for (let i = 0; i <= 8; i++) {
      const a = -Math.PI / 2 - t + ((Math.PI + 2 * t) * i) / 8;
      out.push([LONG - 1 + Math.cos(a) * r * grow, Math.sin(a) * r * grow]);
    }
    // 上沿压平，和红轨同高
    return out.map(([x, z]) => [x * dir, Math.min(z - 1.25 - (R - r) * 0.5 * Math.max(0, x / LONG), -0.16)]);
  };
  const wall = (loop, y0, y1, ink, edge) => b.set({ ink, id: set.id(), cls: CLS.SET, s: 0, n: 0, ...act }).prism(dir > 0 ? loop : loop.slice().reverse(), y0, y1, { map: (x, z, y) => [x, -y, z], side: { ink: edge } });
  wall(side(1), -2.5, 2.5, yellow, red);
  wall(side(0.72), 2.5, 2.66, red, red);
  wall(side(0.34), 2.66, 2.8, cream, cream);
  for (const y of [-2.6, 2.6]) {
    b.set({ ink: blue, id: set.id(), cls: CLS.SET, s: 0, n: 0, fx: [0, 0, 0, 0] }).lathe([[0.8, 0], [0.8, 0.5], [0, 0.7]], 20, (x, y1, z) => [x, y + (y > 0 ? 1 : -1) * z + (y > 0 ? 0.1 : -0.1), y1 - 1.25]);
  }
  // 板面上的红轨跟着一起转
  const at = b.world([0, 0, -1.25]);
  rail(set, { from: dir > 0 ? s : s - LONG + 1, to: dir > 0 ? s + LONG - 1 : s, guard: 0.3, gap: 0, act: { fx: act.fx, hub: [...at, Math.PI / 2] } });
}

function tower(set, s) {
  // 铰链旁两座桥头堡：竖起来的大灯泡筒，顶上一盏红灯
  for (const side of [1, -1]) {
    const b = seat(set, s, 5.2, side);
    const paint = (ink) => b.set({ ink, id: set.id(), cls: CLS.SET, s: 0, n: 0, fx: [0, 0, 0, 0], hub: [0, 0, 0, 0] });
    if (side > 0) {
      block(b, set, { w: 4.4, d: 4.4, h: 11 - WATER, z: WATER, layer: LAYER.wall + 3, tile: 6, roof: red, trim: cream, fx: [0, 0, 0, 0] });
      paint(yellow).lathe([[2.6, 11.2], [2.6, 11.9], [1.2, 13.2], [1.2, 14.4], [0, 16]], 8, (x, y, z) => [x, y + 2.2, z]);
      for (let i = 0; i < 6; i++) bulb(set, b, [-1.9 + i * 0.76, -0.3, 10.3], 0.2, { group: i % 2, bare: true, fx: [0, 0, 0, 0] });
    }
  }
}

function build(set) {
  rail(set, { from: -158, to: HINGE[0], guard: 0.3, under: 1.1 });
  rail(set, { from: HINGE[1], to: 215, guard: 0.3, under: 1.1 });
  leaf(set, HINGE[0], 1, 3);
  leaf(set, HINGE[1], -1, 4);
  tower(set, HINGE[0] - 3.4);
  tower(set, HINGE[1] + 3.4);
  // 两岸：路堤是一格格的石墙
  for (const [a, z] of [[-158, HINGE[0] - 1.6], [HINGE[1] + 1.6, 215]]) for (let s = a; s < z - 0.5; s += 8) {
    const w = Math.min(8, z - s);
    const b = seat(set, s + w / 2, -2.6, 1);
    block(b, set, { w, d: 5.2, h: -WATER - 1.1, z: WATER, layer: LAYER.wall + [4, 0][Math.floor(s / 8) & 1], tile: 8, roof: cream, trim: red, fx: [0, 0, 0, 0] });
  }
  // 水面
  {
    const b = set.at(0, 0).free();
    const n = [0, 0, 1];
    b.set({ ink: blue, id: 1, cls: CLS.GROUND, s: 0, n: 0, fx: [0, 0, 0, 0], hub: [0, 0, 0, 0] });
    const q = [[-170, -60], [230, -60], [230, 90], [-170, 90]];
    const V = q.map(([x, y]) => [x, y, WATER]);
    b.tri(V[0], V[1], V[2], n, n, n, ...[0, 1, 2].map((i) => [q[i][0], q[i][1] + 100]));
    b.tri(V[0], V[2], V[3], n, n, n, ...[0, 2, 3].map((i) => [q[i][0], q[i][1] + 100]));
  }
  // 河对岸的城，跟着低鼓下蹲
  for (let i = 0; i < 44; i++) {
    const s = -130 + i * 7.4;
    const near = Math.abs(s - GAP / 2) > 32;
    const b = seat(set, s, near ? 13 + (i % 3) * 2 : 34 + (i % 3) * 3, 1);
    const h = (near ? 9 : 15) + ((i * 7) % 6) * 2.2;
    b.place(b.world([0, 0, WATER]), [1, 0, 0], [0, 1, 0], [0, 0, 1]);
    if (i % 5 === 2) PART.coil(set, b, C, true);
    else block(b, set, { w: 6.6, d: 5, h: h + (near ? 11 : 6), layer: LAYER.wall + [0, 1, 2, 4, 5][set.pick(5)], tile: 7, roof: [red, yellow, blue][i % 3], trim: cream, s: i });
    if (i % 4 === 0) marquee(b, set, set.pick(16), { y: -0.7, z: h * 0.7 + 6, h: 3.4, s: i, lamps: 0.9 });
  }
  // 落地那一下，对岸弹起一块大字牌
  const b = seat(set, GAP + 19, 5.6, 1);
  b.place(b.world([0, 0, 0]), [Math.cos(-0.62), Math.sin(-0.62), 0], [Math.sin(0.62), Math.cos(0.62), 0], [0, 0, 1]);
  card(b, set, { z: 0.6, w: 13, h: 6.5, d: 0.5, layer: LAYER.word + 5, side: red, s: -1, fx: [FX.GROW, B.DOWN + 1, 0, 0], hub: [0, 0, 0, 0] });
}

// 桥板抬到 a 时，离铰链 r 的球被托多高。铰链在板面下 1.25，球心在板面上 0.5，板一斜这两段也跟着把球顶高一点
const ride = (r, a) => r * Math.tan(a) + (1.25 + 0.5) * (1 / Math.cos(a) - 1);
const lift = (t) => {
  if (t < B.UP) return ride(Math.max(0, bridgeAt(t) - HINGE[0]), swing(t));
  const k = (t - B.UP) / (B.DOWN - B.UP);
  if (k < 1) return 4 * APEX * k * (1 - k) + Z0 * (1 - k);
  const d = t - B.DOWN;
  // 落在活动桥板上，跟着板子沉一下
  return Math.max(-0.7, Math.sin(dip(t)) * Math.max(0, HINGE[1] - bridgeAt(t))) * (d > 0 ? 1 : 0);
};
const V = GAP / (B.DOWN - B.UP);
const bridgeAt = (t) => (t < B.UP ? (t - B.UP) * V * 0.94 : t < B.DOWN ? (t - B.UP) * V : GAP + (t - B.DOWN) * V * 0.94);
const Z0 = ride(bridgeAt(B.UP) - HINGE[0], swing(B.UP));
export const bridgeTravel = { at: bridgeAt };
export const bridgeLift = lift;

const at = (s, z = 0) => [s, 0, z];
const hits = [
  { at: B.UP - 1, s: 0, level: 'mid', dir: [0.1, 1], p: at(-0.4, 0.1), size: 1.6, soft: true },
  { at: B.DOWN, s: GAP, level: 'mid', dir: [0.1, 1], p: at(GAP, 0.1), size: 2.2, soft: true },
];

export const bridge = (film) => new World(film, {
  track: TRACK, seed: 71, half: 1.5, build, hits,
  vars: (t) => {
    const v = Array.from({ length: 5 }, () => [0, 1, 0]);
    v[3] = [-swing(t), 1, 0];
    v[4] = [-dip(t), 1, 0];
    return v;
  },
  light: (t, l, c) => {
    if (l.kind === 'rail') {
      if (l.s > GAP / 2) {
        // 对岸引路灯先亮着，过顶时换面，落地后灯浪往前跑
        const d = l.s - HINGE[1];
        const hue = t >= B.TOP ? 1 : 0;
        const wave = t > B.DOWN ? Math.exp(-(((d - (t - B.DOWN) * 2.4) / 5) ** 2)) : 0;
        return [Math.max(0.95 * Math.exp(-d / 60), wave), hue];
      }
      const d = l.s - c.ball.s;
      return d > -2 && d < 24 ? 1 - Math.max(0, d) / 26 : 0.1;
    }
    return (c.snaps + (l.group ?? 0)) % 2 ? 0.55 + 0.5 * Math.exp(-c.sSnap / 9) : 0.3;
  },
  look: { floor: [6, 5, 0, 0.5], tints: [blue, deep, cream], margin: 0, ground: WATER, sky: { top: yellow, low: cream, rays: RAYS(30), horizon: 0.25 }, rush: 0.02, streak: 0.8 },
});

// 侧面远景。球起飞时镜头往后让，慢半拍才跟上，球先冲到前头再落回来；落地时镜头收回去
const LEAD = glide([[B.UP - 2, 0.42], [B.UP + 20, 0.61], [B.DOWN - 4, 0.35], [B.DOWN + 20, 0.42]]);
export function bridgeView(t, w) {
  const [s, , z] = soft((k) => [bridgeAt(k), 0, lift(k)], t, 13);
  const out = smooth((t - B.UP + 6) / 26) * (1 - smooth((t - B.DOWN + 14) / 26));
  const high = z / APEX;
  const ahead = mix(-4.6, -2.2, out);
  const eye = [s + ahead, -mix(8.6, 16.1, out), mix(1.7, 2.6, out) + z * 0.42];
  return aimAt(eye, [s, 0, 0.5 + z], [LEAD(t)[0], mix(0.62, 0.36, high)], mix(48, 52, out) + (w.punch ?? 0));
}
// 点名段借这座桥的那一镜，机位照旧跟死，两头的球才接得上
export function rollView(t, w) {
  const s = bridgeAt(t);
  const z = lift(t);
  const out = smooth((t - B.UP + 6) / 26) * (1 - smooth((t - B.DOWN + 14) / 26));
  const high = z / APEX;
  const ahead = mix(-4.6, -2.2, out);
  const eye = [s + ahead, -mix(8.6, 17.6, out), mix(1.7, 2.6, out) + z * 0.42];
  return aimAt(eye, [s, 0, 0.5 + z], [mix(0.42, 0.33, out), mix(0.62, 0.34, high)], mix(48, 52, out) + (w.punch ?? 0));
}
export const bridgeBall = (t) => { const s = bridgeAt(t); return { s, p: [s, 0, 0.5 + lift(t)], f: TRACK.at(s), lift: lift(t) }; };
export const bridgeShot = { rig: 'low', right: true, travel: bridgeTravel, lift: bridgeLift, view: bridgeView };
