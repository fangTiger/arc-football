"""把 Poly Haven（CC0）贴图合成室内用的纹理条，六种材质自上而下排列。

用法：blender -b --factory-startup -P surfaces.py -- 素材目录 输出目录
红、绿两个通道存法线的横竖分量，蓝色通道存相对明暗（128 为平均值），颜色由网页保留原配色。
"""
import os
import sys

import bpy
import numpy as np

SOURCE, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
# 名称、明暗起伏的保留比例、是否转 90 度（木纹统一为横向）
LAYERS = [('american_walnut_veneer', 1.5, False), ('painted_plaster_wall', .8, False), ('plastered_wall_04', .7, False),
          ('rough_linen', 1.2, False), ('brown_leather', 1., False), ('concrete_floor_02', .55, False)]
SIZE = 1024


def pixels(path):
    image = bpy.data.images.load(path)
    image.colorspace_settings.name = 'Non-Color'
    if tuple(image.size) != (SIZE, SIZE):   # 个别贴图不是正方形或尺寸不同
        image.scale(SIZE, SIZE)
    data = np.empty(image.size[0] * image.size[1] * 4, np.float32)
    image.pixels.foreach_get(data)
    data = data.reshape(image.size[1], image.size[0], 4)
    bpy.data.images.remove(image)
    assert data.shape[0] == SIZE
    return data[..., :3]


def smooth(field, radius):
    """循环边界的低通滤波，用来去掉大块明暗，避免平铺时看出重复。"""
    freq = np.fft.fftfreq(SIZE)
    gauss = np.exp(-2 * (np.pi * radius * freq) ** 2)
    return np.real(np.fft.ifft2(np.fft.fft2(field) * gauss[:, None] * gauss[None]))


rows = []
for name, gain, turn in LAYERS:
    tone = pixels(os.path.join(SOURCE, name, 'diff.jpg')).mean(axis=2)
    normal = pixels(os.path.join(SOURCE, name, 'nor.jpg'))
    broad = smooth(tone, 90)
    ratio = 1 + (tone / np.maximum(broad, .02) - 1) * gain
    rows.append(np.dstack([normal[..., 0], normal[..., 1], np.clip(ratio * .5, 0, 1), np.ones_like(tone)]))
    print('材质', name, '明暗起伏', round(float(ratio.std()), 3), '凹凸', round(float(normal[..., :2].std()), 3))
strip = np.concatenate(rows[::-1])
image = bpy.data.images.new('strip', SIZE, SIZE * len(LAYERS))
image.colorspace_settings.name = 'Non-Color'
image.pixels.foreach_set(strip.astype(np.float32).ravel())
image.file_format = 'WEBP'
path = os.path.join(OUT, 'surfaces.webp')
image.save(filepath=path, quality=86)
print('体积', os.path.getsize(path))
