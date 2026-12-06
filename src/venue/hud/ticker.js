import { t } from '../../world/i18n-city.js';
import { node } from './nodes.js';

export function describeTicker(entries) {
  return {
    ...node('p', null, entries.length ? [node('b', t('venueRecent')), { ...node('span', null, [node('span', entries.join(' · '))]), className: 'venue-ticker-window' }] : []),
    className: 'venue-ticker',
    label: t('venueTicker'), live: 'polite',
  };
}
