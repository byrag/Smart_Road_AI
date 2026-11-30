<<<<<<< HEAD
# SmartRoad AI — Phase 10

**Start here: [PHASE10_README.md](PHASE10_README.md)** for current setup, database migration, roles, features and test limitations. The following is retained historical project documentation; its older setup instructions are superseded.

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


## Phase 4: verified dataset
Open dataset_tools/SmartRoad_Training.ipynb in Google Colab, enable GPU, run cells in order and upload archive (5).zip. Extract smartroad_results.zip and copy best.pt to backend/best.pt. Restart backend. See dataset_tools/Dataset_Analysis.md. Validation only; no independent test. Dataset ZIP is not bundled.
=======
# SmartRoadAI
>>>>>>> 30fead28225e43089ddaa8537f99f843723d13f5
