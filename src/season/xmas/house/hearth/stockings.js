import { parts } from '../room-parts.js';
import { CanvasTexture, Group, Mesh, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace } from 'three';
import { withHouseType } from '../interface.js';

const wool = {
  fair: ['#1f5348', '#ffefcf', '#c3463a'], cable: ['#b58548', '#ffe5ac', '#78512e'],
  felt: ['#ac2a37', '#fff9e4', '#ecbc91'], patch: ['#763247', '#f0cc87', '#416354'],
  plain: ['#7f8790', '#e6e1d5', '#bbc0be'],
};

export const hookX = hook => -1.432 + .369 * hook;

// 同一幅绣样同时用于针线篮预览和炉架上的可弯曲布面。
export function embroider(canvas, fabric, name, full = false) {
  const c = canvas.getContext('2d'), [base, cream, accent] = wool[fabric];
  c.save();
  c.scale(canvas.width / 256, canvas.height / 392);
  c.clearRect(0, 0, 256, 392);
  const path = (d, fill, stroke, width = 2) => {
    const p = new Path2D(d);
    if (fill) { c.fillStyle = fill; c.fill(p); }
    if (stroke) { c.lineWidth = width; c.strokeStyle = stroke; c.stroke(p); }
  };
  path('M75 51Q37 -24 104 39L113 57', null, base, 11);
  if (full) {
    path('M91 61L112 6L143 16L134 54Z', '#aa3f35');
    path('M144 54L163 17Q201 -4 194 27', null, '#fff0cd', 14);
    c.setLineDash([7,8]);
    path('M144 54L163 17Q201 -4 194 27', null, '#b82c31', 14);
    c.setLineDash([]);
  }
  const body = new Path2D('M33 80L176 80L' + (full ? '192 213' : '162 222') +
    'Q158 243 211 261C280 282 244 378 186 380L64 338Q16 318 20 275Z');
  c.fillStyle = base;
  c.fill(body);
  c.save();
  c.clip(body);
  if (fabric === 'fair') {
    for (let y = 135; y < 365; y += 88) {
      c.fillStyle = accent;
      c.fillRect(0, y - 6, 236, 12);
      for (let x = 0; x < 260; x += 40) {
        path('M' + x + ' ' + (y + 42) + 'l20 -24 20 24 -20 24Z', null, cream, 5);
        c.fillStyle = cream;
        c.fillRect(x + 16, y + 38, 8, 8);
      }
    }
  } else if (fabric === 'cable') {
    for (let x = 24; x < 220; x += 42) for (let y = 105; y < 360; y += 48) {
      path('M' + x + ' ' + y + 'q-22 12 0 24t0 24', null, accent, 12);
      path('M' + (x + 4) + ' ' + y + 'q22 12 0 24t0 24', null, cream, 8);
    }
  } else if (fabric === 'patch') {
    for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
      c.fillStyle = [base, accent, '#c5603f', '#d89f55'][(i + 3 * j) % 4];
      c.fillRect(i * 48, j * 50 + 108, 48, 50);
      c.strokeStyle = cream;
      c.setLineDash([5, 5]);
      c.strokeRect(i * 48 + 3, j * 50 + 111, 42, 44);
    }
  } else if (fabric === 'felt') {
    c.save();
    c.translate(99, 189);
    for (let n = 0; n < 6; n++) {
      path('M0 0V-48M-12 -34L0 -22L12 -34', null, cream, 5);
      c.rotate(Math.PI / 3);
    }
    c.restore();
  }
  c.setLineDash([]);
  path('M-8 233Q85 238 71 347L0 347Z M246 246Q159 288 176 389L270 389Z', cream);
  const shadow = c.createLinearGradient(15, 0, 185, 16);
  shadow.addColorStop(0, '#220e144d');
  shadow.addColorStop(.5, '#fff1c318');
  shadow.addColorStop(1, '#3616272b');
  c.fillStyle = shadow;
  c.fillRect(0, 0, 256, 392);
  c.restore();
  path('M18 41L185 41L193 110L15 110Z', '#fff1cf', '#e5c6a2', 3);
  c.setLineDash([5, 5]);
  path('M20 49H181M19 101H186', null, base, 2);
  c.setLineDash([]);
  c.fillStyle = '#632f26';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = '34px Kalam, "LXGW WenKai Screen", "Kaiti SC", serif';
  c.fillText(name, 104, 76, 154);
  c.restore();
}

export function hangModel(parent, sock, label, full, fresh) {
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
  const mesh = new Mesh(geo, new MeshStandardMaterial({ map: texture, roughness: .91, alphaTest: .48 }));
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

// 毛衣袖口与托起的手，掌心给五件小物留出位置。
export function drawPalm(canvas) {
  canvas.width = 420;
  canvas.height = 480;
  const c = canvas.getContext('2d');
  const polygon = (path, color) => {
    c.fillStyle = color;
    c.fill(new Path2D(path));
  };
  polygon('M32 158L57 137L96 212L89 57L117 33L148 49L162 146L170 23L200 10L228 29L226 137L252 54L285 48L303 68L279 194L339 135L370 143L382 173L314 258L309 297L272 374L276 419L124 426L120 382L70 327L15 184Z', '#cf8359');
  polygon('M32 158L56 137L96 212L93 58L118 36L142 51L165 166L173 26L201 14L222 28L226 161L256 58L285 54L298 68L266 212L342 141L368 149L374 172L292 250L285 305L248 362L133 373L78 320L21 182Z', '#edb885');
  polygon('M75 242L128 207L238 194L290 247L266 305L142 337L103 303Z', '#e6a875');
  polygon('M115 387L282 370L303 480H108Z', '#244d43');
  polygon('M110 383L280 365L292 405L105 428Z', '#a63239');
  for (let i = 0; i < 11; i++) {
    c.fillStyle = '#ffe6ad';
    c.fillRect(113 + i * 16, 400 - i * 1.8, 6, 6);
  }
}
