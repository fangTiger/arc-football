import { contour, gouge, inks, oval, paper, register, rng, stipple } from '../print-kit.js';

// 十三幕沿用诗的构图线索，版心边缘保留压痕和翻页时可见的纸白。
export function drawStory(c, art, page) {
  const random = rng(1907+page), plates = register(3,random), snow = inks.paper;
  const ink = inks.blue, red = inks.red, gold = inks.ochre, blue = ink;
  c.scale(2,2);
  paper(c,320,320,random);
  c.save();
  c.translate(18,18);
  c.scale(284/320,284/320);
  c.clip(contour([[0,0],[320,0],[320,320],[0,320]],random));
  function print(color,path,bounds) {
    const offset = plates[color === gold ? 2 : color === red ? 1 : 0];
    c.save();
    c.translate(offset.x,offset.y);
    c.rotate(offset.angle);
    c.fillStyle = color;
    c.fill(path);
    if (bounds[2]*bounds[3]>1120 && color !== snow) {
      c.globalAlpha = .43;
      gouge(c,path,random,{bounds,spacing:5.8,width:1.15,angle:color === ink ? -.34 : .6});
    }
    c.restore();
  }
  function poly(color,...xy) {
    const points = Array.from({length:xy.length/2},(_,i) => [xy[2*i],xy[2*i+1]]);
    const xs = points.map(([x]) => x), ys = points.map(([,y]) => y);
    const x = Math.min(...xs), y = Math.min(...ys);
    print(color,contour(points,random),[x,y,Math.max(...xs)-x,Math.max(...ys)-y]);
  }
  function box(color,x,y,w,h) {
    poly(color,x,y,x+w,y,x+w,y+h,x,y+h);
  }
  function disk(color,x,y,r) {
    print(color,oval(x,y,r,r,random),[x-r,y-r,2*r,2*r]);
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
      poly(ink,-w,y, 0,y-68, w,y);
      poly(ink,-w,y, 0,y-68, 5,y);
      poly(snow,-w,y, 0,y-68, w*.58,y-27, 5,y-36, -w*.34,y-15);
    }
  }
  function cottage() {
    box(red,-59,-69,118,69);
    poly(red,-59,-69, -7,-121, 59,-69, 59,0, -59,0);
    box(ink,22,-136,22,55);
    box(snow,19,-142,28,8);
    poly(ink,-78,-58, -7,-128, 78,-58, 59,-58, -7,-109, -60,-58);
    poly(snow,-80,-65, -7,-142, 79,-65, 66,-67, -6,-124, -62,-70);
    box(ink,-10,-44,24,44);
    for (const x of [-43,26]) {
      box(ink,x-2,-52,22,29);
      box(gold,x,-50,18,25);
      box(red,x+8,-50,2,25);
      box(red,x,-39,18,2);
    }
    disk(gold,0,-79,8);
  }
  function sky() {
    box(ink,0,0,320,320);
    poly(ink,0,114, 113,139, 320,63, 320,275, 0,280);
    poly(ink,0,141, 104,162, 320,116, 320,256, 0,240);
    const moonX = art === 'moon' ? 159 : 237 - (page % 4) * 48;
    disk(gold,moonX,73,art === 'moon' ? 55 : 33);
    stipple(c,new Path2D('M0 0H320V147H0Z'),random,{density:.006,bounds:[0,0,320,147],color:snow});
    for (let i = 0; i < 42; i++) star((i * 71 + page * 7) % 320, (i * 53) % 174, i%5 === 0 ? 6 : 2);
    poly(ink,0,220, 85,110, 157,211, 246,145, 320,219, 320,261, 0,260);
    poly(blue,0,220, 85,110, 56,183, 89,163, 158,220);
    poly(snow,42,165, 85,110, 123,165, 88,143, 79,156, 72,147);
    poly(blue,0,201, 115,232, 320,187, 320,320, 0,320);
    for (let i = 0; i < 13; i++) place(i * 28,222 + 8 * (i%3),.3 + (i*7%5) * .07,fir);
    poly(snow,0,235, 134,256, 320,221, 320,320, 0,320);
    if (art === 'roof' || art === 'smoke') {
      place(145,430,2.1,cottage);
      if (art === 'smoke') {
        c.save();
        c.translate(193,112);
        c.rotate(-.35);
        for (let i=0;i<7;i++) {
          const a = i*.43;
          poly(snow,Math.cos(a)*22,Math.sin(a)*47,Math.cos(a+.15)*43,Math.sin(a+.15)*50,
            Math.cos(a+.47)*36,Math.sin(a+.47)*49,Math.cos(a+.52)*25,Math.sin(a+.52)*45);
        }
        c.restore();
      } else {
        for (let i=0;i<7;i++) {
          poly(ink,42+i*28,246-i*11,48+i*28,239-i*11,59+i*28,238-i*11,
            61+i*28,243-i*11,53+i*28,246-i*11);
        }
      }
    } else {
        const distant = {wind:[54,296,.94],eaves:[226,302,1.14],sky:[155,254,.45]};
      place(...(distant[art] ?? [167,251,.84]),cottage);
      poly(snow,0,267, 177,282, 320,251, 320,320, 0,320);
      place(26,295,1.34,fir);
      place(287,294,1.02,fir);
    }
    if (art === 'window' || art === 'shutters') {
      for (const x of [0,308]) box(ink,x,0,12,320);
      if (art === 'window') {
        box(red,153,0,13,320);
        box(red,0,151,320,13);
        box(gold,150,0,3,320);
      }
      for (const x of [12,278]) for (let i=0; i<20; i++) box(red,x,i*16,31,14);
      box(ink,0,299,320,21);
    }
    if (['eaves','wind','sky','moon'].includes(art)) {
      // 两列小鹿只画远处逆光剪影。
      const flight = {moon:[26,123,1,-.24],eaves:[65,167,.91,-.12],wind:[41,182,1,-.53],sky:[151,97,.62,-.32]}[art];
      place(...flight.slice(0,3),() => {
        c.rotate(flight[3]);
        for (let i=0; i<8; i++) place(54 + (i%4)*49 + (i>3 ? 7:0),i>3 ? 15 : -8,.75,() => {
          poly(ink,-19,0,-12,-8,5,-7,14,-19,23,-18,27,-13,15,-11,11,1,25,8,17,8,6,3,-5,3,-22,11,-14,0);
          poly(ink,16,-15,6,-26,13,-21,14,-28,16,-21,20,-16);
        });
        poly(ink,-8,-6,17,1,34,-6,26,13,1,12);
        box(ink,-6,15,43,3);
      });
    }
  }
  function stocking(color) {
    poly(color,0,0,34,0,34,42,54,54,50,70,34,73,0,57);
    poly(ink,0,0,10,8,11,50,0,57);
    poly(snow,34,73,38,54,50,51,55,56,50,70);
    box(snow,-3,-3,41,15);
    for (let i=0; i<3; i++) disk(gold,7+i*10,24,4,4);
    if (art === 'filled') { box(gold,5,-16,17,14); box(red,11,-16,3,14); disk(gold,26,-8,8); }
  }
  function fire() {
    box(snow,0,0,320,320);
    for (let row=0; row<13; row++) for (let col=0; col<7; col++) {
      const x = col*58-(row%2)*29, y = row*24;
      poly(row%5 ? ink : red,x,y,x+55,y+1,x+57,y+20,x-1,y+21);
    }
    poly(ink,49,290,50,173,60,154,80,139,112,129,204,130,232,135,252,149,269,174,270,292);
    poly(red,38,294,38,185,43,162,58,144,84,130,112,122,204,123,238,131,
      260,145,280,174,282,291,272,290,269,176,250,152,227,141,202,135,111,135,80,143,
      61,158,51,177,49,293);
    box(ink,0,282,320,38);
    box(red,7,74,306,36);
    box(gold,3,70,314,8);
    for (let i=0; i<16; i++) {
      const x=i*20, y=69 - (i%3)*7;
      poly(ink,x-22,y+11,x,y-15,x+28,y+6);
      if (i%2) disk(red,x-4,y-3,5,7);
    }
    for (const x of [43,261]) {
      box(snow,x,28,12,32);
      poly(gold,x,26,x+5,5,x+12,24,x+6,30);
    }
    for (const [i,x] of [32,101,170,238].entries()) place(x,100,.83,()=>stocking([red,gold,red,gold][i]));
    for (let i=0; i<5; i++) {
      const x=77+i*32, y=180 + (i*23 + page*7)%57;
      poly(red,x-19,273,x-23,257,x-8,241,x-10,226,x+1,213,x+7,y,
        x+12,y+12,x+9,y+35,x+27,243,x+32,263,x+23,273);
      poly(gold,x-13,273,x-9,255,x+6,244,x+4,232,x+13,y+31,x+17,250,x+26,259,x+21,273);
    }
    for (const x of [75,137,198]) box(red,x,260,57,15);
    if (art === 'boots') for (const x of [93,162]) {
      poly(ink,x,145,x+38,145,x+38,215,x+63,233,x+55,247,x,242);
      box(snow,x-4,138,48,21);
      box(gold,x,205,39,9);
    }
    if (art === 'hearth') {
      // 只画布景中的影子与前景玩具，沿用不画正脸的限制。
      poly(red,50,278,45,255,52,231,70,214,97,209,121,226,131,246,162,241,184,248,191,281);
      poly(ink,37,288,58,265,103,264,115,279,154,279,166,292,147,298,44,298);
      for (const x of [61,142]) disk(gold,x,294,12);
    }
    if (art === 'rose') for (let i=0;i<4;i++) {
      disk(red,78+i*53,45,22,7);
      disk(red,76+i*53,41,14,5);
      disk(gold,78+i*53,42,5,5);
    }
  }
  if (['mantel','boots','rose','hearth','filled'].includes(art)) fire();
  else sky();
  c.restore();
  for (let i=0;i<4;i++) {
    c.save();
    c.translate(160,160);
    c.rotate(i*Math.PI/2);
    poly(ink,-151,-115,-150,-150,-113,-152,-149,-147);
    poly(red,-144,-141,-140,-145,-137,-142,-141,-138);
    c.restore();
  }
  // 轻压的纸浆与缺墨纹也穿过大色块。
  c.globalAlpha = .14;
  const plate = new Path2D('M17 17H303V303H17Z');
  stipple(c,plate,random,{density:.16,bounds:[17,17,286,286],color:snow});
  c.globalAlpha = 1;
}
