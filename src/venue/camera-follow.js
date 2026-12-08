function followPreference() {
  let follow = true;
  return {
    get: () => follow,
    set(on) { follow = on; },
  };
}

export const cameraFollow = followPreference();
export const lighthouseFollow = followPreference();
export const postFollow = followPreference();

export function resetCameraFollow() {
  for (const preference of [cameraFollow, lighthouseFollow, postFollow]) preference.set(true);
}
