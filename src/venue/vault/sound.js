// 音色在进入金库时加载，共用全局声音开关和场所混音。
export function synthVault(name, at, out, tone, noise) {
  if (name === 'tube') {
    noise(at, { f: 270, f2: 2100, q: .86, peak: .18, a: .06, d: .48, out });
    tone(at + .13, { type: 'sine', f: 410, f2: 1120, peak: .048, a: .07, d: .40, out });
  } else if (name === 'gear') {
    for (let i = 0; i < 5; i++) {
      const tap = at + .10 + i * .085;
      tone(tap, { type: 'triangle', f: 246 - i * 18, f2: 88, peak: .078, d: .15, out });
      noise(tap, { f: 1600, q: 1.7, peak: .094, d: .055, out });
    }
  } else if (name === 'engine') {
    tone(at, { type: 'sawtooth', f: 35, f2: 81, lp: 195, peak: .14, a: .31, d: 2.45, out });
    tone(at, { type: 'triangle', f: 67, f2: 146, peak: .10, a: .20, d: 2.28, out });
    noise(at, { type: 'lowpass', f: 260, f2: 580, q: .68, peak: .095, a: .29, d: 2.10, out });
  }
}
