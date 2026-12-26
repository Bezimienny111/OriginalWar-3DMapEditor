"""Local data-source selection. No paths are stored in shared projects."""
import json
import os
from pathlib import Path
import catalog
import native

SETTINGS=catalog.HERE/'.local/source.json'
AUTO=catalog.ROOT
active=None
revision=0


def is_game(path):
    return (path/'Data1.owp').is_file() and (path/'ow_editor.exe').is_file()


def scan(value):
    root=Path(value.strip().strip('"')).resolve()
    if not value.strip() or not root.is_dir():
        raise ValueError('Wskaż istniejący katalog gry lub moda.')
    game=is_game(root)
    choices=[]
    def add(path,label):
        if catalog.has_data(path):
            template=(path/'Missions/__RU/01/map.txt').is_file()
            choices.append(dict(path=str(path),label=label+(' · GameInit + mapa 01' if template else ' · GameInit')))
    if game:
        choices.append(dict(path=str(root),label='Original War · standardowa mapa terenu'))
        mods=root/'Mods'
        if mods.is_dir():
            for child in sorted(mods.iterdir()):
                if child.is_dir() and child.resolve().parent==mods.resolve():add(child,child.name)
    else:
        add(root,root.name)
    if not choices:
        raise ValueError('Brak plików Data/GameInit. Wskaż główny katalog gry lub moda z plikami '+', '.join(catalog.FILES)+'.')
    return choices


def select(value,persist=True):
    global active,revision
    root=Path(scan(value)[0]['path']) if value else None
    game=root and is_game(root)
    mod=bool(root and not game)
    previous=(catalog.ROOT,catalog.CONNECTED)
    try:
        catalog.ROOT=root or AUTO
        catalog.CONNECTED=mod
        catalog.catalog.cache_clear()
        if mod:
            data=catalog.catalog()
            if not data['buildings'] or 9 not in data['props']:
                raise ValueError('Nieobsługiwane definicje GameInit.')
        if persist:
            SETTINGS.parent.mkdir(exist_ok=True)
            temp=SETTINGS.with_suffix('.tmp')
            temp.write_text(json.dumps(str(root) if root else ''),'utf8')
            temp.replace(SETTINGS)
    except Exception:
        catalog.ROOT,catalog.CONNECTED=previous
        catalog.catalog.cache_clear()
        raise
    native.ROOT=catalog.ROOT
    active=root
    revision+=1
    return info()


def info():
    mod=catalog.CONNECTED
    return dict(mod=active.name if mod else '',path=str(active or ''),revision=revision,
                game=bool(active and not mod),template=bool(mod and (active/'Missions/__RU/01/map.txt').is_file()))


def restore():
    default=str(AUTO) if catalog.has_data(AUTO) else ''
    try:
        value=json.loads(SETTINGS.read_text('utf8')) if SETTINGS.exists() and not os.getenv('OW_MOD_ROOT') else default
        select(value,False)
    except (OSError,ValueError,TypeError,AttributeError,IndexError):
        select('',False)


def pick():
    import subprocess
    import sys
    script="""import tkinter as tk,sys
from tkinter.filedialog import askdirectory
root=tk.Tk()
root.withdraw()
root.attributes('-topmost',True)
folder=askdirectory(title='Original War / Mod',mustexist=True,parent=root)
sys.stdout.buffer.write(folder.encode('utf8'))
"""
    result=subprocess.run([sys.executable,'-c',script],capture_output=True)
    if result.returncode:raise ValueError('Okno wyboru jest niedostępne. Wpisz ścieżkę ręcznie.')
    return result.stdout.decode('utf8')
