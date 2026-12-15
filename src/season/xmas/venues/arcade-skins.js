import { bus } from '../../../bus.js';
import { getSeasonState } from '../../state.js';
import { SCORES } from '../audio/scores.js';
import './arcade-skins.css';

const titles = {
  'chain-beat': ['铃儿节拍', 'Jingle Beat'],
  sorter: ['平安夜邮差', 'Christmas Eve Mail Rush'],
  'bridge-hold': ['冰桥', 'Ice Bridge'],
  'orbit-blades': ['雪花飞刃', 'Snowflake Blades'],
};

const jingles = new Map();
let step = 0;
for (const { notes } of SCORES.jingleBells.bars) {
  for (const [pitch, length] of notes) {
    jingles.set(step, pitch + 12);
    step += length;
  }
}
export const jinglePitch = tick => jingles.get(tick % step);

export function decorateGame(id, language, dialog, signal) {
  const title = titles[id];
  if (!title) return;
  dialog.dataset.xmasGame = id;
  const label = document.createElement('span');
  label.className = 'xmas-cabinet-title';
  label.textContent = title[language === 'zh' ? 0 : 1];
  dialog.querySelector('header').append(label);
  let active = true;
  const removals = new Set();
  function cleanup() {
    clearInterval(timer);
    off();
  }
  function check({ enabled }) {
    if (enabled) return;
    active = false;
    cleanup();
    delete dialog.dataset.xmasGame;
    label.remove();
    for (const remove of removals) remove();
    removals.clear();
  }
  const off = bus.on('season:state', check);
  const timer = setInterval(() => check(getSeasonState()), 1000);
  signal.addEventListener('abort', cleanup, { once: true });
  return {
    enabled: () => active,
    jinglePitch,
    onDisable(remove) {
      if (active) removals.add(remove);
      else remove();
    },
  };
}
