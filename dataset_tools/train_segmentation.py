"""Train using an existing YOLO polygon segmentation dataset YAML."""
import argparse
from pathlib import Path
from ultralytics import YOLO

def main():
    p=argparse.ArgumentParser(); p.add_argument('--data',required=True); p.add_argument('--epochs',type=int,default=50); p.add_argument('--batch',type=int,default=8); p.add_argument('--imgsz',type=int,default=640); p.add_argument('--device',default='0'); args=p.parse_args()
    model=YOLO('yolov8n-seg.pt'); model.train(data=str(Path(args.data).resolve()),epochs=args.epochs,batch=args.batch,imgsz=args.imgsz,device=args.device,project='runs/smartroad',name='pothole_seg')
    best=Path(model.trainer.best); YOLO(str(best)).val(data=str(Path(args.data).resolve()),split='val',device=args.device,plots=True); print('Best weights:',best.resolve())
if __name__=='__main__': main()
