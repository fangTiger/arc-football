import { t } from '../../world/i18n-city.js';
import { node } from './nodes.js';

export function describeFeedList(actions, select) {
  return {
    ...node('section', null, [
      node('h3', t('venueFeed')),
      actions.length ? node('ol', null, actions.map(action => node('li', null, [
        { ...node('button', action.label ?? action.type), onClick: () => select(action) },
      ]))) : node('p', t('venueEmpty')),
    ]),
    className: 'venue-feed',
  };
}
