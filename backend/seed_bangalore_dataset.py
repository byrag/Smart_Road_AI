"""Load the Bangalore ward complaint dataset into the damage table as simulated potholes.

Run from the backend folder (with your virtualenv active):
    python seed_bangalore_dataset.py --dry-run     # preview only, writes nothing
    python seed_bangalore_dataset.py               # insert
    python seed_bangalore_dataset.py --clear       # remove what this script inserted
    python seed_bangalore_dataset.py --replace     # clear, then insert again

It also fills the bangalore_wards table: one row per ward with High / Medium / Low / total counts,
which the Geospatial Analytics page and /api/bangalore/wards use.

Every complaint in heatmap.csv becomes one pothole placed at a random point inside its ward boundary.
Severity is assigned at random (the CSV has none), so it is SIMULATED. Rows are stored with
source='Demo' (your driver alerts, heatmap, nearby and route queries already ignore Demo records)
and lane='Bangalore dataset' (the tag this script uses to find its own rows).
"""
import argparse, csv, json, random, sys, time
from pathlib import Path
from db import connect, init_dev

TAG = 'Bangalore dataset'
SEVERITIES = ('High', 'Medium', 'Low')
DEFAULT_DATA = Path(__file__).resolve().parent.parent / 'frontend' / 'public' / 'data'

def in_polygon(lon, lat, rings):
    inside = False
    for ring in rings:
        j = len(ring) - 1
        for i in range(len(ring)):
            xi, yi = ring[i][0], ring[i][1]; xj, yj = ring[j][0], ring[j][1]
            if (yi > lat) != (yj > lat) and lon < (xj - xi) * (lat - yi) / (yj - yi) + xi: inside = not inside
            j = i
    return inside

def parts(geometry):
    polys = [geometry['coordinates']] if geometry['type'] == 'Polygon' else geometry['coordinates']
    out = []
    for rings in polys:
        xs = [p[0] for p in rings[0]]; ys = [p[1] for p in rings[0]]
        x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
        out.append((rings, x0, x1, y0, y1, (x1 - x0) * (y1 - y0)))
    return out

def random_point(geometry, rnd):
    ps = parts(geometry); pick = rnd.random() * sum(p[5] for p in ps); part = ps[0]
    for p in ps:
        if pick <= p[5]: part = p; break
        pick -= p[5]
    rings, x0, x1, y0, y1, _ = part
    for _ in range(60):
        lon = x0 + rnd.random() * (x1 - x0); lat = y0 + rnd.random() * (y1 - y0)
        if in_polygon(lon, lat, rings): return lat, lon
    return (y0 + y1) / 2, (x0 + x1) / 2

def load(data_dir):
    with open(data_dir / 'heatmap.csv', newline='', encoding='utf-8-sig') as f:
        counts = {int(r['Ward #']): (r['Ward Name'], int(r['Complaints']), r.get('Constituency', '')) for r in csv.DictReader(f)}
    geo = json.loads((data_dir / 'BBMP_oldWards.geojson').read_text(encoding='utf-8'))
    wards = {}
    for ft in geo['features']:
        n = int(float(ft['properties']['WARD_NO']))
        if n in counts and ft['geometry']['type'] in ('Polygon', 'MultiPolygon'): wards[n] = (ft['geometry'], ft['properties'])
    missing = sorted(set(counts) - set(wards))
    if missing: sys.exit(f'Ward boundaries missing for ward numbers {missing[:10]}. Use the historical 198-ward BBMP_oldWards.geojson.')
    return counts, wards

def generate(counts, wards, seed):
    rnd = random.Random(seed); now = time.time(); rows = []
    for n in sorted(counts):
        name, total, _cons = counts[n]
        for _ in range(total):
            lat, lon = random_point(wards[n][0], rnd)
            created = now - rnd.random() * 30 * 86400   # spread over the last 30 days
            rows.append(('Pothole', lat, lon, rnd.choice(SEVERITIES), 0.8, 'Demo', None, 'Reported', 1, created, created, None, TAG, n))
    return rows

def centroid(geometry, props):
    try: return float(props['LAT']), float(props['LON'])
    except (KeyError, TypeError, ValueError): pass
    ps = parts(geometry); x = sum((p[1] + p[2]) / 2 for p in ps) / len(ps); y = sum((p[3] + p[4]) / 2 for p in ps) / len(ps)
    return y, x

WARD_TABLE = ('CREATE TABLE IF NOT EXISTS bangalore_wards(ward_no INTEGER PRIMARY KEY, ward_name TEXT, constituency TEXT, complaints INTEGER, '
              'high INTEGER, medium INTEGER, low INTEGER, lat DOUBLE PRECISION, lon DOUBLE PRECISION)')

def tabulate(counts, wards, rows):
    table = []
    for n in sorted(counts):
        name, total, cons = counts[n]; lat, lon = centroid(*wards[n])
        sev = {s: 0 for s in SEVERITIES}
        for r in rows:
            if r[13] == n: sev[r[3]] += 1
        table.append((n, name, cons, total, sev['High'], sev['Medium'], sev['Low'], lat, lon))
    return table

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--data-dir', type=Path, default=DEFAULT_DATA, help='folder with heatmap.csv and BBMP_oldWards.geojson')
    ap.add_argument('--seed', type=int, default=20260630)
    ap.add_argument('--dry-run', action='store_true'); ap.add_argument('--clear', action='store_true'); ap.add_argument('--replace', action='store_true')
    a = ap.parse_args()
    init_dev()
    with connect() as c:
        existing = c.execute('SELECT count(*) AS n FROM damage WHERE lane=?', (TAG,)).fetchone()['n']
    if a.clear or a.replace:
        if not a.dry_run:
            with connect() as c:
                c.execute('DELETE FROM damage WHERE lane=? AND source=?', (TAG, 'Demo'))
                c.execute(WARD_TABLE); c.execute('DELETE FROM bangalore_wards')
        print(f'{"Would remove" if a.dry_run else "Removed"} {existing} seeded rows.')
        if a.clear: return
    elif existing: sys.exit(f'{existing} seeded rows already exist. Use --replace to reload or --clear to remove them.')
    counts, wards = load(a.data_dir); rows = generate(counts, wards, a.seed); table = tabulate(counts, wards, rows)
    tot = [sum(t[k] for t in table) for k in (4, 5, 6)]
    print(f'{len(rows)} potholes across {len(counts)} wards (simulated severity)')
    print(f'{"Severity":<10}{"Potholes":>9}{"Share":>8}')
    for name, n in zip(SEVERITIES, tot): print(f'{name:<10}{n:>9}{n / len(rows):>8.1%}')
    print(f'{"Total":<10}{sum(tot):>9}')
    print('Top 5 wards (High / Medium / Low): ' + '; '.join(f'{t[1]} {t[4]}/{t[5]}/{t[6]}' for t in sorted(table, key=lambda t: -t[3])[:5]))
    if a.dry_run: print('Dry run: nothing written.'); return
    with connect() as c:
        c.execute(WARD_TABLE)
        for r in rows:
            c.execute('INSERT INTO damage(type,lat,lon,severity,confidence,source,image,status,count,created,updated,depth,lane) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)', r[:13])
        for t in table:
            c.execute('INSERT INTO bangalore_wards(ward_no,ward_name,constituency,complaints,high,medium,low,lat,lon) VALUES(?,?,?,?,?,?,?,?,?)', t)
    print('Done. Refresh the Overview in the app.')

if __name__ == '__main__': main()
