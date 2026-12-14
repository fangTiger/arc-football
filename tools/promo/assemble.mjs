import { existsSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { barSeconds, beatmap, duration, encodeVideo, ffmpeg, fps, height, output, parseFlags,
  probe, readJson, root, segments, takeId, takeName, width } from './common.mjs';
import { captionFade, mixAudio, muxWithPeakCheck, narrationTimeline } from './narration.mjs';
import { labelLayout, matteWindow, subtitleY } from './overlay-layout.mjs';
import { requireCleanTake } from './boot-check.mjs';
import { cutSlices, editTime, sourceFrame } from './edit-slices.mjs';

const options = parseFlags(process.argv.slice(2), ['music']);
const selected = options.music ?? 'a';
if (!['a', 'b'].includes(selected)) throw new Error('用法：assemble.mjs [--music a|b]');
const musicDir = join(output, 'music-v2');
const music = join(musicDir, selected + '.wav');
const sfx = join(musicDir, 'sfx.wav');
for (const file of [music, sfx]) {
  if (!existsSync(file)) throw new Error('请先生成独立音乐和音效：' + file);
  if (Math.abs(Number(probe(file).format.duration) - duration) > 1 / fps) throw new Error('音轨时长与节拍表不一致：' + file);
}

const voiceDir = join(output, 'voice-v2');
const manifest = readJson(join(voiceDir, 'manifest.json'));
const lines = narrationTimeline(readJson(new URL('./narration.json', import.meta.url)), manifest);
for (const cue of lines) {
  if (cue.issue) continue;
  const audio = probe(join(voiceDir, cue.id + '.wav')).streams.find(stream => stream.codec_type === 'audio');
  if (audio?.channels !== 1 || audio.sample_rate !== '48000' || Math.abs(Number(audio.duration) - cue.dur) > 1 / 48000) {
    throw new Error('旁白文件与清单不符：' + cue.id);
  }
}
writeFileSync(join(voiceDir, 'timeline.json'), JSON.stringify(lines, null, 2) + '\n');
if (lines.some(line => line.issue)) throw new Error('旁白时序无效，请检查 output/promo/voice-v2/timeline.json');

const edit = readJson(new URL('./edit.json', import.meta.url));
const knownIds = new Set(segments.map(segment => segment.id));
const mediaCache = new Map();
function footage(sourceId, takeIdValue) {
  if (!knownIds.has(sourceId) || !takeIdValue || !takeId(takeIdValue)) {
    throw new Error('请指定有效的本轮素材：' + sourceId);
  }
  const stem = join(output, 'takes', takeName(sourceId, takeIdValue));
  if (mediaCache.has(stem)) return mediaCache.get(stem);
  const source = stem + '.mov';
  const video = existsSync(source) && probe(source).streams.find(stream => stream.codec_type === 'video');
  const take = existsSync(stem + '.json') ? readJson(stem + '.json') : null;
  if (!video || take?.id !== sourceId || take.take !== takeIdValue || take.result === 'failed' || !take.captureUi || take.blockedWrites) {
    throw new Error('素材尚未录制或缺少可用元数据：' + stem);
  }
  requireCleanTake(sourceId, take);
  const item = { source, take, duration: Number(video.duration) };
  mediaCache.set(stem, item);
  return item;
}
const timeline = segments.map(segment => {
  const entry = edit[segment.id] ?? {};
  const main = footage(entry.source ?? segment.id, entry.take);
  const slices = cutSlices(segment, entry).map(slice => {
    const clip = slice.take || slice.source ? footage(slice.source ?? main.take.id, slice.take ?? main.take.take) : main;
    if (!Number.isFinite(clip.duration) || slice.at + slice.duration * slice.speed > clip.duration + 1 / fps) {
      throw new Error('素材短于选定剪辑：' + segment.id + ' · ' + clip.source);
    }
    return { ...slice, clip };
  });
  return { ...segment, slices, take: main.take };
});

const art = readFileSync(join(root, 'public/city-boot-2560.webp')).toString('base64');
const html = readFileSync(new URL('./overlay.html', import.meta.url), 'utf8');
const overlaySizes = { label: { width: 1150, height: 66 }, caption: { width: 1560, height: 100 },
  count: { width: 700, height: 74 }, cover: { width: 860, height: 64 }, leak: { width, height }, depth: { width, height } };
const fullSize = { width, height };
const work = mkdtempSync(join(output, '.assemble-v2-'));
const pathInWork = key => join(work, key);
const endAt = beatmap.endCardBar * barSeconds;
const titleFps = 30;
const titleFrames = 12;
const videoSettings = [...encodeVideo, '-crf', '16', '-g', '120', '-r', String(fps),
  '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709'];
const grade = 'eq=contrast=1.038:saturation=1.025:gamma=.99,' +
  'colorbalance=rs=-.017:gs=.005:bs=.023:rm=.009:bm=.008:rh=.021:gh=.005:bh=-.013,' +
  // PROMO_GRAIN=0 时去掉胶片颗粒：颗粒会吃掉平台二次压缩的码率，让 HUD 小字发糊。
  'vignette=PI/10' + (process.env.PROMO_GRAIN === '0' ? '' : ',noise=alls=2:allf=t+u');

async function renderOverlays() {
  const browser = await chromium.launch({ headless: true, args: ['--js-flags=--max-old-space-size=768'] });
  try {
    const page = await browser.newPage({ viewport: fullSize, deviceScaleFactor: 1 });
    await page.setContent(html);
    async function render(view, content, name, progress = 1) {
      await page.setViewportSize(overlaySizes[view] ?? fullSize);
      await page.evaluate(async ({ view, content, art, progress }) => {
        document.body.dataset.view = view;
        for (const id of ['label', 'caption', 'count', 'end', 'cover', 'leak', 'depth']) document.getElementById(id).hidden = id !== view;
        const el = document.getElementById(view);
        if (view === 'end') {
          const img = new Image();
          img.src = 'data:image/webp;base64,' + art;
          await img.decode();
          document.body.style.setProperty('--art', `url("${img.src}")`);
        } else if (view === 'caption') {
          const english = document.getElementById('caption-en');
          const chinese = document.getElementById('caption-zh');
          english.textContent = content.say;
          chinese.textContent = content.zh;
          await document.fonts.ready;
          for (const [line, size] of [[english, 30], [chinese, 24]]) {
            line.style.fontSize = size + 'px';
            const measured = line.scrollWidth;
            if (measured > 1470) line.style.fontSize = Math.floor(size * 1470 / measured) + 'px';
          }
        } else {
          el.textContent = content;
          if (view === 'label') {
            const eased = 1 - Math.pow(1 - progress, 3);
            el.style.setProperty('--zoom', .92 + eased * .08);
            el.style.setProperty('--alpha', Math.min(1, progress * 2.6));
            el.style.setProperty('--tracking', (.025 + eased * .055) + 'em');
            el.style.setProperty('--sweep', (-112 + progress * 224) + '%');
          }
        }
        await document.fonts.ready;
      }, { view, content, art: view === 'end' ? art : undefined, progress });
      await page.screenshot({ path: pathInWork(name + '.png'), omitBackground: Boolean(overlaySizes[view]), timeout: 12_000 });
    }
    for (const [index, cut] of timeline.entries()) {
      if (!labelLayout(cut.id, cut.duration, barSeconds)) continue;
      for (let frame = 0; frame < titleFrames; frame++) {
        await render('label', cut.label, `label-${index}-${String(frame).padStart(2, '0')}`, frame / (titleFrames - 1));
      }
    }
    for (const cue of lines) await render('caption', { say: cue.say, zh: cue.zh }, cue.id);
    await render('count', '24 venues, all live', 'count');
    await render('label', 'Full time · Another match', 'match-report');
    await render('leak', '', 'leak');
    await render('depth', '', 'depth');
    await render('end', '', 'end');
    await render('cover', 'NIGHT CITY · built on Arc', 'cover');
  } finally { await browser.close(); }
}

function compose(cut, index) {
  const inputs = cut.slices.flatMap(slice => ['-threads', '2', '-ss', String(slice.at), '-i', slice.clip.source]);
  const filters = cut.slices.map((slice, i) =>
    `[${i}:v]setpts=(PTS-STARTPTS)/${slice.speed},fps=${fps},` +
    `scale=${width}:${height}:flags=bicubic:out_range=tv:out_color_matrix=bt709,setsar=1,` +
    `tpad=stop_mode=clone:stop_duration=0.10,trim=end_frame=${Math.round(slice.duration * fps)}[take${i}]`);
  let picture = 'take0';
  let input = cut.slices.length;
  if (cut.slices.length > 1) {
    filters.push(cut.slices.map((_, i) => `[take${i}]`).join('') + `concat=n=${cut.slices.length}:v=1:a=0[sequence]`);
    picture = 'sequence';
  }
  function process(filter, name) {
    filters.push(`[${picture}]${filter}[${name}]`);
    picture = name;
  }
  process(grade, 'graded');
  if (cut.motion || ['S5', 'S10'].includes(cut.id)) {
    inputs.push('-threads', '1', '-loop', '1', '-framerate', String(fps), '-i', pathInWork('depth.png'));
    filters.push(`[${picture}]format=yuv420p,split=2[sharp][soft];[soft]gblur=sigma=3.2[blurred];` +
      `[${input++}:v]scale=out_range=pc,format=yuv420p[depth];[sharp][blurred][depth]maskedmerge=planes=1[focus]`);
    picture = 'focus';
  }
  if (cut.motion) process("tmix=frames=3:weights='1 3 7'", 'motion');
  if (cut.whip) process("avgblur=sizeX=24:sizeY=2:enable='lt(t,0.0833)'", 'whip');
  if (cut.glitch) {
    process("format=gbrp,rgbashift=rh=9:bh=-9:enable='lt(t,0.067)',format=yuv420p," +
      "drawbox=y=280:h=4:w=iw:color=0x93deff@0.5:t=fill:enable='lt(t,0.05)'", 'glitch');
  }
  if (cut.flash) {
    process(`drawbox=color=white@0.56:t=fill:enable='lt(t,${cut.flash / fps})'`, 'flash');
  }
  const matte = matteWindow(cut, timeline, endAt);
  if (matte) {
    const bar = 138; // 1080p 下的约 2.39∶1 可视画幅。
    const factor = `max(0,min(1,min((t-(${matte.start}))/0.30,((${matte.end})-t)/0.30)))`;
    filters.push(`color=c=black:s=${width}x${bar}:r=${fps}:d=${cut.duration},split=2[upper][lower]`);
    filters.push(`[${picture}][upper]overlay=x=0:y='-${bar}+${bar}*${factor}':shortest=1[lettertop]`);
    filters.push(`[lettertop][lower]overlay=x=0:y='H-${bar}*${factor}':shortest=1[letterbox]`);
    picture = 'letterbox';
  }
  if (cut.blackTail) {
    // 补足帧后按准确帧号切黑，冷开场最后半秒为 30 张纯黑帧。
    process(`fps=${fps},tpad=stop_mode=clone:stop_duration=${cut.blackTail + .05},` +
      `drawbox=color=black:t=fill:enable='gte(n,${(cut.duration - cut.blackTail) * fps})'`, 'blacktail');
  }

  function overlay(name, x, y, start, filter, stop, animated = false) {
    inputs.push(...(animated
      ? ['-threads', '1', '-framerate', String(titleFps), '-start_number', '0', '-i', pathInWork(name + '-%02d.png')]
      : ['-threads', '1', '-loop', '1', '-framerate', String(fps), '-i', pathInWork(name + '.png')]));
    const layer = 'layer' + input, next = 'result' + input;
    const extend = animated ? `fps=${fps},tpad=stop_mode=clone:stop_duration=${cut.duration + 1},` : '';
    filters.push(`[${input++}:v]format=rgba,${extend}${filter}setpts=PTS+(${start})/TB[${layer}]`);
    filters.push(`[${picture}][${layer}]overlay=${x}:${y}:shortest=1:enable='gte(t,${start})*lt(t,${stop})'[${next}]`);
    picture = next;
  }
  if (cut.lightLeak) overlay('leak', 0, 0, 0, 'fade=t=in:d=0.067:alpha=1,fade=t=out:st=0.10:d=0.32:alpha=1,', .43);
  if (cut.id === 'S10') overlay('end', 0, 0, endAt - cut.start, 'fade=t=in:d=0.5:alpha=1,', cut.duration);
  const label = labelLayout(cut.id, cut.duration, barSeconds);
  if (label) overlay('label-' + index, label.x, label.y, 0, '', label.until, true);
  if (cut.id === 'S6:football') {
    const report = cut.slices.at(-1);
    if (report.clip !== cut.slices.at(-2)?.clip) {
      overlay('match-report', 350, 172, cut.duration - report.duration, 'fade=t=in:d=0.18:alpha=1,', cut.duration);
    }
  }
  if (cut.id === 'Q:bazaar') overlay('count', '(W-w)/2', 754, .30, 'fade=t=in:d=0.2:alpha=1,', cut.duration);
  for (const cue of lines.filter(cue => cue.end > cut.start && cue.start < cut.start + cut.duration)) {
    const fade = Math.min(captionFade, cue.dur / 2);
    overlay(cue.id, '(W-w)/2', subtitleY(cut.id, cue.start, endAt), cue.start - cut.start,
      `fade=t=in:d=${fade}:alpha=1,fade=t=out:st=${cue.dur - fade}:d=${fade}:alpha=1,`, cue.end - cut.start);
  }
  filters.push(`[${picture}]fps=${fps},tpad=stop_mode=clone:stop_duration=0.10,` +
    `trim=end_frame=${cut.duration * fps},format=yuv420p[out]`);
  const part = pathInWork('part-' + index + '.mp4');
  ffmpeg([...inputs, '-filter_complex', filters.join(';'), '-map', '[out]', '-frames:v', String(cut.duration * fps),
    ...videoSettings, part], { timeout: 360_000 });
  if (Number(probe(part).streams[0].nb_frames) !== cut.duration * fps) throw new Error(cut.id + ' 的帧数与节拍表不符');
  console.log(cut.id, cut.take.id + '/' + cut.take.take, cut.slices.length + ' 个剪辑分片');
  return part;
}

function checkFrames(movie) {
  const stages = timeline.filter(cut => cut.id.startsWith('S6:') && cut.take.actions.some(action => action.pickEvent));
  const samples = stages.map(cut => {
    const action = cut.take.actions.find(item => item.pickEvent);
    const time = editTime(cut.slices, (action.finishedAt ?? action.at ?? 4.35) + .65) ?? cut.duration / 2;
    return [cut.id.replace(':', '-'), cut.start + time];
  });
  const rewind = timeline.find(cut => cut.id === 'S8');
  const address = timeline.find(cut => cut.id === 'S9:search');
  samples.push(['rewind', rewind.start + (editTime(rewind.slices,
    (rewind.take.actions.find(action => action.jumpLargest)?.finishedAt ?? 5.4) + .65) ?? rewind.duration / 2)],
    ['lookup', address.start + 3.5], ['bilingual', lines.find(cue => cue.id === 'n3').start + .8], ['end', endAt + 1.25]);
  for (const [key, time] of samples) {
    ffmpeg(['-ss', String(time), '-i', movie, '-frames:v', '1', '-threads', '2', pathInWork('v2-check-' + key + '.png')]);
  }
  return samples.map(([key]) => 'v2-check-' + key + '.png');
}

async function makeGrid(movie) {
  const tiles = timeline.flatMap(cut => [cut.start, cut.start + cut.duration / 2].map((time, index) => {
    const file = pathInWork(`${cut.id.replace(':', '-')}-grid-${index}.jpg`);
    ffmpeg(['-ss', time.toFixed(3), '-i', movie, '-frames:v', '1', '-vf', 'scale=400:225', '-threads', '2', file]);
    const position = index === 0 ? '段首' : time >= endAt ? '段中（结束卡）' : '段中';
    return { title: `${cut.name} · ${position} · ${time.toFixed(2)}s`, image: readFileSync(file).toString('base64') };
  }));
  const browser = await chromium.launch({ headless: true, args: ['--js-flags=--max-old-space-size=768'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1672, height: 2200 }, deviceScaleFactor: 1 });
    await page.setContent(`<meta charset="utf-8"><style>
      body{margin:12px;background:#0b111c;color:#ecf1fa;font:15px system-ui,sans-serif}
      main{display:grid;grid-template-columns:repeat(4,400px);gap:10px;justify-content:center}
      figure{margin:0} img{display:block;width:400px;height:225px} figcaption{padding:5px 6px}
    </style><main>${tiles.map(tile => `<figure><img src="data:image/jpeg;base64,${tile.image}"><figcaption>${tile.title}</figcaption></figure>`).join('')}</main>`);
    await page.locator('main').screenshot({ path: pathInWork('v2-grid.jpg'), type: 'jpeg', quality: 92, timeout: 25_000 });
  } finally { await browser.close(); }
  return 'v2-grid.jpg';
}

function makeCover() {
  const cover = edit.cover ?? { segment: 'S5', at: 8.45, x: 52, y: 142 };
  const cut = timeline.find(segment => segment.id === cover.segment);
  if (!['S5', 'S10'].includes(cover.segment) || !cut || !Number.isFinite(cover.at) ||
      cover.at < 0 || cover.at >= cut.duration || ![cover.x, cover.y].every(value => Number.isInteger(value) && value >= 0)) {
    throw new Error('封面必须从起飞翻滚或终章素材取有效帧');
  }
  const name = 'night-city-v2-cover.jpg';
  const frame = sourceFrame(cut.slices, cover.at);
  ffmpeg(['-ss', String(frame.at), '-i', frame.slice.clip.source, '-i', pathInWork('cover.png'),
    '-filter_complex', `[0:v]scale=1920:1080:flags=lanczos:out_range=tv,${grade}[base];[base][1:v]overlay=${cover.x}:${cover.y}`,
    '-frames:v', '1', '-q:v', '2', pathInWork(name)]);
  return name;
}

try {
  await renderOverlays();
  const mixed = mixAudio(music, lines, voiceDir, work, sfx);
  const parts = timeline.map(compose);
  const list = pathInWork('parts.ffconcat');
  writeFileSync(list, parts.map((_, i) => `file part-${i}.mp4`).join('\n') + '\n');
  const master = process.env.PROMO_MASTER || 'night-city-v2.mp4';
  const movie = pathInWork(master);
  muxWithPeakCheck(['-f', 'concat', '-safe', '0', '-i', list], mixed, movie);
  const verification = probe(movie);
  const video = verification.streams.find(stream => stream.codec_type === 'video');
  const audio = verification.streams.find(stream => stream.codec_type === 'audio');
  if (Number(video?.nb_frames) !== fps * duration || video.width !== width || video.height !== height ||
    video.avg_frame_rate !== fps + '/1' || video.codec_name !== 'h264' || video.pix_fmt !== 'yuv420p' ||
    audio?.codec_name !== 'aac' || Math.abs(Number(verification.format.duration) - duration) > 1 / fps) {
    throw new Error('输出时长、帧数、尺寸或编码不符合规格');
  }
  const checks = checkFrames(movie);
  const cover = makeCover();
  const grid = await makeGrid(movie);
  for (const name of [master, cover, grid, ...checks]) renameSync(pathInWork(name), join(output, name));
} finally { rmSync(work, { recursive: true, force: true }); }
