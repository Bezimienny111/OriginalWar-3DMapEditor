"""Regression tests use loose ARC missions and write only to temporary folders."""
import io
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

from PIL import Image

import catalog
import ground
import native
import ow
import units


class LaboratoryTest(unittest.TestCase):
    def test_building_and_wings(self):
        from unittest.mock import patch
        fixture = {k:dict(nation=1,standalone=True,slots=k-17) for k in (17,18,19)}
        fixture.update({k:dict(nation=1,kind=k-11,wing=True,standalone=False) for k in (20,23,24)})
        fixture[81] = dict(nation=3,kind=10,wing=True,standalone=False)
        unit = dict(id=1,index=0,kind='BUILDING',ident='Lab',side=1,nation=1,dir=0,hp=1000)
        def block(t,wings):
            return units.create(dict(unit,type=t,wings=wings),dict(w=1,level=[1]),1)
        with patch.object(units,'catalog',return_value=dict(buildings=fixture)):
            self.assertIn('PARAMS 20 20',block(17,[]))
            self.assertIn('PARAMS 24 20',block(18,[24]))
            self.assertIn('TYPE 19 LEVEL 1 BASE 1 PARAMS 23 24',block(19,[23,24]))
            for t,wings in [(19,[24]),(19,[24,81]),(19,[24,20]),(24,[])]:
                with self.assertRaises(ValueError):
                    block(t,wings)


@unittest.skipUnless(catalog.CONNECTED and (catalog.ROOT/'Missions/__RU/Brod3D/map.txt').is_file(), 'Requires local ARC fixtures')
class NativeTest(unittest.TestCase):
    def test_import_copy(self):
        key='ARC/__RU/03'
        path,text,nodes,stamp=native.read_source(key)
        p=native.load(key)
        self.assertGreaterEqual(p['native']['areas'],15)
        self.assertEqual(len(p['native']['heights']),7*p['w']*p['h'])
        self.assertEqual(p['stamp'],stamp)
        self.assertTrue(p['native']['resources'])
        with TemporaryDirectory() as tmp:
            root=Path(tmp)
            dest=Path(ow.export(p,b'',root))
            self.assertEqual((dest/'map.txt').read_text('latin1'),text)
            self.assertEqual((dest/'nodes.bin').read_bytes(),nodes)
            self.assertEqual((dest/'Main.src').read_bytes(),(path/'Main.src').read_bytes())
            self.assertFalse((dest/'map.bin2').exists())
            with self.assertRaises(FileExistsError):
                ow.export(p,b'',root)
            with self.assertRaises(ValueError):
                ow.export(dict(p,name='Wrong',stamp='stale'),b'',root)
        self.assertEqual(native.read_source(key)[3],stamp)

    def test_edit_area_and_unit(self):
        key='ARC/__RU/03'
        _,s,_,_=native.read_source(key)
        p=native.load(key)
        old=native.load(key)
        p['zones'][1828]^=1<<14
        changed=native.patch_areas(s,old,p)
        names,pages,_=native.read_areas(changed,p['w'],p['h'])
        self.assertEqual(names,old['names'])
        self.assertEqual(pages[0],p['zones'])
        p['units'][0]['hp']=655
        self.assertEqual(units.patch_units(s,p),s.replace('      HP 1000','      HP 655',1))
        p['units'].pop()
        with self.assertRaises(ValueError):
            units.patch_units(s,p)

    def test_local_edit(self):
        key='ARC/__RU/Brod3D'
        _,s,nodes,_=native.read_source(key)
        base=native.load(key)
        p=native.load(key)
        p['level'][2059]+=3
        p['ground'][2059]=2
        p['objects'][2059]=12*256+31
        p['units']=[dict(id=i,kind=k,type=t,index=2055+i*6,ident='MSUnit'+str(i),
                         nation=1,side=1,hp=1000,dir=0)
                    for i,(k,t) in enumerate([('BUILDING',1),('VEHICLE',1),('HUMAN',2)],1)]
        with TemporaryDirectory() as tmp:
            dest=Path(ow.export(p,b'',Path(tmp)))
            after=(dest/'map.txt').read_text('latin1')
            self.assertEqual(native.read_props(after,64,64)[0],p['objects'])
            self.assertEqual(units.parse_units(after,64,64),[dict(u,original=True) for u in p['units']])
            self.assertIn('    POOL_NUM 1',after)
            self.assertNotIn('\n  253\nEND_OF_SEXTRA',after)
            delta=[i for i,(a,b) in enumerate(zip(nodes,(dest/'nodes.bin').read_bytes())) if a!=b]
            self.assertTrue(0<len(delta)<25)
            self.assertEqual(native.section(s,'AREAS'),native.section(after,'AREAS'))
        self.assertEqual(native.patch_terrain(s,nodes,base,base),(s,nodes))

    def test_gbi_patch(self):
        image=Image.new('RGB',(112,48),'red')
        image.putpixel((10,20),(0,0,255))
        buf=io.BytesIO()
        ground.write_gbi(buf,image)
        data=buf.getvalue()
        mask=Image.new('L',image.size,0)
        mask.putpixel((3,4),255)
        out=io.BytesIO()
        ground.write_gbi(out,Image.new('RGB',image.size,'blue'),data,mask)
        self.assertEqual(out.getvalue()[:532],data[:532])
        result=Image.open(io.BytesIO(ground.decode(out.getvalue()))).convert('RGB')
        image.putpixel((3,4),(0,0,255))
        self.assertEqual(image.tobytes(),result.tobytes())

    def test_water_and_rgb(self):
        p=native.load('ARC/__RU/Brod3D')
        _,s,nodes,_=native.read_source(p['source'])
        old=native.load(p['source'])
        i=2059
        p['water'][i]=p['level'][i]+3
        edited,_=native.patch_terrain(s,nodes,old,p)
        token=native.decode_rows(edited,64,64)[i]
        self.assertEqual(catalog.number(dict(native.CODE.findall(token))['h']),p['water'][i])
        restored,_=native.patch_terrain(edited,nodes,p,old)
        self.assertEqual(native.decode_rows(restored,64,64),native.decode_rows(s,64,64))
        image=Image.new('RGB',(1904,1344),(44,75,92))
        buf=io.BytesIO()
        p['hd']=True
        ground.write_gbi(buf,image,project=p,nodes=nodes)
        size,blocks,_,rgb=ground.decode(buf.getvalue(),False)
        self.assertEqual(size,image.size)
        self.assertEqual(Image.open(io.BytesIO(rgb)).tobytes(),image.tobytes())
        self.assertIn(134,b''.join(blocks.values()))
        self.assertEqual(ground.water_blocks(size,blocks,old,nodes,p),{})

    def test_regrade_underwater_without_repainting(self):
        from unittest.mock import patch
        source=native.load('ARC/__RU/Brod3D')
        _,_,nodes,_=native.read_source(source['source'])
        i=2059
        source['water'][i]=source['level'][i]+3
        image=Image.new('RGB',(1904,1344),(55,68,88))
        buf=io.BytesIO()
        source['hd']=True
        ground.write_gbi(buf,image,project=source,nodes=nodes)
        _,before,_,hd=ground.decode(buf.getvalue(),False)
        p=dict(source,level=source['level'].copy())
        p['level'][i]+=3
        with TemporaryDirectory() as tmp:
            bg=Path(tmp)/'local.gbi'
            bg.write_bytes(buf.getvalue())
            with patch.object(native,'ground_path',return_value=bg),patch.object(native,'load',return_value=source):
                ow.export(p,b'',Path(tmp))
            data=(Path(tmp)/'GroundBI'/('ow_'+p['name']+'.gbi')).read_bytes()
            _,after,_,rgb=ground.decode(data,False)
            self.assertNotEqual(before,after)
            self.assertEqual(hd,rgb)
            self.assertEqual(ground.decode(buf.getvalue(),palette_only=True).tobytes(),
                             ground.decode(data,palette_only=True).tobytes())

    def test_resources(self):
        key='ARC/__RU/03'
        p=native.load(key)
        _,s,_,_=native.read_source(key)
        original=p['native']['resources']
        self.assertEqual(native.patch_resources(s,p,original),s)
        p['resources'][2]['index']+=1
        p['resources'].pop(0)
        p['resources'].append(dict(index=10*p['w']+10,type=2))
        out=native.section(native.patch_resources(s,p,original),'SPECS')
        self.assertIn('    53 15 1\n    T T F F F F F F F F\n',out)
        self.assertIn('    15 10 2\n    F F F F F F F F F F\n',out)
        self.assertNotIn('    44 39 2\n',out)
        p['resources'].append(dict(index=p['resources'][0]['index'],type=1))
        with self.assertRaises(ValueError):
            native.patch_resources(s,p,original)

    def test_two_depots(self):
        key='ARC/__RU/Brod3D'
        _,s,_,_=native.read_source(key)
        p=native.load(key)
        p['units']=[dict(id=i,kind='BUILDING',type=1,index=2055+i*6,ident='Depot'+str(i),
                         nation=1,side=1,hp=1000,dir=0) for i in (1,2)]
        p['units'][0]['stock']=dict(CANS=600,OIL=120,SIBERIUM=100)
        p['units'][1]['stock']=dict(CANS=900,OIL=0,SIBERIUM=10)
        text=units.patch_units(s,p)
        self.assertEqual(native.base_stocks(text),{str(u['id']):u['stock'] for u in p['units']})
        p['units'][0]['stock']['OIL']=-1
        with self.assertRaises(ValueError):
            units.patch_units(s,p)
        for i in (1,2):
            self.assertIn(f'TYPE 1 LEVEL 1 BASE {i}',text)
            self.assertIn(f'    POOL_NUM {i}\n    SIDE 1\n    UNIT {i}',text)

    def test_catalog_and_paths(self):
        defs=catalog.catalog()
        self.assertEqual({defs['buildings'][k]['nation'] for k in (1,34,64)},{1,2,3})
        self.assertEqual(len(defs['buildings'][1]['shape']),16)
        self.assertEqual(len(defs['buildings'][1]['entrances']),3)
        self.assertEqual(len(defs['props'][12]['shapes'][31]),3)
        for key in ('../ARC/03','ARC/../03','ARC/__RU/C:\\','ARC/__RU/01/02'):
            with self.assertRaises(ValueError):
                native.folder(key)
