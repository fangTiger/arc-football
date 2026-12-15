import { MathUtils, Vector3 } from 'three';
import { lang, t } from '../../i18n.js';
import { chaseDistance, createChase } from './chase-state.js';
import { CHASE_BURST_MS, CHASE_FADE_MS, createChaseEffects } from './chase-effects.js';
import { chaseAge, chaseStory, renderChaseDetail } from './chase-story.js';
import { roadSurfaceHeight } from './drive.js';

const { clamp } = MathUtils;
const SLOW_MS = 500;
const CARD_MS = 8000;

function element(parent, tag, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  parent.append(node);
  return node;
}

export function createRoamChase({ root, net, session, stops, camera, audio, quiet, openDetail, festive }) {
  const state = createChase(performance.now(), session);
  const locations = new Map(stops.map(stop => [stop.id, stop]));
  const effects = createChaseEffects();
  const base = new Vector3(), top = new Vector3(), relative = new Vector3();

  const bar = element(root, 'section', 'roam-chase-bar roam-glass');
  const summary = element(bar, 'strong');
  summary.setAttribute('aria-live', 'polite');
  const readout = element(bar, 'span', 'roam-chase-readout');
  const arrow = element(root, 'i', 'roam-chase-arrow');
  arrow.setAttribute('aria-hidden', 'true');
  const marker = element(root, 'i', 'roam-chase-marker');
  marker.setAttribute('aria-hidden', 'true');
  const notice = element(root, 'p', 'roam-chase-notice roam-glass');
  notice.setAttribute('role', 'status');

  const card = element(root, 'aside', 'roam-chase-card roam-glass');
  card.setAttribute('aria-live', 'polite');
  const title = element(card, 'p', 'roam-chase-kicker');
  const amount = element(card, 'strong', 'roam-chase-amount');
  const event = element(card, 'p', 'roam-chase-event');
  const age = element(card, 'p', 'roam-chase-age');
  const flow = element(card, 'p', 'roam-chase-flow');
  const stats = element(card, 'div', 'roam-chase-stats');
  const count = element(stats, 'span');
  const elapsed = element(stats, 'span');
  const inspect = element(card, 'button', 'roam-glass');
  inspect.type = 'button';
  inspect.onclick = () => {
    if (!story) return;
    const { entry } = story.target;
    openDetail(entry.place, close => renderChaseDetail(entry, net, close));
  };

  let result, story, cardAt = 0, storyPainted, markerArrow = false;
  let lastTarget, language, nextReadout = 0, nextAge = 0, soundPending = false;
  bar.hidden = arrow.hidden = marker.hidden = notice.hidden = card.hidden = true;

  function placeIndicator(target) {
    const { point: [x, z], y } = target.stop;
    const gift = Boolean(festive?.());
    marker.classList.toggle('xmas-chase-gift', gift);
    const width = innerWidth, height = innerHeight;
    const lowY = width <= 960 ? 113 : 70, highY = height - 100;
    const margin = 36;
    base.set(x, y + 4, z);
    top.set(x, gift ? y + 14 : target.top + 9, z).applyMatrix4(camera.matrixWorldInverse);
    relative.copy(base).applyMatrix4(camera.matrixWorldInverse);
    const behind = relative.z >= -camera.near;
    if (!behind && top.z >= -camera.near) {
      // 柱顶可能在跟车镜头的近裁面后方，先截取镜头前的光柱再投影。
      const clip = (-camera.near * 1.01 - relative.z) / (top.z - relative.z);
      top.lerpVectors(relative, top, clamp(clip, 0, 1));
    }
    base.copy(relative).applyMatrix4(camera.projectionMatrix);
    top.applyMatrix4(camera.projectionMatrix);

    // 当柱顶超出画面时，把菱形贴在可见光柱的上沿。
    const topUsable = top.z > -1 && top.z < 1;
    const upper = topUsable && top.y > base.y ? top : base;
    const bottom = topUsable && top.y < base.y ? top : base;
    const markerY = clamp((1 - upper.y) * height * .5 - 12, lowY, highY);
    const up = 1 - markerY * 2 / height;
    const along = upper.y > bottom.y ? clamp((upper.y - up) / (upper.y - bottom.y), 0, 1) : 0;
    const column = (upper.x + (bottom.x - upper.x) * along + 1) * width * .5;
    const visible = !behind && column >= margin && column <= width - margin &&
      (1 - bottom.y) * height * .5 >= lowY && (1 - upper.y) * height * .5 <= highY;

    markerArrow = !visible;
    marker.hidden = !visible;
    arrow.hidden = visible;
    if (visible) {
      marker.style.transform = `translate(${column.toFixed(1)}px, ${markerY.toFixed(1)}px) translate(-50%, -50%) rotate(${gift ? 0 : 45}deg)`;
      return;
    }
    const dx = behind ? (relative.x < 0 ? -1 : 1) * width : base.x * width * .5;
    const dy = behind ? 0 : -clamp(base.y * height * .5, -height, height);
    const center = (lowY + highY) * .5;
    const scale = Math.min((width * .5 - margin) / Math.abs(dx), (highY - center) / Math.abs(dy));
    const rotation = Math.atan2(dy, dx);
    arrow.style.transform = `translate(${(width * .5 + dx * scale).toFixed(1)}px, ${(center + dy * scale).toFixed(1)}px) translate(-50%, -50%) rotate(${rotation}rad)`;
  }

  function acceptResult(next, revealAt = next?.at) {
    if (!next || next.kind === 'cancelled') return;
    result = { ...next, revealAt };
    if (next.kind === 'hit') {
      story = result;
      cardAt = revealAt + (quiet() ? 0 : SLOW_MS);
      soundPending = true;
    }
  }

  function dismiss() {
    story = storyPainted = null;
    card.hidden = true;
  }

  function paintCard(now, languageChanged) {
    if (!story || now < cardAt) return;
    if (now >= cardAt + CARD_MS) { dismiss(); return; }
    const { entry } = story.target;
    if (storyPainted !== story || languageChanged) {
      const copy = chaseStory(entry, net);
      title.textContent = t('chaseStory') + ' · ' + copy.label;
      amount.textContent = copy.value || copy.line;
      event.textContent = copy.type;
      event.hidden = !copy.value;
      flow.textContent = copy.flow;
      flow.hidden = !copy.flow;
      count.textContent = t('chaseCount', { n: story.count });
      elapsed.textContent = t('chaseElapsed', { n: (story.elapsed / 1000).toLocaleString(lang(), { maximumFractionDigits: 1 }) });
      inspect.textContent = t('chaseOverview');
      card.toggleAttribute('data-quiet', quiet());
      card.hidden = false;
      storyPainted = story;
      nextAge = 0;
    }
    if (now >= nextAge) {
      age.textContent = chaseAge(entry.eventAt);
      nextAge = now + 1000;
    }
  }

  return {
    accepts(entry, now) { return locations.has(entry.place) && state.accepts(entry, now); },
    offer(entry, now, pose, landing) {
      const stop = locations.get(landing?.place);
      const sea = landing?.place === 'sea' ? { point: [landing.position[0], landing.position[2]], y: 0 } : null;
      const target = state.offer(stop ? { ...entry, place: stop.id } : entry,
        stop ?? sea ?? locations.get(entry.place), now, pose);
      if (target) {
        result = null;
        return { point: [...target.stop.point], y: target.stop.y, top: target.top };
      }
    },
    beginWarp(place, now) {
      dismiss();
      acceptResult(state.beginWarp(place, now));
    },
    arriveWarp(now, revealAt) { acceptResult(state.arriveWarp(now), revealAt); },
    toggle(now) { state.toggle(now); result = null; soundPending = false; dismiss(); },
    get enabled() { return state.enabled; },
    dismiss,
    frameScale(now) {
      if (quiet() || result?.kind !== 'hit' || now < result.revealAt) return 1;
      return .55 + .45 * MathUtils.smoothstep(now - result.revealAt, 0, SLOW_MS);
    },
    update(now, pose, flying, warping) {
      if (!warping) acceptResult(state.update(now, pose, flying));
      if (soundPending && result?.kind === 'hit' && now >= result.revealAt) {
        audio.chaseHit();
        soundPending = false;
      }
      if (result && now - result.revealAt >= (result.kind === 'hit' ? CHASE_BURST_MS : CHASE_FADE_MS + 1300)) result = null;
      const target = !warping && state.target;
      const languageChanged = language !== lang();
      bar.hidden = !target;
      if (target) {
        if (target !== lastTarget || languageChanged) {
          const copy = chaseStory(target.entry, net);
          summary.textContent = [t('chaseTitle'), copy.label, copy.line].join(' · ');
          nextReadout = 0;
        }
        if (now >= nextReadout) {
          const seconds = Math.max(0, Math.ceil((target.until - now) / 1000));
          const distance = Math.round(chaseDistance(pose, target.stop));
          readout.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')} · ${distance} m`;
          nextReadout = now + 100;
        }
        placeIndicator(target);
      } else arrow.hidden = marker.hidden = true;
      const expired = !warping && result?.kind === 'expired';
      if (expired && (notice.hidden || languageChanged)) notice.textContent = t('chaseExpired');
      notice.hidden = !expired;
      paintCard(now, languageChanged);
      language = lang();
      lastTarget = target;
    },
    paint(draw, now, view, options) {
      const seasonal = festive?.(), stop = state.target?.stop;
      seasonal?.chase(stop?.point, stop ? roadSurfaceHeight(stop) : 0);
      effects(draw, now, view, options, seasonal ? null : state.target, result);
    },
    snapshot(now) {
      const target = state.target;
      return { enabled: state.enabled, count: state.count, indicator: target && (markerArrow ? 'arrow' : 'marker'),
        target: target && { place: target.entry.place, tier: target.entry.tier, point: [...target.stop.point],
          y: target.stop.y, top: target.top, until: target.until },
        result: result && { kind: result.kind, age: now - result.revealAt }, card: !card.hidden };
    },
    cancel(now) { state.cancel(now); festive?.()?.chase(null); },
  };
}
