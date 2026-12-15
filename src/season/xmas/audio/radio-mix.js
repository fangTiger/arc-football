const HOUSE_LEVEL = 10 ** (-6 / 20);
const ROOM_FADE = .2; // 四个时间常数内接近目标，约 0.8 秒。

export function createRadioMix({ context, dryDestination, dryTarget }, room, ducked) {
  const direct = context.createGain(), filtered = context.createGain(), duck = context.createGain();
  const highpass = context.createBiquadFilter(), lowpass = context.createBiquadFilter();
  highpass.type = 'highpass';
  highpass.frequency.value = 120;
  lowpass.type = 'lowpass';
  lowpass.frequency.value = 5000;
  highpass.Q.value = lowpass.Q.value = 0;
  direct.gain.value = Number(room === 'map');
  filtered.gain.value = room === 'house' ? HOUSE_LEVEL : 0;
  duck.gain.value = ducked ? .15 : 1;
  // 地图干声与小屋滤波并联，进出小屋时不需要重连媒体节点。
  dryDestination.connect(direct);
  direct.connect(dryTarget);
  dryDestination.connect(highpass);
  highpass.connect(lowpass);
  lowpass.connect(filtered);
  filtered.connect(duck);
  duck.connect(dryTarget);
  return {
    setRoom(next) {
      const now = context.currentTime;
      direct.gain.setTargetAtTime(Number(next === 'map'), now, ROOM_FADE);
      filtered.gain.setTargetAtTime(next === 'house' ? HOUSE_LEVEL : 0, now, ROOM_FADE);
    },
    setDucked(active) {
      duck.gain.setTargetAtTime(active ? .15 : 1, context.currentTime, active ? .04 : .12);
    },
    dispose() {
      for (const node of [direct, highpass, lowpass, filtered, duck]) node.disconnect();
    },
  };
}
