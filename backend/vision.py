"""Experimental lane lines and relative inverse depth, no metric claims."""
import cv2, numpy as np
from functools import lru_cache
from threading import Lock
_depth_lock=Lock()
@lru_cache(maxsize=1)
def depth_pipeline():
    from transformers import pipeline
    import torch
    return pipeline('depth-estimation',model='depth-anything/Depth-Anything-V2-Small-hf',device=0 if torch.cuda.is_available() else -1)
def lane_lines(frame,output):
    h,w=frame.shape[:2]
    gray=cv2.cvtColor(frame,cv2.COLOR_BGR2GRAY); edges=cv2.Canny(cv2.GaussianBlur(gray,(5,5),0),60,150)
    roi=np.zeros_like(edges); cv2.fillPoly(roi,[np.array([(int(w*.08),h-1),(int(w*.44),int(h*.58)),(int(w*.56),int(h*.58)),(int(w*.92),h-1)],np.int32)],255)
    lines=cv2.HoughLinesP(cv2.bitwise_and(edges,roi),1,np.pi/180,35,minLineLength=max(15,w//12),maxLineGap=max(10,w//20))
    count=0
    if lines is not None:
        for x1,y1,x2,y2 in lines[:,0]:
            slope=(y2-y1)/(x2-x1+1e-6)
            if .35<abs(slope)<5:
                cv2.line(output,(x1,y1),(x2,y2),(255,220,0),3); count+=1
    return count

def analyze_frame(frame,output,lane,depth,result):
    info={}
    if lane: info['lane_segments']=lane_lines(frame,output)
    if depth:
        try:
            from PIL import Image
            import torch
            with _depth_lock,torch.inference_mode():
                pred=depth_pipeline()(Image.fromarray(cv2.cvtColor(frame,cv2.COLOR_BGR2RGB)))['predicted_depth']
                arr=pred.detach().cpu().numpy().squeeze()
            arr=cv2.resize(arr,(frame.shape[1],frame.shape[0])); lo,hi=np.percentile(arr,[2,98]); norm=np.clip((arr-lo)/max(float(hi-lo),1e-6),0,1)
            info['relative_inverse_depth']=[]
            for i,b in enumerate(result.boxes):
                x1,y1,x2,y2=map(int,b.xyxy[0].tolist()); h,w=norm.shape; crop=norm[max(0,y1):min(h,y2),max(0,x1):min(w,x2)]
                info['relative_inverse_depth'].append({'detection':i+1,'score':round(float(np.median(crop)),3) if crop.size else None})
            info['depth_note']='Frame-normalized relative inverse depth; higher is typically nearer. Not distance or pothole depth; scores cannot be compared across frames.'
            heat=cv2.applyColorMap((norm*255).astype('uint8'),cv2.COLORMAP_INFERNO)
            import base64
            ok,buf=cv2.imencode('.jpg',heat)
            if ok: info['depth_image']='data:image/jpeg;base64,'+base64.b64encode(buf).decode()
        except Exception:
            import logging; logging.exception('Depth estimation unavailable'); info['depth_error']='Depth model unavailable. Check internet/model cache and backend logs.'
    return output,info
