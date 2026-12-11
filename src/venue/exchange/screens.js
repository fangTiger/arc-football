import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lang, t } from '../../world/i18n-city.js';
import { canvasTexture } from '../scene-kit.js';
import { eventKey } from '../hourly.js';
import { TOKENS } from '../venue-tokens.js';
import { time } from '../market-hud.js';
import { tradeAmount, tradeDirection, tradePair, tradePrice, quotePrice, quoteChange, channelLabel } from './hud.js';
import { rankQuotes } from './rules.js';
import { EXCHANGE_ASSETS } from './config.js';

const ice = '#d5e9e5', teal = '#85cfc3', orange = '#e6a477', muted = '#95b3b7';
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

const wallHalf = 13.85, wallDepth = -16.4, bend = .9;
const backZ = x => wallDepth + bend * (x / wallHalf) ** 2;
const screenY = 9.2, screenHeight = 9.9;
const cell = { w: 358, h: 183, stepX: 371, stepY: 196 };

// 三个区段共用边界坐标和高度。两翼在后墙接缝处折成切线连续的圆弧。
const rear = q => {
  const x = (q * 2 - 1) * wallHalf;
  return [x, backZ(x)];
};
function wing(side, q) {
  const v = side > 0 ? q : 1 - q;
  const radius = 4.2, straight = 20.85;
  const startAngle = Math.atan2(2 * bend, wallHalf);
  const arcLength = radius * (Math.PI / 2 - startAngle);
  const length = v * (straight + arcLength);
  const angle = Math.min(Math.PI / 2, startAngle + length / radius);
  const x = wallHalf + radius * (Math.sin(angle) - Math.sin(startAngle));
  const z = backZ(wallHalf) + radius * (Math.cos(startAngle) - Math.cos(angle)) + Math.max(0, length - arcLength);
  return [side * x, z];
}
const sections = [q => wing(-1, q), rear, q => wing(1, q)];

function wallGeometry(path, y, height, depth = 0, division = 36) {
  const shape = new THREE.PlaneGeometry(1, height, division, 1);
  const points = shape.attributes.position, uv = shape.attributes.uv;
  for (let i = 0; i < points.count; i++) {
    const [x, z] = path(uv.getX(i));
    points.setXYZ(i, x + depth * x / wallHalf, points.getY(i) + y, z - depth);
  }
  shape.computeVertexNormals();
  return shape;
}

function wrapGeometry(y, height, depth = 0) {
  const panels = sections.map((path, section) => {
    const geometry = wallGeometry(path, y, height, depth);
    const uv = geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) + section) * .86);
    return geometry;
  });
  const wrap = mergeGeometries(panels);
  panels.forEach(panel => panel.dispose());
  return wrap;
}

export function createScreens(scene) {
  const board = canvasTexture(2048, 780);
  const leftBoard = canvasTexture(1280, 640);
  const rightBoard = canvasTexture(1280, 640);
  const wall = new THREE.Group();
  wall.name = 'exchange-screen-wall';
  const reflection = new THREE.Group();
  reflection.name = 'exchange-screen-reflection';
  reflection.scale.y = -.78;
  reflection.position.y = 1.65;
  scene.add(wall, reflection);
  [leftBoard, board, rightBoard].forEach(({ texture }, i) => {
    texture.anisotropy = 8;
    const geometry = wallGeometry(sections[i], screenY, screenHeight);
    wall.add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map: texture })));
    reflection.add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map: texture, color: '#9fadaa' })));
  });
  const screen = wall.children[1];
  const hitMaterial = new THREE.MeshBasicMaterial({ visible: false });
  const cells = Array.from({ length: 12 }, (_, index) => {
    const x = (24 + index % 4 * cell.stepX + cell.w / 2) / 2048 * wallHalf * 2 - wallHalf;
    const y = screenY + screenHeight / 2 - (110 + Math.floor(index / 4) * cell.stepY + cell.h / 2) / 780 * screenHeight;
    const geometry = new THREE.PlaneGeometry(cell.w / 2048 * wallHalf * 2, cell.h / 780 * screenHeight, 8, 1);
    const positions = geometry.attributes.position;
    for (let i = 0; i < positions.count; i++) positions.setZ(i, backZ(x + positions.getX(i)) - backZ(x));
    const target = new THREE.Mesh(geometry, hitMaterial);
    target.position.set(x, y, backZ(x) + .013);
    target.userData.cell = index;
    screen.add(target);
    return target;
  });
  const truss = new THREE.MeshStandardMaterial({
    color: '#735947', roughness: .46, metalness: .42, emissive: '#65442e', emissiveIntensity: .29,
  });
  const rim = new THREE.MeshBasicMaterial({ color: '#bd9567' });
  scene.add(new THREE.Mesh(wrapGeometry(screenY + .19, 12, .17), truss));
  for (const y of [4.17, 14.24, 15.55]) scene.add(new THREE.Mesh(wrapGeometry(y, .095, -.035), rim));

  const belt = canvasTexture(4096, 112);
  belt.texture.wrapS = THREE.RepeatWrapping;
  const stripGeometry = wrapGeometry(14.88, 1.15, -.028);
  const strip = new THREE.Mesh(stripGeometry, new THREE.MeshBasicMaterial({ map: belt.texture }));
  strip.name = 'exchange-screen-ticker';
  scene.add(strip);
  reflection.add(new THREE.Mesh(stripGeometry, new THREE.MeshBasicMaterial({ map: belt.texture, color: '#849398' })));

  const counter = canvasTexture(720, 200);
  const counterFace = new THREE.Mesh(new THREE.PlaneGeometry(5.65, 1.56), new THREE.MeshBasicMaterial({ map: counter.texture }));
  counterFace.position.set(0, 1.62, -1.44);
  scene.add(counterFace);

  let quotes = [], ticker = [], lastCounter, banner, boardDirty = true, beltDirty = true;
  let flipFrom, flipAt = -Infinity;
  const flashes = new Map();

  function drawBoard(state, supplies, now) {
    board.redraw((ctx, w, h) => {
      rect(ctx, '#071722', 0, 0, w, h);
      rect(ctx, '#192f36', 0, 0, w, 92);
      rect(ctx, '#b48f61', 0, 89, w, 3);
      rect(ctx, orange, 27, 31, 9, 29);
      text(ctx, t('exchangeHall'), 51, 46, 55, '#e9cda1', 485);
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

  function drawWings() {
    function background(ctx, w, h, heading) {
      const shade = ctx.createLinearGradient(0, 0, w, h);
      shade.addColorStop(0, '#172d38');
      shade.addColorStop(1, '#101c2a');
      rect(ctx, shade, 0, 0, w, h);
      rect(ctx, '#927454', 0, 86, w, 3);
      text(ctx, heading, 44, 44, 50, '#e6c69b', w - 88);
    }

    leftBoard.redraw((ctx, w, h) => {
      background(ctx, w, h, t('exchangeWatchlist'));
      for (const [i, symbol] of ['USDC', 'EURC', 'ARC'].entries()) {
        const y = 120 + i * 163;
        const quote = quotes.find(row => row.latest.unit === symbol || TOKENS[row.latest.base]?.symbol === symbol);
        rect(ctx, '#183445', 25, y, 1230, 147);
        rect(ctx, i === 2 ? '#b18b60' : '#5d9592', w - 41, y + 13, 4, 121);
        text(ctx, quote ? tradePair(quote.latest) : '—', 67, y + 46, 41, muted, 405, mono);
        text(ctx, quote ? quotePrice(quote.latest) : '—', 67, y + 99, 44, ice, 405, mono);
        if (quote?.change != null) text(ctx, quoteChange(quote.change), 488, y + 76, 35, color(quote.change), 255, mono);
        text(ctx, symbol, 838, y + 73, 93, i === 2 ? '#dfbd90' : ice, 350, mono);
      }
    });

    rightBoard.redraw((ctx, w, h) => {
      background(ctx, w, h, t('exchangeChannels'));
      text(ctx, t('exchangeEntry'), 44, 127, 31, muted, 440);
      text(ctx, t('exchangeCount'), 508, 127, 31, muted, 247);
      text(ctx, t('exchangeChannelVolume') + ' · USDC', 833, 127, 31, muted, 373);
      Object.entries(state.channels).forEach(([type, channel], i) => {
        const y = 168 + i * 103;
        rect(ctx, i % 2 ? '#172b36' : '#1e3641', 24, y, 1232, 93);
        text(ctx, channelLabel(type), 44, y + 45, 40, ice, 450);
        text(ctx, channel.count.toLocaleString(lang()), 508, y + 45, 39, teal, 236, mono);
        text(ctx, channel.count ? channel.usdc.toLocaleString(lang(), { maximumFractionDigits: 2 }) : '—',
          833, y + 45, 39, '#e0be91', 370, mono);
      });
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
      if (boardDirty) { drawBoard(state, supplies, now); drawWings(); boardDirty = false; }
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
    stats: () => ({ screenWalls: wall.children.length, cells: 12, filledCells: quotes.length, tickerLength: ticker.length, tickerHead: ticker[0] && eventKey(ticker[0]) }),
    framing: [
      new THREE.Vector3(-wallHalf, screenY + screenHeight / 2, backZ(wallHalf)),
      new THREE.Vector3(wallHalf, screenY + screenHeight / 2, backZ(wallHalf)),
    ],
    quoteTargets: () => cells.slice(0, quotes.length),
    quote: target => quotes[target.userData.cell],
  };
}
