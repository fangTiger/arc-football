// 炉架小像和手中近景共用同一套画稿，坐标均以 512 为边长。
const tau = 2 * Math.PI;
function oval(c, fill, x, y, rx, ry = rx) {
  c.fillStyle = fill;
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, tau);
  c.fill();
}
function path(c, fill, d) {
  c.fillStyle = fill;
  c.fill(new Path2D(d));
}
function band(c, from, to, colors) {
  const gradient = c.createLinearGradient(...from, ...to);
  colors.forEach((color, i) => gradient.addColorStop(i / (colors.length - 1), color));
  return gradient;
}
const brass = ['#995524','#ffe291','#c38336','#ffea9e','#8c4e1e'];
const wood = ['#351c20','#90422c','#ba6640','#713320','#341c21'];

export function drawGlobe(c, snow = []) {
  const gold = band(c,[95,0],[417,0],brass);
  oval(c, '#22131560', 256, 463, 184, 25);
  oval(c, gold, 256, 445, 159, 34);
  c.save();
  oval(c, band(c,[0,25],[0,411],['#14223f','#254f75','#78adc4','#dbe9eb']), 256, 227, 207);
  c.clip();
  oval(c, '#ffedb2', 333, 108, 34);
  for (let i = 0; i < 76; i++) oval(c,'#ffedbb',72+i*71%355,30+i*47%203,i%4 ? 1.2 : 2);
  for (let i = 0; i < 19; i++) {
    const x = 40 + i * 23, y = 128 + (i * 53) % 104;
    c.fillStyle = i % 2 ? '#1a314c' : '#223e55';
    c.fillRect(x, y, 26, 330 - y);
    c.fillRect(x + 5, y - 9, 16, 10);
    for (let j = 0; j < 20; j++) {
      c.fillStyle = (i + j * 13) % 5 < 2 ? '#fcd594' : '#48657a';
      c.fillRect(x + 4 + (j % 3) * 7, y + 7 + Math.floor(j / 3) * 11, 4, 6);
    }
  }
  path(c,'#abcad9','M26 254L137 288L242 265L313 286L451 242V421H23Z');
  path(c,'#ecf4f3','M33 285L150 308L230 289L319 318L457 268V435H20Z');
  for (const [x,y,k] of [[110,230,.54],[379,235,.47],[338,263,.32],[232,86,1.44]]) {
    c.save();
    c.translate(x,y);
    c.scale(k,k);
    c.fillStyle = '#5d3431';
    c.fillRect(-6,119,12,38);
    for (let i = 0; i < 5; i++) {
      const w = 25 + 11 * i, top = i * 20;
      path(c,'#16443e','M0 '+top+'l-'+w+' 60h'+2*w+'Z');
      path(c,'#24634e','M0 '+top+'l'+w+' 60-42 -9Z');
      path(c,'#cde9ed','M0 '+top+'l-'+w+' 60 18 -11 5 3L0 '+(top+16)+'Z');
      if (k > 1) for (let j = 0; j < 7; j++) {
        oval(c,j%3?'#ffe28c':'#ed8151',-w*.65+j*w*.21,top+42+Math.sin(j*.68)*6,2.25);
      }
    }
    c.restore();
  }
  path(c, '#ffd37d', 'M232 64l5 14 16 1-12 10 4 16-13-9-13 9 4-16-12-10 16-1Z');
  path(c, '#8c452f', 'M245 304l49-47 91 25v61l-94 9-46-12Z');
  path(c, '#d17b48', 'M245 304l46-46 42 43v48l-88-7Z');
  path(c, '#542f2b', 'M352 279v-36h17v40Z');
  path(c, '#a4c8de', 'M291 255h60l51 40-71 10Z');
  path(c, '#fff9f1', 'M228 304l58-56h65l50 39-21-3-36-23-48 1 43 40-10 5-39-37-47 38Z');
  for (const x of [255,305,347,370]) {
    c.fillStyle = '#ffdd83';
    c.fillRect(x,309,13,16);
    c.fillStyle = '#aa542b';
    c.fillRect(x+6,309,1.6,16);
  }
  c.fillStyle = '#473037';
  c.fillRect(278,311,19,35);
  oval(c, '#f9e999', 292, 330, 2);
  path(c, '#c8deea', 'M48 323L162 348L230 335L335 355L447 310V436H48Z');
  path(c, '#fff', 'M64 352L171 369L211 353L350 371L452 333V435H64Z');
  for (const flake of snow) oval(c, '#fff', flake.x, flake.y, flake.size);
  const shine = c.createRadialGradient(248,217,134,256,227,208);
  shine.addColorStop(0,'#d7f5ff00');
  shine.addColorStop(.84,'#def4ff33');
  shine.addColorStop(1,'#f1ffffe6');
  c.fillStyle = shine;
  c.fillRect(0,0,512,512);
  c.strokeStyle = '#ffffff9c';
  c.lineWidth = 11;
  c.lineCap = 'round';
  c.beginPath();
  c.arc(256,227,180,3.42,4.18);
  c.stroke();
  c.restore();
  path(c,band(c,[95,0],[417,0],wood),'M115 390Q256 421 397 390L412 448Q256 492 100 448Z');
  oval(c,gold,256,392,145,18);
  path(c,gold,'M154 415Q256 434 358 415V452Q256 472 154 452Z');
  c.font = 'bold 21px Georgia';
  c.fillStyle = '#4b2a23';
  c.textAlign = 'center';
  c.fillText('NIGHT CITY',256,447);
}

export function drawBox(c, phase = 0, crank = 0) {
  const gold = band(c,[70,0],[360,0],brass);
  const walnut = band(c,[32,0],[385,0],wood);
  oval(c,'#20100d60',221,434,192,31);
  path(c,walnut,'M68 241L37 65H340L361 241Z');
  path(c,gold,'M75 224L51 78H328L345 224Z');
  path(c,'#153f3f','M80 217L59 84H322L338 217Z');
  c.strokeStyle = '#dfb369';
  c.lineWidth = 2;
  c.stroke(new Path2D('M89 209L72 95H311L327 209Z M97 165Q135 125 165 161M291 165Q262 125 229 161'));
  for (const sign of [-1,1]) {
    for (let i = 0; i < 4; i++) {
      const x = 196+sign*(40+i*13);
      path(c,'#c69c5d','M'+x+' 152q-15-5-10-18 14 3 10 18m0 0q12 3 10 15-14-2-10-15');
    }
  }
  oval(c,gold,196,151,47);
  oval(c,'#14353a',196,151,43);
  c.fillStyle = '#f7daa0';
  c.textAlign = 'center';
  c.font = 'bold 49px Georgia';
  c.fillText('♫',196,166);
  path(c,walnut,'M68 225H361L390 340V425L41 425V340Z');
  path(c,gold,'M68 221H361L390 331H41Z');
  path(c,'#311920','M78 230H350L374 322H57Z');
  c.fillStyle = '#411d19';
  c.fillRect(40,335,351,91);
  c.fillStyle = walnut;
  c.fillRect(48,344,335,73);
  c.strokeStyle = gold;
  c.lineWidth = 3;
  c.strokeRect(61,352,310,57);
  for (const x of [65,339]) {
    c.fillStyle = '#763c26';
    c.fillRect(x,425,26,12);
    oval(c,gold,x+13,437,15,6);
  }
  oval(c,gold,216,379,29,20);
  oval(c,'#401c21',216,375,6);
  path(c,'#401c21','M216 375l-5 14h10Z');
  c.fillStyle = band(c,[0,240],[0,303],['#93511b','#ffdd7c','#fff3bb','#e6ab45','#945226','#623318']);
  c.fillRect(112,240,193,61);
  for (const x of [103,112,305,314]) oval(c,gold,x,271,9,33);
  for (let i = 0; i < 67; i++) {
    const a = i * 2.43 + phase * 2;
    if (Math.cos(a) < 0) continue;
    const y = 271 + Math.sin(a)*27;
    oval(c,'#754023',121 + i*17%176,y,2.8,2);
    oval(c,'#ffefbf',120 + i*17%176,y-1,2.3,1.8);
  }
  for (let i = 0; i < 21; i++) {
    c.fillStyle = '#d9c7a2';
    c.fillRect(123+i*9,293+Math.sin(i+phase*18)*2,6,22);
  }
  c.fillStyle = gold;
  c.fillRect(108,309,208,9);
  c.fillRect(376,313,40,14);
  oval(c,gold,416,320,13);
  c.save();
  c.translate(416,320);
  c.rotate(crank);
  c.fillStyle = '#deaa58';
  c.fillRect(0,-5,54,10);
  oval(c,'#9b4e28',54,0,18);
  oval(c,'#f4b349',51,-3,12);
  oval(c,'#fff6ce',48,-6,5);
  c.restore();
}

// 每片雪有固定起点与阻力。摇动把积雪带离底座，玻璃内壁只反弹法向分量。
export function createSnow() {
  const flakes = Array.from({length:165}, (_, i) => ({
    x: 256 + Math.sin(i*5.31)*127, y: 355 + i*13%25, size: 1.2 + i%7*.38,
    vx: 0, vy: 0, floor: 355+i*13%25,
  }));
  return {
    flakes,
    shake(dx) {
      flakes.forEach((f, i) => {
        f.vx = Math.cos(i*4)*124 - dx*2.7;
        f.vy = -(128+i*41%281) * Math.min(1, .48 + Math.abs(dx)/46);
      });
    },
    advance(dt) {
      flakes.forEach((f, i) => {
        if (f.y === f.floor && f.vy === 0) return;
        f.vy = Math.min(31+i%33, f.vy + dt*159);
        f.vx *= Math.exp(-dt*1.42);
        f.x += f.vx*dt;
        f.y += f.vy*dt;
        const x = f.x-256, y = f.y-227, r = Math.hypot(x,y);
        if (r > 199) {
          f.x = 256+199*x/r;
          f.y = 227+199*y/r;
          const impulse = Math.max(0, (x*f.vx+y*f.vy)/r)*1.5;
          f.vx -= impulse*x/r;
          f.vy -= impulse*y/r;
        }
        if (f.y >= f.floor) { f.y = f.floor; f.vy = f.vx = 0; }
      });
    },
  };
}
