# SmartRoad AI Phase 10 — Inspection summary cards

This cumulative patch is based on SmartRoadAI_Phase10_Camera_3Minute_Timeout.zip and retains the previous camera, GPS, and video warning functionality. It assumes the original Phase 10 setup is installed. No dependencies, environment files, database schemas, model weights or media are replaced.

## Install (Windows / VS Code)
1. Stop both backend and frontend with Ctrl+C; keep Docker running.
2. Back up locally modified source files. Extract this archive and merge the contents of its smartroad-ai directory into D:\SmartRoadAI_Phase5_Trained_Model\smartroad-ai. Allow replacement of the corresponding source files.
3. Restart the backend in the backend directory, with .venv activated and DATABASE_URL and SMARTROAD_JWT_SECRET configured, using `python -m uvicorn main:app --reload`.
4. Restart the frontend in the frontend directory with `npm run dev`. Refresh http://localhost:5173.
5. Run a fresh scan. In Image Scan, select Depth Anything V2 before inspection to see depth values. Live camera results also appear in Driver Safety.

## What the cards mean
- Image/camera pothole count = pothole masks in that image or sampled frame. The note gives all damage detections, including cracks.
- Video count = maximum simultaneously detected potholes in any processed frame. It is not a count of unique physical potholes along the road. The backend calculates average confidence over all damage observations, including repeat sightings across frames. Highest severity is the maximum coverage-based label. Existing representative class rows remain clearly labeled.
- Confidence = model score, averaged for multiple observations. Not measured probability of correctness.
- Relative inverse depth = normalized median of the detection bounding-box crop, not physical pothole depth. Multiple scores are summarized as a range; exact scores are listed per detection. Missing values show N/A. Video does not run depth analysis.
- Highest severity is a coverage-based proxy, not a physical depth or certified safety rating.
- Camera cards describe the latest completed sample, possibly delayed. The 180-second request timeout and existing stale-warning filter are unchanged. Test while parked.

## Tests
From backend: `python -m unittest test_inspection_summary test_video_alerts` (8 tests passed).
From frontend: `node --test tests/*.test.mjs` (16 tests passed).
Python compilation and JSX syntax parsing passed. Actual browser layout, production build, video inference, webcam operation and audio require local validation; no full dependency install was performed here.
