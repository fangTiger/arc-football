import { mulberry32 } from './room-random.js';

export const rng = mulberry32;
export const inks = {
  blue: '#26324a', red: '#a8443a', pine: '#3d5a4c', ochre: '#c8913f', mist: '#7e97a8',
  paper: '#efe6d2', grey: '#d9cdb5', kraft: '#b8946a',
};

export function sheet(w, h = w) {
  const canvas = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(w,h) : document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

export function paper(c, w, h, random, {tone = inks.paper, fiber = .06, laid = false} = {}) {
  c.save();
  c.fillStyle = tone;
  c.fillRect(0,0,w,h);
  // 两层低对比度纸浆斑，纤维横跨纸浆斑的边界。
  for (const size of [34,13]) {
    for (let y = -size/2; y < h; y += size) for (let x = -size/2; x < w; x += size) {
      c.globalAlpha = random() * .026;
      c.fillStyle = random() < .5 ? '#513d29' : '#fff9e8';
      c.beginPath();
      c.ellipse(x+size*random(),y+size*random(),size,size*.62,0,0,Math.PI*2);
      c.fill();
    }
  }
  c.globalAlpha = fiber;
  for (let i=0; i<630; i++) {
    const x = random()*w, y = random()*h, d = 4 + random()*8;
    c.strokeStyle = i % 3 ? '#513d29' : '#fff9e8';
    c.lineWidth = .25 + random()*.62;
    c.beginPath();
    c.moveTo(x,y);
    c.quadraticCurveTo(x+d*.48,y+random()*3-1.5,x+d,y+random()*4-2);
    c.stroke();
  }
  if (laid) {
    c.globalAlpha = .035;
    c.fillStyle = '#513d29';
    for (let x=13; x<w; x+=26) c.fillRect(x,0,1,h);
  }
  c.restore();
}

export function rough(points, random, {amp = 1.1, step = 3} = {}) {
  const edge = [];
  for (const [i,[x,y]] of points.entries()) {
    const [nx,ny] = points[(i+1)%points.length];
    const dx = nx-x, dy = ny-y, length = Math.hypot(dx,dy);
    const count = Math.ceil(length/step);
    for (let k=0; k<count; k++) {
      const cut = k ? (random()*2-1)*amp : 0;
      edge.push([x+dx*k/count-dy/length*cut,y+dy*k/count+dx/length*cut]);
    }
  }
  return edge;
}

export function contour(points, random, options) {
  const path = new Path2D();
  rough(points,random,options).forEach(([x,y],i) => i ? path.lineTo(x,y) : path.moveTo(x,y));
  path.closePath();
  return path;
}

export function oval(x,y,rx,ry,random) {
  return contour(Array.from({length:48},(_,i) => {
    const a = i*Math.PI/24;
    return [x+rx*Math.cos(a),y+ry*Math.sin(a)];
  }),random,{amp:Math.min(.8,rx*.13),step:4});
}

export function star(x,y,r,random) {
  return contour(Array.from({length:8},(_,i) => {
    const a = i*Math.PI/4, reach = i%2 ? r*.28 : r;
    return [x+Math.sin(a)*reach*.72,y+Math.cos(a)*reach];
  }),random,{amp:.45});
}

export function register(count, random, {max = 1.5} = {}) {
  const offset = scale => (random()*2-1)*scale;
  return Array.from({length:count},(_,i) => i ? {x:offset(max),y:offset(max),angle:offset(Math.PI/1200)} :
    {x:0,y:0,angle:0});
}

// 每一色版统一漏墨；同色细线留出压版时积墨的边缘。
export function ink(c, path, color, random, {coverage = .93, speckle = .5, bounds, rule = 'nonzero'} = {}) {
  c.save();
  c.fillStyle = color;
  c.globalAlpha *= coverage;
  c.fill(path,rule);
  c.clip(path,rule);
  c.strokeStyle = color;
  c.lineWidth = 1.5;
  c.globalAlpha *= .25;
  c.stroke(path);
  if (bounds && speckle) {
    const [x,y,w,h] = bounds;
    c.globalCompositeOperation = 'destination-out';
    c.globalAlpha = .44;
    c.beginPath();
    for (let i=0; i<w*h*speckle*.026; i++) {
      const px = x+random()*w, py = y+random()*h;
      c.moveTo(px,py);
      c.lineTo(px+.4+random()*1.8,py-.3);
      c.lineTo(px+.5,py+.35+random()*.7);
    }
    c.fill();
  }
  c.restore();
}

export function gouge(c, path, random, {angle = -.35, spacing = 5, width = 1.6, taper = true,
  bounds = [0,0,320,320], color = inks.paper, rule = 'nonzero'} = {}) {
  const [x,y,w,h] = bounds, span = Math.hypot(w,h)*.71;
  c.save();
  c.clip(path,rule);
  c.translate(x+w/2,y+h/2);
  c.rotate(angle);
  c.fillStyle = color;
  c.beginPath();
  for (let row=-span; row<span; row+=spacing) for (let col=-span; col<span; col+=29) {
    const start = col+random()*14, end = start+9+random()*17, mid = row+random()*2;
    c.moveTo(start,mid);
    c.lineTo(taper ? start+3 : start,mid-width*.5);
    c.lineTo(taper ? end-4 : end,mid-width*.36);
    c.lineTo(end,mid);
    c.lineTo(start+5,mid+width*.5);
  }
  c.fill();
  c.restore();
}

export function stipple(c, path, random, {density = .06, bounds, color = inks.paper} = {}) {
  const [left,top,w,h] = bounds;
  const step = 1/Math.sqrt(density);
  c.save();
  c.clip(path);
  c.fillStyle = color;
  c.beginPath();
  // 每个网格的中心区域只落一点，保留点间空隙。
  for (let y=top; y<top+h; y+=step) for (let x=left; x<left+w; x+=step) {
    const px = x+step*(.23+random()*.54), py = y+step*(.23+random()*.54);
    const r = .6+random();
    c.moveTo(px+r,py);
    c.arc(px,py,r,0,Math.PI*2);
  }
  c.fill();
  c.restore();
}

export function type(c, text, x, y, random, {size = 24, font = '"IM Fell English", "LXGW WenKai Screen", serif',
  color = inks.blue, align = 'left', width} = {}) {
  c.save();
  c.fillStyle = color;
  c.textAlign = align;
  c.font = size+'px '+font;
  if (width == null) c.fillText(text,x,y);
  else c.fillText(text,x,y,width);
  const extent = Math.min(width ?? Infinity,c.measureText(text).width);
  const left = x - (align === 'center' ? extent/2 : align === 'right' ? extent : 0);
  c.fillStyle = inks.paper;
  c.globalAlpha = .24;
  for (let i=0;i<extent*.8;i++) c.fillRect(left+random()*extent,y-random()*size,.5+random(),.55);
  c.restore();
}

export function stitch(c, points, random, {kind = 'running', color = inks.paper, step = 6} = {}) {
  c.save();
  for (let i=1;i<points.length;i++) {
    const [ax,ay] = points[i-1], [bx,by] = points[i];
    const distance = Math.hypot(bx-ax,by-ay);
    const angle = Math.atan2(by-ay,bx-ax);
    for (let d=step/2;d<distance;d+=step) {
      c.save();
      c.translate(ax+(bx-ax)*d/distance,ay+(by-ay)*d/distance);
      c.rotate(angle+(random()-.5)*.15);
      c.beginPath();
      if (kind === 'chain') c.ellipse(0,0,step*.46,1.55,0,0,Math.PI*2);
      else {
        c.moveTo(-step*.32,kind === 'blanket' ? -3 : 0);
        c.lineTo(-step*.32,0);
        c.lineTo(step*.32,0);
      }
      c.lineWidth = 2.4;
      c.strokeStyle = '#2a1a1466';
      c.translate(0,1);
      c.stroke();
      c.translate(0,-1);
      c.lineWidth = 1.7;
      c.strokeStyle = color;
      c.stroke();
      c.translate(0,-.6);
      c.lineWidth = .55;
      c.strokeStyle = '#fff8e7a6';
      c.stroke();
      c.restore();
    }
  }
  c.restore();
}

export function knit(c, chart, random, {w = 256, h = 392, cell = 6} = {}) {
  c.save();
  for (let j=0;j<h/cell;j++) for (let i=0;i<w/cell;i++) {
    const x = (i+.5)*cell, y = j*cell, color = chart(i,j);
    c.globalAlpha = 1;
    c.fillStyle = color;
    c.fillRect(x-cell*.52,y,cell*1.04,cell+1);
    for (const sign of [-1,1]) {
      c.beginPath();
      c.ellipse(x+sign*cell*.2,y+cell*.47,cell*.16,cell*.42,sign*(.48+random()*.13),0,Math.PI*2);
      c.fillStyle = sign < 0 ? '#2118173b' : '#fff8e466';
      c.globalAlpha = .5+random()*.48;
      c.fill();
    }
  }
  c.restore();
}

// 同一张版只保留一份像素。访问顺序更新，避免通读故事书时累积无上限。
const editions = new Map();
export function edition(id, w, h, draw, target) {
  let art = editions.get(id);
  if (art) editions.delete(id);
  else {
    const start = performance.now();
    art = sheet(w,h);
    draw(art.getContext('2d'),w,h);
    globalThis.__debug?.housePrintSample?.(id,performance.now()-start,'main',art,draw);
  }
  editions.set(id,art);
  if (editions.size > 12) editions.delete(editions.keys().next().value);
  if (target) {
    target.width = w;
    target.height = h;
    target.getContext('2d').drawImage(art,0,0);
  }
  return art;
}

export function pixelHash(canvas) {
  const {data} = canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height);
  let hash = 2166136261;
  for (const byte of data) hash = Math.imul(hash ^ byte,16777619);
  return (hash >>> 0).toString(16).padStart(8,'0');
}
