import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRewindRecorder } from '../src/world/rewind-recorder.js';

import * as model from '../src/world/city-weather-state.js';

const distribution = Array.from({ length: 101 }, (_, i) => i);
const input = rank => ({ rank: model.percentileRank(rank, distribution) });

test('天气按活动分位判定，临界点附近保留当前状态', () => {
  assert.equal(typeof model.decideWeather, 'function', '应提供共用天气判定');
  for (const [score, expected] of [[10, 'clear'], [50, 'wet'], [85, 'rain'], [99, 'storm']]) {
    assert.equal(model.decideWeather(input(score)), expected);
  }
  assert.equal(model.decideWeather(input(29), 'wet'), 'wet');
  assert.equal(model.decideWeather(input(76), 'wet'), 'wet');
  assert.equal(model.decideWeather(input(73), 'rain'), 'rain');
  assert.equal(model.decideWeather(input(96), 'rain'), 'storm');
  assert.equal(model.percentileRank(0, [0, 0, 0, 0]), .5);
});

test('自动天气至少停留 90 秒，30 秒平滑过渡', () => {
  const first = model.advanceWeather(null, 0, input(10));
  const waiting = model.advanceWeather(first, 89_999, input(85));
  assert.equal(waiting.state, 'clear');
  const raining = model.advanceWeather(waiting, 90_000, input(85));
  assert.equal(raining.state, 'rain');
  assert.equal(model.weatherStyle(raining, 90_000).rain, 0);
  assert.ok(model.weatherStyle(raining, 105_000).rain > 0);
  assert.equal(model.weatherStyle(raining, 120_000).rain, model.weatherStyle({ state: 'rain' }, 120_000).rain);
  assert.equal(model.advanceWeather(raining, 179_999, { disconnected: true }).state, 'rain');
});

test('近三分钟两次大事升级为雷雨，过期和未来的大事不计入', () => {
  const major = at => ({ at, entry: { tier: 'major' } });
  const medium = at => ({ at, entry: { tier: 'medium' } });
  const records = [major(1000), major(120_000), major(240_000), medium(170_000)];
  assert.equal(model.decideWeather({ ...input(20), majorCount: model.recentMajors(records, 180_000) }), 'storm');
  assert.equal(model.decideWeather({ ...input(50), majorCount: model.recentMajors(records, 181_001) }), 'wet');
  assert.equal(model.recentMajors([
    { at: 120_000, entry: { tier: 'major', ref: 'a' } },
    { at: 121_000, entry: { tier: 'major', ref: 'a' } },
  ], 122_000), 1);
});

test('出块异常或断线优先产生薄雾，恢复时使用较低门槛', () => {
  assert.equal(model.decideWeather({ ...input(99), blockSeconds: 2.5, normalBlockSeconds: .6 }), 'fog');
  assert.equal(model.decideWeather({ ...input(99), disconnected: true, majorCount: 2 }), 'fog');
  assert.equal(model.decideWeather({ ...input(50), blockSeconds: 1.1, normalBlockSeconds: .6 }, 'fog'), 'fog');
  assert.equal(model.decideWeather({ ...input(50), blockSeconds: .6, normalBlockSeconds: .6 }, 'fog'), 'wet');
  assert.equal(model.decideWeather({ ...input(50), blockSeconds: 3 }), 'fog');
});

test('回放根据记录的分钟活动和演出推演，向后拖动得到原来的天气', () => {
  const from = 3_600_000, to = from + 3_600_000;
  const recording = createRewindRecorder({ places: ['bridge'], openedAt: from, now: () => to });
  for (let i = 0; i < 60; i++) {
    recording.record(from + i * 60_000, 'bridge', i + 1);
  }
  const stormAt = from + 25 * 60_000;
  recording.addEntry(stormAt - 60_000, { tier: 'major' });
  recording.addEntry(stormAt, { tier: 'major' });
  const replay = model.createWeatherReplay(recording);
  const early = from + 8 * 60_000;
  assert.equal(replay(early).state, 'clear');
  assert.equal(replay(stormAt).state, 'storm');
  assert.equal(replay(early).state, 'clear');
  assert.notEqual(replay(early + 60_000).state, replay(to - 1000).state);
});

test('回放到大幅活动前，此分钟稍后的数据不会提前改变天气', () => {
  const from = 3_600_000, to = from + 3_600_000;
  const recording = createRewindRecorder({ places: ['bridge'], openedAt: from, now: () => to });
  for (let i = 0; i < 60; i++) recording.record(from + i * 60_000, 'bridge', 10);
  const minute = from + 10 * 60_000;
  recording.record(minute + 55_000, 'bridge', 1000);
  const replay = model.createWeatherReplay(recording);
  assert.equal(replay(minute).state, 'wet');
  assert.equal(replay(minute + 55_000).state, 'storm');
});

test('挂钟回拨到开城前，天气回放仍能从当前时间播种', () => {
  const openedAt = Date.parse('2026-12-15T05:10:00Z');
  let wall = openedAt;
  const recording = createRewindRecorder({ places: ['bazaar'], openedAt, now: () => wall });
  wall = Date.parse('2026-12-06T20:21:00Z');
  const replay = model.createWeatherReplay(recording);
  assert.equal(replay(wall).since, wall);
  assert.equal(replay(wall).state, 'wet');
});

test('降级参数关闭低画质雨粒子和动态偏好下的雨丝与闪电', () => {
  const state = { state: 'storm' };
  const full = model.weatherStyle(state, 0);
  assert.ok(full.rain > 0 && full.lightning && full.ripples > 0);
  const low = model.weatherStyle(state, 0, { low: true });
  assert.equal(low.rain, 0);
  assert.equal(low.fog, 0);
  assert.equal(low.lightning, false);
  assert.ok(low.wetness > 0 && low.sky < 0);
  const reduced = model.weatherStyle(state, 0, { reduced: true });
  assert.equal(reduced.rain + reduced.ripples, 0);
  assert.ok(reduced.fog > full.fog);
  assert.equal(reduced.lightning, false);
});

test('雷雨增强近镜头雨丝风斜和湿路反光，薄雾支持静态雾带', () => {
  const rain = model.weatherStyle({ state: 'rain' }, 0);
  const storm = model.weatherStyle({ state: 'storm' }, 0);
  const fog = model.weatherStyle({ state: 'fog' }, 0);
  assert.ok(storm.rain > rain.rain && storm.wind > rain.wind && rain.wind > 0);
  assert.ok(rain.wetness >= .85 && storm.wetness > rain.wetness);
  assert.ok(rain.ripples > 0 && storm.ripples > rain.ripples);
  assert.ok(fog.mist > storm.mist && fog.mist >= .8);
  assert.equal(model.weatherStyle({ state: 'fog' }, 0, { low: true }).mist, 0);
  const staticRain = model.weatherStyle({ state: 'rain' }, 0, { reduced: true });
  assert.ok(staticRain.mist > rain.mist);
  assert.equal(staticRain.rain + staticRain.wind + staticRain.ripples, 0);
  assert.equal(staticRain.lightning, false);
  assert.equal(model.weatherStyle({ state: 'fog' }, 0, { enabled: false }).mist, 0);
});

test('闪电随机落在上方中段，避开工具栏与播报条', () => {
  assert.equal(typeof model.lightningPoint, 'function');
  const hud = [{ left: 520, right: 915, top: 22, bottom: 60 }, { left: 1035, right: 1420, top: 18, bottom: 51 }];
  const samples = [.5, .3, 0, .4];
  const left = model.lightningPoint(1440, 900, hud, () => samples.shift() ?? 0);
  const right = model.lightningPoint(1440, 900, hud, () => .89);
  assert.ok(left.x >= .28 && left.x < .35 && left.y < .12);
  assert.ok(right.x > .62 && right.x <= .72 && right.y < .12);
  assert.equal(model.lightningPoint(1440, 900, [{ left: 0, right: 1440, top: 0, bottom: 160 }], () => .5), null);
});

test('关闭天气恢复基础参数并保存偏好', () => {
  const values = new Map();
  const storage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) };
  const preference = model.weatherPreference(() => storage);
  assert.equal(preference.enabled, true);
  preference.toggle();
  assert.equal(model.weatherPreference(() => storage).enabled, false);
  const off = model.weatherStyle({ state: 'storm' }, 0, { enabled: preference.enabled });
  assert.equal(off.rain + off.fog + off.wetness + off.sky + off.ripples, 0);
  assert.equal(off.lightning, false);
  preference.toggle();
  assert.equal(model.weatherPreference(() => storage).enabled, true);
  assert.equal(model.weatherPreference(() => { throw new Error('禁止存储'); }).toggle(), false);
});
