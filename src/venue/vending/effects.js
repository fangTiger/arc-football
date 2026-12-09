const FLASH_DURATION = .72;

export function dispenseGlow(age) {
  return age >= 0 && age < FLASH_DURATION ? (1 - age / FLASH_DURATION) ** 2 : 0;
}
