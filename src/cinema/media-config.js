export const DEFAULT_MEDIA_BASE = 'https://video.captain-dock.xyz/night-school';
export const cinemaFixture = () => globalThis.__cityE2E?.cinema;
export const mediaBase = () => cinemaFixture()?.mediaBase ?? import.meta.env?.VITE_CINEMA_MEDIA_BASE ?? DEFAULT_MEDIA_BASE;

export function cinemaEnabled() {
  return Boolean(cinemaFixture() || mediaBase().trim());
}
