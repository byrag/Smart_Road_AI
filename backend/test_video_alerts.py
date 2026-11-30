import unittest
from video_alerts import VideoAlerts

def d(track=1,confidence=.9,kind='Pothole'):
    return {'type':kind,'track_id':track,'confidence':confidence}

class VideoAlertsTests(unittest.TestCase):
    def test_timestamp_confirmation_and_deduplication(self):
        a=VideoAlerts(); a.observe(0,[d()]); self.assertEqual(a.events,[])
        a.observe(.04,[d()]); self.assertEqual(a.events[0]['time_seconds'],.04)
        a.observe(10,[d()]); self.assertEqual(len(a.events),1)
    def test_low_confidence_and_unknown_class(self):
        a=VideoAlerts()
        for t in [0,.04,.08]: a.observe(t,[d(confidence=.59),d(2,kind='car')])
        self.assertEqual(a.events,[])
    def test_missing_frame_breaks_confirmation(self):
        a=VideoAlerts(); a.observe(0,[d()]);a.observe(.04,[]);a.observe(.08,[d()]);self.assertEqual(a.events,[])
    def test_cooldown_and_new_track(self):
        a=VideoAlerts();a.observe(0,[d()]);a.observe(.04,[d()]);a.observe(2,[d(2)]);a.observe(2.04,[d(2)]);self.assertEqual(len(a.events),1)
        a.observe(7,[d(2)]);self.assertEqual(len(a.events),2)
    def test_multiple_and_crack(self):
        a=VideoAlerts();a.observe(0,[d(),d(2,kind='D00')]);a.observe(.04,[d(),d(2,kind='D00')]);self.assertEqual(a.events[0]['count'],2)
        b=VideoAlerts();b.observe(0,[d(None,kind='D20')]);b.observe(.04,[d(None,kind='D20')]);self.assertIn('crack',b.events[0]['message'])
if __name__=='__main__': unittest.main()
