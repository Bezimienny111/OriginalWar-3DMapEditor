import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import studio


class ArchiveTest(unittest.TestCase):
    def test_history_is_bounded_and_separate_from_library(self):
        with TemporaryDirectory() as folder, patch.object(studio,'ARCHIVE',Path(folder)/'archive.sqlite3'):
            stamp=json.dumps(dict(name='Dolina',cells=[])).encode()
            key=studio.archive('patches',body=stamp)
            for i in range(23):
                body=json.dumps(dict(name='Wzgórza',version=1,level=[i])).encode()
                studio.archive('versions',body=body)
            rows=json.loads(studio.archive('versions'))
            self.assertEqual(len(rows),20)
            self.assertEqual(studio.archive('versions',rows[0][0]),body)
            self.assertEqual(studio.archive('patches',key),stamp)
            with self.assertRaises(ValueError):
                studio.archive('versions',key)
            with self.assertRaises(ValueError):
                studio.archive('versions',body=b'{}')
