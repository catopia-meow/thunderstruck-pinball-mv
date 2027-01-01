// 分镜表。全片每一刀写在这里：从哪帧起，用哪场布景，哪个机位，球走哪条路。止点是下一刀的起点。
import { ZONES } from './stages/zones.js';
import { Launch } from './stages/launch.js';
import { thunder } from './stages/thunder.js';
import * as Entry from './stages/entry.js';
import { square } from './stages/plaza.js';
import { city } from './stages/city.js';
import { chorus } from './stages/cubes.js';
import * as Yard from './stages/yard.js';
import * as Planks from './stages/planks.js';
import * as Pause from './stages/pause.js';
import * as Table from './stages/table.js';
import * as Bridge from './stages/bridge.js';
import { backstage } from './stages/backstage.js';
import * as Relay from './stages/relay.js';
import { tower } from './stages/tower.js';
import { stadium } from './stages/bowl.js';
import { choir } from './stages/choir.js';
import * as Arena from './stages/arena.js';
import { Travel } from './score.js';
import { END, clamp, mix } from './timeline.js';

const SETS = {
  ...ZONES, planks: Planks.planks, launch: (film) => new Launch(film), yard: Yard.yard, entry: Entry.entry, pause: Pause.pause, table: Table.table, bridge: Bridge.bridge,
  relay: Relay.relay, arena: Arena.arena,
};
// 屋子的球路要一间接一间算，用到时才排
const SUITES = [thunder, square, city, chorus, backstage, tower, stadium, choir];
export const openStage = (name, film) => (SETS[name] ?? SUITES.map((s) => s.stage(name)).find(Boolean))(film);

export function edit(score) {
  const list = [];
  // 一场戏共用一条球路。cuts 每项是 [起始帧, 机位, 这一镜单独的设置]
  const scene = (set, common, cuts) => cuts.forEach(([from, rig, own]) => list.push({ from, set, rig, ...common, ...own }));

  // 前奏、出膛
  scene('launch', {}, [[0]]);
  // 喊声：每声换一间
  list.push(...thunder.shots());
  // 主歌一：放大的台面，再过一串翘板和节拍器
  for (const [from, view] of Yard.YARD_CUTS) list.push({ from, ...Yard.yardShot(score, view) });
  for (const [from, view] of Planks.PLANK_CUTS) list.push({ from, ...Planks.plankShot(view, () => Yard.yardEnd(score)) });
  // 进城：一个镜头不切，落到街面以后在圆楼中间连撞
  list.push({ from: 6440, ...Entry.entryShot }, ...square.shots());
  // 主歌二：夜城七个样子
  list.push(...city.shots());
  // 停顿
  scene('pause', { ball: Pause.pauseBall(score), travel: Pause.pauseTravel(score), view: Pause.pauseView, right: true }, [[8955, 'street']]);
  // 第二次副歌
  scene('table', Table.overShot(score), [[9764, 'top']]);
  list.push(...chorus.shots());
  scene('bridge', { ...Bridge.bridgeShot, ball: Bridge.bridgeBall }, [[10503, 'low']]);
  // 后台：整条街拍倒，后面是一条假透视的灯框走廊
  list.push(...backstage.shots());
  // 独奏接力：先从后台望见转盘，镜头再先一步赶到转盘前停住，等球自己滚进来
  scene('relay', { ball: Relay.relayBall(score), right: true }, [[11151, 'top', { view: Relay.doorView }], [11287, 'top', Relay.relayShot('wide')], [11931, 'top', Relay.relayShot('near')], [12144, 'top', Relay.relayShot('low')]]);
  // 塔楼：走不完的楼梯，一个镜头到底
  list.push(...tower.shots());
  // 看台
  list.push(...stadium.shots());
  // 对唱：两张脸
  list.push(...choir.shots());
  rollCall(score, list);
  // 一路后退，断电，回到发射槽
  scene('table', Table.backShot(score), [15976, 16555, 16713].map((f) => [f, 'top']));
  scene('launch', {}, [[17085]]);

  list.forEach((s, i) => {
    s.to = list[i + 1]?.from ?? END;
    if (s.to <= s.from) throw new Error(`分镜表顺序不对：F${s.from}`);
  });
  return list;
}

// 点名：十组零件两两对切，机台一镜、城市一镜，机位和路程相同，轮廓接着轮廓。越往后切得越快
const PAIRS = [
  [15207, 15260, 'low', 'bank', 'arena', 24, 96], [15313, 15366, 'front', 'coil', 'coilCity', 60], [15419, 15473, 'street', 'spinner', 'spinnerCity', 62],
  [15499, 15553, 'top', 'bat', 'bridge', 60], [15580, 15633, 'front', 'pins', 'pinsCity', 60], [15660, 15711, 'street', 'lamp', 'lampCity', 60],
  [15739, 15791, 'top', 'bumper', 'bumperRoof', 60], [15818, 15844, 'front', 'speaker', 'speakerCity', 70], [15870, 15897, 'low', 'target', 'targetCity', 60],
  [15923, 15949, 'street', 'entry', 'entry', -31, Entry.SEAM - 15],
];
function rollCall(score, list) {
  PAIRS.forEach(([a, b, rig, machine, city, s0, s1], i) => {
    const end = PAIRS[i + 1]?.[0] ?? 15976;
    const v = 0.62;
    // 黄球和红球跟在后面。后追机位里它们会挡住主球，低侧机位里正好压在画框上，这两种就不画
    const balls = ['front', 'top'].includes(rig) ? (t, ball, w) => [{ p: ball.p }, ...Arena.follow(w.track, ball.s)] : undefined;
    list.push({ from: a, set: machine, rig, balls, travel: Travel.steady(score, a, s1 ? b : end, s0, v), clock: machine === 'entry' ? (t) => 6500 + t - a : undefined });
    if (city === 'bridge') {
      const k = b - Bridge.B.FROM;
      list.push({ ...Bridge.bridgeShot, from: b, set: city, balls, travel: { at: (t) => Bridge.bridgeTravel.at(t - k) }, lift: (t) => Bridge.bridgeLift(t - k), view: (t, w) => Bridge.rollView(t - k, w), clock: (t) => t - k });
    } else list.push({ from: b, set: city, rig, balls, travel: s1 ? Travel.steady(score, b, end, s1, v) : list.at(-1).travel, clock: city === 'entry' ? (t) => mix(6778, 6790, clamp((t - b) / 26)) : undefined });
  });
}

export function shotAt(list, t) {
  let [a, b] = [0, list.length];
  while (b - a > 1) {
    const m = (a + b) >> 1;
    if (list[m].from <= t) a = m;
    else b = m;
  }
  return list[a];
}
