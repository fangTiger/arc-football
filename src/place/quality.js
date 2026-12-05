export function wantsLite(params, reduced = false, webgl = true) {
  return params.has('lite') || reduced || !webgl;
}

export function createLowFpsWatch() {
  let slow = 0;
  return (dt, low) => {
    if (!low || dt <= 1 / 30 || dt >= 1) slow = 0;
    else slow += dt;
    return slow >= 5;
  };
}
