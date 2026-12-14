import { t } from '../../world/i18n-city.js';
import { node } from './nodes.js';

export const feedActionKey = ({ ref, key }) => ref ? ref.tx + ':' + ref.logIndex : key;

export function describeFeedList(actions, select, title = t('venueFeed'), empty = t('venueEmpty'), previous = []) {
  const row = (action, older = false) => ({
    ...node('li', null, [{
      ...node('button', action.columns ? null : action.label ?? action.type,
        action.columns?.map(({ tag, value, className }) => ({ ...node(tag, value), className }))),
      className: action.columns ? 'venue-feed-row' : undefined, title: action.tooltip, onClick: () => select(action),
    }]),
    key: feedActionKey(action),
    ...(older && { className: 'venue-feed-previous' }),
  });
  return {
    ...node('section', null, [
      ...(title === null ? [] : [node('h3', title)]),
      ...(actions.length ? [] : [node('p', empty)]),
      ...(actions.length || previous.length ? [node('ol', null, [
        ...actions.map(action => row(action)),
        ...(previous.length ? [
          { ...node('li', t('venuePreviousPeriod')), className: 'venue-feed-previous-label' },
          ...previous.map(action => row(action, true)),
        ] : []),
      ])] : []),
    ]),
    className: 'venue-feed',
  };
}
