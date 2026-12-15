import { pickTarget } from '../interact.js';
import * as THREE from 'three';
import { bus } from '../../bus.js';
import { createGlow, VENUE_GRADE } from '../scene-kit.js';
import { disposeMarket } from '../market-scene.js';
import { DELIVERY_SLOT, PRESS, buildHall } from './hall.js';
import { BAG_LIP, BAG_Z, CURRENCIES, bagX } from './station.js';
import { letterScale, makeLetter } from './letter.js';
import { createPostPeople } from './people.js';
import { SCALE_PAN, SCALE_TRAVEL } from './props.js';

const { lerp, smoothstep } = THREE.MathUtils;
const sound = kind => bus.emit('post:sound', kind);
const grade = { ...VENUE_GRADE, exposure: 1.03, bloom: [.32, .43, .88], vig: .54, contrast: 1.03 };
const weighUntil = .55;
const scaleDelay = .82;
const stampAt = scaleDelay + .78;
const sortAt = stampAt + 1.2;
const dropAt = sortAt + 1;
const collectAt = 2.1;
const slotAt = 2.64;
const slotLightAt = slotAt - .15;
const bagReaction = .5;

function flightPosition(position, bag, progress) {
  const [x, y, z] = PRESS;
  return position.set(lerp(x, bagX(bag), progress),
    lerp(y + .221, BAG_LIP - .05, progress) + 4.8 * progress * (1 - progress),
    lerp(z + .28, BAG_Z, progress));
}

export function createInterior({ engine, runtime, showDetail, showTab, markTransaction }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#1c2b32');
  const camera = new THREE.PerspectiveCamera(46, 1, .1, 82);
  const home = new THREE.Vector3(3.6, 6.75, 23.5);
  const focus = new THREE.Vector3(3.6, 5.75, -3.3);
  const incomingHome = new THREE.Vector3(-2.85, 4.09, 9.4);
  const outgoingHome = new THREE.Vector3(.25, 4.64, 12);
  const incomingFocus = new THREE.Vector3(.69, 2.59, -2.9);
  const outgoingFocus = new THREE.Vector3(1.25, 2.20, -2);
  const look = new THREE.Vector3();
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
  let holidayPostage;
  const carryGlow = createGlow('#ffdb98', { size: 1.55, opacity: .65 });
  const trail = Array.from({ length: 7 }, (_, i) => {
    const glow = carryGlow.clone();
    glow.material = carryGlow.material.clone();
    glow.material.opacity = .42 * (1 - i / 7);
    glow.scale.setScalar(.68 - i * .058);
    return glow;
  });
  scene.add(carryGlow, ...trail);
  const queue = [];
  const bags = CURRENCIES.map(() => ({ size: 1, pulse: 0 }));
  let current, age = 0, inked = false, phase, flash = 0, slotFlash = 0, cameraFollow = null;
  let scaleLoad = 0;
  const canvas = engine.renderer.domElement;
  let state, active = false, accounts = 0, paintedAccounts = 0;
  const projected = new THREE.Vector3();
  const incomingAge = () => current?.kind === 'in' ? age : null;
  const ambient = createPostPeople(scene, () => state?.recent ?? [], incomingAge, carryLetter);

  function begin(action) {
    current = action;
    age = 0;
    inked = false;
    letter.paint(action, false, holidayPostage);
    letter.root.scale.setScalar(letterScale(action.amount));
    if (action.kind === 'out') sound('slide');
  }

  function outgoing(previous) {
    if (age >= stampAt && !inked) {
      inked = true;
      letter.paint(current, true, holidayPostage);
      sound('stamp');
    }
    const [x, y, z] = PRESS;
    const bag = CURRENCIES.indexOf(current.bag);
    const settle = smoothstep(age, 0, .23);
    const slide = smoothstep(age, weighUntil, scaleDelay + .58);
    const tip = smoothstep(age, scaleDelay + .85, scaleDelay + 1.11);
    scaleLoad = settle * (1 - smoothstep(age, weighUntil, weighUntil + .16));
    hall.setScaleLoad(scaleLoad);
    const launch = Math.max(0, Math.min(1, (age - sortAt) / (dropAt - sortAt)));
    if (launch > 0) {
      flightPosition(letter.root.position, bag, launch);
      for (const [i, glow] of trail.entries()) {
        const behind = launch - (i + 1) * .037;
        glow.visible = behind > 0 && launch < 1;
        if (glow.visible) flightPosition(glow.position, bag, behind);
      }
    } else {
      // 信封落到秤盘，离秤时抬起越过盘沿，再落到原邮戳台。
      const [panX, panY, panZ] = SCALE_PAN;
      letter.root.position.set(lerp(panX, x, slide),
        lerp(panY + .014 + .25 * (1 - settle) - SCALE_TRAVEL * scaleLoad, y + .021, slide)
          + 1.08 * slide * (1 - slide) + .20 * tip,
        lerp(panZ - .035, z, slide) + .28 * tip);
    }
    letter.root.rotation.set(-Math.PI / 2 + .75 * tip - .65 * launch, 0, -.11 * (1 - settle) + .36 * launch);
    // 临近袋口收拢信封的投影，让信件从袋口落入。
    letter.root.scale.setScalar(letterScale(current.amount) * lerp(.30, 1, smoothstep(slide, .24, 1)) * (1 - .68 * smoothstep(launch, .68, 1)));
    const stroke = smoothstep(age, scaleDelay + .59, stampAt) * (1 - smoothstep(age, stampAt + .075, scaleDelay + 1.06));
    hall.ram.position.y = y - stroke * .254 + tip * .24 * (1 - launch);
    letter.root.visible = age < dropAt;
    phase = age < weighUntil ? 'weigh' : !inked ? 'slide' : age < scaleDelay + 1.11 ? 'strike'
      : age < sortAt ? 'stamp' : age < dropAt ? 'sort' : 'bag';
    if (previous < sortAt && age >= sortAt) sound('slide');
    if (previous < dropAt && age >= dropAt) {
      bags[bag].pulse = bagReaction;
      sound('bag');
    }
  }

  function incoming(previous) {
    if (age >= collectAt && !inked) {
      inked = true;
      letter.paint(current, true, holidayPostage);
    }
    if (previous < slotLightAt && age >= slotLightAt) slotFlash = .94;
    phase = age < collectAt ? 'carry' : age < slotAt ? 'deliver' : 'return';
    if (previous < collectAt && age >= collectAt) sound('slide');
  }

  function carryLetter(hand, yaw) {
    if (current?.kind !== 'in') return;
    letter.root.visible = carryGlow.visible = age < slotAt;
    if (!letter.root.visible) return;
    const insert = smoothstep(age, collectAt, slotAt);
    const position = hand.getWorldPosition(letter.root.position);
    // 信封随右手移动，抵达墙边后再插入格口。
    position.set(lerp(position.x + .22 * Math.cos(yaw), DELIVERY_SLOT[0], insert),
      lerp(position.y + .25, DELIVERY_SLOT[1], insert),
      lerp(position.z - .22 * Math.sin(yaw), DELIVERY_SLOT[2] - .06, insert));
    letter.root.rotation.set(lerp(-.38, -Math.PI / 2, insert), .20 * Math.sin(yaw) * (1 - insert), -.12);
    letter.root.scale.setScalar(letterScale(current.amount) * (1 - .59 * insert));
    carryGlow.position.copy(position);
    carryGlow.position.z += .045;
    if (age < slotAt - .10) markTransaction(current, position, 79 * letter.root.scale.x);
  }

  function stopLetter() {
    letter.root.visible = carryGlow.visible = false;
    for (const glow of trail) glow.visible = false;
    current = phase = undefined;
    hall.ram.position.y = PRESS[1];
    scaleLoad = 0;
    hall.setScaleLoad(0);
  }

  function localize() {
    hall.localize(runtime.board);
  }
  stopLetter();
  localize();

  return {
    scene, camera, ambient, grade, localize,
    setHolidayPostage(painter) {
      holidayPostage = painter;
      if (current) letter.paint(current, inked, holidayPostage);
    },
    apply(actions, next, { active: running }) {
      if (next.shift.start !== state?.shift.start) {
        queue.length = 0;
        stopLetter();
        paintedAccounts = 0;
        flash = slotFlash = 0;
        for (const bag of bags) bag.pulse = 0;
      }
      state = next;
      accounts = next.shift.accounts;
      paintedAccounts += actions.filter(action => action.kind === 'account' && action.animate === false).length;
      if (running) {
        queue.push(...actions.filter(action => action.animate !== false && action.ref?.tx && (action.kind === 'out' || action.kind === 'in')));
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
          if (age >= (current.kind === 'in' ? 4.54 : dropAt + .42)) stopLetter();
        }
      }
      flash -= dt;
      hall.slots.paint(paintedAccounts, flash > .18);
      slotFlash = Math.max(0, slotFlash - dt);
      hall.slots.slotLight.visible = slotFlash > 0;
      for (const [i, bag] of bags.entries()) {
        const target = 1 + .35 * (1 - Math.exp(-(state?.shift.bags[CURRENCIES[i]] ?? 0) / 11));
        bag.size = lerp(bag.size, target, 1 - Math.exp(-dt * 1.5));
        const bump = Math.sin(Math.PI * bag.pulse / bagReaction) * .10;
        hall.bags[i].swell(Math.min(1.35, bag.size + bump), bump);
        hall.bags[i].light(bag.pulse > 0 ? .55 + .45 * bag.pulse / bagReaction : 0);
        bag.pulse = Math.max(0, bag.pulse - dt);
      }

      cameraFollow = runtime.follow.get() ? current?.kind ?? null : null;
      const outgoingPush = cameraFollow === 'out' ? smoothstep(age, .12, .98) * (1 - smoothstep(age, scaleDelay + 2.45, scaleDelay + 3.26)) : 0;
      const incomingPush = cameraFollow === 'in' ? smoothstep(age, .20, 1.2) * (1 - smoothstep(age, 2.86, 3.65)) : 0;
      if (!outgoingPush && !incomingPush) cameraFollow = null;
      camera.position.copy(home);
      if (cameraFollow === 'in') camera.position.lerp(incomingHome, incomingPush);
      if (cameraFollow === 'out') camera.position.lerp(outgoingHome, outgoingPush);
      camera.lookAt(look.copy(focus).lerp(incomingFocus, incomingPush).lerp(outgoingFocus, outgoingPush));
      if (current?.kind === 'out' && letter.root.visible) {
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
    },
    interaction: {
      targets: () => [hall.board.face, ...(letter.root.visible && current ? [letter.face] : [])],
      resolve: hit => pickTarget(hit, hit.object === hall.board.face ? 'board' : current, hit.object),
      onHover: target => hall.board.hover(target?.root === hall.board.face),
      onSelect: ({ value }) => value === 'board' ? showTab(2) : showDetail(value),
    },
    suspend() {
      active = false;
      queue.length = 0;
      paintedAccounts = accounts;
      flash = slotFlash = 0;
      for (const bag of bags) bag.pulse = 0;
      stopLetter();
    },
    dispose() { disposeMarket(scene); },
    stats() {
      const bounds = canvas.getBoundingClientRect();
      const { position, scale } = hall.board.face;
      const project = (x, y) => {
        projected.set(position.x + x * scale.x, position.y + y * scale.y, position.z).project(camera);
        return [bounds.left + (projected.x + 1) * bounds.width / 2, bounds.top + (1 - projected.y) * bounds.height / 2];
      };
      const corners = [[-.5, -.5], [-.5, .5], [.5, -.5], [.5, .5]].map(([x, y]) => project(x, y));
      return {
        letter: current && { phase, currency: current.currency, size: letter.root.scale.x, kind: current.kind,
          progress: phase === 'sort' ? (age - sortAt) / (dropAt - sortAt) : undefined },
        cameraFollow, scaleLoad, bags: bags.map(({ size, pulse }) => ({ size, lit: pulse > 0 })),
        slots: { lit: hall.slots.slotLight.visible }, boardHovered: hall.board.hovered,
        boardPoint: project(0, 0), boardRight: Math.max(...corners.map(([x]) => x)),
      };
    },
  };
}
