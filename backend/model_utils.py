"""Shared model loading and inference helpers for SmartRoad AI."""
import os
from functools import lru_cache

WEIGHTS=os.path.join(os.path.dirname(__file__), 'best.pt')

def load_model():
    if not os.path.isfile(WEIGHTS): return None
    return _load(os.stat(WEIGHTS).st_mtime_ns)

@lru_cache(maxsize=1)
def _load(version):
    if not os.path.isfile(WEIGHTS):
        return None
    from ultralytics import YOLO
    return YOLO(WEIGHTS)

from threading import RLock
inference_lock=RLock()
