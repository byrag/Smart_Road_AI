const rank = {Low:1, Medium:2, High:3};
const unit = v => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1;
const count = v => Number.isSafeInteger(v) && v >= 0;
export const isPothole = d => ['pothole','d40'].includes(String(d?.type ?? '').trim().toLowerCase());
export const formatConfidence = v => unit(v) ? `${(v * 100).toFixed(1).replace(/\.0$/, '')}%` : 'N/A';
export const formatDepth = v => unit(v) ? v.toFixed(3) : 'N/A';
export function depthForDetection(result, index) {
  const scores = result?.vision?.relative_inverse_depth;
  if (!Array.isArray(scores)) return null;
  const score = scores.find(d => d?.detection === index + 1)?.score;
  return unit(score) ? score : null;
}
export function inspectionSummary(result, mode) {
  const detections = Array.isArray(result?.detections) ? result.detections : [];
  const video = mode === 'video' || result?.mode === 'video';
  if (video) {
    const data = result?.inspection_summary;
    return {video, potholes:count(data?.peak_potholes)?data.peak_potholes:null,
      observations:count(data?.detection_observations)?data.detection_observations:null,
      confidence:unit(data?.average_confidence)?data.average_confidence:null,
      severity:rank[data?.highest_severity]?data.highest_severity:null, depthScores:[]};
  }
  const confidence = detections.map(d=>d?.confidence).filter(unit);
  const severity = detections.reduce((best,d)=>rank[d?.severity]>(rank[best]||0)?d.severity:best,null);
  return {video, potholes:detections.filter(isPothole).length, observations:detections.length,
    confidence:confidence.length?confidence.reduce((a,b)=>a+b,0)/confidence.length:null,
    severity, depthScores:detections.map((_,i)=>depthForDetection(result,i)).filter(unit)};
}
export function formatDepthRange(scores) {
  if (!scores.length) return 'N/A';
  const lo=Math.min(...scores), hi=Math.max(...scores);
  return lo===hi?formatDepth(lo):`${formatDepth(lo)} – ${formatDepth(hi)}`;
}
