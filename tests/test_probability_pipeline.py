"""Tests for probability image loading and classification."""
import base64
import io
import os
import tempfile
import unittest
from unittest import mock

from PIL import Image

import classify
import config
import pipeline
from config import MUSH_COLORS, NODATA


def _png_b64(img):
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return base64.b64encode(buf.getvalue()).decode("ascii")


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
            with mock.patch.object(classify, "PROBABILITY_SOURCE", "local"), \
                    mock.patch.object(classify, "LOCAL_MUSHROOM_PNG", tmp.name):
                img, label = classify.fetch_mushroom()

        self.assertEqual(img.mode, "RGBA")
        self.assertEqual(img.getpixel((0, 0))[3], 0)
        self.assertEqual(label, "local probability.png")


class ProbabilitySnapshotTestCase(unittest.TestCase):
    def test_save_probability_snapshot_writes_png_and_replaces_old(self):
        with tempfile.TemporaryDirectory() as tmp:
            target = os.path.join(tmp, "probability.png")
            with open(target, "wb") as f:
                f.write(b"old")
            img = Image.new("RGBA", (2, 1), (0, 0, 0, 0))
            img.putpixel((1, 0), (33, 155, 81, 255))

            pipeline.save_probability_snapshot(img, tmp)

            with Image.open(target) as saved:
                self.assertEqual(saved.mode, "RGBA")
                self.assertEqual(saved.getpixel((0, 0))[3], 0)
                self.assertEqual(saved.getpixel((1, 0)), (33, 155, 81, 255))
            self.assertFalse(os.path.exists(target + ".tmp"))


class ProbabilitySourceConfigTestCase(unittest.TestCase):
    def test_parse_probability_source_defaults_to_chmi(self):
        self.assertEqual(config.parse_probability_source(None), "chmi")
        self.assertEqual(config.parse_probability_source(""), "chmi")
        self.assertEqual(config.parse_probability_source("   "), "chmi")

    def test_parse_probability_source_accepts_case_and_whitespace(self):
        self.assertEqual(config.parse_probability_source(" CHMI "), "chmi")
        self.assertEqual(config.parse_probability_source("Local"), "local")

    def test_parse_probability_source_rejects_unknown_value(self):
        with self.assertRaises(RuntimeError):
            config.parse_probability_source("remote")


class ProbabilitySourceFetchTestCase(unittest.TestCase):
    def test_chmi_source_uses_api_even_when_local_file_exists(self):
        api_img = Image.new("RGBA", (1, 1), (33, 155, 81, 255))
        response = mock.Mock()
        response.json.return_value = {
            "img": "data:image/png;base64," + _png_b64(api_img),
            "timeLabel": "2026-12-29",
        }
        with tempfile.NamedTemporaryFile(suffix=".png") as tmp:
            Image.new("RGBA", (1, 1), (0, 0, 0, 0)).save(tmp.name)
            with mock.patch.object(classify, "PROBABILITY_SOURCE", "chmi"), \
                    mock.patch.object(classify, "LOCAL_MUSHROOM_PNG", tmp.name), \
                    mock.patch.object(classify.requests, "get", return_value=response) as get:
                img, label = classify.fetch_mushroom()

        get.assert_called_once_with(config.CHMI_URL, timeout=60)
        self.assertEqual(img.getpixel((0, 0)), (33, 155, 81, 255))
        self.assertEqual(label, "2026-12-29")

    def test_chmi_failure_does_not_fall_back_to_local(self):
        with tempfile.NamedTemporaryFile(suffix=".png") as tmp:
            Image.new("RGBA", (1, 1), (0, 0, 0, 0)).save(tmp.name)
            with mock.patch.object(classify, "PROBABILITY_SOURCE", "chmi"), \
                    mock.patch.object(classify, "LOCAL_MUSHROOM_PNG", tmp.name), \
                    mock.patch.object(
                        classify.requests, "get", side_effect=RuntimeError("API down")
                    ):
                with self.assertRaises(RuntimeError):
                    classify.fetch_mushroom()

    def test_local_source_requires_local_file(self):
        with mock.patch.object(classify, "PROBABILITY_SOURCE", "local"), \
                mock.patch.object(classify, "LOCAL_MUSHROOM_PNG", "/nonexistent/probability.png"):
            with self.assertRaises(FileNotFoundError):
                classify.fetch_mushroom()


if __name__ == "__main__":
    unittest.main()
