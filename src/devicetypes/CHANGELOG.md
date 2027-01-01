# devicetypes ChangeLog

Changes of `devicetypes`, the device descriptions of the BidCos-RF and
BidCos-Wired devices. Newest version first.

Changes not yet released are collected under `Unreleased` and get the
OpenCCU-Base release they are part of when it is published.

## Unreleased

* correct the unit of `GAS_POWER` on the HM-ES-TX-WM to m³/h, matching
  the gas flow shown in the WebUI. The meter reading (`GAS_ENERGY_COUNTER`)
  remains in m³.
  ([#577](https://github.com/OpenCCU/OpenCCU-Base/pull/577), fixes
  [OpenCCU#4993](https://github.com/OpenCCU/OpenCCU/issues/4993), @remnate)

## 3.89.15 (2026-12-21)

* add the device descriptions of the homebrew devices HB-UNI-Sensor1,
  HB-SEN-LJet and HB-Sec-WDS-2 of the
  [HB-TM-Devices-AddOn](https://github.com/TomMajor/SmartHome/tree/master/HB-TM-Devices-AddOn)
  (`hb-uni-sensor1*.xml`, `hb-sen-ljet*.xml`, `hb-sec-wds-2.xml`), including
  those for the older firmware versions of the HB-UNI-Sensor1 and the
  HB-SEN-LJet. The other device types of the addon (HB-UNI-Sensor2 to 6,
  HB-UNI-Sensor-Heizung, HB-UNI-Sensor-Blitz) are no longer supported by
  their author and are not taken over.
  ([#529](https://github.com/OpenCCU/OpenCCU-Base/pull/529), @jp112sdl, @TomMajor)

## 3.89.15 (2026-12-21)

* add the device descriptions of the 86 homebrew device types of the
  [JP-HB-Devices addon](https://github.com/jp112sdl/JP-HB-Devices-addon)
  (`hb-*.xml`, `hb_switch_tp.xml`). A doubled quote in
  `hb-uni-sen-pc-wm.xml`, `hb-uni-sen-press.xml` and
  `hb-uni-sen-press-sc.xml` and the UTF-8 declaration of the ISO-8859-1
  file `hb-lc-dim5pwm-cv.xml` are fixed, and `hb-rc-4-dis-th.xml` and
  `hb-rc-4-dis-th-crg.xml` are indented with spaces instead of
  non-breaking spaces. Device descriptions customized in the
  `customized_firmware` folder of the addon are not taken over.
  ([#414](https://github.com/OpenCCU/OpenCCU-Base/pull/414), @jp112sdl,
  @jens-maus)

## 3.89.12 (2026-11-16)

* fix the error messages `Unknown paramset` / `GetAESMasterOperation()` of
  rfd and ReGaHss when opening the device list or channel settings of an
  HM-Sen-RD-O: its heating channel 2 had no `MASTER` paramset. It now has
  an empty one; AES for this channel stays unavailable as before.
  ([#335](https://github.com/OpenCCU/OpenCCU-Base/pull/335),
  [discussion #4680](https://github.com/orgs/OpenCCU/discussions/4680),
  @jens-maus)
* fix the limits of `SET_TEMPERATURE` (4.5 to 30.5 °C instead of 5.0 to
  30.0 °C) of the HM-CC-RT-DN-BoM, as in the HM-CC-RT-DN, and of the virtual
  heating group HM-CC-VG-1: setting 30.5 °C (on) or 4.5 °C (off) caused
  warnings in integrations such as ioBroker or Home Assistant.
  ([#221](https://github.com/OpenCCU/OpenCCU-Base/pull/221), @jhoos70)
* fix the long-press action of the CFM-TW LED profile writing the
  short-press register (`LONG_ACT_TYPE` at 0xA4 instead of 0x24).
  ([#63](https://github.com/OpenCCU/OpenCCU-Base/pull/63), @jens-maus)

## Older versions

Changes of earlier versions are only recorded in the git history of this
repository.
