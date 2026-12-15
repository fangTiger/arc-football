import { buildings } from './cards-data.js';
import { contour, gouge, ink, inks, oval, paper, register, rng, sheet, star, stipple, type } from './print-kit.js';

const motifs = Object.keys(buildings);
const palettes = [
  [inks.blue,inks.ochre,inks.mist],[inks.pine,inks.red,inks.ochre],[inks.red,inks.blue,inks.ochre],
  [inks.blue,inks.mist,inks.red],[inks.red,inks.ochre,inks.pine],[inks.pine,inks.mist,inks.ochre],
  [inks.pine,inks.ochre,inks.red],[inks.red,inks.blue,inks.mist],[inks.blue,inks.ochre,inks.red],
];

// 三种开版方式轮换；建筑、灯影和前景各刻一版。
export function drawCard(c,id,scale = 2) {
  const index = motifs.indexOf(id), random = rng(3113+index), layout = index%3;
  const [dark,light,mid] = palettes[index%palettes.length];
  const tone = [inks.paper,inks.grey,inks.kraft][(index+Math.floor(index/3))%3];
  c.scale(scale,scale);
  paper(c,320,390,random,{tone,laid:index%4===1});
  const bed = layout === 2 ? oval(160,169,127,128,random) : contour(layout ?
    [[19,77],[302,78],[300,269],[18,271]] : [[28,24],[292,25],[293,293],[27,294]],random);
  const plate = sheet(320*scale,390*scale), p = plate.getContext('2d');
  p.scale(scale,scale);
  const offsets = register(3,random);
  ink(p,bed,mid,random,{coverage:.74,bounds:[18,24,284,274]});
  p.save();
  p.clip(bed);
  p.translate(offsets[1].x,offsets[1].y);
  p.rotate(offsets[1].angle);
  const moon = oval(layout === 1 ? 234 : 112,layout === 1 ? 123 : 88,layout === 2 ? 25 : 32,30,random);
  ink(p,moon,light,random);
  gouge(p,moon,random,{bounds:[63,55,217,98],spacing:4,width:.9,color:tone});
  stipple(p,bed,random,{bounds:[20,24,280,174],density:.009,color:tone});
  for (let i=0;i<7;i++) p.fill(star(32+i*41,67+random()*87,3+random()*5,random));
  const drift = contour([[13,227],[86,199],[125,212],[190,179],[235,210],[304,193],[312,306],[10,306]],random);
  ink(p,drift,light,random,{coverage:.87,bounds:[13,179,300,127]});
  gouge(p,drift,random,{bounds:[13,180,300,126],spacing:6,width:1.2,color:tone});
  p.restore();
  p.save();
  p.clip(bed);
  p.translate(30+offsets[2].x,layout === 1 ? 92 : 105);
  p.rotate(offsets[2].angle);
  const facade = new Path2D(buildings[id]);
  ink(p,facade,dark,random,{coverage:.99,bounds:[0,10,260,150],rule:'evenodd'});
  gouge(p,facade,random,{bounds:[0,25,260,133],angle:-.17,spacing:5.8,width:1.1,color:tone,rule:'evenodd'});
  p.save();
  p.clip(facade,'evenodd');
  p.fillStyle = light;
  for (let row=0;row<3;row++) for (let col=0;col<13;col++) {
    if (random()<.3) continue;
    const x = 27+col*17, y = 86+row*19;
    p.fillRect(x,y,3+random()*4,5+random()*5);
  }
  p.restore();
  p.restore();
  c.drawImage(plate,0,0,320,390);
  for (const side of [-1,1]) {
    const x = 160+side*112;
    c.fillStyle = dark;
    c.fill(contour([[x,330],[x+side*17,328],[x+side*33,330],[x+side*16,331]],random));
    c.fill(star(x-side*5,330,5,random));
  }
}

export function cardTitle(c,id,title,city,scale) {
  const index = motifs.indexOf(id), random = rng(3113+index), layout = index%3;
  const [dark] = palettes[index%palettes.length];
  c.save();
  c.scale(scale,scale);
  if (layout === 1) type(c,city,160,56,random,{size:17,color:dark,align:'center'});
  type(c,title,160,layout === 1 ? 317 : 327,random,{size:34,color:dark,align:'center',width:270});
  if (layout !== 1) type(c,city,160,356,random,{size:17,color:dark,align:'center'});
  c.restore();
}

export function postalMark(c,city,date) {
  const random = rng(1225);
  c.scale(2,2);
  c.translate(49,38);
  c.rotate(-8*Math.PI/180);
  const ring = new Path2D();
  ring.addPath(oval(0,0,44,28,random));
  ring.addPath(oval(0,0,40,25,random));
  ring.addPath(oval(0,0,37,22,random));
  ring.addPath(oval(0,0,36,21,random));
  c.save();
  c.globalAlpha = .65;
  c.fillStyle = inks.blue;
  c.fill(ring,'evenodd');
  type(c,city,0,-2,random,{size:13,align:'center',width:64});
  type(c,date,0,13,random,{size:11,align:'center'});
  for (let i=0;i<3;i++) {
    const y=i*6-8;
    c.fill(contour([[40,y],[58,y+3],[78,y],[96,y+1],[76,y+1.6],[58,y+4.6],[40,y+1.6]],random));
  }
  c.restore();
}
