import { loadVenueSnapshot } from '../chain/recent-snapshot.js';
export { needsRecentSnapshotRefresh, refreshVenueSnapshot, waitForSnapshotHead } from '../chain/recent-snapshot.js';

export async function openVenueSnapshot(network, id, signal, allowSingle) {
  const boot = document.getElementById('city-boot');
  const value = await loadVenueSnapshot(network, id, {
    signal, allowSingle, waitForPrefetch: allowSingle && !!boot && boot.dataset.phase !== 'ready',
  });
  signal.throwIfAborted();
  return value;
}
