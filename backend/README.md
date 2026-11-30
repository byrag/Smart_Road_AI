# SmartRoad AI backend
Run from this folder: `uvicorn main:app --reload`.
Interactive API documentation: http://127.0.0.1:8000/docs
Optional YOLO inference: install `ultralytics` and place trained weights as `best.pt` in this folder. Expected class IDs are configured in `main.py` and must match your dataset.
