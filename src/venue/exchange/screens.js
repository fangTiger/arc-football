import * as THREE from 'three';
import { lang, t } from '../../world/i18n-city.js';
import { canvasTexture } from '../scene-kit.js';
import { eventKey } from '../hourly.js';
import { TOKENS } from '../venue-tokens.js';
import { time } from '../market-hud.js';
import { tradeAmount, tradeDirection, tradePair, tradePrice, quotePrice, quoteChange } from './hud.js';
import { rankQuotes } from './rules.js';
import { EXCHANGE_ASSETS } from './config.js';

const ice = '#d6fcf4', teal = '#75ead4', orange = '#ffae77', muted = '#80a7b5';
const plate = '#091b29';
const font = 'system-ui, "PingFang SC", sans-serif';
const mono = 'ui-monospace, Menlo, "PingFang SC", monospace';
const color = change => change > 0 ? teal : change < 0 ? orange : muted;

function text(ctx, value, x, y, size, ink = ice, width, family = font) {
  ctx.fillStyle = ink;
  ctx.font = '650 ' + size + 'px ' + family;
  ctx.textBaseline = 'middle';
  ctx.fillText(value, x, y, width);
}

function rect(ctx, fill, x, y, w, h) {
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);
}

function spark(ctx, points, x, y, w, h, ink) {
  if (points.length < 2) {
    rect(ctx, '#254556', x, y + h * .7, w, 2);
    return;
  }
  const prices = points.map(point => point.price);
  const min = Math.min(...prices), max = Math.max(...prices);
  ctx.beginPath();
  prices.forEach((price, i) => {
    const px = x + w * i / (prices.length - 1);
    const py = y + h * (min === max ? .5 : 1 - (price - min) / (max - min));
    if (i) ctx.lineTo(px, py);
    else ctx.moveTo(px, py);
  });
  ctx.strokeStyle = ink;
  ctx.lineWidth = 3;
  ctx.stroke();
}

export function curvedPanel(width, height, arc, divisions = 32) {
  const shape = new THREE.PlaneGeometry(width, height, divisions, 1);
  const positions = shape.attributes.position;
  for (let i = 0; i < positions.count; i++) positions.setZ(i, arc * (2 * positions.getX(i) / width) ** 2);
  shape.computeVertexNormals();
  return shape;
}

const cell = { w: 358, h: 183, stepX: 371, stepY: 196 };

export function createScreens(scene) {
  const board = canvasTexture(2048, 780);
  board.texture.anisotropy = 8;
  const screen = new THREE.Mesh(curvedPanel(31, 10.1, 3.2), new THREE.MeshBasicMaterial({ map: board.texture }));
  screen.position.set(0, 9.5, -14);
  scene.add(screen);
  const hitMaterial = new THREE.MeshBasicMaterial({ visible: false });
  const cells = Array.from({ length: 12 }, (_, index) => {
    const x = (24 + index % 4 * cell.stepX + cell.w / 2) / 2048 * 31 - 15.5;
    const y = 5.05 - (110 + Math.floor(index / 4) * cell.stepY + cell.h / 2) / 780 * 10.1;
    const curve = x => 3.2 * (x / 15.5) ** 2;
    const geometry = new THREE.PlaneGeometry(cell.w / 2048 * 31, cell.h / 780 * 10.1, 8, 1);
    const positions = geometry.attributes.position;
    for (let i = 0; i < positions.count; i++) positions.setZ(i, curve(x + positions.getX(i)) - curve(x));
    const target = new THREE.Mesh(geometry, hitMaterial);
    target.position.set(x, y, curve(x) + .012);
    target.userData.cell = index;
    screen.add(target);
    return target;
  });
  const back = new THREE.Mesh(curvedPanel(31.6, 10.65, 3.33), new THREE.MeshStandardMaterial({
    color: '#bc9262', roughness: .49, metalness: .36,
    emissive: '#674628', emissiveIntensity: .38,
  }));
  back.position.set(0, 9.5, -14.22);
  scene.add(back);

  const belt = canvasTexture(4096, 112);
  belt.texture.wrapS = THREE.RepeatWrapping;
  const beltMaterial = new THREE.MeshBasicMaterial({ map: belt.texture });
  const bands = [
    [35, 0, -14.85, 0], [33, -17.43, .8, Math.PI / 2],
    [35, 0, 16.65, Math.PI], [33, 17.43, .8, -Math.PI / 2],
  ];
  bands.forEach(([width, x, z, turn], i) => {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(width, 1.02), beltMaterial);
    strip.position.set(x, 15.32, z);
    strip.rotation.y = turn;
    const uv = strip.geometry.attributes.uv;
    for (let n = 0; n < uv.count; n++) uv.setX(n, uv.getX(n) * .84 + i * .84);
    scene.add(strip);
  });

  const counter = canvasTexture(720, 200);
  const counterFace = new THREE.Mesh(new THREE.PlaneGeometry(4.45, 1.25), new THREE.MeshBasicMaterial({ map: counter.texture }));
  counterFace.position.set(0, 2.67, 4.28);
  scene.add(counterFace);

  let quotes = [], ticker = [], lastCounter, banner, boardDirty = true, beltDirty = true;
  let flipFrom, flipAt = -Infinity;
  const flashes = new Map();

  function drawBoard(state, supplies, now) {
    board.redraw((ctx, w, h) => {
      rect(ctx, '#071722', 0, 0, w, h);
      rect(ctx, '#112e3a', 0, 0, w, 92);
      rect(ctx, '#57bcbb', 0, 89, w, 3);
      rect(ctx, teal, 27, 34, 9, 25);
      text(ctx, t('exchangeHall'), 51, 46, 46, ice, 485);
      text(ctx, t('exchangeQuotes'), 590, 47, 30, muted, 290);
      text(ctx, t('exchangeCount') + '  ' + state.count.toLocaleString(lang()), 1015, 46, 28, teal, 410, mono);
      text(ctx, t('exchangeOther') + '  ' + state.other.toLocaleString(lang()), 1496, 46, 27, muted, 430, mono);

      for (let i = 0; i < 12; i++) {
        const x = 24 + i % 4 * cell.stepX, y = 110 + Math.floor(i / 4) * cell.stepY;
        const row = quotes[i];
        const flash = row && flashes.get(row.key) > now;
        rect(ctx, flash ? '#285264' : plate, x, y, cell.w, cell.h);
        ctx.strokeStyle = flash ? teal : '#244656';
        ctx.lineWidth = flash ? 5 : 2;
        ctx.strokeRect(x + 1, y + 1, cell.w - 2, cell.h - 2);
        if (!row) {
          text(ctx, '—', x + 20, y + 43, 35, muted);
          spark(ctx, [], x + 20, y + 118, cell.w - 40, 38, muted);
          continue;
        }
        const ink = color(row.change);
        text(ctx, tradePair(row.latest), x + 19, y + 34, 27, ice, cell.w - 38, mono);
        text(ctx, quotePrice(row.latest), x + 19, y + 78, 33, ice, cell.w - 38, mono);
        if (row.change != null) text(ctx, quoteChange(row.change), x + 19, y + 122, 25, ink, 150, mono);
        if (row.latest.price != null) spark(ctx, row.points, x + 177, y + 110, 158, 48, ink);
      }
      rect(ctx, '#102631', 1510, 110, 514, 576);
      text(ctx, t('exchangeListings'), 1534, 141, 31, teal, 460);
      if (!state.listings.length) text(ctx, t('exchangeAwaitListing'), 1534, 183, 24, muted, 440);
      state.listings.forEach((event, index) => {
        const y = 185 + index * 37;
        text(ctx, tradePair(event), 1534, y, 24, ice, 335, mono);
        text(ctx, time(event.at), 1877, y, 21, muted, 122, mono);
        rect(ctx, '#29424e', 1534, y + 18, 462, 1);
      });
      rect(ctx, '#29424e', 1534, 421, 462, 2);
      text(ctx, t('exchangeSupply'), 1534, 454, 27, teal, 456);
      EXCHANGE_ASSETS.forEach((id, index) => {
        const token = TOKENS[id], supply = supplies[id];
        const quantity = Number(supply) / 10 ** token.decimals;
        const value = supply === 0n ? t('exchangeNoSupply') : supply == null ? '—'
          : quantity < .000001 ? quantity.toExponential(2) : quantity.toLocaleString(lang(), { maximumSignificantDigits: 8 });
        text(ctx, token.symbol, 1534, 502 + index * 42, 25, ice, 105, mono);
        text(ctx, value, 1667, 502 + index * 42, 25, muted, 328, mono);
      });
      rect(ctx, '#112e3a', 0, 713, w, 67);
      text(ctx, quotes.length ? t('exchangeNotice') : t('exchangeAwait'), 29, 746, 28, muted, w - 60);
      if (banner) {
        const [x, y, width, height] = [138, 297, 1340, 160];
        rect(ctx, '#142d38', x, y, width, height);
        rect(ctx, orange, x, y, 11, height);
        ctx.strokeStyle = orange;
        ctx.lineWidth = 3;
        ctx.strokeRect(x, y, width, height);
        text(ctx, t('exchangeLarge'), x + 36, y + 49, 42, orange, width - 72);
        text(ctx, [tradePair(banner), tradeDirection(banner), tradeAmount(banner.amount, banner.unit)].join('   /   '),
          x + 36, y + 110, 40, ice, width - 72, mono);
      }
    });
  }

  function drawBelt() {
    belt.redraw((ctx, w, h) => {
      rect(ctx, '#0b2635', 0, 0, w, h);
      rect(ctx, '#3a7f8d', 0, 0, w, 2);
      rect(ctx, '#3a7f8d', 0, h - 2, w, 2);
      const entries = ticker.length ? ticker : [null, null, null, null];
      const slot = w / entries.length;
      entries.forEach((event, i) => {
        const first = event && state.basis.get(event.key);
        const change = first && event.price != null ? event.price / first.price - 1 : undefined;
        const value = event ? [tradePair(event), event.key ? quotePrice(event) : tradePrice(event), change == null ? '' : quoteChange(change)].filter(Boolean).join('  ')
          : t('exchangeHall') + '  /  ' + t('exchangeAwait');
        rect(ctx, event ? color(change) : teal, i * slot + 12, 38, 7, 17);
        text(ctx, value, i * slot + 29, h / 2, 49, ice, slot - 43, mono);
      });
    });
  }

  function drawCounter(label, now) {
    const phase = Math.max(0, Math.min(1, (now - flipAt) / 360));
    const value = phase < .5 ? flipFrom ?? label : label;
    counter.redraw((ctx, w, h) => {
      rect(ctx, '#102333', 0, 0, w, h);
      text(ctx, t('exchangeVolume') + ' · USDC', 25, 39, 30, muted, w - 50);
      const chars = [...value];
      const stride = Math.min(65, 668 / chars.length);
      chars.forEach((char, i) => {
        const left = 26 + i * stride;
        rect(ctx, '#213747', left, 73, stride - 4, 99);
        rect(ctx, '#0f1c28', left, 122, stride - 4, 2);
        const heightScale = char === flipFrom?.[i] && char === label[i] ? 1 : .45 + .55 * Math.abs(2 * phase - 1);
        ctx.save();
        ctx.translate(left + 7, 123);
        ctx.scale(1, heightScale);
        text(ctx, char, 0, 0, 67, '#fff0c9', stride - 14, mono);
        ctx.restore();
      });
    });
  }

  let state, supplies = {}, label = '', counterDirty = true;
  return {
    updateState(next, nextSupplies = supplies) {
      if (state !== next) {
        quotes = rankQuotes(next).slice(0, 12);
        ticker = next.quotedRecent.slice().reverse();
        beltDirty = true;
      }
      state = next;
      supplies = nextSupplies;
      boardDirty = true;
    },
    flash(key, now) { flashes.set(key, now + 550); boardDirty = true; },
    clear() { flashes.clear(); flipAt = -Infinity; boardDirty = counterDirty = true; },
    localize() { boardDirty = beltDirty = counterDirty = true; },
    update(now, nextBanner, animate, reduced) {
      if (!state) return;
      belt.texture.offset.x = reduced ? 0 : now * .000037 % 1;
      const bannerChanged = nextBanner !== banner;
      if (bannerChanged) { banner = nextBanner; boardDirty = true; }
      for (const [key, end] of flashes) if (now >= end) { flashes.delete(key); boardDirty = true; }
      if (boardDirty) { drawBoard(state, supplies, now); boardDirty = false; }
      if (beltDirty) { drawBelt(); beltDirty = false; }
      if (lastCounter !== state.usdc || counterDirty) {
        const next = state.usdc.toLocaleString(lang(), { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        flipFrom = label;
        if (animate && label && next !== label && !reduced) flipAt = now;
        label = next;
        lastCounter = state.usdc;
        counterDirty = false;
        drawCounter(label, now);
      } else if (now - flipAt < 390) drawCounter(label, now);
      return bannerChanged && Boolean(banner);
    },
    column(key) {
      const index = quotes.findIndex(quote => quote.key === key);
      return index < 0 ? -1 : index % 4;
    },
    stats: () => ({ cells: 12, filledCells: quotes.length, tickerLength: ticker.length, tickerHead: ticker[0] && eventKey(ticker[0]) }),
    screen,
    quoteTargets: () => cells.slice(0, quotes.length),
    quote: target => quotes[target.userData.cell],
  };
}
