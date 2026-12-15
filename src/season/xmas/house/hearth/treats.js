import { BufferAttribute, CanvasTexture, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { plane } from '../room-parts.js';
import { canvasSurface, mulberry32 } from '../room-materials.js';

const brass = 0xc99348, cream = 0xffecc3, holly = 0x286151, red = 0xae3440;
export const plateSpot = [-1.41, .19, -2.087];
// 信封斜靠在相框和座钟之间，右侧留给雪景球和八音盒。
export const letterSpot = [-1.12, 1.596, -2.085];

// 盘子、空杯和点心痕迹共用同一位置。杯身由分片瓷壁围出空心。
export function layPlate(solids, kind, cookies) {
  const put = solids.local(...plateSpot, .18);
  if (kind === 'note') {
    put('box', cream, 0, .025, 0, .34, .01, .21, 0, .14);
    for (let i = 0; i < 3; i++) put('box', 0x674333, -.03, .036 - i * .004, -.043 + i * .032,
      i === 2 ? .09 : .19, .006, .008, 0, .14);
    put('cylinder', red, .097, .023, .056, .045, .01, .045);
    return;
  }
  put('cylinder', cream, 0, .01, 0, .384, .018, .384);
  put('ring', holly, 0, .021, 0, .381, .381, .062, 0, Math.PI / 2);
  put('ring', brass, 0, .022, 0, .347, .347, .051, 0, Math.PI / 2);
  if (kind === 'empty') return;
  const trace = kind.endsWith('-traces'), tea = kind.startsWith('uk');
  const glaze = tea ? red : holly;
  const cx = -.077, cz = -.061;
  put('cylinder', cream, cx, .029, cz, .125, .019, .125);
  for (let i = 0; i < 16; i++) {
    const a = i * Math.PI / 8;
    put('box', glaze, cx + .06 * Math.sin(a), .098, cz + .06 * Math.cos(a), .025, .146, .009, 0, 0, a);
  }
  put('ring', cream, cx, .171, cz, .135, .135, .091, 0, Math.PI / 2);
  put('ring', glaze, cx - .067, .092, cz, .094, .099, .153);
  if (!trace) put('cylinder', tea ? 0x824321 : 0xfff9e7, cx, .153, cz, .111, .01, .111);
  if (tea) {
    if (trace) {
      for (let i = 0; i < 6; i++) put('box', i % 2 ? 0x9a4c21 : 0xe2994a, .052 + i * .017, .048,
        -.056, .019, .04, .018 + i * .012);
    } else {
      put('shade', 0xc67a37, .08, .049, -.044, .17, .061, .17, 0, Math.PI);
      put('cylinder', 0x713223, .08, .082, -.044, .137, .008, .137);
      for (let i = 0; i < 3; i++) put('box', 0xffcd74, .08, .091, -.044, .134, .019, .03, 0, 0, i * Math.PI / 3);
    }
  } else if (!trace) {
    cookies.forEach((cookie, i) => {
      const x = .065 + .035 * (i % 2), y = .032 + i * .022;
      put(cookie === 2 ? 'box' : 'cylinder', [0xd6984c, 0xa6572a, 0xf0bb6c][cookie],
        x, y, -.078 + i * .042, .113, .025, .1, 0, 0, .42);
      for (let n = -1; n <= 1; n++) put('ball', cookie === 0 ? cream : 0x773314,
        x + n * .024, y + .015, -.062 + i * .042, .013, .009, .013);
    });
  }
  if (trace) for (let i = 0; i < 13; i++) {
    put('leaf', i % 2 ? 0x85441d : 0xd98938, .022 + i * .097 % .093, .026, .068 * Math.sin(i * 5), .019, .014, .016);
  }
  if (trace) {
    put('shade', 0xff8427, -.035, .048, .084, .065, .102, .065, Math.PI / 2);
    for (let i = 0; i < 3; i++) put('leaf', 0xffab40, .019 + .005 * (i % 2), .048, .068 + .015 * i, .02, .026, .016);
  } else put('cone', 0xff8228, .016, .052, .084, .069, .225, .069, -Math.PI / 2);
  for (let i = -1; i <= 1; i++) put('leaf', holly, -.119, .058 + i * .017, .084 + i * .016, .086, .021, .023, -i * .44);
}

export function morningLetter(root) {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 224;
  const c = canvas.getContext('2d');
  c.fillStyle = '#fff1cc';
  c.fillRect(0, 0, 384, 224);
  c.lineWidth = 5;
  c.strokeStyle = '#c89c64';
  c.stroke(new Path2D('M0 224L180 91H204L384 224 M0 0L192 139L384 0'));
  c.translate(192, 127);
  c.fillStyle = '#af2330';
  c.beginPath();
  c.arc(0, 0, 38, 0, 2 * Math.PI);
  c.fill();
  c.strokeStyle = '#ffd89a';
  c.lineWidth = 3;
  for (let i = 0; i < 6; i++) {
    c.stroke(new Path2D('M0 0V-28M-7 -18L0 -12L7 -18'));
    c.rotate(Math.PI / 3);
  }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  const letter = plane(root, map, ...letterSpot, .279, .163);
  letter.rotation.z = -.08;
  letter.name = 'morning-envelope';
}

function soleTexture() {
  const surface = canvasSurface(128, 256);
  if (!surface) return null;
  const { ctx, map } = surface;
  const rng = mulberry32(32);
  // 独立的鞋跟和鞋头之间留白，在鞋底边缘擦出不规则的煤灰缺口。
  const heel = new Path2D('M34 165Q64 159 93 168L99 213Q99 237 67 240Q30 242 28 216Z');
  const toe = new Path2D('M26 149Q11 110 15 66Q19 25 50 16Q81 5 103 31Q120 51 115 105Q107 133 94 149L83 156Q53 147 26 149Z');
  for (const shape of [heel,toe]) {
    ctx.save();
    ctx.clip(shape);
    ctx.fillStyle = '#241b1ce7';
    ctx.fillRect(0, 0, 128, 256);
    ctx.globalCompositeOperation = 'destination-out';
    for (let y = 34; y < 238; y += 16) {
      ctx.fillStyle = '#0008';
      ctx.beginPath();
      ctx.moveTo(15,y);
      ctx.lineTo(64,y+9);
      ctx.lineTo(114,y-5);
      ctx.lineTo(114,y);
      ctx.lineTo(64,y+14);
      ctx.lineTo(15,y+5);
      ctx.fill();
    }
    for (let i = 0; i < 700; i++) {
      ctx.globalAlpha = .1 + rng() * .8;
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.ellipse(rng() * 128,rng() * 256,1 + rng() * 6,.5 + rng() * 3,rng() * 6,0,Math.PI*2);
      ctx.fill();
    }
    ctx.restore();
  }
  return map;
}

export function bootprints(solids) {
  const map = soleTexture();
  if (!map) return;
  const path = [[-.66,-1.63],[-.45,-1.36],[-.51,-1.04],[-.24,-.86],[-.13,-.54],
    [.18,-.53],[.47,-.34],[.72,-.58],[.9,-.31],[.65,-.11],[.31,-.02],[.02,-.18],
    [-.29,-.21],[-.55,-.43],[-.79,-.7],[-.78,-1.04],[-.97,-1.31],[-.84,-1.62]];
  const stamps = path.map(([x,z],i) => {
    const [nx,nz] = path[i+1] || [-.78,-1.87];
    const stamp = new PlaneGeometry(.13,.253);
    if (i % 2) {
      const uv = stamp.attributes.uv;
      for (let j = 0; j < uv.count; j++) uv.setX(j,1-uv.getX(j));
    }
    stamp.rotateX(-Math.PI / 2).rotateY(Math.atan2(nx-x,nz-z) + Math.PI).translate(x,.033,z);
    const alpha = .9 - .48 * i / path.length;
    const tint = new Float32Array([1,1,1,alpha,1,1,1,alpha,1,1,1,alpha,1,1,1,alpha]);
    stamp.setAttribute('color', new BufferAttribute(tint,4));
    return stamp;
  });
  const print = new Mesh(mergeGeometries(stamps), new MeshBasicMaterial({
    map, transparent: true, depthWrite: false, vertexColors: true,
  }));
  print.name = 'sooty-bootprints';
  solids.root.add(print);
  for (const stamp of stamps) stamp.dispose();
}
