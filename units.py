"""Edit unit definitions in place, keeping native IDs and opaque state."""
import re
from catalog import catalog, field, VEHICLES, PEOPLE

UNIT = re.compile(r'^  UNIT +(\d+) +(\w+)[^\n]*\n.*?(?=^  UNIT |^END_OF_NEW_UNITS)',re.M|re.S)


def index(w,h,x,y):
    col = x-(y+1)//2
    return y*w+col if 0<=col<w and 0<=y<h else -1


def parse_units(s,w,h):
    result = []
    for m in UNIT.finditer(s):
        block = m[0].split('END_OF_DEFINITION')[0]
        xy = re.search(r'\bPOS +(-?\d+) +(-?\d+) +(-?\d+)',block)
        kind = m[2]
        tag = {'BUILDING':'TYPE','VEHICLE':'CHASSIS','HUMAN':'CLASS'}.get(kind)
        i = index(w,h,int(xy[1]),int(xy[2])) if xy else -1
        if 'UNPLACED' in block or 'IN_UNIT' in block:
            i = -1
        result.append(dict(id=int(m[1]),kind=kind,index=i,dir=int(xy[3]) if xy else 0,
                           ident=field(block,'IDENT').strip('"'),nation=int(field(block,'NATION','0')),
                           side=int(field(block,'SIDE','0')),hp=int(field(block,'HP','1000')),
                           type=int(field(block,tag,'0')) if tag else 0,original=True))
    return result


def positions(unit,p):
    y,col = divmod(unit['index'],p['w'])
    x = col+(y+1)//2
    d = unit['dir']
    z = p['level'][unit['index']]
    point = f'{x} {y}'
    draw = f'{28*x-14*y} {18*y-2*z}'
    return point,d,draw


def move(block,u,p):
    point,d,draw = positions(u,p)
    static = u['kind']=='BUILDING'
    pos = f'{point} {d}'
    state = f'{point} {0 if static else d}'
    xy = '0 0' if static else draw
    changes = {'POS':pos,'MOVE':pos+' 6 F','UNITMODE':('F ' if static else 'T ')+point,
               'FROM_TO_POS':state+' '+state,'FROM_TO_XY':xy+' '+xy,
               'DRAW':f'{draw} {d*6 if u["kind"]=="VEHICLE" else 0}'}
    if u['kind']=='VEHICLE':
        changes['WEAPON_DEST_DIR'] = str(d*6)
    for key,value in changes.items():
        block = re.sub('(?m)^( +'+key+' +).*',lambda m:m[1]+value,block,count=1)
    return block


def lab_params(u, item):
    wings = {i:b for i,b in catalog()['buildings'].items()
             if b['nation']==item['nation'] and 'wing' in b}
    count = item['slots']
    special = [i for i,b in wings.items() if b['kind']!=9]
    basic = next((i for i,b in wings.items() if b['kind']==9), None)
    selected = u.get('wings',special[:count])
    if (not isinstance(selected,list) or len(selected)!=count
            or any(type(i)!=int or i not in special for i in selected)
            or (count<2 and basic is None)):
        raise ValueError('Wybierz skrzydła laboratorium tej samej nacji co budynek.')
    left,right = selected + [basic]*(2-count)
    return f' PARAMS {left} {right}'


def create(u,p,base):
    kind,t,ident = u['kind'],u['type'],u['ident']
    static = kind=='BUILDING'
    if static:
        item = catalog()['buildings'].get(t)
        if item and 'wing' in item:
            raise ValueError('Zastąp osobne skrzydło '+ident+' całym laboratorium i wybierz specjalizacje.')
        if not item or item['nation']!=u['nation'] or not item['standalone']:
            raise ValueError('Nieprawidłowa definicja budynku.')
        definition = f'TYPE {t} LEVEL 1 BASE {base}'
        state = ''
        if 'slots' in item:
            definition += lab_params(u,item)
            state = '        RESEARCH 0\n'
    elif kind=='HUMAN':
        if t not in PEOPLE or u['nation'] not in ((0,) if t==12 else (1,2,3)):
            raise ValueError('Nieprawidłowa klasa postaci.')
        definition = f"""NAME "{ident}"
        SEX 1
        ATTR 10 10
        CLASS {t}
        BSKILLS 0 0 0 0
        EXPERIENCES 18180 17220 13980 26850
        COLORS 8951995 2834260
        COLOR_CODE 1BM
        FACE 0
        SPEAKER C
        VOICE 5
        RANDOM_SEED 0"""
        state = '        ANIM_LEGS T\n        ACTIVE_ATTACK 1\n'
    elif kind=='VEHICLE' and t in VEHICLES and catalog()['vehicles'][t]['nation']==u['nation']:
        definition = f'CHASSIS {t} COMBINATION ' + ' '.join(map(str,VEHICLES[t]))
        state = '        NEW_FUEL 80000 F\n        WEAPON_DEST_DIR 0\n        ANIM 0 T\n        LEAN 0 0 0\n'
    else:
        raise ValueError('Nieznany pojazd lub typ jednostki.')
    return move(f"""  UNIT {u['id']} {kind}
    DEFINITION
      IDENT {ident}
      POS 0 0 0
      SIDE {u['side']}
      NATION {u['nation']}
      HP {u['hp']}
      {kind}
        {definition}
    END_OF_DEFINITION
    GAME_STATE
      ACTION 0 {'T' if static else 'F'} 1 1
      MOVE 0 0 0 6 F
      UNITMODE F 0 0
      STATE 4 24
      WEAPON_LOADING 0 0
      ATTACK 0 0 F 0
      PLAN 0 T
      ANIM_STATES 0 0 0 0
      MASHA_FLAG 0 DYING 0
      SELECTION 0 0 0 0
      DRAW 0 0 0
      FROM_TO_POS 0 0 0 0 0 0
      FROM_TO_XY 0 0 0 0
      LAST_ACTION 0
      {kind}
{state}    END_OF_GAME_STATE
""",u,p)


def patch_units(s,p):
    units = p.get('units',[])
    original = {u['id']:u for u in parse_units(s,p['w'],p['h'])}
    by_id = {u['id']:u for u in units}
    if len(by_id)!=len(units) or not original.keys()<=by_id.keys():
        raise ValueError('Nie można usunąć oryginalnego ID misji ani powtórzyć ID.')
    identifiers = {u['ident'].lower() for u in original.values()}|{n.lower() for n in p.get('names',[])}
    changed,new = {},[]
    for u in units:
        old = original.get(u['id'])
        if old:
            if old==u:
                continue
            if old['index']<0 or any(old[k]!=u[k] for k in old if k not in ('index','dir','hp')):
                raise ValueError('Niedozwolona zmiana definicji źródłowej.')
            changed[u['id']]=u
        else:
            if (not re.fullmatch('[a-zA-Z][a-zA-Z0-9_]{0,30}',u['ident'])
                    or u['ident'].lower() in identifiers or u.get('original')):
                raise ValueError('Nieprawidłowy lub powtórzony identyfikator jednostki.')
            identifiers.add(u['ident'].lower())
            new.append(u)
        for key,lo,hi in [('id',1,65535),('dir',0,5),('side',0,8),('index',0,p['w']*p['h']-1),
                          ('hp',1,1000),('type',1,999),('nation',0,3)]:
            if type(u[key]) is not int or not lo<=u[key]<=hi:
                raise ValueError('Nieprawidłowe pole jednostki '+key)
    def replace(m):
        u = changed.get(int(m[1]))
        if not u:
            return m[0]
        old=original[u['id']]
        moved=m[0] if (u['index'],u['dir'])==(old['index'],old['dir']) else move(m[0],u,p)
        return re.sub(r'(?m)^      HP \d+',f"      HP {u['hp']}",moved,count=1)
    if changed:
        s = UNIT.sub(replace,s)
    if not new:
        return s
    bases = s.split('\nBASES\n')[1].split('END_OF_BASES')[0]
    by_side = {int(side):int(n) for n,side in re.findall(r'  BASE (\d+)\n    POOL_NUM \d+\n    SIDE (\d+)',bases)}
    base_id = max([0]+[int(k) for k in re.findall(r'^  BASE (\d+)',bases,re.M)])
    pool_id = max([0]+[int(k) for k in re.findall(r'^  POOL (\d+)',bases,re.M)])
    depots={}
    for u in new:
        if u['kind']=='BUILDING' and catalog()['buildings'].get(u['type'],{}).get('kind')==0:
            base_id+=1
            pool_id+=1
            by_side[u['side']]=base_id
            depots[u['id']]=base_id
            offset=bases.find('  BASE ')
            if offset<0:
                offset=len(bases)
            pool=f'  POOL {pool_id}\n'
            for key in ('CANS','OIL','SIBERIUM'):
                amount=u.get('stock',{}).get(key,0)
                if type(amount)!=int or not 0<=amount<=9999:
                    raise ValueError('Zasoby bazy muszą się mieścić w zakresie 0–9999.')
                if amount:pool+=f'    {key} {amount}\n'
            bases=bases[:offset]+pool+bases[offset:]
            bases+=f"  BASE {base_id}\n    POOL_NUM {pool_id}\n    SIDE {u['side']}\n    UNIT {u['id']}\n"
    s = re.sub(r'(?ms)^BASES\n.*?(?=^END_OF_BASES)',lambda m:'BASES\n'+bases,s,count=1)
    additions = ''.join(create(u,p,depots.get(u['id'],by_side.get(u['side'],0))) for u in new)
    return s.replace('\nEND_OF_NEW_UNITS','\n'+additions+'END_OF_NEW_UNITS',1)
