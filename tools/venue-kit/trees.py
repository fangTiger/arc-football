"""从街景零件包里取出两棵树，另存为室内写实层使用的小文件。

用法：python3 tools/venue-kit/trees.py
输入 public/assets/street/kit.glb，输出 public/assets/venue/trees.glb。
"""
import json
import struct
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2] / 'public/assets'
KEEP = ('tree_0', 'tree_1')


def read(path):
    """读取 GLB 的描述和二进制块。"""
    data = path.read_bytes()
    length = struct.unpack('<I', data[12:16])[0]
    return json.loads(data[20:20 + length]), data[28 + length:]


def main():
    source, blob = read(ROOT / 'street/kit.glb')
    out, body, materials = {'asset': {'version': '2.0'}, 'scene': 0, 'nodes': [], 'meshes': [], 'accessors': [], 'bufferViews': []}, bytearray(), []

    def accessor(index):
        item = dict(source['accessors'][index])
        view = dict(source['bufferViews'][item['bufferView']])
        assert 'byteStride' not in view, '只处理未交错的数据'
        start = view.get('byteOffset', 0)
        while len(body) % 4:
            body.append(0)
        view['byteOffset'] = len(body)
        view['buffer'] = 0
        body.extend(blob[start:start + view['byteLength']])
        out['bufferViews'].append(view)
        item['bufferView'] = len(out['bufferViews']) - 1
        out['accessors'].append(item)
        return len(out['accessors']) - 1

    for node in source['nodes']:
        if node.get('name') not in KEEP:
            continue
        mesh = source['meshes'][node['mesh']]
        parts = []
        for part in mesh['primitives']:
            name = source['materials'][part['material']]['name']
            if name not in materials:
                materials.append(name)
            parts.append({'attributes': {key: accessor(value) for key, value in part['attributes'].items() if key in ('POSITION', 'NORMAL', 'TEXCOORD_0')},
                          'indices': accessor(part['indices']), 'material': materials.index(name)})
        out['meshes'].append({'name': mesh['name'], 'primitives': parts})
        out['nodes'].append({**{key: value for key, value in node.items() if key in ('name', 'rotation', 'scale', 'translation')}, 'mesh': len(out['meshes']) - 1})
    assert len(out['nodes']) == len(KEEP), '零件包里缺少树'
    out['materials'] = [{'name': name} for name in materials]
    out['scenes'] = [{'nodes': list(range(len(out['nodes'])))}]
    while len(body) % 4:
        body.append(0)
    out['buffers'] = [{'byteLength': len(body)}]
    text = json.dumps(out, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    target = ROOT / 'venue/trees.glb'
    target.write_bytes(struct.pack('<III', 0x46546C67, 2, 28 + len(text) + len(body)) + struct.pack('<II', len(text), 0x4E4F534A) + text + struct.pack('<II', len(body), 0x004E4942) + bytes(body))
    print(target, target.stat().st_size, materials)


if __name__ == '__main__':
    main()
