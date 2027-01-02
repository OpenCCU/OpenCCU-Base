# AGENTS.md – OpenCCU-Base

Guidance for AI coding agents working in this repository. Human contributors
should start with [README.md](README.md).

## Project overview

OpenCCU-Base holds the source code and prebuilt artifacts of the eQ-3 CCU
components that [OpenCCU](https://github.com/OpenCCU/OpenCCU) builds into its
images: the BidCoS-RF daemon `rfd`, the BidCoS-Wired daemon `hs485d`, their
libraries (`libXmlRpc`, `libelvutils`, `libhsscomm`, `libUnifiedLanComm`, …),
`multimacd`, the Tcl modules, the WebUI, device types and firmware. The
closed-source components (ReGaHss, the HmIP server) are shipped as binaries
only; `src/ReGaHss/` and `src/hmipserver/` contain just a `README.md` and
their changelog.

OS-level changes (Buildroot, kernel, init scripts such as `S61rfd`, packages)
belong in [OpenCCU/OpenCCU](https://github.com/OpenCCU/OpenCCU), which picks up
this repository through its `openccu-base` package.

## Build and test

```bash
cmake --preset x86_64-linux-gnu -DDEPLOY_TO_REPO=OFF   # configure (also aarch64-linux-gnu, arm-linux-gnueabihf, i686-linux-gnu)
cmake --build --preset x86_64-linux-gnu --target rfd   # build one target (rfd, hs485d, XmlRpc, elvutils, …)
make build-x86_64-linux-gnu                             # configure + build everything for one platform
python3 tests/test-components.py                       # build/install selection tests
node --test tests/webui/test-proofandsetvalue.js       # WebUI ProofAndSetValue() tests
node --test tests/webui/test-rega-escapestring.js      # WebUI ReGa.escapeString() tests
node --test tests/webui/test-translate.js               # WebUI translateString() tests
node --test tests/webui/test-programs-else-rule.js     # WebUI program editor ELSE rule tests
node --test tests/webui/test-program-sort.js           # WebUI program editor drag and drop sorting tests
node --test tests/webui/test-counter-programs.js       # WebUI/hm_autoconf: conditions of the internal programs of counters and displays, their repair in hm_startup
node --test tests/webui/test-easymode-profiles.js       # WebUI direct links: detection of the profile of a saved link (SWITCH/SHUTTER_CONTACT)
node --test tests/webui/test-channel-last-change.js     # WebUI "Status und Bedienung": refresh of a channel and the time of its last change
node --test tests/webui/test-dialog-drag.js             # WebUI dialogs stay reachable while they are dragged
node --test tests/webui/test-dialog-pages.js            # WebUI dialogs: IDs, pages and jsfiles.txt fit together
node --test tests/webui/test-program-edit-lock.js      # WebUI program editor lock: one editor per CCU (tabs/browsers)
node --test tests/webui/test-extended-description.js   # WebUI getExtendedDescription() tests
node --test tests/webui/test-lgw-serial.js             # WebUI LAN gateway serial number check tests
node --test tests/webui/test-bidcos-gateway-assignment.js    # WebUI BidCos-RF interface assignment: unknown and pending gateways, correction, device list
node --test tests/webui/test-bidcos-gateway-configuration.js # WebUI BidCos-RF gateway configuration (Tcl): approved serial replacements, rfd.conf header
node --test tests/webui/test-bidcos-gateway-filter.js        # WebUI BidCos-RF interface assignment: sorting and filters of the devices
node --test tests/webui/test-device-rssi.js               # WebUI RSSI values of BidCos-RF devices in the device list: used gateway, roaming, linked devices
node --test tests/webui/test-syslog-server.js          # WebUI syslog server address check tests (JS and Tcl)
node --test tests/webui/test-firmware-refresh.js       # WebUI device firmware: read again after adding/deleting one (JS and Tcl)
node --test tests/webui/test-file-button.js            # WebUI file upload button markup tests (Tcl)
node --test tests/webui/test-error-pages.js            # WebUI "please wait" error pages: hint without translation, readiness check
node --test tests/webui/test-multimode-input.js        # WebUI multi mode input channels: rows of the operation mode per channel (Tcl)
node --test tests/webui/test-edit-script.js            # WebUI script editor: the stored script is HTML encoded into its textarea
node --test tests/webui/test-linkpeerlist.js           # WebUI list of direct links: merged sender/receiver cells, hidden internal keys (Tcl)
node --test tests/webui/test-link-channel-filter.js     # WebUI channel list for a new direct link: filters for function and room are kept
node --test tests/webui/test-link-list-filter.js        # WebUI list of direct links: filter row, merged cells of the links shown
node --test tests/webui/test-devicelist-tree.js        # WebUI device list: tree state, its footer button and the name filter
node --test tests/webui/test-list-filter.js            # WebUI device list and channel selection: filter for devices and channels without a room or function
node --test tests/webui/test-device-pending.js         # WebUI device list: hourglass of devices and channels without a status since the start
node --test tests/webui/test-programlist.js            # WebUI program list: setting to show system internal programs, column of the last save
node --test tests/webui/test-insert-value.js           # WebUI dialog for the value of a program activity: editor preset with the value
node --test tests/webui/test-logging-levels.js         # WebUI logging settings: log levels of rfd/hs485d while not running (Tcl)
node --test tests/webui/test-statusdisplay-defaults.js  # WebUI status display presets of program activities match their dialog
node --test tests/webui/test-program-visibility.js      # WebUI program list and favorites: programs set visible/operable
node --test tests/webui/test-room-function-channels.js  # WebUI status pages of rooms and functions: which channels are listed (assigned alarm variable)
node --test tests/webui/test-control-no-paramset.js      # WebUI channel lists: controls whose device configuration cannot be read
node --test tests/webui/test-action-parameters.js       # WebUI: starting a program, sorting the own system variables and the name check pass parameters of actions
node --test tests/webui/test-action-levels.js           # WebUI: levels of the actions of /esp, rules for operating objects and changing favorite lists
node --test tests/webui/test-config-pages.js            # WebUI: sessions of the Tcl pages of the device configuration, files of the profile templates
node --test tests/webui/test-hmip-display-text.js       # WebUI HmIP display tile texts (MAIN_TEXT/SUB_TEXT): UTF-8, 16 characters, "?" beyond Latin-1
node --test tests/webui/test-hmip-weekly-program.js     # HmIP weekly editor astro selection and entry limits
node --test tests/webui/test-rega-encode.js            # WebUI ReGa.encode(): characters beyond ISO-8859-1 as "?"
node --test tests/webui/test-internet-check.js          # WebUI advanced settings: switching the internet check resumes it in monit (Tcl)
node --test tests/webui/test-led-brightness.js          # WebUI advanced settings: brightness of the radio LED (Tcl)
node --test tests/webui/test-extern-libs.js             # WebUI libraries: Prototype keeps Array.prototype.reduce (CodeMirror 6), versions, spectrum keeps its value
node --test tests/webui/test-script-check.js           # WebUI script dialogs: syntax check, execution and marker of the reported error
node --test tests/webui/test-script-lint.js            # WebUI script editor: strings and "!" comments as ReGa reads them, local warnings, brace pairs
node --test tests/webui/test-program-notes.js           # WebUI program editor: notes of branches, conditions and activities
node --test tests/webui/test-print.js                   # WebUI print view: script lines, time module lines, ESP actions, texts, print buttons
node --test tests/webui/test-condition-any-value.js     # WebUI program editor: condition "any value" of programs: space before its selection, name of its data point (editor, print, program list)
node --test tests/webui/test-missing-interface.js       # WebUI channels whose interface no longer exists: hint in the program editor, room view stays complete
node --test tests/webui/test-sysvar-selection-filter.js # WebUI system variable selection: saved filters applied while loading, variable type filter kept
node --test tests/webui/test-text-edit.js               # WebUI names and descriptions edited by a click: HTML encoded output, input fields with the text as value
node --test tests/webui/test-sync-xhr.js                # WebUI: no more synchronous XMLHttpRequests than tests/webui/sync-xhr/baseline.json (update: node tests/webui/sync-xhr/scan.js --update)
node --test tests/webui/test-load-text-resource.js      # WebUI: language files, header and main menu are loaded without synchronous requests
node --test tests/webui/test-homematic-preload.js       # WebUI: homematic.preload() keeps the results of the requests of the start
node --test tests/webui/test-homematic-send.js          # WebUI: homematic.send() sends requests that write in order without blocking; a synchronous request that follows sends the waiting ones first, synchronously unless they have a callback
node --test tests/webui/test-json-parser.js            # WebUI parser of the JSON API requests: values, escapes, errors, long requests (Tcl)
node --test tests/webui/test-sticky-header.js           # WebUI lists: titles and filter row in the sticky head (table.StickyHeader), filter menus inside the window
node --test tests/webui/test-ui-button.js               # WebUI UI.Button: frame and clickable face keep the same size
node --test tests/webui/test-list-position.js           # WebUI lists: scroll position kept on the way back and on a reload, top when opened from the menu
python3 tests/test-hm-scripts.py                       # bin/hm_* equal src/webui/rega/bin/hm_*
python3 tests/test-devicetypes.py                      # device XMLs parse, devdescr images exist
python3 tests/test-changelog-links.py                  # changelog link check tests
python3 tests/test-ssdpd.py                            # ssdpd: delay of the answers to searches (needs a C++ compiler)
python3 scripts/check-changelog-links.py origin/main   # new changelog entries link their change
```

Always pass `-DDEPLOY_TO_REPO=OFF` (or use the `Makefile`), otherwise the build
copies its output into `bin/`, `lib/`, … of the working tree.

CI (`.github/workflows/ci.yml`) builds all four platforms in Debian bookworm.
A green CI run proves that the code compiles, not that it works: the daemons
need a radio module or LAN gateway to run. Test behaviour with a small harness
against the real sources (ASan/UBSan/TSan where it fits) and report honestly
what you could and could not test.

## Hard rules

- **Keep line endings and encodings.** Many sources use CRLF, many are
  Latin-1 (ISO-8859-1), some files mix both. Edit them byte-preserving (e.g. a
  small Python script working on bytes) and check `git diff` for stray `^M`
  changes or re-encoded umlauts. Never convert a whole file.
- **Do not hand-edit generated or prebuilt files.** `www/webui/webui.js` is
  generated from `src/webui/www_source/` (`create_webui_js.tcl`,
  `utf82ansi.py`). The prebuilt `libXmlRpc`/`libxmlparser` in `lib/` are
  regenerated by `.github/workflows/update-prebuilt-libraries.yml` after a merge.
  The other built files in `bin/<platform>/`, `lib/<platform>/`, `www/`,
  `firmware/rftypes/`, `firmware/hs485types/` and `usr/lib/tcl8.2/homematic/`
  are updated only by the release preparation (see Releases); a pull request
  changes their sources in `src/`. Never commit `build/`.
- **ReGa scripts:** `hm_autoconf`, `hm_deldev` and `hm_startup` are edited in
  `src/webui/rega/bin/` (Latin-1, mode 0755); their changes go into the `webui`
  changelog. `bin/` holds byte-exact copies, which OpenCCU installs: copy each
  changed script with `cp -p src/webui/rega/bin/<script> bin/<script>` in the
  same pull request (a build with `DEPLOY_TO_REPO=ON` does the same);
  `tests/test-hm-scripts.py` fails otherwise.
- **Component versions:** every program and library under `src/` has a
  version, kept in `version.sh` (the daemons, `hss_led`, `ssdpd`, `eq3configd`,
  `eq3configcmd`, `crypttool`, `SetInterfaceClock`, `hs485dLoader`,
  `libhsscomm`, `libelvutils`, `libLanDeviceUtils`, `libUnifiedLanComm`,
  `libeq3config`), in `MODULE_VERSION` (`eq3_char_loop`, `bcm2835_raw_uart`),
  in the Tcl package version (`tclrega`, `tclrpc`, `tcl_homematic`) or in the
  library's version header (`XMLRPC_VERSION_NUMBER` in `xmlrpc_version.h` of
  `libXmlRpc`, `XMLPARSER_VERSION_NUMBER` in `xmlparser_version.h` of
  `libxmlparser`, kept equal to `@version` in `xmlParser.h`).
  A user-visible change raises it (a fix the patch level, a new function the
  minor version), either in the same pull request or in a collected bump.
  CMake generates the header from `version.sh` with `openccu_version_header()`;
  only `rfd` and `hs485d` keep a committed
  `src/<daemon>/generated-<daemon>-version.h`, which is bumped together with
  `version.sh`. Never give the shared libraries a CMake `VERSION` or
  `SOVERSION`: their SONAME must stay the plain `lib<name>.so`, which ReGaHss
  and the OpenCCU packaging load. Each library returns its version from
  `<lib>_version()` (declared in `<lib>_version.h`); a program's `--version`
  (and `-v` where the option is free) prints its own version and the versions
  of the OpenCCU-Base libraries whose functions it calls, read from the loaded
  libraries (check with `nm -D --undefined-only`, not only the link line).
  A program links only the OpenCCU-Base libraries whose functions it calls.
- **Component changelogs:** every component under `src/` has a
  `CHANGELOG.md`. The one of the closed-source `ReGaHss` (`ChangeLog` up to
  R1.00.0388.0267) comes with its binaries from the Release workflow of the
  ReGaHss repository and is not edited here. A pull request with a
  user-visible change adds an entry under `## Unreleased` (create the heading
  at the top if it is missing) to the changelog of every component it
  changes, in the style of the existing entries: what was wrong or what is
  new, written for users, with links to the pull request and the fixed
  issue, and the GitHub user names of its human authors at the end of that
  parenthesis (`([#1](…), fixes [#2](…), @a, @b)`): the author of the pull
  request and the human co-authors of its commits. Every entry links at
  least one pull request, issue or commit on GitHub in that final
  parenthesis (a change from another repository links its pull request
  there, e.g. `[homematicip#15](…)`, or its commit); CI checks this for
  every new or reworded entry with `scripts/check-changelog-links.py`.
  Never name bots, AI agents or language models (e.g. `Copilot`,
  `github-actions[bot]`); for a pull request opened by one, name the human
  who requested it. A change of
  a library goes into the library's changelog, not into those of the
  programs using it. A version bump renames `## Unreleased` to
  `## <version> (<date>)`; for `webui`, `devicetypes` and `hmipserver`, which
  have no version of their own, the OpenCCU-Base release takes its place.
  The release workflow (`.github/workflows/release.yml`) builds the release
  notes from these changelogs with `scripts/changelog-sections.py`, so keep
  the `## <version> (<YYYY-MM-DD>)` / `## Unreleased` headings and `* ` list
  entries. The release notes show every entry as one line: the title of its
  pull request followed by the parenthesis at the end of the entry, so keep
  the links and authors in that final parenthesis. Links and authors that
  are added to or changed in an already released entry do not list it again.
- WebUI, Tcl and ReGa code must escape every user-controlled value.
- **Rights of the WebUI actions:** a page of `src/webui/rega/www/esp/` runs an
  action only for the level listed at its top; an action that is not listed is
  for administrators. An action that guests or users need is added to that
  list and to `tests/webui/test-action-levels.js`, and checks itself which
  objects such a user may change (`CheckOperate()` and `CheckFavoriteList()`
  in `esp/system.fn`). Their requests pass data only (declarations with
  constant values), ReGaHss refuses scripts from them.
- **Sessions of the Tcl pages:** a page of `src/webui/www/config` asks for the
  session with the level it needs (`session_requestisvalid <level>`) before it
  uses anything of the request for a path, a file or a command, and writes
  values of a request into a Tcl file as data (`list`).
  `tests/webui/test-config-pages.js` lists the pages that answer without a
  session, with the reason.
- **No new synchronous requests in the WebUI.** New code calls
  `homematic(method, params, callback)` with a callback and sends no
  `asynchronous: false`/`async: false` request: a synchronous request blocks
  the page until the CCU has answered. A request that only writes and whose
  answer nothing waits for goes through `homematic.send(method, params)`,
  which keeps the order of the calls; what has to happen after it, like
  loading a page that reads what was written, goes into its callback or
  into `homematic.whenSent(callback)`. `tests/webui/test-sync-xhr.js` counts
  them per source file; `tests/webui/sync-xhr/trace.js` shows the ones a
  browser really sends on a running WebUI, and
  `localStorage.setItem("webui.debugSyncXHR", "1")` logs them with their
  caller in the console of the browser.
- Changes to the closed-source binaries come from eQ-3; do not patch them.

## Commits, pull requests and comments

- The author of every commit is the human who requested or made the change
  (their name and e-mail address in `user.name`/`user.email`), never a tool or
  an AI assistant.
- Commit messages, pull request titles and descriptions, issue and pull request
  comments and review replies must not mention or credit AI tools or language
  models: no `Co-Authored-By` trailers for tools, no "generated with/by" lines
  or footers, no links to agent sessions.
- Write in English. Subjects follow this repository's style: the affected
  component(s), a colon and a lowercase imperative description, e.g.
  `rfd: …`, `libelvutils, hs485d: …`, `webui: …`. Reference the issue
  (`Fixes #123`).
- One logical change per pull request. Pull requests are squash-merged.
- Fixes for issues found by external test suites name the issue and describe
  how the fix was verified (harness, sanitizer, before/after numbers).

## Releases

Releases are cut by maintainers; agents do not trigger them.

1. `.github/workflows/release-prepare.yml` (Release preparation, input: the
   release tag, optionally bump levels such as `hss_led=minor`) gives every
   component with unreleased changelog entries its version
   (`scripts/release-bump.py`), builds all components for all four platforms
   in Debian bookworm (`scripts/release-build.sh`), commits the built files
   and opens the pull request `release: <tag>` from `release/<tag>`.
2. Squash-merging that pull request starts `.github/workflows/release.yml`,
   which checks that nothing else was merged in between and creates the
   release draft with the notes from the component changelogs.
3. Publishing the draft creates the tag.

`scripts/release-bump.py --dry-run <tag>` shows the versions a release would
get. A version already raised by hand in a pull request (newer than the last
version in the changelog) is kept.
