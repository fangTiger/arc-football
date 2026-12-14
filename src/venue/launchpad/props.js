import { rng } from '../../render/textures.js';
import { lang } from '../../world/i18n-city.js';
import { dressing, lightPool, skyline } from '../interior-dressing.js';
import { lit, surface } from '../market-scene.js';

export function dressHangar(scene, { beam, dark, amber, rail }, [px, , pz]) {
  dressing(scene, ({ box, cylinder, sphere, panel, graphic, label, pendant, ground }) => {
    const steel = surface('#303e47', { metalness: .34 });
    const copper = surface('#a76c47');
    const enamel = surface('#696e63');
    const cushion = surface('#466266');
    const glow = lit('#edc49a');
    const bolt = surface('#869698', { metalness: .45 });
    const pool = graphic(128, 128, lightPool, { transparent: true });
    const night = graphic(1024, 640, skyline('hangar'));

    // 门洞从内框退到夜景，贴地的门槛保留通行空间。
    {
      const x = 9.25;
      box(dark, x, 3.8, -5.94, 4, 6.6, .32);
      panel(night, x, 3.65, -5.775, 3.56, 5.95, [.61, .99]);
      for (const side of [-1, 1]) box(beam, x + side * 1.83, 3.65, -5.59, .19, 6.3, .42);
      box(steel, x, 6.71, -5.59, 4.02, .36, .42);
      box(steel, x, .57, -5.59, 4.02, .26, .42);
      box(amber, x, 6.45, -5.34, 3.65, .071, .12);
    }
    label(2.50, .36, 9.25, 6.70, -5.35, '东侧机库门', 'EAST HANGAR');
    for (const [x, z, size] of [[-7.3, -.45, 1.32], [-2.1, -1.65, 1.16], [4.9, -2.1, 1.26], [5.25, 3.3, 1.12]]) {
      pendant(steel, glow, x, 6.08, z, 11.4, size);
      ground(pool, x, .028, z, 6.4, 7.5);
    }

    const field = graphic(768, 768, (ctx, w, h) => {
      const random = rng(108);
      ctx.fillStyle = '#354751';
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 96) for (let x = 0; x < w; x += 96) {
        ctx.fillStyle = ['#354650', '#394b56', '#3e505a', '#32444d'][Math.floor(random() * 4)];
        ctx.fillRect(x + 1, y + 1, 94, 94);
      }
      for (let i = 0; i < 8500; i++) {
        ctx.fillStyle = i % 3 ? '#151d2524' : '#c5d3da29';
        ctx.fillRect(random() * w, random() * h, 1 + random() * 4, 1);
      }
    }, { floor: true });
    ground(field, 0, -.007, 8.8, 33.35, 37.74);
    const stripe = graphic(192, 40, (ctx, w, h) => {
      ctx.fillStyle = '#b2884b';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#272d31';
      ctx.lineWidth = 10;
      for (let x = -20; x < w + 25; x += 22) {
        ctx.beginPath(); ctx.moveTo(x, h); ctx.lineTo(x + 36, 0); ctx.stroke();
      }
    }, { floor: true });
    for (const x of [-8.9, -2.8]) ground(stripe, x, .023, pz, .30, 6.75);
    for (const z of [pz - 3.23, pz + 3.23]) ground(stripe, px - .08, .023, z, 6, .24);
    for (let i = 0; i < 20; i++) {
      const angle = i * Math.PI / 10;
      cylinder(i % 5 === 0 ? glow : bolt, px + Math.cos(angle) * 1.70, .024, pz + Math.sin(angle) * 1.70, .13, .04, .13);
    }

    const display = graphic(512, 160, (ctx, w, h) => {
      ctx.fillStyle = '#10232c'; ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 4; i++) {
        const left = 12 + i * 127;
        ctx.strokeStyle = '#558b8a'; ctx.strokeRect(left, 12, 103, 135);
        ctx.fillStyle = '#538a86'; ctx.fillRect(left + 8, 24, 63, 7);
        ctx.strokeStyle = '#90cfb6'; ctx.beginPath();
        for (let j = 0; j < 7; j++) ctx.lineTo(left + 8 + j * 14, 91 - (j * j + i * 13) % 38);
        ctx.stroke();
        for (let j = 0; j < 4; j++) ctx.fillRect(left + 9 + j * 20, 112, 12, 9 + (i * j + 3) % 14);
      }
    });
    for (const x of [-9.3, 7.41]) {
      box(steel, x, 2.19, -4.73, 2.98, .98, .18);
      panel(display, x, 2.19, -4.631, 2.82, .86);
      box(steel, x, 1.38, -4.52, 3.24, .22, .43);
      for (let i = 0; i < 15; i++) box(i % 5 ? rail : amber, x - 1.40 + i * .20, 1.43, -4.285, .086, .056, .027);
      box(beam, x - 1.64, 1.42, -4.72, .11, 2.63, .23);
    }

    // 榜下保留火箭升降层，流程图退到背墙并使用低亮度暖色标线。
    const sequence = graphic(1024, 250, (ctx, w, h) => {
      ctx.fillStyle = '#263841';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#627777';
      ctx.lineWidth = 3;
      ctx.strokeRect(9, 9, w - 18, h - 18);
      const stages = lang() === 'zh' ? ['机体检查', '发射许可', '点火升空', '架位归档'] : ['CHECKOUT', 'CLEARANCE', 'LIFTOFF', 'BERTH LOG'];
      ctx.font = '600 29px system-ui, sans-serif';
      ctx.textAlign = 'center';
      for (const [i, stage] of stages.entries()) {
        const x = 128 + 256 * i;
        ctx.strokeStyle = '#ac895e';
        ctx.strokeRect(x - 37, 47, 74, 74);
        ctx.fillStyle = '#d6b889';
        ctx.fillText(String(i + 1).padStart(2, '0'), x, 95);
        ctx.fillStyle = '#b8c7c0';
        ctx.fillText(stage, x, 169, 216);
        if (i < stages.length - 1) {
          ctx.beginPath();
          ctx.moveTo(x + 55, 85); ctx.lineTo(x + 201, 85);
          ctx.lineTo(x + 190, 76); ctx.moveTo(x + 201, 85); ctx.lineTo(x + 190, 94);
          ctx.stroke();
        }
      }
    }, { localized: true });
    box(steel, .18, 3.26, -5.46, 9.9, 1.81, .28);
    panel(sequence, .18, 3.26, -5.31, 9.62, 1.66);
    for (const dx of [-4.70, 4.70]) {
      box(copper, .18 + dx, 3.26, -5.29, .066, 1.72, .04);
    }
    for (const x of [-10.55, 8.3]) {
      box(copper, x, .65, -.18, .86, 1.27, .72);
      box(steel, x, 1.31, -.18, .95, .10, .80);
      for (let i = 0; i < 5; i++) {
        box(dark, x, .23 + i * .208, .191, .76, .168, .041);
        box(bolt, x, .27 + i * .208, .222, .30, .034, .046);
      }
      for (const dx of [-.67, -.99]) {
        cylinder(enamel, x + dx, .54, -.26, .27, .94, .27);
        sphere(enamel, x + dx, .99, -.26, .27, .29, .27);
        cylinder(bolt, x + dx, 1.14, -.26, .085, .16, .085);
        cylinder(copper, x + dx, .36, -.26, .28, .08, .28);
      }
    }

    // 座椅停在看台后沿，给两排观众保留走道。
    for (const [z, seats] of [[5.37, [-1.74, -.60, .54, 1.68, 4.79]], [6.82, [-1.74, -.60, .54, 1.68]]]) for (const x of seats) {
      const base = z > 6 ? .51 : .20;
      box(steel, x, base + .19, z, .12, .35, .42);
      box(cushion, x, base + .35, z, .81, .14, .53);
      box(cushion, x, base + .60, z + .24, .81, .48, .115).rotation.x = -.14;
      for (const dx of [-.42, .42]) box(beam, x + dx, base + .42, z + .02, .05, .07, .54);
    }
    // 三排新台阶与原有两层连成看台，中部保留横向通道。
    for (let i = 0; i < 3; i++) {
      const z = 7.89 + i * 1.57, h = .82 + i * .31;
      box(steel, 1.5, h / 2, z, 9.50, h, 1.54);
      box(amber, 1.5, h - .055, z + .783, 9.27, .053, .043);
      for (const x of [-2.67, -1.57, -.47, 1.72, 2.82, 3.92, 5.02]) {
        box(beam, x, h + .18, z, .15, .34, .42);
        box(cushion, x, h + .35, z, .81, .14, .53);
        box(cushion, x, h + .59, z + .24, .81, .48, .115).rotation.x = -.14;
      }
    }
    for (const x of [-3.25, -1, 1.25, 3.5, 6.25]) box(amber, x, .93, 3.95, .10, .19, .11);
  });
}
