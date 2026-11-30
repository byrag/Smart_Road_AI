# Dataset verification

Source: uploaded archive (5).zip; Roboflow farzad/pothole_segmentation_yolov8 version 1, CC BY 4.0. https://universe.roboflow.com/farzad/pothole_segmentation_yolov8/dataset/1

| Split | Images | Labels | Polygons |
|---|---:|---:|---:|
| Train | 720 | 720 | 1846 |
| Validation | 60 | 60 | 201 |
| Total | 780 | 780 | 2047 |

All images verified with Pillow; 640x640. No missing, empty or unmatched labels. All nonblank annotation rows have class 0 and at least three normalized coordinate pairs. Source filename groups (before .rf.): train 240, validation 60; overlap 0. This is not a perceptual duplicate or polygon geometry audit. No independent test split; validation metrics are not test metrics. No negative images with empty labels. Original YAML paths corrected. Preserve supplied split rather than randomly splitting augmented images. Training and GPU inference not executed.
