import { contour, edition, gouge, ink, inks, knit, paper, rng, sheet, star, stitch } from '../print-kit.js';
import { parts } from '../room-parts.js';
import { CanvasTexture, Group, Mesh, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace, Vector2 } from 'three';
import { withHouseType } from '../interface.js';

const fabrics = {
  fair:[inks.red,inks.paper], cable:['#b8a381','#dac9a5'],
  plain:[inks.mist,inks.mist], felt:[inks.red,inks.paper], patch:[inks.pine,inks.ochre,inks.red,inks.mist,inks.grey],
};
export const hookX = hook => -1.432 + .369 * hook;

function knitStocking(c,fabric,full) {
  const color = fabrics[fabric], random = rng(614);
  const body = new Path2D('M33 80Q95 71 176 80L'+(full ? '192 213' : '162 222')+
    'Q158 243 211 261C280 282 244 378 186 380L64 338Q16 318 20 275Z');
  c.save();
  c.clip(body);
  if (fabric === 'felt') paper(c,256,392,random,{tone:color[0],fiber:.29});
  else knit(c,(i,j) => {
    if (fabric === 'fair') {
      const row = j%14, diamond = Math.abs(i%8-4)+Math.abs(row-8);
      return color[Number(row === 1 || row === 3 || diamond < 4 && diamond > 1)];
    }
    if (fabric === 'patch') return color[Math.min(4,(i<19 ? 0 : 1)+2*Math.floor(j/23))];
    return color[Math.floor((i+Math.round(2*Math.sin(j*.27)))%8+8)%8<5 ? 1 : 0];
  },random,{cell:6});
  if (fabric === 'patch') {
    for (const y of [138,276]) {
      for (let x=21;x<247;x+=22) {
        c.fillStyle = '#efe6d282';
        c.fill(star(x,y-28,6,random));
      }
      stitch(c,[[0,y],[260,y+3]],random,{step:5});
    }
    stitch(c,[[114,81],[115,137],[114,275]],random,{step:5});
  }
  if (fabric === 'felt') {
    c.fillStyle = color[1];
    c.save();
    c.translate(105,178);
    for (let i=0;i<6;i++) {
      c.rotate(Math.PI/3);
      c.fill(contour([[-3,0],[-3,-15],[-15,-27],[-13,-32],[-3,-23],[-2,-43],
        [3,-43],[4,-24],[13,-32],[16,-27],[4,-15],[4,0]],random));
    }
    c.restore();
    stitch(c,[[36,92],[29,149],[25,224],[24,284],[44,321],[98,342],[150,361],[192,375],
      [219,362],[237,336],[242,305],[226,277],[190,260],[168,245],[163,224],[174,84]],random,{kind:'blanket'});
  }
  c.fillStyle = '#261e1b35';
  c.fill(new Path2D('M30 111L52 104Q33 277 53 305L198 371 184 378 58 335Q13 321 20 275Z'));
  c.restore();
  c.save();
  c.strokeStyle = color[0];
  c.lineWidth = 8;
  c.beginPath();
  c.moveTo(84,47);
  c.quadraticCurveTo(42,-5,76,12);
  c.quadraticCurveTo(95,20,104,45);
  c.stroke();
  if (full) {
    c.fillStyle = inks.red;
    c.fill(contour([[91,51],[101,8],[126,16],[118,53]],random));
    c.strokeStyle = inks.paper;
    c.beginPath();
    c.moveTo(145,49);
    c.lineTo(151,25);
    c.bezierCurveTo(162,1,193,12,179,30);
    c.stroke();
    c.setLineDash([6,7]);
    c.strokeStyle = inks.red;
    c.stroke();
  }
  c.restore();
  const cuff = contour([[20,43],[183,40],[195,110],[15,111]],random);
  c.save();
  c.clip(cuff);
  knit(c,i => i%4===0 ? '#bca788' : '#e5d5b3',random,{h:114,cell:5});
  c.restore();
  stitch(c,[[20,50],[185,48]],random,{step:5,color:inks.red});
  stitch(c,[[17,103],[192,102]],random,{step:5,color:inks.red});
}

function sewName(c,name) {
  if (!name) return;
  const mask = sheet(180,46), m = mask.getContext('2d');
  m.fillStyle = '#fff';
  m.font = '35px Kalam, "LXGW WenKai Screen", serif';
  m.textAlign = 'center';
  m.fillText(name,90,34,157);
  m.globalCompositeOperation = 'source-in';
  m.fillStyle = '#6e2a26';
  m.fillRect(0,0,180,46);
  m.globalCompositeOperation = 'source-atop';
  const random = rng(592);
  for (let y=3;y<43;y+=4) {
    stitch(m,[[0,y],[180,y-6]],random,{kind:'chain',color:'#b45243',step:4.5});
  }
  c.drawImage(mask,14,54);
}

export function embroider(canvas,fabric,name,full = false) {
  const c = canvas.getContext('2d');
  c.clearRect(0,0,256,392);
  c.drawImage(edition('stocking-'+fabric+'-'+full,256,392,ctx => knitStocking(ctx,fabric,full)),0,0);
  sewName(c,name);
}

export function hangModel(parent, sock, label, full, fresh, materials) {
  const pivot = new Group(), canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 392;
  embroider(canvas, sock.fabric, '', full);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const geo = new PlaneGeometry(.347, .534, 8, 8);
  const vertices = geo.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i), y = vertices.getY(i);
    vertices.setZ(i, (full ? .078 : .022) * Math.cos((x + .025) * 10) * Math.cos(y * 5));
  }
  geo.computeVertexNormals();
  const normalMap = sock.fabric === 'cable' ? materials?.texture('cableNormal') : null;
  const mesh = new Mesh(geo, new MeshStandardMaterial({
    map:texture, normalMap, normalScale:new Vector2(.58,.58), roughness:.91, alphaTest:.48,
  }));
  mesh.position.set(.046, -.238, 0);
  pivot.position.set(hookX(sock.hook), 1.302, -2.025);
  pivot.name = 'stocking-' + sock.hook;
  pivot.add(mesh);
  parent.add(pivot);
  let typeReady = false;
  withHouseType('Kalam', label, () => {
    typeReady = true;
    if (!fresh && pivot.parent) {
      embroider(canvas, sock.fabric, label, full);
      texture.needsUpdate = true;
    }
  });
  if (!fresh) return;
  const letters = [...label];
  let elapsed = 0, written = 0;
  return dt => {
    elapsed += dt;
    const n = Math.min(letters.length, Math.ceil(elapsed / .8 * letters.length));
    if (typeReady && n !== written) {
      written = n;
      embroider(canvas, sock.fabric, letters.slice(0, n).join(''), full);
      texture.needsUpdate = true;
    }
    pivot.rotation.z = Math.sin(elapsed * 9) * .19 * Math.exp(-elapsed * 2.7);
    return elapsed < 2 || !typeReady;
  };
}

// 茶几中央留在书和杯子之间的空处。先绕竖轴自转，末段进动幅度增大。
export function createSpinningTop(root) {
  const batch = parts(root), put = batch.local();
  root.name = 'wooden-spinning-top';
  root.visible = false;
  root.position.set(-1.428, .493, .199);
  put('cone', 0xb24328, 0, .066, 0, .184, .132, .184, Math.PI);
  put('cylinder', 0xf3bd64, 0, .133, 0, .185, .022, .185);
  put('shade', 0x246657, 0, .159, 0, .18, .033, .18);
  put('cylinder', 0xedb35e, 0, .192, 0, .036, .071, .036);
  for (let i = 0; i < 3; i++) {
    const a = i * 2 * Math.PI / 3;
    put('leaf', 0xffebae, .074 * Math.sin(a), .159, .074 * Math.cos(a), .033, .027, .033);
  }
  batch.bake();
  let t = 5;
  return {
    start() { t = 0; root.visible = true; },
    update(dt) {
      if (t === 5) return;
      t = Math.min(t + dt, 5);
      root.rotation.set(0, 28 * t * (1 - t / 10), .085 + .53 * (t / 5) ** 8, 'YXZ');
    },
  };
}

// 拆袜时的掌心压在针织衬纸上，掌纹由尖头刻刀留白。
export function drawPalm(canvas) {
  edition('stocking-palm',420,480,c => {
    const random = rng(703);
    knit(c,(x,y) => (x+2*y)%21<3 ? '#c1ad90' : '#dfcfaa',random,{w:420,h:480,cell:8});
    const hand = new Path2D('M124 420L118 382Q64 355 51 302L18 190Q8 161 35 148Q52 144 64 161L100 218L87 91Q84 64 109 59Q132 54 141 81L162 167 167 48Q169 17 193 18Q217 19 221 47L223 164 250 71Q259 45 281 53Q301 61 295 87L268 219 329 159Q352 137 369 156Q383 173 364 191L313 256Q312 321 275 372L280 415Z');
    ink(c,hand,'#cf9b71',random,{coverage:1,bounds:[15,15,365,405]});
    gouge(c,hand,random,{bounds:[35,146,296,221],angle:-.45,spacing:9,width:1.65,color:'#f4d3a5'});
    c.save();
    c.clip(contour([[113,394],[279,366],[302,480],[107,480]],random));
    c.translate(106,367);
    knit(c,(x,y) => x%10===0 || y%5===0 ? inks.pine : inks.red,random,{w:204,h:120,cell:8});
    c.restore();
  },canvas);
}

export function drawTreasure(canvas,id) {
  edition('stocking-treasure-'+id,100,100,c => {
    const random = rng(973);
    const shapes = {
      cane:'M35 93Q29 93 29 85V30Q29 7 52 7Q76 7 77 32L77 39Q75 49 63 47L61 29Q59 20 51 21Q44 22 44 31V84Q43 93 35 93Z',
      top:'M45 7H55V24Q80 26 89 44Q88 66 66 75Q54 82 52 91H48Q48 84 36 77Q13 67 12 48Q16 30 45 24Z',
      walnut:'M15 40Q22 25 34 23Q43 9 56 19Q72 16 79 28Q94 35 88 53Q92 71 77 75Q71 89 54 84Q40 90 28 78Q12 78 14 61Q5 51 15 40Z',
      coins:'M43 39A20 20 0 1 0 3 39A20 20 0 1 0 43 39M93 42A23 23 0 1 0 47 42A23 23 0 1 0 93 42M69 71A23 23 0 1 0 23 71A23 23 0 1 0 69 71',
      orange:'M53 24Q58 11 77 11Q73 24 57 26Q89 29 91 51Q89 81 61 85Q30 92 16 70Q5 46 26 32Q37 26 53 24Z',
    };
    const shape = new Path2D(shapes[id]);
    ink(c,shape,id === 'cane' ? inks.red : '#a8673a',random,{coverage:1,bounds:[0,0,100,100]});
    gouge(c,shape,random,{bounds:[0,0,100,100],angle:.44,spacing:5,width:1.3,color:inks.paper});
  },canvas);
}
