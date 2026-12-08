import '../market-copy.js';
import './copy.js';
import './style.css';
import { loadMarketVenue } from '../market-venue.js';
import { configureGallery } from './config.js';
import { galleryHud, galleryReport } from './hud.js';
import { gallerySummary } from './rules.js';
import { createInterior } from './scene.js';

export function loadGallery(net) {
  return loadMarketVenue('gallery', configureGallery(net), createInterior, galleryHud, gallerySummary, galleryReport, { autoReport: true });
}
