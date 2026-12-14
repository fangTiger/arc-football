import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { barSeconds, duration, encodeVideo, ffmpeg, fps, height, output, parseFlags,
  probe, readJson, root, segments, takeId, takeName, width } from './common.mjs';
import { captionFade, mixAudio, muxWithPeakCheck, narrationTimeline } from './narration.mjs';
import { labelLayout, subtitleY } from './overlay-layout.mjs';
import { requireCleanTake } from './boot-check.mjs';

const options = parseFlags(process.argv.slice(2), ['music']);
const selected = options.music ?? 'v2';
if (!/^v[123]$/.test(selected)) throw new Error('用法：assemble.mjs [--music v1|v2|v3]');
const music = join(output, 'music', selected + '.wav');
if (!existsSync(music)) throw new Error('请先生成音乐：' + music);
if (Math.abs(Number(probe(music).format.duration) - duration) > 1 / fps) throw new Error('音乐时长与节拍表不一致');

const voiceDir = join(output, 'voice');
const manifestFile = join(voiceDir, 'manifest.json');
const manifest = existsSync(manifestFile) ? readJson(manifestFile) : {};
for (const [id, entry] of Object.entries(manifest)) {
  const file = join(voiceDir, id + '.wav');
  if (!/^n\d+$/.test(id) || !existsSync(file)) delete manifest[id];
  else {
    const audio = probe(file).streams.find(stream => stream.codec_type === 'audio');
    if (audio?.channels !== 1 || audio.sample_rate !== '48000' || Math.abs(Number(audio.duration) - entry.dur) > 1 / 48000) {
      throw new Error('旁白文件与清单不符：' + id);
    }
  }
}
const lines = narrationTimeline(readJson(new URL('./narration.json', import.meta.url)), manifest);
mkdirSync(voiceDir, { recursive: true });
writeFileSync(join(voiceDir, 'timeline.json'), JSON.stringify(lines, null, 2) + '\n');
if (lines.some(line => line.issue && line.issue !== '无对应音频')) {
  throw new Error('旁白时序无效，请检查 output/promo/voice/timeline.json');
}
const cues = lines.filter(line => !line.issue);
if (cues.length !== lines.length) console.warn('缺少对应的旁白文件，仅混入时长已验证的音频与字幕');

const edit = readJson(new URL('./edit.json', import.meta.url));
const timeline = segments.map(segment => {
  const entry = edit[segment.id];
  const offset = entry?.in ?? 0;
  const speed = entry?.speed ?? 1;
  if (!Number.isFinite(offset) || offset < 0 || !Number.isFinite(speed) || speed <= 0 || (entry?.take != null && !takeId(entry.take))) {
    throw new Error('剪辑素材设置无效：' + segment.id);
  }
  const candidate = entry?.take == null ? null : join(output, 'takes', takeName(segment.id, entry.take) + '.mov');
  const video = candidate && existsSync(candidate) ? probe(candidate).streams.find(stream => stream.codec_type === 'video') : null;
  const sourceDuration = Number(video?.duration);
  const source = sourceDuration > offset ? candidate : null;
  const metadata = source?.replace(/\.mov$/, '.json');
  const take = metadata && existsSync(metadata) ? readJson(metadata) : null;
  if (source) requireCleanTake(segment.id, take?.take === entry.take ? take : null);
  return { ...segment, offset, speed, source, sourceDuration, take };
});
const art = readFileSync(join(root, 'public/city-boot-2560.webp')).toString('base64');
const html = readFileSync(new URL('./overlay.html', import.meta.url), 'utf8');
const overlaySizes = { label: { width: 1100, height: 60 }, caption: { width: 1300, height: 58 },
  cover: { width: 860, height: 64 } };
const fullSize = { width, height };
const work = mkdtempSync(join(output, '.assemble-'));
const pathInWork = key => join(work, key);
const endAt = 57 * barSeconds;
const videoSettings = [...encodeVideo, '-crf', '16', '-g', '120', '-r', String(fps),
  '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709'];

async function renderOverlays() {
  const browser = await chromium.launch({ headless: true, args: ['--js-flags=--max-old-space-size=768'] });
  try {
    const page = await browser.newPage({ viewport: fullSize, deviceScaleFactor: 1 });
    await page.setContent(html);
    async function render(view, text, name) {
      await page.setViewportSize(overlaySizes[view] ?? fullSize);
      await page.evaluate(async ({ view, text, art }) => {
        document.body.dataset.view = view;
        for (const id of ['label', 'caption', 'slate', 'end', 'cover']) document.getElementById(id).hidden = id !== view;
        if (view === 'end') {
          const img = new Image();
          img.src = 'data:image/webp;base64,' + art;
          await img.decode();
          document.body.style.setProperty('--art', `url("${img.src}")`);
        } else document.getElementById(view).textContent = text;
        await document.fonts.ready;
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      }, { view, text, art: view === 'end' ? art : undefined });
      await page.screenshot({ path: pathInWork(name + '.png'), omitBackground: Boolean(overlaySizes[view]), timeout: 12_000 });
    }
    for (const [i, cut] of timeline.entries()) {
      if (labelLayout(cut.id, cut.duration, barSeconds)) await render('label', cut.label, `label-${i}`);
      if (!cut.source) await render('slate', cut.label, `slate-${i}`);
    }
    for (const cue of cues) await render('caption', cue.zh, cue.id);
    await render('end', '', 'end');
    await render('cover', 'NIGHT CITY · built on Arc', 'cover');
  } finally { await browser.close(); }
}

function compose(cut, index) {
  const image = name => ['-loop', '1', '-framerate', String(fps), '-i', pathInWork(name + '.png')];
  const inputs = cut.source ? ['-ss', String(cut.offset), '-i', cut.source] : image('slate-' + index);
  const filters = [
    `[0:v]setpts=(PTS-STARTPTS)/${cut.speed},fps=${fps},scale=${width}:${height}:flags=lanczos:out_range=tv:out_color_matrix=bt709,setsar=1,` +
    `tpad=stop_mode=clone:stop_duration=${cut.duration},trim=duration=${cut.duration}[base]`,
  ];
  let picture = 'base';
  let input = 1;
  function overlay(name, x, y, start, filter, stop) {
    inputs.push(...image(name));
    const rendered = 'layer' + input, output = 'result' + input;
    filters.push(`[${input++}:v]format=rgba,${filter}setpts=PTS+(${start})/TB[${rendered}]`);
    filters.push(`[${picture}][${rendered}]overlay=${x}:${y}:shortest=1:enable='gte(t,${start})*lt(t,${stop})'[${output}]`);
    picture = output;
  }
  if (cut.id === 'S9') overlay('end', 0, 0, endAt - cut.start, 'fade=t=in:d=0.5:alpha=1,', cut.duration);
  const label = labelLayout(cut.id, cut.duration, barSeconds);
  if (label) overlay('label-' + index, label.x, label.y, 0, '', label.until);
  for (const cue of cues.filter(cue => cue.end > cut.start && cue.start < cut.start + cut.duration)) {
    const fade = Math.min(captionFade, cue.dur / 2);
    overlay(cue.id, '(W-w)/2', subtitleY(cut.id, cue.start, endAt), cue.start - cut.start,
      `fade=t=in:d=${fade}:alpha=1,fade=t=out:st=${cue.dur - fade}:d=${fade}:alpha=1,`, cue.end - cut.start);
  }
  filters.push(`[${picture}]format=yuv420p[out]`);
  const part = pathInWork('part-' + index + '.mp4');
  ffmpeg([...inputs, '-filter_complex', filters.join(';'), '-map', '[out]', '-frames:v', String(cut.duration * fps),
    ...videoSettings, part]);
  const available = (cut.sourceDuration - cut.offset) / cut.speed;
  console.log(cut.id, cut.source ? available + 1 / fps < cut.duration ? '短素材末帧定格' : '素材' : '纯色占位');
  return part;
}

function checkFrames(movie) {
  const cueTime = (id, fallback) => {
    const cue = cues.find(item => item.id === id);
    return cue ? cue.start + Math.min(.6, cue.dur / 2) : fallback;
  };
  const marked = segments.find(cut => cut.id === 'S2').start + .5;
  const stageTime = (cut, actions) => {
    const action = cut.take?.actions.find(actions);
    const sourceTime = Number.isFinite(action?.finishedAt) ? action.finishedAt + .65 : cut.offset + 5;
    return cut.start + Math.max(0, Math.min(cut.duration - .4, (sourceTime - cut.offset) / cut.speed));
  };
  const stage = id => timeline.find(cut => cut.id === id);
  const venues = timeline.filter(cut => cut.id.startsWith('S6:'));
  const checks = { 'caption': cueTime('n1', 2.6), 'label': marked,
    ...Object.fromEntries(venues.map(cut => [cut.id.toLowerCase().replace(':', '-'), stageTime(cut, action => action.pickEvent)])),
    'rewind': stageTime(stage('S7'), action => action.jumpLargest),
    'lookup-label': stage('S8').start + .9,
    'lookup': stageTime(stage('S8'), action => action.recordAs === 'footprint'), 'end': endAt + 1.25 };
  for (const [key, time] of Object.entries(checks)) {
    ffmpeg(['-ss', String(time), '-i', movie, '-frames:v', '1', '-threads', '2', pathInWork('final-check-' + key + '.png')]);
  }
  return Object.keys(checks).map(key => 'final-check-' + key + '.png');
}

async function makeGrid(movie) {
  const tiles = timeline.flatMap(cut => [cut.start, cut.start + cut.duration / 2].map((time, index) => {
    const file = pathInWork(`${cut.id.replace(':', '-')}-grid-${index}.jpg`);
    ffmpeg(['-ss', time.toFixed(3), '-i', movie, '-frames:v', '1', '-vf', 'scale=480:270', '-threads', '2', file]);
    const position = index === 0 ? '段首' : cut.id === 'S9' ? '段中（结束卡）' : '段中';
    return { title: `${cut.id} · ${position} · ${time.toFixed(2)}s`, image: readFileSync(file).toString('base64') };
  }));
  const browser = await chromium.launch({ headless: true, args: ['--js-flags=--max-old-space-size=768'] });
  try {
    const page = await browser.newPage({ viewport: { width: 2000, height: 2150 }, deviceScaleFactor: 1 });
    await page.setContent(`<meta charset="utf-8"><style>
      body{margin:12px;background:#0b111c;color:#ecf1fa;font:16px system-ui,sans-serif}
      main{display:grid;grid-template-columns:repeat(4,480px);gap:12px;justify-content:center}
      figure{margin:0} img{display:block;width:480px;height:270px} figcaption{padding:5px 6px}
    </style><main>${tiles.map(tile => `<figure><img src="data:image/jpeg;base64,${tile.image}"><figcaption>${tile.title}</figcaption></figure>`).join('')}</main>`);
    await page.locator('main').screenshot({ path: pathInWork('final-grid.jpg'), type: 'jpeg', quality: 93, timeout: 20_000 });
  } finally { await browser.close(); }
  return 'final-grid.jpg';
}

function makeCover() {
  const cover = edit.cover ?? { segment: 'S5', at: 5.5, x: 50, y: 142 };
  const cut = timeline.find(segment => segment.id === cover.segment);
  if (!['S2', 'S5'].includes(cover.segment) || !cut?.source || !Number.isFinite(cover.at) ||
      cover.at < 0 || cover.at >= cut.duration || ![cover.x, cover.y].every(value => Number.isInteger(value) && value >= 0)) {
    throw new Error('封面必须取公开总览或起飞素材中的有效帧');
  }
  const name = 'night-city-cover.jpg';
  ffmpeg(['-ss', String(cut.offset + cover.at * cut.speed), '-i', cut.source, '-i', pathInWork('cover.png'),
    '-filter_complex', `[0:v]scale=1920:1080:flags=lanczos:out_range=tv[base];[base][1:v]overlay=${cover.x}:${cover.y}`,
    '-frames:v', '1', '-q:v', '2', pathInWork(name)]);
  return name;
}

try {
  await renderOverlays();
  const mixed = mixAudio(music, cues, voiceDir, work);
  const parts = timeline.map(compose);
  const list = pathInWork('parts.ffconcat');
  writeFileSync(list, parts.map((_, i) => `file part-${i}.mp4`).join('\n') + '\n');
  const movie = pathInWork('night-city.mp4');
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
  for (const name of ['night-city.mp4', cover, grid, ...checks]) renameSync(pathInWork(name), join(output, name));
  for (const lang of ['en', 'zh']) {
    for (const suffix of ['.mp4', '-preview.jpg']) rmSync(join(output, 'night-city-' + lang + suffix), { force: true });
  }
} finally { rmSync(work, { recursive: true, force: true }); }
