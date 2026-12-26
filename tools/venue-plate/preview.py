"""把 EXR 按页面的色调换算成 JPEG，便于在出正式图前比较。"""
import bpy, numpy as np

A = np.array([[.59719, .35458, .04823], [.076, .90834, .01566], [.0284, .13383, .83777]]); B = np.array([[1.60475, -.53108, -.07367], [-.10208, 1.10813, -.00605], [-.00327, -.07276, 1.07602]])

def read(path):
    i = bpy.data.images.load(path, check_existing=False); i.colorspace_settings.name = 'Non-Color'; a = np.empty(len(i.pixels), np.float32); i.pixels.foreach_get(a); a = a.reshape(i.size[1], i.size[0], 4); bpy.data.images.remove(i); return a

def write(rgb, path, kind='JPEG', quality=88):
    h, w = rgb.shape[:2]; i = bpy.data.images.new('out', w, h, alpha=False); i.colorspace_settings.name = 'Non-Color'
    i.pixels.foreach_set(np.concatenate([rgb.astype(np.float32), np.ones((h, w, 1), np.float32)], -1).ravel()); s = bpy.context.scene; v = s.view_settings.view_transform; s.view_settings.view_transform = 'Raw'
    s.render.image_settings.file_format = kind; s.render.image_settings.color_mode = 'RGB'; s.render.image_settings.quality = quality
    if kind != 'WEBP' and kind != 'JPEG': s.render.image_settings.color_depth = '8'
    i.save_render(path, scene=s); bpy.data.images.remove(i); s.view_settings.view_transform = v

def tone(a, exposure=1, contrast=1.08):
    c = np.maximum(a[..., :3], 0) * exposure / .6; c = c @ A.T; c = (c * (c + .0245786) - .000090537) / (c * (.983729 * c + .4329510) + .238081); c = np.clip(c @ B.T, 0, 1)
    c = np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055); return np.clip((c - .5) * contrast + .5, 0, 1)

def gain(a, crop, key):
    """自动曝光：让默认机位画面的几何平均亮度落在 key。屏幕等极亮处不主导结果。"""
    h, w = a.shape[:2]; cw, ch = round(w * crop[0]), round(h * crop[1]); y, x = (h - ch) // 2, (w - cw) // 2; q = np.clip(np.nan_to_num(a[y:y + ch:4, x:x + cw:4, :3]) @ [.2126, .7152, .0722], .004, 2)
    return float(np.clip(key / np.exp(np.log(q).mean()), .15, 6))

def preview(exr, out, exposure=1, crop=None, key=None):
    a = read(exr)
    if key: g = gain(a, crop, key); print('曝光系数', round(g, 2)); a = a * g
    if crop:  # 只留默认机位看得到的部分
        h, w = a.shape[:2]; cw, ch = round(w * crop[0]), round(h * crop[1]); y, x = (h - ch) // 2, (w - cw) // 2; a = a[y:y + ch, x:x + cw]
    write(tone(a, exposure), out)
