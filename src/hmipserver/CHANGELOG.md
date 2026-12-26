# hmipserver ChangeLog

Changes of `hmipserver`, the HmIP server (`HMIPServer.jar`) of eQ-3, which
is only provided as a binary. Newest version first.

Changes not yet released are collected under `Unreleased` and get the
OpenCCU-Base release they are part of when it is published.

## Unreleased

* with an external syslog server, the messages of the HmIP server are valid
  syslog messages (RFC 5424) with priority, host name and app name. They had
  no header, so receivers could not assign them or dropped them. Logger and
  thread are sent as structured data now; filters for the old line format
  have to be adjusted. OpenCCU has this change in its own `log4j2.xml`.
  ([#562](https://github.com/OpenCCU/OpenCCU-Base/pull/562),
  [OpenCCU#4971](https://github.com/OpenCCU/OpenCCU/pull/4971),
  cf. [OpenCCU#4969](https://github.com/OpenCCU/OpenCCU/issues/4969), @jens-maus)

## 3.89.16 (2026-12-22)

* `HmIP-RF` no longer removes a registered XML-RPC client after 3 failed
  calls in a row by default (`Legacy.RemoveUnreachableClients=false` in the
  `crRFD.conf` template). Since 3.89.12 this also hit ReGaHss, e.g. when it
  did not answer for 90 s: the states of the HmIP devices then no longer
  changed in the WebUI and in programs, while switching them and other
  clients like Home Assistant still worked. A client that hangs gets every
  event again and holds it up for up to 30 s
  (`Legacy.Client.Socket.Timeout`), without delaying the other clients. Set
  `Legacy.RemoveUnreachableClients=true` in
  `/etc/config/crRFD/hmip_user.conf` for the previous behaviour
  ([#535](https://github.com/OpenCCU/OpenCCU-Base/pull/535),
  fixes [OpenCCU/OpenCCU#4796](https://github.com/OpenCCU/OpenCCU/issues/4796), @jens-maus).

## 3.89.15 (2026-12-21)

* update `HMIPServer.jar` and `ESHBridge.jar` to version 1.5.3 (build 6378
  of 2026-12-16) from eQ-3. An empty or broken `metaData.conf` (e.g. after a
  power loss while it was written) no longer leaves the metadata of
  `HmIP-RF` unset, so reading and writing metadata works again instead of
  failing until the file is removed. HmIP devices are no longer deleted when
  the server synchronizes its devices with its clients, some regressions of
  the legacy XML-RPC client handling are fixed, and the jars contain the
  third-party license information (`THIRD-PARTY.txt`, `licenses/`) again
  ([#508](https://github.com/OpenCCU/OpenCCU-Base/pull/508),
  [homematicip#20](https://github.com/homematicip/OpenCCU-Base/pull/20),
  fixes [#505](https://github.com/OpenCCU/OpenCCU-Base/issues/505),
  fixes [#404](https://github.com/OpenCCU/OpenCCU-Base/issues/404), @cn-eq3).
* `HMServer.jar`, the server that runs instead of the HmIP server on a CCU
  without a HmIP-capable radio module, is now the 1.5.3 build from eQ-3 as
  well, instead of the old build of
  [#33](https://github.com/OpenCCU/OpenCCU-Base/pull/33) that was kept so
  far because the newer builds did not support HomeMatic-only operation. It
  now runs on the same code base and Java version as `HMIPServer.jar`
  ([#508](https://github.com/OpenCCU/OpenCCU-Base/pull/508),
  [homematicip#20](https://github.com/homematicip/OpenCCU-Base/pull/20),
  @cn-eq3).

## 3.89.14 (2026-11-21)

* update `HMIPServer.jar` to the build of 2026-11-19 (build 6182, version
  1.5.2-SNAPSHOT) from eQ-3. A client that registers again on
  `VirtualDevices` with `init` (or deregisters) no longer leaves its HTTP
  client with one thread and its file descriptors behind, so a client that
  re-registers periodically no longer brings the server to "Too many open
  files" after some days
  ([#399](https://github.com/OpenCCU/OpenCCU-Base/pull/399),
  [homematicip#18](https://github.com/homematicip/OpenCCU-Base/pull/18),
  [#36](https://github.com/OpenCCU/OpenCCU-Base/issues/36), @cn-eq3).

## 3.89.12 (2026-11-16)

* update `HMIPServer.jar` to version 1.5.2-SNAPSHOT (build 6140 of
  2026-11-13) from eQ-3. The server again finishes its start while rfd or
  hs485d does not answer (e.g. a BidCos LAN gateway that is off at boot)
  and picks them up later without a restart; with 1.5.1 the start stopped,
  so `HmIP-RF`, `VirtualDevices` and the heating groups stayed down until
  the server was restarted
  ([#360](https://github.com/OpenCCU/OpenCCU-Base/pull/360),
  [homematicip#17](https://github.com/homematicip/OpenCCU-Base/pull/17),
  [#358](https://github.com/OpenCCU/OpenCCU-Base/issues/358), @cn-eq3).
* `HmIP-RF` now removes a registered XML-RPC client after 3 failed calls in
  a row (can be switched off with `Legacy.RemoveUnreachableClients=false`),
  so a client that hangs no longer gets every further event for the full
  `Legacy.Client.Socket.Timeout`, and the `listDevices` calls to newly
  registered clients run in parallel, so a hanging client no longer holds
  up the registration of others
  ([#360](https://github.com/OpenCCU/OpenCCU-Base/pull/360),
  [homematicip#17](https://github.com/homematicip/OpenCCU-Base/pull/17),
  [#192](https://github.com/OpenCCU/OpenCCU-Base/issues/192), @cn-eq3).
* a registration on `VirtualDevices` is no longer kept for ever after it
  was replaced, so its HTTP client can be freed again; it is not closed
  explicitly yet, so its thread and file descriptors stay until the Java
  garbage collector runs
  ([#360](https://github.com/OpenCCU/OpenCCU-Base/pull/360),
  [homematicip#17](https://github.com/homematicip/OpenCCU-Base/pull/17),
  [#36](https://github.com/OpenCCU/OpenCCU-Base/issues/36), @cn-eq3).
* lower `Legacy.Client.Socket.Timeout` in the `crRFD.conf` template from
  600 s to 30 s. Since `HMIPServer.jar` 1.5.1 this is the answer timeout
  of every call to a registered XML-RPC client: a receiver that accepts
  the connection but does not answer held up the registration of other
  clients for 10 minutes and logged a blocked-thread warning every second
  meanwhile; now it gives up after 30 s
  ([#359](https://github.com/OpenCCU/OpenCCU-Base/pull/359),
  [#192](https://github.com/OpenCCU/OpenCCU-Base/issues/192), @jens-maus).
* update `HMIPServer.jar` to version 1.5.1 (build 6137 of 2026-11-12) from
  eQ-3. A call from `HmIP-RF` to a registered XML-RPC client now times out
  after `Legacy.Client.Socket.Timeout` (10 s if unset) instead of waiting
  forever for a client that accepted the connection but never answers, and
  a client gets events only after its `listDevices` succeeded
  ([homematicip#16](https://github.com/homematicip/OpenCCU-Base/pull/16),
  fixes [#192](https://github.com/OpenCCU/OpenCCU-Base/issues/192), @cn-eq3).
* `HmIP-RF` now retries the `listDevices` call to a newly registered client
  every 30 s while it fails, instead of dropping the client after the first
  failure, so a client whose callback port opens a moment late (e.g. the
  bridge of `VirtualDevices`, `HmIP-RF_java`, on a busy start) is no longer
  lost until the next restart
  ([homematicip#16](https://github.com/homematicip/OpenCCU-Base/pull/16),
  fixes [#180](https://github.com/OpenCCU/OpenCCU-Base/issues/180), @cn-eq3).
* a client that registers again on `HmIP-RF` with `init` (or deregisters)
  no longer leaves its HTTP client with one thread and two file descriptors
  behind. The same leak on `VirtualDevices` remains
  ([homematicip#16](https://github.com/homematicip/OpenCCU-Base/pull/16),
  [#36](https://github.com/OpenCCU/OpenCCU-Base/issues/36), @cn-eq3).
* update `HMIPServer.jar` to the build of 2026-10-08 (build 5936, version
  1.5.1-SNAPSHOT) from eQ-3: avoid a security counter update with invalid
  values.
  ([8be251d](https://github.com/OpenCCU/OpenCCU-Base/commit/8be251dab67c05c3dd9a5daa48d89558ad709acc),
  @cn-eq3)
* lower `Legacy.Client.Connection.Timeout` in the `crRFD.conf` template
  from 600 s to 30 s. Since `HMIPServer.jar` 1.5.2 this value alone is the
  connect timeout of the calls to registered XML-RPC clients (before, the
  smaller of it and `Legacy.Client.Socket.Timeout`), so a call to a client
  on a host that does not answer at all (e.g. switched off) could wait up
  to 10 minutes for the connection; now it gives up after 30 s
  ([#361](https://github.com/OpenCCU/OpenCCU-Base/pull/361), @jens-maus).

## Older versions

Changes of earlier versions are only recorded in the git history of this
repository.
