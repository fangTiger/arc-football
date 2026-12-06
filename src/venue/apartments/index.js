import '../market-copy.js';
import './copy.js';
import './style.css';
import { loadMarketVenue } from '../market-venue.js';
import { configureApartments } from './config.js';
import { apartmentHud, apartmentReport } from './hud.js';
import { apartmentSummary } from './rules.js';
import { createInterior } from './scene.js';

export function loadApartments(net) {
  return loadMarketVenue('apartments', configureApartments(net), createInterior, apartmentHud, apartmentSummary, apartmentReport, { autoReport: true });
}
