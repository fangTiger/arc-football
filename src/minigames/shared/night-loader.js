// 写实背景的加载入口：只有这几行随游戏下载，其余按需加载。
const capable = () => matchMedia('(hover: hover) and (pointer: fine)').matches && !new URLSearchParams(location.search).has('plain');

/**
 * @param {'beat'|'bridge-hold'|'sorter'|'orbit-blades'} id
 * @param {{renderer: object, scene: object, camera: object, hide: object[], high: boolean, onShow?: Function}} options
 */
export function dressNight(id, { high, onShow, ...options }) {
  let gone = false, night = null;
  if (high && capable()) {
    import('./night/index.js').then(({ mountNight }) => mountNight(id, { ...options, alive: () => !gone })).then(made => {
      if (!made) return;
      night = made;
      onShow?.(made);
    }).catch(error => console.warn('写实背景加载失败，沿用原背景', error));
  }
  return {
    get active() { return Boolean(night); },
    update(state) { night?.update(state); },
    dispose() { gone = true; night?.dispose(); night = null; },
  };
}
