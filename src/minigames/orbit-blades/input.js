export function heldPointerMotion(pointer, center, out) {
  out.x = out.z = 0;
  if (!pointer.held) return;
  const x = pointer.x - center.x, z = pointer.y - center.y;
  const distance = Math.hypot(x, z);
  if (distance <= 40) return;
  const strength = Math.min(1, (distance - 40) / 120) / distance;
  out.x = x * strength;
  out.z = z * strength;
}
