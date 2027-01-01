# rfd ChangeLog

Changes of `rfd`, the BidCos-RF interface process. Newest version first. Up
to 2.6.8 the entries include the changes of the libraries it is built with;
since then these are in the changelogs of the libraries
(`src/lib*/CHANGELOG.md`).

Changes not yet released are collected under `Unreleased` and get the
version and date with the next version bump (`version.sh` and
`generated-rfd-version.h`).

## Unreleased

* use another interface for a device with roaming enabled while its own is not
  connected: rfd only changed the interface of a device when another one
  received it, so commands kept going to a radio module or LAN gateway that
  was gone, and the device was reported as unreachable. rfd now takes the
  connected interface with the best known RSSI, including the AES settings
  of the device, and returns to the previous one when that is back, unless
  another one has received the device in the meantime. A device is only
  moved to an interface that accepts it, is not just being restored after a
  new connection and supports its burst type, and not during a firmware
  update; if the previous interface could not remove the device, rfd tries
  it again. The first frame such a device sends to another interface is no
  longer lost. If a radio module or LAN gateway does not answer while rfd
  restores the channel authentication after a new connection, the restore is
  repeated. A USB interface is connected again if a message could not be
  written to it. A device that leaves an interface while that is restored is
  no longer registered there again, and does not end the restore for the
  other devices, and a gateway that was only unreachable is told to forget
  it. AES settings changed during a restore are no longer overwritten by the
  previous ones. A frame received while rfd waits for an answer of a radio
  module or LAN gateway no longer holds up that answer. For a device without
  roaming a command now fails at once instead of after 4 seconds
  ([#567](https://github.com/OpenCCU/OpenCCU-Base/pull/567), cf.
  [OpenCCU#4869](https://github.com/OpenCCU/OpenCCU/issues/4869),
  @jens-maus)
* add the optional setting `ConnectionStateFile` for an interface of the type
  `CCU2` in `rfd.conf`: a file that contains `0` while the radio module is not
  reachable, e.g. `/sys/class/hb-rf-eth/hb-rf-eth/is_connected` for a module
  connected via HB-RF-ETH. multimacd keeps its device open in that case, so
  `listBidcosInterfaces` reported the interface as connected
  ([#567](https://github.com/OpenCCU/OpenCCU-Base/pull/567),
  cf. [OpenCCU#4869](https://github.com/OpenCCU/OpenCCU/issues/4869), @jens-maus)
* fix AES not being switched on for the channels of a device if a radio module or
  LAN gateway did not tell which of them use it
  ([#567](https://github.com/OpenCCU/OpenCCU-Base/pull/567), @jens-maus)
* fix AES being switched off for channel 0 of a device in a radio module or LAN
  gateway although another channel uses it, when the settings of the device
  were set again, e.g. after a new connection, or AES was switched off for
  one of several channels. It is now also switched on there if only the other
  channel already uses it
  ([#567](https://github.com/OpenCCU/OpenCCU-Base/pull/567),
  [#576](https://github.com/OpenCCU/OpenCCU-Base/pull/576), @jens-maus)
* fix a device keeping roaming until the next start of rfd after it was
  switched off with `setBidcosInterface`.
  ([#567](https://github.com/OpenCCU/OpenCCU-Base/pull/567), @jens-maus)
* fix a radio module or LAN gateway staying connected without working until rfd
  or the gateway was restarted, if it did not answer when rfd set its BidCoS
  address at the start: commands to its devices failed at once and their
  messages were dropped. rfd now restores the radio module, or connects the
  LAN gateway again, in the background until it answers. This also applies to a
  radio module that does not answer after its own restart
  ([#584](https://github.com/OpenCCU/OpenCCU-Base/pull/584),
  fixes [#583](https://github.com/OpenCCU/OpenCCU-Base/issues/583),
  @hobbyquaker)
* fix a LAN gateway missing until the next start of rfd, if it was connected but
  did not answer one of the first commands when rfd started. rfd now keeps it
  and connects it again in the background until it answers, as it does for a
  gateway that is not there yet
  ([#589](https://github.com/OpenCCU/OpenCCU-Base/pull/589),
  fixes [#588](https://github.com/OpenCCU/OpenCCU-Base/issues/588),
  @hobbyquaker)
* fix a LAN gateway being disconnected and connected once more, if rfd had
  connected it again in the background while it was still starting
  ([#589](https://github.com/OpenCCU/OpenCCU-Base/pull/589), @jens-maus)
* fix a radio module or LAN gateway working without the AES keys until its next
  connection or the next start of rfd, if it did not answer when rfd set them
  at the start: devices with a security key of their own did not work with it.
  rfd now restores the radio module, or connects the LAN gateway again, in the
  background until the keys are set, as it does for the BidCoS address
  ([#606](https://github.com/OpenCCU/OpenCCU-Base/pull/606), @jens-maus)

## 2.7.2 (2026-12-21)

* apply approved BidCos-RF gateway serial replacements when starting,
  retaining each device's roaming setting; a device whose file cannot be
  written keeps its previous gateway. Device files are replaced atomically,
  so a device is no longer missing at the next start if rfd stopped while
  saving it. `setBidcosInterface` writes the device file before it reports
  success; if the file cannot be written it returns an error and the device
  keeps its previous interface, instead of returning to it at the next start
  ([#485](https://github.com/OpenCCU/OpenCCU-Base/pull/485), fixes [OpenCCU#4871](https://github.com/OpenCCU/OpenCCU/issues/4871), @virgin09, @jens-maus)
* fix a LAN gateway (HM-LGW) that is not reachable when rfd starts running
  without the devices assigned to it once it connects: rfd removed a device
  from the gateway's device list when it could not register it with the
  gateway, so the gateway never got the link peer entries and AES channel
  settings of its devices until rfd was restarted with the gateway
  reachable. A device deleted or moved to another interface while the
  gateway was not connected was registered with it again on the next
  connect. While a gateway is not connected, rfd now keeps its device list
  up to date and registers the devices with their AES settings once the
  connection is up. A device that the gateway or radio module refuses when
  its devices are registered again after a reconnect or reset is now
  dropped, as when it is added, instead of making rfd reconnect over and
  over without bringing the interface back.
  ([#514](https://github.com/OpenCCU/OpenCCU-Base/pull/514),
  cf. [#383](https://github.com/OpenCCU/OpenCCU-Base/issues/383), @jens-maus)

## 2.7.1 (2026-11-18)

* fix a LAN gateway (HM-LGW) that is not reachable when rfd starts being
  given up for good: rfd dropped the interface when its first connection
  failed, so a gateway that starts slower than rfd, e.g. after a power cut,
  stayed away until rfd was restarted, and with the gateway as its only
  interface rfd exited. A gateway that does not answer at all kept rfd's
  start waiting for about 127 s. rfd now keeps the interface and connects it
  in the background with the usual reconnect, and gives up a connection
  attempt after 10 s.
  (fixes [#383](https://github.com/OpenCCU/OpenCCU-Base/issues/383), @hobbyquaker)
* fix rfd's RPC server hanging for about two minutes at a time while a LAN
  gateway (HM-LGW) does not answer at all, e.g. switched off or unplugged:
  every reconnect attempt held a lock that `listBidcosInterfaces` waits for,
  and with it every RPC call behind it, until the kernel gave up on the
  connection after about 127 s. The WebUI, the logic layer and the add-ons
  became sluggish for as long as the gateway stayed away. The connection is
  now made without holding that lock.
  (fixes [#375](https://github.com/OpenCCU/OpenCCU-Base/issues/375), @hobbyquaker)

## 2.7.0 (2026-11-16)

* add the option `-v` / `--version`, which prints the version of rfd and the
  versions of the OpenCCU-Base libraries it uses (libXmlRpc, libxmlparser,
  libhsscomm, libelvutils, libLanDeviceUtils, libUnifiedLanComm), as reported
  by the loaded libraries. The libraries now have versions of their own.
  ([#294](https://github.com/OpenCCU/OpenCCU-Base/pull/294), @jens-maus)

## 2.6.8 (2026-11-01)

* fix a request to the radio module getting the answer of another one: when
  two system commands or two BidCoS requests were sent to the coprocessor at
  the same time, the second overwrote the first while it waited for its
  answer, so the first caller got the second caller's answer (e.g.
  `getDutyCycle()` succeeding without a value) and the second one timed out.
  Requests of each kind are now sent one after the other, and a second
  request waits for the first instead of failing.
  ([#282](https://github.com/OpenCCU/OpenCCU-Base/pull/282),
  fixes [#179](https://github.com/OpenCCU/OpenCCU-Base/issues/179),
  @jens-maus)
* fix a logic layer (e.g. ReGaHss) that registers after a device replacement
  getting `deleteDevices` for the old device instead of `replaceDevice`, so
  that it lost the names, rooms and programs of that device: the replacement
  check of rfd always answered "not replaced", a replacement was only known
  after a restart, and `replaceDevice` was sent to every registered receiver.
  A replacement is now known at once, also for a device replaced more than
  once, and only the registering receiver gets `replaceDevice(old, new)`.
  ([#283](https://github.com/OpenCCU/OpenCCU-Base/pull/283),
  fixes [#169](https://github.com/OpenCCU/OpenCCU-Base/issues/169),
  @jens-maus)
* handle SIGTERM and SIGINT with a clean shutdown: rfd was killed by the
  default action when the init system or monit stopped it, so a device save
  still pending was lost and the radio module or LAN gateway was not closed.
  A signal now ends the main loop, timers already due (e.g. a device save
  requested by the last RPC call) are run, and the interfaces are closed.
  The receive threads of HM-CFG-USB and HM-CFG-LAN are now stopped before
  their interface is destroyed, which also fixes an abort of libusb and a
  deadlock in `StopInterface()`.
  ([#255](https://github.com/OpenCCU/OpenCCU-Base/pull/255),
  fixes [#164](https://github.com/OpenCCU/OpenCCU-Base/issues/164),
  @hobbyquaker)
* fix the RPC server no longer answering, or rfd aborting, once one of its
  sockets got a file descriptor of 1024 or more: `select()` writes past its
  descriptor set for such descriptors. rfd (libXmlRpc, the serial port and
  socket wrappers and the HM-CFG-LAN discovery) now waits with `poll()`.
  ([#285](https://github.com/OpenCCU/OpenCCU-Base/pull/285),
  fixes [#178](https://github.com/OpenCCU/OpenCCU-Base/issues/178),
  @jens-maus)
* an interrupted `select()` (e.g. by the stop signal) is no longer logged as
  an error. ([#281](https://github.com/OpenCCU/OpenCCU-Base/pull/281),
  @jens-maus)

## 2.6.7 (2026-10-31)

* fix the RSSI of a device's acknowledgement (`RSSI_PEER`, `rssiInfo`) being
  wrong, e.g. -216 instead of -40 dBm on ARM and +40 on x86_64: the send
  status of the radio module is now read as a signed byte.
  ([#254](https://github.com/OpenCCU/OpenCCU-Base/pull/254),
  fixes [#185](https://github.com/OpenCCU/OpenCCU-Base/issues/185),
  @hobbyquaker)
* fix rfd using a full CPU core and still reporting the interface as
  connected when the serial device of the radio module hung up (end of file,
  e.g. an unplugged USB serial adapter): end of file is now handled like a
  read error, logged once and reported as not connected until a read
  succeeds again.
  ([#264](https://github.com/OpenCCU/OpenCCU-Base/pull/264),
  fixes [#162](https://github.com/OpenCCU/OpenCCU-Base/issues/162),
  @hobbyquaker)
* fix an RPC call with fewer arguments than the method expects (e.g.
  `setVolatileMetadata("x")`) reading freed memory and possibly crashing rfd.
  Methods whose arguments are all required (e.g. `getParamset`, `putParamset`,
  `getValue`, `setValue`, `getMetadata`) now answer with the fault -1
  "Insufficient parameters.".
  ([#271](https://github.com/OpenCCU/OpenCCU-Base/pull/271),
  fixes [#167](https://github.com/OpenCCU/OpenCCU-Base/issues/167),
  @jens-maus)
* correct the list of log levels in the sample `rfd.conf` (default 3 =
  NOTICE). ([#277](https://github.com/OpenCCU/OpenCCU-Base/pull/277),
  fixes [#8](https://github.com/OpenCCU/OpenCCU-Base/issues/8), @jens-maus)

## 2.6.6 (2026-10-30)

* fix `setBidcosInterface()` with an interface that is not configured (a
  typo, an interface removed from `rfd.conf`, a replaced HM-LGW) storing that
  interface for the device while using the default interface: such a call is
  now answered with the fault -2 "Unknown interface" and changes nothing.
  ([#272](https://github.com/OpenCCU/OpenCCU-Base/pull/272),
  fixes [#174](https://github.com/OpenCCU/OpenCCU-Base/issues/174),
  @jens-maus)
* fix events (key presses, status reports, duty cycle) getting lost under
  load: the unread input of the serial device was discarded before every
  command to the radio module.
  ([#274](https://github.com/OpenCCU/OpenCCU-Base/pull/274),
  fixes [#173](https://github.com/OpenCCU/OpenCCU-Base/issues/173),
  @hobbyquaker)
* fix the event dispatcher thread of a receiver being joined twice when the
  receiver was removed, and the main loop hanging when a receiver was removed
  right after it was added (libelvutils).
  ([#269](https://github.com/OpenCCU/OpenCCU-Base/pull/269),
  fixes [#161](https://github.com/OpenCCU/OpenCCU-Base/issues/161),
  @jens-maus)

## 2.6.5 (2026-10-30)

* fix a read past the end of the duty cycle threshold map when the radio
  module reported a duty cycle of 100 %. The thresholds and `DUTY_CYCLE`
  events are unchanged.
  ([#266](https://github.com/OpenCCU/OpenCCU-Base/pull/266),
  fixes [#172](https://github.com/OpenCCU/OpenCCU-Base/issues/172),
  @jens-maus)
* fix rfd hanging at start at 100 % CPU when a line of `rfd.conf` or of the
  key and address files had 256 characters or more (libelvutils).
  ([#263](https://github.com/OpenCCU/OpenCCU-Base/pull/263),
  fixes [#177](https://github.com/OpenCCU/OpenCCU-Base/issues/177),
  @jens-maus)
* fix a wrong conversion of long strings to unsigned integers (used by the
  HM-OU-LED16 at channel set-up) in libhsscomm.
  ([#268](https://github.com/OpenCCU/OpenCCU-Base/pull/268),
  fixes [#168](https://github.com/OpenCCU/OpenCCU-Base/issues/168),
  @jens-maus)

## 2.6.4 (2026-10-29)

* fix rfd terminating (SIGABRT) on a JSON value whose last member is empty,
  e.g. `USER_COLOR` or `USER_PROGRAM` of the HM-LC-RGBW-WM set from the
  WebUI's RGBW dialog with its last field left empty. Such a member is now
  taken as an empty value.
  ([#260](https://github.com/OpenCCU/OpenCCU-Base/pull/260),
  fixes [#175](https://github.com/OpenCCU/OpenCCU-Base/issues/175),
  @jens-maus)

## 2.6.3 (2026-10-28)

* remove the RPC method `exit` from normal builds: it stopped rfd without
  any parameter or authentication for every client that could reach its
  port. It is only compiled in with `DEBUG_SHUTDOWN`.
  ([#258](https://github.com/OpenCCU/OpenCCU-Base/pull/258),
  fixes [#163](https://github.com/OpenCCU/OpenCCU-Base/issues/163),
  @jens-maus)
* fix the AES policy of the channels not being restored after a coprocessor
  re-init (a LAN gateway reconnect, a module restart), so that events of a
  remote with AES active were rejected until the next restart.
  ([#211](https://github.com/OpenCCU/OpenCCU-Base/pull/211),
  fixes [#165](https://github.com/OpenCCU/OpenCCU-Base/issues/165),
  @hobbyquaker)
* fix a logic layer that accepts a connection but never answers freezing rfd
  (init callbacks) or making it grow by a thread and a socket for every
  callback (asynchronous callbacks): these calls now time out after 30 s
  (libhsscomm).
  ([#207](https://github.com/OpenCCU/OpenCCU-Base/pull/207),
  fixes [#170](https://github.com/OpenCCU/OpenCCU-Base/issues/170);
  [#208](https://github.com/OpenCCU/OpenCCU-Base/pull/208),
  fixes [#171](https://github.com/OpenCCU/OpenCCU-Base/issues/171),
  @hobbyquaker)
* fix crashes (SIGSEGV) of the RPC server on a nested `system.multicall`, on
  invalid length fields of a BIN-RPC request and on deeply nested values,
  each reachable with a single unauthenticated request (libXmlRpc). Nesting
  is now limited to 64 levels.
  ([#138](https://github.com/OpenCCU/OpenCCU-Base/pull/138),
  [#140](https://github.com/OpenCCU/OpenCCU-Base/pull/140),
  [#189](https://github.com/OpenCCU/OpenCCU-Base/pull/189), @jens-maus)

## 2.6.2 (2026-10-03)

* report a serial device with a persistent read error (e.g. a hung up
  `/dev/mmd_bidcos` after a restart of multimacd) as not connected in
  `listBidcosInterfaces()`.
  ([#116](https://github.com/OpenCCU/OpenCCU-Base/pull/116), @jens-maus)

## 2.6.1 (2026-10-03)

* fix rfd crashing on every restart of multimacd: a failed `read()` of the
  serial device was taken as 4 GiB of data. A read error is now logged once
  and rfd keeps running. ([#115](https://github.com/OpenCCU/OpenCCU-Base/pull/115),
  @jens-maus)
* fix a crash of the RPC client when a reconnect to a logic layer failed
  (libXmlRpc). ([#27](https://github.com/OpenCCU/OpenCCU-Base/pull/27),
  fixes [OpenCCU/OpenCCU#4138](https://github.com/OpenCCU/OpenCCU/issues/4138),
  @jens-maus)
* fix unsafe array handling and missing read checks in libxmlparser.
  ([#29](https://github.com/OpenCCU/OpenCCU-Base/pull/29), @jens-maus)

## 2.6.0 (2026-09-06)

* fix AES for BidCos devices.
  ([#4](https://github.com/OpenCCU/OpenCCU-Base/pull/4), @jp112sdl)
* improve the reconnect of a LAN gateway (HM-LGW): recover from failed
  reconnects, synchronize the lifetime of the gateway controller during a
  reconnect, and match the gateway serial case-insensitively between
  connection and status.
  ([#13](https://github.com/OpenCCU/OpenCCU-Base/pull/13),
  [#16](https://github.com/OpenCCU/OpenCCU-Base/pull/16),
  [#17](https://github.com/OpenCCU/OpenCCU-Base/pull/17),
  @virgin09, @jens-maus)
* wait with `poll()` instead of `select()` in the LAN gateway connection
  handling (libUnifiedLanComm).
  ([homematicip/OpenCCU-Base#7](https://github.com/homematicip/OpenCCU-Base/pull/7),
  @jens-maus)
* update libxmlparser to version 1.13.
  ([#19](https://github.com/OpenCCU/OpenCCU-Base/pull/19), @jens-maus)
* build with CMake.
  ([homematicip/OpenCCU-Base#3](https://github.com/homematicip/OpenCCU-Base/pull/3),
  @jens-maus)

## Older versions

rfd 2.5.1 and earlier are the versions of eQ-3's OCCU. Their changes are
only recorded in the git history of this repository.
