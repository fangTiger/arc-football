import { contour, inks, paper, register, rng, star, stipple } from './print-kit.js';

export function drawGiftPaper(c,index) {
  const size = 512, random = rng(602+index);
  const tone = [inks.kraft,inks.blue,'#d8c7a6'][index];
  paper(c,size,size,random,{tone,fiber:.11,laid:index===0});
  if (index === 1) {
    const plates = register(2,random);
    for (let row=-1;row<=8;row++) for (let col=-1;col<=8;col++) {
      const x = col*64+20+(row%2)*32, y = row*64+24;
      c.fillStyle = inks.mist;
      c.fill(star(x+plates[1].x+1.4,y+plates[1].y+1,7,random));
      c.fillStyle = inks.ochre;
      c.fill(star(x,y,7,random));
    }
    stipple(c,new Path2D('M0 0H512V512H0Z'),random,{bounds:[0,0,512,512],density:.006,color:inks.ochre});
  }
  if (index === 2) {
    for (let x=12;x<size;x+=32) {
      c.fillStyle = '#9e3b32a0';
      c.fill(contour([[x,-3],[x+3,-3],[x+3,size+3],[x,size+3]],random,{amp:.62,step:6}));
      c.fillStyle = '#9e3b326b';
      c.fillRect(x+5,0,1,size);
    }
  }
}
