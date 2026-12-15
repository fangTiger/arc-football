import { createXmasLights } from './lights.js';
import { createXmasSleighs } from './sleigh.js';

export function mountXmasStreetEffects(options) {
  const { world } = options;
  const lights = createXmasLights(options);
  const sleighs = createXmasSleighs(options);
  const debug = window.__debug ??= {};
  const snapshot = () => ({ lights: lights.snapshot(), sleigh: sleighs.snapshot(), beam: world.places.lighthouse.beam.snapshot() });
  debug.xmasStreets = snapshot;
  const effects = {
    ingest: lights.ingest,
    readings: lights.readings,
    launch: sleighs.launch,
    replaced: sleighs.replaced,
    pick: sleighs.pick,
    follow: sleighs.follow,
    motion: sleighs.motion,
    chase: sleighs.chase,
    clear: sleighs.clear,
    update(now) { lights.update(now); sleighs.update(now); },
    dispose() {
      lights.dispose();
      sleighs.dispose();
      if (world.seasonStreetEffects === effects) delete world.seasonStreetEffects;
      if (debug.xmasStreets === snapshot) delete debug.xmasStreets;
    },
  };
  world.seasonStreetEffects = effects;
  return effects;
}
