import { bus } from '../../../bus.js';

const readings = new Map();
const activities = {
  stadium: ['usdc.transfer'], mint: ['mint', 'burn'], bridge: ['bridge'], fx: ['fx.settle', 'eurc.transfer'],
  vending: ['x402'], lighthouse: ['whale'],
};

export function galleryHeat(network) {
  if (!readings.has(network)) readings.set(network, new Map());
  return readings.get(network);
}

export function recordGalleryHeat(network, current) {
  const cache = galleryHeat(network);
  function heat(observations) {
    for (const [id, kinds] of Object.entries(activities)) {
      const ratios = kinds.map(kind => observations?.[kind]?.ratio).filter(Number.isFinite);
      if (ratios.length) cache.set(id, ratios.reduce((sum, ratio) => sum + ratio, 0) / (ratios.length * 2));
    }
  }
  function sample({ id, sample }) {
    if (sample?.sampled && Number.isFinite(sample.count)) cache.set(id, Math.log1p(sample.count) / 5);
  }
  heat(current?.status?.heat);
  for (const [id, observation] of Object.entries(current?.samples ?? {})) sample({ id, sample: observation });
  const offHeat = bus.on('city:heat', heat);
  const offSample = bus.on('season:sample', sample);
  return () => { offHeat(); offSample(); cache.clear(); };
}
