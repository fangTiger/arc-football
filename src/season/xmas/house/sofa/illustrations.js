// 书页木刻插图。在 320 × 320 的版心内叠印色块，每幕共用同一间小屋和窗外山脊。
export function illustrate(canvas, art, page) {
  canvas.width = canvas.height = 640;
  const c = canvas.getContext('2d');
  c.scale(2, 2);
  const ink = '#172940', snow = '#f7eacf', blue = '#8ab1bf', red = '#b44434', gold = '#ffbe59';
  function poly(fill, ...xy) {
    c.beginPath();
    for (let i = 0; i < xy.length; i += 2) c.lineTo(xy[i], xy[i+1]);
    c.closePath();
    c.fillStyle = fill;
    c.fill();
  }
  function box(color, x, y, w, h) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }
  function disk(color, x, y, r, n = 12) {
    const points = [];
    for (let i = 0; i < n; i++) points.push(x + r * Math.cos(i * 6.283 / n), y + r * Math.sin(i * 6.283 / n));
    poly(color, ...points);
  }
  function star(x, y, size) {
    poly(snow, x,y-size, x+1,y-1, x+size*.7,y, x+1,y+1, x,y+size, x-1,y+1, x-size*.7,y, x-1,y-1);
  }
  function place(x, y, k, draw) {
    c.save(); c.translate(x,y); c.scale(k,k); draw(); c.restore();
  }
  function fir() {
    for (let i = 0; i < 3; i++) {
      const w = 40 - i * 8, y = -i * 32;
      poly('#143f43',-w,y, 0,y-68, w,y);
      poly('#25535a',-w,y, 0,y-68, 5,y);
      poly('#d6e2d9',-w,y, 0,y-68, w*.58,y-27, 5,y-36, -w*.34,y-15);
    }
  }
  function cottage() {
    box('#824036',-59,-69,118,69);
    poly('#be5839',-59,-69, -7,-121, 59,-69, 59,0, -59,0);
    box('#823c30',22,-136,22,55);
    box(snow,19,-142,28,8);
    poly(ink,-78,-58, -7,-128, 78,-58, 59,-58, -7,-109, -60,-58);
    poly(snow,-80,-65, -7,-142, 79,-65, 66,-67, -6,-124, -62,-70);
    box(ink,-10,-44,24,44);
    for (const x of [-43,26]) {
      box(ink,x-2,-52,22,29);
      box(gold,x,-50,18,25);
      box('#824036',x+8,-50,2,25);
      box('#824036',x,-39,18,2);
    }
    disk(gold,0,-79,8);
  }
  function sky() {
    box(ink,0,0,320,320);
    poly('#21445d',0,114, 113,139, 320,63, 320,275, 0,280);
    poly('#386078',0,141, 104,162, 320,116, 320,256, 0,240);
    const moonX = art === 'moon' ? 159 : 237 - (page % 4) * 48;
    disk('#ffdf98',moonX,73,art === 'moon' ? 55 : 33, 24);
    for (let i = 0; i < 42; i++) star((i * 71 + page * 7) % 320, (i * 53) % 174, i%5 === 0 ? 6 : 2);
    poly('#577b90',0,220, 85,110, 157,211, 246,145, 320,219, 320,261, 0,260);
    poly(blue,0,220, 85,110, 56,183, 89,163, 158,220);
    poly(snow,42,165, 85,110, 123,165, 88,143, 79,156, 72,147);
    poly(blue,0,201, 115,232, 320,187, 320,320, 0,320);
    for (let i = 0; i < 13; i++) place(i * 28,222 + 8 * (i%3),.3 + (i*7%5) * .07,fir);
    poly(snow,0,235, 134,256, 320,221, 320,320, 0,320);
    if (art === 'roof' || art === 'smoke') {
      place(145,430,2.1,cottage);
      if (art === 'smoke') for (let i = 0; i < 5; i++) disk('#e8dbbe99',214 - i * 13,112 - i * 22,8 + i * 3,7);
    } else {
      place(art === 'wind' ? 78 : 167,251,art === 'sky' ? .56 : .84,cottage);
      poly('#cadcd8',0,267, 177,282, 320,251, 320,320, 0,320);
      place(26,295,1.34,fir);
      place(287,294,1.02,fir);
    }
    if (art === 'window' || art === 'shutters') {
      for (const x of [0,308]) box('#642e29',x,0,12,320);
      if (art === 'window') {
        box('#512923',153,0,13,320);
        box('#512923',0,151,320,13);
        box(gold,150,0,3,320);
      }
      for (const x of [12,278]) for (let i=0; i<20; i++) box('#93432e',x,i*16,31,14);
      box('#69372c',0,299,320,21);
    }
    if (['eaves','wind','sky','moon'].includes(art)) {
      // 两列小鹿只画远处逆光剪影。
      place(26,art === 'sky' ? 156 : 119,1,() => {
        c.rotate(-.24);
        for (let i=0; i<8; i++) place(54 + (i%4)*49 + (i>3 ? 7:0),i>3 ? 15 : -8,.75,() => {
          poly('#101c30',-19,0,-12,-8,5,-7,14,-19,23,-18,27,-13,15,-11,11,1,25,8,17,8,6,3,-5,3,-22,11,-14,0);
          poly('#101c30',16,-15,6,-26,13,-21,14,-28,16,-21,20,-16);
        });
        poly('#101c30',-8,-6,17,1,34,-6,26,13,1,12);
        box('#101c30',-6,15,43,3);
      });
    }
  }
  function stocking(color) {
    poly(color,0,0,34,0,34,42,54,54,50,70,34,73,0,57);
    poly('#702d29',0,0,10,8,11,50,0,57);
    poly(snow,34,73,38,54,50,51,55,56,50,70);
    box(snow,-3,-3,41,15);
    for (let i=0; i<3; i++) disk('#ffd383',7+i*10,24,4,4);
    if (art === 'filled') { box(gold,5,-16,17,14); box(red,11,-16,3,14); disk('#6c924a',26,-8,8); }
  }
  function fire() {
    box('#73372e',0,0,320,320);
    for (let i=0; i<14; i++) for (let j=0; j<7; j++)
      box(['#ad5538','#964233','#bc6844'][(i+j*7)%3],j*60-(i%2)*30,i*24,57,21);
    box(ink,51,133,218,172);
    box('#482b28',0,282,320,38);
    box('#542a24',7,74,306,36);
    box('#e6a65f',3,70,314,8);
    for (let i=0; i<16; i++) {
      const x=i*20, y=69 - (i%3)*7;
      poly('#1c4c39',x-22,y+11,x,y-15,x+28,y+6);
      if (i%2) disk('#df4533',x-4,y-3,5,7);
    }
    for (const x of [43,261]) {
      box(snow,x,28,12,32);
      poly(gold,x,26,x+5,5,x+12,24,x+6,30);
    }
    for (const [i,x] of [32,101,170,238].entries()) place(x,100,.83,()=>stocking([red,'#356d60',red,'#376473'][i]));
    for (let i=0; i<5; i++) {
      const x=77+i*32, y=180 + (i*23 + page*7)%57;
      poly('#ce512f',x-15,271,x+6,y,x+35,271);
      poly(gold,x-10,271,x+13,y+24,x+27,271);
    }
    for (const x of [75,137,198]) box('#784737',x,260,57,15);
    if (art === 'boots') for (const x of [93,162]) {
      poly('#202332',x,145,x+38,145,x+38,215,x+63,233,x+55,247,x,242);
      box(snow,x-4,138,48,21);
      box('#dea545',x,205,39,9);
    }
    if (art === 'rose') for (let i=0;i<4;i++) {
      disk('#802c31',78+i*53,45,22,7);
      disk('#e64a39',76+i*53,41,14,5);
      disk('#eeb66b',78+i*53,42,5,5);
    }
  }
  if (['mantel','boots','rose','hearth','filled'].includes(art)) fire();
  else sky();
  c.strokeStyle = '#f9dda1';
  c.lineWidth = 1;
  c.strokeRect(6,6,308,308);
  for (const x of [10,310]) for (const y of [10,310]) star(x,y,7);
}
