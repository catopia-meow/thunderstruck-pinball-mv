// 前奏、出膛和收尾。布景和灯在 shots/launch.js，球路在 path.js。
import * as THREE from 'three';
import * as S from '../shaders.js';
import { buildLaunch, sparkMesh, lightsAt } from '../shots/launch.js';
import { cameraAt } from '../camera.js';
import { reaction, plateFrame } from '../hits.js';
import { EV, DESIGN, clamp, smooth } from '../timeline.js';
import * as P from '../path.js';
import { Halos, KEY, V4, mesh, rad, u } from '../film.js';

const UP = new THREE.Vector3(0, 0, 1);

export class Launch {
  constructor(film) {
    this.film = film;
    const kit = (this.kit = buildLaunch(film.shapes));
    this.uniforms = {
      uLamps: u(V4(S.LAMP_VEC4)), uWaves: u(V4(4)), uPins: u(new THREE.Vector3()), uShock: u(V4(3)),
      uEdge: u(0), uFront: u(0), uBallS: u(0), uGear: u(0), uPlate: film.uPlate, uWake: u(0),
      uEye: film.uEye, uKey: u(KEY.clone()), uGround: u(0.185), uDim: u(0), uFuse: u(new THREE.Vector3()), uShade: u(new THREE.Vector2()),
    };
    const scene = (defines, uniforms) => film.raw({ vertexShader: S.sceneVert, fragmentShader: S.sceneFrag, side: THREE.FrontSide, defines, uniforms: { ...this.uniforms, ...uniforms } });
    const plain = scene({});
    const spark = scene({});
    spark.side = THREE.DoubleSide;
    const shadow = film.raw({ vertexShader: S.shadowVert, fragmentShader: S.shadowFrag, uniforms: this.uniforms, side: THREE.DoubleSide, depthTest: false, depthWrite: false });

    this.main = new THREE.Scene();
    this.shade = new THREE.Scene();
    this.glow = new THREE.Scene();
    this.main.add(mesh(kit.fixed.geometry(), plain), mesh(kit.ground.geometry(), scene({ GROUND: '' }, { uArt: film.art.ground })));
    this.shade.add(mesh(kit.casters.geometry(), shadow));
    this.pins = kit.pins.map((b) => {
      const g = b.geometry();
      const pair = [mesh(g, plain), mesh(g, shadow)];
      this.main.add(pair[0]);
      this.shade.add(pair[1]);
      return pair;
    });
    this.gear = [mesh(new THREE.BufferGeometry(), plain), mesh(new THREE.BufferGeometry(), shadow)];
    this.sparks = mesh(new THREE.BufferGeometry(), spark);
    this.main.add(this.gear[0], this.sparks);
    this.shade.add(this.gear[1]);
    this.halos = new Halos(film.mLight, kit.lamps.length * 2 + 1);
    this.glow.add(this.halos.mesh);
  }

  // 每次都重算朝向，不沿用上一次的位置，跳帧和顺播才对得上
  view(t) {
    const k = cameraAt(t);
    const [p, y] = [rad(k.pitch), rad(k.yaw)];
    const f = [Math.cos(y) * Math.cos(p), Math.sin(y) * Math.cos(p), -Math.sin(p)];
    const eye = new THREE.Vector3(k.x - f[0] * k.dist, k.y - f[1] * k.dist, 0.5 - f[2] * k.dist);
    const m = new THREE.Matrix4().lookAt(eye, new THREE.Vector3(k.x, k.y, 0.5), UP);
    const [right, up, back] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    m.extractBasis(right, up, back);
    return { eye: eye.toArray(), right, up, back, fov: k.fov, far: 140 };
  }
  probe(t) {
    const k = cameraAt(t);
    return [k.x, k.y, 0];
  }
  // 线的方向取当前这段红轨在画面上的走向，一段里不变。跟着相机实时转的话，远处的线会闪
  lines(t, shot, p) {
    const slope = rad(P.railHeading(t));
    p.uMotion.value.set(Math.cos(slope), Math.sin(slope) * Math.sin(rad(cameraAt(t).pitch))).normalize();
    p.uFocus.value.z = 0;
  }

  pose(t) {
    const { kit, uniforms: q } = this;
    const L = lightsAt(t, kit.lamps);
    const hit = reaction(t);
    for (let i = 0; i < S.LAMP_VEC4; i++) q.uLamps.value[i].fromArray(L.lamps, i * 4);
    q.uPins.value.set(...L.pin);
    q.uWake.value = L.wake;
    q.uEdge.value = L.edge;
    q.uFront.value = L.front;
    q.uBallS.value = L.sBall;
    q.uGear.value = L.gear;
    L.waves.forEach((w, i) => q.uWaves.value[i].set(...w, 0));
    for (let i = L.waves.length; i < 4; i++) q.uWaves.value[i].set(0, 1, 0, 0);
    // 前三次撞在针上，末一次砸在弹簧座里
    const struck = t < DESIGN.BACK ? P.PINS.map((p, i) => [p.at, hit.shock[i]]) : [[P.S, hit.shock[3]]];
    q.uShock.value.forEach((v, i) => v.set(...(struck[i] ? [...struck[i][0], ...struck[i][1]] : [-99, 0, 0, 0])));

    P.PINS.forEach((p, i) => {
      const a = rad(p.axis);
      const d = P.pinAt(i, t) - 0.5;
      const m = new THREE.Matrix4().makeRotationZ(a).setPosition(p.at[0] + Math.cos(a) * d, p.at[1] + Math.sin(a) * d, 0);
      for (const o of this.pins[i]) {
        o.matrix.copy(m);
        o.matrixWorldNeedsUpdate = true;
      }
    });
    const swap = (list, g) => {
      list[0].geometry.dispose();
      for (const o of list) o.geometry = g;
    };
    const near = t < 1900 || t >= DESIGN.BACK;
    this.gear[0].visible = this.gear[1].visible = near;
    if (near) swap(this.gear, kit.gear.build(t).geometry());
    const sparks = sparkMesh(kit, t, rad(cameraAt(t).pitch));
    this.sparks.visible = sparks.pos.length > 0;
    if (this.sparks.visible) swap([this.sparks], sparks.geometry());

    q.uDim.value = L.dim;
    q.uFuse.value.set(...L.fuse);
    const ball = P.ballAt(t);
    q.uShade.value.set(ball[0] + (-KEY.x / KEY.z) * 0.3, ball[1] + (-KEY.y / KEY.z) * 0.3);

    this.halos.begin();
    kit.lamps.forEach((l, i) => {
      const v = L.lamps[i];
      const big = l.kind === 'bank' ? 1 : 0.72;
      // 第八排贴着槽道，光铺得远，照出槽道对面的台面画
      const front = l.row === 7;
      this.halos.put([l.x, l.y, 0.2, front ? 4.4 : 2.5 * big], [v * (front ? 0.42 : 0.62), 0, 0, 0]);
      this.halos.put([l.x, l.y, l.z + 0.15, 0.95 * big], [0, v * 0.55, 0, 1]);
      // 第一声拨弦：灯丝先红一点，再亮
      if (i === 0 && t >= EV.FIRST && t < EV.FIRST + 14) this.halos.put([l.x, l.y, l.z + 0.12, 0.5], [0, 0, 1.6 * smooth((t - EV.FIRST + 1) / 4) * smooth((EV.FIRST + 14 - t) / 8), 1]);
    });
    this.halos.end();

    // 两帧墨版用同一张墨线，中心钉在首触点，第二帧往外胀一点
    const ink = plateFrame(t);
    const hub = P.PINS[ink?.[1] ?? 1].at;
    const glow = kit.lamps
      .map((l, i) => [l, L.lamps[i], Math.hypot(l.x - ball[0], l.y - ball[1])])
      .filter((o) => o[1] > 0.05 && o[2] < 9)
      .sort((p, o) => p[2] / p[1] - o[2] / o[1])
      .slice(0, 16)
      .map(([l, v]) => [l.x, l.y, l.z + 0.1, v]);
    // 开场的球只映得出灯，齐声浮现时才有冷白弯光。最后灯一灭，球也跟着沉进黑里
    const out = t < EV.OUT ? 1 : Math.exp(-(t - EV.OUT) / 6);
    const cold = t < DESIGN.BACK ? smooth((t - EV.CHORUS) / 50) : out;
    const body = t < DESIGN.BACK ? clamp(0.75 * L.wake + 0.6 * cold) : 0.8 * out;
    return {
      hit, glow, plate: Boolean(ink), black: t < DESIGN.BACK ? 1 - smooth((t - EV.FIRST + 1) / 22) : smooth((t - EV.OUT - 2) / 20), set: 0, guard: Math.max(L.edge, 0.3 * L.wake), travel: [...P.rollAt(t), 0],
      balls: [{ p: [ball[0], ball[1], 0.5], lead: cold, light: body }],
      burst: { at: [hub[0], hub[1] - 0.5, 0.5], size: (ink && plateFrame(t - 1) ? 2720 : 2480) * (hub === P.PINS[2].at ? 1.25 : 1) },
    };
  }
  dispose() {}
}
