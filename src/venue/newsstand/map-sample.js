import * as THREE from 'three';
import { t } from '../../world/i18n-city-common.js';
import { box, lightPool, neon, signTex } from '../../world/kit.js';
import { eqnSource } from './sources/eqn.js';

const interval = 120_000;

export function createNewsMapSample(publish, source = eqnSource) {
  let visit, timer, nextAt = 0;

  async function poll(signal) {
    if (signal.aborted) return;
    const now = Date.now();
    if (now >= nextAt) {
      nextAt = now + interval;
      try {
        const { items } = await source.list({ limit: 1, signal });
        if (!signal.aborted) publish('newsstand', { time: items[0]?.time, at: now });
      } catch (error) {
        if (!signal.aborted && error.retryAt) nextAt = Math.max(nextAt, error.retryAt);
      }
    }
    if (!signal.aborted) timer = setTimeout(() => void poll(signal), Math.max(0, nextAt - Date.now()));
  }

  return {
    start() {
      if (visit) return;
      visit = new AbortController();
      void poll(visit.signal);
    },
    stop() {
      visit?.abort();
      visit = null;
      clearTimeout(timer);
    },
  };
}

export function buildNewsstand() {
  const stone = new THREE.MeshStandardMaterial({ color: '#222d37', roughness: .6 });
  const metal = new THREE.MeshStandardMaterial({ color: '#465751', roughness: .45, metalness: .45 });
  const group = new THREE.Group();
  const green = neon('#416563', .48), amber = neon('#ffd098', .95);
  group.add(box(16, .55, 11, stone), box(13, 5.3, 8, green, 0, .55),
    box(14.6, .62, 9.8, metal, 0, 5.85), box(14.4, .3, .36, amber, 0, 5.9, 4.94));
  group.add(box(9.8, 2.05, .35, amber, 0, 2.55, 4.12));
  for (const x of [-3.2, 0, 3.2]) group.add(box(.26, 2.5, .38, green, x, 2.32, 4.24));
  const texture = signTex([{ text: () => t('cityPlace_newsstand'), color: '#ffe1aa', blur: 0 }],
    { w: 480, h: 96, font: '700 64px system-ui', bg: '#203938', border: '#d3a470', glow: 0 });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(9.9, 1.9),
    new THREE.MeshBasicMaterial({ map: texture }));
  sign.userData.sign = 1;
  sign.userData.dynamic = true;
  sign.position.set(0, 7.37, 3.85);
  group.add(sign, lightPool('#ffce90', 11, .27).translateZ(4));
  return { group, anchor: new THREE.Vector3(0, 13, 0), hub: new THREE.Vector3(0, 3, 4) };
}

