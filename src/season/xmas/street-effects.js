import { createXmasLights } from './lights.js';
import { mountCityDress } from './city-dress.js';
import { createXmasSleighs } from './sleigh.js';

export function mountXmasStreetEffects(options) {
  const { world } = options;
  const dress = mountCityDress(options);
  const lights = createXmasLights(options);
  const sleighs = createXmasSleighs(options);
  const debug = window.__debug ??= {};
  const snapshot = () => ({ lights: lights.snapshot(), sleigh: sleighs.snapshot(), beam: world.places.lighthouse.beam.snapshot() });
  debug.xmasStreets = snapshot;
  const effects = {
    ingest: lights.ingest,
    readings(heat, residents) { lights.readings(heat, residents); dress.readings(heat); },
    aim: dress.update,
    warm: dress.warm,
    launch: sleighs.launch,
    replaced: sleighs.replaced,
    pick: sleighs.pick,
    follow: sleighs.follow,
    motion: sleighs.motion,
    chase: sleighs.chase,
    clear: sleighs.clear,
    update(now) { dress.update(options.camera); lights.update(now); sleighs.update(now); },
    dispose() {
      dress.dispose();
      lights.dispose();
      sleighs.dispose();
      if (world.seasonStreetEffects === effects) delete world.seasonStreetEffects;
      if (debug.xmasStreets === snapshot) delete debug.xmasStreets;
    },
  };
  world.seasonStreetEffects = effects;
  return effects;
}
