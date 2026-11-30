# Camera preview and inference timeout fix

Supersedes the earlier combined camera/video warning upgrade. Merge the smartroad-ai folder with the existing Phase 10 project after backing up any edits and stopping both servers. No new dependencies or database changes. Keep Docker running. Restart backend and frontend with existing Phase 10 startup commands.

AI Scan > Live Camera, or Driver Safety: first select Preview camera only, allow browser/Windows webcam permissions, and verify the raw preview while stationary. Stop camera, then select Start camera + AI, leaving lane and depth options unchecked for initial testing. The raw preview stays active if inference times out or returns an error while the stream is still available. Camera warnings stop in that case. Stop the camera before retrying. A timed-out HTTP request may still be running in FastAPI; avoid repeated retries until the backend finishes or is restarted. The timeout is 180 seconds (3 minutes), but the warning freshness limit remains 4 seconds. No warning is not an all-clear.

Live samples now use a 416-pixel YOLO inference size (a speed/accuracy tradeoff; small or distant hazards may be missed). Image/video analysis and saved-camera-frame settings remain unchanged. Backend logs report receipt, lock wait and YOLO completion time for live samples. If the preview works but AI does not, test a static image and inspect FastAPI logs. If preview-only is blank, check Windows camera app and browser permissions, and close other apps using the camera. Optional depth estimation can be slow or download weights. Do not use this prototype as a driving safety system.

Python compilation and JSX syntax parsing passed. Existing 15 camera/video warning policy tests passed; real webcam, inference, and browser build/playback were not tested here. The underlying local slowdown is not yet diagnosed.

Three-minute revision: only the frontend camera request timeout and its message were changed. Existing freshness filtering remains in place. Real camera inference has not been tested with this revision.
