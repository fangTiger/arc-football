import { execFileSync, spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { encodeVideo, ffmpeg, fps, height, probe, width } from './common.mjs';

const frameName = index => String(index).padStart(6, '0') + '.jpg';
const number = value => Number(value.toFixed(4));
const videoArgs = [...encodeVideo, '-crf', '12'];

export async function createCdpRecorder(page, dir) {
  const cdp = await page.context().newCDPSession(page);
  const stamps = [];
  let time, stopAt, error;
  // 不在内存中保留 JPEG。先确认收到帧，再写文件，降低传输队列背压。
  function onFrame({ data, metadata, sessionId }) {
    void cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
    const stamp = metadata.timestamp ?? Date.now() / 1000;
    if (error || time === undefined || stamp > stopAt || stamps.length && stamp <= stamps.at(-1)) return;
    try {
      writeFileSync(join(dir, frameName(stamps.length)), data, 'base64');
      stamps.push(stamp);
    } catch (failure) { error = failure; }
  }
  cdp.on('Page.screencastFrame', onFrame);
  return {
    async start(seconds) {
      time = Date.now() / 1000;
      stopAt = time + seconds;
      await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 95, maxWidth: width, maxHeight: height, everyNthFrame: 1 });
    },
    async stop() {
      await cdp.send('Page.stopScreencast').catch(() => {});
      cdp.off('Page.screencastFrame', onFrame);
      await cdp.detach().catch(() => {});
      if (error) throw error;
    },
    finish(path, seconds) {
      if (stamps.length < 2) throw new Error('CDP 未收到足够的视频帧');
      const captured = stamps.at(-1) - stamps[0];
      const gaps = stamps.slice(1).map((stamp, index) => stamp - stamps[index]);
      const vfr = stamps.flatMap((stamp, index) => {
        const from = index ? Math.max(stamp, time) : time;
        const to = Math.min(stamps[index + 1] ?? time + seconds, time + seconds);
        return ['file ' + frameName(index), 'option framerate 1000', 'duration ' + Math.max(.001, to - from).toFixed(6)];
      });
      // 重新列出末帧，使 concat demuxer 保留末帧时长。
      vfr.push('file ' + frameName(stamps.length - 1), 'option framerate 1000');
      writeFileSync(join(dir, 'frames.ffconcat'), ['ffconcat version 1.0', ...vfr, ''].join('\n'));
      ffmpeg(['-f', 'concat', '-safe', '0', '-i', join(dir, 'frames.ffconcat'), '-t', String(seconds),
        '-vf', 'fps=60,scale=1920:1080:flags=lanczos:out_range=tv,setsar=1', ...videoArgs, path]);
      return {
        frames: stamps.length, fps: number(stamps.length / seconds),
        activeFps: number((stamps.length - 1) / captured), maxGapMs: number(1_000 * Math.max(...gaps)),
        firstFrameSeconds: number(stamps[0] - time), lastFrameSeconds: number(stamps.at(-1) - time),
      };
    },
  };
}

export function createAvRecorder(dir, crop) {
  if (process.platform !== 'darwin') throw new Error('AVFoundation 需要 macOS');
  if (!/^\d+:\d+:\d+:\d+$/.test(crop ?? '') || crop.split(':').slice(0, 2).some(value => Number(value) < 16)) {
    throw new Error('使用 --crop 宽:高:左:顶 指定浏览器内容在屏幕录制中的像素范围');
  }
  let devices;
  try {
    execFileSync('ffmpeg', ['-hide_banner', '-f', 'avfoundation', '-list_devices', 'true', '-i', ''],
      { encoding: 'utf8', timeout: 8_000, stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (error) { devices = String(error.stderr); }
  const index = devices?.match(/\[(\d+)\] Capture screen 0(?:\r?\n|$)/)?.[1];
  if (!index) throw new Error('找不到 Capture screen 0，请检查屏幕录制权限');

  const raw = join(dir, 'avfoundation.mov');
  let child, finished, offset = 0, log = '';
  return {
    async start(seconds) {
      // 先裁切再写文件，原始录屏也只含用户指定的窗口内容。
      child = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'warning', '-nostdin', '-y',
        '-filter_threads', '2', '-stats_period', '0.05', '-progress', 'pipe:1',
        '-f', 'avfoundation', '-framerate', String(fps), '-pixel_format', 'uyvy422', '-capture_cursor', '0',
        '-i', index + ':none', '-t', String(seconds), '-vf', 'crop=' + crop + ',scale=1920:1080:flags=fast_bilinear:out_range=tv,setsar=1',
        '-fps_mode', 'vfr', ...videoArgs, '-tune', 'zerolatency', raw], { stdio: ['ignore', 'pipe', 'pipe'] });
      child.stderr.on('data', chunk => { log = (log + chunk).slice(-6000); });
      finished = new Promise(resolve => {
        child.once('error', error => resolve({ error: String(error) }));
        child.once('close', (code, signal) => resolve({ code, signal }));
      });
      let buffer = '';
      const firstFrame = new Promise(resolve => {
        child.stdout.on('data', chunk => {
          buffer = (buffer + chunk).slice(-4000);
          const time = buffer.match(/out_time_us=(\d+)\r?\n/)?.[1];
          if (time !== undefined) resolve({ time: Number(time) });
        });
      });
      let timer;
      const startup = new Promise(resolve => { timer = setTimeout(() => resolve({}), 6500); });
      const result = await Promise.race([firstFrame, startup, finished]);
      clearTimeout(timer);
      if (result.time === undefined) {
        child.kill('SIGINT');
        throw new Error('AVFoundation 未送达首帧：' + (result.error ?? log.trim()));
      }
      // 动作表从设备开始送帧后运行，转码时裁掉握手期间的帧。
      offset = Math.max(0, result.time / 1_000_000 - 1 / fps);
    },
    cancel() { child?.kill('SIGINT'); },
    async stop() {
      if (!finished) return;
      const timer = setTimeout(() => child.kill('SIGINT'), 2300);
      const killTimer = setTimeout(() => child.kill('SIGKILL'), 4500);
      const result = await finished;
      clearTimeout(timer);
      clearTimeout(killTimer);
      if (result.code !== 0 && result.code !== 255) {
        throw new Error('屏幕录制失败，请检查窗口和录制权限：' + (result.error ?? (log.trim() || result.signal)));
      }
    },
    finish(path, seconds) {
      const info = probe(raw).streams.find(stream => stream.codec_type === 'video');
      ffmpeg(['-ss', String(offset), '-i', raw, '-t', String(seconds), '-vf', 'fps=60,tpad=stop_mode=clone:stop_duration=2', ...videoArgs, path]);
      return { frames: Number(info.nb_frames), fps: number(Number(info.nb_frames) / Number(info.duration)),
        prerollSeconds: number(offset), crop };
    },
  };
}
