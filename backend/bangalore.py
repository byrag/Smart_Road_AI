"""Read-only API for the seeded Bangalore complaint dataset (see seed_bangalore_dataset.py).

Potholes are rows in the damage table tagged lane='Bangalore dataset' (source='Demo').
Per-ward severity tables are stored in bangalore_wards, created by the seed script.
Severity is SIMULATED: the complaint CSV has no severity, so it was assigned at random.
"""
from fastapi import APIRouter, Depends
from db import connect
from auth import allow

router = APIRouter(prefix='/api/bangalore')
manager = allow('Authority', 'Admin')
TAG = 'Bangalore dataset'
SEVERITIES = ('High', 'Medium', 'Low')
NOTE = 'Complaint counts come from the Bangalore ward dataset. Severity is randomly assigned (simulated).'
CELL = 0.002   # heat grid size in degrees (~200 m)

def seeded_wards(c):
    try: return [dict(r) for r in c.execute('SELECT ward_no,ward_name,constituency,complaints,high,medium,low,lat,lon FROM bangalore_wards ORDER BY complaints DESC,ward_no')]
    except Exception: return None

@router.get('/summary')
def summary(u=Depends(manager)):
    with connect() as c:
        sev = {r['severity']: r['n'] for r in c.execute('SELECT severity,count(*) AS n FROM damage WHERE lane=? GROUP BY severity', (TAG,))}
        st = {r['status']: r['n'] for r in c.execute('SELECT status,count(*) AS n FROM damage WHERE lane=? GROUP BY status', (TAG,))}
    total = sum(sev.values())
    return {'available': total > 0, 'total': total, 'active': total - st.get('Fixed', 0), 'fixed': st.get('Fixed', 0),
            'severity': {k: sev.get(k, 0) for k in SEVERITIES}, 'statuses': st, 'simulated_severity': True, 'note': NOTE}

@router.get('/wards')
def wards(u=Depends(manager)):
    """Severity table: one row per ward with High / Medium / Low / total, plus a centroid for the heat layer."""
    try:
        with connect() as c: rows = seeded_wards(c)
    except Exception: rows = None
    rows = rows or []
    for r in rows: r['total'] = (r['high'] or 0) + (r['medium'] or 0) + (r['low'] or 0)
    totals = {'high': sum(r['high'] or 0 for r in rows), 'medium': sum(r['medium'] or 0 for r in rows), 'low': sum(r['low'] or 0 for r in rows), 'complaints': sum(r['complaints'] or 0 for r in rows)}
    totals['total'] = totals['high'] + totals['medium'] + totals['low']
    return {'available': bool(rows), 'wards': rows, 'totals': totals, 'simulated_severity': True, 'note': NOTE}

@router.get('/potholes')
def potholes(u=Depends(manager)):
    """Compact point list for the Overview map: [id, lat, lon, severity(H/M/L), status]."""
    with connect() as c:
        rows = c.execute('SELECT id,lat,lon,severity,status FROM damage WHERE lane=? ORDER BY id', (TAG,)).fetchall()
    return {'fields': ['id', 'lat', 'lon', 'severity', 'status'], 'rows': [[r['id'], round(r['lat'], 6), round(r['lon'], 6), (r['severity'] or 'L')[0], r['status']] for r in rows], 'simulated_severity': True}

@router.get('/heatmap')
def heatmap(u=Depends(manager)):
    """Open potholes grouped into ~200 m cells, weighted High 3 / Medium 2 / Low 1 (same weights as /api/heatmap)."""
    q = ("SELECT CAST(lat/0.002 AS INTEGER) AS gy,CAST(lon/0.002 AS INTEGER) AS gx,count(*) AS count,"
         "sum(CASE severity WHEN 'High' THEN 3 WHEN 'Medium' THEN 2 ELSE 1 END) AS weight "
         "FROM damage WHERE lane=? AND status!='Fixed' GROUP BY CAST(lat/0.002 AS INTEGER),CAST(lon/0.002 AS INTEGER)")
    with connect() as c: rows = c.execute(q, (TAG,)).fetchall()
    return [{'lat': round(r['gy'] * CELL + CELL / 2, 6), 'lon': round(r['gx'] * CELL + CELL / 2, 6), 'count': r['count'], 'weight': r['weight']} for r in rows]
