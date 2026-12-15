import { bus as events } from '../bus.js';

// 用同一个 WebAudio 上下文混合球场、城市、造币厂、跨链桥和灯塔的声音。
// 背景音乐：site.json 的 bgm（用户自备）> 内置公有领域球场经典歌单 > 合成音乐
const PREF_SOUND = 'arc-sound', PREF_MUSIC = 'arc-music';
// 偏好只在当前标签页内保留：每次新访问都从声音、音乐开启开始（浏览器仍要等首次点击或按键才出声）。
const readPref = (k, d) => { try { const v = sessionStorage.getItem(k); return v == null ? d : v === '1'; } catch { return d; } };
const writePref = (k, v) => { try { sessionStorage.setItem(k, v ? '1' : '0'); } catch { /* 隐私模式忽略 */ } };
const midi = (n) => 440 * 2 ** ((n - 69) / 12);
const PLACE_FADE = .6;
const STADIUM_BGM_LEVEL = .55;
const places = ['stadium', 'map', 'mint', 'bridge', 'lighthouse', 'vending', 'fx', 'vault', 'bazaar', 'keys', 'gold', 'apartments', 'post', 'arcade', 'dock', 'exchange', 'newsstand', 'gallery', 'agents', 'council', 'lending'];
const cityLevel = id => id === 'cinema' ? .28 : Number(id === 'map');
const placeLevels = id => places.map(place => place === 'map' ? cityLevel(id) : Number(id === place));

export function createAudio({ onChange, bgmSrc = '', place = 'stadium' } = {}) {
  let ctx = null, master, comp, analyser, sfx, bgm, crowd, revIn, noiseBuf, pinkBuf, cityOutput, reverbImpulse;
  let stadiumMix, cityMix, cityGate, citySource, mintMix, mintBed, bridgeMix, bridgeTraffic, lighthouseMix, lensMotor, vendingMix, neon, fxMix, fxBed, vaultMix, bazaarMix, keysMix, goldMix, apartmentsMix, apartmentStreet, marketCrowd, postMix, postBed, arcadeMix, arcadeBed, dockMix, dockBed, exchangeMix, newsstandMix, galleryMix, agentsMix, councilMix, lendingMix, blend;
  let soundPref = readPref(PREF_SOUND, true), musicPref = readPref(PREF_MUSIC, true);
  let screening = false;
  let running = false, bgmMode = null, fileEl = null, timer = 0, pauseMusic, choosingMusic = false;
  let excite = 0, crowdGain = null, crowdFilter = null, lastCrowd = -1;
  let lastGavel = -Infinity, lastLending = -Infinity;
  const venueBeds = new Map(), tradeBeeps = [];
  const cityMusicListeners = new Set();
  const musicRoom = () => place === 'xmas-house' ? 'house' : 'map';
  const canPlayCityMusic = () => running && soundPref && musicPref && !screening
    && (place === 'map' || place === 'xmas-house') && !document.hidden && ctx?.state === 'running';
  const notifyCityMusic = () => {
    for (const listener of cityMusicListeners) listener(canPlayCityMusic(), musicRoom());
  };
  const notify = () => { onChange?.(api.state()); notifyCityMusic(); };

  // ---------- 信号链 ----------
  function noise(sec, pink) {
    const len = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (!pink) { d[i] = w; continue; }
      b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913;
      d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.18;
    }
    return b;
  }
  /** 体育场混响：立体声指数衰减噪声脉冲，带 25ms 预延迟 */
  function impulse(sec = 2.6) {
    const rate = ctx.sampleRate, len = Math.floor(rate * sec), b = ctx.createBuffer(2, len, rate), pre = Math.floor(rate * 0.025);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = pre; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - (i - pre) / (len - pre), 3.2); }
    return b;
  }
  function bus(gain, send) {
    const g = ctx.createGain(); g.gain.value = gain; g.connect(stadiumMix);
    const s = ctx.createGain(); s.gain.value = send; g.connect(s); s.connect(revIn);
    return g;
  }
  // 使用同一混响脉冲与返回电平，每个场景可单独停止尾音。
  function roomReverb(destination) {
    const input = ctx.createConvolver();
    input.buffer = reverbImpulse;
    const wet = ctx.createGain();
    wet.gain.value = .42;
    input.connect(wet);
    wet.connect(destination);
    return { input, disconnect() { input.disconnect(); wet.disconnect(); } };
  }
  function build() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (cityMusicListeners.size) ctx.addEventListener('statechange', notifyCityMusic);
    comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; comp.attack.value = 0.006; comp.release.value = 0.25;
    master = ctx.createGain(); master.gain.value = 0.0001;
    analyser = ctx.createAnalyser(); analyser.fftSize = 1024;
    master.connect(comp); comp.connect(analyser); analyser.connect(ctx.destination);
    stadiumMix = ctx.createGain(); stadiumMix.gain.value = Number(place === 'stadium'); stadiumMix.connect(master);
    cityMix = ctx.createGain(); cityMix.gain.value = cityLevel(place);
    cityGate = ctx.createGain(); cityGate.gain.value = cityBedEnabled();
    cityMix.connect(cityGate); cityGate.connect(master);
    cityOutput = { context: ctx, destination: cityMix };
    mintMix = ctx.createGain(); mintMix.gain.value = Number(place === 'mint'); mintMix.connect(master);
    bridgeMix = ctx.createGain(); bridgeMix.gain.value = Number(place === 'bridge'); bridgeMix.connect(master);
    lighthouseMix = ctx.createGain(); lighthouseMix.gain.value = Number(place === 'lighthouse'); lighthouseMix.connect(master);
    vendingMix = ctx.createGain(); vendingMix.gain.value = Number(place === 'vending'); vendingMix.connect(master);
    fxMix = ctx.createGain(); fxMix.gain.value = Number(place === 'fx'); fxMix.connect(master);
    vaultMix = ctx.createGain(); vaultMix.gain.value = Number(place === 'vault'); vaultMix.connect(master);
    bazaarMix = ctx.createGain(); bazaarMix.gain.value = Number(place === 'bazaar'); bazaarMix.connect(master);
    keysMix = ctx.createGain(); keysMix.gain.value = Number(place === 'keys'); keysMix.connect(master);
    goldMix = ctx.createGain(); goldMix.gain.value = Number(place === 'gold'); goldMix.connect(master);
    apartmentsMix = ctx.createGain(); apartmentsMix.gain.value = Number(place === 'apartments'); apartmentsMix.connect(master);
    postMix = ctx.createGain(); postMix.gain.value = Number(place === 'post'); postMix.connect(master);
    arcadeMix = ctx.createGain(); arcadeMix.gain.value = Number(place === 'arcade'); arcadeMix.connect(master);
    exchangeMix = ctx.createGain(); exchangeMix.gain.value = Number(place === 'exchange'); exchangeMix.connect(master);
    lendingMix = ctx.createGain(); lendingMix.gain.value = Number(place === 'lending'); lendingMix.connect(master);
    councilMix = ctx.createGain(); councilMix.gain.value = Number(place === 'council'); councilMix.connect(master);
    agentsMix = ctx.createGain(); agentsMix.gain.value = Number(place === 'agents'); agentsMix.connect(master);
    galleryMix = ctx.createGain(); galleryMix.gain.value = Number(place === 'gallery'); galleryMix.connect(master);
    newsstandMix = ctx.createGain(); newsstandMix.gain.value = Number(place === 'newsstand'); newsstandMix.connect(master);
    dockMix = ctx.createGain(); dockMix.gain.value = Number(place === 'dock'); dockMix.connect(master);
    reverbImpulse = impulse(); revIn = ctx.createGain(); revIn.connect(roomReverb(stadiumMix).input);
    sfx = bus(0.9, 0.35); bgm = bus(musicPref ? STADIUM_BGM_LEVEL : 0.0001, 0.22); crowd = bus(0.75, 0.55);
    noiseBuf = noise(2, false); pinkBuf = noise(4, true);
    buildCrowd();
    if (cityLevel(place)) buildCity();
    if (place === 'mint') buildMintBed();
    if (place === 'bridge') buildBridgeBed();
    if (place === 'dock') dockBed = buildBridgeBed(dockMix);
    if (place === 'lighthouse') buildLensMotor();
    if (place === 'vending') buildNeon();
    if (place === 'fx') buildFxBed();
    if (place === 'bazaar') buildMarketCrowd();
    if (place === 'apartments') buildApartmentStreet();
    if (place === 'post') buildPostBed();
    if (place === 'arcade') buildArcadeBed();
  }

  // 夜风和远处车流共用噪声缓冲区，以不同频段和速度缓慢起伏。
  function buildCity() {
    citySource = ctx.createBufferSource(); citySource.buffer = pinkBuf; citySource.loop = true;
    for (const [type, frequency, level, rate] of [['bandpass', 530, .2, .19], ['lowpass', 150, .25, .09]]) {
      const filter = ctx.createBiquadFilter(); filter.type = type; filter.frequency.value = frequency; filter.Q.value = .65;
      const bed = ctx.createGain(); bed.gain.value = level;
      const lfo = ctx.createOscillator(), depth = ctx.createGain();
      lfo.frequency.value = rate; depth.gain.value = level * .42;
      lfo.connect(depth); depth.connect(bed.gain); lfo.start();
      citySource.connect(filter); filter.connect(bed); bed.connect(cityMix);
    }
    citySource.start();
  }

  function buildMintBed() {
    mintBed = ctx.createGain(); mintBed.gain.value = .058; mintBed.connect(mintMix);
    for (const [frequency, level] of [[49.7, 1], [52.4, .52], [100, .19]]) {
      const motor = ctx.createOscillator(), gain = ctx.createGain();
      motor.frequency.value = frequency;
      gain.gain.value = level;
      motor.connect(gain); gain.connect(mintBed); motor.start();
    }
  }

  events.on('mint:sound', kind => {
    if (place !== 'mint' || !running || ctx.state !== 'running') return;
    const t = ctx.currentTime, out = mintMix;
    if (kind === 'press') {
      tone(t, { f: 136, f2: 38, peak: .43, d: .26, out });
      tone(t + .035, { f: 1620, f2: 1400, peak: .12, d: .46, out });
      noiseHit(t, { f: 2500, q: 1.4, peak: .12, d: .08, out });
    } else if (kind === 'furnace') {
      noiseHit(t, { f: 370, f2: 990, q: .8, peak: .24, a: .14, d: 1.6, out });
    } else if (kind === 'shift') {
      tone(t, { type: 'triangle', f: 330, f2: 292, peak: .20, a: .12, d: 1.5, out });
      tone(t, { type: 'triangle', f: 486, f2: 440, peak: .09, a: .15, d: 1.2, out });
      noiseHit(t, { f: 850, q: 1.1, peak: .13, a: .1, d: 1.8, out });
    }
  });

  function buildBridgeBed(mix = bridgeMix) {
    const source = ctx.createBufferSource();
    source.buffer = pinkBuf;
    source.loop = true;
    for (const [type, frequency, level] of [['lowpass', 166, .035], ['bandpass', 730, .16]]) {
      const filter = ctx.createBiquadFilter(), gain = ctx.createGain();
      filter.type = type;
      filter.frequency.value = frequency;
      filter.Q.value = .58;
      gain.gain.value = level;
      source.connect(filter); filter.connect(gain); gain.connect(mix);
      if (mix === bridgeMix && type === 'lowpass') bridgeTraffic = gain;
    }
    source.start();
    return source;
  }

  events.on('bridge:sound', ({ kind, amount, count }) => {
    if (!bridgeTraffic || place !== 'bridge') return;
    const t = ctx.currentTime, out = bridgeMix;
    if (kind === 'traffic') {
      bridgeTraffic.gain.setTargetAtTime(.035 + .045 * Math.sqrt(count), t, .35);
    } else if (running && ctx.state === 'running') {
      if (kind === 'gate') tone(t, { f: 1140, peak: .065, d: .092, out });
      else tone(t, { type: 'triangle', f: 160 + 37 * Math.log10(Math.max(1, amount)), peak: .09, a: .05, d: .32, out });
    }
  });

  function buildLensMotor() {
    lensMotor = ctx.createOscillator();
    lensMotor.type = 'triangle';
    lensMotor.frequency.value = 44;
    const level = ctx.createGain(), flutter = ctx.createOscillator(), depth = ctx.createGain();
    level.gain.value = .037;
    flutter.frequency.value = 2.8;
    depth.gain.value = .014;
    flutter.connect(depth); depth.connect(level.gain);
    lensMotor.connect(level); level.connect(lighthouseMix);
    flutter.start(); lensMotor.start();
  }

  events.on('lighthouse:sound', tier => {
    if (place !== 'lighthouse' || !running || ctx.state !== 'running') return;
    const root = { blue: 146, white: 98, gold: 65 }[tier];
    const t = ctx.currentTime;
    tone(t, { type: 'triangle', f: root, f2: root * .94, lp: 720, peak: .13, a: .22, d: 1.5, out: lighthouseMix });
    tone(t, { f: root * 2.01, peak: .045, a: .28, d: 1.4, out: lighthouseMix });
  });

  function buildNeon() {
    neon = ctx.createOscillator();
    neon.type = 'triangle';
    neon.frequency.value = 104;
    const level = ctx.createGain();
    level.gain.value = .028;
    neon.connect(level); level.connect(vendingMix); neon.start();
  }

  events.on('vending:sound', kind => {
    if (place !== 'vending' || !running || ctx.state !== 'running') return;
    const t = ctx.currentTime, out = vendingMix;
    if (kind === 'coin') {
      tone(t, { f: 2410, peak: .09, d: .18, out });
      tone(t + .033, { f: 3500, peak: .047, d: .13, out });
    } else {
      tone(t, { type: 'triangle', f: 133, f2: 57, peak: .19, d: .18, out });
      noiseHit(t + .012, { f: 780, peak: .065, d: .09, out });
    }
  });

  function buildFxBed() {
    fxBed = ctx.createBufferSource(); fxBed.buffer = pinkBuf; fxBed.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.value = 380; filter.Q.value = .52;
    const level = ctx.createGain(); level.gain.value = .16;
    fxBed.connect(filter); filter.connect(level); level.connect(fxMix); fxBed.start();
  }

  events.on('fx:sound', kind => {
    if (place !== 'fx' || !running || ctx.state !== 'running') return;
    const at = ctx.currentTime, out = fxMix;
    if (kind === 'crane') {
      tone(at, { f: 620, peak: .075, d: .12, out: dockMix });
      noiseHit(at + .08, { f: 1200, q: 1.3, peak: .07, d: .22, out: dockMix });
    }
    if (kind === 'flip') noiseHit(at, { f: 1750, q: 1.4, peak: .14, a: .003, d: .065, out });
    else if (kind === 'settle') {
      tone(at, { f: 880, peak: .14, d: .68, out });
      tone(at + .036, { f: 1320, peak: .065, d: .49, out });
    }
  });

  events.on('vault:sound', ({ name, synth }) => {
    if (place === 'vault' && running && ctx.state === 'running') synth(name, ctx.currentTime, vaultMix, tone, noiseHit);
  });

  function buildMarketCrowd() {
    marketCrowd = ctx.createGain();
    marketCrowd.gain.value = .035;
    marketCrowd.connect(bazaarMix);
    const source = ctx.createBufferSource();
    source.buffer = pinkBuf;
    source.loop = true;
    for (const [frequency, rate] of [[460, .24], [860, .38], [1500, .17]]) {
      const filter = ctx.createBiquadFilter(), volume = ctx.createGain(), lfo = ctx.createOscillator();
      filter.type = 'bandpass';
      filter.frequency.value = frequency;
      volume.gain.value = .34;
      const depth = ctx.createGain();
      depth.gain.value = .19;
      lfo.frequency.value = rate;
      source.connect(filter); filter.connect(volume); volume.connect(marketCrowd);
      lfo.connect(depth); depth.connect(volume.gain); lfo.start();
    }
    source.start();
  }

  function buildApartmentStreet() {
    apartmentStreet = ctx.createBufferSource();
    apartmentStreet.buffer = pinkBuf;
    apartmentStreet.loop = true;
    const filter = ctx.createBiquadFilter(), level = ctx.createGain();
    filter.type = 'lowpass';
    filter.frequency.value = 195;
    level.gain.value = .38;
    apartmentStreet.connect(filter); filter.connect(level); level.connect(apartmentsMix);
    apartmentStreet.start();
  }

  events.on('market:sound', ({ place: id, kind, heat, direction }) => {
    if (place !== id || !ctx) return;
    const at = ctx.currentTime;
    if (kind === 'crowd') marketCrowd?.gain.setTargetAtTime(.035 + .033 * Math.log2(1 + heat), at, .32);
    if (!running || ctx.state !== 'running') return;
    if (kind === 'crane') {
      tone(at, { f: 620, peak: .075, d: .12, out: dockMix });
      noiseHit(at + .08, { f: 1200, q: 1.3, peak: .07, d: .22, out: dockMix });
    }
    if (kind === 'paper' && id === 'newsstand') noiseHit(at, { f: 1850, q: .9, peak: .085, d: .16, out: newsstandMix });
    if (id === 'lending' && ['lendingCash', 'lendingAlarm'].includes(kind) && at - lastLending >= .32) {
      lastLending = at;
      if (kind === 'lendingAlarm') tone(at, { f: 330, peak: .063, d: .23, out: lendingMix });
      else {
        noiseHit(at, { f: 1680, q: 1.5, peak: .058, a: .002, d: .085, out: lendingMix });
        noiseHit(at + .052, { f: 920, q: 1.2, peak: .024, a: .003, d: .12, out: lendingMix });
      }
    }
    if (kind === 'councilGavel' && id === 'council' && at - lastGavel >= 1) {
      lastGavel = at;
      noiseHit(at, { f: 820, f2: 315, q: 1.9, peak: .086, a: .002, d: .12, out: councilMix });
      noiseHit(at + .065, { f: 360, q: 1.25, peak: .016, d: .24, out: councilMix });
    }
    if (kind === 'agentsCall' && id === 'agents') {
      tone(at, { f: 784, peak: .082, d: .32, out: agentsMix });
      tone(at + .16, { f: 587, peak: .070, d: .42, out: agentsMix });
    }
    if (kind === 'galleryHang' && id === 'gallery') {
      noiseHit(at, { f: 890, f2: 290, q: 1.6, peak: .075, a: .002, d: .13, out: galleryMix });
      noiseHit(at + .046, { f: 640, q: 1.5, peak: .012, d: .19, out: galleryMix });
    }
    if (kind === 'exchangeBell') {
      // 12-09 实测开市钟峰值约 -11.6 dBFS，高于所有旧场所提示音（最响约 -13 dBFS），整体压低约 3 dB。
      tone(at, { f: 466, peak: .112, d: 1.45, out: exchangeMix });
      tone(at + .02, { f: 933, peak: .067, d: 1.03, out: exchangeMix });
      tone(at + .025, { f: 1522, peak: .03, d: .62, out: exchangeMix });
    }
    if (kind === 'exchangeTrade') {
      // 保留最近两次实际发声的时间，限制任意一秒内的提示数量。
      if (tradeBeeps.length === 2) {
        if (at - tradeBeeps[0] < 1) return;
        tradeBeeps.shift();
      }
      tradeBeeps.push(at);
      tone(at, { f: direction === 'buy' ? 980 : direction === 'sell' ? 820 : 900, peak: .023, d: .05, out: exchangeMix });
    }
    if (kind === 'exchangeBlock') {
      tone(at, { f: 660, peak: .054, d: .14, out: exchangeMix });
      tone(at + .085, { f: 990, peak: .048, d: .22, out: exchangeMix });
    }
    if (kind === 'flip') noiseHit(at, { f: 2400, q: 1.45, peak: .13, d: .085, out: goldMix });
    if (kind === 'switch') noiseHit(at, { f: 3050, q: 1.2, peak: .12, d: .065, out: apartmentsMix });
    if (kind === 'furnace') noiseHit(at, { f: 330, f2: 864, a: .14, peak: .23, d: 1.42, out: goldMix });
    if (kind === 'metal') {
      tone(at, { f: 1280, peak: .14, d: .46, out: goldMix });
      tone(at + .036, { f: 2130, peak: .062, d: .26, out: goldMix });
    }
    if (kind === 'spark') noiseHit(at, { f: 2200, f2: 650, peak: .12, d: .12, out: bazaarMix });
    if (kind === 'grind') noiseHit(at, { f: 1380, f2: 640, peak: .15, a: .055, d: .67, out: keysMix });
    if (kind === 'chime') {
      tone(at, { f: 1640, peak: .13, d: .36, out: keysMix });
      tone(at + .037, { f: 2590, peak: .08, d: .26, out: keysMix });
    }
  });

  function buildVenueBed(id, mix) {
    const hall = id === 'exchange', gallery = id === 'gallery', agents = id === 'agents';
    const council = id === 'council', lending = id === 'lending';
    const source = ctx.createBufferSource();
    source.buffer = pinkBuf;
    source.loop = true;
    const lfo = ctx.createOscillator(), depth = ctx.createGain();
    lfo.frequency.value = hall ? .17 : .09;
    depth.gain.value = hall ? .065 : gallery ? .014 : lending ? .018 : .072;
    lfo.connect(depth);
    const nodes = [source, lfo, depth];
    // 画廊的通风低噪叠着空室的窄频混响底声。
    const bands = lending ? [['bandpass', 344, .070, true], ['bandpass', 685, .026], ['lowpass', 116, .053]] : council ? [['lowpass', 106, .21, true], ['bandpass', 236, .045]] : agents ? [['bandpass', 440, .11, true], ['bandpass', 760, .053], ['lowpass', 135, .088]] : hall ? [['bandpass', 540, .18, true], ['lowpass', 105, .055]] : gallery ? [['lowpass', 132, .085], ['bandpass', 430, .045, true]] : [['lowpass', 170, .17, true]];
    for (const [type, frequency, volume, modulated] of bands) {
      const filter = ctx.createBiquadFilter(), level = ctx.createGain();
      filter.type = type; filter.frequency.value = frequency; filter.Q.value = .65;
      level.gain.value = volume;
      source.connect(filter); filter.connect(level); level.connect(mix);
      if (modulated) depth.connect(level.gain);
      nodes.push(filter, level);
    }
    lfo.start(); source.start();

    let playing = false, randomTimer, fadeTimer;
    function schedule() {
      randomTimer = setTimeout(() => {
        if (ctx.state === 'running') {
          const at = ctx.currentTime;
          if (hall) noiseHit(at, { f: 2600 + Math.random() * 1200, q: 1.7, peak: .034, a: .002, d: .027, out: mix });
          else if (Math.random() < .5) {
            noiseHit(at, { f: 260, f2: 135, peak: .055, d: .11, out: mix });
            noiseHit(at + .28, { f: 240, f2: 120, peak: .036, d: .11, out: mix });
          } else noiseHit(at, { f: 3100, f2: 1300, q: .7, peak: .043, a: .05, d: .28, out: mix });
        }
        schedule();
      }, hall ? 1400 + Math.random() * 3400 : 3600 + Math.random() * 6200);
    }
    return active => {
      if (playing === active) return;
      playing = active;
      if (active) {
        clearTimeout(fadeTimer);
        if (!gallery && !agents && !council && !lending) schedule();
      } else {
        clearTimeout(randomTimer);
        const stop = () => {
          source.stop(); lfo.stop();
          nodes.forEach(node => node.disconnect());
          venueBeds.delete(id);
        };
        // 借贷行、事务所和议事厅离场即停，其余场所随混音淡出。
        if (agents || council || lending) stop();
        else fadeTimer = setTimeout(stop, PLACE_FADE * 1000);
      }
    };
  }

  function syncVenueBeds() {
    if (running && !venueBeds.has(place)) {
      const mix = { exchange: exchangeMix, newsstand: newsstandMix, gallery: galleryMix, agents: agentsMix, council: councilMix, lending: lendingMix }[place];
      if (mix) venueBeds.set(place, buildVenueBed(place, mix));
    }
    for (const [id, bed] of venueBeds) bed(running && place === id);
  }

  function startBed(source, mix, filters = []) {
    const output = ctx.createGain();
    const nodes = [source, output];
    output.connect(mix);
    if (!filters.length) source.connect(output);
    for (const [type, frequency, volume] of filters) {
      const filter = ctx.createBiquadFilter(), level = ctx.createGain();
      filter.type = type; filter.frequency.value = frequency; filter.Q.value = .58;
      level.gain.value = volume;
      source.connect(filter); filter.connect(level); level.connect(output);
      nodes.push(filter, level);
    }
    source.loop = true;
    source.start();
    return () => {
      const now = ctx.currentTime;
      output.gain.setValueAtTime(1, now);
      output.gain.linearRampToValueAtTime(0, now + PLACE_FADE);
      source.onended = () => {
        source.onended = null;
        nodes.forEach(node => node.disconnect());
      };
      source.stop(now + PLACE_FADE);
    };
  }

  // 木柜与布面吸收高频，底噪保留通风和远处的街声。
  function buildPostBed() {
    const source = ctx.createBufferSource();
    source.buffer = pinkBuf;
    postBed = startBed(source, postMix, [['lowpass', 185, .21], ['bandpass', 680, .072]]);
  }

  events.on('post:sound', kind => {
    if (place !== 'post' || !running || ctx.state !== 'running') return;
    const at = ctx.currentTime, out = postMix;
    if (kind === 'stamp') {
      tone(at, { f: 142, f2: 49, peak: .36, d: .19, out });
      noiseHit(at, { f: 910, f2: 480, q: 1.3, peak: .19, d: .09, out });
    }
    if (kind === 'slide') noiseHit(at, { f: 3300, f2: 1100, q: .82, a: .022, peak: .13, d: .24, out });
    if (kind === 'bag') {
      tone(at, { f: 88, f2: 33, peak: .21, d: .27, out });
      noiseHit(at, { f: 330, f2: 175, q: .72, peak: .21, d: .22, out });
    }
  });

  function buildArcadeBed() {
    // 方波短音和门控噪声组成低音量循环。
    const source = ctx.createBufferSource();
    source.buffer = ctx.createBuffer(1, 8000, 8000);
    const data = source.buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = .016 * (i % 2000 < 540 && (i >> 5 & 1))
      + .013 * (Math.random() - .5);
    arcadeBed = startBed(source, arcadeMix);
  }

  events.on('arcade:coin', () => {
    if (place === 'arcade' && running) tone(ctx.currentTime, { f: 988, f2: 1568, type: 'square', peak: .045, d: .16, out: arcadeMix });
  });

  function setPlace(id) {
    const next = places.includes(id) || id === 'cinema' || id === 'xmas-house' ? id : 'interior';
    if (place === next) return;
    const previous = place;
    place = next;
    if (ctx) {
      if (cityLevel(place) && !citySource) buildCity();
      if (place === 'mint' && !mintBed) buildMintBed();
      if (place === 'bridge' && !bridgeTraffic) buildBridgeBed();
      if (place === 'dock' && !dockBed) dockBed = buildBridgeBed(dockMix);
      if (place === 'lighthouse' && !lensMotor) buildLensMotor();
      if (place === 'vending' && !neon) buildNeon();
      if (place === 'fx' && !fxBed) buildFxBed();
      if (place === 'bazaar' && !marketCrowd) buildMarketCrowd();
      if (place === 'apartments' && !apartmentStreet) buildApartmentStreet();
      if (previous === 'post') { postBed?.(); postBed = null; }
      if (previous === 'arcade') { arcadeBed?.(); arcadeBed = null; }
      if (place === 'post' && !postBed) buildPostBed();
      if (place === 'arcade' && !arcadeBed) buildArcadeBed();
      const now = ctx.currentTime;
      const progress = blend ? Math.min(1, (now - blend.start) / PLACE_FADE) : 1;
      const from = blend ? blend.from.map((value, i) => value + (blend.to[i] - value) * progress) : placeLevels(previous);
      const to = placeLevels(place);
      [stadiumMix, cityMix, mintMix, bridgeMix, lighthouseMix, vendingMix, fxMix, vaultMix, bazaarMix, keysMix, goldMix, apartmentsMix, postMix, arcadeMix, dockMix, exchangeMix, newsstandMix, galleryMix, agentsMix, councilMix, lendingMix].forEach(({ gain }, i) => {
        if (i >= 2 && from[i] === 0 && to[i] === 0) return;
        gain.cancelScheduledValues(now);
        if ((gain === agentsMix.gain || gain === councilMix.gain || gain === lendingMix.gain) && to[i] === 0) gain.setValueAtTime(0, now);
        else {
          gain.setValueAtTime(from[i], now);
          gain.linearRampToValueAtTime(to[i], now + PLACE_FADE);
        }
      });
      blend = { start: now, from, to };
      syncVenueBeds();
      syncCityBed();
      if (place === 'stadium' || previous === 'stadium') applyMusic(place !== 'stadium' && running && !document.hidden);
    }
    notify();
  }

  // ---------- 观众底噪：粉红噪声 + 三段"人声"带通，各自被慢速 LFO 调制 ----------
  function buildCrowd() {
    crowdGain = ctx.createGain(); crowdGain.gain.value = 0.2; crowdGain.connect(crowd);
    crowdFilter = ctx.createBiquadFilter(); crowdFilter.type = 'lowpass'; crowdFilter.frequency.value = 1400; crowdFilter.connect(crowdGain);
    const src = ctx.createBufferSource(); src.buffer = pinkBuf; src.loop = true;
    [[320, 0.11, 0.9], [720, 0.17, 0.7], [1500, 0.23, 0.35]].forEach(([f, rate, amp]) => {
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = 0.9;
      const g = ctx.createGain(); g.gain.value = amp * 0.7;
      const lfo = ctx.createOscillator(), depth = ctx.createGain(); lfo.frequency.value = rate; depth.gain.value = amp * 0.3;
      lfo.connect(depth); depth.connect(g.gain); lfo.start();
      src.connect(bp); bp.connect(g); g.connect(crowdFilter);
    });
    src.start();
  }

  // ---------- 音效积木 ----------
  /** 包络：attack 后指数衰减到 0 */
  function env(g, t, peak, a, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  function noiseHit(t, { f = 1000, q = 1, type = 'bandpass', peak = 0.4, a = 0.005, d = 0.2, f2 = null, out = sfx, rate = 1 } = {}) {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.playbackRate.value = rate;
    const bp = ctx.createBiquadFilter(); bp.type = type; bp.frequency.setValueAtTime(f, t); bp.Q.value = q;
    if (f2) bp.frequency.exponentialRampToValueAtTime(f2, t + a + d);
    const g = ctx.createGain(); env(g, t, peak, a, d);
    s.connect(bp); bp.connect(g); g.connect(out); s.start(t, Math.random() * 1.5); s.stop(t + a + d + 0.05);
  }
  function tone(t, { f = 440, f2 = null, type = 'sine', peak = 0.4, a = 0.005, d = 0.2, out = sfx, lp = 0 } = {}) {
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + a + d * 0.6);
    const g = ctx.createGain(); env(g, t, peak, a, d);
    let node = o; if (lp) { const l = ctx.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = lp; o.connect(l); node = l; }
    node.connect(g); g.connect(out); o.start(t); o.stop(t + a + d + 0.05);
  }
  /** 踢球：低频"嘭" + 皮革咔哒；power 0~1 */
  function kick(power = 0.5, t = ctx.currentTime) {
    tone(t, { f: 120 + power * 50, f2: 42, peak: 0.35 + power * 0.5, d: 0.16 + power * 0.08 });
    noiseHit(t, { f: 2600, q: 0.8, peak: 0.12 + power * 0.18, d: 0.03 });
  }
  /** 裁判哨：2.9kHz 正弦 + 约 30Hz 颤音调频 */
  function whistle(t, len = 0.35) {
    const o = ctx.createOscillator(); o.frequency.value = 2900;
    const fm = ctx.createOscillator(), dep = ctx.createGain(); fm.frequency.value = 31; dep.gain.value = 140; fm.connect(dep); dep.connect(o.frequency);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.02); g.gain.setValueAtTime(0.16, t + len - 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g); g.connect(sfx); o.start(t); fm.start(t); o.stop(t + len + 0.02); fm.stop(t + len + 0.02);
  }
  /** 号角：三个失谐锯齿波的大三和弦，经低通 */
  function horn(t, root = 62, len = 0.9) {
    for (const n of [0, 4, 7, 12]) for (const det of [-7, 6]) {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = midi(root + n); o.detune.value = det;
      const l = ctx.createBiquadFilter(); l.type = 'lowpass'; l.frequency.setValueAtTime(500, t); l.frequency.exponentialRampToValueAtTime(2200, t + 0.08); l.frequency.exponentialRampToValueAtTime(1100, t + len);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.045, t + 0.05); g.gain.setValueAtTime(0.045, t + len - 0.15); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(l); l.connect(g); g.connect(sfx); o.start(t); o.stop(t + len + 0.05);
    }
  }
  /** 观众情绪：短时间内抬高底噪（excite 自然回落） */
  function cheer(level) { excite = Math.min(1.3, Math.max(excite, level)); }

  // ---------- 原创背景音乐：D 大调，132 BPM，八分音符为一步；16 小节循环（A 段人群合唱 + B 段铜管主旋律），共 128 步 ----------
  // 旋律、和声、节奏均为本项目原创，不取材任何现有曲目
  const STEP = 60 / 132 / 2;
  const CH = { D: [62, 66, 69], Bm: [59, 62, 66], G: [59, 62, 67], A: [57, 61, 64] };
  const ROOT = { D: 38, Bm: 35, G: 43, A: 45 };
  const BARS = ['D', 'Bm', 'G', 'A', 'D', 'Bm', 'G|A', 'D'];
  const mel = (list) => new Map(list.map(([s, n, l]) => [s, [n, l]]));
  // A 段：人群"Oh"合唱 [步, MIDI, 步长]
  const CHANT = mel([[0, 69, 2], [2, 69, 2], [4, 71, 2], [6, 69, 2], [8, 66, 4], [12, 62, 4], [16, 67, 2], [18, 71, 2], [20, 74, 2], [22, 71, 2], [24, 69, 6],
    [32, 69, 2], [34, 69, 2], [36, 71, 2], [38, 69, 2], [40, 66, 2], [42, 69, 2], [44, 74, 4], [48, 76, 4], [52, 73, 4], [56, 74, 6]]);
  // B 段：切分的铜管主旋律（步号相对 B 段起点）
  const LEAD = mel([[0, 74, 1], [1, 74, 1], [2, 78, 2], [4, 76, 1], [5, 74, 1], [6, 76, 2], [8, 71, 2], [10, 74, 2], [12, 78, 4],
    [16, 79, 1], [17, 79, 1], [18, 78, 2], [20, 76, 2], [22, 74, 2], [24, 76, 6], [30, 73, 2],
    [32, 74, 1], [33, 74, 1], [34, 78, 2], [36, 76, 1], [37, 74, 1], [38, 76, 2], [40, 71, 2], [42, 74, 2], [44, 78, 2], [46, 81, 2],
    [48, 79, 2], [50, 78, 2], [52, 76, 2], [54, 73, 2], [56, 74, 4]]);
  let step = 0, nextT = 0;

  function saw(t, n, len, { peak = 0.03, cut = 2400, det = [-8, 7], out = bgm, a = 0.03 } = {}) {
    for (const d of det) {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = midi(n); o.detune.value = d;
      const l = ctx.createBiquadFilter(); l.type = 'lowpass'; l.Q.value = 2; l.frequency.setValueAtTime(400, t); l.frequency.exponentialRampToValueAtTime(cut, t + 0.05); l.frequency.exponentialRampToValueAtTime(cut * 0.45, t + len);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.setValueAtTime(peak, t + Math.max(a + 0.01, len - 0.08)); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(l); l.connect(g); g.connect(out); o.start(t); o.stop(t + len + 0.05);
    }
  }
  const brass = (t, notes, len, peak = 0.026) => notes.forEach((n) => saw(t, n, len, { peak }));
  /** 人群合唱：6 个失谐锯齿声部（4 个低八度）经元音共振峰；vowel = 'oh' | 'hey' */
  function voices(t, n, len, vowel = 'oh', peak = 0.13) {
    const out = ctx.createGain(); out.gain.setValueAtTime(0.0001, t); out.gain.exponentialRampToValueAtTime(peak, t + 0.05); out.gain.setValueAtTime(peak, t + Math.max(0.06, len - 0.08)); out.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.08); out.connect(bgm);
    const F = vowel === 'hey' ? [[620, 4, 1], [1850, 6, 0.6], [2600, 8, 0.2]] : [[520, 5, 1], [880, 7, 0.55], [2450, 8, 0.12]];
    const forms = F.map(([f, q, a]) => { const b = ctx.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; const g = ctx.createGain(); g.gain.value = a; b.connect(g); g.connect(out); return b; });
    for (let i = 0; i < 6; i++) {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = midi(n - (i < 4 ? 12 : 0)); o.detune.value = (Math.random() - 0.5) * 36;
      if (vowel === 'hey') o.frequency.exponentialRampToValueAtTime(midi(n - (i < 4 ? 12 : 0)) * 0.82, t + len);
      forms.forEach((f) => o.connect(f)); o.start(t + Math.random() * 0.03); o.stop(t + len + 0.12);
    }
  }
  function kickDrum(t, p = 1) { tone(t, { f: 150, f2: 45, peak: 0.55 * p, d: 0.26, out: bgm }); noiseHit(t, { f: 3000, q: 0.7, peak: 0.05 * p, d: 0.02, out: bgm }); }
  function snare(t, p = 1) { tone(t, { f: 210, f2: 160, peak: 0.16 * p, d: 0.09, out: bgm }); noiseHit(t, { f: 2200, q: 0.6, peak: 0.2 * p, d: 0.14, out: bgm }); }
  function hat(t, p = 1) { noiseHit(t, { f: 8000, type: 'highpass', q: 0.5, peak: 0.045 * p, d: 0.035, out: bgm }); }
  function crash(t) { noiseHit(t, { f: 5200, type: 'highpass', q: 0.4, peak: 0.13, a: 0.004, d: 1.7, out: bgm }); }
  function tom(t, f) { tone(t, { f, f2: f * 0.6, peak: 0.32, d: 0.2, out: bgm }); }
  function clap(t) { for (let i = 0; i < 6; i++) noiseHit(t + Math.random() * 0.025, { f: 1300 + Math.random() * 600, q: 0.8, peak: 0.055, d: 0.05, out: bgm }); }

  function playStep(s, t) {
    const B = s >= 64, ls = s & 63, bar = ls >> 3, ib = s & 7, split = BARS[bar].includes('|');
    const name = split ? BARS[bar].split('|')[ib < 4 ? 0 : 1] : BARS[bar];
    const fill = B && bar === 7 && ib >= 4; // 每 16 小节末尾的鼓点过门
    // 鼓：四拍底鼓 + 二四拍军鼓/掌声 + 反拍踩镲；段落开头加镲片
    if (ls === 0) crash(t);
    if (!fill) {
      if (ib % 2 === 0) kickDrum(t);
      if (ib === 7 && bar % 2 === 1) kickDrum(t, 0.7);
      if (ib === 2 || ib === 6) { snare(t); clap(t); }
      if (ib % 2 === 1) hat(t, B ? 1.2 : 0.9);
    } else {
      tom(t, [220, 180, 140, 110][ib - 4]); snare(t, 0.6 + (ib - 4) * 0.12); snare(t + STEP / 2, 0.7 + (ib - 4) * 0.12);
    }
    // 低音：八分音符八度跳动
    tone(t, { f: midi(ROOT[name] + (ib % 2 ? 12 : 0)), type: 'triangle', peak: 0.2, a: 0.008, d: STEP * 0.9, out: bgm });
    // A 段末尾：噪声上扬，推向 B 段
    if (!B && bar === 7 && ib === 0) noiseHit(t, { f: 300, f2: 6000, q: 1.2, peak: 0.12, a: STEP * 7, d: 0.05, out: bgm });
    if (!B) {
      // A 段：铜管在反拍上推和弦，人群合唱旋律
      if (ib === 0 || (split && ib === 4)) brass(t, CH[name], STEP * 1.6);
      if (ib === 3 || ib === 7) brass(t, CH[name], STEP * 0.8, 0.02);
      const m = CHANT.get(ls); if (m) voices(t, m[0], m[1] * STEP);
    } else {
      // B 段：铜管主旋律（八度叠加）+ 和弦垫底 + 人群"嘿！"
      const m = LEAD.get(ls); if (m) { saw(t, m[0], m[1] * STEP * 0.95, { peak: 0.034, cut: 3200 }); saw(t, m[0] - 12, m[1] * STEP * 0.95, { peak: 0.026, cut: 2000 }); }
      if (ib === 0 || (split && ib === 4)) brass(t, CH[name].map((n) => n - 12), STEP * (split ? 3.6 : 7.6), 0.014);
      if (ib === 6 && bar % 2 === 1 && bar !== 7) voices(t, 69, 0.2, 'hey', 0.2);
    }
  }
  function schedule() {
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (nextT < now - 0.05) nextT = now + 0.05; // 后台恢复后不补播积压的音符
    while (nextT < now + 0.25) { playStep(step, nextT); step = (step + 1) % 128; nextT += STEP; }
  }

  // ---------- 背景音乐来源：site.json 的 bgm（用户自备）> 内置公有领域球场经典歌单 > 合成音乐 ----------
  // 歌单均为美国军乐队演奏录音（美国联邦政府作品，公有领域），来源 Wikimedia Commons，见 README
  const TRACKS = [
    { src: 'audio/battle-hymn-glory-glory.mp3', title: 'Glory Glory (Battle Hymn of the Republic)', by: 'U.S. Air Forces in Europe Band' },
    { src: 'audio/aida-triumphal-march.mp3', title: 'Triumphal March from Aida (Verdi)', by: 'U.S. Marine Band' },
    { src: 'audio/when-the-saints.mp3', title: 'When the Saints Go Marching In', by: 'U.S. Air Force Band of the West' },
  ];
  let list = [], trackIdx = 0, failures = 0;
  const isAudio = async (u) => { try { const r = await fetch(u, { method: 'HEAD' }); return r.ok && /^audio\//.test(r.headers.get('content-type') || ''); } catch { return false; } };
  function loadTrack(i) { trackIdx = (i + list.length) % list.length; fileEl.src = list[trackIdx].src; applyMusic(); notify(); }
  async function pickBgm() {
    choosingMusic = true;
    const own = typeof bgmSrc === 'function' ? bgmSrc() : bgmSrc;
    if (own && await isAudio(own)) list = [{ src: own, title: own.split('/').pop(), by: '' }];
    else if (await isAudio(TRACKS[0].src)) list = TRACKS;
    bgmMode = 'synth';
    if (list.length) {
      fileEl = new Audio(); fileEl.preload = 'auto';
      ctx.createMediaElementSource(fileEl).connect(bgm);
      fileEl.addEventListener('ended', () => loadTrack(trackIdx + 1));
      fileEl.addEventListener('playing', () => { failures = 0; });
      fileEl.addEventListener('error', () => { if (++failures >= list.length) { bgmMode = 'synth'; applyMusic(); } else loadTrack(trackIdx + 1); });
      bgmMode = 'file'; fileEl.src = list[(trackIdx = Math.floor(Math.random() * list.length))].src;
    }
    choosingMusic = false;
    applyMusic(); notify();
  }
  function cityBedEnabled() {
    return Number(!screening && (place !== 'cinema' || musicPref));
  }

  function syncCityBed() {
    cityGate?.gain.setTargetAtTime(cityBedEnabled(), ctx.currentTime, .08);
  }

  function applyMusic(fadeOut = false) {
    const on = running && !screening && musicPref && place === 'stadium' && !document.hidden;
    clearTimeout(pauseMusic);
    if (ctx) bgm.gain.setTargetAtTime(musicPref && !screening ? STADIUM_BGM_LEVEL : 0.0001, ctx.currentTime, 0.2);
    if (fileEl) {
      if (bgmMode === 'file' && on) fileEl.play().catch(() => {});
      else if (fadeOut) pauseMusic = setTimeout(() => { fileEl.pause(); notify(); }, PLACE_FADE * 1000);
      else fileEl.pause();
    }
    if (on && bgmMode == null && !choosingMusic) void pickBgm();
    if (bgmMode === 'synth') { if (on && !timer) { step = 0; nextT = 0; timer = setInterval(schedule, 50); } if (!on && timer) { clearInterval(timer); timer = 0; } }
  }

  // ---------- 开关 ----------
  function enable(on) {
    soundPref = on; writePref(PREF_SOUND, on);
    if (on) {
      if (!ctx) build();
      ctx.resume(); running = true;
      master.gain.cancelScheduledValues(ctx.currentTime); master.gain.setTargetAtTime(0.9, ctx.currentTime, 0.15);
      applyMusic();
    } else if (ctx) {
      running = false; applyMusic();
      master.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.08);
      setTimeout(() => { if (!running) ctx.suspend(); }, 400);
    }
    syncVenueBeds();
    notify();
  }
  function setMusic(on) { musicPref = on; writePref(PREF_MUSIC, on); syncCityBed(); applyMusic(); notify(); }

  // 偏好为开：浏览器要求先有用户手势，所以在首次点击/按键时自动开声（点声音按钮本身除外，由按钮自己处理）
  function arm(e) {
    if (e.target?.closest?.('#soundBtn,#musicBtn')) return;
    removeEventListener('pointerdown', arm, true); removeEventListener('keydown', arm, true);
    if (soundPref && !running) enable(true);
  }
  addEventListener('pointerdown', arm, true); addEventListener('keydown', arm, true);
  // 默认开声：先尝试直接启动（用户此前在本站有过媒体互动、或浏览器放宽了自动播放时会成功），失败则等首次交互
  if (soundPref) {
    try {
      build();
      ctx.onstatechange = () => { if (ctx.state === 'running' && soundPref && !running) enable(true); else notify(); };
      ctx.resume().catch(() => {});
    } catch { /* 不支持 WebAudio 时静默 */ }
  }
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend();
    else if (running) ctx.resume();
    applyMusic();
    notifyCityMusic();
  });

  const live = (fn) => (...a) => { if (place === 'stadium' && running && ctx.state === 'running') fn(...a); };
  const buf = new Float32Array(1024);
  const api = {
    enable, setMusic, setPlace,
    setScreening(on) {
      if (screening === on) return;
      screening = on;
      syncCityBed();
      applyMusic();
      notify();
    },
    /** 录屏用：返回混音总输出的 MediaStream（与扬声器听到的一致） */
    tap() { if (!ctx) return null; const d = ctx.createMediaStreamDestination(); analyser.connect(d); return d.stream; },
    /** 城市声效接同一场景混音。只有用户操作时可请求解锁，静音偏好优先。 */
    citySfxOutput(unlock = false, target = 'map') {
      if (!soundPref || place !== target) return null;
      if (unlock && !running) {
        try { enable(true); } catch { return null; }
      }
      return running ? target === 'map' ? cityOutput : { context: ctx, destination: master } : null;
    },
    /** 订阅城市音乐资格，跟随场景、偏好、放映和音频上下文。 */
    onCityMusicChange(listener) {
      if (!cityMusicListeners.size) ctx?.addEventListener('statechange', notifyCityMusic);
      cityMusicListeners.add(listener);
      listener(canPlayCityMusic(), musicRoom());
      return () => {
        if (cityMusicListeners.delete(listener) && !cityMusicListeners.size) {
          ctx?.removeEventListener('statechange', notifyCityMusic);
        }
      };
    },
    /** 按需创建节日城市音乐输出，录音与合成器共用电平。 */
    createCityMusicOutput() {
      if (!canPlayCityMusic()) return null;
      const destination = ctx.createGain(), dryDestination = ctx.createGain();
      const level = STADIUM_BGM_LEVEL * 10 ** (-6 / 20);
      destination.gain.value = level;
      dryDestination.gain.value = level;
      destination.connect(master);
      const send = ctx.createGain();
      send.gain.value = .22;
      const reverb = roomReverb(master);
      destination.connect(send);
      send.connect(reverb.input);
      return {
        context: ctx,
        destination,
        dryDestination,
        dryTarget: master,
        level,
        dispose() { destination.disconnect(); dryDestination.disconnect(); send.disconnect(); reverb.disconnect(); },
      };
    },
    stadiumSfxOutput() {
      if (soundPref && running && place === 'stadium' && ctx?.state === 'running') {
        return { context: ctx, destination: stadiumMix };
      }
    },
    toggle() { enable(!(soundPref && running)); },
    toggleMusic() { setMusic(!musicPref); },
    /** 切到歌单下一首 */
    nextTrack() { if (place === 'stadium' && bgmMode === 'file' && list.length > 1) loadTrack(trackIdx + 1); },
    /** 每帧：观众底噪随 excite 起伏 */
    update(dt) {
      excite = Math.max(0, excite - dt * 0.22);
      if (!running) return;
      const lvl = 0.16 + excite * 0.55;
      if (Math.abs(lvl - lastCrowd) > 0.01) { lastCrowd = lvl; crowdGain.gain.setTargetAtTime(lvl, ctx.currentTime, 0.3); crowdFilter.frequency.setTargetAtTime(1100 + excite * 2400, ctx.currentTime, 0.3); }
    },
    action: live((kind) => {
      const t = ctx.currentTime;
      if (kind === 'pass') kick(0.35, t);
      else if (kind === 'steal') { kick(0.55, t); cheer(0.3); }
      else if (kind === 'shot') { kick(1, t); noiseHit(t + 0.02, { f: 700, f2: 3200, q: 1.5, peak: 0.16, a: 0.05, d: 0.4 }); cheer(0.75); }
      else if (kind === 'throw') noiseHit(t, { f: 900, f2: 2000, q: 1, peak: 0.08, a: 0.04, d: 0.25 });
      else if (kind === 'out') noiseHit(t, { f: 900, f2: 450, q: 1.2, peak: 0.18, a: 0.12, d: 0.7, out: crowd });
    }),
    goal: live(() => {
      const t = ctx.currentTime;
      noiseHit(t, { f: 800, f2: 1500, q: 0.5, peak: 0.85, a: 0.25, d: 3.8, out: crowd });
      horn(t + 0.1, 62, 0.45); horn(t + 0.65, 62, 1.3); cheer(1.3);
    }),
    save: live(() => { noiseHit(ctx.currentTime, { f: 1100, f2: 380, q: 1.2, peak: 0.42, a: 0.15, d: 1.3, out: crowd }); cheer(0.5); }),
    whistle: live((kind) => {
      const t = ctx.currentTime;
      if (kind === 'fulltime') { whistle(t, 0.3); whistle(t + 0.45, 0.3); whistle(t + 0.9, 1.0); } else whistle(t, 0.45);
    }),
    state() {
      let rms = 0;
      if (analyser && running) { analyser.getFloatTimeDomainData(buf); for (const v of buf) rms += v * v; rms = Math.sqrt(rms / buf.length); }
      const tr = place === 'stadium' && bgmMode === 'file' ? list[trackIdx] : null;
      return { enabled: soundPref, running, ctx: ctx?.state ?? 'none', bgm: bgmMode, music: musicPref, screening, rms: +rms.toFixed(4), track: tr ? `${tr.title}${tr.by ? ' · ' + tr.by : ''}` : null, playing: !!fileEl && !fileEl.paused && fileEl.currentTime > 0 };
    },
  };
  return api;
}
