#!/usr/bin/env python3
"""Device descriptions in src/devicetypes and their WebUI device database entries."""
from pathlib import Path
import re
import unittest
import xml.etree.ElementTree as ET

SOURCE = Path(__file__).resolve().parents[1]
DEVICETYPES = SOURCE / "src/devicetypes"
DEVDESCR = SOURCE / "src/webui/www_source/config/devdescr"
WWW = SOURCE / "src/webui/www"

DECLARATION = re.compile(rb'^<\?xml[^>]*encoding="([^"]+)"', re.IGNORECASE)
IMAGE = re.compile(r'lappend\s+PATHLIST\s+\[list\s+\d+\s+"([^"]+)"\]')
PROJECT_URL = re.compile(r'^set\s+PROJECT_URL\s+"([^"]*)"', re.MULTILINE)
DESCRIPTION = re.compile(r'^set\s+DESCRIPTION\s+"([^"]*)"', re.MULTILINE)
LANG = WWW / "webui/js/lang"
LANG_KEY = re.compile(r'^\s*"([^"]+)"\s*:', re.MULTILINE)


def device_files():
    for family in ("rftypes", "hs485types"):
        yield from sorted((DEVICETYPES / family).glob("*.xml"))


class DeviceTypesTest(unittest.TestCase):
    def test_device_descriptions_parse(self):
        """Every device description is well-formed in the encoding it declares."""
        for path in device_files():
            with self.subTest(file=path.name):
                data = path.read_bytes()
                match = DECLARATION.match(data)
                if match and match.group(1).decode().lower() in ("utf-8", "utf8"):
                    try:
                        data.decode("utf-8")
                    except UnicodeDecodeError as error:
                        self.fail(f"{path.name} declares UTF-8 but is not: {error}")
                try:
                    ET.fromstring(data)
                except ET.ParseError as error:
                    self.fail(f"{path.name} is not well-formed: {error}")

    def test_device_descriptions_indented_with_spaces(self):
        """No device description of the HB devices uses non-breaking spaces."""
        for path in sorted((DEVICETYPES / "rftypes").glob("hb*.xml")):
            with self.subTest(file=path.name):
                self.assertNotIn(b"\xa0", path.read_bytes())

    def test_devdescr_images_exist(self):
        """Every image of a device database entry exists in the WebUI."""
        for path in sorted(DEVDESCR.glob("*.tcl")):
            text = path.read_text(encoding="iso-8859-1")
            for image in IMAGE.findall(text):
                with self.subTest(file=path.name, image=image):
                    self.assertTrue((WWW / image.lstrip("/")).is_file(),
                                    f"{path.name}: {image} does not exist")

    def test_hb_devdescr_project_url(self):
        """Every HB device database entry names its project page (or none)."""
        for path in sorted(DEVDESCR.glob("hb-*.tcl")):
            with self.subTest(file=path.name):
                text = path.read_text(encoding="iso-8859-1")
                urls = PROJECT_URL.findall(text)
                self.assertEqual(len(urls), 1, "set PROJECT_URL missing")
                if urls[0]:
                    self.assertRegex(urls[0], r"^https://[^\s\"]+$")

    def test_hb_devdescr_translated(self):
        """The description key of every HB device has a German and an English text."""
        keys = {}
        for lang in ("de", "en"):
            text = (LANG / lang / "translate.lang.deviceDescription.js").read_text(encoding="iso-8859-1")
            keys[lang] = set(LANG_KEY.findall(text))
        for path in sorted(DEVDESCR.glob("hb-*.tcl")):
            description = DESCRIPTION.search(path.read_text(encoding="iso-8859-1")).group(1)
            for lang in ("de", "en"):
                with self.subTest(file=path.name, lang=lang):
                    self.assertIn(description, keys[lang])


if __name__ == "__main__":
    unittest.main()
