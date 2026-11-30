# SmartRoad AI – Phase 3: segmentation integration
Existing React dashboard, map, reports, maintenance, CSV and SQLite retained.

## Training first (Google Colab)
1. Open dataset_tools/SmartRoad_Colab_Segmentation.ipynb in Colab and select a GPU runtime.
2. Download the Pothole_Segmentation_YOLOv8 input from https://www.kaggle.com/code/farzadnekouei/pothole-segmentation-for-road-damage-assessment/input?select=Pothole_Segmentation_YOLOv8 . Upload the ZIP in the notebook. Verify YAML paths and polygon labels. The underlying dataset was not accessible during development, so its exact structure is unverified.
3. Run the notebook, inspect validation/test metrics and download best.pt. Copy it to backend/best.pt. No trained weights are included. The original RDD detection scripts are retained for reference, not compatible with this segmentation endpoint.

## Windows setup (VS Code)
From the project root, open two terminals.
Backend:
```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn main:app --reload
```
Frontend:
```powershell
cd frontend
npm install
npm run dev
```
Open http://localhost:5173 and check http://127.0.0.1:8000/api/model-status. In AI Scan enter actual image coordinates and upload a road image. The model supplies masks, boxes and confidence. A missing model returns HTTP 503, not fake results.

Severity is an unvalidated image coverage proxy: low <1%, medium 1–<5%, high >=5%. Not physical size/depth or engineering assessment. One location record per class per scan, using the original 10-meter deduplication rule; multiple potholes in one photo are not independently geolocated. Predictions remain a rule-based priority indicator. This is a local prototype, not a production authenticated service.
