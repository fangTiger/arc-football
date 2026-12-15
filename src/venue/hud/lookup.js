import { getSharedLookup } from '../../ui/lookup.js';

export function createVenueLookup({ net, opener, overlay, ctx, active, onClose }) {
  const href = opener?.getAttribute('href');
  let resume;
  const lookup = getSharedLookup(net, {
    context: 'venue',
    goToPlace: focus => ctx.go('map', { focus }),
    onOpenStadium: address => ctx.go('stadium', { addr: address }),
    onOpen() {
      for (const child of overlay.children) if (child.tagName !== 'BUTTON') child.inert = true;
      resume = ctx.place.pauseRendering();
    },
    onClose() {
      for (const child of overlay.children) child.inert = false;
      resume?.();
      resume = undefined;
      onClose();
      if (active() && href && !opener.isConnected) {
        [...overlay.querySelectorAll('.venue-detail a[href]')]
          .find(link => link.getAttribute('href') === href)?.focus({ preventScroll: true });
      }
    },
  });
  return { open: addr => lookup.open(addr), close: () => lookup.close(),
    escape: () => lookup.escape(), get paused() { return !!resume; } };
}
