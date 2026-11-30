"""Import Phase 9 data into an empty Phase 10 PostgreSQL DB, preserving IDs."""
import argparse,sqlite3
from pathlib import Path
from sqlalchemy import text
from db import engine,metadata,POSTGIS
p=argparse.ArgumentParser();p.add_argument('sqlite_file');a=p.parse_args()
if not POSTGIS: raise SystemExit('Set PostgreSQL DATABASE_URL first.')
source=Path(a.sqlite_file).resolve()
if not source.is_file(): raise SystemExit('SQLite file not found.')
with sqlite3.connect(source.as_uri()+'?mode=ro',uri=True) as old, engine.begin() as new:
    old.row_factory=sqlite3.Row
    for name in ('damage','reports','observations'):
        t=metadata.tables[name]
        if new.execute(text(f'SELECT count(*) FROM {name}')).scalar(): raise SystemExit('Target must be empty; import rolled back.')
        exists=old.execute('SELECT name FROM sqlite_master WHERE type=? AND name=?',('table',name)).fetchone()
        if not exists:
            if name=='damage': raise SystemExit('Missing damage table.')
            continue
        rows=[{k:r[k] for k in r.keys() if k in t.c.keys()} for r in old.execute(f'SELECT * FROM {name}')]
        if rows: new.execute(t.insert(),rows)
        new.execute(text(f"SELECT setval(pg_get_serial_sequence('{name}','id'), COALESCE(MAX(id),1), MAX(id) IS NOT NULL) FROM {name}"))
        print(name,len(rows))
print('Import committed. Copy the legacy uploads directory separately; legacy complaints remain authority-visible and unclaimed.')
