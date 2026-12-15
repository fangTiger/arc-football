export function fireCanvas(canvas, reduced) {
  const ctx = canvas.getContext('2d'), sparks = [];
  const { width, height } = canvas;
  let intensity = .64;
  const palette = ['#e44b25', '#ff8a33', '#ffc16d', '#ffe9a0'];

  function ignite(large, index) {
    if (reduced.matches) return;
    for (let i = 0; i < (large ? 8 : 1); i++) {
      if (sparks.length >= 128) sparks.shift();
      const seed = (index * 19 + i * 7) % 161;
      sparks.push({ x: (seed % 67 - 33) * .003, y: .14, vx: (seed % 37 - 18) * .005,
        vy: .17 + (seed % 19) * .012, age: 0, life: 1.15 + (seed % 11) * .13,
        radius: large ? 1.7 + (seed % 7) * .17 : .9 + (seed % 8) * .1, tint: palette[seed % 4] });
    }
  }

  function flame(x, y, w, h, phase, t, brightness) {
    const lean = Math.sin(t * 4.8 + phase) * w * .36 + Math.sin(t * 2.3 + phase) * w * .29;
    const tip = x + lean;
    const fill = ctx.createLinearGradient(x, y, x, y - h);
    fill.addColorStop(0, '#ffe5a7');
    fill.addColorStop(.25, '#ffb353');
    fill.addColorStop(.68, '#f16727');
    fill.addColorStop(1, '#9f271c00');
    ctx.globalAlpha = brightness;
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(x - w * .6, y);
    ctx.bezierCurveTo(x - w, y - h * .27, tip + w * .25, y - h * .59, tip - w * .09, y - h);
    ctx.bezierCurveTo(tip + w * .56, y - h * .80, x + w * .42, y - h * .42, x + w * .74, y - h * .24);
    ctx.quadraticCurveTo(x + w * .85, y - h * .10, x + w * .54, y);
    ctx.closePath();
    ctx.fill();
  }

  function stroke(x, y, endX, endY, size, color) {
    ctx.beginPath();
    ctx.moveTo(x * width, y * height);
    ctx.lineTo(endX * width, endY * height);
    ctx.lineWidth = size;
    ctx.strokeStyle = color;
    ctx.stroke();
  }

  function draw(dt, time, target, poker, fall, fuel = 0) {
    intensity += (target - intensity) * Math.min(1, dt * 2.1);
    const t = reduced.matches ? 0 : time, y = height * .85, x = width * .5;
    ctx.clearRect(0, 0, width, height);
    const heat = ctx.createRadialGradient(x, y, 0, x, y, width * .47);
    heat.addColorStop(0, `rgba(244,97,38,${.11 + intensity * .28})`);
    heat.addColorStop(.49, 'rgba(213,66,25,.11)');
    heat.addColorStop(1, 'rgba(76,20,10,0)');
    ctx.fillStyle = heat;
    ctx.fillRect(0, 0, width, height);
    for (let i = 0; i < 56; i++) {
      const px = x + (i * 17 % 53 - 26) * width * .011;
      const py = y + (i * 13 % 19 - 3) * height * .006;
      const pulse = .5 + Math.sin(t * 2.13 + i * 4.49) * .24;
      ctx.globalAlpha = pulse;
      ctx.fillStyle = palette[i % palette.length];
      ctx.fillRect(px, py, 1.1 + i % 5, 1 + i % 4);
    }
    // 最上面的木柴滚落到炭床，较低的三根由客厅的立体铁架承托。
    ctx.globalAlpha = 1;
    const logY = .78 + fall * .08;
    stroke(.34, logY, .69, .84, 24, '#351515');
    stroke(.34, logY - .012, .69, .83, 6, '#b04d23');
    stroke(.38, logY + .018, .63, .865, 3, '#ee7024');
    if (fuel > 0) {
      const drop = reduced.matches ? 0 : Math.max(0, 1 - (1 - fuel) * 2400);
      const top = .79 - .15 * fuel - .19 * drop;
      ctx.globalAlpha = Math.min(1, fuel * 6);
      stroke(.31, top + .15, .65, top, 26, '#3b1d18');
      stroke(.31, top + .13, .65, top - .02, 5, '#d8742a');
      stroke(.34, top + .16, .61, top + .042, 3, '#f89e39');
    }
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < 12; i++) {
      const phase = i * 2.143;
      const offset = (i - 5.5) / 11;
      const size = .82 + Math.sin(t * 3.45 + phase) * .16 + Math.cos(t * 5.2 + phase) * .10;
      const elevation = height * intensity * size * (.96 - Math.abs(offset) * .58);
      flame(x + offset * width * .57, y + (i % 3) * height * .015, width * (.074 + .018 * (i % 3)),
        elevation, phase, t, .46 + .09 * (i % 4));
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const spark = sparks[i];
      spark.age += dt;
      if (spark.age > spark.life) { sparks.splice(i, 1); continue; }
      if (reduced.matches) continue;
      const sx = width * (.5 + spark.x + spark.vx * spark.age + .014 * Math.sin(spark.age * 5 + i));
      const sy = height * (.92 - spark.y - spark.vy * spark.age + .026 * spark.age ** 2);
      ctx.globalAlpha = .92 * (1 - spark.age / spark.life);
      ctx.fillStyle = spark.tint;
      ctx.beginPath();
      ctx.arc(sx, sy, spark.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    if (poker > 0 && !reduced.matches) {
      const tipX = .96 - .47 * poker, tipY = .96 - .19 * poker;
      stroke(1, .99, tipX, tipY, 9, '#301c16');
      stroke(1, .98, tipX, tipY - .005, 3, '#e28e42');
      stroke(tipX, tipY, tipX - .025, tipY + .036, 8, '#301c16');
    }
  }

  return { ignite, draw };
}
