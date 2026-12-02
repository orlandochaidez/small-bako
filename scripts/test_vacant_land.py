#!/usr/bin/env python3
"""Offline regression tests for conservative no-mapped-footprint classification."""
import unittest
from shapely.geometry import box
from shapely.strtree import STRtree
from fetch_property_outlines import (
    has_mapped_building, polygon_ring, visible_polygon,
    M2_PER_DEGREE2, REGION,
)


class VacantLandCandidateTests(unittest.TestCase):
    def setUp(self):
        self.building = box(-119.01990, 35.37100, -119.01980, 35.37110)
        self.shapes = [self.building]
        self.tree = STRtree(self.shapes)

    def test_building_is_detected(self):
        parcel = box(-119.02000, 35.37095, -119.01970, 35.37120)
        self.assertTrue(has_mapped_building(parcel, self.shapes, self.tree))

    def test_empty_lot_is_candidate_only(self):
        parcel = box(-119.02050, 35.37100, -119.02010, 35.37120)
        self.assertFalse(has_mapped_building(parcel, self.shapes, self.tree))

    def test_touching_property_line_is_not_a_building(self):
        parcel = box(-119.02000, 35.37100, -119.01990, 35.37110)
        self.assertFalse(has_mapped_building(parcel, self.shapes, self.tree))

    def test_small_sliver_is_ignored(self):
        parcel = box(-119.02000, 35.37100, -119.019899, 35.37110)
        self.assertFalse(has_mapped_building(parcel, self.shapes, self.tree))

    def test_display_ring_is_clipped_and_closed(self):
        parcel = box(REGION.bounds[0] - .01, 35.36000, -119.02100, 35.36100)
        ring = polygon_ring(parcel)
        self.assertIsNotNone(ring)
        self.assertEqual(ring[0], ring[-1])
        self.assertTrue(all(REGION.bounds[0] - 1e-7 <= lon for lat, lon in ring))

    def test_outside_region_is_not_published(self):
        parcel = box(-119.15, 35.40, -119.14, 35.41)
        self.assertIsNone(visible_polygon(parcel))
        self.assertIsNone(polygon_ring(parcel))


if __name__ == "__main__":
    unittest.main()
