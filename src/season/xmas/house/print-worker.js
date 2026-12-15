import { pixelHash } from './print-kit.js';
import { drawCard } from './card-art.js';
import { drawStory } from './sofa/illustrations.js';

self.onmessage = ({data:{id,kind,motif,page,w,h,audit}}) => {
  try {
    const start = performance.now();
    const canvas = new OffscreenCanvas(w,h), c = canvas.getContext('2d');
    const draw = ctx => kind === 'story' ? drawStory(ctx,motif,page) : drawCard(ctx,motif,w/320);
    draw(c);
    const ms = performance.now()-start;
    let hashes;
    if (audit) {
      const repeat = new OffscreenCanvas(w,h);
      draw(repeat.getContext('2d'));
      hashes = [pixelHash(canvas),pixelHash(repeat)];
    }
    const image = canvas.transferToImageBitmap();
    self.postMessage({id,image,ms,hashes},[image]);
  } catch {
    self.postMessage({id});
  }
};
