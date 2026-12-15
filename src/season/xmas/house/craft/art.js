import { CanvasTexture, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from 'three';
import { traceCut, unpack, wedge } from './state.js';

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
  c.fillStyle = '#fffaf0';
  c.fill();
  c.clip();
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

export function drawBauble(c, b, year) {
  c.save();
  c.fillStyle = '#d6aa54';
  c.fillRect(107,17,42,29);
  c.strokeStyle = '#ffdda0';
  c.lineWidth = 3;
  c.beginPath();
  c.arc(128,13,11,0,2*Math.PI);
  c.stroke();
  const glass = c.createRadialGradient(92,80,8,135,132,117);
  glass.addColorStop(0,'#fff2ce');
  glass.addColorStop(.29,colors[b.color]);
  glass.addColorStop(.83,'#251522');
  glass.addColorStop(1,colors[b.color]);
  circle(c,128,137,108,glass);
  c.clip();
  circle(c,85,75,10,'#fff7ddba');
  circle(c,105,61,4,'#fff7ddcd');
  lettering(c,b,year);
  c.restore();
}

function lettering(c, b, year) {
  c.fillStyle = '#ffe6aa';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = '34px ' + fonts[b.hand];
  c.fillText(year || b.text,128,140,181);
  if (!year) for (const [x,y] of b.dots) circle(c,x,y,4,'#ffe2a0');
}

// 树上的车削玻璃自行反光，画布上只留漆色和手绘字点。
export function drawBaublePaint(c, b) {
  c.save();
  c.fillStyle = colors[b.color];
  c.fillRect(0, 0, 256, 256);
  lettering(c,b);
  c.restore();
}

export function paintTile(c, x, y, size, draw) {
  c.save();
  c.translate(x - size / 2, y - size / 2);
  c.scale(size/256,size/256);
  draw(c);
  c.restore();
}

export function decal(parent, name, width, height, pixels, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = pixels;
  canvas.height = Math.round(pixels * height / width);
  draw(canvas.getContext('2d'));
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  const mesh = new Mesh(new PlaneGeometry(width,height),new MeshBasicMaterial({ map, transparent:true, alphaTest:.15 }));
  mesh.name = name;
  parent.add(mesh);
  return mesh;
}

export function clearDecals(meshes) {
  for (const mesh of meshes) {
    mesh.removeFromParent();
    mesh.userData.disposePaint?.();
    mesh.traverse(part => {
      part.geometry?.dispose();
      part.material?.map?.dispose();
      part.material?.dispose();
    });
  }
  meshes.length = 0;
}
