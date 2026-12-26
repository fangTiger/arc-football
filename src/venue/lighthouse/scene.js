import { pickTarget } from '../interact.js';
import { createAmbient, walk, work } from '../ambient.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CITY_GRADE } from '../../place/transition.js';
import { lang, t } from '../../world/i18n-city.js';
import { bake } from '../../world/kit.js';
import { canvasTexture } from '../scene-kit.js';
import { lighthouseFollow } from '../camera-follow.js';
import { formatSummaryAmount as formatAmount } from '../amount.js';
import { beamColors, lampHeight } from './beam.js';
import { createLensTransmission } from './transmission.js';
import { buildWatchReportView } from './watch-view.js';
import { addLighthouseProps, radioSignalColor } from './props.js';

// 格栅上移，为下方楼梯留出空间，透镜与光束原点仍等高。
const floor = 47.25;
const lampY = lampHeight - floor;
const bands = 9;

function artisanEnvironment(renderer) {
  const stage = new THREE.Scene();
  stage.background = new THREE.Color('#253449');
  const source = new THREE.PlaneGeometry(1, 1);
  for (const [x, y, z, w, h, color, strength] of [
    [-3, 1, -2, 2.8, 3, '#a3d6ff', 2.3], [2, 2, -1, 1.1, 3.6, '#ffe2a4', 3.4],
    [0, 4, 1, 3, 1, '#ffe7ce', 2.1], [1, -1, 2, 3, .7, '#ffc482', 1.3],
  ]) {
    const panel = new THREE.Mesh(source, new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(strength),
    }));
    panel.position.set(x, y, z);
    panel.scale.set(w, h, 1);
    panel.lookAt(0, 0, 0);
    stage.add(panel);
  }
  const pmrem = new THREE.PMREMGenerator(renderer);
  try { return pmrem.fromScene(stage, .025, .1, 12, { size: 64 }); }
  finally {
    pmrem.dispose();
    source.dispose();
    for (const panel of stage.children) panel.material.dispose();
  }
}

function buildRoom(renderer, high) {
  const group = new THREE.Group(), rotor = new THREE.Group();
  group.position.y = floor;
  rotor.position.y = lampY;
  rotor.userData.dynamic = true;
  group.add(rotor);
  const environment = artisanEnvironment(renderer);
  const reflective = { envMap: environment.texture, envMapIntensity: 1.15, fog: false };
  const brass = new THREE.MeshStandardMaterial({ ...reflective, color: '#b38a46', metalness: .87, roughness: .28 });
  const iron = new THREE.MeshStandardMaterial({ ...reflective, color: '#202933', metalness: .68, roughness: .46 });
  const wood = new THREE.MeshStandardMaterial({ ...reflective, color: '#472719', roughness: .66 });
  const glass = new THREE.MeshPhysicalMaterial({ ...reflective, side: THREE.BackSide, color: '#a8c9dc',
    metalness: .55, roughness: .16, transparent: true, opacity: .09, depthWrite: false });
  const bulb = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffe3a3').multiplyScalar(1.75), fog: false });
  const flame = bulb.clone();
  bulb.color.multiplyScalar(.68);

  function mesh(parent, geometry, material, x, y, z) {
    const object = new THREE.Mesh(geometry, material);
    object.position.set(x, y, z);
    parent.add(object);
    return object;
  }
  const cylinder = (r, h, material, y, parent = group, top = r) =>
    mesh(parent, new THREE.CylinderGeometry(top, r, h, 32), material, 0, y, 0);
  const ring = (r, tube, material, y, parent = group) =>
    mesh(parent, new THREE.TorusGeometry(r, tube, 8, 48).rotateX(-Math.PI / 2), material, 0, y, 0);

  cylinder(5.11, .45, iron, 5.18, group, 3.5);
  cylinder(3.55, .61, brass, 5.68, group, .25);
  // 灯室顶内衬：刷漆木板接住桌灯和透镜的暖光，避免头顶一片死黑
  const lining = new THREE.MeshStandardMaterial({ ...reflective, envMapIntensity: .55, color: '#8a7a64', roughness: .74 });
  mesh(group, new THREE.CircleGeometry(4.9, 48).rotateX(Math.PI / 2), lining, 0, 4.93, 0);
  for (const r of [1.6, 3.25]) ring(r, .045, brass, 4.92);
  mesh(group, new THREE.CylinderGeometry(4.93, 4.93, 3.65, 40, 1, true), glass, 0, 2.99, 0).userData.dynamic = true;
  for (const [radius, y, thickness] of [[4.94, 1.12, .065], [4.94, 4.85, .09], [5.04, .42, .055], [5.04, .85, .07]]) {
    ring(radius, thickness, brass, y);
  }
  const uprights = new THREE.InstancedMesh(new THREE.BoxGeometry(.1, 4.96, .16), iron, 16);
  const pickets = new THREE.InstancedMesh(new THREE.BoxGeometry(.038, .8, .047), brass, 32);
  const matrix = new THREE.Matrix4();
  for (const [batch, radius, y] of [[uprights, 4.96, 2.54], [pickets, 5.04, .46]]) {
    for (let i = 0; i < batch.count; i++) {
      const angle = i * Math.PI * 2 / batch.count;
      matrix.makeRotationY(-angle).setPosition(radius * Math.cos(angle), y, radius * Math.sin(angle));
      batch.setMatrixAt(i, matrix);
    }
    group.add(batch);
  }

  cylinder(.76, .88, iron, .54);
  cylinder(1.16, .2, brass, .96);
  cylinder(.64, 1.48, brass, -1.12, rotor, .37);
  ring(.88, .12, brass, -.95, rotor);
  const gears = new THREE.InstancedMesh(new THREE.BoxGeometry(.22, .12, .11), brass, 28);
  for (let i = 0; i < gears.count; i++) {
    const angle = i * Math.PI * 2 / gears.count;
    matrix.makeRotationY(-angle).setPosition(.96 * Math.cos(angle), -1.04, .96 * Math.sin(angle));
    gears.setMatrixAt(i, matrix);
  }
  rotor.add(gears);
  mesh(rotor, new THREE.SphereGeometry(.29, 20, 12), flame, 0, 0, 0).userData.dynamic = true;
  const prisms = [];
  for (let i = 0; i < bands; i++) {
    const y = (i - (bands - 1) / 2) * .235;
    const r = 1.25 - Math.abs(y) ** 1.8 * .44;
    const profile = [[r - .12, y - .116], [r + .05, y - .116], [r + .14, y - .04],
      [r + .04, y + .116], [r - .12, y + .116], [r - .12, y - .116]].reverse();
    prisms.push(new THREE.LatheGeometry(profile.map(p => new THREE.Vector2(...p)), 48));
  }
  const lens = high ? new THREE.MeshPhysicalMaterial({ ...reflective, color: '#e1f4e9', roughness: .13,
    metalness: .02, transmission: .86, thickness: .42, ior: 1.49, attenuationColor: '#82c8b6', attenuationDistance: 2 })
    : new THREE.MeshStandardMaterial({ ...reflective, color: '#bdebdf', roughness: .18, transparent: true, opacity: .47, depthWrite: false });
  const lensMesh = mesh(rotor, mergeGeometries(prisms), lens, 0, 0, 0);
  lensMesh.userData.dynamic = true;
  prisms.forEach(geometry => geometry.dispose());
  for (const y of [-1.11, 1.11]) ring(.98, .065, brass, y, rotor);
  for (const x of [-1.31, 1.31]) mesh(rotor, new THREE.BoxGeometry(.07, 2.23, .07), brass, x, 0, 0);

  const desk = new THREE.Group();
  desk.position.set(-.12, 0, 2.77);
  desk.rotation.y = .19;
  group.add(desk);
  const box = (w, h, d, material, x, y, z) => mesh(desk, new THREE.BoxGeometry(w, h, d), material, x, y, z);
  box(2.4, .13, 1.35, wood, 0, 1.27, 0);
  box(2.34, .032, 1.29, brass, 0, 1.34, 0);
  for (const x of [-.93, .93]) box(.18, 1.19, 1.06, wood, x, .62, 0);
  box(.83, .10, .77, wood, -.44, .72, 1.18);
  box(.77, .75, .09, wood, -.44, 1.1, 1.55);
  box(.22, .69, .23, iron, -.44, .35, 1.18);
  const readout = canvasTexture(1024, 560);
  const page = mesh(desk, new THREE.PlaneGeometry(1.2, .66),
    new THREE.MeshBasicMaterial({ map: readout.texture, fog: false }), .25, 1.58, -.16);
  const normal = new THREE.Vector3(.55, .72, -.45).normalize();
  const right = new THREE.Vector3(normal.z, 0, -normal.x).normalize();
  const up = new THREE.Vector3().crossVectors(normal, right);
  page.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, normal));
  const cover = box(1.26, .71, .055, wood, .25, 1.58, -.16);
  cover.position.addScaledVector(normal, -.03);
  cover.quaternion.copy(page.quaternion);
  mesh(desk, new THREE.CylinderGeometry(.032, .062, .62, 10), brass, -.95, 1.67, -.51);
  mesh(desk, new THREE.SphereGeometry(.14, 12, 6), bulb, -.95, 1.99, -.51);
  const light = new THREE.PointLight('#ffca7b', 17, 12, 1.65);
  light.position.set(-.95, 1.91, -.51);
  desk.add(light);
  const fill = new THREE.PointLight('#fbdabb', 36, 11, 1.6);
  fill.position.set(2.8, 4.3, -1.8);
  group.add(fill);
  const radioSignal = addLighthouseProps(group, desk, { iron, brass, wood });
  // 分别合并灯室固定件和转台上的铜件，保留转轴运动和透镜的独立渲染层。
  const staticGeometries = new Set();
  group.traverse(object => {
    if (object.isMesh && !object.isInstancedMesh && !object.userData.dynamic) staticGeometries.add(object.geometry);
  });
  bake(rotor);
  bake(group);
  staticGeometries.forEach(geometry => geometry.dispose());
  const transmission = high ? createLensTransmission(lensMesh, [light, fill]) : null;

  function dispose() {
    group.removeFromParent();
    const resources = new Set();
    group.traverse(object => {
      if (object.geometry) resources.add(object.geometry);
      if (object.material) {
        resources.add(object.material);
        if (object.material.map) resources.add(object.material.map);
      }
      if (object.isInstancedMesh) resources.add(object);
    });
    for (const resource of resources) resource.dispose();
    transmission?.dispose();
    environment.dispose();
  }

  return { group, rotor, flame, radioSignal, readout, page, transmission, dispose };
}

export function createInterior({ markTransaction, city, engine, go, showReport, showDetail, net, runtime }) {
  const camera = new THREE.PerspectiveCamera(77, innerWidth / innerHeight, .15, 24_000);
  const grade = { ...CITY_GRADE, exposure: 1.17, vig: .66 };
  const view = new THREE.Vector3(-.94, -.23, .35).normalize();
  const highlight = new THREE.Vector3();
  const at = new THREE.Vector3(), horizon = new THREE.Vector3(), heading = new THREE.Vector3(), followView = new THREE.Vector3();
  const desired = new THREE.Quaternion(), look = new THREE.Matrix4();
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let loan, room, lastPage, state;
  let idle = true, quietText = '';

  const desk = [1.30, .115, 2.88], aisle = [1.56, .115, 3.47], lens = [1.64, .115, 1.76], window = [2.23, .115, 2.66];
  const ambient = createAmbient({ seed: 21, baseline: 3, recent: () => state?.recentActions ?? [],
    actors: [{
      uniform: true,
      chooseAction: action => idle || action === 'walk' ? action : 'wait',
      held: [['lookout', 'box', [.29, .10, .14], '#786b4d']],
      loop: [
        work('write', desk, Math.PI + .19), walk(desk, aisle, lens),
        work('wipe', lens, 2.63), walk(lens, window), work('lookout', window, -1.32, [2.3, 3.2]), walk(window, desk),
      ],
    }],
  });

  function updateCamera(dt, now) {
    const time = motion.matches ? 0 : now / 1000;
    const { group, beam } = loan.landmark;
    const follows = lighthouseFollow.get() && beam.tier;
    let direction = view;
    const k = dt ? 1 - Math.exp(-dt * 3.9) : 1;
    if (follows) {
      heading.copy(beam.direction).setY(0).normalize();
      // 顺着光束朝向落点，以守夜人的工作区为取景中心，留出脚下的平台。
      at.set(1.65 - 4.15 * heading.x - 1.05 * heading.z, 0, 2.6 - 4.15 * heading.z + 1.05 * heading.x);
      direction = followView.copy(beam.direction);
      direction.y -= .12;
      direction.normalize();
    } else at.set(4.69, 0, -.88);
    at.x += Math.sin(time * .38) * .035;
    at.y = floor + 2.64 + Math.sin(time * .54) * .045;
    at.z += Math.sin(time * .29) * .04;
    camera.position.lerp(at.add(group.position), k);
    horizon.copy(camera.position).add(direction);
    look.lookAt(camera.position, horizon, camera.up);
    desired.setFromRotationMatrix(look);
    camera.quaternion.slerp(desired, k);
    const aspect = innerWidth / innerHeight;
    if (aspect !== camera.aspect) {
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    }
  }

  function updatePage() {
    const actions = state?.recentActions ?? [];
    const last = actions.at(-1);
    const minutes = last ? Math.max(0, Math.floor((Date.now() - last.at) / 60_000)) : null;
    const key = [last, actions.length, minutes, quietText, lang(), runtime.seasonLog];
    if (lastPage?.every((value, i) => value === key[i])) return;
    lastPage = key;
    room.readout.redraw((ctx, w, h) => {
      ctx.fillStyle = '#f1d8a8'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#37261a'; ctx.fillRect(14, 0, 11, h);
      ctx.font = 'bold 72px sans-serif';
      ctx.fillText(t('lhFeed'), 51, 100, 920);
      ctx.font = '46px sans-serif';
      ctx.fillText(last ? t('lhSince', { n: minutes }) : quietText, 51, 177, 920);
      if (!last) ctx.fillText(t('lhLogThreshold'), 51, 252, 920);
      actions.slice(-3).reverse().forEach((action, i) => {
        const y = 275 + 79 * i;
        ctx.fillStyle = ['#375075', '#403525', '#8a5119'][['blue', 'white', 'gold'].indexOf(action.tier)];
        ctx.fillText(`${formatAmount(action.amount)} ${action.symbol}  ·  ${t(action.landing.place === 'sea' ? 'lhSea' : 'cityPlace_' + action.landing.place)}`, 51, y, 920);
        if (runtime.seasonLog) {
          ctx.save();
          ctx.font = '29px Georgia, serif';
          ctx.fillText(runtime.seasonLog(), 51, y + 36, 920);
          ctx.restore();
        } else ctx.fillRect(51, y + 16, w - 102, 2);
      });
    });
  }

  function suspend() {
    if (!loan) return;
    delete camera.userData.renderView;
    ambient.group.removeFromParent();
    room?.dispose();
    loan.release();
    room = loan = lastPage = null;
  }

  return {
    get scene() { return loan?.scene; },
    get facilitiesRoot() { return room?.group; },
    setHolidayLog(label) { runtime.seasonLog = label; },
    returnFocus: city.parkedFocus,
    camera, ambient, grade,
    interaction: {
      targets() {
        if (!room) return [];
        const { beam } = loan.landmark;
        return [...(beam.active && beam.spot.visible ? [beam.spot] : []),
          ...(state?.recentActions.length ? [room.page] : [])];
      },
      resolve: hit => pickTarget(hit, hit.object === room.page ? state.recentActions.at(-1) : loan.landmark.beam.active),
      onSelect: ({ value }) => showDetail(value),
    },
    setQuiet(value) { idle = value.idle; quietText = value.text; },
    apply(_actions, value) { state = value; },
    snapshot({ start }, value) {
      if (start === value.watch.start && value.watch.actions.length) return value.watch;
    },
    roll(snapshot) {
      runtime.report = { start: snapshot.start, open: () => showReport(() => buildWatchReportView(snapshot, net)) };
    },
    resume() {
      loan = city.borrowScene({ camera, go });
      try {
        room = buildRoom(engine.renderer, loan.quality === 'high');
        loan.landmark.group.add(room.group);
        room.group.add(ambient.group);
        if (room.transmission) camera.userData.renderView = room.transmission.render;
        updateCamera(0, performance.now());
        updatePage();
      } catch (error) {
        suspend();
        throw error;
      }
    },
    suspend, dispose: suspend,
    update(dt, now) {
      updateCamera(dt, now);
      loan.update(dt, now);
      const { beam, group } = loan.landmark;
      if (beam.active) {
        markTransaction(beam.active, highlight.copy(group.position).addScaledVector(beam.direction, 1.8), 82,
          lampHeight);
      }
      room.radioSignal.color.set(radioSignalColor(beam.active));
      room.flame.color.set(beamColors[beam.tier] ?? '#ffe3a3').multiplyScalar(1.75);
      room.rotor.rotation.y = Math.atan2(beam.direction.x, beam.direction.z);
      updatePage();
    },
  };
}
