"""blender -b --factory-startup -P build.py -- 场所 导出目录 素材目录 输出目录 [宽度 采样数]"""
import importlib.util, os, sys, time
sys.dont_write_bytecode = True
here = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [here, os.path.join(here, 'venues')]
from stage import Stage
from preview import preview
import auto
a = sys.argv[sys.argv.index('--') + 1:]; name, source, assets, out = a[:4]; width, samples = int(a[4]) if len(a) > 4 else 1280, int(a[5]) if len(a) > 5 else 64
os.makedirs(out, exist_ok=True); t = time.time(); venue = importlib.import_module(name) if importlib.util.find_spec(name) else None
s = Stage(f'{source}/{name}.json', assets, getattr(venue, 'LOOK', None)); s.camera(getattr(venue, 'HALF', (1.15, .6))); venue.build(s) if venue else (auto.dress(s), auto.fill(s), s.city()); print('搭建', round(time.time() - t, 1), '秒')
exr = s.render(f'{out}/{name}', width, samples); f = s.data['cameras'][0]; half = __import__('math').tan(__import__('math').radians(f['fov'] / 2))
crop = (min(1, half * 16 / 9 / s.half[0]), min(1, half / s.half[1])); preview(exr, f'{out}/{name}.jpg', s.data['exposure'], crop, s.look['key'])
if 'final' in a: s.finish(exr, out, crop, getattr(venue, 'EYES', ()), getattr(venue, 'FOLD', None), getattr(venue, 'SIDES', ()))
print('完成', round(time.time() - t, 1), '秒')
