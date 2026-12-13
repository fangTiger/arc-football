import { LANES } from './chart.js';

// 第 1 章键位预示：音符到达判定线前多少秒点亮对应键帽。
export const HINT_LEAD = 0.4;

/**
 * 计算需要点亮键位提示的轨道。
 *
 * 只看到达时间早于 until（第 1 章结束时刻）的音符；音符仍未判定（states 中没有记录）
 * 且距判定线不超过 HINT_LEAD 秒时点亮，按中或 Miss 后自然熄灭。
 *
 * @param {Array<{id:number,t:number,lane:number}>} notes 按时间排序的音符
 * @param {Map<number, number>} states 已判定音符的状态
 * @param {number} time 当前音频时间（秒）
 * @param {number} until 预示截止时刻，非有限值表示不提示
 * @param {Uint8Array} out 长度为轨道数的输出，1 表示点亮
 * @returns {Uint8Array} out
 */
export function keyHints(notes, states, time, until, out = new Uint8Array(LANES)) {
  out.fill(0);
  if (!(until > time - HINT_LEAD)) return out;
  for (const { id, t, lane } of notes) {
    if (t >= until || t - time > HINT_LEAD) break;
    if (!states.has(id)) out[lane] = 1;
  }
  return out;
}
