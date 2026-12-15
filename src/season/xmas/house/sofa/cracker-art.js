// 纸条上的小玩意和壁炉格子用同一份切面画稿，坐标为 100 × 100。
export function drawToy(c, index) {
  const gold = '#e79c35', light = '#ffdc83', dark = '#7a3429', red = '#c44230',
    teal = '#217975', blue = '#243d55', cream = '#fff0c8', mint = '#8bcbb8';
  function poly(color, ...p) {
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(p[0], p[1]);
    for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i+1]);
    c.closePath();
    c.fill();
  }
  function disc(color,x,y,r,h = r) {
    const p = [];
    for (let i = 0; i < 12; i++) p.push(x+r*Math.cos(i*Math.PI/6), y+h*Math.sin(i*Math.PI/6));
    poly(color,...p);
  }
  switch (index) {
    case 0: // 陀螺
      poly(dark,14,49,87,49,50,94);
      poly(red,14,49,55,52,50,94);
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
