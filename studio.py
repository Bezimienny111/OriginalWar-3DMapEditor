import json
import secrets
import sqlite3
import time
import zlib
from contextlib import closing
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit, parse_qs
import native, ground, struct

from ow import export
import profiles
from threading import RLock

profiles.restore()
LOCK=RLock()

HERE = Path(__file__).resolve().parent
TOKEN = secrets.token_urlsafe(24)
ASSETS = {'index.html': 'text/html', 'studio.css': 'text/css',
          'art.js': 'text/javascript', 'workshop.js': 'text/javascript',
          'planner.js': 'text/javascript', 'planning.js': 'text/javascript', 'entities.js': 'text/javascript', 'landscape.js': 'text/javascript',
          'terrain.js': 'text/javascript', 'materials.js': 'text/javascript',
          'editor.js': 'text/javascript', 'scene.js': 'text/javascript'}


ARCHIVE = HERE/'.local'/'studio.sqlite3'


def archive(kind, entry=None, body=None):
    if kind not in ('versions','patches'):
        raise ValueError('Nieznany zbiór.')
    ARCHIVE.parent.mkdir(exist_ok=True)
    with closing(sqlite3.connect(ARCHIVE)) as db, db:
        db.execute('CREATE TABLE IF NOT EXISTS items (id INTEGER PRIMARY KEY, kind TEXT, name TEXT, created INTEGER, data BLOB)')
        if body is not None:
            payload = json.loads(body)
            if not isinstance(payload,dict) or not isinstance(payload.get('name'),str):
                raise ValueError('Niepoprawna nazwa.')
            if kind=='versions' and payload.get('version')!=1:
                raise ValueError('Niepoprawny projekt.')
            if kind=='patches' and not isinstance(payload.get('cells'),list):
                raise ValueError('Niepoprawny fragment.')
            row=db.execute('INSERT INTO items(kind,name,created,data) VALUES(?,?,?,?)',
                           (kind,payload['name'][:48],int(time.time()),zlib.compress(body,2)))
            if kind=='versions':
                db.execute("DELETE FROM items WHERE id IN (SELECT id FROM items WHERE kind='versions' ORDER BY id DESC LIMIT -1 OFFSET 20)")
            return str(row.lastrowid).encode()
        if entry is not None:
            row=db.execute('SELECT data FROM items WHERE kind=? AND id=?',(kind,int(entry))).fetchone()
            if not row:
                raise ValueError('Nie znaleziono zapisu.')
            return zlib.decompress(row[0])
        return json.dumps(db.execute('SELECT id,name,created FROM items WHERE kind=? ORDER BY id DESC',(kind,)).fetchall()).encode()


class Studio(BaseHTTPRequestHandler):
    def reply(self, body, mime='text/plain', status=200):
        self.send_response(status)
        self.send_header('Content-Type', mime+'; charset=utf-8')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Security-Policy', "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'")
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        with LOCK:self.get_request_data()

    def get_request_data(self):
        path = urlsplit(self.path).path[1:] or 'index.html'
        if path in ('catalog','import','ground','versions','patches'):
            if self.headers.get('X-Studio') != TOKEN or self.headers.get('Host')!=f'127.0.0.1:{self.server.server_port}':
                return self.send_error(403)
            try:
                if path in ('versions','patches'):
                    key=parse_qs(urlsplit(self.path).query).get('key',[None])[0]
                    return self.reply(archive(path,key),'application/json')
                if path=='catalog':
                    obj=dict(**native.catalog(),missions=list(native.missions()) if profiles.info()['mod'] else [],**profiles.info())
                else:
                    if not profiles.info()['mod']:raise ValueError('Wskaż katalog moda w ustawieniach.')
                    key=parse_qs(urlsplit(self.path).query)['key'][0]
                    if path=='ground':
                        folder,text,_,_=native.read_source(key)
                        bg=native.ground_path(folder,text)
                        if not bg:raise ValueError('Nie znaleziono pliku GBI.')
                        return self.reply(ground.decode(bg.read_bytes()),'image/png')
                    obj=native.load(key)
                return self.reply(json.dumps(obj).encode(),'application/json')
            except (ValueError, KeyError, TypeError, IndexError, OSError, struct.error, sqlite3.Error, zlib.error, OverflowError) as exc:
                return self.reply(str(exc).encode(), status=400)
        if path not in ASSETS:
            return self.send_error(404)
        self.reply((HERE/path).read_bytes(), ASSETS[path])

    def do_POST(self):
        with LOCK:self.post_request_data()

    def post_request_data(self):
        origin = f'http://127.0.0.1:{self.server.server_port}'
        if (self.path not in ('/export','/versions','/patches','/profiles') or self.headers.get('Origin') != origin
                or self.headers.get('X-Studio') != TOKEN):
            return self.send_error(403)
        try:
            length = int(self.headers['Content-Length'])
            if self.path=='/profiles':
                if not 0<length<8192:raise ValueError('Nieprawidłowa ścieżka.')
                req=json.loads(self.rfile.read(length))
                action=req['action']
                if action=='pick':response=profiles.pick()
                elif action=='scan':response=profiles.scan(req['path'])
                elif action=='select':response=profiles.select(req['path'])
                else:raise ValueError('Nieznana operacja.')
                return self.reply(json.dumps(response).encode(),'application/json')
            if self.path!='/export':
                if not 0 < length <= 85000000:
                    raise ValueError('Przekroczono limit zapisu.')
                return self.reply(archive(self.path[1:],body=self.rfile.read(length)),'application/json')
            if not profiles.active:raise ValueError('Wybierz folder gry lub moda.')
            if self.headers.get('X-Profile')!=str(profiles.revision):
                raise ValueError('Zmieniono źródło danych. Zapisz projekt i odśwież stronę.')
            split = int(self.headers['X-Project-Length'])
            if not 0 < split <= length <= 64*1024*1024 or split > 16000000:
                raise ValueError('Nieprawidłowa długość danych.')
            project = json.loads(self.rfile.read(split))
            if profiles.info()['game']:
                if project.get('source') or project.get('units'):
                    raise ValueError('Projekt wymaga definicji moda. Wskaż jego katalog.')
                result=export(project,self.rfile.read(length-split),HERE/'exports')
            else:
                result=export(project,self.rfile.read(length-split))
        except (ValueError, KeyError, TypeError, IndexError, OSError, struct.error, sqlite3.Error, zlib.error, OverflowError) as exc:
            self.reply(str(exc).encode(), status=400)
        else:
            self.reply(result.encode())


if __name__ == '__main__':
    with ThreadingHTTPServer(('127.0.0.1', 0), Studio) as server:
        url = f'http://127.0.0.1:{server.server_port}/#{TOKEN}'
        print('OW Map Studio 3D\nPozostaw okno otwarte. Aby zatrzymac, nacisnij Ctrl+C.\n'+url, flush=True)
        webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
