"""Train YOLOv8 on the converted RDD dataset."""
from ultralytics import YOLO
from pathlib import Path
import argparse

p=argparse.ArgumentParser(); p.add_argument('--data',default='../road_dataset/road_damage.yaml'); p.add_argument('--epochs',type=int,default=50); p.add_argument('--imgsz',type=int,default=640); p.add_argument('--batch',type=int,default=8); p.add_argument('--model',default='yolov8n.pt'); p.add_argument('--device',default=''); args=p.parse_args()
model=YOLO(args.model)
results=model.train(data=args.data,epochs=args.epochs,imgsz=args.imgsz,batch=args.batch,device=args.device or None,project='runs/smartroad',name='road_damage')
model.val(data=args.data)
best=Path('runs/smartroad/road_damage/weights/best.pt')
print(f'Training complete. Copy {best.resolve()} to backend/best.pt for application inference.')
