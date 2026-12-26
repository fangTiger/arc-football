# 场所外壳的几何累积器：坐标与网页端一致（x 向右、y 向上、z 朝外），每块面自带光照贴图分块
import bpy, math
import numpy as np

class Solid:
    def __init__(self, name):
        self.name = name
        self.co, self.mat, self.shade, self.light = [], [], [], []   # light: (分块号, 四角的 st)
        self.charts, self.mats = [], []                              # charts: (宽, 高)，单位为米乘以精度倍数
    def chart(self, w, h):
        self.charts.append((max(w, .02), max(h, .02))); return len(self.charts) - 1
    def quad(self, mat, p, dens=1, light=None, shade=1.):
        """p 为逆时针四点。light=(分块号, 四个 st) 时使用已有分块，否则按尺寸新开一块"""
        if mat not in self.mats: self.mats.append(mat)
        p = [tuple(map(float, q)) for q in p]
        if light is None:
            a, b, d = (np.array(p[i]) for i in (0, 1, 3))
            c = self.chart(np.linalg.norm(b - a) * dens, np.linalg.norm(d - a) * dens)
            light = (c, [(0, 0), (1, 0), (1, 1), (0, 1)])
        elif not isinstance(light[1][0], (tuple, list)): light = (light[0], [light[1]] * 4)   # 整块面借用同一点的光照
        self.co.append(p); self.mat.append(self.mats.index(mat)); self.shade.append(shade); self.light.append(light)
        return light[0]
    def box(self, mat, x0, x1, y0, y1, z0, z1, faces='xXyYzZ', dens=1, light=None):
        """light 传入分块上的一个点时，整个小件借用那一点的光照，并按朝向分出明暗"""
        F = dict(X=[(x1, y0, z1), (x1, y0, z0), (x1, y1, z0), (x1, y1, z1)], x=[(x0, y0, z0), (x0, y0, z1), (x0, y1, z1), (x0, y1, z0)],
                 Y=[(x0, y1, z1), (x1, y1, z1), (x1, y1, z0), (x0, y1, z0)], y=[(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)],
                 Z=[(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], z=[(x1, y0, z0), (x0, y0, z0), (x0, y1, z0), (x1, y1, z0)])
        tone = dict(Z=1., z=.6, x=.72, X=.72, Y=.95, y=.5)
        return {f: self.quad(mat, F[f], dens, light and (light[0], [light[1]] * 4), tone[f] if light else 1.) for f in faces}
    def grid(self, mat, rows, closed=False, dens=(1, 1), light=None, shade=1.):
        """rows 为一圈圈的点；整片共用一个分块，适合柱身、线脚和曲面"""
        n = len(rows[0]); cols = n if closed else n - 1
        if light is None:
            mid = rows[len(rows) // 2]
            w = sum(math.dist(mid[k], mid[(k + 1) % n]) for k in range(cols)); h = sum(math.dist(rows[i][0], rows[i + 1][0]) for i in range(len(rows) - 1))
            c = self.chart(w * dens[0], h * dens[1])
        for i in range(len(rows) - 1):
            for k in range(cols):
                j = (k + 1) % n; s0, s1, t0, t1 = k / cols, (k + 1) / cols, i / (len(rows) - 1), (i + 1) / (len(rows) - 1)
                st = (light[0], [light[1]] * 4) if light else (c, [(s0, t0), (s1, t0), (s1, t1), (s0, t1)])
                self.quad(mat, [rows[i][k], rows[i][j], rows[i + 1][j], rows[i + 1][k]], light=st, shade=shade)
    def lathe(self, mat, x, z, profile, n=16, dens=(1, 1), light=None):
        """profile 为 [(半径, 高度)]，自下而上"""
        self.grid(mat, [[(x + r * math.sin(math.tau * k / n), y, z + r * math.cos(math.tau * k / n)) for k in range(n)] for r, y in profile], True, dens, light)
    def molding(self, mat, path, profile, closed=False, dens=(1, 1), light=None):
        """沿水平折线拉出线脚。path 为 [(x, z)]，外侧在前进方向的右手边；profile 为 [(外挑, 高度)]"""
        n = len(path); normals = []
        for i in range(n):
            dirs = []
            for a, b in ((i - 1, i), (i, i + 1)):
                if closed or (a >= 0 and b < n):
                    p, q = path[a % n], path[b % n]; d = (q[0] - p[0], q[1] - p[1]); l = math.hypot(*d); dirs.append((-d[1] / l, d[0] / l))
            m = (sum(d[0] for d in dirs), sum(d[1] for d in dirs)); k = 1 / max(.2, (m[0] * dirs[0][0] + m[1] * dirs[0][1])); normals.append((m[0] * k, m[1] * k))
        for i in range(n if closed else n - 1):
            j = (i + 1) % n
            self.grid(mat, [[(path[t][0] + normals[t][0] * o, y, path[t][1] + normals[t][1] * o) for t in (i, j)] for o, y in profile], dens=dens, light=light)

    # ---------- 装箱与建网格 ----------
    def pack(self, res, pad=2):
        dims = np.array(self.charts); flip = dims[:, 1] > dims[:, 0]
        W, H = np.where(flip, dims[:, 1], dims[:, 0]), np.where(flip, dims[:, 0], dims[:, 1])
        def place(d):
            w, h = np.minimum(np.maximum(np.ceil(W * d), 2), res - pad * 2 - 1) + pad * 2, np.maximum(np.ceil(H * d), 2) + pad * 2
            order = np.lexsort((-w, -h)); x = y = row = 0; pos = np.zeros((len(dims), 2))
            for i in order:
                if x + w[i] > res: x, y, row = 0, y + row, 0
                if y + h[i] > res: return None
                pos[i] = x, y; x += w[i]; row = max(row, h[i])
            return pos, w, h
        lo, hi, best = .5, 80, place(.5)
        assert best, f'{self.name} 的分块太多，{res} 放不下'
        for _ in range(14):
            mid = (lo + hi) / 2; r = place(mid)
            if r: lo, best = mid, r
            else: hi = mid
        pos, w, h = best; self.ids = np.zeros((res, res), np.int32); rect = []
        for k in range(len(dims)):
            x0, y0 = pos[k] + pad; x1, y1 = pos[k][0] + w[k] - pad, pos[k][1] + h[k] - pad
            self.ids[int(y0):int(y1), int(x0):int(x1)] = k + 1; rect.append((x0, y0, x1, y1))
        out = []
        for c, st in self.light:
            x0, y0, x1, y1 = rect[c]
            # 四角收进半个像素，避免取到分块外
            put = lambda s, t: ((x0 + .5 + (x1 - x0 - 1) * (t if flip[c] else s)) / res, (y0 + .5 + (y1 - y0 - 1) * (s if flip[c] else t)) / res)
            out.append([put(*q) for q in st])
        print(f'{self.name}: {len(self.co)} 块面，{len(dims)} 个光照分块，每米 {lo:.1f} 像素'); return np.array(out, np.float32)
    def build(self, materials, res):
        n = len(self.co); me = bpy.data.meshes.new(self.name); co = np.array(self.co, np.float32).reshape(-1, 3)
        self.uv = self.pack(res)
        me.vertices.add(n * 4); me.vertices.foreach_set('co', np.stack([co[:, 0], -co[:, 2], co[:, 1]], 1).ravel())
        me.loops.add(n * 4); me.loops.foreach_set('vertex_index', np.arange(n * 4, dtype=np.int32))
        me.polygons.add(n); me.polygons.foreach_set('loop_start', np.arange(0, n * 4, 4, dtype=np.int32))
        for m in self.mats: me.materials.append(materials[m])
        me.polygons.foreach_set('material_index', np.array(self.mat, np.int32))
        me.uv_layers.new(name='Light').data.foreach_set('uv', self.uv.ravel())
        me.update(calc_edges=True); ob = bpy.data.objects.new(self.name, me); bpy.context.collection.objects.link(ob); return ob
