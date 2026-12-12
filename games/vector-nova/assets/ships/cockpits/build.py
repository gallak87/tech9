"""blender -b --factory-startup -t 6 --python-exit-code 1 -P assets/ships/cockpits/build.py -- kestrel"""
import argparse
from importlib import import_module
from pathlib import Path
import sys
import bpy

sys.dont_write_bytecode = True
sys.path.insert(0,str(Path(__file__).parent))
import workshop as w

args=argparse.ArgumentParser()
args.add_argument("ship",choices=['kestrel','shrike','bastion','needle'])
args.add_argument("--study",action="store_true")
opts=args.parse_args(sys.argv[sys.argv.index('--')+1:])
bpy.ops.wm.read_factory_settings(use_empty=True)
model=import_module(opts.ship)
w.palette(*model.colors)
if opts.ship != 'kestrel':
    w.safety_cell()
model.build()
w.export(opts.ship,opts.study)
