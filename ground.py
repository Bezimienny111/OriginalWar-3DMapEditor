"""Read local v1 GroundBI resources (palette blocks and optional RGB PNG)."""
import io
import struct
import numpy as np
from PIL import Image

MARK = struct.pack('<I',1234)
EOF = struct.pack('<IH3s',6666,3,b'EOF')
PNG = b'\x89PNG\r\n\x1a\n'


def decode(data, want_image=True, *, palette_only=False):
    version,sx,sy,nx,ny = struct.unpack_from('<5I',data)
    if (version,sx,sy)!=(1,56,48) or not 1<=nx*ny<=30000:
        raise ValueError('Nieobsługiwana wersja GBI.')
    size = nx*sx,ny*sy
    pos = 532
    water = {}
    chunks = np.zeros((ny,nx,48,56),np.uint8) if want_image else None
    for i in range(nx*ny):
        kind = data[pos]
        pos += 1
        if kind & 127 == 1:
            if want_image:
                chunks[i//nx,i%nx] = np.frombuffer(data,'u1',2688,pos).reshape(48,56)
            pos += 2688
        elif kind & 127 == 4:
            if want_image:
                chunks[i//nx,i%nx].fill(data[pos])
            pos += 2
        else:
            raise ValueError(f'Nieznany blok GBI {kind}.')
        if kind & 128:
            water[i] = data[pos:pos+2688]
            pos += 2688
        if data[pos:pos+4]!=MARK:
            raise ValueError('Uszkodzony blok GBI.')
        pos += 4
    if data[pos:pos+4]!=struct.pack('<I',5678) or not data.endswith(EOF):
        raise ValueError('Brak zakończenia GBI.')
    start = data.find(PNG,pos)
    hd = None
    if start>=pos+4 and struct.unpack_from('<I',data,start-4)[0]==len(data)-start-len(EOF):
        hd = data[start:-len(EOF)]
        tail = data[pos:start-4]
    else:
        tail = data[pos:-len(EOF)]
    if not want_image:
        return size,water,tail,hd
    if hd and not palette_only:
        return hd
    pal = np.frombuffer(data,'<u2',256,20)
    colors = np.column_stack(((pal>>11)*255//31,((pal>>5)&63)*255//63,(pal&31)*255//31))
    indices = chunks.transpose(0,2,1,3).reshape(size[1],size[0])
    image = Image.frombytes('P',size,indices.tobytes())
    image.putpalette(colors.astype('u1').tobytes())
    if palette_only:return image
    buf = io.BytesIO()
    image.save(buf,'PNG',compress_level=2)
    return buf.getvalue()


def write_gbi(stream, rgb, original=None, mask=None, *, project=None, nodes=None, source=None):
    if original:
        size,water,tail,hd = decode(original,False)
        rgb = rgb.crop((0,0,*size))
    else:
        water,tail,hd = {},struct.pack('<II',5678,0),None
    w,h = rgb.size
    if w%56 or h%48:
        raise ValueError('Błędny rozmiar obrazu GBI.')
    previous=water
    if project:
        water=water_blocks(rgb.size,water,project,nodes,source)
    if mask is not None:
        # Keep every untouched palette index and the entire source palette.
        original_image=decode(original,palette_only=True)
        mask=mask.crop((0,0,w,h))
        box=mask.getbbox()
        if not box and previous==water:
            stream.write(original)
            return
        if box:
            patch=rgb.crop(box).quantize(palette=original_image,dither=Image.Dither.NONE)
            original_image.paste(patch,box,mask.crop(box))
        indices=np.asarray(original_image)
        stream.write(original[:532])
    else:
        indexed=rgb.quantize(255,method=Image.Quantize.MEDIANCUT,dither=Image.Dither.NONE)
        pal=np.asarray(indexed.getpalette(),dtype=np.uint16).reshape(-1,3)
        colors=np.zeros(256,dtype='<u2')
        colors[1:1+len(pal)]=(pal[:,0]>>3<<11)|(pal[:,1]>>2<<5)|(pal[:,2]>>3)
        stream.write(struct.pack('<5I',1,56,48,w//56,h//48))
        stream.write(colors.tobytes())
        indices=np.asarray(indexed)+1
    tiles=indices.reshape(h//48,48,w//56,56).swapaxes(1,2)
    for y,line in enumerate(tiles):
        for x,tile in enumerate(line):
            block = water.get(y*(w//56)+x,b'')
            stream.write((b'\x81' if block else b'\x01')+tile.tobytes()+block+MARK)
    stream.write(tail)
    if hd and mask is not None and not box:
        stream.write(struct.pack('<I',len(hd)))
        stream.write(hd)
    elif hd or (project and project.get('hd') and not original):
        buf = io.BytesIO()
        if not hd:
            rgb.save(buf,'PNG',compress_level=2)
        else:
            with Image.open(io.BytesIO(hd)) as src:
                if mask is not None:
                    result=src.convert('RGB')
                    result.paste(rgb,(0,0),mask)
                else:
                    result=rgb.crop((0,0,*src.size))
                result.save(buf,'PNG',compress_level=2)
        stream.write(struct.pack('<I',buf.tell()))
        stream.write(buf.getbuffer())
    stream.write(EOF)

def water_blocks(size,blocks,project,nodes,original):
    """Project changed water hexes on the same staggered grid as the GBI render."""
    from PIL import ImageDraw
    from native import layout
    surface=project.get('water',[])
    if not surface:return blocks
    w,h=project['w'],project['h']
    before=original['water'] if original else [0]*len(surface)
    changed=[i for i,z in enumerate(surface) if z!=before[i] or
             z and original and original['level'][i]!=project['level'][i]]
    if not changed:return blocks
    grid=layout(w,h)
    layer=Image.new('L',size)
    columns=size[0]//56
    for i,block in blocks.items():
        layer.paste(Image.frombytes('L',(56,48),block),((i%columns)*56,(i//columns)*48))
    draw=ImageDraw.Draw(layer)
    offsets=[(0,12),(14,6),(14,-6),(0,-12),(-14,-6),(-14,6)]
    if original:
        old=original['native']['heights']
        for i in changed:
            if not before[i]:continue
            row,col=divmod(i,w)
            x,y=56+28*col+14*(row%2),84+18*row
            ring=old[7*i+1:7*i+7] if old else [2*original['level'][i]]*6
            draw.polygon([(x+a,y+b-z) for (a,b),z in zip(offsets,ring)],fill=0)
    for i in changed:
        if not surface[i]:continue
        row,col=divmod(i,w)
        x,y=56+28*col+14*(row%2),84+18*row
        heights=[nodes[18+8*k] for k in grid[i]] if nodes else [2*project['level'][i]]*7
        ring=[(x+a,y+b-z) for (a,b),z in zip(offsets,heights[1:])]
        depth=max(0,min(127,2*surface[i]-heights[0]))
        draw.polygon(ring,fill=128+depth)
    tiles=np.asarray(layer).reshape(size[1]//48,48,columns,56).swapaxes(1,2)
    return {y*columns+x:tile.tobytes() for y,line in enumerate(tiles)
            for x,tile in enumerate(line) if tile.any()}
