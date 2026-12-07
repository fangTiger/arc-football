import * as THREE from 'three';
import { bus } from '../../bus.js';
import { VENUE_GRADE } from '../scene-kit.js';
import { disposeMarket, pickMesh } from '../market-scene.js';
import { BAG_LIP, BAG_Z, CURRENCIES, PRESS, SLOTS, bagX, buildHall } from './hall.js';
import { letterScale, makeLetter } from './letter.js';
import { courierPose, createPostPeople } from './people.js';

const { lerp, smoothstep } = THREE.MathUtils;
const sound = kind => bus.emit('post:sound', kind);
const grade = { ...VENUE_GRADE, exposure: 1.09, bloom: [.49, .28, .83], vig: .79, contrast: 1.03 };
const stampAt = .78;
const sortAt = 1.92;
const dropAt = 2.78;
const collectAt = 2.1;
const slotAt = 2.64;

export function createInterior({ engine, runtime, showDetail, showTab, markTransaction }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#1c2b32');
  const camera = new THREE.PerspectiveCamera(43, 1, .1, 60);
  const home = new THREE.Vector3(0, 5.06, 13.9);
  const focus = new THREE.Vector3(-.1, 2.58, -2.9);
  camera.position.copy(home);
  camera.lookAt(focus);
  scene.add(new THREE.HemisphereLight('#fff0da', '#78736c', 1.39));
  const key = new THREE.DirectionalLight('#ffe0b5', 1.67);
  key.position.set(-4, 7, 5);
  const fill = new THREE.DirectionalLight('#a5cbe7', .68);
  fill.position.set(5, 4, -4);
  scene.add(key, fill);
  for (const x of [-3.7, .1, 3.9]) {
    const pool = new THREE.PointLight('#ffc482', 19, 8, 2);
    pool.position.set(x, 4.56, -2.80);
    scene.add(pool);
  }
  const hall = buildHall(scene);
  const letter = makeLetter(scene);
  const queue = [];
  let current, age = 0, inked = false, phase, puff = 0, puffBag = -1, flash = 0;
  let state, active = false, stopPicking, accounts = 0, paintedAccounts = 0;
  const incomingAge = () => current?.kind === 'in' ? age : null;
  const ambient = createPostPeople(scene, () => state?.recent ?? [], incomingAge);

  function begin(action) {
    current = action;
    age = 0;
    inked = false;
    letter.paint(action, false);
    letter.root.scale.setScalar(letterScale(action.amount));
    if (action.kind === 'out') sound('slide');
  }

  function outgoing(previous) {
    if (age >= stampAt && !inked) {
      inked = true;
      letter.paint(current, true);
      sound('stamp');
    }
    const [x, y, z] = PRESS;
    const bag = CURRENCIES.indexOf(current.bag);
    const slide = smoothstep(age, 0, .58);
    const tip = smoothstep(age, .85, 1.11);
    const launch = smoothstep(age, sortAt, dropAt);
    const fall = smoothstep(age, dropAt - .20, dropAt);
    letter.root.position.set(lerp(x - 1.46 * (1 - slide), bagX(bag), launch),
      lerp(y + .021 + .20 * tip, BAG_LIP + .29, launch) + Math.sin(launch * Math.PI) * .91 - fall * .40,
      lerp(z + .36 * (1 - slide) + .28 * tip, BAG_Z, launch));
    letter.root.rotation.set(-Math.PI / 2 + .75 * tip - .50 * launch, 0, -.11 * (1 - slide) + .21 * launch);
    const stroke = smoothstep(age, .59, stampAt) * (1 - smoothstep(age, stampAt + .075, 1.06));
    hall.ram.position.y = y - stroke * .254 + tip * .24 * (1 - launch);
    letter.root.visible = age < dropAt;
    phase = !inked ? 'slide' : age < 1.11 ? 'strike' : age < sortAt ? 'stamp' : age < dropAt ? 'sort' : 'bag';
    if (previous < sortAt && age >= sortAt) sound('slide');
    if (previous < dropAt && age >= dropAt) {
      puff = .58; puffBag = bag;
      sound('bag');
    }
  }

  function incoming(previous) {
    if (age >= collectAt && !inked) {
      inked = true;
      letter.paint(current, true);
    }
    const { at: [x, , z], yaw } = courierPose(age);
    const insert = smoothstep(age, collectAt, slotAt);
    letter.root.position.set(lerp(x + .25 * Math.cos(yaw) - .58, SLOTS[0] - 1.35, insert),
      lerp(1.62 + .055 * Math.sin(age * 16), SLOTS[1], insert),
      lerp(z - .37 * Math.sin(yaw), SLOTS[2] - .06, insert));
    letter.root.rotation.set(lerp(-.53, -Math.PI / 2, insert), .10 * Math.cos(age * 4) * (1 - insert), -.12);
    letter.root.scale.setScalar(letterScale(current.amount) * (1 - .59 * insert));
    letter.root.visible = age > .59 && age < slotAt;
    phase = age < collectAt ? 'carry' : age < slotAt ? 'deliver' : 'return';
    if (previous < collectAt && age >= collectAt) sound('slide');
  }

  function stopLetter() {
    letter.root.visible = false;
    current = phase = undefined;
    hall.ram.position.y = PRESS[1];
  }

  function localize() {
    hall.localize(runtime.board);
  }
  localize();

  return {
    scene, camera, ambient, grade, localize,
    apply(actions, next, { active: running }) {
      if (next.shift.start !== state?.shift.start) {
        queue.length = 0;
        stopLetter();
        paintedAccounts = 0;
        flash = 0;
      }
      state = next;
      accounts = next.shift.accounts;
      paintedAccounts += actions.filter(action => action.kind === 'account' && action.animate === false).length;
      if (running) {
        queue.push(...actions.filter(action => action.animate !== false && action.kind !== 'account'));
        // 保留最近一批可播放的收发件，流水和记分仍保留完整数据。
        if (queue.length > 20) queue.splice(0, queue.length - 20);
      }
    },
    update(dt) {
      hall.paintClock(Date.now());
      if (active) {
        if (paintedAccounts < accounts && flash <= 0) {
          paintedAccounts++;
          flash = .78;
        }
        if (!current && queue.length) begin(queue.shift());
        if (current) {
          const previous = age;
          age += dt;
          if (current.kind === 'in') incoming(previous);
          else outgoing(previous);
          if (age >= (current.kind === 'in' ? 4.54 : 3.20)) stopLetter();
        }
      }
      flash -= dt;
      hall.slots.paint(paintedAccounts, flash > .18);
      if (puff > 0) {
        puff = Math.max(0, puff - dt);
        const swell = Math.sin(Math.PI * puff / .58) * .17;
        hall.bags[puffBag].root.scale.set(1 + swell, 1 - swell * .22, 1 + swell);
      }

      const push = runtime.follow.get() && current?.kind === 'out'
        ? smoothstep(age, .12, .98) * (1 - smoothstep(age, 1.35, 2.7)) : 0;
      camera.position.set(home.x - .24 * push, home.y - .13 * push, home.z - 1.64 * push);
      camera.lookAt(focus.x - .56 * push, focus.y - .62 * push, focus.z + 1.34 * push);
      if (letter.root.visible && (current.kind === 'out' || age < slotAt - .10)) {
        markTransaction(current, letter.root.position, 79 * letter.root.scale.x);
      }
      const aspect = innerWidth / innerHeight;
      if (camera.aspect !== aspect) {
        camera.aspect = aspect;
        camera.updateProjectionMatrix();
      }
    },
    resume() {
      active = true;
      if (engine.webgl) stopPicking = pickMesh(engine.renderer.domElement, camera, () => {
        const targets = [hall.board.face];
        if (letter.root.visible) targets.push(letter.face);
        return targets;
      }, ({ object }) => object === hall.board.face ? showTab(2) : showDetail(current));
    },
    suspend() {
      active = false;
      stopPicking?.();
      queue.length = 0;
      paintedAccounts = accounts;
      flash = 0;
      if (puffBag >= 0) hall.bags[puffBag].root.scale.setScalar(1);
      puff = 0;
      stopLetter();
    },
    dispose() { stopPicking?.(); disposeMarket(scene); },
    stats: () => ({ letter: current && { phase, currency: current.currency, size: letter.root.scale.x, kind: current.kind } }),
  };
}
