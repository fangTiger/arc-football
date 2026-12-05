// 场所单独入口：?view=venue&place=mint（直接进造币厂，不建城市）
// &shot=overview|press|furnace 固定机位；&vt=秒 固定场所时间 τ（截图用）；&rec=1 录像模式（window.__frame(dt) 推进一帧）
import * as THREE from 'three';
import { createEngine } from './engine.js';
import { buildMintVenue } from './venue-mint.js';
import { VENUE_GRADE } from './venue-grade.js';

const qs = new URLSearchParams(location.search), place = qs.get('place') || 'mint';
if (place !== 'mint') document.body.insertAdjacentHTML('beforeend', '<div style="position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);color:#fff">这个场所的室内场景还没做（目前只有造币厂）</div>');
const eng = createEngine(); window.__eng = eng;
const venue = buildMintVenue(eng.renderer); window.__venue = venue;
eng.dual.A = [venue.scene, venue.camera];
// 调试：&hide=类型名（Points / InstancedMesh 名称等）临时隐藏对象
for (const h of (qs.get('hide') || '').split(',').filter(Boolean)) venue.scene.traverse((o) => { if (o.type === h || o.name === h || o.material?.type === h) o.visible = false; });
VENUE_GRADE.apply(eng, 1);
venue.hud.show(true);
// 调试：&cam=x,y,z,tx,ty,tz,fov 自定义机位
import { SHOTS } from './venue-mint.js';
if (qs.has('cam')) { const c = qs.get('cam').split(',').map(Number); SHOTS.custom = { pos: c.slice(0, 3), tgt: c.slice(3, 6), fov: c[6] || 50 }; }
const shot = qs.has('cam') ? 'custom' : qs.get('shot'), vt = qs.has('vt') ? Number(qs.get('vt')) : null, REC = qs.has('rec');
let frames = 0;
function frame(dt) {
  venue.update(dt, vt != null ? { t: vt, shot } : { shot: shot || null });
  eng.render(venue.tau);
  if (++frames === 30) { window.__stats = eng.stats(); window.__ready = true; }
}
if (REC || vt != null) { window.__frame = (dt = 1 / 30) => frame(dt); for (let i = 0; i < 30; i++) frame(0); }
else { let last = performance.now(); const loop = () => { const n = performance.now(); frame(Math.min(.1, (n - last) / 1000)); last = n; requestAnimationFrame(loop); }; loop(); }
void THREE;
