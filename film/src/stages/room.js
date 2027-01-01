// 屋子。没有长长的红轨，镜头停在那里，球自己在画面里跑，被一件件机关打来打去。
// 每间一条连撞球路，机关从球路反推。重音一到，除了撞球，屋子也跟着变样：台面换色、布景立起来、灯墙翻面。
import * as THREE from 'three';
import { World, aimAt, running, seen } from '../world.js';
import { Track } from '../track.js';
import { CLS, FX, rng } from '../geom.js';
import { Gears, wake } from '../gear.js';
import { PART, seat } from '../kit.js';
import { relay } from '../rally.js';
import { shed, slide, soft } from '../cams.js';
import { clamp, mix, smooth } from '../timeline.js';

const rad = (d) => (d * Math.PI) / 180;
// 画面 xy 处往下看，落在离地 z 的哪一点。立面里跑的球给 y，落在那一面上
export function under(cam, [x, y], { z = 0.5, y: wall } = {}, aspect = 16 / 9) {
  const h = Math.tan(rad(cam.fov) / 2);
  const d = cam.back.clone().negate().addScaledVector(cam.right, (x * 2 - 1) * h * aspect).addScaledVector(cam.up, (1 - y * 2) * h);
  const k = wall === undefined ? (z - cam.eye[2]) / d.z : (wall - cam.eye[1]) / d.y;
  return cam.eye.map((e, i) => e + d.getComponent(i) * k);
}
// 定镜。eye 看向 aim，aim 在画面正中
export const fix = (eye, aim, fov, roll = 0) => aimAt(eye, aim, [0.5, 0.5], fov, rad(roll));
// 运镜的关键帧 [[帧, 数, 数...], ...]，两头停稳，中间一路顺过去
export const glide = (keys) => (t) => {
  const n = keys.length;
  let i = 0;
  while (i < n - 2 && t > keys[i + 1][0]) i++;
  const [a, b] = [keys[i], keys[i + 1]];
  const [T, k] = [b[0] - a[0], clamp((t - a[0]) / (b[0] - a[0]))];
  const slope = (j, c) => {
    if (j === 0 || j === n - 1) return 0;
    const [l, r] = [[j - 1, j], [j, j + 1]].map(([p, q]) => (keys[q][c] - keys[p][c]) / (keys[q][0] - keys[p][0]));
    return l * r <= 0 ? 0 : (2 * l * r) / (l + r);
  };
  return a.slice(1).map((v, q) => {
    const c = q + 1;
    return v * (1 + 2 * k) * (1 - k) ** 2 + slope(i, c) * T * k * (1 - k) ** 2 + b[c] * k * k * (3 - 2 * k) - slope(i + 1, c) * T * k * k * (1 - k);
  });
};
// 平视、朝着 +y 的镜头，pitch 往下为负。正俯视也不会转向
export const pitched = (eye, pitch, fov) => {
  const [c, s] = [Math.cos(rad(pitch)), Math.sin(rad(pitch))];
  return { eye, fov, right: new THREE.Vector3(1, 0, 0), up: new THREE.Vector3(0, -s, c), back: new THREE.Vector3(0, -c, -s) };
};
// 长焦从远处压下来，立着的东西全成了平面图案；换成广角凑近，图案一根根站起来。aim 处的大小始终不变
// a、b 是 [俯角, 视角]，tall 是画面在 aim 处有多高
export const unfold = (aim, [pa, fa], [pb, fb], tall, t0, t1) => (t) => {
  const k = smooth((t - t0) / (t1 - t0));
  const [pitch, fov] = [mix(pa, pb, k), fa * (fb / fa) ** k];
  const far = tall / 2 / Math.tan(rad(fov) / 2);
  return pitched([aim[0], aim[1] - Math.cos(rad(pitch)) * far, aim[2] - Math.sin(rad(pitch)) * far], pitch, fov);
};
// 球在 1080 高的画面里有多大
export const size = (cam, p) => {
  const d = new THREE.Vector3(...p.map((v, i) => v - cam.eye[i]));
  return 540 / Math.tan(rad(cam.fov) / 2) / d.length();
};

// 重音打下去镜头往后一挫，再慢慢贴回来。球挨打以后先自己冲出去，镜头不追
export const kicks = (level) => Object.entries(level).map(([at, l]) => ({ at: Number(at), level: l }));
const recoil = (hits, t) => {
  let v = 0;
  for (const h of hits) {
    const k = t - h.at;
    if (k > 0 && k < 90) v += (h.level === 'big' ? 2.6 : h.level === 'mid' ? 1.3 : 0.3) * Math.min(1, k / 2) * Math.exp(-k / 20);
  }
  return v;
};
// 要球在 to 这一帧落在画面 xy，该让它滚到哪里
export const land = ({ from, cam, creep, kicks = [] }, to, xy, at) => under(shoot({ from, cam, creep }, to, kicks, null), xy, at);
// 一间屋子的镜头。每项 { from, cam, creep }，cam 是定好的机位，或 { eye, fov }，由刀口前球在画面里的位置定朝向。creep 是每帧往前推多少
export function lens(play, hits, list, enter) {
  const cams = [];
  let last = enter;
  for (const o of list) {
    const p = play.at(o.from).p;
    const cam = o.cam ?? aimAt(o.eye, p, last, o.fov, rad(o.roll ?? 0));
    cams.push({ ...o, cam });
    const end = list[cams.length]?.from ?? play.to;
    last = seen(shoot(cams.at(-1), end - 0.01, hits, play), play.at(end - 0.01).p);
  }
  return { cams, exit: last, view: (t) => shoot(cams.findLast((c) => c.from <= t) ?? cams[0], t, hits, play) };
}
// cam 可以是一段运镜 cam(t)。calm 是 [从哪帧, 到哪帧] 把后挫收干净，画面要和别处严丝合缝时用。长焦的镜头写 jolt，后挫按视角缩小
export function shoot({ from, cam: at, creep = typeof at === 'function' ? 0 : 0.004, follow, calm, jolt }, t, hits, play) {
  const cam = typeof at === 'function' ? at(t) : at;
  const f = cam.back;
  const go = creep * (t - from);
  const eye = cam.eye.map((e, i) => e - f.getComponent(i) * go);
  const c = { ...cam, eye, fov: cam.fov + recoil(hits.filter((h) => h.at >= from), t) * (calm ? 1 - smooth((t - calm[0]) / (calm[1] - calm[0])) : 1) * (jolt ? cam.fov / 38 : 1) };
  if (!follow) return c;
  // 慢半拍地挪一挪，只跟一部分，球还是自己在画面里跑
  const [a, b] = [from, t].map((k) => soft((q) => play.at(Math.min(Math.max(q, from), play.to)).p, k - (follow.late ?? 14), 9));
  return { ...c, eye: c.eye.map((e, i) => e + (b[i] - a[i]) * (follow.k?.[i] ?? 0)) };
}

// 每一下重音荡开一次颜色。list 是台面几套颜色 [底, 花, 点]，hits 里每一下换到下一套
export const washes = (hits, list, speed = 2.4) => {
  const at = (t) => hits.findLastIndex((h) => t >= h.at + 1);
  return {
    tints: (t) => list[(Math.max(at(t), 0)) % list.length],
    wash: (t) => {
      const i = at(t);
      if (i < 0) return null;
      const k = t - hits[i].at;
      const [a, b] = list[(i + 1) % list.length];
      return { p: hits[i].p, r: speed * k + 0.5, a, b };
    },
  };
};

// 从 mark 起新加的零件，到了 at 这一帧才从台面里弹起来，上面的灯也跟着那时才亮
export const since = (b, set) => [b, b.pos.length / 3, set.lamps.length, set];
// rigid 是连自己会动的零件也一起压下去，不留半截悬着
export function spring([b, from, lamp, set], at, [x, y], z = 0, rigid = false) {
  for (let i = from; i < b.pos.length / 3; i++) {
    if (b.fx[i * 4] !== FX.NONE && !rigid) continue;
    [b.fx[i * 4], b.fx[i * 4 + 1], b.fx[i * 4 + 2]] = [FX.GROW, at, 1];
    [b.hub[i * 4], b.hub[i * 4 + 1], b.hub[i * 4 + 2]] = [x, y, z];
  }
  for (let i = lamp; i < set.lamps.length; i++) set.lamps[i].born = at;
}

// 摆一件布景。零件箱里的零件写名字，别的给一个画法。at 是到哪一帧才立起来，不写就一直在
export function prop(set, what, x, y, { C, city = false, turn = 0, k = 1, z = 0, at, args, rigid } = {}) {
  const side = y < 0 ? -1 : 1;
  const b = seat(set, x, Math.abs(y), side, { turn: turn + (side < 0 ? Math.PI : 0), k, z });
  const mark = since(b, set);
  if (typeof what === 'string') PART[what](set, b, C, city, args);
  else what(b, set, C);
  if (at !== undefined) spring(mark, at, [x, y], z, rigid);
  b.free();
}

// 刀口接球：头一帧球在画面 enter 处，镜头平着挪，n 帧里放回 cam 自己的取景。画面不转
// loose 的不粘着球，球刚过刀口就要挨打的时候用
export const dock = (cam, enter, ball, from, n = 26, loose = false) => (t) => {
  const at = (f) => (typeof cam === 'function' ? cam(f) : cam);
  if (loose) return shed(at(t), () => [at(from), ball(from)], enter, (t - from) / n);
  const [c, p, k] = [typeof cam === 'function' ? cam(t) : cam, ball(t), (t - from) / n];
  return k >= 1 ? c : slide(c, p, enter.map((x, i) => mix(x, seen(c, p)[i], smooth(Math.max(k, 0)))));
};
// 画面印在玻璃上，从 xy 这一点撞碎。首触那一帧还是完整的，下一帧裂开，碎片朝镜头和四周飞出去
export function shatter(at, [cx, cy], seed) {
  const r = rng(seed);
  const [ax, ay] = [cx * 16, (1 - cy) * 9];
  const rings = [0, 0.7, 1.7, 3.2, 5.4, 8.6, 13, 20];
  const arms = 13;
  const spoke = Array.from({ length: arms }, (_, i) => ((i + r() * 0.6) / arms) * Math.PI * 2);
  const at0 = rings.map((d, j) => spoke.map((a) => {
    const [e, f] = [a + (j ? (r() - 0.5) * 0.3 : 0), d * (0.84 + r() * 0.32)];
    return [ax + Math.cos(e) * f, ay + Math.sin(e) * f];
  }));
  const list = [];
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < arms; i++) {
    const k = (i + 1) % arms;
    const quad = [at0[j][i], at0[j][k], at0[j + 1][k], at0[j + 1][i]];
    // 裁到画面里，大块再对角劈开
    for (const loop of j > 1 ? [[quad[0], quad[1], quad[2]], [quad[0], quad[2], quad[3]]] : [quad]) {
      const p = clip(loop, 16, 9, 0.5);
      if (p.length < 3) continue;
      const c = [0, 1].map((q) => p.reduce((m, v) => m + v[q], 0) / p.length);
      const [dx, dy] = [c[0] - ax, c[1] - ay];
      const d = Math.hypot(dx, dy) || 1;
      const a = r() * Math.PI * 2;
      list.push({ p, c, wait: 1 + d * 0.55, go: [(dx / d) * (0.10 + r() * 0.1), (dy / d) * (0.10 + r() * 0.1) - 0.02], near: 0.10 + r() * 0.12, axis: [Math.cos(a), Math.sin(a)], spin: (r() - 0.5) * 0.34 });
    }
  }
  const far = 5;
  return {
    until: at + 40,
    draw(b, t, cam) {
      const k = t - at;
      if (k < 0 || t >= at + 40) return;
      const h = Math.tan(rad(cam.fov) / 2);
      // 画面坐标 16×9，深度从镜头量起
      const P = ([x, y, z]) => cam.eye.map((e, i) => e - cam.back.getComponent(i) * z + (cam.right.getComponent(i) * ((x / 8) - 1) * h * (16 / 9) + cam.up.getComponent(i) * ((y / 4.5) - 1) * h) * far);
      b.free().set({ ink: [0, 0, 0, 0], cls: CLS.SKIN, s: -1, n: 202, fx: [0, 0, 0, 0], hub: [0, 0, 0, 0] });
      const N = cam.back.toArray();
      const face = (pts, uvs, id) => { b.set({ id }); for (let i = 1; i < pts.length - 1; i++) b.tri(pts[0], pts[i], pts[i + 1], N, N, N, uvs[0], uvs[i], uvs[i + 1]); };
      if (k < 1) return face([[-1, -1], [17, -1], [17, 10], [-1, 10]].map(([x, y]) => P([x, y, far])), [[-1, -1], [17, -1], [17, 10], [-1, 10]].map(([x, y]) => [x / 16, y / 9]), 20);
      list.forEach(({ p, c, wait, go, near, axis, spin }, i) => {
        const q = Math.max(0, k - wait);
        const z = far - near * q * (1 + q * 0.03);
        if (z < 0.8) return;
        const [cs, sn] = [Math.cos(spin * q), Math.sin(spin * q)];
        const pts = p.map(([x, y]) => {
          // 绕自己中心、画面里的一根轴翻
          const [u, v] = [x - c[0], y - c[1]];
          const [l, m] = [u * axis[0] + v * axis[1], -u * axis[1] + v * axis[0]];
          const [m1, z1] = [m * cs, m * sn * 0.45];
          return P([c[0] + go[0] * q * 1.6 + l * axis[0] - m1 * axis[1], c[1] + go[1] * q * 1.6 + l * axis[1] + m1 * axis[0], z + z1]);
        });
        face(pts, p.map(([x, y]) => [x / 16, y / 9]), 20 + (i % 170));
      });
    },
  };
}
// 四边多留 m，镜头挫一下也露不出边
const clip = (loop, w, h, m) => [[0, 1, m], [0, -1, w + m], [1, 1, m], [1, -1, h + m]].reduce((list, [ax, s, o]) => list.flatMap((p, i) => {
  const q = list[(i + 1) % list.length];
  const [a, b] = [p, q].map((v) => s * v[ax] + o);
  const cut = () => { const k = a / (a - b); return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]; };
  return a >= 0 ? (b >= 0 ? [p] : [p, cut()]) : b >= 0 ? [cut()] : [];
}), loop);

// 撞击名单交给画面。球路里每一下给出受力点和方向，strength 决定演多重
export const strikes = (play, level) => play.hits.map((n) => {
  const r = play.list?.find((q) => q.hits.includes(n)) ?? play;
  const p = r.put(n.q, 0.5 + (n.high ?? 0));
  return { at: n.at, level: level[n.at] ?? 'low', p, push: r.up === undefined ? [n.n[0], n.n[1], 0] : [n.n[0], 0, n.n[1]], s: -900, stay: true, ...n.show };
});

export function room(film, { play, hits, C, build, look, light, seed = 1, key = [-0.42, -0.46, 0.78], base = 1, tail, gear, ground = {}, vars, extra, sparks, pose, on }) {
  const track = new Track([[-300, 0], [300, 0]], { at: [-300, 0, 0], s0: -300 });
  let gears;
  return new World(film, {
    track, seed, key, hits, half: 1.5, on,
    build(set) {
      if (ground) {
        const { x0 = -70, x1 = 70, y0 = -60, y1 = 90, z = -0.02 } = ground;
        const b = set.at(0, 0).free();
        b.set({ ink: [1, 0, 0, 0], id: 1, cls: CLS.GROUND, s: 0, n: 1, fx: [0, 0, 0, 0], hub: [0, 0, 0, 0] });
        const c = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
        const P = c.map(([x, y]) => [x, y, z]);
        const n = [0, 0, 1];
        b.tri(P[0], P[1], P[2], n, n, n, c[0], c[1], c[2]);
        b.tri(P[0], P[2], P[3], n, n, n, c[0], c[2], c[3]);
      }
      gears = new Gears(set, C, play, { base });
      gears.all(gear);
      build?.(set, gears, C);
    },
    extra(w) { gears.mount(w); extra?.(w, gears); },
    vars: (t) => { const v = gears.vars(t); return vars ? vars(t, v) : v; },
    pose(w, t, shot, ball) { gears.pose(t); pose?.(w, t, shot, ball); },
    sparks(b, t, shot, w) {
      if (tail !== false) wake(b, play, t, tail);
      gears.draw(b, t);
      gears.crack(b, t, w.view(t, shot).eye);
      sparks?.(b, t, shot, w);
    },
    light: (t, l, c) => (t < (l.born ?? -1) + 2 ? 0 : (light ?? running)(t, l, c)),
    look: { margin: -1, streak: 0, rush: 0, squat: 0.5, sunk: true, ...look },
  });
}

// 几间屋子连着排。前一间球停在画面哪里，后一间就从那里接。用到时才算，算一次
// window(t) 说这一帧要不要把另一镜的画面印进来，返回那一帧的帧号
export const suite = (plans, enter) => {
  let list;
  const first = () => (typeof enter === 'function' ? enter() : enter);
  const rooms = () => (list ??= plans.reduce((done, plan) => [...done, plan(done.at(-1)?.exit ?? first(), done.at(-1))], []));
  return {
    rooms,
    stage: (name) => rooms().find((r) => r.name === name)?.stage,
    shots: () => rooms().flatMap(({ name, play, hits, cams, view, window }) => cams.map(({ from, look, light }) => ({ from, set: name, rig: 'top', right: true, ball: (t) => play.at(t), view, hits, look, light, window }))),
  };
};
export { relay, clamp, mix, smooth };
