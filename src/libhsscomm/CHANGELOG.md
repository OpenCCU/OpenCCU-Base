# libhsscomm ChangeLog

Changes of `libhsscomm`, the library with the common device and RPC logic of
rfd and hs485d. Newest version first.

Changes not yet released are collected under `Unreleased` and get the
version and date with the next version bump (`version.sh`).

## 1.0.1 (2026-12-21)

* send the values of the maintenance channels (`<device>:0`, e.g. `UNREACH`,
  `STICKY_UNREACH`, `CONFIG_PENDING`, `LOWBAT`) whose events to a receiver
  (e.g. ReGaHss) were lost again once it gets events again: an event was
  lost when the call failed twice (the receiver did not answer within 10 s)
  or when it was dropped from the full queue of the receiver (200 events),
  and the receiver kept e.g. `UNREACH=true` and its service message of a
  device reachable again. Only the latest value of each is sent (by the order
  of the events, also when a newer value was dropped from the queue while an
  older one was being sent), and not if a newer value was accepted by the
  receiver meanwhile, nor if it is older than a value the receiver accepted.
  They are sent in calls of at most 50 values, the oldest first, one with
  each delivery to which the receiver accepted an event; a value the
  receiver rejects is not sent again, and a failed call sending them keeps
  them for the next delivery without counting towards the removal of the
  receiver. Other events
  (e.g. key presses) are not sent late. Dropped events are logged as an
  error.
  ([#521](https://github.com/OpenCCU/OpenCCU-Base/pull/521),
  cf. [OpenCCU/OpenCCU#4932](https://github.com/orgs/OpenCCU/discussions/4932), @jens-maus)
* log the removal of a receiver whose events failed 10 times in a row as an
  error instead of at debug level: it gets no further events until it calls
  `init` again, and is no longer restored after a restart of rfd or hs485d.
  ([#521](https://github.com/OpenCCU/OpenCCU-Base/pull/521),
  cf. [OpenCCU/OpenCCU#4932](https://github.com/orgs/OpenCCU/discussions/4932), @jens-maus)

## 1.0.0 (2026-11-02)

* first version with a version string (`version.sh`), returned by
  `hsscomm_version()`.
  ([#294](https://github.com/OpenCCU/OpenCCU-Base/pull/294), @jens-maus)
* fix the TCP and serial port wrappers failing once a descriptor was 1024 or
  more: they wait with `poll()` instead of `select()`.
  ([#285](https://github.com/OpenCCU/OpenCCU-Base/pull/285), fixes [#178](https://github.com/OpenCCU/OpenCCU-Base/issues/178),
  @jens-maus)
* send `replaceDevice` at the init of a receiver only to that receiver, and do
  not report the channels of a replaced device separately.
  ([#283](https://github.com/OpenCCU/OpenCCU-Base/pull/283), fixes [#169](https://github.com/OpenCCU/OpenCCU-Base/issues/169),
  @jens-maus)
* fix a wrong conversion of long strings to unsigned integers (used by the
  HM-OU-LED16 at channel set-up). ([#268](https://github.com/OpenCCU/OpenCCU-Base/pull/268), fixes [#168](https://github.com/OpenCCU/OpenCCU-Base/issues/168),
  @jens-maus)
* add `UnregisterInternalValueEvents()`, so a channel can remove its event
  registration before it is deleted.
  ([#257](https://github.com/OpenCCU/OpenCCU-Base/pull/257), @jens-maus)
* bound the init callbacks and the asynchronous callbacks to a receiver with
  a 30 s timeout: a receiver that never answers no longer freezes the daemon
  or makes it grow by a thread and a socket per callback.
  ([#207](https://github.com/OpenCCU/OpenCCU-Base/pull/207), fixes [#170](https://github.com/OpenCCU/OpenCCU-Base/issues/170); [#208](https://github.com/OpenCCU/OpenCCU-Base/pull/208), fixes [#171](https://github.com/OpenCCU/OpenCCU-Base/issues/171),
  @hobbyquaker)

## Older versions

Changes of earlier versions are only recorded in the git history of this
repository.
