// 比赛场写实层：进入比赛场后按需加载，任何一步失败都保留原有画面。
import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, NoColorSpace, SRGBColorSpace, TextureLoader } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fetchPeople, pause, poseTexture } from '../../world/people-kit.js';
import { createGround } from './ground.js';
import { createSquad, sidelinePlan } from './squad.js';
import { createStandCrowd } from './crowd.js';
import { STADIUM_GRADE } from '../engine.js';

/** 夜场转播的色调：泛光只留给灯头，草皮和球衣保住层次。 */
export const MATCH_GRADE = { exposure: .98, bloom: [.34, .6, 1], contrast: 1.07, grain: .016, toe: 0, zoom: 0, vig: .66, vigInner: .34 };

/** 更低更近的转播机位，看得清人。 */
function shots(at, look, { x, z }, close) {
  if (close) { at.set(x * .96, 4.6, z + 11.5); look.set(x, 1.5, z); }
  else { at.set(x * .8, 23, 46); look.set(x * .9, 0, z * .45 - 4); }
}
// 真人看台比原来的观众高，翻牌整体抬到胸前，只露出头
const TIFO_LIFT = .42, BALL = .62;

/** 下载并解码全部素材。 */
export async function loadMatch(base) {
  const at = base + 'match/', loader = new TextureLoader(), made = [];
  const image = async (name, space) => {
    const texture = await loader.loadAsync(at + name + '.webp');
    texture.colorSpace = space; texture.flipY = false; texture.anisotropy = 8;
    made.push(texture);
    return texture;
  };
  const jobs = [fetchPeople(at + 'players', { f: 1 }), ...[['player-0', NoColorSpace], ['player-0-n', NoColorSpace], ['player-1', NoColorSpace], ['player-1-n', NoColorSpace],
    ['player-faces', SRGBColorSpace], ['crowd', SRGBColorSpace], ['crowd-mask', NoColorSpace], ['grass', SRGBColorSpace], ['grass-n', NoColorSpace]].map(([name, space]) => image(name, space))];
  const done = await Promise.allSettled(jobs), broken = done.find(({ status }) => status === 'rejected');
  if (broken) { for (const texture of made) texture.dispose(); throw broken.reason; }
  const [set, kitA, bumpA, kitB, bumpB, faces, crowd, mask, grass, grassNormal] = done.map(({ value }) => value);
  // 图块在着色器里按上方为原点取格
  for (const texture of [crowd, mask]) { texture.flipY = true; texture.needsUpdate = true; }
  for (const person of set.people) { person.pose = poseTexture(set, person, set.clips); made.push(person.pose); await pause(); }
  return {
    set, players: { map: [{ map: kitA, normalMap: bumpA }, { map: kitB, normalMap: bumpB }], faces }, crowd: { map: crowd, mask }, ground: { grass, grassNormal },
    dispose() { for (const texture of made) texture.dispose(); },
  };
}

/** 摄影记者手里的长焦相机。 */
function lensMesh() {
  const parts = [];
  for (const { x, z, sub } of sidelinePlan()) if (!sub) {
    const side = -Math.sign(x);
    parts.push(new BoxGeometry(.13, .16, .2).translate(x + side * .52, 1.12, z), new CylinderGeometry(.075, .06, .42, 12).rotateZ(Math.PI / 2).translate(x + side * .8, 1.12, z), new CylinderGeometry(.012, .012, 1.05, 6).translate(x + side * .72, .52, z));
  }
  const mesh = new Mesh(mergeGeometries(parts), new MeshStandardMaterial({ color: '#0c0d10', roughness: .4, metalness: .3 }));
  mesh.name = 'match-lenses';
  for (const part of parts) part.dispose();
  return mesh;
}

/**
 * 搭好写实层但先不显示，着色器编译完再由 show() 一次换上。
 * @returns {{show: () => void, update: Function, favour: Function, stats: object, dispose: () => void}}
 */
export function mountMatch(scene, assets, { stadium, players, tifo, ball, cam }) {
  const { parts } = stadium, root = new Group();
  root.name = 'match-real'; root.visible = false;
  const squad = createSquad(root, assets.set, assets.players, players), crowd = createStandCrowd(root, assets.crowd), ground = createGround(root, assets.ground, parts), lens = lensMesh();
  root.add(lens);
  scene.add(root);
  const originals = [...players.bodies, ...parts.surfaces, ...parts.hide, stadium.crowd];
  const { key, fill, goalPaint } = parts, { shadow } = key, rings = players.rings.material, blobs = players.shadows.material;
  let restore;
  function resize(size) { shadow.mapSize.setScalar(size); shadow.map?.dispose(); shadow.map = null; shadow.camera.updateProjectionMatrix(); }
  function show() {
    if (restore) return;
    const seen = originals.map(mesh => mesh.visible), { left, right, top, bottom } = shadow.camera;
    const before = { at: key.position.clone(), power: key.intensity, fill: fill.intensity, size: shadow.mapSize.x, ring: rings.opacity, blob: blobs.opacity, paint: goalPaint.emissiveIntensity };
    for (const mesh of originals) mesh.visible = false;
    root.visible = players.real = true;
    cam.shots = shots;
    for (const mesh of tifo.meshes) mesh.position.y += TIFO_LIFT;
    // 近景里原来的球有西瓜大，缩到略大于真球
    ball.trailScale = .42; ball.mesh.scale.setScalar(BALL); parts.cover.opacity = .16;
    // 主光改为从一座灯塔的方向照来，影子变长，影子范围随之放大
    key.position.set(-62, 66, 58); key.intensity = 2.5; fill.intensity = .8;
    Object.assign(shadow.camera, { left: -70, right: 70, top: 50, bottom: -50 });
    resize(4096);
    rings.opacity = .42; blobs.opacity = .42; goalPaint.emissiveIntensity = 0;
    restore = () => {
      originals.forEach((mesh, i) => { mesh.visible = seen[i]; });
      root.visible = players.real = false;
      cam.shots = null;
      for (const mesh of tifo.meshes) mesh.position.y -= TIFO_LIFT;
      ball.trailScale = 1; ball.mesh.scale.setScalar(1); parts.cover.opacity = .35;
      key.position.copy(before.at); key.intensity = before.power; fill.intensity = before.fill;
      Object.assign(shadow.camera, { left, right, top, bottom });
      resize(before.size);
      rings.opacity = before.ring; blobs.opacity = before.blob; goalPaint.emissiveIntensity = before.paint;
    };
  }
  return {
    root, show, favour: crowd.favour,
    stats: { realPlayers: 22, realCrowd: crowd.count, realTriangles: squad.triangles },
    update(dt, time, ball) { squad.update(dt, time, ball); crowd.update(time, parts.excite()); },
    dispose() {
      restore?.();
      root.removeFromParent();
      squad.dispose(); crowd.dispose(); ground.dispose();
      lens.geometry.dispose(); lens.material.dispose();
      assets.dispose();
    },
  };
}

/** 只有触屏设备沿用原画面；电脑掉帧时只降清晰度，不退回。 */
export const suited = gfx => gfx.webgl && matchMedia('(hover: hover) and (pointer: fine)').matches;

/**
 * 进场后下载、编译并换上写实层，就绪前先藏起原来的球员和观众。离场时调用 dispose，中途离场也能干净收尾。
 */
export function enterMatch({ gfx, scene, camera, visuals }) {
  let layer, gone = false, graded = 0;
  const base = (import.meta.env?.BASE_URL ?? './') + 'assets/', { players, stadium } = visuals;
  const stand = suited(gfx) ? [...players.bodies, stadium.crowd].filter(mesh => mesh.visible) : [];
  const unveil = () => { for (const mesh of stand.splice(0)) mesh.visible = true; };
  for (const mesh of stand) mesh.visible = false;
  // 飞行途中不更换，免得球场已在画面里时跳变
  const settle = () => new Promise(done => { const wait = () => gfx.transitioning && !gone ? setTimeout(wait, 120) : done(); wait(); });
  async function dress() {
    if (!suited(gfx)) return;
    const assets = await loadMatch(base);
    await settle();
    if (gone) { assets.dispose(); return; }
    const made = mountMatch(scene, assets, visuals);
    try {
      const { renderer, sceneTarget } = gfx, held = renderer.getRenderTarget();
      // 编译时要让隐藏的新部件参与，编译请求发出后立即藏回
      made.root.visible = true;
      renderer.setRenderTarget(sceneTarget);
      const ready = renderer.compileAsync(scene, camera);
      renderer.setRenderTarget(held);
      made.root.visible = false;
      await ready;
    } catch (error) { made.dispose(); throw error; }
    if (gone) { made.dispose(); return; }
    unveil();
    made.show();
    layer = made;
  }
  return {
    ready: dress().catch(error => { unveil(); console.warn('比赛场写实层加载失败，沿用原画面', error); }),
    get stats() { return layer?.stats; },
    favour(team) { layer?.favour(team); },
    update(dt, time, ball) {
      if (!layer) return;
      layer.update(dt, time, ball);
      // 进出场的镜头过渡由宿主调色，结束后再平滑换成比赛色调
      if (gfx.transitioning) graded = 0;
      else if (graded < 1) { graded = Math.min(1, graded + dt * 1.6); gfx.lerpGrade(STADIUM_GRADE, MATCH_GRADE, graded); }
    },
    dispose() { gone = true; unveil(); layer?.dispose(); layer = null; },
  };
}
