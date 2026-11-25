// 姿态只推进动作状态并返回数值，不依赖场景、时间源或随机数。
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export function computePose(P, dt, time, speed, ctx = {}) {
  const amp = clamp(speed / 7, 0, 1), seed = P.idleSeed ?? 0;
  P.phase = (P.phase ?? 0) + dt * (2.6 + Math.max(0, speed) * 1.5);
  const s = Math.sin(P.phase), c = Math.cos(P.phase);
  const q = { hipYaw: s * .18 * amp, chestYaw: -s * .25 * amp,
    lean: -.08 - .22 * amp - .25 * clamp(ctx.acceleration ?? 0, -1, 1), roll: clamp((ctx.turnRate ?? 0) * .12, -.25, .25),
    bodyY: Math.abs(s) * .07 * amp + Math.sin(time * 2 + seed) * .006,
    bodyZ: Math.sin(time * (1 + seed % .5) + seed) * .04 * (1 - amp),
    hpL: s * .85 * amp, hpR: -s * .85 * amp,
    knL: -.05 - Math.max(0, -c) * 1.5 * amp, knR: -.05 - Math.max(0, c) * 1.5 * amp,
    ankL: c * .3 * amp, ankR: -c * .3 * amp,
    shL: -s * .8 * amp, shR: s * .8 * amp, shXL: -.12, shXR: .12, elL: .3 + 1.1 * amp, elR: .3 + 1.1 * amp,
    neckYaw: clamp(ctx.ballYaw ?? 0, -.9, .9), neckPitch: .05 };
  if (ctx.keeper && ctx.ballNear && speed < 1.2 && !P.act) Object.assign(q, { bodyY: -.13, lean: -.3, hpL: .3, hpR: .3, knL: -.5, knR: -.5, shXL: -.6, shXR: .6 });
  if (P.act === 'kick') {
    P.actT += dt; const u = clamp(P.actT / (P.actDur || .42), 0, 1);
    if (u >= 1) P.act = null;
    else Object.assign(q, { hpL: -.1, knL: -.08, hpR: u < .3 ? -.8 * u / .3 : u < .55 ? -.8 + 2.1 * (u - .3) / .25 : 1.3 * (1 - (u - .55) / .45),
      knR: u < .3 ? -1.3 * u / .3 : u < .55 ? -1.3 * (1 - (u - .3) / .25) : -.15 * Math.sin((u - .55) / .45 * Math.PI), shXL: -.9, shR: -.6, hipYaw: .35 * Math.sin(u * Math.PI), lean: -.1 });
  }
  if (P.act === 'dive') {
    P.actT += dt; const u = clamp(P.actT / (P.actDur || 1.1), 0, 1);
    if (P.actT >= (P.actDur || 1.1) + .6) P.act = null;
    else if (P.actT > 0) { const k = Math.sin(Math.min(1, u * 1.6) * Math.PI / 2); Object.assign(q, { roll: (ctx.diveSide ?? P.actSide ?? 1) * 1.25 * k, bodyY: Math.sin(Math.min(1, u * 1.4) * Math.PI) * .6, shXL: -2.8 * k, shXR: 2.8 * k, elL: .1, elR: .1, hpL: .2, hpR: -.2, knL: -.15, knR: -.15 }); }
  }
  if (P.celebrate > 0) {
    P.celebrate = Math.max(0, P.celebrate - dt); P.celebrateKind = clamp(Math.floor(P.celebrateKind ?? 0), 0, 2);
    const j = Math.abs(Math.sin(time * 7 + seed));
    if (P.celebrateKind === 0) Object.assign(q, { bodyY: j * .45, shXL: -2.7, shXR: 2, elL: 1, elR: 1.3, knL: -j * .8, knR: -j * .8 });
    if (P.celebrateKind === 1) Object.assign(q, { shXL: -1.4, shXR: 1.4, elL: .1, elR: .1 });
    if (P.celebrateKind === 2) Object.assign(q, { bodyY: 0, shXL: -2.9, shXR: 2.9, elL: 0, elR: 0 });
  }
  return q;
}
