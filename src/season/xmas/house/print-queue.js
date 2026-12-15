import { drawCard } from './card-art.js';
import { drawStory } from './sofa/illustrations.js';
import { sheet } from './print-kit.js';

// 字体留在文档线程，只有纸浆、刻痕与各色版交给工作线程。
export function makePrintQueue(signal, sample) {
  const pending = new Map(), cache = new Map(), checked = new Set();
  let worker, attempted = false, ticket = 0;

  function finish({ id,image,ms,hashes }) {
    const job = pending.get(id);
    if (!job) { image?.close(); return; }
    pending.delete(id);
    if (image) {
      sample?.(job.key,ms,'worker',undefined,undefined,hashes);
      job.resolve(image);
    } else job.resolve(job.draw());
  }

  function stop() {
    worker?.terminate();
    worker = undefined;
    for (const [id,job] of pending) {
      if (signal.aborted) job.resolve(null);
      else finish({id});
    }
    pending.clear();
  }

  signal.addEventListener('abort',() => {
    stop();
    for (const image of cache.values()) void image.then(value => value?.close?.());
    cache.clear();
  }, {once:true});

  return function print(kind,motif,page = 0,scale = 2) {
    const key = [kind,motif,page,scale].join('/');
    if (cache.has(key)) return cache.get(key);
    if (!attempted) {
      attempted = true;
      if (typeof OffscreenCanvas === 'function' && typeof Worker === 'function') {
        try {
          worker = new Worker(new URL('./print-worker.js',import.meta.url),{type:'module'});
          worker.onmessage = event => finish(event.data);
          worker.onerror = stop;
        } catch {
          worker = undefined;
        }
      }
    }
    const w = 320*scale, h = (kind === 'story' ? 320 : 390)*scale;
    const draw = () => {
      const start = performance.now();
      const canvas = sheet(w,h), c = canvas.getContext('2d');
      const render = ctx => kind === 'story' ? drawStory(ctx,motif,page) : drawCard(ctx,motif,scale);
      render(c);
      sample?.(key,performance.now()-start,'main',canvas,render);
      return canvas;
    };
    const result = new Promise(resolve => {
      if (signal.aborted) return resolve(null);
      if (!worker) return resolve(draw());
      const id = ++ticket;
      pending.set(id,{key,draw,resolve});
      const audit = !!sample && !checked.has(kind);
      if (audit) checked.add(kind);
      worker.postMessage({id,kind,motif,page,w,h,audit});
    });
    cache.set(key,result);
    // 24 张小卡加少量近期大版。移除时由浏览器在调用者用完图像后释放内存。
    if (cache.size > 34) cache.delete(cache.keys().next().value);
    return result;
  };
}
