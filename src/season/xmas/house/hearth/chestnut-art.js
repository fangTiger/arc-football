import { burntAt, goldenAt, maxHeat } from './chestnuts-state.js';
import { contour, gouge, ink, oval, rng, stipple } from '../print-kit.js';

export function roastInkHeat(seconds) {
  if (seconds < goldenAt) return Math.floor(4*seconds/goldenAt);
  if (seconds < burntAt) return 4+Math.floor(3*(seconds-goldenAt)/(burntAt-goldenAt));
  return Math.min(9,7+Math.floor(3*(seconds-burntAt)/(maxHeat-burntAt)));
}

export function drawChestnut(c,index,cut,heat,grade,practice = false) {
  const random = rng(1235+index);
  c.clearRect(0,0,128,128);
  const shell = contour([[16,71],[21,53],[39,31],[52,23],[63,10],[72,21],[87,28],[106,48],
    [115,70],[110,92],[93,110],[68,116],[40,111],[22,97]],random,{amp:1.6});
  const golden = grade ? grade === 'golden' : heat >= 4 && heat < 7;
  const burnt = grade ? grade === 'burnt' : heat >= 7;
  const burst = grade === 'burst';
  const base = burnt ? '#2b1a12' : golden ? '#854829' : '#6b3b22';
  c.save();
  c.shadowColor = '#1a110dcc';
  c.shadowBlur = 8;
  c.shadowOffsetY = 5;
  ink(c,shell,base,random,{coverage:1});
  c.restore();
  c.save();
  c.clip(shell);
  const foot = oval(65,114,42,17,random);
  ink(c,foot,burnt ? '#513326' : '#a7794f',random,{coverage:1});
  gouge(c,shell,random,{bounds:[16,11,100,105],angle:-.78,spacing:5.5,width:1.6,
    color:burnt ? '#6c4831' : '#b88455'});
  const shoulder = contour([[23,69],[28,51],[45,33],[56,30],[39,47],[31,68]],random);
  ink(c,shoulder,burnt ? '#6d4935' : '#daa16a',random);
  if (heat || golden || burnt) {
    const density = Math.min(.22,.014+heat*.023);
    stipple(c,shell,random,{bounds:[17,27,99,88],density,color:burnt ? '#1d1210' : '#442718'});
  }
  const fill = burnt ? '#463026' : golden ? '#d6a15a' : '#e8d3a6';
  const gap = burst ? 20 : burnt ? 4 : golden ? 12 : 5;
  for (const [mask,angle] of [[1,Math.PI/4],[2,-Math.PI/4]]) {
    if (!(cut & mask) && !burst && !practice) continue;
    c.save();
    c.translate(64,65);
    c.rotate(angle);
    const seam = contour([[-39,0],[-22,-gap*.62],[3,-gap],[25,-gap*.64],[40,0],
      [23,gap*.7],[-2,gap],[-22,gap*.57]],random,{amp:.7});
    if (!(cut & mask) && !burst) {
      c.setLineDash([3,5]);
      c.strokeStyle = '#f2d09c';
      c.stroke(new Path2D('M-37 0H36'));
    } else {
      c.fillStyle = '#3b221a';
      c.fill(seam);
      c.translate(0,2.2);
      c.scale(.92,.74);
      c.fillStyle = fill;
      c.fill(seam);
      gouge(c,seam,random,{bounds:[-39,-gap,80,2*gap],angle:.16,spacing:3.2,width:.8,color:'#fff1cda0'});
    }
    c.restore();
  }
  c.restore();
}
