import * as THREE from 'three';
import { bus } from '../../../bus.js';
import { lang } from '../../../i18n.js';
import { soundControls } from '../../../ui/sound.js';
import { createCarolSynth } from '../audio/synth.js';
import { holidayAction } from './events.js';
import { disposeScenery, dressRoom, prop } from './scenery.js';

const warm = '#ffc584';
const copy = (zh, en) => lang() === 'zh' ? zh : en;

export function signBoard(width, height) {
  const surface = document.createElement('canvas');
  surface.width = 768;
  surface.height = Math.max(100, Math.round(768 * height / width));
  const ctx = surface.getContext('2d');
  const texture = new THREE.CanvasTexture(surface);
  texture.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture }));
  let signature;
  return {
    mesh,
    paint(lines) {
      const key = JSON.stringify(lines);
      if (key === signature) return;
      signature = key;
      ctx.fillStyle = '#292222';
      ctx.fillRect(0, 0, surface.width, surface.height);
      ctx.strokeStyle = '#997551';
      ctx.lineWidth = 3;
      ctx.strokeRect(8, 8, surface.width - 16, surface.height - 16);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const spacing = (surface.height - 22) / Math.max(1, lines.length);
      lines.forEach(({ text, color = warm }, i) => {
        ctx.fillStyle = color;
        ctx.font = `${Math.min(i ? 34 : 54, Math.floor(spacing * .79))}px Georgia, serif`;
        ctx.fillText(text, surface.width / 2, 11 + spacing * (i + .52), surface.width - 42);
      });
      texture.needsUpdate = true;
    },
  };
}

const BELL_PHRASE = [76, 76, 77, 79, 81, 79, 77, 76, 74, 74, 76, 77, 76, 74, 72];
const CHOIR_PHRASE = [69, 69, 76, 76, 74, 72, 71, 69, 67, 69, 71, 72, 74, 76];
const reduceMotion = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const eventId = row => row.ref ? row.ref.tx + ':' + row.ref.logIndex + ':' + (row.tradeId ?? '') + ':' + (row.counter ?? '') : row.height;

export function sceneDressing(id, config) {
  return ({ interior, engine, overlay, net, visitSignal, read, state }) => {
    const { scene, camera } = interior;
    const parent = config.attachToFacilities ? interior.facilitiesRoot : scene;
    if (!parent || !scene || !camera) return;
    const root = new THREE.Group(), eventRoot = new THREE.Group();
    root.name = 'xmas-interior-' + id;
    root.position.set(...config.at);
    root.scale.setScalar(config.scale ?? 1);
    root.rotation.y = config.yaw ?? 0;
    if (config.room !== false) root.add(dressRoom(config));
    root.add(eventRoot);
    eventRoot.position.set(...(config.actionAt ?? [0, .2, .4]));
    const models = new Map();
    for (const [shape, options] of config.models ?? []) {
      const group = shape === 'steam' ? steamModel() : prop(shape, options);
      eventRoot.add(group);
      models.set(shape + (options?.key ?? ''), group);
    }
    for (const [shape, x, y, z, scale, options] of config.display ?? []) {
      const group = prop(shape, options);
      group.position.set(x, y, z);
      group.scale.setScalar(scale);
      root.add(group);
    }
    const board = config.sign && signBoard(config.signWidth ?? config.width ?? 4.8, config.signHeight ?? .8);
    if (board) {
      board.mesh.position.set(...(config.signAt ?? [0, 2.57, .07]));
      root.add(board.mesh);
    }
    let current, played = 0, note = 0, audio, synth, noteAt = 0, updatedAt = -Infinity, pending = [];
    let latest = read(), season = state, lastBoardWork = -Infinity;
    const seen = new Set();
    const extras = config.setup?.({ root, overlay, interior, net, visitSignal, bus, board, read, copy, emit: row => consume([row], latest) });
    const custom = config.lines;
    function paint(now) {
      if (now - lastBoardWork < 300 && now >= lastBoardWork) return;
      lastBoardWork = now;
      const lines = custom?.(latest, season, current?.row) ?? [];
      const [zh, en] = config.sign ?? [];
      if (board) {
        board.paint([{ text: copy(zh, en) }, ...lines]);
        if (root.parent) board.mesh.visible = config.showSign?.(season) ?? true;
      }
      extras?.update?.(now, latest, season);
    }
    function sound(lower, choir) {
      const output = soundControls?.citySfxOutput?.(false, id);
      if (!output) return;
      if (output.context !== audio?.context) { synth?.stop(); audio = output; synth = createCarolSynth(output); }
      const phrase = choir ? CHOIR_PHRASE : BELL_PHRASE, time = audio.context.currentTime;
      const at = Math.max(time, Math.min(noteAt, time + .55));
      noteAt = at + .11;
      synth.play({ instrument: choir ? 'musicBox' : 'handbell', pitch: phrase[note++ % phrase.length] + (choir ? 0 : lower ? -12 : 12),
        at, duration: .48, volume: .11 });
    }
    function playNext(now) {
      current = pending.shift();
      if (!current) return;
      current.start = now;
      played++;
      const { effect } = current;
      if (effect.shape === 'bell') sound(effect.lower, false);
    }
    function consume(actions, data) {
      latest = data;
      extras?.data?.(actions, data);
      for (const row of actions) {
        const effect = config.effect ? config.effect(row) : holidayAction(id, row);
        if (!effect || row.animate === false || pending.length >= 12) continue;
        const key = eventId(row);
        if (key == null || seen.has(key)) continue;
        seen.add(key);
        if (seen.size > 512) seen.delete(seen.values().next().value);
        if (effect.shape === 'lantern') {
          sound(false, true);
          played++;
        } else pending.push({ effect, row });
      }
    }
    function display(now) {
      if (now === updatedAt) return;
      updatedAt = now;
      if (!current || now - current.start > (config.duration ?? 2300)) playNext(now);
      let chosen, secondary;
      if (current) {
        const { effect, start } = current, { shape, variant, reverse, count, height } = effect;
        const key = config.variant?.(effect, current.row) ?? (shape === 'toy' ? variant : '');
        chosen = models.get(shape + key) ?? models.get(shape);
        const age = (now - start) / (config.duration ?? 2300);
        const t = reduceMotion() ? .55 : age;
        const u = reverse ? 1 - t : t;
        const pop = Math.sin(Math.PI * t);
        if (chosen) {
          const spread = config.travel ?? 2;
          chosen.position.set((u - .5) * spread, .1 + pop * .28, 0);
          chosen.rotation.set(0, (u - .5) * .47, shape === 'bell' ? Math.sin(t * 26) * (1 - t) * .38 : 0);
          chosen.scale.setScalar(config.propScale ?? 1);
          if (shape === 'ice') {
            chosen.position.y = 0;
            chosen.scale.set(1 + t * .63, Math.max(.045, 1 - t * 1.2), 1 + t * .6);
          }
          if (shape === 'coin') chosen.children[0].count = count;
        }
        if (shape === 'log' && models.has('flame')) {
          secondary = models.get('flame');
          secondary.position.copy(chosen.position);
          secondary.position.y += .28;
          secondary.scale.set(1, Math.max(.14, height / 2.5) * (.91 + .09 * Math.sin(now / 66)), 1);
        }
        if ((shape === 'cocoa' || shape === 'candleOut') && models.has('steam')) {
          secondary = models.get('steam');
          secondary.position.set(chosen.position.x, .52 + t * (height ?? .8), 0);
          secondary.scale.setScalar(.25 + .7 * t);
        }
        if (shape === 'cracker' && t > .25 && models.has('crown')) {
          secondary = models.get('crown');
          secondary.position.set(.62, pop * .96, .12);
          secondary.rotation.z = .22 - t * .56;
        }
      }
      for (const model of models.values()) model.visible = model === chosen || model === secondary;
      extras?.animate?.(now, current?.effect);
      paint(now);
    }

    paint(performance.now());
    root.traverse(object => { if (object.material?.map) engine.renderer.initTexture(object.material.map); });
    // 目标场景提供原灯光，编译阶段陈设还未加入可见场景。
    let disposed = false, released = false;
    const release = () => {
      if (released) return;
      released = true;
      disposeScenery(root);
    };
    const { renderer, sceneTarget } = engine;
    const previousTarget = renderer.getRenderTarget();
    let compilation;
    try {
      renderer.setRenderTarget(sceneTarget);
      compilation = renderer.compileAsync(root, camera, scene);
    } finally { renderer.setRenderTarget(previousTarget); }
    const ready = compilation.then(() => {
      if (disposed) return release();
      display(performance.now());
      parent.add(root);
      if (board) board.mesh.visible = config.showSign?.(season) ?? true;
    }, error => {
      release();
      if (!disposed) console.warn('室内节日材质预编译失败：', error);
    });
    const offLang = bus.on('lang', () => { lastBoardWork = -Infinity; paint(performance.now()); });
    const debug = globalThis.__debug;
    const inspect = () => ({ id, visible: root.parent === parent, played, shape: current?.effect.shape,
      ...(id === 'mint' && { coins: current?.effect.shape === 'coin' ? models.get('coin').children[0].count : 0 }),
      ...(extras?.stats?.() ?? {}) });
    if (debug) debug.xmasInterior = inspect;
    return {
      data: consume,
      update(now) { if (root.parent) display(now); },
      state(next) { season = next; },
      dispose() {
        disposed = true;
        root.removeFromParent();
        extras?.dispose?.();
        offLang();
        synth?.stop();
        if (debug?.xmasInterior === inspect) delete debug.xmasInterior;
        void ready.then(release);
      },
    };
  };
}

export function numberedProps(shape, count, options) {
  return Array.from({ length: count }, (_, key) => [shape, { ...options?.(key), variant: key, key }]);
}

export function lines(text, color) { return { text, color }; }

function steamModel() {
  const geometry = new THREE.SphereGeometry(.25, 10, 8);
  const material = new THREE.MeshBasicMaterial({ color: '#bed1d7', transparent: true, opacity: .25, depthWrite: false });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.scale.set(.6, 1.4, 1);
  return mesh;
}
