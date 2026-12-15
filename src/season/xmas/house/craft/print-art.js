import { traceCut, unpack, wedge } from './state.js';
import { contour, edition, gouge, inks, oval, paper, rng, type } from '../print-kit.js';

const sheets = [
  [[21,21],[235,21],[235,235],[21,235]],
  [[21,21],[235,21],[21,235]],
  [[128,13],[246,216],[10,216]],
  wedge,
];
export const colors = ['#a73544','#19604c','#3f6593','#ab682f','#6f416b','#438489'];
export const fonts = ['"IM Fell English", "LXGW WenKai Screen", serif', 'Kalam, "LXGW WenKai Screen", cursive',
  '"Avenir Next", "LXGW WenKai Screen", sans-serif'];

export function drawFold(c, fold, cuts, pending) {
  c.save();
  traceCut(c, sheets[fold]);
  c.clip();
  c.drawImage(edition('fold-paper',256,256,ctx => paper(ctx,256,256,rng(519),{tone:'#f4ead6',laid:true})),0,0);
  if (fold < 3) {
    c.strokeStyle = '#ad9473';
    c.lineWidth = 1;
    c.setLineDash([4,4]);
    c.beginPath();
    c.moveTo(...sheets[fold][1]);
    c.lineTo(...(fold === 0 ? [21,235] : fold === 1 ? [21,128] : [128,13]));
    c.stroke();
  }
  c.lineJoin = 'round';
  c.lineWidth = 2;
  c.globalCompositeOperation = 'destination-out';
  for (const cut of cuts) {
    traceCut(c, cut);
    c.fill();
    c.stroke();
  }
  c.globalCompositeOperation = 'source-atop';
  c.strokeStyle = '#fffaf1';
  c.lineWidth = 3.4;
  for (const cut of cuts) {
    traceCut(c,cut);
    c.stroke();
  }
  if (pending) {
    c.globalCompositeOperation = 'source-over';
    c.strokeStyle = '#953728';
    traceCut(c, pending);
    c.stroke();
  }
  c.restore();
}

// 每瓣以同一个纸尖为轴，预览、贴窗和城市挂件复用此渲染。
export function drawFlake(c, encoded) {
  const cuts = unpack(encoded);
  c.save();
  c.translate(128,128);
  c.scale(.51,.51);
  for (let i = 0; i < 6; i++) {
    c.save();
    c.rotate(i * Math.PI / 3);
    c.translate(-128,-wedge[2][1]);
    drawFold(c, 3, cuts);
    c.restore();
  }
  c.restore();
}

function circle(c, x, y, radius, tint) {
  c.fillStyle = tint;
  c.beginPath();
  c.arc(x, y, radius, 0, 2 * Math.PI);
  c.fill();
}

// 回顾册上的饰品采用单独的纸面小印，不把玻璃高光画进模型贴图。
export function drawBauble(c,b) {
  const random = rng(523), body = oval(128,137,104,103,random);
  c.save();
  c.fillStyle = inks.ochre;
  c.fill(contour([[107,18],[148,17],[150,47],[105,46]],random));
  c.fillStyle = colors[b.color];
  c.fill(body);
  gouge(c,body,random,{bounds:[28,37,198,204],angle:-.8,spacing:11,width:1.4});
  c.clip(body);
  lettering(c,b,b.text);
  c.restore();
}

function lettering(c,b,text,dots = b.dots) {
  type(c,text,128,147,rng(188),{size:34,align:'center',width:181,font:fonts[b.hand],color:'#ffe6aa'});
  for (const [x,y] of dots) circle(c,x,y,4,'#ffe2a0');
}

// 树上的车削玻璃自行反光，UV 的正面沿用存档里的 256 像素坐标。
export function drawBaublePaint(c,b,year) {
  c.save();
  c.fillStyle = colors[b.color];
  c.fillRect(0,0,256,256);
  if (year == null) lettering(c,b,b.text);
  else {
    // 背面的年份经球体旋转后仍按正向读。
    c.translate(256,0);
    c.scale(-1,1);
    lettering(c,b,year,[]);
  }
  c.restore();
}

export function disposeCraftPreview(preview,light,materials) {
  light?.removeFromParent();
  if (!preview) return;
  const { group } = preview;
  group.removeFromParent();
  const owned = new Set();
  group.traverse(part => {
    part.userData.disposePaint?.();
    if (part.geometry) owned.add(part.geometry);
    if (part.material && !materials.owns(part.material)) {
      if (part.material.map) owned.add(part.material.map);
      owned.add(part.material);
    }
  });
  for (const resource of owned) resource.dispose();
}
