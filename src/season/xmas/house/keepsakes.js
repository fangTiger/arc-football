// 每片雪有固定起点与阻力。摇动把积雪带离底座，玻璃内壁只反弹法向分量。
export function createSnow() {
  const flakes = Array.from({length:300}, (_, i) => ({
    x: 256 + Math.sin(i*5.31)*127, y: 355 + i*13%25, size: 1.2 + i%7*.38,
    z: Math.cos(i*7.73)*49, vx: 0, vy: 0, vz: 0, floor: 355+i*13%25,
  }));
  return {
    flakes,
    shake(dx) {
      flakes.forEach((f, i) => {
        f.vx = Math.cos(i*4)*124 - dx*2.7;
        f.vz = Math.sin(i*7.37)*155;
        f.vy = -(128+i*41%281) * Math.min(1, .48 + Math.abs(dx)/46);
      });
    },
    push(dx) {
      flakes.forEach((f,i) => {
        if (f.y === f.floor) f.vy = -(110+i*13%210);
        f.vx = Math.max(-260,Math.min(260,f.vx-dx*3));
        f.vz += Math.sin(i*7.37)*24;
      });
    },
    advance(dt) {
      flakes.forEach((f, i) => {
        if (f.y === f.floor && f.vy === 0) return;
        f.vy = Math.min(31+i%33, f.vy + dt*159);
        f.vx *= Math.exp(-dt*1.42);
        f.vz *= Math.exp(-dt*1.67);
        f.z += f.vz*dt;
        f.x += f.vx*dt;
        f.y += f.vy*dt;
        const x = f.x-256, y = f.y-227, r = Math.hypot(x,y,f.z);
        if (r > 199) {
          f.x = 256+199*x/r;
          f.y = 227+199*y/r;
          const z = f.z;
          f.z = 199*z/r;
          const impulse = Math.max(0, (x*f.vx+y*f.vy+z*f.vz)/r)*1.5;
          f.vz -= impulse*z/r;
          f.vx -= impulse*x/r;
          f.vy -= impulse*y/r;
        }
        if (f.y >= f.floor) { f.y = f.floor; f.vy = f.vx = f.vz = 0;
          const reach = Math.sqrt(199**2-(f.floor-227)**2), radial = Math.hypot(f.x-256,f.z);
          if (radial > reach) { f.x = 256+(f.x-256)*reach/radial; f.z *= reach/radial; } }
      });
    },
  };
}
