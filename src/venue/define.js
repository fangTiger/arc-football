import { bus } from '../bus.js';
import { t } from '../world/i18n-city.js';
import { pickNet } from '../config.js';
import { backfill as readBackfill } from './backfill.js';
import { createPeriod } from './period.js';
import { openVenueReport } from './report-card.js';
import { runRules } from './rules.js';
import { createVenueHud } from './hud/index.js';
import './venue.css';

// 工厂在路由请求时才加载室内。宿主可同步挂载已准备好的场景。
export function defineVenue({ id, load, rules, period, backfill, hud, sign }) {
  return async function createVenue() {
    const { createInterior } = await load();
    let engine, interior, panel, overlay, handlers, display, closeReport;
    let state = rules?.initialState;
    const cycle = period && createPeriod({
      snapshot: bounds => interior?.snapshot?.(bounds, state),
      ...period,
    });
    let actions = [], appliedBackfill = false;

    function paintHud() {
      if (!display) return;
      const data = { state, actions, period: cycle?.current };
      display.update({ title: t('cityPlace_' + id), actions, ...hud(data) });
    }

    function roll(now) {
      const snapshot = cycle?.roll(now);
      if (snapshot) {
        interior.roll?.(snapshot);
        paintHud();
      }
    }

    function apply(events, now) {
      if (!rules || !handlers) return;
      roll(now);
      const result = runRules(rules.reduce, state, { events, now });
      state = result.state;
      actions = result.actions;
      interior.apply?.(actions, state);
      paintHud();
    }

    function localize() {
      overlay.querySelector('button').textContent = t('cityExitVenue');
      if (sign) {
        const labels = [t('cityConstruction'), t('cityPlace_' + id), t(sign.dataKey), t('venueOpens', { n: sign.phase })];
        [...panel.children].forEach((node, i) => { node.textContent = labels[i]; });
      }
      interior.localize?.();
      paintHud();
    }

    const venue = {
      id,
      get scene() { return interior?.scene; },
      get camera() { return interior?.camera; },
      get grade() { return interior?.grade; },
      mount(ctx) {
        engine = ctx.engine;
        function showReport(report) {
          closeReport?.();
          closeReport = openVenueReport(report, { id });
        }
        interior = createInterior({ id, sign, engine, showReport });
        overlay = document.createElement('section');
        overlay.className = 'venue-shell';
        panel = document.createElement('div');
        panel.className = engine.webgl ? 'venue-sign-text' : 'venue-sign-fallback';
        if (sign) for (const tag of ['small', 'h1', 'p', 'p']) panel.append(document.createElement(tag));
        const back = document.createElement('button');
        back.type = 'button';
        overlay.append(back, panel);
        // hud 从规则状态生成通用组件所需的展示数据。
        if (hud) {
          display = createVenueHud({ net: pickNet(location.search) });
          overlay.append(display.root);
        }
        document.body.append(overlay);
        venue.resume(ctx);
      },
      resume(ctx) {
        handlers = new AbortController();
        const exit = () => ctx.go('map', { focus: id });
        overlay.querySelector('button').onclick = exit;
        addEventListener('keydown', e => {
          if (e.key !== 'Escape' || e.defaultPrevented) return;
          if (document.querySelector('#report[data-venue-report]:not([hidden])')) closeReport?.();
          else if (!display?.close?.()) exit();
        }, { signal: handlers.signal });
        overlay.hidden = false;
        document.body.classList.add('venue-active');
        if (interior.grade) engine.setGrade(interior.grade);
        localize();
        const unsubscribe = bus.on('lang', localize);
        handlers.signal.addEventListener('abort', unsubscribe, { once: true });
        if (rules) {
          const unsubscribeEvents = bus.on('city:events', ({ raw, compound }) => apply([...raw, ...compound], Date.now()));
          handlers.signal.addEventListener('abort', unsubscribeEvents, { once: true });
        }
        if (backfill && rules && !appliedBackfill) {
          const signal = handlers.signal;
          void readBackfill({ ...backfill, id }).then(({ logs }) => {
            if (signal.aborted || appliedBackfill) return;
            apply(logs, Date.now());
            appliedBackfill = true;
          }).catch(error => console.warn('场所回填失败：', error));
        }
      },
      suspend() {
        handlers?.abort();
        handlers = null;
        closeReport?.();
        overlay.hidden = true;
        document.body.classList.remove('venue-active');
        interior.suspend?.();
      },
      dispose() {
        display?.dispose?.();
        interior.dispose();
        overlay.remove();
        interior = panel = overlay = display = null;
      },
      update(dt, now) {
        if (cycle) roll();

        interior.update?.(dt, now);
      },
      stats: () => ({ period: cycle?.current, state, actions }),
    };
    return venue;
  };
}
