# 几何累积器：按组收集四边形，生成米制 UV 和光照贴图 UV
import bpy, math
import numpy as np

class Group:
    def __init__(self, name, lm=True):
        self.name, self.lm = name, lm
        self.co, self.mat, self.uv, self.uv1, self.size, self.ref = [], [], [], [], [], []
        self.mats = []
    def slot(self, mat):
        if mat not in self.mats: self.mats.append(mat)
        return self.mats.index(mat)
    def quad(self, mat, p, uv=None, uv1=None, ref=None):
        """p 为逆时针四点；ref=(面序号, s, t) 时借用该面的光照，不单独占光照贴图"""
        p = [tuple(map(float, q)) for q in p]
        a, b, d = (np.array(p[i]) for i in (0, 1, 3))
        w, h = np.linalg.norm(b - a), np.linalg.norm(d - a)
        if uv is None:
            n = np.abs(np.cross(b - a, d - a))
            k = int(np.argmax(n))
            uv = [((q[1], q[2]) if k == 0 else (q[0], q[2]) if k == 1 else (q[0], q[1])) for q in p]
        self.co.append(p); self.mat.append(self.slot(mat)); self.uv.append(uv); self.uv1.append(uv1)
        self.size.append((w, h)); self.ref.append(ref)
        return len(self.co) - 1
    def box(self, mat, x0, x1, y0, y1, z0, z1, faces='xXyYzZ', ref=None):
        if x0 > x1: x0, x1 = x1, x0
        if y0 > y1: y0, y1 = y1, y0
        F = {
            'X': [(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)],
            'x': [(x0, y1, z0), (x0, y0, z0), (x0, y0, z1), (x0, y1, z1)],
            'Y': [(x1, y1, z0), (x0, y1, z0), (x0, y1, z1), (x1, y1, z1)],
            'y': [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)],
            'Z': [(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)],
            'z': [(x0, y1, z0), (x1, y1, z0), (x1, y0, z0), (x0, y0, z0)],
        }
        return {f: self.quad(mat, F[f], ref=ref) for f in faces}

    def pack(self, res, pad=2):
        """按高度排序的货架式装箱，二分求最大精度"""
        own = [i for i, r in enumerate(self.ref) if r is None]
        dims = np.array([self.size[i] for i in own])
        flip = dims[:, 1] > dims[:, 0]
        W, H = np.where(flip, dims[:, 1], dims[:, 0]), np.where(flip, dims[:, 0], dims[:, 1])
        def place(d):
            w, h = np.maximum(np.ceil(W * d), 2) + pad * 2, np.maximum(np.ceil(H * d), 2) + pad * 2
            if w.max() > res: return None
            order = np.lexsort((-w, -h)); x = y = row = 0; pos = np.zeros((len(own), 2))
            for i in order:
                if x + w[i] > res: x, y, row = 0, y + row, 0
                if y + h[i] > res: return None
                pos[i] = x, y; x += w[i]; row = max(row, h[i])
            return pos, w, h
        lo, hi, best = .2, 60, None
        for _ in range(14):
            mid = (lo + hi) / 2; r = place(mid)
            if r: lo, best = mid, r
            else: hi = mid
        pos, w, h = best; out = [None] * len(self.co); self.ids = np.zeros((res, res), np.int32)
        for k, i in enumerate(own):
            x0, y0 = pos[k] + pad; x1, y1 = pos[k][0] + w[k] - pad, pos[k][1] + h[k] - pad
            self.ids[int(y0):int(y1), int(x0):int(x1)] = k + 1
            c = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
            if flip[k]: c = [(x0, y0), (x0, y1), (x1, y1), (x1, y0)]
            out[i] = [(a / res, b / res) for a, b in c]
        for i, r in enumerate(self.ref):
            if r is None: continue
            j, s, t = r; q = np.array(out[j]); s, t = min(max(s, .02), .98), min(max(t, .02), .98)
            m = q[0] + (q[1] - q[0]) * s + (q[3] - q[0]) * t; out[i] = [tuple(m)] * 4
        print(f'光照贴图 {self.name}: {len(own)} 块, 每米 {lo:.1f} 像素'); return out

    def build(self, materials, res=2048):
        n = len(self.co); me = bpy.data.meshes.new(self.name)
        co = np.array(self.co, dtype=np.float32).reshape(-1, 3)
        me.vertices.add(n * 4); me.vertices.foreach_set('co', co.ravel())
        me.loops.add(n * 4); me.loops.foreach_set('vertex_index', np.arange(n * 4, dtype=np.int32))
        me.polygons.add(n); me.polygons.foreach_set('loop_start', np.arange(0, n * 4, 4, dtype=np.int32))
        for m in self.mats: me.materials.append(materials[m])
        me.polygons.foreach_set('material_index', np.array(self.mat, dtype=np.int32))
        me.uv_layers.new(name='UVMap').data.foreach_set('uv', np.array(self.uv, dtype=np.float32).ravel())
        second = self.pack(res) if self.lm else [uv or [(0, 0)] * 4 for uv in self.uv1]
        if second:
            me.uv_layers.new(name='Light').data.foreach_set('uv', np.array(second, dtype=np.float32).ravel())
        me.update(calc_edges=True); me.validate()
        ob = bpy.data.objects.new(self.name, me); bpy.context.collection.objects.link(ob); return ob
