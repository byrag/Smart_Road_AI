"""Streaming video inspection statistics; counts are per-frame, not unique hazards."""
import math


class VideoInspectionSummary:
    def __init__(self):
        self.peak_potholes = 0
        self.observations = 0
        self.confidence_sum = 0.0
        self.confidence_count = 0
        self.highest_severity = None

    def observe(self, detections):
        rank = {'Low': 1, 'Medium': 2, 'High': 3}
        self.peak_potholes = max(self.peak_potholes, sum(
            str(d.get('type', '')).strip().lower() in ('pothole', 'd40') for d in detections))
        for d in detections:
            self.observations += 1
            confidence = d.get('confidence')
            if isinstance(confidence, (int, float)) and math.isfinite(confidence) and 0 <= confidence <= 1:
                self.confidence_count += 1
                self.confidence_sum += confidence
            severity = d.get('severity')
            if rank.get(severity, 0) > rank.get(self.highest_severity, 0):
                self.highest_severity = severity

    def as_dict(self):
        return {
            'peak_potholes': self.peak_potholes,
            'detection_observations': self.observations,
            'average_confidence': self.confidence_sum / self.confidence_count if self.confidence_count else None,
            'highest_severity': self.highest_severity,
        }
