# SmartRoad AI — combined camera and video warning upgrade

Compatible with the uploaded Phase 10 project. Includes the previous live camera warning patch. Back up any local edits before merging. Stop the frontend and backend, leave Docker running. Extract the archive and merge its `smartroad-ai` folder into the existing project folder. Replace matching files. No package.json, requirements.txt, database, uploaded media or model weights are included. Existing dependency fixes are preserved.

## Run

In the original backend PowerShell terminal (virtual environment active, DATABASE_URL and SMARTROAD_JWT_SECRET still set):

    python -m uvicorn main:app --reload

In the frontend terminal:

    npm run dev

Open AI Scan > Video Scan as Driver, Authority or Admin. Select a road video (up to 60 seconds / 100 MB), then Analyze road video. Once processing finishes, test audio, enable automatic video warnings, and press Play. The warning timeline lists the scheduled events. Spoken warnings are synchronized to the processed constant-frame-rate annotated video in the browser. They are NOT embedded in the downloadable MP4 and do not play during upload/processing. Analyze previous videos again to generate their warning timeline. GPS is not required.

## Policy

60% confidence, two adjacent frames with matching class and ByteTrack ID when available, minimum six video seconds between scheduled warnings. A track/class key is announced at most once per video analysis. Detections without IDs are grouped by class, not unique physical hazards. Short-lived detections during cooldown may be omitted. Visual alerts appear as timestamps are crossed; speech does not queue stale events and may be dropped when another warning is speaking. Seeking skips intervening alerts; rewind and play to hear them again. Pausing or leaving the result stops its speech. Browser speech support and permissions vary. Experimental review only, not a certified driving aid.

## Checks

    cd backend
    python -m unittest test_video_alerts -v

    cd ../frontend
    node --test tests/*.test.mjs

Five backend policy tests and ten frontend unit tests (including six existing camera tests) passed during packaging. Python compilation and JSX syntax parsing passed. Full inference, frontend production build and real browser speech/playback were not tested in the packaging environment.
