export function isMiniGameEmbed(path) {
  return typeof path === 'string' && /^games\/[a-z0-9-]+\/(?!\.{1,2}$)[a-z0-9._-]+$/.test(path);
}
