import { contour, gouge, ink, inks, knit, oval, paper, register, rng, rough, star, type, edition } from '../print-kit.js';

// 纸条上的小玩意和壁炉格子用同一份切面画稿，坐标为 100 × 100。
export function drawToy(c, index) {
  const random = rng(422+index);
  const [dark,gold] = [[inks.blue,inks.red],[inks.pine,inks.ochre],[inks.red,inks.ochre]][index%3];
  const light = gold, red = gold, teal = dark, blue = dark, cream = inks.paper, mint = gold;
  function poly(color,...coordinates) {
    const points = Array.from({length:coordinates.length/2},(_,i) => coordinates.slice(i*2,i*2+2));
    const edge = rough(points,random,{amp:.49,step:2.8});
    c.beginPath();
    edge.forEach(([x,y],i) => i ? c.lineTo(x,y) : c.moveTo(x,y));
    c.closePath();
    c.fillStyle = color;
    c.fill();
    if (typeof Path2D === 'function' && points.length >= 4 && color !== cream) {
      const path = contour(points,random,{amp:.49,step:2.8});
      c.save();
      c.globalAlpha = .52;
      gouge(c,path,random,{bounds:[0,0,100,100],spacing:4.5,width:.85});
      c.restore();
    }
  }
  function disc(color,x,y,r,h = r) {
    const points = Array.from({length:32},(_,i) => {
      const a=i*Math.PI/16;
      return [x+r*Math.cos(a),y+h*Math.sin(a)];
    });
    poly(color,...points.flat());
  }
  switch (index) {
    case 0: // 陀螺
      poly(dark,14,46,20,36,34,30,49,29,67,30,82,36,88,47,84,61,75,70,66,77,55,86,52,95,48,95,44,86,32,76,21,65,16,55);
      poly(gold,16,51,29,30,71,30,85,51,50,65);
      poly(light,16,51,29,30,49,30,50,65);
      disc(teal,50,32,23,9);
      poly(dark,44,8,56,8,55,35,45,35);
      poly(red,44,8,50,8,50,35,45,35);
      break;
    case 1: // 卷尺
      poly(blue,12,46,27,23,57,19,78,41,72,75,23,79);
      poly(teal,12,46,27,23,53,25,66,45,58,70,23,79);
      disc(mint,37,48,19);
      disc(blue,37,48,12);
      poly(gold,49,64,87,51,91,66,51,80);
      for (let i=0;i<5;i++) poly(dark,55+i*7,63-i*2.5,58+i*7,62-i*2.5,58+i*7,69-i*2.5);
      poly(dark,86,49,93,48,96,67,90,69);
      break;
    case 2: // 九连环
      poly(dark,7,72,88,60,96,68,12,83);
      for (let i=0;i<9;i++) {
        const x = 12 + i*9, y = 46 - 1.5*i;
        poly(gold,x-1,y+7,x+2,y+7,x+2,y+27,x-1,y+27);
        disc(i%2 ? gold : light,x,y,9,16);
        disc(i%2 ? dark : teal,x,y,5,11);
        poly(cream,x-6,y-9,x-2,y-15,x+4,y-13);
      }
      break;
    case 3: // 指南针
      disc(gold,50,14,11);
      disc(dark,50,14,6);
      disc(dark,50,57,38);
      disc(gold,50,53,38);
      disc(blue,50,53,31);
      for (let i=0;i<8;i++) disc(cream,50+26*Math.cos(i*.7854),53+26*Math.sin(i*.7854),1.8);
      poly(red,68,30,56,58,44,48);
      poly(cream,32,76,56,58,44,48);
      disc(light,50,53,4);
      break;
    case 4: // 哨子
      disc(dark,31,61,25);
      poly(dark,31,36,85,21,95,34,93,46,53,58);
      poly(gold,31,36,85,21,95,34,51,48);
      poly(blue,48,35,66,30,73,38,55,44);
      disc(red,31,57,23);
      disc(gold,31,57,15);
      disc(light,31,57,9);
      break;
    case 5: // 纸船
      poly(blue,4,52,95,43,74,77,30,83);
      poly(cream,12,60,50,19,81,55);
      poly(mint,50,19,81,55,45,63);
      poly(teal,4,52,62,62,30,83);
      poly(red,30,83,95,43,74,77);
      poly(gold,45,74,80,54,74,63);
      break;
    case 6: // 火车
      poly(dark,7,63,91,63,95,76,7,76);
      poly(red,15,28,49,28,49,64,15,64);
      poly(blue,9,21,53,21,56,30,7,30);
      poly(cream,24,34,40,34,40,49,24,49);
      poly(teal,49,41,82,41,87,64,49,64);
      poly(gold,49,41,82,41,87,49,49,49);
      poly(blue,66,41,63,22,79,22,76,41);
      for (const x of [27,52,76]) { disc(blue,x,76,12); disc(gold,x,76,6); }
      break;
    case 7: // 风筝
      poly(red,49,7,90,31,53,76,14,40);
      poly(light,49,7,53,76,14,40);
      poly(teal,14,40,51,35,53,76);
      poly(gold,51,35,90,31,53,76);
      poly(blue,51,73,54,73,67,96,63,95);
      poly(red,46,81,70,75,72,84,44,90);
      break;
    case 8: // 溜溜球
      poly(blue,42,25,76,6,77,9,44,29);
      disc(dark,59,51,30,35);
      disc(gold,54,51,30,35);
      disc(dark,45,55,31,35);
      disc(red,38,57,29,34);
      disc(light,38,57,19,22);
      disc(teal,38,57,10,13);
      break;
    case 9: // 木鸭
      poly(dark,63,36,90,37,95,45,63,47);
      poly(red,63,36,90,37,95,41,63,41);
      disc(gold,60,35,19);
      poly(gold,7,38,36,50,68,42,81,59,68,76,35,80,16,67);
      poly(light,7,38,36,50,68,42,54,61,25,63);
      poly(dark,20,54,60,58,47,70,32,67);
      disc(blue,66,30,3);
      break;
    case 10: // 小鼓
      poly(blue,13,36,86,36,86,77,51,88,13,78);
      poly(red,13,36,60,39,60,83,13,75);
      disc(gold,50,39,38,14);
      disc(cream,50,36,34,11);
      for (let i=0;i<3;i++) {
        const x = 14+i*24;
        poly(light,x,48,x+4,48,x+12,72,x+21,48,x+24,48,x+12,80);
      }
      poly(dark,12,9,15,7,59,33,57,37);
      disc(gold,58,35,5);
      break;
    case 11: // 望远镜
      poly(dark,9,67,72,23,88,48,18,81);
      poly(gold,9,67,72,23,76,32,13,73);
      poly(teal,39,42,66,19,86,54,58,69);
      poly(mint,39,42,66,19,71,28,45,51);
      poly(gold,62,20,71,14,93,49,83,55);
      poly(blue,71,14,84,18,94,35,93,49);
      poly(dark,6,65,14,60,26,81,17,87);
      break;
  }
}

// 手和袖口共用一块棉织色版，木刻排线给掌纹和指节留出纸白。
export function drawHand(c, offer = false) {
  const random = rng(302);
  c.save();
  c.scale(2,2);
  if (!offer) c.translate(414,34);
  const sleeve = new Path2D(offer ? 'M79 12Q135 4 205 0V112L85 92Z' : 'M79 12L226 2V130L85 103Z');
  c.save();
  c.clip(sleeve);
  knit(c,(x,y) => x<12 ? inks.red : (x+2*y)%14<4 ? inks.grey : inks.pine,
    random,{w:226,h:132,cell:6});
  c.restore();
  const hand = new Path2D(offer ?
    'M100 83Q84 104 55 101L24 91Q16 86 21 78L55 80 32 63 9 58Q-2 57 1 48Q3 42 11 43L43 46 68 61 55 43 24 34Q14 30 16 22Q18 16 29 18L66 29 89 43Z' :
    'M99 98Q76 113 61 104L30 94Q17 85 25 76 32 73 46 80L59 82Q66 72 58 62L32 48Q13 52 8 41Q8 31 20 28L38 24Q53 25 67 33L93 54Z');
  ink(c,hand,'#c58d67',random,{coverage:1,bounds:[0,18,105,90]});
  gouge(c,hand,random,{bounds:[15,43,80,55],angle:.27,width:1.27,spacing:4.2,color:'#efc6a0'});
  c.restore();
}

export function drawWrapper(c,day) {
  const random = rng(663+day.index);
  c.scale(2,2);
  const tube = contour([[43,40],[135,68],[160,43],[380,42],[418,71],[474,46],[472,139],
    [417,109],[381,139],[162,141],[136,110],[46,145]],random,{amp:1.46});
  c.save();
  c.clip(tube);
  const tone = [inks.pine,inks.blue,inks.red][day.index%3];
  paper(c,640,185,random,{tone,fiber:.16});
  gouge(c,tube,random,{bounds:[41,41,438,107],angle:.035,spacing:3.7,width:.83,color:'#e4cda769'});
  const [,offset] = register(2,random);
  for (let row=0;row<5;row++) for (let col=0;col<17;col++) {
    const x = 55+col*26+row%2*13, y = 47+row*22;
    c.fillStyle = inks.red;
    c.fill(star(x+offset.x+2,y+offset.y,8,random));
    c.fillStyle = inks.ochre;
    c.fill(star(x,y,6.6,random));
  }
  for (let i=0;i<8;i++) {
    const left = contour([[53,42+i*14],[141,86+i*.6],[53,47+i*14]],random);
    const right = contour([[475,44+i*14],[417,86+i*.7],[475,49+i*14]],random);
    c.fillStyle = i%2 ? '#261d215e' : '#f6e6ba55';
    c.fill(left);
    c.fill(right);
  }
  for (const [x,w] of [[125,18],[163,24],[354,25],[406,17]]) {
    for (const [y,h,color] of [[42,23,'#ad793a'],[65,16,'#f1d999'],[81,34,'#c59750'],[115,30,'#946438']]) {
      const band = contour([[x,y],[x+w,y-2],[x+w,y+h],[x-1,y+h+2]],random);
      c.fillStyle = color;
      c.fill(band);
      gouge(c,band,random,{bounds:[x,y,w,h],angle:.06,spacing:2.5,width:.55,color:'#f8dc9a88'});
    }
  }
  const sticker = oval(270,91,41,36,random);
  c.fillStyle = '#f1ddab';
  c.fill(sticker);
  gouge(c,sticker,random,{bounds:[229,53,85,75],angle:.25,width:.65,spacing:6,color:'#a871435a'});
  type(c,String(Number(day.key.slice(3))),270,104,random,{size:39,color:inks.blue,align:'center'});
  c.restore();
}

export function drawCrown(c,day) {
  c.scale(2,2);
  const random = rng(390);
  for (const [x,y] of [[2,3],[5,8]]) {
    const crown = contour([[x,y],[x+8,y+9],[x+15,y-1],[x+23,y+8],[x+32,y-1],[x+39,y+7],
      [x+44,y],[x+41,y+23],[x+3,y+22]],random,{amp:.45});
    ink(c,crown,day.crown,random,{coverage:.55,bounds:[0,0,52,34]});
  }
}

export function toyEdition(canvas,index) {
  edition('toy-'+index,200,200,c => { c.scale(2,2); drawToy(c,index); },canvas);
}
