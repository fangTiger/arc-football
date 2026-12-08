import { t } from '../../world/i18n-city.js';
import { node } from './nodes.js';

export function describeFeedList(actions, select, title = t('venueFeed'), empty = t('venueEmpty')) {
  return {
    ...node('section', null, [
      ...(title === null ? [] : [node('h3', title)]),
      actions.length ? node('ol', null, actions.map(action => ({ ...node('li', null, [
        {
          ...node('button', action.columns ? null : action.label ?? action.type,
            action.columns?.map(({ tag, value, className }) => ({ ...node(tag, value), className }))),
          className: action.columns ? 'venue-feed-row' : undefined, title: action.tooltip, onClick: () => select(action),
        },
      ]), key: action.ref ? action.ref.tx + ':' + action.ref.logIndex : action.key }))) : node('p', empty),
    ]),
    className: 'venue-feed',
  };
}
