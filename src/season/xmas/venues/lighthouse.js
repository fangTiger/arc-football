import { sceneDressing, lines } from './stage.js';
import { fmtRaw6 } from '../../../ui/format.js';

export const mount = sceneDressing('lighthouse', {
  attachToFacilities: true,
  at: [-.97, .62, 1.92], scale: .54, width: 3.1, arrangement: 'window', models: [['gift']],
  actionAt: [-.06, 1.0, .18], travel: .35, sign: ['守夜包裹', 'Keeper’s Parcels'], signHeight: 1,
  setup({ interior, copy }) {
    interior.setHolidayLog(() => copy('节日守夜包裹 · 大额转账', 'Holiday watch parcel · Large transfer'));
    return { dispose() { interior.setHolidayLog(undefined); } };
  },
  lines: ({ state }, _, row) => {
    const watch = state?.watch?.actions;
    const amount = row?.amountRaw;
    return [...(watch?.length ? [lines(String(watch.length))] : []),
      ...(typeof amount === 'bigint' ? [lines(fmtRaw6(amount) + ' ' + row.symbol)] : [])];
  },
});
