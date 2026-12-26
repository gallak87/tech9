"""Replace the Blender fit model with index ranges into the live ship.

The hull exporter batches by finish. Recover the authored selections *once*,
at build time, from exact local triangle positions. The cabin keeps only the
interior, the optical material and its UVs in exterior glass vertex order.
"""
from collections import Counter
import hashlib
import json
import math
import struct


class Model:
    def __init__(self, data):
        magic, version, length, size, kind = struct.unpack_from('<4sIII4s', data)
        if (magic, version, length, kind) != (b'glTF', 2, len(data), b'JSON'):
            raise ValueError('Expected a complete Blender GLB 2.0')
        self.doc = json.loads(data[20:20+size])
        self.binary = data[28+size:]
        self.parts = {}
        for mesh in self.doc['meshes']:
            part, = mesh['primitives']
            self.parts[self.doc['materials'][part['material']]['name']] = part

    def buffer(self, i):
        view = self.doc['bufferViews'][i]
        start = view.get('byteOffset', 0)
        return self.binary[start:start+view['byteLength']]

    def values(self, i):
        a = self.doc['accessors'][i]
        view = self.doc['bufferViews'][a['bufferView']]
        if a.get('byteOffset') or 'byteStride' in view:
            raise ValueError('Expected separate Blender attribute buffers')
        fmt = {'SCALAR': '', 'VEC2': '2', 'VEC3': '3'}[a['type']]
        fmt += {5123: 'H', 5125: 'I', 5126: 'f'}[a['componentType']]
        return list(struct.iter_unpack('<'+fmt, self.buffer(a['bufferView'])))

    def positions(self, name):
        return self.values(self.parts[name]['attributes']['POSITION'])

    def triangles(self, name):
        vertices = self.positions(name)
        corners = (vertices[i] for i, in self.values(self.parts[name]['indices']))
        for face in zip(corners, corners, corners, strict=True):
            yield tuple(sorted(face))


def selection(hull, cabin, name):
    remaining = Counter(cabin.triangles(name))
    ranges = []
    for i, face in enumerate(hull.triangles(name)):
        if not remaining[face]:
            continue
        remaining[face] -= 1
        if ranges and ranges[-2] + ranges[-1] == 3*i:
            ranges[-1] += 3
        else:
            ranges.extend([3*i, 3])
    if any(remaining.values()) or not ranges:
        raise ValueError(f'{name} no longer matches the production hull')
    return ranges


def glass_uv(hull, cabin, eye, name, uv):
    # Cabin glass was built around the eye, facing -Z. Return its UVs to
    # the ship's +Z-forward vertex order, allowing only float round-off.
    original = hull.positions(name)
    points = [(eye[0]-x, eye[1]+y, eye[2]-z) for x, y, z in cabin.positions('Glass')]
    coordinates = cabin.values(uv)
    packed = bytearray()
    if len(original) != len(points) or len(points) != len(coordinates):
        raise ValueError('Cockpit and exterior glass counts disagree')
    unused = set(range(len(points)))
    for p in original:
        i = min(unused, key=lambda j: math.dist(p, points[j]))
        if math.dist(p, points[i]) > 1e-5:
            raise ValueError(f'No optical UV for exterior glass vertex {p}')
        packed.extend(struct.pack('<ff', *coordinates[i]))
        unused.remove(i)
    return packed


def pack(source, exterior, output, eye, prefix):
    data = exterior.read_bytes()
    hull, cabin = Model(data), Model(source.read_bytes())
    doc = cabin.doc
    scene = doc['scenes'][doc['scene']]
    ranges = {name: selection(hull, cabin, name)
              for name in cabin.parts if name.startswith(prefix)}
    if not ranges:
        raise ValueError('Missing pilot-visible exterior geometry')
    glass = cabin.parts['Glass']
    uv = glass['attributes']['TEXCOORD_0']
    uv_view = doc['accessors'][uv]['bufferView']
    pane = prefix + 'Glass'
    optics = glass_uv(hull, cabin, eye, pane, uv)
    ranges[pane] = [0, hull.doc['accessors'][hull.parts[pane]['indices']]['count']]

    # Compact the Blender tables, retaining the optical data explicitly.
    def keep(key, used):
        old = doc[key]
        mapping = {index: i for i, index in enumerate(sorted(used))}
        doc[key] = [old[index] for index in mapping]
        return mapping

    borrowed = {i for i, m in enumerate(doc['materials'])
                if m['name'].startswith(prefix) or m['name'] == 'Glass'}
    retained = {i for i, mesh in enumerate(doc['meshes'])
                if mesh['primitives'][0]['material'] not in borrowed}
    nodes = keep('nodes', {i for i, node in enumerate(doc['nodes'])
                           if 'mesh' not in node or node['mesh'] in retained})
    scene['nodes'] = [nodes[i] for i in scene['nodes'] if i in nodes]
    meshes = keep('meshes', retained)
    for node in doc['nodes']:
        if 'mesh' in node:
            node['mesh'] = meshes[node['mesh']]
        if 'children' in node:
            node['children'] = [nodes[i] for i in node['children']]

    parts = [mesh['primitives'][0] for mesh in doc['meshes']]
    mats = keep('materials', {p['material'] for p in parts} | {glass['material']})
    attrs = keep('accessors', {uv} | {i for p in parts for i in
                                     (p['indices'], *p['attributes'].values())})
    for p in parts:
        p['material'] = mats[p['material']]
        p['indices'] = attrs[p['indices']]
        p['attributes'] = {name: attrs[i] for name, i in p['attributes'].items()}
    scene.setdefault('extras', {})['pilotHull'] = {
        'eye': eye, 'sha256': hashlib.sha256(data).hexdigest(),
        'ranges': ranges, 'glass': mats[glass['material']], 'uv': attrs[uv],
    }

    refs = doc['accessors'] + doc['images']
    binary = bytearray()
    views, remap = [], {}
    for i in sorted({r['bufferView'] for r in refs}):
        remap[i] = len(views)
        payload = optics if i == uv_view else cabin.buffer(i)
        views.append(dict(doc['bufferViews'][i], byteOffset=len(binary), byteLength=len(payload)))
        binary.extend(payload)
        binary.extend(bytes(-len(binary) % 4))
    for r in refs:
        r['bufferView'] = remap[r['bufferView']]
    doc['bufferViews'] = views
    doc['buffers'][0]['byteLength'] = len(binary)
    meta = json.dumps(doc, separators=(',', ':')).encode()
    meta += b' ' * (-len(meta) % 4)
    header = struct.pack('<4sIII4s', b'glTF', 2, 28+len(meta)+len(binary), len(meta), b'JSON')
    output.write_bytes(header + meta + struct.pack('<I4s', len(binary), b'BIN\0') + binary)
