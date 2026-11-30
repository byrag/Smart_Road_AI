"""Experimental timestamped alerts for annotated, constant-FPS video playback."""
import math

MIN_CONFIDENCE = 0.60
COOLDOWN_SECONDS = 6.0
KINDS = {'pothole': 'pothole', 'd40': 'pothole', 'd00': 'crack',
         'd10': 'crack', 'd20': 'crack', 'longitudinal crack': 'crack',
         'transverse crack': 'crack', 'alligator crack': 'crack'}

class VideoAlerts:
    def __init__(self):
        self.previous = set()
        self.announced = set()
        self.last_alert = -math.inf
        self.events = []

    def observe(self, seconds, detections):
        """Confirm on adjacent frames; use class fallback if a track ID is absent."""
        current = {}
        for d in detections:
            kind = KINDS.get(str(d.get('type', '')).strip().lower())
            confidence = d.get('confidence', 0)
            if not kind or not math.isfinite(confidence) or not MIN_CONFIDENCE <= confidence <= 1:
                continue
            track = d.get('track_id')
            key = (kind, track)  # untracked detections grouped by class
            current[key] = max(current.get(key, 0), confidence)
        confirmed = (current.keys() & self.previous) - self.announced
        self.previous = set(current)
        if not confirmed or seconds - self.last_alert < COOLDOWN_SECONDS:
            return
        kinds = {key[0] for key in confirmed}
        message = ('Possible multiple road hazards detected in video.' if len(confirmed) > 1 else
                   'Possible pothole detected in video.' if 'pothole' in kinds else
                   'Possible road crack detected in video.')
        self.events.append({'time_seconds': round(seconds, 3), 'message': message,
                            'confidence': max(current[k] for k in confirmed), 'count': len(confirmed)})
        self.announced.update(confirmed)
        self.last_alert = seconds
