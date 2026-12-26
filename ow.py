"""Eksport siatki Original War do nowej misji ARC."""
import io
import re
import struct
from pathlib import Path

import catalog as definitions
from catalog import ROOT as ARC, env_line, encode
from units import patch_units
from ground import write_gbi
from PIL import Image

ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'
CORNERS = [(1, 2), (2, 1), (1, -1), (-1, -2), (-2, -1), (-1, 1)]
SIZES = (48, 64, 80, 96, 120, 160)


def validate(project):
    name, w, h = (project[k] for k in ('name', 'w', 'h'))
    if (not re.fullmatch('[a-zA-Z][a-zA-Z0-9_]{0,22}', name)
            or re.fullmatch(r'CON|PRN|AUX|NUL|COM\d|LPT\d', name, re.I)):
        raise ValueError('Nazwa musi zaczynać się literą i zawierać do 23 znaków A-Z, a-z, 0-9 lub _.')
    native=bool(project.get('source'))
    if project['version'] != 1 or type(w)!=int or type(h)!=int or not (
            4<=w<=320 and 4<=h<=320 if native else w in SIZES and h in SIZES):
        raise ValueError('Nieobsługiwany rozmiar lub wersja projektu.')
    for key, lo, hi in [('ground', 1, 11), ('level', 0, 127 if native else 24), ('objects', 0, 65535)]:
        data = project[key]
        if len(data) != w*h or any(type(n) is not int or not lo <= n <= hi for n in data):
            raise ValueError(f'Niepoprawna warstwa {key}.')
    for key, limit in [('water', 255), ('rules', 11), ('zones', 2**30-1 if native else 255)]:
        if key in project:
            data = project[key]
            if len(data) != w*h or any(type(n) is not int or not 0 <= n <= limit for n in data):
                raise ValueError(f'Niepoprawna warstwa {key}.')
    return name, w, h


def area_text(project):
    width = project['w']
    masks = project.get('zones', [])
    names = project.get('names', [])
    areas, used = [], set()
    for bit in range(8):
        cells = [(i % width + (i//width+1)//2, i//width)
                 for i, mask in enumerate(masks) if mask & (1 << bit)]
        if not cells:
            continue
        name = names[bit] if bit < len(names) else ''
        if not re.fullmatch('[a-zA-Z][a-zA-Z0-9_]{0,23}', name) or name.lower() in used:
            raise ValueError('Nazwa obszaru musi być unikalnym identyfikatorem.')
        used.add(name.lower())
        xs, ys = zip(*cells)
        left, top = min(xs), min(ys)
        w, h = max(xs)-left+1, max(ys)-top+1
        rows = [['-']*w for _ in range(h)]
        for x, y in cells:
            rows[y-top][x-left] = '+'
        bitmap = ''.join('    '+''.join(row)+'\n' for row in rows)
        areas.append(f'  AREA {len(used)}\n    NAME {name}\n    COLOR 93FF44\n'
                     f'    SHORTCUT 1\n    LINES {left} {top} {w} {h}\n'+bitmap)
    return f'  ACTIVE {int(bool(areas))}\n  LAST {len(areas)}\n'+''.join(areas)


def geometry(project):
    """Node keys are axial coordinates multiplied by three, shared at hex corners."""
    name, w, h = validate(project)
    corners = {}
    centers = {}
    for i, z in enumerate(project['level']):
        y, col = divmod(i, w)
        x = col + (y+1)//2
        q = (3*x, 3*y)
        centers[q] = i
        for dx, dy in CORNERS:
            corners.setdefault((3*x+dx, 3*y+dy), []).append(z)
    heights = {q: (sum(a)+len(a)//2)//len(a) for q, a in corners.items()}
    nodes = {q: (2*z, 0) for q, z in heights.items()}
    rows, objects = [], []
    for (x3, y3), i in centers.items():
        x, y = x3//3, y3//3
        col = i % w
        if not col:
            rows.append(f'  LINE {y} {x} {x+w-1}')
            row = []
        edge = min(col, y, w-col-1, h-y-1)
        override = project['rules'][i] if 'rules' in project else 0
        ground = override or project['ground'][i]
        ring = [heights[x3+dx, y3+dy] for dx, dy in CORNERS]
        bottom = min(ring)
        delta = max(ring)-bottom
        if delta > 6:
            raise ValueError(f'Zbyt stromy stok na {x}, {y}. Wygładź teren.')
        # Direction 0 points NE. Two adjacent high corners face uphill.
        direction = max(range(6), key=lambda k: ring[2-k]+ring[3-k])
        code = 't4' if edge == 0 else 't2' if edge == 1 else ''
        if ground != 1:
            code += 'r'+ALPHABET[ground]
        if bottom:
            code += 'v'+ALPHABET[bottom]
        if delta:
            code += 's'+ALPHABET[8*delta+direction]
        if 'water' in project and project['water'][i]:
            code += 'h'+encode(project['water'][i])
        row.append(code or '""')
        if col == w-1:
            rows.append('    '+' '.join(row))
        center = (sum(ring)+3)//6
        nodes[x3, y3] = (2*center, (37*ground+1) % 256)
        obj = project['objects'][i]
        if obj:
            if edge < 3 or ground in (3, 4, 5, 6):
                raise ValueError(f'Obiekt poza dozwolonym terenem na {x}, {y}.')
            objects.append(f'  ON_HEX {x} {y}\n    {env_line(obj)}')
    data = bytearray(struct.pack('<H12sHH', 12, b'VySvOdT1T2Oj', 0, w+3*h//2))
    for q in sorted(nodes, key=lambda q: (sum(q), -q[1])):
        z, shade = nodes[q]
        data.extend((z, 0, 0, 0, 255, 0, 0, shade))
    assert len(data) == 18+8*(3*w*h+2*w+2*h)
    return '\n'.join(rows), '\n'.join(objects), data


def map_text(name, w, h, rows, objects, areas):
    # Reuse the local mod's environment IDs and technology table dimensions.
    root=definitions.ROOT
    template_path=root/'Missions/__RU/01/map.txt'
    template=template_path.read_text('latin1') if definitions.CONNECTED and template_path.is_file() else ''
    def section(tag, body=''):
        return f'{tag}\n{body}END_OF_{tag}\n'
    def settings(tag):
        if template:
            return section(tag, template.split('\n'+tag+'\n', 1)[1].split('END_OF_'+tag, 1)[0])
        return section(tag, defaults[tag])
    if template:
        sets = template.split('\nENVIROMENT\n')[1].split('  ON_HEX')[0].split('END_OF_ENVIROMENT')[0]
    else:
        sets=''.join(f'  SET {k} {v["name"]}\n' for k,v in definitions.catalog()['props'].items())
        defaults={
            'ATTITUDES':'  PARAMS 8\n'+''.join('  '+' '.join(str(1 if i==j else 0 if not i*j else 2) for j in range(9))+'\n' for i in range(9))+'  FLAG 8\n  T T T T T T T T T\n',
            'TECHS':'  PARAMS 94 8\n'+('  F F F'+' T F F'*8+'\n')*94,
            'RESTRICTS':'  PARAMS 0 90 8\n'+'  T T T T T T T T T\n'*91,
            'RANDOMS':'  MICROLOGIC 2 0 1\n'+''.join(f'  RANDOM_SEED {i} {i*7510139}\n' for i in range(1,23))+
                      '  WIND_TIME 0 120 240\n  WIND_STRENGTH 30 45 50\n  WIND_SCATTER 18\n',
            'DEBRIEFING':''.join(f'SIDE {i} 10\n  LINES\n' for i in range(9))
        }
    sections = [
        section('MAIN_DEFINITIONS', f"""  SIZE {w} {h}
  TICK 0
  PLAYER_NUMBER 3
  FOG_TYPE 0
  FOGSIDES 1 2 3 4 5 6 7 8
  MAP_GBI ow_{name}.gbi
  MUCHY_RECT 0 0 0 0
  EAGLES 0 50
  WAVES 0
  WATER_COLORS 708430 6 FFE0D0 3 FFE0D0
"""),
        section('HEXES', rows+'\n'), 'EXTERNAL_NODES nodes.bin',
        section('ENVIROMENT', sets+(objects+'\n' if objects else '')),
        'EXTERNAL_SECTORS sectors.bin', settings('ATTITUDES'), settings('TECHS'),
        settings('RESTRICTS'), 'MISSION_OBJECTIVES 0\n',
        section('SPECS', '  PARAMS 0 9\n  FLAG 0 0\n'), section('BASES', '  PARAMS T T\n\n'),
        settings('RANDOMS'), section('NEW_UNITS'),
        *(section(tag) for tag in ('COLDMEAT', 'FOGOBJ', 'MISSILES', 'EXPLOSIONS',
                                    'CRATERS_NEW', 'LAPSER_EFECTS', 'LASER_EFECTS')),
        section('USER_INTERFACE', '  VIEW -56 86 1024 768 1\n  MASHA_FLAG 2 F F\n'),
        section('MC_COMMANDS'), settings('DEBRIEFING'),
        section('AREAS', areas),
        section('SEXTRA', '  30\n  0 254\n')]
    return '\n'.join(sections)+'\n'


def export(project, png, root=None):
    if root is None:root=definitions.ROOT
    name, w, h = validate(project)
    if project.get('source'):
        from native import export_copy
        return export_copy(project,png,root)
    target = root/'Missions'/'__RU'/name
    ground = root/'GroundBI'/f'ow_{name}.gbi'
    if target.exists() or ground.exists():
        raise FileExistsError('Nazwa jest zajęta. Zmień ją, aby zachować obie wersje.')
    with Image.open(io.BytesIO(png), formats=['PNG']) as image:
        if image.size != (28*w+112, 18*h+192):
            raise ValueError('Obraz nie pasuje do wymiarów mapy.')
        rgb = image.convert('RGB')
    rows, objects, nodes = geometry(project)
    files = {
        'map.txt': map_text(name, w, h, rows, objects, area_text(project)),
        'description.txt': f"""MISSION
  MAP map.txt
  TEXTS texts.txt
  SOURCES sources.txt
  LIBRARYSOURCES librarysources.txt
  CAMPAIGN 3 1
  AUTOR "Map Studio"
  DISABLED_INPUT_OUTPUT "" ""
  SIZE {w} {h}
END_OF_MISSION
""",
        'Main.src': '// Map Studio\n',
        'texts.txt': '\n',
        'sources.txt': 'SOURCE_CODES\n  ENABLED Main\nEND_OF_SOURCE_CODES\n',
        'librarysources.txt': 'SOURCE_CODES\nEND_OF_SOURCE_CODES\n'}
    from native import patch_resources
    files['map.txt']=patch_resources(patch_units(files['map.txt'],project),project)
    binary = {k: v.replace('\n', '\r\n').encode('latin1') for k, v in files.items()}
    binary['nodes.bin'] = nodes
    output = io.BytesIO()
    write_gbi(output, rgb, project=project, nodes=nodes)
    target.mkdir(parents=True)
    ground.parent.mkdir(exist_ok=True)
    with ground.open('xb') as f:
        f.write(output.getbuffer())
    for filename, data in binary.items():
        with (target/filename).open('xb') as f:
            f.write(data)
    return str(target)
