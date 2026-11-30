# SmartRoad AI — Phase 10

Phase 10 extends the supplied Phase 9 source, retaining the original `backend/best.pt`, training and evaluation outputs, image/live/video segmentation, location confirmation, observation history, road map, exports and rule-based maintenance risk assessment. All 17 requested functions have implementation paths; this is an integration prototype, not a production or certified road-safety system.

## Quick start on Windows (PowerShell)

Prerequisites: Python 3.11 (recommended), Node.js 20 or 22, Docker Desktop running Linux containers, and internet for installing dependencies, maps, routing, weather and the optional depth model. Extract this ZIP into a **new folder** rather than replacing the working Phase 9 folder. Keep a backup of any existing database and upload images.

### 1. Database

From `smartroad-ai`:

```powershell
docker compose up -d
docker compose ps
```

The bundled Compose configuration runs PostgreSQL 16 with PostGIS, bound to the local machine. Wait until the database reports healthy before running the migration. The local development credentials are `smartroad` / `smartroad`, database `smartroad`, port 5432. If using a different PostgreSQL server, enable the PostGIS extension and change `DATABASE_URL` accordingly. Do not expose these development credentials publicly.

### 2. Backend

Open a PowerShell terminal from `smartroad-ai`:

```powershell
cd backend
py -3.11 -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
$env:DATABASE_URL = 'postgresql+psycopg://smartroad:smartroad@localhost:5432/smartroad'
$env:SMARTROAD_JWT_SECRET = ( .\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_urlsafe(48))" )
.\.venv\Scripts\python.exe -m alembic upgrade head
.\.venv\Scripts\python.exe create_admin.py
.\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000
```

Keep the secret stable across restarts if you want existing sessions to remain valid (store securely, not in source control). If the terminal closes, set both environment variables again. The first launch may take time to install PyTorch and other dependencies. The original `best.pt` is already included; there is no need to retrain. Swagger UI: http://127.0.0.1:8000/docs. Use the bearer token from `/api/auth/login` in Swagger's Authorize dialog. No default administrator password is shipped.

### 3. Import existing Phase 9 records (optional but recommended if you have data)

**The uploaded archive did not contain `smartroad.db` or any saved uploads.** No actual historical database could be imported during development. If you have an existing Phase 9 installation, shut it down and back up its `backend/smartroad.db` and `backend/uploads` first. After `alembic upgrade head`, before adding new damage records, run this in the configured backend terminal:

```powershell
.\.venv\Scripts\python.exe migrate_sqlite.py 'C:\path\to\old\smartroad-ai\backend\smartroad.db'
```

Copy your old upload files into the new `backend/uploads` directory. The migration inserts damage, reports and observations transactionally, preserves primary keys, and resets PostgreSQL sequences. It refuses a nonempty target. It does not link anonymous legacy reports to new user accounts; these remain visible to authority/admin. Old Assigned/In Progress records lacking repair evidence remain in their imported status; an Admin can explicitly reconcile them to Verified using Maintenance, then assign a repair and collect evidence. Already Fixed legacy records retain their status. The migration must be tested against a backup of your real DB before replacing any original data.

### 4. Frontend

Open a second terminal from `smartroad-ai`:

```powershell
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. If Vite chooses another port, adjust `SMARTROAD_CORS` in the backend and restart it. Browser GPS/camera requires localhost or HTTPS and explicit user permission. For a different backend address, set `VITE_API_URL` before launching Vite. Default is http://127.0.0.1:8000.

## Roles and workflow

- Driver: register, sign in, GPS monitoring, optional voice warnings, route hazard corridor, weather, AI image/video/live scans (no persistence of damage locations by driver).
- Citizen: register, sign in, upload a photo, confirm damage coordinates, track own complaint status and view own report photographs.
- Authority: review complaints, verify damage, assign a named repair team, upload before and after photos, approve completed repair or request rework; also use Phase 9 dashboards, AI scans and geographical analytics.
- Admin: all authority capabilities, own citizen reports, and account role administration. To create an authority account, have the user register as Driver/Citizen, then sign in as Admin and change their role under Users. They should sign out and sign back in to refresh the navigation. The backend reads roles from the database on each protected request.

Repair stages: Reported → Verified → Assigned → In Progress (before photo) → Awaiting Verification (after photo) → Fixed (authority approves). Rework returns to In Progress. All mutations are guarded in the backend; there is no arbitrary status-change endpoint. A team is recorded as a named assignment, not a separate worker-login role. Uploads are authenticated and checked for ownership (authority/admin can review all). Citizen report status tracks the deduplicated damage record, so multiple complaints about one location share the repair lifecycle.

## Mandatory implementation checklist

| # | Function | Implementation |
|---|---|---|
| 1 | Driver safety portal | React Driver Safety tab |
| 2 | Nearby hazards | browser watchPosition; PostGIS ST_DWithin/ST_Distance |
| 3 | Voice warnings | SpeechSynthesis, explicit opt-in, 60s per-record cooldown, GPS accuracy guard, verified records only |
| 4 | Route alerts | OSRM route GeoJSON + PostGIS 40m corridor by default; list/map alerts (not turn-by-turn navigation) |
| 5 | JWT authentication | PyJWT HS256, one-hour expiry, PBKDF2 salted password hashes |
| 6 | Role-based access | FastAPI dependencies, Admin-managed roles |
| 7 | Citizen portal | authenticated image uploads and confirmed GPS/map coordinates |
| 8 | Complaint status | per-user report history in PostgreSQL |
| 9 | Authority assignments | named team, notes and timestamp |
| 10 | Before/after photos | image validation, authenticated evidence storage |
| 11 | Repair verification | strict transitions, reviewer ID and timestamp, rework |
| 12 | Heatmap | PostGIS spatial grouping + Leaflet.heat; excludes demo/fixed records |
| 13 | Weather | Open-Meteo current conditions in driver and authority pages |
| 14 | Video tracking | separate YOLO instance per uploaded video, ByteTrack persistent IDs |
| 15 | Lane detection | optional OpenCV Canny + Hough line segments for images/live/video |
| 16 | Relative depth | optional Depth Anything V2 Small via Transformers for image/live camera; frame-relative inverse-depth heatmap and per-detection scores |
| 17 | PostgreSQL migration | SQLAlchemy, Alembic, GeoAlchemy2 geography type, GiST index, SQLite import script |

## Driver and AI limitations

Configure the system while stationary. This is not a collision-avoidance or autonomous-driving system. Nearby distance is GPS straight-line distance to a recorded hazard, not camera-estimated range or safe stopping distance. Route alerts are corridor proximity, not verified same-lane or same-direction hazards. Route checks are manual snapshots. There is no audio turn-by-turn routing. GPS uncertainty, missing reports, road changes and model errors may result in missed/false warnings. Demo locations are excluded from driver alerts. No warning is not a guarantee of safety.

Enable lane/depth checkboxes before scanning. Hough lines can respond to cracks, shadows and other edges. Depth Anything requires a model download on first use and may be slow on CPU. It estimates relative inverse depth, not actual pothole depth or distance in centimeters/meters. Per-frame normalization prevents valid cross-frame score comparisons. Video analysis retains the original 60s/100MB limits; ByteTrack IDs may switch or fragment and are not a true unique pothole count. Live camera uses individual sampled frames, not persistent tracking. The original AI severity is still an image coverage heuristic, and maintenance risk remains rule-based, not a trained prediction. No automatic physical repair verification is claimed; human review of photos is required.

External services: OpenStreetMap tiles, optional Nominatim address lookup, public OSRM endpoint (`OSRM_URL` override for self-hosted routing), Open-Meteo, Hugging Face depth model. Network access and service availability are required. Review usage policies and privacy before real deployment. GPS coordinates are sent to routing/weather services when requested. For production add TLS, rate limits, logging/audit review, retention and deletion policies, backups, deployment configuration, and dependency/security review.

## Validation and troubleshooting

Verified in the development container:
- Python compile checks and JSX syntax parsing (both source files).
- `python test_phase10.py` passes using a disposable SQLite DB: registration/login, role guards, authenticated photo access and complaint ownership, nearby hazards, heatmap, complete repair workflow including rework, retained dashboard APIs, mocked weather response and blank-frame Hough test.
- The original weight file is preserved byte-for-byte.

Not verified end-to-end here: actual PostgreSQL/PostGIS/Alembic startup and migration, real OSRM/Open-Meteo responses, production frontend npm build/browser interactions, browser GPS and voice, YOLO/ByteTrack/Depth Anything inference. PostgreSQL, some Python ML packages and the npm dependency cache were unavailable in the development environment. Run the above steps and check these functions on your machine. The application is not production-ready.

Optional SQLite-only development mode (not the final geospatial database): set `DATABASE_URL=sqlite:///phase10_dev.db` and `SMARTROAD_ALLOW_SQLITE=1` along with the JWT secret, then create an admin and run the backend. Route corridor alerts intentionally return 503 in this mode. Do not use SQLite mode to validate the PostGIS requirement. Run `python test_phase10.py` for an isolated smoke test; it does not touch your configured PostgreSQL database.
