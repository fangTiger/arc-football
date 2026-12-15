import { name } from '../../world/readouts.js';
import { daysMoment } from './days-rules.js';
import { dayCopy, dayNode } from './tracker.js';
import { TWELVE } from './twelve-data.js';

export function createTwelveCalendar({ hud, tree, focusSeasonPoint, storage, dialog, metric }) {
  const page = dayNode('div', 'xmas-twelve-page');
  page.hidden = true;
  const doors = dayNode('div', 'xmas-twelve-grid');
  const info = dayNode('section', 'xmas-twelve-detail');
  const heading = dayNode('h3'), source = dayNode('p'), observed = dayNode('p', 'xmas-advent-source');
  const visit = dayNode('button', 'xmas-twelve-visit');
  visit.type = 'button';
  info.append(heading, source, observed, visit);
  page.append(doors, info);
  dialog.append(page);
  let date, through = 0, selected;
  const buttons = TWELVE.map(({ place, zh, en }, i) => {
    const button = dayNode('button', 'xmas-twelve-door', i + 1);
    button.type = 'button';
    button.dataset.twelve = String(i + 1);
    button.onclick = () => {
      if (!storage.openTwelve(date, i + 1)) return;
      selected = i;
      paint();

    };
    doors.append(button);
    return { button, zh, en };
  });
  visit.onclick = () => {
    const i = selected ?? 0, { place } = TWELVE[i];
    dialog.close();
    if (place === 'tree') {
      const point = tree.target.clone();
      if (i === 8) { point.x -= 70; point.z -= 2; point.y = 3; }
      else { point.x -= 38; point.z += 13; point.y = 10; }
      focusSeasonPoint(point);
    } else hud.focusSeasonPlace(place);
  };
  function paint() {
    if (!through) return;
    const opened = storage.twelve(date);
    buttons.forEach(({ button, zh, en }, i) => {
      button.disabled = i >= through;
      button.dataset.state = 'available';
      button.dataset.open = String(opened.includes(i + 1));
      button.setAttribute('aria-pressed', String(i === selected));
      const label = dayCopy(`第 ${i + 1} 日 · ${zh}`, `Day ${i + 1} · ${en}`);
      button.setAttribute('aria-label', label);
      button.title = label;
    });
    const day = selected ?? 0;
    const row = TWELVE[day];
    heading.textContent = dayCopy(row.zh, row.en) + ' · ' + (row.place === 'tree'
      ? dayCopy(day === 8 ? '溜冰场' : '账本圣诞树', day === 8 ? 'Ice rink' : 'Ledger Tree') : name(row.place));
    source.textContent = dayCopy(row.sourceZh, row.sourceEn);
    observed.textContent = row.place !== 'tree' && Math.abs(+date - Date.now()) < 3_600_000
      ? (metric(row.place) ?? '—') : '—';
    visit.textContent = dayCopy('去场所看看', 'Visit this place');
  }
  return {
    update(next, visible) {
      date = next;
      through = daysMoment(date).twelve;
      if (selected >= through) selected = undefined;
      page.hidden = !visible || !through;
      if (!page.hidden) paint();
    },
  };
}
