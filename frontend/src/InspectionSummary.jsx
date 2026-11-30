import React from 'react';
import {inspectionSummary, formatConfidence, formatDepthRange} from './inspectionSummary.js';

export default function InspectionSummary({result,mode,live}) {
  const s=inspectionSummary(result,mode);
  const cards=[
    {label:s.video?'Peak potholes in one frame':'Potholes detected',value:s.potholes??'N/A',tone:'blue',note:s.video?'Not unique potholes across the video':`${s.observations} total damage detections`},
    {label:!s.video&&s.observations===1?'Detection confidence':'Average confidence',value:formatConfidence(s.confidence),ring:s.confidence!=null?Math.round(s.confidence*100):null,tone:'green',note:s.video?'All damage observations across frames':'Across all detected damage masks'},
    {label:'Relative inverse depth',value:formatDepthRange(s.depthScores),tone:'purple',note:s.video?'Not available for video':s.depthScores.length?'Normalized score, not cm or metres':'Enable depth analysis; valid scores required'},
    {label:'Highest severity (proxy)',value:s.severity??'N/A',meter:s.severity,tone:s.severity==='High'?'red':s.severity==='Medium'?'amber':s.severity==='Low'?'green':'neutral',note:'Image coverage, not physical depth'},
  ];
  return <section className="inspection-summary" aria-label="Inspection summary">
    <div className="inspection-summary-heading"><h3>Inspection summary</h3><span>{s.video?'Video-wide statistics':mode==='camera'?(live?'Latest analyzed sample (may be delayed)':'Last analyzed sample'):'Uploaded image'}</span></div>
    <div className="inspection-summary-grid">{cards.map((c,k)=><div key={c.label} style={{'--k':k}} className={'inspection-metric metric-'+c.tone}>{c.ring!=null&&<i className="ring" style={{'--p':c.ring}} aria-hidden="true"/>}<small>{c.label}</small><strong>{c.value}</strong>{c.meter&&<span className="sevmeter" aria-hidden="true">{['Low','Medium','High'].map((l,i)=><i key={l} className={i<=['Low','Medium','High'].indexOf(c.meter)?'lit':''}/>)}</span>}<span>{c.note}</span></div>)}</div>
    {s.video&&<p className="inspection-summary-note">{s.observations===null?'Video summary unavailable. Restart the upgraded backend and run the video scan again.':`${s.observations} damage observations across ${result.frames??'N/A'} processed frames. Repeated observations are included; tracking IDs are not verified unique potholes.`}</p>}
    {mode==='camera'&&<p className="inspection-summary-note">Values describe the last completed AI sample, not necessarily the current live view. Delayed results are not live safety warnings.</p>}
  </section>;
}
