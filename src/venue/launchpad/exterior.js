import './map-copy.js';
import { Group, MeshStandardMaterial, Vector3 } from 'three';
import { box, cyl, neon, panel, signTex } from '../../world/kit.js';
import { t } from '../../world/i18n-city-common.js';

export function buildLaunchpad(quality) {
  const group = new Group();
  const metal = (color, emissive) => new MeshStandardMaterial({ color, emissive, emissiveIntensity: .65 });
  const graphite = metal('#263d4b', '#142733'), steel = metal('#526974', '#324750');
  const door = metal('#28414b', '#223842');
  const amber = neon('#efa159', .83), cyan = neon('#75e2d4', .94);
  const add = (mat, w, h, d, x, y, z) => group.add(box(w, h, d, mat, x, y, z));
  add(graphite, 34, .55, 30, 0, 0, 0);
  add(steel, 32, 9.6, 15, 0, .55, -6);
  add(graphite, 32.6, .55, 15.7, 0, 10.15, -6);
  add(cyan, 32, .18, .26, 0, 9.8, 1.64);
  add(door, 13.2, 6.55, .36, 7.2, .56, 1.69);
  for (let y = 1.35; y < 6.8; y += .55) add(graphite, 13.2, .075, .12, 7.2, y, 1.94);
  for (const x of [-14.9, -4.7, .28, 14.31]) add(graphite, .37, 9, .43, x, .62, 1.68);
  for (const x of [-12, -7.3]) add(cyan, 3.2, .51, .15, x, 8.22, 1.78);
  add(amber, .19, 7, .3, .05, .56, 2.02);
  for (const x of [-13.9, -6.4]) {
    add(steel, .48, 17.5, .5, x, .55, 6.75);
    add(amber, .16, 1.83, .27, x, 16.25, 7.04);
  }
  for (let y = 3.8; y < 18; y += quality === 'low' ? 5.8 : 3.5) add(steel, 8.2, .37, .55, -10.15, y, 6.75);
  group.add(cyl(4.75, 5.2, .6, amber, -10.1, .55, 9.15, 16),
    cyl(4.52, 4.52, .085, graphite, -10.1, 1.15, 9.15, 16));
  for (let i = 0; i < 5; i++) add(amber, .21, .035, 1.6, -12.2 + i * 1.03, 1.25, 9.15);
  const board = panel(signTex([{ text: () => t('cityPlace_launchpad'), font: '700 92px system-ui,sans-serif', color: '#b5fff0' }],
    { w: 768, h: 180, bg: '#11262e', border: '#63c9c2', glow: 5 }), 15.8, 3.73, 1.08);
  board.position.set(7, 7.8, 2.11);
  group.add(board);
  return { group, anchor: new Vector3(0, 18.5, 3), hub: new Vector3(5, 3, 8) };
}
