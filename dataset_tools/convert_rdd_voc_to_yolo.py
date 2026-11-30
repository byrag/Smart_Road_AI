"""Convert RDD2022 Pascal VOC XML annotations into YOLO format.

Usage:
 python convert_rdd_voc_to_yolo.py --images path/to/images --annotations path/to/xml --output ../road_dataset
Images and XML files are matched by filename stem. Split is randomized and reproducible.
"""
import argparse, random, shutil, xml.etree.ElementTree as ET
from pathlib import Path

CLASS_MAP={'D00':0,'D10':1,'D20':2,'D40':3}
CLASS_NAMES=['Longitudinal Crack','Transverse Crack','Alligator Crack','Pothole']
IMG_EXTS={'.jpg','.jpeg','.png','.bmp','.webp'}

def convert_one(xml_file, image_file, out_label):
    root=ET.parse(xml_file).getroot()
    size=root.find('size')
    if size is None: return 0
    width=int(size.findtext('width','0')); height=int(size.findtext('height','0'))
    if not width or not height: return 0
    lines=[]
    for obj in root.findall('object'):
        name=obj.findtext('name','').strip()
        if name not in CLASS_MAP: continue
        box=obj.find('bndbox')
        if box is None: continue
        try: x1,y1,x2,y2=[float(box.findtext(k)) for k in ('xmin','ymin','xmax','ymax')]
        except (TypeError,ValueError): continue
        x1=max(0,min(width,x1)); x2=max(0,min(width,x2)); y1=max(0,min(height,y1)); y2=max(0,min(height,y2))
        if x2<=x1 or y2<=y1: continue
        xc=((x1+x2)/2)/width; yc=((y1+y2)/2)/height; bw=(x2-x1)/width; bh=(y2-y1)/height
        lines.append(f'{CLASS_MAP[name]} {xc:.6f} {yc:.6f} {bw:.6f} {bh:.6f}')
    out_label.write_text('\n'.join(lines),encoding='utf-8')
    return len(lines)

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('--images',required=True); ap.add_argument('--annotations',required=True); ap.add_argument('--output',default='road_dataset')
    ap.add_argument('--val-ratio',type=float,default=.2); ap.add_argument('--seed',type=int,default=42)
    args=ap.parse_args(); images=Path(args.images); annotations=Path(args.annotations); output=Path(args.output)
    xmls=list(annotations.glob('*.xml'))
    pairs=[]
    for xml in xmls:
        img=next((images/(xml.stem+ext) for ext in IMG_EXTS if (images/(xml.stem+ext)).exists()),None)
        if img: pairs.append((img,xml))
    if not pairs: raise SystemExit('No matching image/XML pairs found. Check paths and filenames.')
    random.Random(args.seed).shuffle(pairs); split=int(len(pairs)*(1-args.val_ratio)); groups={'train':pairs[:split],'val':pairs[split:]}
    for split_name,group in groups.items():
        for sub in ('images','labels'): (output/split_name/sub).mkdir(parents=True,exist_ok=True)
        for img,xml in group:
            shutil.copy2(img,output/split_name/'images'/img.name)
            convert_one(xml,img,output/split_name/'labels'/(img.stem+'.txt'))
    yaml=output/'road_damage.yaml'
    yaml.write_text('path: '+str(output.resolve()).replace('\\','/')+'\ntrain: train/images\nval: val/images\nnames:\n  0: D00\n  1: D10\n  2: D20\n  3: D40\n',encoding='utf-8')
    print(f'Converted {len(pairs)} matched image/XML pairs. Dataset config: {yaml}')
if __name__=='__main__': main()
