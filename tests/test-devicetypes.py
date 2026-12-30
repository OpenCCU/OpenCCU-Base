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
# device descriptions taken over from the HB-TM-Devices-AddOn
HB_TM_DEVICES = ("hb-uni-sensor1*.xml", "hb-sen-ljet*.xml", "hb-sec-wds-2.xml")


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

    def test_hm_es_tx_wm_gas_units(self):
        """The meter counts gas in cubic metres and reports flow in cubic metres per hour."""
        for name in ("rf_es_tx_wm.xml", "rf_es_tx_wm_le_v1_0.xml"):
            with self.subTest(file=name):
                root = ET.fromstring((DEVICETYPES / "rftypes" / name).read_bytes())
                values = root.find(".//channel[@index='1']/paramset[@type='VALUES']")
                self.assertEqual(values.find("parameter[@id='GAS_ENERGY_COUNTER']/logical").get("unit"), "m3")
                self.assertEqual(values.find("parameter[@id='GAS_POWER']/logical").get("unit"), "m3/h")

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

    def test_hb_tm_parameters_named(self):
        """The parameters of the HB-TM devices with ids of their own have a German and an English name."""
        table = {}
        for line in (WWW / "config/stringtable_de.txt").read_text(encoding="iso-8859-1").splitlines():
            key, tab, value = line.partition("\t")
            if tab:
                table[key] = value.strip()
        texts = {}
        for lang in ("de", "en"):
            text = (LANG / lang / "translate.lang.stringtable.js").read_text(encoding="iso-8859-1")
            texts[lang] = set(LANG_KEY.findall(text))
        files = [path for pattern in HB_TM_DEVICES
                 for path in sorted((DEVICETYPES / "rftypes").glob(pattern))]
        self.assertEqual(len(files), 9)
        for path in files:
            root = ET.fromstring(path.read_bytes())
            # the key ic_common.tcl gives the name of a parameter
            params = [(p.get("id"), p.get("id"))
                      for ps in root.findall("paramset") for p in ps.findall("parameter")]
            params += [(p.get("id"), f"{channel.get('type')}|{p.get('id')}")
                       for channel in root.iter("channel")
                       for ps in channel.findall("paramset") for p in ps.findall("parameter")]
            for param, key in params:
                # the ids of the standard parameters are upper case
                if not re.search(r"[a-z ]", param):
                    continue
                with self.subTest(file=path.name, key=key):
                    self.assertIn(key, table)
                    name = re.fullmatch(r"\$\{(\w+)\}", table[key])
                    self.assertIsNotNone(name, table[key])
                    for lang in ("de", "en"):
                        self.assertIn(name.group(1), texts[lang], lang)


if __name__ == "__main__":
    unittest.main()
