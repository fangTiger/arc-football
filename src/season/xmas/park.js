import { Group } from 'three';
import { bus } from '../../bus.js';
import { disposeMarket } from '../../venue/market-scene.js';
import { seasonWindow } from '../calendar.js';
import { buildRink, PARK_RINK_CENTER } from './park-rink.js';
import { buildSnowfield, PARK_SNOWFIELD_CENTER } from './park-snowmen.js';
import { createParkLedger, createRinkEtching } from './park-state.js';

export { PARK_RINK_CENTER };

export function createXmasPark({ scene, world, storage, feed, net, date = new Date() }) {
  const group = new Group();
  group.name = 'xmas-park';
  const ice = new Group(), snow = new Group();
  ice.position.set(PARK_RINK_CENTER[0], 0, PARK_RINK_CENTER[1]);
  snow.position.set(PARK_SNOWFIELD_CENTER[0], 0, PARK_SNOWFIELD_CENTER[1]);
  group.add(ice, snow);
  const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const rink = buildRink(ice, reduced), snowfield = buildSnowfield(snow, world.seasonSite, reduced);
  const ledger = createParkLedger({ storage, net: net?.key }), etching = createRinkEtching();
  let day = date, year = seasonWindow(date).year;
  let state = ledger.read(date), blockDigits = null, skaters = [], refreshAt = -Infinity, nextReadAt = -Infinity, disposed = false;
  snowfield.reset(state.transfersSeen);
  scene.add(group);

  function ingest(batch, wall) {
    if (disposed || !batch.raw?.length) return;
    ledger.ingest(batch, wall, day);
    state = ledger.read(day);
    refreshAt = -Infinity;
  }

  const offEvents = bus.on('city:events', batch => ingest(batch, Date.now()));
  return {
    ingest,
    update(now, wall, nextDate = day) {
      day = nextDate;
      const nextYear = seasonWindow(day).year;
      if (nextYear !== year) {
        year = nextYear;
        state = ledger.read(day);
        snowfield.reset(state.transfersSeen);
        rink.clear();
        refreshAt = -Infinity;
      }
      if (now >= nextReadAt) {
        nextReadAt = now + 1000;
        state = ledger.read(day);
      }
      if (now >= refreshAt) {
        refreshAt = now + 240;
        skaters = ledger.skaters(wall);
        const entrants = rink.track(skaters);
        if (entrants) bus.emit('season:skate', { type: 'entry', count: entrants });
      }
      blockDigits = etching.update(now, feed?.()?.head);
      rink.update(now, blockDigits);
      snowfield.update(now, state);
    },
    snapshot() {
      return {
        center: [...PARK_RINK_CENTER], snowfield: [...PARK_SNOWFIELD_CENTER],
        skaters: skaters.length, spinning: skaters.filter(actor => actor.spinning).length,
        blockDigits, transfersSeen: state.transfersSeen, snowmen: state.snowmen.length, snowballs: state.snowballs,
        ...snowfield.snapshot(),
      };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      offEvents();
      group.removeFromParent();
      disposeMarket(group);
    },
  };
}
