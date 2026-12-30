# libeq3config ChangeLog

Changes of `libeq3config`, the library behind eq3configcmd. Newest version
first.

Changes not yet released are collected under `Unreleased` and get the
version and date with the next version bump (`version.sh`).

## Unreleased

* fix coprocessor and LAN gateway firmware update checks, target selection and
  error reporting; verify the installed version after an update
  ([c3c5326](https://github.com/MaGeHome/OpenCCU-Base/commit/c3c5326357928e102fa2d402ef2692f7fafbd44a), @MaGeHome)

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
