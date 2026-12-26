# 街道车辆：Gazebo Fuel 的 OpenRobotics 车模（CC0；两款货车为 CC BY 4.0，署名见 cars-LICENSE.txt）合成一个模型文件、一张颜色图集、一张分区图。
# 用法：Blender -b --factory-startup -P cars.py -- 素材目录 输出目录
# 素材目录下每款车一个文件夹，内含解压后的 meshes 与 materials。
import bpy, os, sys
import numpy as np
import xml.etree.ElementTree as ET

SOURCE, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
CELL, COLS, ROWS, WHEEL = 768, 4, 3, 10  # 图集 4×3 格，车身依次排列，第 11 格再分四份放车轮

# 坐标以贴图左上角为原点、边长 1000。paint 是漆面矩形，glass 与 lamp 是多边形；红色尾灯按颜色自动识别。
CARS = [
    dict(name='hatch', folder='Hatchback', mesh='hatchback.obj', scale=.0254, body='hatchback.png', wheel=0,
         paint=[(0, 0, 509, 1000), (745, 310, 1000, 1000)],
         glass=[[(268, 118), (318, 155), (333, 215), (350, 375), (350, 500), (330, 605), (298, 728), (250, 650), (243, 560), (230, 400), (238, 200)],
                [(365, 527), (509, 540), (509, 795), (405, 773), (327, 740), (345, 600)], [(745, 680), (893, 693), (915, 803), (775, 805), (745, 795)]],
         lamp=[[(270, 835), (300, 885), (385, 935), (380, 955), (340, 958), (300, 935), (262, 885)]]),
    dict(name='suv', folder='SUV', mesh='suv.obj', scale=.06, body='suv.png', wheel=1,
         paint=[(285, 20, 530, 235), (635, 20, 840, 230), (0, 245, 565, 445), (0, 730, 860, 1000)],
         glass=[[(22, 908), (205, 905), (210, 975), (30, 975)], [(245, 900), (390, 900), (388, 970), (250, 970)], [(430, 900), (597, 895), (570, 968), (432, 968)],
                [(638, 113), (803, 113), (803, 197), (638, 197)], [(567, 245), (668, 245), (668, 445), (567, 435)], [(425, 245), (545, 245), (545, 355), (425, 355)]],
         lamp=[[(860, 480), (922, 480), (922, 540), (860, 540)], [(755, 638), (797, 638), (797, 678), (755, 678)]]),
    dict(name='pickup', folder='Pickup', mesh='pickup.dae', scale=.0254, body='pickup_diffuse.jpg', wheel=2,
         paint=[(30, 10, 1000, 290), (200, 505, 905, 695), (110, 805, 285, 935), (635, 25, 955, 90)],
         glass=[[(300, 110), (350, 40), (380, 25), (475, 22), (487, 105), (365, 122)], [(503, 20), (560, 22), (577, 100), (505, 105)],
                [(385, 510), (545, 510), (572, 655), (465, 683), (420, 650), (395, 590)], [(820, 505), (905, 505), (905, 658), (828, 615)]],
         lamp=[[(907, 738), (960, 748), (978, 775), (975, 803), (915, 800)]], erase=[(270, 870, 24)]),
    dict(name='sedan', folder='Prius_Hybrid', mesh='Hybrid.obj', scale=.01, body='Hybrid.png', wheel=0, drop=('Hybrid_Interior',), panes='Windows',
         paint=[(0, 0, 462, 1000), (462, 0, 1000, 105), (648, 105, 1000, 1000)],
         glass=[[(250, 110), (275, 170), (285, 265), (292, 400), (290, 500), (275, 620), (258, 710), (230, 660), (213, 540), (207, 400), (215, 250), (240, 120)],
                [(262, 105), (300, 87), (432, 85), (432, 215), (312, 215), (285, 180)], [(310, 510), (430, 515), (428, 755), (283, 735), (297, 600)],
                [(650, 820), (865, 820), (865, 868), (710, 865), (655, 835)]],
         lamp=[[(278, 800), (300, 850), (355, 897), (290, 908), (270, 850)]]),
    dict(name='bus', folder='Bus', mesh='bus.obj', scale=.01, body='bus.png', wheel=1,
         paint=[(0, 0, 535, 1000), (535, 300, 700, 1000)],
         glass=[[(0, 355), (435, 355), (435, 458), (0, 458)], [(440, 352), (480, 355), (505, 405), (525, 620), (440, 620)],
                [(510, 355), (618, 318), (660, 420), (697, 482), (545, 505), (535, 480)], [(165, 708), (707, 708), (707, 815), (165, 815)], [(30, 655), (122, 682), (95, 795), (60, 797), (5, 788)]],
         lamp=[[(540, 550), (600, 550), (600, 570), (540, 570)]]),
    dict(name='ambulance', folder='Ambulance', mesh='ambulance.obj', scale=.0254, body='ambulance.png', wheel=1, white=True,
         paint=[(0, 470, 640, 1000), (0, 100, 545, 270), (565, 60, 910, 270), (650, 270, 910, 480), (650, 735, 1000, 1000)],
         glass=[[(268, 112), (440, 135), (428, 280), (268, 272)], [(668, 752), (770, 750), (828, 808), (828, 838), (668, 838)], [(628, 170), (704, 170), (704, 252), (628, 252)]],
         lamp=[[(74, 106), (124, 106), (124, 165), (74, 165)]]),
    # 运钞车与救护车同型，去掉标志和色带
    dict(name='van', folder='Ambulance', mesh='ambulance.obj', scale=.0254, body='ambulance.png', wheel=1, plain=[(575, 100, 705, 135), (810, 98, 856, 130)],
         paint=[(0, 470, 640, 1000), (0, 100, 545, 270), (565, 60, 910, 270), (650, 270, 910, 480), (650, 735, 1000, 1000)],
         glass=[[(268, 112), (440, 135), (428, 280), (268, 272)], [(668, 752), (770, 750), (828, 808), (828, 838), (668, 838)], [(628, 170), (704, 170), (704, 252), (628, 252)]],
         lamp=[[(74, 106), (124, 106), (124, 165), (74, 165)]]),
    dict(name='fire', folder='Fire_truck', mesh='fire_truck.obj', scale=.1, body='fire_truck.png', wheel=1, turn=-1, drop=('Firetruck_Axle',), paint=[],
         glass=[[(725, 490), (802, 490), (802, 553), (725, 553)], [(835, 490), (878, 490), (878, 553), (835, 553)], [(884, 490), (950, 490), (950, 553), (884, 553)], [(545, 810), (680, 810), (680, 872), (545, 872)]],
         lamp=[[(612, 940), (655, 940), (655, 957), (612, 957)]]),
    dict(name='box', folder='TruckBox', mesh='truck.obj', scale=1.55, body='TruckBox_Diffuse.png', wheel=1, single=True, turn=1,
         paint=[(0, 0, 390, 500), (500, 500, 1000, 1000)], glass=[[(500, 0), (1000, 0), (1000, 225), (500, 225)]], lamp=[]),
    dict(name='lorry', folder='TruckDelivery', mesh='truck.obj', scale=1.42, open=(1.72, -1.1), body='TruckDelivery_Diffuse.png', wheel=1, single=True, turn=1,
         paint=[(500, 0, 1000, 1000)], glass=[[(0, 0), (490, 0), (490, 370), (0, 370)]], lamp=[[(0, 375), (205, 375), (205, 490), (0, 490)]]),
]
WHEELS = ['Prius_Hybrid/x/materials/textures/Wheels3.png', 'SUV/x/materials/textures/wheels_01.png', 'Pickup/x/materials/textures/wheels2.jpg']
HUBS = {0: [(250, 245), (750, 245), (750, 745)]}  # 轮毂中心的品牌标，填成素面


def picture(path, size):
    """读一张贴图，第一行在上方，缩到指定边长。"""
    image = bpy.data.images.load(path)
    image.scale(size, size)
    data = np.empty(size * size * 4, np.float32)
    image.pixels.foreach_get(data)
    bpy.data.images.remove(image)
    return data.reshape(size, size, 4)[::-1, :, :3].copy()


def polygon(size, points):
    y, x = np.mgrid[0:size, 0:size] * 1000 / size
    inside = np.zeros((size, size), bool)
    for (ax, ay), (bx, by) in zip(points, points[1:] + points[:1]):
        if ay != by: inside ^= ((ay > y) != (by > y)) & (x < (bx - ax) * (y - ay) / (by - ay) + ax)
    return inside


def erase(data, x, y, radius):
    """用周围一圈的平均色盖住一个圆。"""
    size = len(data); v, u = np.mgrid[0:size, 0:size] * 1000 / size; far = np.hypot(u - x, v - y)
    data[far < radius] = np.median(data[(far > radius) & (far < radius * 1.25)], axis=0)


def save(data, name, quality):
    high, wide = data.shape[:2]
    image = bpy.data.images.new(name, wide, high, alpha=False)
    image.colorspace_settings.name = 'Non-Color'
    image.pixels.foreach_set(np.dstack([data, np.ones((high, wide))])[::-1].astype(np.float32).ravel())
    image.file_format = 'WEBP'
    path = os.path.join(OUT, name)
    image.save(filepath=path, quality=quality)
    print('贴图', name, os.path.getsize(path) // 1024, 'KB')


def collada(path):
    """皮卡只有 COLLADA 格式，新版 Blender 不再支持，这里只读三角面。"""
    root = ET.parse(path).getroot(); ns = {'c': root.tag[1:].split('}')[0]}; geometry = root.find('.//c:geometry', ns)
    read = lambda key: np.array(geometry.find(f".//c:source[@id='{key}']/c:float_array", ns).text.split(), float)
    points = read('geom-Truck-positions').reshape(-1, 3); stride = int(geometry.find(".//c:source[@id='geom-Truck-map1']//c:accessor", ns).get('stride')); coords = read('geom-Truck-map1').reshape(-1, stride)[:, :2]
    faces, uvs, kinds = [], [], []
    for group in geometry.findall('.//c:triangles', ns):
        slots = {i.get('semantic'): int(i.get('offset')) for i in group.findall('c:input', ns)}; step = max(slots.values()) + 1
        index = np.array(group.find('c:p', ns).text.split(), int).reshape(-1, 3, step)
        faces += index[:, :, slots['VERTEX']].tolist(); uvs += coords[index[:, :, slots['TEXCOORD']]].reshape(-1, 2).tolist(); kinds += ['wheel' in group.get('material').lower()] * len(index)
    matrix = root.find(".//c:node[@id='node-Truck']/c:matrix", ns)
    if matrix is not None:
        m = np.array(matrix.text.split(), float).reshape(4, 4); points = points @ m[:3, :3].T + m[:3, 3]
    mesh = bpy.data.meshes.new('pickup'); mesh.from_pydata(points.tolist(), [], faces); layer = mesh.uv_layers.new()
    layer.data.foreach_set('uv', np.array(uvs).ravel())
    for name in ('Pickup', 'Pickup_Wheels'): mesh.materials.append(bpy.data.materials.new(name))
    mesh.polygons.foreach_set('material_index', np.array(kinds, int))
    item = bpy.data.objects.new('pickup', mesh); bpy.context.collection.objects.link(item)
    return item


def bring(car):
    path = os.path.join(SOURCE, car['folder'], 'x/meshes', car['mesh'])  # 货车贴图与模型同目录
    if path.endswith('.dae'): return collada(path)
    bpy.ops.wm.obj_import(filepath=path, forward_axis='Y', up_axis='Z')
    return bpy.context.selected_objects[0]


def convert(car, number, shared):
    import bmesh
    item = bring(car); mesh = item.data
    names = [m.name.split('.')[0] for m in mesh.materials]
    bm = bmesh.new(); bm.from_mesh(mesh)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if names[f.material_index] in car.get('drop', ())], context='FACES')
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    layer = bm.loops.layers.uv.active; front = []
    lamps = [np.array(p) for p in car['lamp']]
    for face in bm.faces:
        wheel = 'wheel' in names[face.material_index].lower(); pane = names[face.material_index] == car.get('panes')
        for loop in face.loops:
            u, v = loop[layer].uv[0], 1 - loop[layer].uv[1]
            if pane: u, v = np.mean(car['glass'][2], axis=0) / 1000  # 单独的车窗片没有贴图，统一取前挡玻璃的颜色
            if not wheel and any((p.min(0) <= (u * 1000, v * 1000)).all() and (p.max(0) >= (u * 1000, v * 1000)).all() for p in lamps): front.append(loop.vert.co.y)
            col, row = number % COLS, number // COLS
            if wheel: slot = car['wheel']; u, v, col, row = (slot % 2 + min(max(u, .002), .998)) / 2, (slot // 2 + min(max(v, .002), .998)) / 2, WHEEL % COLS, WHEEL // COLS
            # 导出时纵轴会再翻一次，这里按“上方为 0”写入后取反
            loop[layer].uv = ((col + u % 1) / COLS, 1 - (row + v % 1) / ROWS)
        face.material_index = 0; face.smooth = True
    if car.get('single'):  # 货车车身沿 x 轴摆放，转到沿 y 轴
        for v in bm.verts: v.co = (v.co.y, -v.co.x, v.co.z)
        front = []
    turn = car.get('turn', 1) if not front else -1 if np.mean(front) > 0 else 1  # 车头朝 -y，导出后即 +z；识别不出大灯时由参数指定
    low = min(v.co.z for v in bm.verts); mid = [(min(v.co[k] for v in bm.verts) + max(v.co[k] for v in bm.verts)) / 2 for k in (0, 1)]
    for v in bm.verts: v.co = ((v.co.x - mid[0]) * turn * car['scale'], (v.co.y - mid[1]) * turn * car['scale'], (v.co.z - low) * car['scale'])
    if 'open' in car:  # 去掉车斗的篷布和立柱，俯看能看清货箱
        high, back = car['open']
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if max(v.co.z for v in f.verts) > high and min(v.co.y for v in f.verts) > back], context='FACES')
        cab = [v.co for v in bm.verts if v.co.z > high + .15 and v.link_faces]; rear = max(c.y for c in cab) - .03; wide = max(abs(c.x) for c in cab if c.y > rear - .1) - .04  # 驾驶室后窗原本是空的，补一块玻璃
        pane = bm.faces.new([bm.verts.new((x, rear, z)) for x, z in ((wide, high - .7), (-wide, high - .7), (-wide, max(c.z for c in cab) - .08), (wide, max(c.z for c in cab) - .08))])
        for loop in pane.loops: loop[layer].uv = ((number % COLS + .245) / COLS, 1 - (number // COLS + .185) / ROWS)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=.002)
    bm.normal_update()
    bm.to_mesh(mesh); bm.free()
    mesh.materials.clear(); mesh.materials.append(shared)
    mesh.set_sharp_from_angle(angle=np.radians(42))
    item.name = mesh.name = car['name']
    print('车辆', car['name'], len(mesh.polygons), '面', [round(v, 2) for v in item.dimensions], '车灯顶点', len(front))
    return item


os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
color, mask = np.zeros((CELL * ROWS, CELL * COLS, 3)), np.zeros((CELL * ROWS, CELL * COLS, 3))
shared, items = bpy.data.materials.new('car'), []
for number, car in enumerate(CARS):
    data = picture(os.path.join(SOURCE, car['folder'], 'x/meshes' if car.get('single') else 'x/materials/textures', car['body']), CELL)
    for spot in car.get('erase', ()): erase(data, *spot)
    zone = np.zeros((CELL, CELL, 3))
    y, x = np.mgrid[0:CELL, 0:CELL] * 1000 / CELL
    if 'plain' in car:  # 除车尾灯外，把彩色标志抹成车身灰
        tinted = data.max(2) - data.min(2) > .08
        for ax, ay, bx, by in car['plain']: tinted &= ~((x >= ax) & (x < bx) & (y >= ay) & (y < by) & (data[..., 0] >= data[..., 2]))  # 车尾灯之间的蓝色标志也要抹掉
        data[tinted] = np.clip(.42 + .35 * data[tinted].mean(1, keepdims=True), 0, 1)
    if car.get('white'): keep = data.max(2) - data.min(2) < .08; data[keep] = np.clip(data[keep] * 1.35, 0, 1)
    bright = data.mean(2); gray = data.max(2) - data.min(2) < .12
    for ax, ay, bx, by in car['paint']: zone[(x >= ax) & (x < bx) & (y >= ay) & (y < by) & gray & (bright > .3), 0] = 1
    for points in car['glass']: zone[polygon(CELL, points)] = (0, 1, 0)
    for points in car['lamp']: zone[polygon(CELL, points)] = (0, 0, 1)
    at = (slice(number // COLS * CELL, (number // COLS + 1) * CELL), slice(number % COLS * CELL, (number % COLS + 1) * CELL))
    color[at], mask[at] = data, zone
    items.append(convert(car, number, shared))
for slot, path in enumerate(WHEELS):
    half = CELL // 2; data = picture(os.path.join(SOURCE, path), half)
    for x, y in HUBS.get(slot, ()): erase(data, x, y, 32)
    top, left = WHEEL // COLS * CELL + slot // 2 * half, WHEEL % COLS * CELL + slot % 2 * half
    color[top:top + half, left:left + half] = data
save(color, 'cars.webp', 84)
save(mask, 'cars-mask.webp', 90)
bpy.ops.object.select_all(action='DESELECT')
for item in items: item.select_set(True)
path = os.path.join(OUT, 'cars.glb')
bpy.ops.export_scene.gltf(filepath=path, use_selection=True, export_format='GLB', export_yup=True, export_animations=False)
print('cars.glb', os.path.getsize(path) // 1024, 'KB')
