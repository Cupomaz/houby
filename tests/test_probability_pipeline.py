"""Tests for probability image loading and classification."""
import tempfile
import unittest
from unittest import mock

from PIL import Image

import classify
from config import MUSH_COLORS, NODATA


class ProbabilityClassificationTestCase(unittest.TestCase):
    def test_transparent_pixels_are_nodata(self):
        img = Image.new("RGBA", (3, 1), (0, 0, 0, 0))
        img.putpixel((1, 0), (33, 155, 81, 255))
        img.putpixel((2, 0), (134, 203, 102, 255))

        classes = classify.classify_mushroom(img, MUSH_COLORS)

        self.assertEqual(classes.tolist(), [[NODATA, 4, 3]])

    def test_opaque_rgb_image_still_classifies(self):
        img = Image.new("RGB", (2, 1), (217, 54, 41))
        img.putpixel((1, 0), (255, 255, 255))

        classes = classify.classify_mushroom(img, MUSH_COLORS)

        self.assertEqual(classes.tolist(), [[0, NODATA]])

    def test_fetch_mushroom_preserves_alpha(self):
        with tempfile.NamedTemporaryFile(suffix=".png") as tmp:
            Image.new("RGBA", (1, 1), (0, 0, 0, 0)).save(tmp.name)
            with mock.patch.object(classify, "LOCAL_MUSHROOM_PNG", tmp.name):
                img, label = classify.fetch_mushroom()

        self.assertEqual(img.mode, "RGBA")
        self.assertEqual(img.getpixel((0, 0))[3], 0)
        self.assertEqual(label, "local probability.png")


if __name__ == "__main__":
    unittest.main()
