import unittest
from inspection_summary import VideoInspectionSummary

class SummaryTests(unittest.TestCase):
    def test_empty(self):
        s=VideoInspectionSummary(); s.observe([])
        self.assertEqual(s.as_dict(),dict(peak_potholes=0,detection_observations=0,average_confidence=None,highest_severity=None))
    def test_peak_and_average(self):
        s=VideoInspectionSummary()
        s.observe([dict(type='Pothole',confidence=.8,severity='Low'),dict(type='Crack',confidence=.6,severity='High')])
        s.observe([dict(type='Pothole',confidence=.9,severity='Medium'),dict(type='d40',confidence=.7,severity='Low')])
        d=s.as_dict(); self.assertEqual(d['peak_potholes'],2); self.assertEqual(d['detection_observations'],4); self.assertAlmostEqual(d['average_confidence'],.75); self.assertEqual(d['highest_severity'],'High')
    def test_repeated_objects_not_unique(self):
        s=VideoInspectionSummary()
        for _ in range(10): s.observe([dict(type='Pothole',confidence=.9,severity='Medium')])
        self.assertEqual(s.as_dict()['peak_potholes'],1); self.assertEqual(s.as_dict()['detection_observations'],10)
if __name__=='__main__': unittest.main()
