"""Definitions read from the active mod. Coordinates are axial OW offsets."""
import os
import re
from functools import lru_cache
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = Path(os.environ.get('OW_MOD_ROOT') or (HERE.parent.parent if HERE.parent.name.lower()=='tools' else HERE/'mod')).resolve()
FILES = ('buildings.txt','vehicles.txt','env_shapes.txt','environments.txt')
def has_data(root):
    return all((root/'Data/GameInit'/name).is_file() for name in FILES)

CONNECTED = has_data(ROOT)
ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'
VEHICLES = {1:(1,1,2),2:(1,1,12),4:(1,1,3),11:(1,1,30),12:(1,1,23),13:(1,1,25),
            21:(1,1,51),22:(1,1,44),23:(1,1,43),24:(1,1,42)}
PEOPLE = {1:'Żołnierz',2:'Inżynier',3:'Mechanik',4:'Naukowiec',12:'Małpolud'}


def number(s):
    return int(s[1:], 16) if s.startswith('#') else ALPHABET.index(s)


def encode(n):
    return ALPHABET[n] if n < len(ALPHABET) else f'#{n:02X}'


def pairs(text, name):
    m = re.search(r'^\s*'+name+r' +(\d+)([^\n]*)', text, re.M)
    if not m:
        return []
    nums = list(map(int, re.findall(r'-?\d+', m[2])))[:int(m[1])*2]
    return [nums[i:i+2] for i in range(0,len(nums)-1,2)]


def blocks(filename, keyword):
    s = (ROOT/'Data/GameInit'/filename).read_text('latin1')
    s = re.sub(r'\{.*?\}', '', s, flags=re.S)
    values = re.split(r'^[ \t]*'+keyword+r'\s+(\d+)\b', s, flags=re.M)
    return {int(i):body for i,body in zip(values[1::2],values[2::2])}


def field(s, name, default=''):
    m = re.search(r'^[ \t]*'+name+r'[ \t]+(\S+)',s,re.M)
    return m[1] if m else default


@lru_cache
def catalog():
    if not CONNECTED:
        labels={7:'list-vrba',9:'jehl-borovice',12:'stone_set_01',21:'jehl-smrk-silny',28:'list-briza',30:'ker',37:'jehl-smrk-maly',47:'list-dub'}
        props={k:dict(name=name,count={7:2,9:9,12:66,21:5,28:9,30:222,37:10,47:10}[k],block=k!=30,model=2 if k==12 else 1 if k in (9,21,37) else 3,shapes={})
               for k,name in labels.items()}
        return dict(buildings={},vehicles={},people=PEOPLE,props=props)
    buildings = {}
    for i,b in blocks('buildings.txt','BUILDING').items():
        shape = pairs(b,'SHAPE')
        if not shape:
            continue
        name = re.search(r'NAME\s+"E\((.*?)\)',b)
        buildings[i] = dict(name=name[1] if name else field(b,'IDENT',str(i)),
                            nation=int(field(b,'NATION','0')), kind=int(field(b,'KIND','-1')),
                            shape=shape, entrances=pairs(b,'ENTRANCES'),
                            standalone=not ('ISEXTENSION' in b or 'ext.' in b.lower()))
    # KIND 6–8 describes the whole laboratory. KIND 9–15 describes one wing.
    labs = {6:'podstawowe', 7:'jedna specjalizacja', 8:'dwie specjalizacje'}
    wings = {9:'Podstawowe', 10:'Uzbrojenie', 11:'Syberyt', 12:'Informatyka',
             13:'Biologia', 14:'Czasoprzestrzeń', 15:'Optoelektronika'}
    for item in buildings.values():
        k = item['kind']
        if k in wings:
            item.update(standalone=False, wing=wings[k])
        elif k in labs:
            item.update(name='Laboratorium · '+labs[k], slots=k-6)
    vehicles = {}
    for i,b in blocks('vehicles.txt','CHASSIS_TYPE').items():
        name = re.search(r'NAME\s+"E\((.*?)\)',b)
        vehicles[i] = dict(name=name[1] if name else str(i),
                           nation={'American':1,'Arabian':2,'Russian':3}.get(field(b,'NATION'),0),
                           size=int(field(b,'UNIT_SIZE','7')), movement=field(b,'MOVEMENT_TYPE'),
                           available=i in VEHICLES)
    shapes = blocks('env_shapes.txt','ENVIROMENT_TYPE')
    props = {}
    for i,b in blocks('environments.txt','ENVIROMENT_TYPE').items():
        name = field(b,'IDENT')
        if not name or i not in shapes:
            continue
        data = shapes[i]
        variants = {}
        for variant,tail in re.findall(r'\bPIC +(\d+)(.*?)(?=PIC +\d+|\Z)',data,re.S):
            shape = pairs(tail,'SHAPE')
            if shape:
                variants[int(variant)] = shape
        props[i] = dict(name=name,count=int(field(b,'COUNT','1')),
                        block=bool(re.search(r'\bOBSTACLE\b',data)) and 'NOBLOCKMOVEMENT' not in data,
                        model=1 if name.startswith('jehl-') else 2 if field(b,'TYPE')=='Boulder' else 3,
                        shapes=variants)
    return dict(buildings=buildings,vehicles=vehicles,people=PEOPLE,props=props)


def prop_code(value):
    if value in (1,2,3):
        return [(0,0),(9,2),(12,5),(7,1)][value]
    return divmod(value,256)


def check_prop(value):
    key,variant = prop_code(value)
    item = catalog()['props'].get(key)
    if not item or not 1 <= variant <= item['count'] or variant > 255:
        raise ValueError('Nieznany typ lub wariant obiektu.')
    return key,variant


def env_line(value):
    key,variant = check_prop(value)
    return 's'+encode(key)+'i'+encode(variant)
