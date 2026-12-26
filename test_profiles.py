import io
import unittest
from tempfile import TemporaryDirectory
from pathlib import Path
from unittest.mock import patch
from PIL import Image
import profiles, ow, native, catalog


class SourceTest(unittest.TestCase):
    def test_game_and_mod(self):
        old=profiles.active
        with TemporaryDirectory() as folder, patch.object(profiles,'SETTINGS',Path(folder)/'settings.json'):
            game=Path(folder)
            (game/'Data1.owp').touch()
            (game/'ow_editor.exe').touch()
            data=game/'Mods'/'MyMod'/'Data'/'GameInit'
            data.mkdir(parents=True)
            for name in catalog.FILES:(data/name).touch()
            self.assertEqual(len(profiles.scan(str(game))),2)
            try:
                profiles.select(str(game))
                with self.assertRaises(ValueError):profiles.select(str(data))
                self.assertTrue(profiles.info()['game'])
                buf=io.BytesIO()
                Image.new('RGB',(28*48+112,18*48+192)).save(buf,'PNG')
                p=dict(version=1,name='Trial',w=48,h=48,objects=[0]*2304,level=[2]*2304,ground=[1]*2304)
                p['objects'][700]=1
                path=Path(ow.export(p,buf.getvalue(),game/'out'))
                text=(path/'map.txt').read_text('latin1')
                self.assertEqual(native.read_props(text,48,48)[0][700],9*256+2)
                self.assertEqual(len(native.section(text,'TECHS').splitlines()),95)
            finally:
                profiles.select(str(old) if old else '',False)
