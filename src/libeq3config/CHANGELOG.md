# libeq3config ChangeLog

Changes of `libeq3config`, the library behind eq3configcmd. Newest version
first.

Changes not yet released are collected under `Unreleased` and get the
version and date with the next version bump (`version.sh`).

## Unreleased

* prevent LAN gateway key changes for a mismatched gateway or invalid
  configuration, report when the new key could not be saved, and allow keys
  to be supplied on standard input instead of the process command line
  (original implementation: [f5930f1](https://github.com/OpenCCU/OpenCCU-Base/commit/f5930f15bf2fa7a0c85fb695f6c905ec7236a8d0), @MaGeHome)

* fix coprocessor and LAN gateway firmware update checks, target selection and
  error reporting; verify the installed version after an update. A gateway
  with another serial number than the configured one is not updated any
  more. If the version of a coprocessor can not be read, its update is
  refused, unless the coprocessor is in its bootloader and does not start
  its application, e.g. after an aborted update
  ([#594](https://github.com/OpenCCU/OpenCCU-Base/pull/594), @MaGeHome)

## 1.0.0 (2026-11-02)

* first version with a version string (`version.sh`), returned by
  `eq3config_version()`.
  ([#294](https://github.com/OpenCCU/OpenCCU-Base/pull/294), @jens-maus)
* fix the serial port wrapper failing once a descriptor was 1024 or more: it
  waits with `poll()` instead of `select()`.
  ([#285](https://github.com/OpenCCU/OpenCCU-Base/pull/285), fixes [#178](https://github.com/OpenCCU/OpenCCU-Base/issues/178),
  @jens-maus)

## Older versions

Changes of earlier versions are only recorded in the git history of this
repository.
