import { t } from '../../world/i18n-city.js';
import { shortAddress } from '../log-fields.js';
import { node, renderNode } from '../hud/nodes.js';
import { bulletin, copyField, field, getRows, time } from '../market-hud.js';
import { galleryRooms, gallerySummary } from './rules.js';

const label = series => series ? shortAddress(series) : '—';
const token = tokenId => '#' + tokenId;

export function galleryRow(event) {
  const series = label(event.series), title = token(event.tokenId);
  return {
    ...event, reason: undefined, label: series + ' · ' + title, detailTitle: title,
    columns: [node('time', time(event.at)), node('span', series), node('span', title)]
      .map(({ tag, text: value }) => ({ tag, value })),
    fields: [
      event.series ? copyField('galleryCollection', event.series) : field('galleryCollection', series),
      field('galleryToken', event.tokenId), copyField('galleryRecipient', event.recipient),
    ],
    note: t('galleryNotice'),
  };
}

export function roomTitle(index) {
  return index === 4 ? t('galleryOther') : t('galleryRoom', { n: index + 1 });
}

export function roomSeriesLabel({ series, continued }) {
  return label(series) + (continued ? ' · ' + t('galleryContinued') : '');
}

function drawRooms(document, state, select) {
  return renderNode(document, node('div', null, galleryRooms(state).map((room, index) =>
    node('section', null, [
      node('h4', [roomTitle(index), roomSeriesLabel(room)].join(' · ')),
      ...(room.works.length ? room.works.map(work => ({
        ...node('button', galleryRow(work).label), className: 'gallery-work', onClick: () => select(galleryRow(work)),
      })) : [node('p', t('galleryEmpty'))]),
    ]))));
}

export function galleryHud({ state }) {
  const summary = gallerySummary(state);
  return {
    metrics: [field('galleryCount', summary.count), field('gallerySeries', summary.series), field('galleryTop', label(summary.top))],
    actions: getRows(state.recent, galleryRow), describeAction: galleryRow,
    feedNotice: t('galleryNotice'),
    tabs: [{ label: t('galleryRooms'), draw: (document, select) => drawRooms(document, state, select) }],
  };
}

export function galleryReport(snapshot, net) {
  const data = snapshot.data;
  const metrics = [field('galleryTop', label(data?.top)), field('galleryCount', data?.count ?? 0), field('galleryNew', data?.newSeries ?? 0)];
  return { ...bulletin(snapshot, net, () => t('galleryReport'), metrics,
    metrics.map(({ label, value }) => ({ heading: label, rows: [String(value)] })), data?.count ?? 0, t('galleryNotice')),
    previewOnly: true };
}
