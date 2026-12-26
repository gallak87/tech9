"""Read and write the lossless GLB exports used by level assets."""

import gzip
from pathlib import Path
from tempfile import TemporaryDirectory


def read_glb(filepath):
    with gzip.open(filepath, 'rb') as packed:
        return packed.read()


def export_glb(filepath, **options):
    import bpy

    target = Path(filepath)
    with TemporaryDirectory(dir=target.parent) as directory:
        staging = Path(directory)
        raw = staging / target.with_suffix('').name
        bpy.ops.export_scene.gltf(filepath=str(raw), **options)
        packed = staging / target.name
        packed.write_bytes(gzip.compress(raw.read_bytes(), compresslevel=6, mtime=0))
        packed.replace(target)


def import_glb(filepath, **options):
    import bpy

    source = Path(filepath)
    with TemporaryDirectory() as directory:
        raw = Path(directory) / source.with_suffix('').name
        raw.write_bytes(read_glb(source))
        bpy.ops.import_scene.gltf(filepath=str(raw), **options)
