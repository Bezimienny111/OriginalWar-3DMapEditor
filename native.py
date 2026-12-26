"""Loose OW mission sources. Keep opaque sections and edit only changed records."""
import hashlib
import re
from functools import lru_cache
from pathlib import Path
from catalog import ROOT, catalog, number, encode, check_prop
from units import parse_units, index

CORNERS = [(1,2),(2,1),(1,-1),(-1,-2),(-2,-1),(-1,1)]
MAX = 320
LINE = re.compile(r'^  LINE +(\d+) +(\d+) +(\d+)[ \t]*\n([^\n]+)',re.M)
ON = re.compile(r'^  ON_HEX +(\d+) +(\d+)[ \t]*\n((?:    [^\n]*\n)+)',re.M)
AREA = re.compile(r'^  AREA +(\d+)\b.*?(?=^  AREA |^END_OF_AREAS)',re.S|re.M)
CODE = re.compile(r'([trvshf])(#\w\w|[a-zA-Z0-9])')
TOKEN = r'(#[0-9A-Fa-f]{2}|[a-zA-Z0-9])'


def missions():
    for root in sorted(ROOT.parent.iterdir(),key=lambda d:(d!=ROOT,d.name.lower()!='sos',d.name)):
        if not root.is_dir() or root.resolve().parent!=ROOT.parent:
            continue
        for path in sorted((root/'Missions').glob('*/*/map.txt')):
            if path.resolve().is_relative_to(root.resolve()) and path.stat().st_size<16000000:
                group,name=path.parts[-3:-1]
                yield f'{root.name}/{group}/{name}'


def folder(key):
    parts=key.split('/')
    if len(parts)!=3 or any(not part or part.startswith('.') or any(c in part for c in '\\:*?"<>|') for part in parts):
        raise ValueError('Niepoprawna ścieżka misji.')
    mod=ROOT.parent/parts[0]
    target=mod/'Missions'/parts[1]/parts[2]
    if mod.resolve().parent!=ROOT.parent or target.resolve()!=target.absolute():
        raise ValueError('Niedozwolony katalog misji.')
    return target


def source_bytes(path):
    if not path.is_file() or path.is_symlink() or path.stat().st_size>16000000:
        raise ValueError(f'Niepoprawny plik {path.name}.')
    return path.read_bytes()


def read_source(key):
    path=folder(key)
    raw=source_bytes(path/'map.txt')
    text=raw.decode('latin1').replace('\r\n','\n')
    nodes=source_bytes(path/'nodes.bin') if (path/'nodes.bin').exists() else b''
    digest=hashlib.sha256(raw+nodes).hexdigest()
    return path,text,nodes,digest


def ground_path(path,text):
    m=re.search(r'^  MAP_GBI +(.+)',text,re.M)
    name=m[1].strip().strip('"') if m else ''
    if not name or Path(name).name!=name or not name.lower().endswith('.gbi') or ':' in name:
        return None
    root=path.parents[2]
    for base in [root/'GroundBI',ROOT.parents[1]/'GroundBI']:
        g=base/name
        if g.is_file() and g.resolve()==g.absolute() and g.stat().st_size<500_000_000:
            return g
    return None


def section(text,tag):
    a,b,c=text.partition('\n'+tag+'\n')
    if not b or 'END_OF_'+tag not in c:
        raise ValueError('Brak sekcji '+tag)
    return c.split('END_OF_'+tag,1)[0]


def replace_section(text,tag,body):
    return text.replace('\n'+tag+'\n'+section(text,tag)+'END_OF_'+tag,
                        '\n'+tag+'\n'+body+'END_OF_'+tag,1)


@lru_cache(maxsize=1)
def layout(w,h):
    cells=[]
    points=set()
    for y in range(h):
        for x in range((y+1)//2,w+(y+1)//2):
            ring=[(3*x,3*y)]+[(3*x+dx,3*y+dy) for dx,dy in CORNERS]
            points.update(ring)
            cells.append(ring)
    order={q:i for i,q in enumerate(sorted(points,key=lambda q:(sum(q),-q[1])))}
    return [[order[q] for q in ring] for ring in cells]


def decode_rows(text,w,h):
    tokens=[]
    for y,m in enumerate(LINE.finditer(section(text,'HEXES'))):
        line=m[4].split()
        if int(m[1])!=y or int(m[2])!=(y+1)//2 or len(line)!=w or int(m[3])-int(m[2])+1!=w:
            raise ValueError(f'Nietypowy układ wiersza {y}.')
        tokens.extend(line)
    if len(tokens)!=w*h:
        raise ValueError('Niekompletna siatka HEXES.')
    return tokens


def masks(p):
    return [p['zones'],*p.get('pages',[])]


def read_areas(text,w,h):
    records=list(AREA.finditer(text))
    names=[]
    pages=[]
    for bit,m in enumerate(records):
        if bit%30==0:
            pages.append([0]*(w*h))
        label=re.search(r'^    NAME (.*)',m[0],re.M)
        names.append(label[1].strip('"') if label else f'Area{m[1]}')
        a=re.search(r'^    LINES (-?\d+) (-?\d+) (\d+) (\d+)\n',m[0],re.M)
        if not a:
            continue
        x,y,nx,ny=map(int,a.groups())
        for dy,line in enumerate(m[0][a.end():].splitlines()[:ny]):
            for dx,c in enumerate(line.strip()[:nx]):
                i=index(w,h,x+dx,y+dy)
                if i>=0 and c=='+':
                    pages[-1][i]|=1<<(bit%30)
    for k in range(8):
        if len(names)>=256:break
        names.append('MSArea'+str(len(names)+1))
    while len(pages)*30<len(names):
        pages.append([0]*(w*h))
    return names,pages,len(records)


def read_props(text,w,h):
    env=section(text,'ENVIROMENT')
    props=catalog()['props']
    by_name={v['name'].lower():k for k,v in props.items()}
    sets={}
    for number_text,name in re.findall(r'^  SET (\d+) +(\S+)',env,re.M):
        key=int(number_text)
        sets[key]=key if props.get(key,{}).get('name','').lower()==name.lower() else by_name.get(name.lower())
    objects=[0]*(w*h)
    unknown=0
    for m in ON.finditer(env):
        i=index(w,h,int(m[1]),int(m[2]))
        code=re.search('s'+TOKEN+'i'+TOKEN,m[3])
        if i<0 or not code:
            unknown+=1
            continue
        key=sets.get(number(code[1]))
        if key:
            objects[i]=key*256+number(code[2])
        else:
            unknown+=1
    return objects,unknown


def base_stocks(text):
    if '\nBASES\n' not in text:return {}
    raw=section(text,'BASES')
    pools={}
    for pool,body in re.findall(r'^  POOL (\d+)\n((?:    .*\n)*)',raw,re.M):
        stock=dict(CANS=0,OIL=0,SIBERIUM=0)
        for key,value in re.findall(r'^    (CANS|OIL|SIBERIUM) (\d+)$',body,re.M):
            stock[key]=int(value)
        pools[pool]=stock
    return {unit:pools[pool] for pool,unit in re.findall(
        r'^  BASE \d+\n    POOL_NUM (\d+)\n    SIDE \d+\n    UNIT (\d+)',raw,re.M) if pool in pools}


def load(key):
    path,s,nodes,digest=read_source(key)
    m=re.search(r'^\s*SIZE +(\d+) +(\d+)',s,re.M)
    if not m:raise ValueError('Brak SIZE.')
    w,h=map(int,m.groups())
    if not 4<=w<=MAX or not 4<=h<=MAX:
        raise ValueError('Rozmiar poza zakresem 4–320.')
    tokens=decode_rows(s,w,h)
    use_nodes=nodes.startswith(b'\x0c\x00VySvOdT1T2Oj') and len(nodes)==18+(3*w*h+2*w+2*h)*8
    grid=layout(w,h) if use_nodes else None
    ground,level,heights,water=[],[],[],[]
    for i,token in enumerate(tokens):
        tags=dict(CODE.findall(token))
        water.append(number(tags.get('h','0')))
        g=number(tags.get('r','1'))
        ground.append(g if 1<=g<=11 else 1)
        if use_nodes:
            z=[nodes[18+8*k] for k in grid[i]]
            heights.extend(z)
            level.append((z[0]+1)//2)
        else:
            level.append(number(tags.get('v','0')))
    objects,unknown=read_props(s,w,h)
    names,pages,nareas=read_areas(s,w,h)
    units=parse_units(s,w,h)
    gbi=ground_path(path,s)
    resources=[]
    if '\nSPECS\n' in s:
        for x,y,t in re.findall(r'^    (\d+) +(\d+) +(\d+) *$',section(s,'SPECS'),re.M):
            i=index(w,h,int(x),int(y))
            if i>=0:resources.append(dict(index=i,type=int(t),slot=len(resources)))
    meta=dict(ground=ground.copy(),level=level.copy(),resources=resources,baseStocks=base_stocks(s),heights=heights,areas=nareas,
              gbi=gbi.name if gbi else '',unknown=unknown,bin2=(path/'map.bin2').exists())
    name='MS_'+re.sub('[^A-Za-z0-9_]','_',path.name)[:16]
    return dict(name=name,version=1,w=w,h=h,source=key,stamp=digest,native=meta,
                ground=ground,objects=objects,level=level,water=water,custom=[],units=units,resources=[r.copy() for r in resources],
                zones=pages[0],pages=pages[1:],names=names,applyNative=bool(gbi),alignment='ow',
                paint=[0]*(w*h))


def area_bitmap(p,bit):
    width=p['w']
    cells=[(i%width+(i//width+1)//2,i//width)
           for i,mask in enumerate(masks(p)[bit//30]) if mask & (1<<(bit%30))]
    if not cells:return ''
    xs,ys=zip(*cells)
    left,top=min(xs),min(ys)
    w,h=max(xs)-left+1,max(ys)-top+1
    rows=[['-']*w for _ in range(h)]
    for x,y in cells:rows[y-top][x-left]='+'
    return f'    LINES {left} {top} {w} {h}\n'+''.join('    '+''.join(row)+'\n' for row in rows)


def patch_areas(text,old,p):
    if masks(old)==masks(p):return text
    count=old['native']['areas']
    if p['names'][:count]!=old['names'][:count]:
        raise ValueError('Nazwy źródłowych obszarów są chronione.')
    tag='AREAS'
    raw=section(text,tag)
    last=int(re.search(r'^  LAST +(\d+)',raw,re.M)[1])
    ids=[int(m[1]) for m in AREA.finditer(text)]
    last=max([last,*ids])
    for bit,m in enumerate(AREA.finditer(text)):
        before=area_bitmap(old,bit)
        after=area_bitmap(p,bit)
        if before==after:continue
        if not after or not before or before not in m[0]:
            raise ValueError('Nie można usunąć całego obszaru misji lub zmienić nietypowej maski: '+old['names'][bit])
        raw=raw.replace(m[0],m[0].replace(before,after),1)
    used={n.lower() for n in p['names'][:count]}
    for bit,name in enumerate(p['names'][count:],count):
        bitmap=area_bitmap(p,bit)
        if not bitmap:continue
        if not re.fullmatch('[a-zA-Z][a-zA-Z0-9_]{0,23}',name) or name.lower() in used:
            raise ValueError('Nieprawidłowa lub powtórzona nazwa obszaru.')
        used.add(name.lower())
        last+=1
        raw+=f'  AREA {last}\n    NAME {name}\n    COLOR 93FF44\n    SHORTCUT 1\n'+bitmap
    raw=re.sub(r'^  LAST +\d+',f'  LAST {last}',raw,count=1,flags=re.M)
    return replace_section(text,tag,raw)


def patch_props(s,old,p):
    if old['objects']==p['objects']:return s
    raw=section(s,'ENVIROMENT')
    w,h=p['w'],p['h']
    sets={name.lower():int(k) for k,name in re.findall(r'^  SET (\d+) +(\S+)',raw,re.M)}
    by_id={int(k):name.lower() for k,name in re.findall(r'^  SET (\d+) +(\S+)',raw,re.M)}
    def keep(m):
        i=index(w,h,int(m[1]),int(m[2]))
        return m[0] if i<0 or old['objects'][i]==p['objects'][i] else ''
    raw=ON.sub(keep,raw)
    for i,value in enumerate(p['objects']):
        if not value or value==old['objects'][i]:continue
        key,v=check_prop(value)
        name=catalog()['props'][key]['name']
        if name.lower() not in sets:
            raise ValueError('Brak zestawu w misji: '+name)
        y,x=divmod(i,w)
        local=key if by_id.get(key)==name.lower() else sets[name.lower()]
        raw+=f'  ON_HEX {x+(y+1)//2} {y}\n    s{encode(local)}i{encode(v)}\n'
    return replace_section(s,'ENVIROMENT',raw)



def patch_terrain(text,nodes,old,p):
    w,h=p['w'],p['h']
    levels=p['level']
    changes={i for i,z in enumerate(levels) if z!=old['level'][i]}
    ground=[r or g for g,r in zip(p['ground'],p.get('rules',[0]*(w*h)))]
    water=p.get('water',old['water'])
    if not changes and ground==old['ground'] and water==old['water']:
        return text,nodes
    if changes and not old['native']['heights']:
        raise ValueError('Brak zgodnych nodes.bin do edycji rzeźby terenu.')
    data=bytearray(nodes)
    grid=layout(w,h) if old['native']['heights'] else None
    dirty={q:[] for i in changes for q in grid[i][1:]}
    if dirty:
        for i,cell in enumerate(grid):
            for q in cell[1:]:
                if q in dirty:dirty[q].append(levels[i])
        for q,a in dirty.items():
            data[18+8*q]=2*((sum(a)+len(a)//2)//len(a))
    tokens=decode_rows(text,w,h)
    for i,token in enumerate(tokens):
        edits={}
        if water[i]!=old['water'][i]:edits['h']=water[i]
        if ground[i]!=old['ground'][i]:
            edits['r']=ground[i] if ground[i]!=1 else 0
            if grid:data[25+8*grid[i][0]]=(ground[i]*37+1)%256
        if dirty and any(q in dirty for q in grid[i][1:]):
            ring=[(data[18+8*q]+1)//2 for q in grid[i][1:]]
            dz=max(ring)-min(ring)
            if dz>6:raise ValueError(f'Wygładź stok na {i%w+(i//w+1)//2}, {i//w}.')
            edits['v']=min(ring)
            edits['s']=8*dz+max(range(6),key=lambda k:ring[2-k]+ring[3-k]) if dz else 0
            data[18+8*grid[i][0]]=2*((sum(ring)+3)//6)
        if edits:
            prefix=re.match(r'(?:[trvsh]'+TOKEN+r')*',token)[0]
            values=dict(CODE.findall(prefix))
            values.update({k:encode(v) if v else '' for k,v in edits.items()})
            suffix=token[len(prefix):] if token!='""' else ''
            tokens[i]=''.join(k+values[k] for k in 'trvsh' if values.get(k))+suffix or '""'
    def row(m):
        start=int(m[1])*w
        return m[0].split('\n')[0]+'\n    '+' '.join(tokens[start:start+w])
    return replace_section(text,'HEXES',LINE.sub(row,section(text,'HEXES'))),data


def patch_resources(text,p,original=()):
    """Preserve the discovery flags of each imported resource when it moves."""
    items=p.get('resources')
    if items is None or list(original)==items:return text
    raw=section(text,'SPECS')
    params=re.match(r'  PARAMS +(\d+) +(\d+) *\n',raw)
    rows=list(re.finditer(r'^    (\d+) +(\d+) +(\d+) *\n(    [TF ]+\n)',raw,re.M))
    if (not params or len(rows)!=int(params[1]) or len(rows)!=len(original)
            or int(params[2]) not in (8,9)):
        raise ValueError('Niestandardowa sekcja SPECS. Zachowaj źródłowy układ złóż.')
    end=params.end()
    width=int(params[2])+1
    for row in rows:
        if raw[end:row.start()].strip() or len(row[4].split())!=width:
            raise ValueError('Niestandardowy wpis SPECS. Zachowaj źródłowy układ złóż.')
        end=row.end()
    out=[f'  PARAMS {len(items)} {params[2]}\n']
    used=set()
    seen=set()
    for entry in items:
        i,t,slot=entry['index'],entry['type'],entry.get('slot')
        if type(i)!=int or not 0<=i<p['w']*p['h'] or type(t)!=int or i in used:
            raise ValueError('Nieprawidłowe lub nałożone złoża.')
        used.add(i)
        flags='    '+' '.join(['F']*width)+'\n'
        if slot is not None:
            if type(slot)!=int or not 0<=slot<len(rows) or slot in seen:
                raise ValueError('Niepoprawny numer złoża.')
            seen.add(slot)
            flags=rows[slot][4]
        if t not in (1,2) and (slot is None or entry!=original[slot]):
            raise ValueError('Nieznany typ złoża.')
        y,col=divmod(i,p['w'])
        out.append(f'    {col+(y+1)//2} {y} {t}\n'+flags)
    if any(r['type'] not in (1,2) and r['slot'] not in seen for r in original):
        raise ValueError('Nietypowe punkty SPECS są chronione.')
    return replace_section(text,'SPECS',''.join(out)+raw[end:])


def export_copy(p,png,root):
    import io
    import shutil
    from PIL import Image
    from ground import write_gbi
    from units import patch_units
    path,text,nodes,digest=read_source(p['source'])
    old=load(p['source'])
    if p['stamp']!=digest or old['stamp']!=digest or (old['w'],old['h'])!=(p['w'],p['h']):
        raise ValueError('Źródło misji uległo zmianie. Zaimportuj je ponownie.')
    if len(p['names'])!=len(old['names']) or len(masks(p))!=len(masks(old)) or any(
        len(page)!=p['w']*p['h'] or any(type(n)!=int or not 0<=n<2**30 for n in page)
        for page in masks(p)):
        raise ValueError('Nieprawidłowe obszary.')
    target=root/'Missions'/'__RU'/p['name']
    output=root/'GroundBI'/('ow_'+p['name']+'.gbi')
    if target.exists() or output.exists():
        raise FileExistsError('Nazwa jest zajęta. Wybierz inną nazwę kopii.')
    bg=ground_path(path,text)
    text,nodes=patch_terrain(text,nodes,old,p)
    text=patch_props(text,old,p)
    text=patch_areas(text,old,p)
    text=patch_resources(text,p,old['resources'])
    text=patch_units(text,p)
    # The binary editor appends an empty extension which fails on text-only reload.
    text=text.replace('\n  50\n  253\nEND_OF_SEXTRA','\nEND_OF_SEXTRA')
    repaint=p.get('replaceGround') or (bg and (not p.get('applyNative') or
             p.get('opacity',100)!=100 or p.get('alignment')!='ow' or any(p.get('paint',[]))))
    output_data=None
    if repaint and not p.get('keepReference'):
        with Image.open(io.BytesIO(png),formats=['PNG']) as image:
            if image.size!=(((28*p['w']+167)//56)*56,((18*p['h']+239)//48)*48):
                raise ValueError('Obraz nie pasuje do wymiarów mapy.')
            buf=io.BytesIO()
            partial=bg and p.get('applyNative') and not p.get('replaceGround') and p.get('opacity',100)==100 and p.get('alignment')=='ow'
            mask=image.getchannel('A') if partial and 'A' in image.getbands() else None
            write_gbi(buf,image.convert('RGB'),bg.read_bytes() if bg else None,mask,
                      project=p,nodes=nodes,source=old)
            output_data=buf.getbuffer()
    elif bg and not p.get('keepReference') and any(
            water!=old['water'][i] or water and p['level'][i]!=old['level'][i]
            for i,water in enumerate(p.get('water',old['water']))):
        buf=io.BytesIO()
        write_gbi(buf,Image.new('RGB',(1,1)),bg.read_bytes(),Image.new('L',(1,1)),
                  project=p,nodes=nodes,source=old)
        output_data=buf.getbuffer()
    elif bg and bg.parent.parent not in (ROOT,ROOT.parents[1]):
        output_data=bg.read_bytes()
    if output_data is not None:
        text,hits=re.subn(r'^  MAP_GBI +.+','  MAP_GBI '+output.name,text,count=1,flags=re.M)
        if not hits:raise ValueError('Brak wpisu MAP_GBI.')
    # Never carry stale compiled state over to a newly edited mission.
    files=[f for f in path.iterdir() if f.is_file() and not f.is_symlink() and
           not f.name.lower().startswith('output') and f.name.lower()!='map.txt' and
           (f.suffix.lower() in ('.txt','.src','.lua','.dat','.rtf','.tga','.wri','.wav','.ini')
            or f.name.lower()=='sectors.bin')]
    target.mkdir(parents=True)
    for f in files:
        shutil.copyfile(f,target/f.name)
    if nodes:(target/'nodes.bin').write_bytes(nodes)
    if output_data is not None:
        output.parent.mkdir(exist_ok=True)
        with output.open('xb') as f:f.write(output_data)
    (target/'map.txt').write_bytes(text.replace('\n','\r\n').encode('latin1'))
    return str(target)
