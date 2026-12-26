"""Uruchom w katalogu MapStudio poleceniem python -B -m unittest."""
import io
import json
import re
import struct
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

from PIL import Image

import ow


class ExportTest(unittest.TestCase):
    def setUp(self):
        self.p = json.loads(Path(__file__).with_name('Dolina3D.ow3d').read_text())
        self.w, self.h = self.p['w'], self.p['h']

    @unittest.skipUnless((ow.ARC/'Missions/__RU/Dolina3D/map.txt').is_file(), 'Requires Dolina3D in ARC')
    def test_native_roundtrip(self):
        saved = ow.ARC/'Missions/__RU/Dolina3D'
        text = (saved/'map.txt').read_text('latin1')
        rows, objects, nodes = ow.geometry(self.p)
        def ground(s):
            for row in re.findall(r'  LINE .*\n    (.*)', s):
                for code in row.split():
                    m = re.search('r(.)', code)
                    yield ow.ALPHABET.index(m[1]) if m else 1
        self.assertEqual(list(ground(rows)), self.p['ground'])
        self.assertEqual(list(ground(text.split('END_OF_HEXES')[0])), self.p['ground'])
        self.assertEqual(objects.count('ON_HEX'), text.count('ON_HEX'))
        self.assertEqual(len(nodes), (saved/'nodes.bin').stat().st_size)
        self.assertEqual(nodes[:18], (saved/'nodes.bin').read_bytes()[:18])

    @unittest.skipUnless((ow.ARC/'Missions/__RU/01/map.txt').is_file(), 'Requires ARC template')
    def test_blocks_and_collision(self):
        png = io.BytesIO()
        pixels = (self.w*28+112, self.h*18+192)
        Image.new('RGB', pixels, 'green').save(png, 'PNG')
        with TemporaryDirectory() as temp:
            root = Path(temp)
            out = Path(ow.export(self.p, png.getvalue(), root))
            text = (out/'map.txt').read_bytes()
            self.assertIn(b'MAP_GBI ow_Dolina3D.gbi\r\n', text)
            self.assertNotIn(b'\n', text.replace(b'\r\n', b''))
            stream = io.BytesIO((root/'GroundBI/ow_Dolina3D.gbi').read_bytes())
            version, sx, sy, cols, rows = struct.unpack('<5I', stream.read(20))
            self.assertEqual((version, sx*cols, sy*rows), (1, *pixels))
            stream.seek(532)
            for _ in range(cols*rows):
                self.assertEqual(stream.read(1), b'\x01')
                stream.seek(56*48, 1)
                self.assertEqual(stream.read(4), b'\xd2\x04\0\0')
            self.assertEqual(stream.read(), b'\x2e\x16\0\0\0\0\0\0\x0a\x1a\0\0\x03\0EOF')
            with self.assertRaises(FileExistsError):
                ow.export(self.p, png.getvalue(), root)
            self.assertEqual((out/'map.txt').read_bytes(), text)

    @unittest.skipUnless((ow.ARC/'Missions/__RU/Brod3D/map.txt').is_file(), 'Requires Brod3D in ARC')
    def test_areas_and_initial_text_format(self):
        p = json.loads(Path(__file__).with_name('Brod3D.ow3d').read_text())
        rows, objects, _ = ow.geometry(p)
        native = (ow.ARC/'Missions/__RU/Brod3D/map.txt').read_text('latin1')
        area = ow.area_text(p)
        self.assertEqual(area, native.split('\nAREAS\n')[1].split('END_OF_AREAS')[0])
        source = ow.map_text(p['name'], p['w'], p['h'], rows, objects, area)
        # 3.0.16.370 writes 50/253 on save but rejects it during initial text import.
        self.assertTrue(source.endswith('SEXTRA\n  30\n  0 254\nEND_OF_SEXTRA\n\n'))
        with self.assertRaises(ValueError):
            ow.area_text(dict(p, names=['invalid\nAREA', 'B', 'C']))

    def test_visual_override(self):
        i = 32*self.w+31
        self.p['ground'][i] = 4
        self.p['objects'][i] = 0
        self.p['rules'] = [0]*(self.w*self.h)
        self.p['rules'][i] = 10
        rows, _, nodes = ow.geometry(self.p)
        self.assertIn('rA', rows.splitlines()[65].split()[31])
        self.assertEqual(self.p['ground'][i], 4)
        self.p['rules'][i] = 0
        self.assertNotEqual(nodes, ow.geometry(self.p)[2])

    def test_reject_invalid(self):
        for name in ['../01', 'CON', 'A/B', 'Map.txt']:
            with self.assertRaises(ValueError):
                ow.validate(dict(self.p, name=name))
        self.p['level'][0] = 24
        with self.assertRaises(ValueError):
            ow.geometry(self.p)
