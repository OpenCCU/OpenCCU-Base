# webui ChangeLog

Changes of the WebUI of the CCU (`src/webui`, installed to `www`). Newest
entries first.

The WebUI has no version of its own: changes not yet released are collected
under `Unreleased` and get the OpenCCU-Base release they are part of when it
is published.

## Unreleased

* the device firmware overview shows how far the transfer of a firmware to a
  HmIP device is: the part the device has confirmed in percent and bytes, the
  time of the last confirmation, and since when the transfer is paused (e.g.
  due to the duty cycle) or interrupted. Before, it only showed that the
  transfer runs, which can take days. The values come from the log of the HmIP
  server and need an OpenCCU version that enables these log messages; without
  them, the overview looks as before
  ([#616](https://github.com/OpenCCU/OpenCCU-Base/pull/616),
  refs [#573](https://github.com/OpenCCU/OpenCCU-Base/issues/573), @MichaelN0815)
* the program editor tells when the interface of a channel no longer exists,
  e.g. after an addon was removed or a backup was restored. The hint at the
  condition or activity names the interface and its ID and says what to check.
  If the interface is registered again with another ID, it says so. Before,
  there was only an error in the log
  ([#607](https://github.com/OpenCCU/OpenCCU-Base/pull/607),
  fixes [OpenCCU#4951](https://github.com/OpenCCU/OpenCCU/issues/4951), @jens-maus)
* "Status and control" shows all channels of a room or function again if the
  interface of one of them no longer exists. Before, the list ended at this
  channel ([#607](https://github.com/OpenCCU/OpenCCU-Base/pull/607), @jens-maus)
* the actions of the WebUI pages under `/esp` check the level of the logged
  in user themselves, where so far mostly the pages decided which functions
  they offer. Administrators are not affected. For the other users:
  - changes of the configuration (devices, channels, rooms, functions,
    programs, system variables, users) are for administrators only;
  - users and guests operate (set a value, start a program) what is set
    operable ("bedienbar", for a datapoint the setting of its channel; a
    program has to be visible, too), as "Status und Bedienung" and the
    favorites show it. Guests operate, of that, the entries of their own
    favorite lists that are not shown as status only;
  - users change and delete the favorite lists assigned to them alone,
    including name and description, as the list of the favorites offers it;
    a list that is also assigned to another user is changed by
    administrators, and only they assign a favorite list to other users;
  - reading the pages, the own account and the own settings stay as they are.

  An action that is not listed for a lower level at the top of its page is
  for administrators. If a favorite list gets another user while it is
  edited, saving it is refused with a hint and the editor stays open. A
  separator of a favorite list is deleted with the last list that has it.
  ([#602](https://github.com/OpenCCU/OpenCCU-Base/pull/602), @jens-maus)
* the interface assignment of the BidCos-RF devices ("LAN gateway
  configuration" in the control panel) can be sorted and filtered by name,
  serial number and gateway, with the same filters as in the device list. They
  are kept when the page is opened again, "Filter zurücksetzen" at the bottom
  of the window removes them. The head of the table stays visible while the
  page scrolls. "Übernehmen" for added, changed or deleted gateways is now
  "Speichern" next to "Zurück" at the bottom of the window, because it was
  often overlooked
  ([#603](https://github.com/OpenCCU/OpenCCU-Base/pull/603),
  fixes [OpenCCU#595](https://github.com/OpenCCU/OpenCCU/issues/595), @jens-maus)
* a text filter, e.g. in the device list, is empty again after "Filter
  zurücksetzen". Before, it showed the previous text for up to 5 minutes when
  it was opened again, and "Setzen" filtered by it once more
  ([#603](https://github.com/OpenCCU/OpenCCU-Base/pull/603), @jens-maus)
* a list wider than the window, e.g. the programs, the devices or the direct
  links with long names, now scrolls to the right in the list. Before, it
  widened the whole page: on tablets the page was shrunk and left the lower
  part of the screen empty, on a PC the right part could not be reached. The
  position in the list is kept while a program or device is edited
  ([#596](https://github.com/OpenCCU/OpenCCU-Base/pull/596),
  fixes [OpenCCU#4981](https://github.com/OpenCCU/OpenCCU/issues/4981), @jens-maus)
* unused code was removed: dialogs that nothing opened any more (e.g. the
  old user account dialog, the channel overview, "Skript erstellen" and
  "Systemvariable löschen") with their pages, styles and texts, the class
  `DialogBox`, two leftovers of the network settings and the unreachable
  selection of end devices (PC, PDA, CCU) of a favorites list. End devices
  already assigned are kept. Add-ons can no longer open these dialogs with
  `CreatePopup()`
  ([#595](https://github.com/OpenCCU/OpenCCU-Base/pull/595),
  fixes [OpenCCU#4798](https://github.com/OpenCCU/OpenCCU/issues/4798), @jens-maus)
* the old interface for PDAs under `/pda` was removed. It was no longer
  linked and could not be used, because the Tcl files it needs were missing
  ([#595](https://github.com/OpenCCU/OpenCCU-Base/pull/595),
  fixes [OpenCCU#4798](https://github.com/OpenCCU/OpenCCU/issues/4798), @jens-maus)
* the list of direct links can be filtered by the name and serial number of
  the sender and receiver and by the name and description of the link, with
  the same filters as in the device list. They are kept when a link is edited
  or deleted or the list is sorted, the links of a single channel or device
  have filters of their own. The print view contains only the links shown.
  Sorting the links of a single channel or device or editing or deleting one
  of them no longer opens the list with the links of all channels
  ([#592](https://github.com/OpenCCU/OpenCCU-Base/pull/592),
  fixes [OpenCCU#4983](https://github.com/OpenCCU/OpenCCU/issues/4983),
  [OpenCCU#246](https://github.com/OpenCCU/OpenCCU/issues/246), @jens-maus)
* text filters with double quotes or HTML code, e.g. in the device list, are
  shown as entered when the list is opened again
  ([#592](https://github.com/OpenCCU/OpenCCU-Base/pull/592), @jens-maus)
* the print button of the print view no longer crashes Safari on macOS. The
  button called print() within the click, Safari then crashed in its print
  preview; print() now runs only after the click has been handled
  ([#553](https://github.com/OpenCCU/OpenCCU-Base/pull/553),
  fixes [OpenCCU#4963](https://github.com/OpenCCU/OpenCCU/issues/4963), @MichaelN0815)
* the program editor no longer offers the script editor for a new activity
  without a selected type. A script entered there was stored, but never
  executed, and it was lost when "Skript" was selected afterwards. The link
  stays for activities that already have such a script, so that it can still
  be copied. An activity of the type "Skript" without a script now shows the
  button "Skript erstellen" instead of the link "...".
  ([#554](https://github.com/OpenCCU/OpenCCU-Base/pull/554),
  fixes [OpenCCU#4962](https://github.com/OpenCCU/OpenCCU/issues/4962), @MichaelN0815)
* dialogs can no longer be dragged completely out of the browser window,
  where they could neither be used nor dragged back. A part of the dialog
  now always stays in the window. It can still be moved partly aside, and a
  dialog higher than the window up to its lower edge, to reach the buttons
  there
  ([#591](https://github.com/OpenCCU/OpenCCU-Base/pull/591),
  fixes [OpenCCU#4998](https://github.com/OpenCCU/OpenCCU/issues/4998), @jens-maus)
* "Zeit- und Positionseinstellung" is moved as a whole when it is dragged.
  Only its content was moved within the dialog and was cut off
  ([#591](https://github.com/OpenCCU/OpenCCU-Base/pull/591),
  fixes [OpenCCU#4998](https://github.com/OpenCCU/OpenCCU/issues/4998), @jens-maus)
* the column "Letzte Änderung" in "Status und Bedienung" - "Geräte",
  "Räume" and "Gewerke" no longer shows the time of the first value a device
  reports after a start of the CCU as the time of a change. This happened if
  the WebUI, a program or a script had read the value before (also in vain)
  and got another one, usually the default 0 (`LastDPActionTime()` of the
  channel counts this as a change). The column now shows the latest
  `ValueChangeTimestamp()` of the visible datapoints of the channel, as for
  system variables, and "unverändert seit Start" until a value changes. For
  keys each press still counts, including the first one after the start. An
  open page still loads the control of a channel again with the first value
  reported
  ([#582](https://github.com/OpenCCU/OpenCCU-Base/pull/582),
  fixes [OpenCCU#4994](https://github.com/OpenCCU/OpenCCU/issues/4994), @jens-maus)
* direct links of a BidCos-RF contact with a switch actuator show the profile
  they were saved with: "Switch - on/off" with the direction "Open - off /
  Closed - on" or with a delay, and "Change signal" with any setting, were
  shown as "Unknown profile" or "Expert" when the link was opened again. The
  links themselves worked. Links with conditions which these profiles do not
  offer, e.g. to toggle the switch each time the contact opens, are still
  shown as "Expert".
  ([#581](https://github.com/OpenCCU/OpenCCU-Base/pull/581),
  fixes [OpenCCU#4991](https://github.com/OpenCCU/OpenCCU/issues/4991), @jens-maus)
* the counters of newly taught-in devices count again: with OpenCCU-Base
  3.89.15 and 3.89.16, the internal programs which the WebUI and
  `hm_autoconf` create for the energy, gas, water flow, rain and sunshine
  counters of a device, and for the number of service and alarm messages on
  a display, had a condition which was never met ("in the range of 0 and
  less than 0, trigger on change" instead of "greater than or equal to 0,
  trigger on update"), so that their system variables stayed unchanged.
  Programs already created this way are repaired at the next start by
  `hm_startup`, which writes their names to the log. For authors of scripts
  that create programs: ReGaHss resets the comparison and the trigger of a
  condition if its left value changes (since R1.00.0388.0270), so
  `ConditionType()` and `ConditionType2()` have to be set after
  `LeftValType()`, `LeftVal()` and `ConditionChannel()`.
  ([#579](https://github.com/OpenCCU/OpenCCU-Base/pull/579),
  fixes [OpenCCU#4989](https://github.com/OpenCCU/OpenCCU/issues/4989), @jens-maus)
* starting a program in "Status und Bedienung" and in the favorites,
  sorting the own system variables in the user settings and the check of a
  new name pass the parameters of an action of `/esp/system.htm` to ReGaHss
  instead of a script, like the other functions of these pages: the actions
  `ExecuteProgram` (only executes programs), `UserSortSysVarBuildTable` (the
  own system variables, or as administrator) and `checkName`. Needed for the
  ReGaHss versions following R1.00.0388.0291.
  ([#580](https://github.com/OpenCCU/OpenCCU-Base/pull/580), @jens-maus)
* the list of the programs in "Status und Bedienung" loads faster with many
  programs: the buttons of each program translated the whole page again when
  they were written, now only themselves. In a test with 300 programs, the
  list took 0.2 instead of 4 seconds in the browser.
  ([#540](https://github.com/OpenCCU/OpenCCU-Base/pull/540), @MichaelN0815)
* the device list shows the RSSI values of a BidCos-RF device for the gateway
  the device is assigned to. With several gateways or a direct link it could
  show those of any other gateway or of the linked device. If the device may
  change the gateway or its gateway has no value yet, the gateway with the
  best reception is used, for a guest among those with an assigned device. A
  gateway assigned in the device settings is used at once.
  ([#566](https://github.com/OpenCCU/OpenCCU-Base/pull/566),
  fixes [OpenCCU#2214](https://github.com/OpenCCU/OpenCCU/issues/2214), @jens-maus)
* a weekly time module keeps its Sunday: since OpenCCU-Base 3.89.15, the time
  module dialog saved the serial pattern "Wöchentlich" without the selected
  Sunday, so that "So" was no longer checked when the dialog was opened again
  and the program was not triggered on Sundays. With Sunday as the only
  weekday, the time module was saved without weekday and was due each day.
  The sunrise and sunset times of the preview of a time range had replaced
  the value of the Sunday. Weekly time modules with Sunday that were saved
  with such a version have to be opened and saved once more.
  ([#574](https://github.com/OpenCCU/OpenCCU-Base/pull/574), @jens-maus)
* the filters for rooms and functions of the device list and of the channel
  selection have an entry "(ohne Raum)" or "(ohne Gewerk)" ("(no room)", "(no
  function)"), which shows the devices or channels not assigned to any, also
  together with rooms or functions. "Close" of such a filter menu no longer
  removes the check marks of the active filter, so that a later "Set" no
  longer clears the filter. A room or function selected in the device list no
  longer filters the channel selection too and vice versa: each keeps its own
  filter.
  ([#570](https://github.com/OpenCCU/OpenCCU-Base/pull/570),
  fixes [OpenCCU#688](https://github.com/OpenCCU/OpenCCU/issues/688), @jens-maus)
* a new direct link: the filters for function and room of the channel list
  are kept for the selection of the link partner and the next new link, until
  they are reset or the WebUI is loaded again. Before, all filters were lost
  with each step. The other filters, e.g. for the name or sender/receiver,
  are still not kept, as the link partner is another device. A filter for a
  room, function or name with `&`, `<` or `>` shows its channels instead of
  an empty list.
  ([#569](https://github.com/OpenCCU/OpenCCU-Base/pull/569),
  fixes [OpenCCU#940](https://github.com/OpenCCU/OpenCCU/issues/940), @jens-maus)
* the list of direct links no longer shows the internal keys of BidCos-RF
  actuators as links of an unknown device ("Unbekanntes Gerät", marked as
  broken, with a button to delete it), e.g. the second key of an
  HM-LC-Sw1PBU-FM or HM-LC-Bl1PBU-FM, as it did since 3.89.15. Deleting
  such an entry removed the key as link partner from the actuator. Links to
  a device that was deleted are still shown and can be deleted.
  ([#563](https://github.com/OpenCCU/OpenCCU-Base/pull/563),
  fixes [OpenCCU#4972](https://github.com/OpenCCU/OpenCCU/issues/4972), @jens-maus, @MichaelN0815)
* after a device firmware was added or deleted, the page of the device
  firmware shows a message if `rfd` or the HmIP server did not read the
  firmware on the CCU again, e.g. as it was not reachable: a new firmware
  may then not be transferred to the devices until the CCU is restarted.
  `Interface.refreshDeployedDeviceFirmwareList` of the JSON API returned
  `true` also in this case and reports an error now. The page is reloaded
  after both have answered instead of before they were asked, and the
  requests no longer block the browser.
  ([#544](https://github.com/OpenCCU/OpenCCU-Base/pull/544),
  cf. [OpenCCU#4942](https://github.com/OpenCCU/OpenCCU/issues/4942), @jens-maus)
* the dialogs to select a system variable or a program, e.g. to add them to
  a favorites list, keep their column titles and filter row at the top while
  the list scrolls. A filter menu opened there stays below its button, also
  when the list is scrolled or the dialog is moved or resized; before, it
  opened far away from the button in a scrolled list.
  ([#542](https://github.com/OpenCCU/OpenCCU-Base/pull/542),
  fixes [OpenCCU#4954](https://github.com/OpenCCU/OpenCCU/issues/4954), @jens-maus)
* in Firefox, the column titles and the filter row of the system variable
  and the program selection stay opaque while the list scrolls; before, the
  rows showed through a transparent line between them.
  ([#552](https://github.com/OpenCCU/OpenCCU-Base/pull/552), @MichaelN0815)
* the lists keep their scroll position: programs, system variables, rooms,
  functions, the device list, the inbox and the pages of "Status and control"
  are shown at the same row again after Back, OK or Cancel of a page opened
  from them, and when they are loaded again, e.g. after a row was saved or
  deleted. Before, they always started at the top. A list opened from the main
  menu or an overview page still starts at the top, as does the list of the
  system variables when it is sorted.
  The channels of a room, function or device that arrive late no longer
  replace those of the one selected after it, and the channels of another
  one start at the top.
  ([#546](https://github.com/OpenCCU/OpenCCU-Base/pull/546),
  fixes [OpenCCU#4854](https://github.com/OpenCCU/OpenCCU/issues/4854), @jens-maus)
* the program editor and the print view show a space again between the name of
  the channel or system variable and the selection of its value, if the
  condition is "any value": the space came with the selection "when" /
  "not when", which this condition does not have.
  ([#543](https://github.com/OpenCCU/OpenCCU-Base/pull/543),
  fixes [OpenCCU#4955](https://github.com/OpenCCU/OpenCCU/issues/4955), @jens-maus)
* a device in "Settings" - "Devices" shows the hourglass only as long as none
  of its channels has reported a status since the start of the CCU. Before, a
  single channel without a status was enough, so that it never went away for
  devices with channels that do not report one while they are not used, e.g.
  the decision value channels of an HM-ES-PMSw1-Pl. The channels show it as
  before.
  ([#565](https://github.com/OpenCCU/OpenCCU-Base/pull/565),
  fixes [OpenCCU#4973](https://github.com/OpenCCU/OpenCCU/issues/4973), @jens-maus)
* the picture of blinds and shutters under "Status and control" and in the
  favorites is covered according to their position again: since OpenCCU-Base
  3.89.15 the panel had no color, so that a closed shutter looked open.
  ([#560](https://github.com/OpenCCU/OpenCCU-Base/pull/560),
  fixes [OpenCCU#4967](https://github.com/OpenCCU/OpenCCU/issues/4967), @jens-maus)
* the buttons of the dialogs to correct the gateway assignments and to keep
  the assignments after a changed gateway serial number are filled over their
  whole width, with the text in the middle, and react to clicks
  everywhere: only the left 150 pixels of them were a button, the rest was
  grey background.
  ([#548](https://github.com/OpenCCU/OpenCCU-Base/pull/548), reported in
  [homematic-forum.de](https://homematic-forum.de/forum/viewtopic.php?f=65&t=89036&start=20#p870920),
  @jens-maus)
* time modules can be due on the last day of the month: the serial pattern
  "Monatlich" of the time module dialog has the new line "Am letzten Tag
  jedes [1]. Monats". Monthly and yearly time modules can also be due on the
  last of a weekday, e.g. "Am letzten Freitag jedes 1. Monats". The print
  view shows both. The last weekday and every n-th month need a ReGaHss
  newer than R1.00.0388.0289. "Monatlich" is now preselected as the first
  day of each month. Before, nothing was selected, and a time module saved
  like this was due on the last day of each month; such time modules now
  show the new line.
  ([#556](https://github.com/OpenCCU/OpenCCU-Base/pull/556),
  cf. [OpenCCU#4883](https://github.com/OpenCCU/OpenCCU/issues/4883), @jens-maus)
* the entries "any value" ("bei jedem Wert") in the selection of the value in
  the conditions of programs can be told apart for devices whose values are
  shown without the name of the data point, e.g. window contacts: they are
  named after these values, like "offen / geschlossen: bei jedem Wert" and
  "Batterie leer / Batterie OK: bei jedem Wert". Before, the same entry
  "bei jedem Wert" was listed once per data point.
  ([#547](https://github.com/OpenCCU/OpenCCU-Base/pull/547),
  cf. [#442](https://github.com/OpenCCU/OpenCCU-Base/pull/442),
  [OpenCCU#1157](https://github.com/OpenCCU/OpenCCU/issues/1157), @jens-maus)
* the program list, the head of the program editor and the print view name the
  data point of a condition "any value" ("bei jedem Wert") of a device, like
  the selection of the value in the program editor, e.g. "Fenster Bad
  offen / geschlossen: bei jedem Wert" or "Temperatur: bei jedem Wert". Before,
  they showed the name of the channel only, so a condition for the state could
  not be told apart from one for the battery. The print view leaves out the
  name, as the selection does, if the selection contains only one data point
  and its values are shown without a name.
  ([#555](https://github.com/OpenCCU/OpenCCU-Base/pull/555),
  cf. [#442](https://github.com/OpenCCU/OpenCCU-Base/pull/442), @jens-maus)
* "Status und Bedienung" > "Räume" and "Gewerke" list a channel without a
  writable data point, e.g. of a window contact, also when an alarm variable
  is assigned to it. Such a channel was missing there, even after the
  assignment had been removed, while "Geräte" showed it.
  ([#545](https://github.com/OpenCCU/OpenCCU-Base/pull/545),
  see [OpenCCU#4756](https://github.com/OpenCCU/OpenCCU/issues/4756), @jens-maus)
* the help button of the main menu and the path of its page are called "Hilfe &
  Infos" ("Help & info") instead of "Hilfe", since the page also shows the
  system info; the heading above the documentation links stays "Hilfe"
  ([#530](https://github.com/OpenCCU/OpenCCU-Base/pull/530), fixes
  [OpenCCU/OpenCCU#4938](https://github.com/OpenCCU/OpenCCU/issues/4938),
  @MichaelN0815)
* the help page has a copy icon in the upper right corner of the system info,
  which copies it as plain text (one "label: value" line each) and at the
  same time as a table, which e.g. GitHub turns into a Markdown table and
  office programs take as a table. It works over HTTP as well; if copying
  fails, the info is selected for copying by hand
  ([#530](https://github.com/OpenCCU/OpenCCU-Base/pull/530), fixes
  [OpenCCU/OpenCCU#4939](https://github.com/OpenCCU/OpenCCU/issues/4939),
  @MichaelN0815)
* the help page shows the average CPU speed since boot from the cpufreq
  statistics of the kernel ("Load Average @ avg. CPU Speed") instead of the
  current one, which was mostly at its maximum while the page was built.
  Without these statistics (e.g. in a VM) it shows the current speed as
  before ([#530](https://github.com/OpenCCU/OpenCCU-Base/pull/530), fixes
  [OpenCCU/OpenCCU#4935](https://github.com/OpenCCU/OpenCCU/issues/4935),
  @MichaelN0815)
* "Status and control" shows the channels after a HmIP thermostat translated
  and operable again if the interface does not answer, or if the thermostat is
  linked to a device that is not in the WebUI (yet). Without an answer, the
  thermostat offers the whole temperature range
  ([#613](https://github.com/OpenCCU/OpenCCU-Base/pull/613), @jens-maus)
* the channel lists of "Status und Bedienung" are translated and can be
  filtered again if the interface of a power meter or of an HmIP light with
  effects does not answer, e.g. after a backup was restored on a system
  without radio module. One such channel was enough to show `${thName}`
  instead of the column titles. The channel is named in the console of the
  browser.
  ([#564](https://github.com/OpenCCU/OpenCCU-Base/pull/564),
  fixes [OpenCCU#4964](https://github.com/OpenCCU/OpenCCU/issues/4964), @jens-maus)
* the status column of the device list shows icons instead of the texts
  `UNREACH`, `SABOTAGE`, `OVERHEAT` (red), `LOWBAT`, `DUTYCYCLE` (orange),
  `CONFIG`, `UPDATE` (yellow) and `NO SERVICEMSG` (blue), which were nearly all
  yellow before. A tooltip explains them, on touch screens after a tap, with the
  keyboard after Tab. Each flag has a CSS class of its own
  ([#599](https://github.com/OpenCCU/OpenCCU-Base/pull/599),
  fixes [OpenCCU#1173](https://github.com/OpenCCU/OpenCCU/issues/1173), @jens-maus)
* the internet check of the watchdog works again at once after it was switched
  on in the advanced settings. Before, it stayed off until the next reboot. The
  status LED shows a changed setting at once as well
  ([#597](https://github.com/OpenCCU/OpenCCU-Base/pull/597),
  refs [OpenCCU#3164](https://github.com/OpenCCU/OpenCCU/issues/3164), @jens-maus)
* the device list opens much faster on a CCU with many multi mode inputs
  (e.g. HmIPW-DRI32) when it is opened right after the start of the WebUI.
  Loading the devices then wrote the operation mode of each of these channels
  back although it had just been read, one request after the other, and the
  status of the devices had to wait for them
  ([#601](https://github.com/OpenCCU/OpenCCU-Base/pull/601), @jramm)
* the name filter of the device list (Settings > Devices) finds the names of the
  channels, too. A device found by them is expanded and shows only the channels
  found, all of them after it was collapsed and expanded. Before, only the list
  sorted by a column could be filtered by channel names
  ([#605](https://github.com/OpenCCU/OpenCCU-Base/pull/605),
  fixes [OpenCCU#244](https://github.com/OpenCCU/OpenCCU/issues/244), @jens-maus)
* long requests to the JSON API are read much faster. A single character outside
  of ASCII, e.g. an umlaut in a comment, or many parameters were enough to delay
  a request by many seconds, e.g. a long script in "Skript testen". Invalid
  `\u` escapes are refused
  ([#614](https://github.com/OpenCCU/OpenCCU-Base/pull/614),
  fixes [OpenCCU#5015](https://github.com/OpenCCU/OpenCCU/issues/5015), @jens-maus)
* "Baumstruktur öffnen" in the device list shows the same channels as a device
  expanded by hand. Before, it also showed the channels of the week programs
  and the condition switch transmitters of alarms
  ([#605](https://github.com/OpenCCU/OpenCCU-Base/pull/605), @jens-maus)

## 3.89.15 (2026-12-21)

* the script editor no longer marks umlauts and the other characters from
  U+00C4 to U+00FF as not storable by the CCU: the check for such characters
  wrote its upper bound U+00FF as a literal character, which became two
  characters when the browser read the CodeMirror bundle as Windows-1252.
  The bound is now an escape, so the bundle is ASCII only again.
  ([#532](https://github.com/OpenCCU/OpenCCU-Base/pull/532),
  fixes [OpenCCU#4945](https://github.com/OpenCCU/OpenCCU/issues/4945), @MichaelN0815)
* the homebrew devices HB-UNI-Sensor1, HB-SEN-LJet and HB-Sec-WDS-2 of the
  [HB-TM-Devices-AddOn](https://github.com/TomMajor/SmartHome/tree/master/HB-TM-Devices-AddOn)
  are supported without the addon: their device images, their German and
  English descriptions with a link to their project page and the names of
  the data points "Abs. Luftfeuchte" and "Taupunkt" of the HB-UNI-Sensor1,
  now also in English, are part of the WebUI. The parameters and data points
  the addon left without a name are named in German and English, e.g.
  "Höhe über NN", "Sendeintervall" and the offsets of the HB-UNI-Sensor1 and
  "Distanz", "Pegel" and "Tankinhalt" of the HB-SEN-LJet.
  ([#529](https://github.com/OpenCCU/OpenCCU-Base/pull/529), @jp112sdl, @TomMajor)

## 3.89.15 (2026-12-21)

* the help next to the "Sender-Kanaleinstellung bearbeiten" button of the
  link profiles names the right sensor again: the English texts of the
  humidity senders spoke of the brightness sensor, those of the rain drop
  senders of blinds and shutters of the wind sensor, and the German text of
  the rain drop sender of shutters said "Regensensors des Windsensors".
  ([#526](https://github.com/OpenCCU/OpenCCU-Base/pull/526), @jens-maus)
* the lists of the WebUI keep their column titles and filter row at the top
  while they scroll: the device list and the device inbox, the lists of
  rooms, functions, system variables and favorites in "Einstellungen", the
  programs and direct links in "Programme und Verknüpfungen", the devices,
  rooms and functions with their channels, the programs, system variables
  and the system protocol in "Status und Bedienung", the service and alarm
  messages and the channel selection of the program editor. The head stops
  where it is before the list scrolls. Only these lists get a sticky head:
  the tables in the device parameters, e.g. the weekly programs of HmIP
  devices, scroll with their content as before, and the margins of the
  pages are unchanged. A filter menu opened in a sticky head stays below
  its button, and a long one (e.g. the rooms or functions to filter by)
  now stays inside the window or the visible part of its list, also when
  the window or the channel selection is resized, and scrolls its
  entries, so that its buttons can be reached; long names without spaces
  wrap there. In a very small window, the filter menus of most lists move
  up and may cover their button, while those of the device list and the
  channel selection are not shown if no space is left below the head of
  the list
  ([#525](https://github.com/OpenCCU/OpenCCU-Base/pull/525), refs
  [OpenCCU/OpenCCU#3174](https://github.com/OpenCCU/OpenCCU/pull/3174),
  @jens-maus, @jp112sdl)

* the login page, the start of the WebUI and the pages of its main menu no
  longer send synchronous requests, which block the page until the CCU has
  answered and which browsers report as deprecated ("Synchronous
  XMLHttpRequest on the main thread"): 12 on the login page and 37 or more
  at the start. The language files are loaded as scripts and each language
  only once instead of twice at the start; the header, the main menu and the
  requests of the start (the name and settings of the user, the
  acknowledged hints, the serial number, the interfaces and the colours) are
  loaded in parallel before the page is built. Requests that only write
  and whose answer is not used, e.g. the metadata of a channel, the reset of
  a counter or an acknowledged hint (196 places in the dialogs, the device
  settings, the easymodes and "Status und Bedienung"), are sent in the
  background in their order instead of blocking the page each; only a
  synchronous request that follows sends those that still wait first,
  synchronously, to keep that order. Where the
  WebUI reads from the CCU, the dialogs, the device settings and the
  easymodes still send synchronous requests. A failed request of this
  kind is now reported in the console of the browser, which showed that
  switching the redirection from HTTP to HTTPS always reported an error
  although it worked: `CCU.setHttpsRedirectEnabled` now answers `true`. For
  developers, `localStorage.setItem("webui.debugSyncXHR", "1")` in the
  console of the browser logs each of them with its caller
  ([#487](https://github.com/OpenCCU/OpenCCU-Base/pull/487), @jens-maus)
* a script is no longer changed by the translation of the WebUI: opening the
  script of a program or the help of "Skript testen" replaced `${key}` by the
  text of the WebUI, and the help put a line with a word like `roomX` or
  `funcX` into `${...}`, which was then saved or executed; the beginning of
  the script shown in the activity of a program is no longer translated
  either ([#524](https://github.com/OpenCCU/OpenCCU-Base/pull/524), @MichaelN0815,
  @jens-maus)
* the descriptions of programs, rooms, functions and favorites are shown as
  text in the program list, the program editor, "Status und Bedienung" -
  "Programme", the favorite editor and the dialog to edit rooms and
  functions. The WebUI itself does not accept markup in a description, but a
  description set by a script (e.g. with "Skript testen" or an addon) was
  inserted as HTML, so its event handlers ran in the WebUI. Clicking a name
  or a description to edit it puts its text into the input field as it is:
  before, a quote ended the input field early, which also ran event handlers
  and saved the text cut off at the quote when the field was confirmed. An
  unchanged name or description with characters the WebUI does not accept
  is now left as it is when the field is left, without the message about
  the forbidden characters. A description that was set by a script with
  HTML in it is now shown with its tags as text
  ([#522](https://github.com/OpenCCU/OpenCCU-Base/pull/522), fixes
  [#518](https://github.com/OpenCCU/OpenCCU-Base/issues/518), @jens-maus)
* only one program editor can be open at a time on a CCU, also across tabs,
  browsers and users. Opening a program, or creating a new one, while an
  editor is open elsewhere asks whether to take it over; the other editor can
  then no longer save and says so. Before, saving a program silently
  discarded the changes in every other open program editor, and an editor
  whose changes were lost that way returned to the program list without a
  message
  ([#490](https://github.com/OpenCCU/OpenCCU-Base/pull/490),
  fixes [OpenCCU/OpenCCU#4863](https://github.com/OpenCCU/OpenCCU/issues/4863),
  @MichaelN0815)
* the system variable selection of programs applies its saved name and unit
  filters when it is reopened or sorted. Before, the filter buttons
  were shown in red, but all system variables were listed until the filter
  was set again. Sorting the selection again while it is still loading
  no longer lists system variables twice. The variable type filter of the
  selection and of "Einstellungen" - "Systemvariablen" is now kept as well
  and its button is shown in red while it is active
  ([#489](https://github.com/OpenCCU/OpenCCU-Base/pull/489), refs
  [#273](https://github.com/OpenCCU/OpenCCU-Base/pull/273),
  [OpenCCU/OpenCCU#617](https://github.com/OpenCCU/OpenCCU/issues/617),
  @MichaelN0815)
* the WebUI prints programs, direct links and device parameters itself, as
  the addon "Programmedrucken" (hm-print) did so far: a button "Drucken" in
  the program list (the programs shown, in their order), the program editor,
  the list of direct links, the profile settings of a direct link and the
  device parameters opens a print view in a tab of its own. Programs are
  printed each on a page of their own with the time of their last save,
  their scripts in full or with the number of lines chosen in the print
  view and their time modules with serial pattern and validity. Notes of
  branches, conditions and activities
  ([#480](https://github.com/OpenCCU/OpenCCU-Base/pull/480)) are printed as
  well, if there are any. The print view uses the stylesheet of hm-print
  ([#484](https://github.com/OpenCCU/OpenCCU-Base/pull/484),
  [hm-print](https://github.com/homematic-community/hm-print), @MichaelN0815,
  @jens-maus)
* the message that an addon is not installed because its functions are
  already part of the firmware no longer says that its devices can be used
  without it: besides the JP-HB-Devices addon it is now also shown for the
  addon "Programmedrucken" (hm-print), which has no devices
  ([#484](https://github.com/OpenCCU/OpenCCU-Base/pull/484),
  [OpenCCU/OpenCCU#4882](https://github.com/OpenCCU/OpenCCU/issues/4882),
  @jens-maus)
* the program editor keeps a note for each branch, condition and activity
  of a program: the comment icon next to an entry opens a dialog to edit
  its note (the delete icon in the dialog empties the field, a counter
  shows the characters left of 256), the note is shown in grey below the
  entry. The note is the meta data `webuiProgramNote`
  of the ReGa object itself (rule, single condition, single destination),
  so it moves with its entry when it is sorted by drag and drop; the note
  of a branch moves with the branch when whole branches are sorted, and
  turning an ELSE IF branch into the ELSE branch keeps the note of the
  former ELSE branch below its own. An ELSE branch without activities is
  only removed automatically while it has no note, and together with its
  note when the note is removed. Like
  every other change in the editor it is written into the editor copy of
  the program at once (`SetProgramNote` in `esp/programs.fn`, only for an
  entry of the editor copy of the session), "OK" takes it over with
  `ProgramCopyTo()` and "Back" discards it. The OK and Cancel buttons of
  this and the other confirmation dialogs (`YesNoDialog`) can be reached
  with the Tab key and pressed with Enter or Space.
  Based on the notes of the EnhancedWebUI add-on
  ([#480](https://github.com/OpenCCU/OpenCCU-Base/pull/480), replaces
  [#386](https://github.com/OpenCCU/OpenCCU-Base/pull/386),
  @unbox-digital-print, @MichaelN0815)
* the homebrew (HB) devices are shown with a German or English description
  matching the WebUI language instead of the mixed texts of the former
  addon, and their device database entries name the project page of the
  device (`PROJECT_URL`), e.g. for the list of supported devices in the
  OpenCCU wiki
  ([#517](https://github.com/OpenCCU/OpenCCU-Base/pull/517), @jens-maus)
* the program list ("Programme") shows when each program was last saved in
  the program editor, also after saving it as a new program, and can be
  sorted by it. The time is kept in the metadata of the program; programs
  not saved since show "-". Sorting the program list, also by name, now
  changes its order while the system internal programs are shown, too
  ([#463](https://github.com/OpenCCU/OpenCCU-Base/pull/463),
  [#373](https://github.com/OpenCCU/OpenCCU-Base/pull/373),
  @unbox-digital-print, @MichaelN0815).
* changing the serial number of a LAN gateway left the fixed interface
  assignments of its BidCos-RF devices on the old serial: rfd reached these
  devices through the standard interface, while the interface assignment
  showed the old serial without comment. Saving the new serial now offers
  to carry the assignments over at the next restart, shown as pending until
  then. Assignments to a gateway serial that rfd does not know, also after
  replacing the radio module, are shown as "Standard - Gateway no longer
  available" in the interface assignment and in the device list, and can be
  corrected for all affected devices in one step. An assignment that rfd
  could not save is reported instead of being shown as done
  ([#485](https://github.com/OpenCCU/OpenCCU-Base/pull/485), fixes [OpenCCU#4871](https://github.com/OpenCCU/OpenCCU/issues/4871), @virgin09, @jens-maus)
* the column "Letzte Änderung" in "Status und Bedienung" - "Geräte",
  "Räume" and "Gewerke" shows "unverändert seit Start" (gray, with an
  explanation as tooltip) for a channel whose device has reported its status
  since the start of the CCU, but none of whose values has changed yet
  (`LastDPActionTime()` of the channel is still 0). The cell was empty in
  this case after the hourglass for a channel without a status since the
  start had disappeared, which looked as if something was missing; it now
  shows the time of the last change as soon as a value changes
  ([#513](https://github.com/OpenCCU/OpenCCU-Base/pull/513), fixes [#507](https://github.com/OpenCCU/OpenCCU-Base/issues/507), @jens-maus)
* restoring a system backup, installing additional software, uploading a
  firmware update and uploading an SSL certificate did nothing when the WebUI
  was opened through Home Assistant (ingress, e.g. from the sidebar): the
  upload was rejected because of the path that Home Assistant puts in front
  of the WebUI addresses
  ([#506](https://github.com/OpenCCU/OpenCCU-Base/pull/506), fixes [OpenCCU#4864](https://github.com/OpenCCU/OpenCCU/issues/4864), @jens-maus)
* more dialogs with a list or a long content can be resized by the grip in
  their lower right corner, as the "Execute script" and user account dialogs
  already could: editing rooms and functions, the selection of a channel
  (also of several channels), a system variable or a program, the script of
  a program activity and the control panel dialogs "Additional software",
  "Maintenance", "Security", "Time/position settings", "Network",
  "Configure firewall", "General settings", "Connections" and "Advanced
  settings", the settings of a device and of a channel, the license
  agreement of a firmware update and the security hint at the first start.
  The list or content takes the height (in the firewall dialog the list of
  IP addresses, its fields also take the width), and the dialog stays
  within the browser window. The browser keeps the size set by the grip per
  dialog, also for the user account dialog, and the dialog opens in it the
  next time. A channel selection keeps its size and place when a filter, the
  sort order or the virtual channels are changed; a moved one jumped back to
  the middle before. The buttons on the right of these dialogs ("Show
  virtual channels" and "Reset filter" of a channel selection, "OK" of the
  device and channel settings, "Cancel" of the license agreement) moved left
  of the grip. The other dialogs keep their size
  ([#479](https://github.com/OpenCCU/OpenCCU-Base/pull/479), @jens-maus)
* the column "Letzte Änderung" in "Status und Bedienung" -
  "Systemvariablen" also shows the time of the last value change for alarm
  variables (`ValueChangeTimestamp()` of ReGaHss), e.g. the time an alarm
  was triggered or receipted. Before, it showed the time the value was last
  written, which moved with each repeated trigger of an active alarm.
  Requires ReGaHss R1.00.0388.0287, whose alarm variables start as "nicht
  ausgelöst", so that their first trigger after the start is a value change.
  ([#502](https://github.com/OpenCCU/OpenCCU-Base/pull/502),
  [OpenCCU/ReGaHss#89](https://github.com/OpenCCU/ReGaHss/pull/89), fixes
  [OpenCCU/OpenCCU#4901](https://github.com/OpenCCU/OpenCCU/issues/4901),
  @jens-maus)
* the script dialogs ("Skript testen" and the script editor of a program)
  mark the error that the syntax check reports: the line gets a marker left
  of its number and is underlined at the reported position, the cursor moves
  there and the tooltip of the marker shows the error message. Before, the
  error was only shown in the output. The script editor of a program sends
  the script to the syntax check encoded like "Skript testen" does, so that
  the reported position of an error also fits in lines with umlauts.
  ([#459](https://github.com/OpenCCU/OpenCCU-Base/pull/459), fixes
  [OpenCCU/OpenCCU#4898](https://github.com/OpenCCU/OpenCCU/issues/4898),
  replaces [#378](https://github.com/OpenCCU/OpenCCU-Base/pull/378),
  @MichaelN0815, @unbox-digital-print, @jens-maus)
* the script dialogs have a help image next to their buttons, which shows
  the keys of the editor and, in the script editor of a program, what the
  placeholders `$val$`, `$this$` and `$src$` and their test values do. The
  fields of the test values show their placeholder again instead of the hint
  of [#453](https://github.com/OpenCCU/OpenCCU-Base/pull/453), which is too
  long for them; the hint is now their tooltip.
  ([#459](https://github.com/OpenCCU/OpenCCU-Base/pull/459), @MichaelN0815)
* the script editor shows invisible characters like control characters and
  the non-breaking space, which looks like a space but is none for ReGa, as
  a marked placeholder, and highlights the other occurrences of a selected
  word. ([#459](https://github.com/OpenCCU/OpenCCU-Base/pull/459),
  @MichaelN0815)
* the script editor warns while typing (underlined in yellow, with the
  hint as tooltip) about characters the CCU cannot store, like the euro sign
  or an emoji, which saving replaces by `?` (since
  [#474](https://github.com/OpenCCU/OpenCCU-Base/pull/474)), and about `//`
  and `/*`, which are no comment in ReGa (only `!` is).
  ([#459](https://github.com/OpenCCU/OpenCCU-Base/pull/459), @MichaelN0815)
* the script editor became very slow with long scripts: with a few thousand
  lines, every typed character, opening and pasting took seconds. The editor
  used `startsWith()` with a position, which the Prototype library of the
  WebUI replaces by a version that ignores the position and searches the
  whole script. This also broke the detection of `"""` strings and of
  indented `! ` comments for Ctrl+/. The editor also no longer copies the
  whole script into its hidden text field after every change, and computes
  the indent guides anew only after a short pause in typing.
  ([#459](https://github.com/OpenCCU/OpenCCU-Base/pull/459), fixes
  [OpenCCU/OpenCCU#4898](https://github.com/OpenCCU/OpenCCU/issues/4898),
  @MichaelN0815)
* the script editor takes a `!` as the start of a comment where ReGa does:
  where a statement can begin (at the start of the script or behind `;`, `{`
  or `}`, also on a later line), with or without a following space.
  Elsewhere `!` is the negation, also with a space (`if (! b) {`) and first
  on a line inside an expression (e.g. behind `||` at the end of the line
  before). Comment lines like `!-----` or `!- https://…` were shown as code,
  and a negation like `if (! b) {` as a comment; a quote or brace in them
  disturbed the highlighting of the following lines, the fold markers and
  the indent guides, and the warnings took a `//` in such a comment for
  code. Strings in `^…^` and `'…'` are shown as strings, and a `;`, `!` or
  brace in them no longer counts as code.
  ([#459](https://github.com/OpenCCU/OpenCCU-Base/pull/459), @MichaelN0815,
  @jens-maus)
* the HmIP-ESI-IND (inductive sensor for gas and water meters) is shown with
  its picture and its gas/water controls and settings again: since the
  HMIPServer of 3.89.14 the device reports its type as `HmIP-ESI-I` (renamed by
  eQ-3), which the WebUI did not know, so the device appeared as unknown and
  newly paired ones got the system variables of an electricity meter. The
  WebUI now uses the new type name.
  ([#499](https://github.com/OpenCCU/OpenCCU-Base/pull/499), fixes
  [#493](https://github.com/OpenCCU/OpenCCU-Base/issues/493), @jens-maus)
* a channel of a device (BidCos-RF, BidCos-Wired or HmIP-RF) shows an
  hourglass as long as the device has not reported a status of the channel
  since the start of the CCU (`EventTimestamp()` of ReGaHss): until then, the
  values shown may be default values of the interface, e.g. a closed window
  contact. In "Status und Bedienung" the hourglass is shown in the column
  "Letzte Änderung" next to the symbols for "working" and service messages, in
  the favorites next to the name of the channel, and in "Einstellungen" -
  "Geräte" in the status column of the channel and of its device (with the
  number of such channels) and next to the name in the list of channels. Its
  tooltip explains it. It disappears with the first status message of the
  device, also if it reports the value already shown (in "Einstellungen" -
  "Geräte" when the list is shown again); the control stays usable.
  ([#498](https://github.com/OpenCCU/OpenCCU-Base/pull/498),
  [#504](https://github.com/OpenCCU/OpenCCU-Base/pull/504), fixes
  [OpenCCU/OpenCCU#4608](https://github.com/OpenCCU/OpenCCU/issues/4608),
  @jens-maus)
* the column "Letzte Änderung" in "Status und Bedienung" -
  "Systemvariablen" shows the time the value of a system variable last
  changed (`ValueChangeTimestamp()` of ReGaHss). Before, it showed the time
  the value was last written, so it was updated also when a script or program
  wrote the same value again, and it showed the start time of the CCU for all
  system variables (except alarm variables), because their value is set once
  at the start. It stays empty for a system variable whose value has not
  changed since ReGaHss started.
  ([#494](https://github.com/OpenCCU/OpenCCU-Base/pull/494),
  [#497](https://github.com/OpenCCU/OpenCCU-Base/pull/497), fixes
  [OpenCCU/OpenCCU#4888](https://github.com/OpenCCU/OpenCCU/issues/4888),
  @jens-maus)
* the valve of a water stop valve (channel type `VALVE_ACTUATOR_RECEIVER`,
  e.g. HmIP-WSS and HmIP-WSS-GB) is shown in "Status und Bedienung" -
  "Geräte" also while the system-internal channels are hidden, with its
  position (open, closed or in percent) and buttons to open and close it.
  Before, it was shown only with the system-internal channels and had just an
  input field for its level. Texts were added for the position, the movement,
  the profile section and the vacation mode of the valve, for the water
  pressure and the flow status, and for the service messages of a
  non-rechargeable battery and of a CAN bus error. A status value without a
  text of its own is now shown as number under the name of its parameter, if
  the channel type has one, instead of as `[PARAMETER=value]`
  ([#405](https://github.com/OpenCCU/OpenCCU-Base/pull/405), @FritzWlan,
  @jens-maus)
* the dialog for the value range of a program condition uses its full
  width. Its rows wrapped while the right part of the dialog stayed
  empty, so units such as "g/m³" broke after the slash
  ([#486](https://github.com/OpenCCU/OpenCCU-Base/pull/486), @MichaelN0815)
* the colour pickers of RGBW controllers (the colour range of a program
  activity, the profiles of direct links of the HM-LC-RGBW-WM and the device
  parameters of the HB-CDL-6) keep the colour value of their field when the
  colour is not changed. "Cancel", "OK" without a change or a
  click next to the picker turned a value of 199 (red at the end of the
  range) into 0 and changed other values by one, and "Cancel" after a
  change kept the changed value
  ([#483](https://github.com/OpenCCU/OpenCCU-Base/pull/483), @jens-maus)
* the WebUI ships the newer JavaScript libraries that OpenCCU so far put
  over it in its image: Prototype 1.6.1 instead of 1.6.0.2, script.aculo.us
  1.9.0 instead of 1.8.1, spectrum 1.8.1 instead of 1.7.0 and the current
  excanvas. With Prototype 1.6.0.2, which replaces `Array.prototype.reduce`,
  the CodeMirror 6 script editor did not start and bootstrap reported an
  error on each click when the WebUI was used without these replacements
  ([#481](https://github.com/OpenCCU/OpenCCU-Base/pull/481),
  [OpenCCU/OpenCCU#609](https://github.com/OpenCCU/OpenCCU/issues/609),
  @jens-maus)
* HmIP weekly programs of switch, dimmer, blind, servo and light channels
  can again hold 75 entries instead of 69 (regression since 3.89.9)
  ([#475](https://github.com/OpenCCU/OpenCCU-Base/pull/475),
  [OpenCCU/OpenCCU#4027](https://github.com/OpenCCU/OpenCCU/pull/4027),
  @MaGeHome)
* the advanced settings ("Erweiterte Einstellungen") can dim the LED of the
  radio module: a slider "Helligkeit" (1-100 %) below "LED-Nutzung
  (Funkmodul)" sets the brightness of hss_led for all its status displays
  (`hss_ledctl --led rpi-rf-mod brightness`, kept in
  `/etc/config/hss_led_brightness`, full brightness removes the file). The
  slider is greyed out while the LED is switched off, and with a hint where
  the LED has no brightness levels (`dimmable=0`, e.g. HB-RF-USB/HB-RF-ETH);
  dimming needs a RPI-RF-MOD on the GPIO header of a Raspberry Pi or
  Tinkerboard 2.
  ([#473](https://github.com/OpenCCU/OpenCCU-Base/pull/473), cf.
  [#350](https://github.com/OpenCCU/OpenCCU-Base/pull/350), @jens-maus)
* characters that ReGa cannot store (it stores ISO-8859-1), e.g. "€" or
  emoji in the name, description or unit of a system variable, a program
  or a script, are saved as "?", as the JSON API does. Before, they were
  saved as an escape sequence such as "%u20AC".
  ([#474](https://github.com/OpenCCU/OpenCCU-Base/pull/474), fixes
  [OpenCCU/OpenCCU#233](https://github.com/OpenCCU/OpenCCU/issues/233),
  @jens-maus)
* the texts of the display tiles of HmIP devices ("Text 1"/"Text 2",
  `MAIN_TEXT`/`SUB_TEXT`, e.g. of the HmIPW-WGD-PL) can contain umlauts and
  other characters of ISO-8859-1 (Latin-1). The HMIPServer expects these
  texts as UTF-8, but the WebUI sent them as ISO-8859-1, so the
  configuration could not be transferred to the device. They are now sent
  as UTF-8; the text field is wider and takes up to 16 characters, and
  characters beyond ISO-8859-1 (e.g. "€"), which the device does not take,
  are replaced by "?".
  ([#472](https://github.com/OpenCCU/OpenCCU-Base/pull/472),
  [#478](https://github.com/OpenCCU/OpenCCU-Base/pull/478), fixes
  [OpenCCU/OpenCCU#2674](https://github.com/OpenCCU/OpenCCU/issues/2674),
  @jens-maus)
* the program editor can sort the program logic by drag and drop: whole IF
  and ELSE IF branches, condition groups, conditions and activities.
  Conditions can also be moved to another condition group and activities
  to another THEN or ELSE area, also of another branch. A moved condition
  takes the AND/OR operator of its new group. Dropped on a branch without
  conditions, a condition gets a new condition group, and an activity
  dropped on the missing ELSE branch creates it, as when an entry is added
  there. A condition group left empty is deleted and an ELSE branch left
  without activities is removed, as when their last entry is deleted.
  Turning an ELSE IF branch into the ELSE branch no longer deletes the
  branch with its activities and all following branches: the branch moves
  behind the last ELSE IF branch, takes over the activities of the former
  ELSE branch and loses its conditions, which the editor asks about
  before. The editor warns when an IF or
  ELSE IF branch without condition is followed by other branches, ReGaHss
  then never runs them. A field still being edited is saved before a
  sorting. The terminal ELSE branch keeps its position and condition
  groups stay in their branch. Conditions and condition groups can only be
  sorted in a list whose operators are all the same (all AND or all OR),
  and a condition can only be taken out of or put into such a group. The
  CCU changes the editor copy of the program (`DnDReorder`,
  `DnDReorderBranches`, `DnDMove` and `ElseIfToElse` in `esp/programs.fn`)
  with the methods `RuleMoveCondition()`, `CndMoveSingle()` and
  `DestMoveSingle()` of ReGaHss, which the WebUI therefore requires, and
  with `MoveObject()` for the order within a list, reads the result back
  and compares it before it reports success. "OK" and "Save settings as
  new program" do not save while a sorting is running or after one that
  could not be confirmed, until the editing is discarded with "Back".
  Based on the sorting of the EnhancedWebUI add-on
  ([#397](https://github.com/OpenCCU/OpenCCU-Base/pull/397), replaces
  [#326](https://github.com/OpenCCU/OpenCCU-Base/pull/326), see
  [#1081](https://github.com/OpenCCU/OpenCCU/issues/1081),
  @unbox-digital-printing, @MichaelN0815, @jens-maus)
* turning the ELSE branch of a program into an ELSE IF branch no longer
  logs a `ScriptRuntimeError` of ReGaHss (`AddNewElseRule()` in
  `esp/programs.fn` wrote the destination of an undeclared rule).
  ([#397](https://github.com/OpenCCU/OpenCCU-Base/pull/397), @MichaelN0815)
* switching AND/OR of a condition group with a single condition in the
  program editor reloads the rule again: `iseSingleCondition.OperatorType()`
  read an undefined rule ID, and the error in its response handler kept
  Prototype from counting the request as ended (`Ajax.activeRequestCount`).
  ([#397](https://github.com/OpenCCU/OpenCCU-Base/pull/397), @MichaelN0815,
  @jens-maus)
* the time range of the time module is set up as begin and end, each a
  time, sunrise or sunset (the end also a duration), with an offset and
  time limits for sunrise and sunset: "aber nicht vor", "aber nicht nach" or
  "aber nur zwischen", e.g. from 15 minutes before sunrise, but not before
  06:30, until sunset, but not after 22:00. Begin and end can also be mixed,
  e.g. from 06:00 until 15 minutes after sunrise or from 30 minutes before
  sunset until 23:00. Below, the dialog shows the time range as sentence and
  its times today, on the longest and on the shortest day, with the reasons
  (e.g. sunrise moved to the limit, or no time range on that day). The
  description of the time module in the programs shows the limits. Needs
  ReGaHss R1.00.0388.0280 or newer.
  ([#468](https://github.com/OpenCCU/OpenCCU-Base/pull/468), cf.
  [OpenCCU/OpenCCU#4828](https://github.com/OpenCCU/OpenCCU/issues/4828),
  @jens-maus)
* "Status und Bedienung > Programme" lists the programs set "sichtbar"
  (visible), and shows those not set "bedienbar" (operable) with their
  state only, without the buttons to start them, as the favorites do.
  Before, it listed the operable programs, so a visible program not set
  operable was missing and a program not set visible was shown. The
  favorites (also those of the start page) leave out the programs not set
  visible as well.
  ([#469](https://github.com/OpenCCU/OpenCCU-Base/pull/469), fixes
  [OpenCCU/OpenCCU#821](https://github.com/OpenCCU/OpenCCU/issues/821),
  @jens-maus)
* the text string of a new activity of a program for the E-paper status
  display HM-Dis-EP-WM55 is preset with a valid string with all values not
  used, the one the dialog creates. The preset lacked the value of the
  flash and merged the time lag with it, so the dialog showed no time lag
  and no flash, and confirming it saved an invalid string.
  ([#467](https://github.com/OpenCCU/OpenCCU-Base/pull/467), fixes
  [OpenCCU/OpenCCU#916](https://github.com/OpenCCU/OpenCCU/issues/916),
  @jens-maus)
* the logging settings ("Fehlerprotokoll" in "Zentralenwartung") show the
  level stored for "Homematic Funk" and "Homematic Wired" while their
  service does not run, e.g. without a radio module or a wired gateway
  (else "Nur Fehler"). Before, they showed "Alles loggen", so the level
  chosen seemed not to be taken, and saving the settings again stored
  "Alles loggen", also for "Homematic Wired", whose selection is disabled
  without a wired gateway.
  ([#466](https://github.com/OpenCCU/OpenCCU-Base/pull/466), fixes
  [OpenCCU/OpenCCU#1133](https://github.com/OpenCCU/OpenCCU/issues/1133),
  @jens-maus)
* the dialog for the value of an activity of a program shows the value set
  before: a number (e.g. the on time of a switch in seconds) in a text
  field with its unit, a percent value (e.g. the level of a dimmer or a
  blind) in the list of 0 to 100 %, "Letzter Wert" and "Keine Änderung",
  to which a value not in it is added, and a text in a text area. Before,
  every number was shown in the list of percent values with 0 selected,
  after choosing the value again in a text field with the minimum of the
  data point, so confirming the dialog set the value to 0. The dialog no
  longer fails for a text containing quotes or `</script>`.
  ([#465](https://github.com/OpenCCU/OpenCCU-Base/pull/465), fixes
  [OpenCCU/OpenCCU#2287](https://github.com/OpenCCU/OpenCCU/issues/2287),
  @jens-maus)
* the serial pattern "Wöchentlich" of the time module shows the weekdays in
  one row (Mo to So, as the week programs of HmIP devices) and is
  preselected as "Jede Woche am" on each day. A weekly time module is only
  saved with at least one weekday: one without weekday is due each day,
  which its dialog showed with no weekday selected and now shows with all.
  ([#464](https://github.com/OpenCCU/OpenCCU-Base/pull/464), cf.
  [OpenCCU/OpenCCU#4828](https://github.com/OpenCCU/OpenCCU/issues/4828),
  @jens-maus)
* the program list keeps the setting "Systeminterne Programme einblenden"
  after showing the programs of a system variable, a device or a channel
  ("Programme"). Before, these lists switched it off, so the system
  internal programs were hidden in the program list again. (The lists
  themselves show the system internal programs with ReGaHss
  R1.00.0388.0280 or newer.)
  ([#462](https://github.com/OpenCCU/OpenCCU-Base/pull/462), cf.
  [OpenCCU/OpenCCU#657](https://github.com/OpenCCU/OpenCCU/issues/657),
  @jens-maus)
* the beginning of a script shown in the activity of a program, from which
  the script editor is opened, shows character references such as `&deg;`
  as they were written, and `<` or `>` in it are no longer taken as markup
  of the page.
  ([#460](https://github.com/OpenCCU/OpenCCU-Base/pull/460), cf.
  [OpenCCU/OpenCCU#528](https://github.com/OpenCCU/OpenCCU/issues/528),
  @jens-maus)
* the device list (Settings > Devices) keeps an expanded tree, and the
  devices expanded with "+", when it is shown again, e.g. after the
  settings of a device. Before, all devices were collapsed while the
  footer still offered "Close tree". The footer now offers "Close tree"
  whenever all devices shown are expanded, also when they were expanded
  one by one, and "Open tree" otherwise.
  ([#457](https://github.com/OpenCCU/OpenCCU-Base/pull/457), fixes
  [OpenCCU/OpenCCU#673](https://github.com/OpenCCU/OpenCCU/issues/673),
  @jens-maus)
* the JSON API has the methods `ValueChange.subscribe`, `ValueChange.poll`,
  `ValueChange.getValues` and `ValueChange.unsubscribe`, which deliver the
  changes of system variables (or other objects) to integrations of other
  systems as soon as they happen (long polling), instead of polling all
  system variables in intervals. A poll waits up to 60 s for a change and
  returns all changes since the last poll as JSON, with their time and
  typed values; a client can only be used by the session which registered
  it. The methods use the client interface of ReGaHss and are described in
  `api/ValueChange.md`. Requires ReGaHss R1.00.0388.0278.
  ([#456](https://github.com/OpenCCU/OpenCCU-Base/pull/456), cf.
  [OpenCCU/OpenCCU#258](https://github.com/OpenCCU/OpenCCU/issues/258),
  @jens-maus)
* the list of direct links sorted by sender or receiver no longer shifts
  its rows: the merged sender and receiver cells spanned also the hidden
  internal links of a device (e.g. the keys of an HM-LC-Sw1PBU-FM) but not
  broken links, so the following receivers were shown outside of their
  column. Channels with the same name get a block each, and the buttons for
  adding a sender or receiver depend on the channel of the block.
  ([#455](https://github.com/OpenCCU/OpenCCU-Base/pull/455), fixes
  [OpenCCU/OpenCCU#698](https://github.com/OpenCCU/OpenCCU/issues/698),
  @jens-maus)
* the script editor of programs shows character references such as
  `&deg;`, `&amp;` or `&lt;` of a script as they were written. The browser
  decoded them when the editor opened, so "OK" stored e.g. `°` instead of
  `&deg;`, and a script containing `</textarea>` was cut off there.
  ([#454](https://github.com/OpenCCU/OpenCCU-Base/pull/454), fixes
  [OpenCCU/OpenCCU#528](https://github.com/OpenCCU/OpenCCU/issues/528),
  @jens-maus)
* "Ausführen" in the script editor of a program replaces the placeholders
  `$val$`, `$this$` and `$src$` by the values entered below the script, like
  the program does when it executes the script, so that a script using
  them can be tested (before, only "Fehlerprüfung" used the values and the
  script was executed with the placeholders). The JSON-RPC method
  `ReGa.runScript` has the optional parameters `val`, `this` and `src` for
  this, and the fields show what they stand for. A value with a quote or a
  backslash does not break the syntax check any more.
  ([#453](https://github.com/OpenCCU/OpenCCU-Base/pull/453),
  fixes [#764](https://github.com/OpenCCU/OpenCCU/issues/764), @jens-maus)
* the list of direct links names the users of the HmIP-WKP and HmIP-FWI
  channels correctly, e.g. "User 1 Unlock" for channel 2 of an HmIP-WKP.
  The user number was counted up with every description shown, so several
  links of the same channel showed different users.
  ([#452](https://github.com/OpenCCU/OpenCCU-Base/pull/452), fixes
  [OpenCCU/OpenCCU#2375](https://github.com/OpenCCU/OpenCCU/issues/2375),
  @jens-maus)
* the device parameters of devices with several multi mode input channels
  (e.g. HmIP-FCI6, HmIP-FDC, HmIP-FLC, HmIPW-DRI16/32, HmIP-DRBLI4,
  HmIPW-FIO6) show for every channel only the parameters of its operation
  mode, e.g. only the messages for open and closed of a contact. Only the
  first channel was set up when the page opened; the others showed all
  parameters until their operation mode was changed. The fields for a custom
  event delay ("Enter value") are now shown only for the operation mode
  "contact", also after changing the operation mode.
  ([#451](https://github.com/OpenCCU/OpenCCU-Base/pull/451), fixes
  [OpenCCU/OpenCCU#2378](https://github.com/OpenCCU/OpenCCU/issues/2378),
  @jens-maus)
* the "please wait" page shown while ReGaHss starts or is busy shows its
  hint also if the language files could not be loaded (e.g. because a
  request failed while the CCU was starting) instead of the placeholder
  `${ccuNotReadyHint}`, in German or English depending on the browser
  language. If the scripts of the translation could not be loaded at all,
  the page now still checks whether ReGaHss is ready and redirects to the
  start page; before, it stayed empty.
  ([#450](https://github.com/OpenCCU/OpenCCU-Base/pull/450), fixes
  [OpenCCU/OpenCCU#4373](https://github.com/OpenCCU/OpenCCU/issues/4373),
  @jens-maus)
* the script editor of programs and the "Execute script" dialog show
  indent guides: one guide per block of braces that spans several
  lines, in the column of the line that opens the block. The guides run
  through blank lines and lines indented further, never through text, and
  ignore braces in comments and strings. Lines indented outside of a block
  get no guide. `//` and `/* */` are no longer highlighted as comments, as
  ReGa scripts only know comments with `!`. Accordingly, Ctrl-/ comments
  lines with `! ` instead of `// `.
  ([#444](https://github.com/OpenCCU/OpenCCU-Base/pull/444),
  replaces [#390](https://github.com/OpenCCU/OpenCCU-Base/pull/390),
  @MichaelN0815, @unbox-digital-print)
* the file selection of the add-on, firmware update, certificate and backup
  dialogs no longer scrolls the whole page away: since its file input was
  made reachable by keyboard, it was placed relative to the dialog box,
  outside the scrolling part of the dialog, so with many add-ons it made
  the page longer and clicking "Choose file..." scrolled the page and showed
  the blue background behind the dialog. The input is now kept inside the
  dialog.
  ([#449](https://github.com/OpenCCU/OpenCCU-Base/pull/449), fixes
  [OpenCCU/OpenCCU#4755](https://github.com/OpenCCU/OpenCCU/issues/4755),
  @jens-maus)
* the "Execute script" dialog opens at 65% instead of 80% of the window
  width and can be resized by the grip in its lower right corner. It stays
  within the browser window. The lower edge of the input editor is a divider
  that sets the height of the output; by default the output takes 30% of the
  height, at most 180px, and when the dialog gets larger, the input gets the
  additional height. The browser keeps the size set by the grip and the height
  of the output for the next time the dialog opens. The close button moved
  left of the grip
  ([#431](https://github.com/OpenCCU/OpenCCU-Base/pull/431), fixes
  [#2439](https://github.com/OpenCCU/OpenCCU/issues/2439), @MichaelN0815).
* the user account configuration dialog adapts to the browser window: it
  opens at 65% of the window width (at least its former width), 80% of the
  window height and 10% below the top edge, stays within the window and can
  be resized by the grip in its lower right corner, with the list of system
  variables taking the free height. Dragging in the system variable
  selection opened from it, from "Wert eingeben" or from the OU-LED16 and
  OUCFM dialogs no longer moves the dialog and selects the row under the
  mouse, and the dialog keeps its position after the selection
  ([#428](https://github.com/OpenCCU/OpenCCU-Base/pull/428),
  [#376](https://github.com/OpenCCU/OpenCCU-Base/pull/376),
  [#382](https://github.com/OpenCCU/OpenCCU-Base/pull/382),
  @unbox-digital-print, @MichaelN0815).
* the syslog server address of the logging settings ("Fehlerprotokoll") is
  checked before it is saved: only an IPv4 address, an IPv6 address (in
  brackets if a port follows) or a host name, each optionally with a port,
  or an empty field are accepted; anything else, e.g. "192.168.1234", is
  rejected with a hint. Before, any text was written unquoted to
  `/etc/config/syslog`, which the init scripts read as shell script, so a
  wrong value broke the remote logging and a value with shell code was run
  as root at the next start. The log levels are checked as well.
  ([#448](https://github.com/OpenCCU/OpenCCU-Base/pull/448), fixes
  [OpenCCU/OpenCCU#907](https://github.com/OpenCCU/OpenCCU/issues/907),
  @jens-maus)
* favorites and the system variables of the home page can be sorted by
  dragging: a handle next to the position of each favorite (favorite lists
  and the entries of a favorite list while it is edited) and next to the
  arrows of each system variable in the user account dialog. The new order
  is saved at once, as with the arrows; the arrows stay. Internal system
  variables, which could be added to a favorite list or to the home page but
  were shown at the end of the favorite editor or not at all, are now shown
  at their position: in the favorite editor, in the user account dialog and
  on the home page. An internal entry set to "Status" in a favorite list can
  no longer be operated, and an entry removed from a favorite list is also
  removed from its status entries. The favorite editor no longer sorts and
  filters its rows by a column, as only the position of an entry counts
  there. ([#435](https://github.com/OpenCCU/OpenCCU-Base/pull/435), replaces
  [#372](https://github.com/OpenCCU/OpenCCU-Base/pull/372) and
  [#396](https://github.com/OpenCCU/OpenCCU-Base/pull/396),
  @MichaelN0815, @unbox-digital-print)
* the conditions of programs can be met by any value of a data point or
  system variable ("bei jedem Wert"), e.g. to execute a program on each
  position of a window handle or on each new temperature without a
  condition for each value: logic values and value lists have an entry
  "... bei jedem Wert" in the selection of the value, numbers in the dialog
  of the value range and strings in the selection "bei / nicht bei". The
  trigger decides when the condition triggers the program: "bei Änderung
  auslösen" when the value changed, "bei Aktualisierung auslösen" on each
  update. The program list shows "bei jedem Wert". Requires ReGaHss
  R1.00.0388.0277.
  ([#442](https://github.com/OpenCCU/OpenCCU-Base/pull/442),
  fixes [#1157](https://github.com/OpenCCU/OpenCCU/issues/1157), @jens-maus)
* the homebrew devices of the
  [JP-HB-Devices addon](https://github.com/jp112sdl/JP-HB-Devices-addon)
  (86 device types such as HB-UNI-Sen-*, HB-UNI-SenAct-*, HB-OU-*, HB-RC-*,
  HB-LC-* and HB-DIS-EP-*) are supported without the addon: their device
  images and descriptions, channel controls, settings and link pages,
  translations and the program editor conditions and activities are now
  part of the WebUI, with English texts, escaped names and values and
  profile descriptions of the fans, servos, air flaps and the RGBW LED
  strip that describe these devices instead of a dimmer or a chime. The
  info and error buttons of the addon in the header, its `jp.*` API
  methods and its update check are not taken over. The help page names the
  sources of the icons (Icons8, Flaticon, KNX-UF iconset). The software
  page shows why an upload of the addon is refused when the firmware
  supports its devices itself.
  ([#414](https://github.com/OpenCCU/OpenCCU-Base/pull/414), @jp112sdl,
  @jens-maus)
* the week program of the thermostats and of the HB-LC-Sw*-TP switch
  actuators reports a time period that does not end after the previous one
  with its correct number and in the language of the WebUI instead of
  always in German.
  ([#414](https://github.com/OpenCCU/OpenCCU-Base/pull/414), @jp112sdl,
  @jens-maus)
* the settings of the internal keys of a device are saved for the right
  channel if a channel before them shows no internal keys: their hidden
  elements were numbered by a counter instead of by their channel.
  ([#414](https://github.com/OpenCCU/OpenCCU-Base/pull/414), @jp112sdl,
  @jens-maus)
* the switch channel 10 of an HmIP-BWTH in a room or function view now reads
  the valve type of its own device: it read the channel 8 parameters of the
  device whose heating control was shown before it, so the valve state was
  wrong or "not available" and, if that device has no channel 8 (e.g. a
  heating group), a script error left all following heating controls of the
  page without values. A missing valve type no longer stops the page.
  ([#417](https://github.com/OpenCCU/OpenCCU-Base/pull/417), fixes
  [OpenCCU/OpenCCU#4787](https://github.com/OpenCCU/OpenCCU/issues/4787),
  @bhuertgen, @jens-maus)
* the LAN gateway configuration no longer accepts serial numbers that cannot
  belong to a BidCos LAN gateway: the add and edit dialogs only take serial
  numbers with 10 letters and digits, ignoring blanks, line breaks and
  hyphens of a value copied from the label, and save them in upper case. A
  Homematic IP device such as the access point HmIP-HAP, entered with its
  HmIP address, was written to the rfd configuration as LAN gateway, which
  rfd could not connect to and the watchdog reported as disconnected; the
  dialogs now point to teaching in such devices instead. Existing entries
  are not changed.
  ([#416](https://github.com/OpenCCU/OpenCCU-Base/pull/416), see
  [homematic-forum.de](https://homematic-forum.de/forum/viewtopic.php?p=869130#p869129),
  @MichaelN0815, @jens-maus)
* cleaned up the German and English texts of the WebUI and its easymode
  profiles: current German spelling ("dass", "muss", "heißt", "größer",
  "Schließen", "Rollladen" …), "heruntergefahren" instead of the colloquial
  "runtergefahren", no blank before the full stop of the delay time
  descriptions, the umlaut entities with a closing semicolon (`&ouml;`) and
  `<br/>` instead of the invalid `</br>`
  ([#440](https://github.com/OpenCCU/OpenCCU-Base/pull/440), @jens-maus)
* fixed about 40 typos and wrong words in the English texts of the WebUI
  and its easymode profiles, e.g. "Drought" (was "Draught") for the rain
  sensors, "manual mode" (was "manu mode"), "switched", "brighter",
  "program", "threshold", "Remote Control" (HmIP-RC8), "Consumption mode"
  and the missing blanks in "Theirrigation", "thewindow" and "Sensor wind
  directionNorth"
  ([#440](https://github.com/OpenCCU/OpenCCU-Base/pull/440), @jens-maus)
* fixed about 50 typos in the German texts of the WebUI and its easymode
  profiles, e.g. "Tastendruck" (was "Tastedruck"), "entsprechend",
  "Garagentor", "Neustart", "Stromversorgung", "Kompatibilität",
  "Präsenzdetektor", "CO2-Konzentration", "Fußbodenheizung" and the
  doubled "wird die die Markise"
  ([#440](https://github.com/OpenCCU/OpenCCU-Base/pull/440), @jens-maus)
* the English WebUI shows texts that were missing, broken or still German:
  the BidCos-RF and BidCos-Wired filter of the device list (was empty),
  the status of the absolute angle, the second option of the brightness,
  humidity and rain conditions of several easymode profiles (the first one
  was overwritten), the remaining options of the window handle and shutter
  contact profiles and the profile descriptions of the switch actuator for
  shutters, the passage detector, the servo, the particulate matter and the
  colour temperature texts. In German, the umlaut of "fährt" is no longer
  shown as `%auml;` in the profiles of the universal actor
  ([#440](https://github.com/OpenCCU/OpenCCU-Base/pull/440), @jens-maus)
* fixed typos and a broken line break in the German channel descriptions
  of the WebUI: "Türschlossantrieb" (was "Tüschlossantrieb"),
  "Fußbodenheizung" (was "Fussbodenheizung"), "Fenster-/Drehgriffkontakt"
  (also in the device names) and "Statusmitteilung Messwertkanal" like the
  other status channels. The invalid `</br/>` in the German and English
  description of the soil moisture channel is now a `<br/>`
  (fixes [#407](https://github.com/OpenCCU/OpenCCU-Base/issues/407), @jens-maus)
* the local teach-in of HmIP devices ("Geräte anlernen", SGTIN and KEY
  without key server) now ignores blanks, line breaks and other separators
  of a value copied from the label or an OCR scan, and rejects a SGTIN or
  KEY of wrong length or with wrong characters with a message. Before, only
  hyphens were removed: a blank in the KEY of the label gave a wrong key and
  the device was silently not taught in
  ([#395](https://github.com/OpenCCU/OpenCCU-Base/pull/395), fixes
  [OpenCCU/OpenCCU#2715](https://github.com/OpenCCU/OpenCCU/issues/2715),
  @MichaelN0815)
* the SGTIN, KEY and serial number fields of the teach-in dialog accept
  only the characters valid for them while typing or pasting, SGTIN and KEY
  converted to upper case; blanks and other characters are dropped. In the
  SGTIN and KEY fields an `O` becomes `0` and an `I` becomes `1`, as these
  letters are never part of them. SGTIN and KEY are shown with hyphens in
  the groups of the device label (the hex KEY of the QR code in groups of
  4), the caret stays behind the typed character. Pasting the text of the QR code of the
  label (`EQ01SG…DLK…`) into one of the two fields, or reading it in with a
  USB scanner with keyboard output, fills both; a help icon
  next to the KEY field explains the input
  ([#395](https://github.com/OpenCCU/OpenCCU-Base/pull/395), fixes
  [OpenCCU/OpenCCU#2715](https://github.com/OpenCCU/OpenCCU/issues/2715),
  @MichaelN0815)
* the teach-in of BidCos-RF devices by serial number now ignores blanks
  and hyphens and rejects a serial number that is not 10 letters and digits
  with a message before anything is sent. Before, a blank let the teach-in
  fail after the radio attempts. The case of the serial number is kept, as
  the device compares it exactly and self-built devices (e.g. AskSin++) may
  have lower case letters in it; the message of a failed teach-in now asks
  to check the case too. The temporary security key of the key dialog is
  now sent URL-encoded, so a `+` or `&` in it no longer changes or cuts it,
  and the teach-in repeated after entering that key uses the serial number
  again, which was lost before
  ([#395](https://github.com/OpenCCU/OpenCCU-Base/pull/395), fixes
  [OpenCCU/OpenCCU#2715](https://github.com/OpenCCU/OpenCCU/issues/2715),
  @MichaelN0815)
* the time ranges from sunrise or sunset in the time module dialog can also
  end moved by an offset (ReGaHss R1.00.0388.0275 or newer): "until sunset
  (sunrise), shifted by ... min", e.g. from 30 minutes before sunset until
  30 minutes after sunrise. Before, the end was the sunset (sunrise) or the
  begin plus a duration. The offsets are whole minutes from -720 to 720,
  the end has either an offset or a duration. The description of a time
  module in the programs shows the offsets or the duration of a time range
  from sunrise or sunset, e.g. "at night (sunset -30 min to sunrise +30
  min)", and the dialog no longer shows a duration of 0.
  ([#438](https://github.com/OpenCCU/OpenCCU-Base/pull/438), fixes
  [#1245](https://github.com/OpenCCU/OpenCCU/issues/1245), @jens-maus)
* the time module dialog enables an input field only while its option is
  selected, like the random offset: the begin and the end of a time range,
  the offsets and durations of the time ranges from sunrise and sunset, the
  number of days, weeks, months or years of a serial pattern, the number of
  occurrences and the end date of the validity. The times of the day with
  seconds are no longer cut off in their input fields.
  ([#436](https://github.com/OpenCCU/OpenCCU-Base/pull/436), @jens-maus)
* the time module dialog sets the random offset of a time module (ReGaHss
  R1.00.0388.0274 or newer): "Deviate randomly: up to ... seconds earlier
  or later" moves each trigger time of a point of time and each range of a
  time range (its begin and its end by the same offset) by a random offset
  of up to the given seconds, e.g. for a presence simulation or to spread
  time modules triggering at the same time. The description of a time
  module in the programs shows it ("randomly ±900 s").
  ([#433](https://github.com/OpenCCU/OpenCCU-Base/pull/433), fixes
  [#1283](https://github.com/OpenCCU/OpenCCU/issues/1283), @jens-maus)
* the time module dialog shows and takes the times of the day with seconds
  (hh:mm:ss, hh:mm is still accepted), e.g. to spread time modules which
  would all trigger at the same full minute: the begin and the end of a time
  range and the point of time. The intervals of a periodic time module start at the
  begin of its time range, so they can be moved by seconds that way. The
  time picker keeps the seconds, the duration of a time range includes them
  and the description of a time module in the programs shows them if they
  are not 0.
  ([#432](https://github.com/OpenCCU/OpenCCU-Base/pull/432), fixes
  [#4810](https://github.com/OpenCCU/OpenCCU/issues/4810), @jens-maus)
* moving a dialog by its title bar no longer leaves a mouse listener behind
  on the page, which kept closed dialogs in memory until the page was
  reloaded.
  ([#429](https://github.com/OpenCCU/OpenCCU-Base/pull/429), fixes
  [#4806](https://github.com/OpenCCU/OpenCCU/issues/4806), @MichaelN0815)
* the device settings and the channel selection of direct links describe the
  channels 3 to 5 of the HmIP-PS, HmIP-PSM, HmIP-PSM-PE, HmIP-PS-UK,
  HmIP-PSM-IT and HmIP-PSM-CH as switch actuator again instead of
  "Currently not supported", and a blind channel of the HmIPW blind
  actuators, the HmIP-DRBLI4 and the HmIP-BBL-2 in shutter mode as shutter
  actuator instead of blind actuator.
  ([#426](https://github.com/OpenCCU/OpenCCU-Base/pull/426), fixes
  [#4797](https://github.com/OpenCCU/OpenCCU/issues/4797), @jens-maus)
* names, descriptions, units and values are escaped with the new string
  methods of ReGaHss R1.00.0388.0271 instead of chains of `Replace()`
  calls, which the WebUI therefore requires. Units show every character
  reference they contain as the character, e.g. `m&sup2;` as "m²". The unit
  field of the system variable dialog shows the unit as stored (e.g.
  `&deg;C` instead of "°C"), so saving the dialog no longer changes it, and
  the start page of the guest user shows names of favorites containing `&`,
  `<` or `>` correctly instead of escaped twice. The login page shows the
  names of the users as text: markup in a first or last name was
  interpreted by the browser.
  ([#420](https://github.com/OpenCCU/OpenCCU-Base/pull/420), @jens-maus)
* the profiles of direct links show umlauts instead of escape
  sequences such as "T%FCr %F6ffnen" ("Tür öffnen"), e.g. in the profile
  list and description of a door lock, the access receivers, the virtual
  receivers of switch, dimmer and blind actuators and the names of their
  parameters.
  ([#422](https://github.com/OpenCCU/OpenCCU-Base/pull/422), @jens-maus)
* the description of a favorite is shown as text on the favorites page and
  the guest start page: markup in it was interpreted by the browser, as it
  was written into the page without escaping.
  ([#421](https://github.com/OpenCCU/OpenCCU-Base/pull/421), @jens-maus)
* the link profile pages of several senders showed no texts because
  their localization table could not be read: the German tables of the
  rain quantity and wind direction senders of blind actuators and 12
  English tables (e.g. humidity, rain drop and wind speed senders, the
  heat demand pump senders of the MIOB and the virtual key of dual white
  lights) contained a missing or doubled comma or a broken string.
  ([#423](https://github.com/OpenCCU/OpenCCU-Base/pull/423), @jens-maus)
* units of data points and system variables that contain a character
  reference, such as `&#176;C` of CUxD devices or `&deg;C` and `&euro;`
  entered as the unit of a system variable, are shown as the character
  again ("°C", "€") instead of the reference itself in the conditions and
  activities of the program editor, the program list, the system protocol
  and the system variable views. Markup in a unit is still shown as text.
  (fixes [OpenCCU/OpenCCU#4790](https://github.com/OpenCCU/OpenCCU/issues/4790),
  @jens-maus)
* the program list no longer changes the programs it shows: it set an
  invalid comparison or trigger of the first condition of a program to a
  default when the list was shown. After a channel is selected for a
  condition or an activity in the program editor, the first entry shown
  for the new channel is now saved once the condition or activity is shown
  again, instead of after a fixed delay, which could save the entry of the
  previous channel. Together with ReGaHss R1.00.0388.0270, which corrects
  the invalid settings of a condition or activity when its data point or
  system variable is changed, this fixes programs which only triggered
  once, never or on the wrong value after they were edited.
  ([#406](https://github.com/OpenCCU/OpenCCU-Base/pull/406), see
  [OpenCCU/OpenCCU#4775](https://github.com/OpenCCU/OpenCCU/issues/4775),
  [OpenCCU/OpenCCU#4776](https://github.com/OpenCCU/OpenCCU/issues/4776),
  @jens-maus)
* the message of an invalid or expired session ("Die Sitzung ist ungültig
  oder abgelaufen!") is shown centered in the content area like the login
  mask, with the link to the login ("Neu anmelden") as a WebUI button, and in
  the language of the WebUI. It needs a ReGaHss (R1.00.0388.0270 or newer) that marks the
  message with the id `sessionInvalid` and the keys of its translations;
  with an older ReGaHss the message is shown as before.
  ([#415](https://github.com/OpenCCU/OpenCCU-Base/pull/415),
  [#368](https://github.com/OpenCCU/OpenCCU-Base/pull/368),
  @unbox-digital-print, @MichaelN0815, @jens-maus)

## 3.89.13 (2026-11-18)

* the date, time and name filters of the system protocol are applied with
  Enter, as the filters of the other lists already are.
  ([#385](https://github.com/OpenCCU/OpenCCU-Base/pull/385), see
  [OpenCCU/OpenCCU#3150](https://github.com/OpenCCU/OpenCCU/issues/3150),
  @MichaelN0815)
* system variable values with HTML are shown with their layout again: since
  3.89.12 the start page kept only simple text formatting, so a value built
  as a table was shown as one line of text. The values now also keep blocks
  (`div`, `p`, `pre`, `blockquote`, `center`, `hr`, `h1` to `h6`), lists
  (`ul`, `ol`, `li`, `dl`, `dt`, `dd`) and tables (`table`, `caption`,
  `colgroup`, `col`, `thead`, `tbody`, `tfoot`, `tr`, `td`, `th`), the
  presentational attributes of these elements (`align`, `valign`, `width`,
  `height`, `bgcolor`, `border`, `cellpadding`, `cellspacing`, `colspan`,
  `rowspan`, `span`; `color`, `size` and `face` of `font`) and the `style`
  declarations for colors, fonts, text, spacing, borders and sizes. Scripts,
  event handlers, images, links, forms, `class`, `id`, positioning and
  `url()` are still removed. The same rules now apply wherever the WebUI
  shows the value of a system variable (the system variable list, the
  favorites and the system variables of a channel under "Status and
  control"), which showed the value as unfiltered HTML before, so that a
  value set by one user could run scripts in the browser of another user
  ([#374](https://github.com/OpenCCU/OpenCCU-Base/pull/374), fixes
  [OpenCCU/OpenCCU#4749](https://github.com/OpenCCU/OpenCCU/issues/4749),
  @jens-maus)
* changing a program condition from a device selection to a system state,
  a time control or an empty selection no longer leaves the channel of the
  previous device selection in the condition (`ConditionChannel()`); it is
  reset when the type of the condition changes and set again when a
  channel is chosen. Conditions saved before keep their stale channel.
  ([#371](https://github.com/OpenCCU/OpenCCU-Base/pull/371),
  fixes [OpenCCU/OpenCCU#3030](https://github.com/OpenCCU/OpenCCU/issues/3030),
  @MichaelN0815)

## 3.89.12 (2026-11-16)

### Changes

Entries marked "OpenCCU patch NNNN" were an OpenCCU rootfs patch of the
WebUI before; they describe the function of the patch and what was corrected
or extended in it.

* the help page shows in the HomeMatic-RF (HmRF) block whether a
  BidCos-RF security key is set ("Security Key": `set (index N)` or
  `not set (default key)`), read with `crypttool` from
  `/etc/config/crypttool.cfg`; if the key index of `rfd` in
  `/etc/config/keys` differs, it is added (`rfd: index N`). Before, this
  could only be checked with a script
  ([#365](https://github.com/OpenCCU/OpenCCU-Base/pull/365); refs
  [OpenCCU/OpenCCU#4726](https://github.com/OpenCCU/OpenCCU/issues/4726),
  @MichaelN0815)
* a firmware update now needs 1.8 GB instead of 2.8 GB of free user space
  if the recovery system unpacks the disk image of the update as sparse file
  (OpenCCU with BusyBox `dd conv=sparse`), otherwise the 2.8 GB remain.
  After the upload, the maintenance page also checks whether the recovery
  system will have enough free space to prepare the uploaded file, and if
  not shows the available and the required space and removes the file,
  instead of rebooting into the recovery system, where the update failed
  ([#366](https://github.com/OpenCCU/OpenCCU-Base/pull/366); refs
  [OpenCCU/OpenCCU#4741](https://github.com/OpenCCU/OpenCCU/pull/4741),
  @jens-maus)
* the teach-in dialog shows below the teach-in counter of HmIP-RF and
  HmIP-Wired whether the eQ-3 key server, which the teach-in of Homematic
  IP devices needs, can be reached from the CCU. It checks the server the
  HmIP server uses (`KeyServer.Gateway.URL` and `KeyServer.Gateway.Port` of
  `/var/etc/crRFD.conf` or of `/etc/config/crRFD/hmip_user.conf`, by default
  `secgtw.homematic.com`, port 8443), and only if a Homematic IP interface
  is present
  ([#355](https://github.com/OpenCCU/OpenCCU-Base/pull/355); refs
  [OpenCCU/OpenCCU#3405](https://github.com/OpenCCU/OpenCCU/issues/3405),
  @MichaelN0815, @jens-maus)
* "Inbox" in the teach-in dialog now also stops the BidCos-RF and HmIP-RF
  teach-in mode when the interface was only found by the dialog's own
  check and not yet by the interface monitor of the WebUI. Before, the
  teach-in mode stayed active (OpenCCU patch 0039)
  ([#355](https://github.com/OpenCCU/OpenCCU-Base/pull/355), @MichaelN0815,
  @jens-maus)
* a page that is opened or reloaded while another page is still loading is
  now loaded afterwards; before, the WebUI ignored it. A click in the menu
  during a page load now opens the clicked page, and two quick changes of
  the "internal" checkbox in the system variable list show the saved state
  of both. Only the last such request is carried out, and none if another
  page of the menu was opened meanwhile
  ([#353](https://github.com/OpenCCU/OpenCCU-Base/pull/353); refs
  [OpenCCU/OpenCCU#4361](https://github.com/OpenCCU/OpenCCU/issues/4361),
  @jens-maus)
* the hints and errors below the system variable dialog (e.g. that the type
  of an existing alarm variable cannot be changed) are shown as plain text
  again. They looked like a button before (OpenCCU patch 0206)
  ([#354](https://github.com/OpenCCU/OpenCCU-Base/pull/354), @jens-maus)
* the value dialog of a system variable (a click on its value in "Status and
  control" or on the start page) sets only the value. It saved the whole
  variable before, so it also rewrote its name, description, unit, value
  names, value list, range and channel assignment, and armed an alarm
  variable again. The dialog is now also offered for the presence variable,
  which the whole save would have turned into a logic variable
  (OpenCCU patch 0097)
  ([#352](https://github.com/OpenCCU/OpenCCU-Base/pull/352), @jens-maus)
* the system variable dialog shows the text of a string variable as it is
  stored. It decoded the value a second time, so percent sequences in the
  text changed: `A%41` was shown and saved as `AA`, and a text with `%99`
  left the field empty, so saving the dialog erased the value
  (OpenCCU patch 0097)
  ([#351](https://github.com/OpenCCU/OpenCCU-Base/pull/351), @jens-maus)
* a text with several translation placeholders without a space in between
  is now translated completely, for example the functions of a channel in
  the device inbox (`${funcLight};${funcHeating};`) or a system variable
  value with a line break (`${a}<br/>${b}`). Before, `translateString()`
  took them as one placeholder, translated only the first key and dropped
  the rest of the text. Keys with characters such as `-` or `.` (device
  types) are still found.
  ([#349](https://github.com/OpenCCU/OpenCCU-Base/pull/349), @jens-maus)
* the values of the system variables shown on the start page keep only
  simple text formatting (`br`, `b`, `strong`, `i`, `em`, `u`, `s`,
  `small`, `sub`, `sup`, and `span` and `font` with a color). Other markup,
  attributes and event handlers are removed, both when the start page is
  loaded and in its periodic updates, so a value set by one user can no
  longer run scripts in the browser of another user
  ([#348](https://github.com/OpenCCU/OpenCCU-Base/pull/348), @jens-maus)
* controls that are only clickable texts or images can be used with the
  keyboard: the header logo and save button, the alarm and service message
  counters, the logout button and the user name, the device count of the
  firmware overview on the start page, the time on the start page, the
  arrows that sort the system variables of the start page in the user
  account settings, the help icon, program names and
  the activity switch on the programs page, the program start buttons and the
  channel names in the device, room and function lists. They are reachable
  with Tab and react to Enter and Space; icons without text get a translated
  label for screen readers
  ([#347](https://github.com/OpenCCU/OpenCCU-Base/pull/347), @jens-maus)
* when the location is transferred to the Homematic IP devices (time and
  position settings), a message now lists the devices whose update failed;
  before, only a failed lookup of the position data was reported.
  ([#345](https://github.com/OpenCCU/OpenCCU-Base/pull/345), @jens-maus)
* the heating control of "Status and control" shows an actual temperature
  of 0 °C and a battery voltage of 0 V instead of hiding the row
  (OpenCCU patch 0042 checked them for a true value).
  ([#344](https://github.com/OpenCCU/OpenCCU-Base/pull/344), @jens-maus)
* a number input of the device settings that is checked in place (for
  example the power threshold of the power meters) no longer rewrites an
  unchanged value with more decimal places when it loses the focus, so
  saving no longer sends the unchanged value to the device again.
  ([#346](https://github.com/OpenCCU/OpenCCU-Base/pull/346), @jens-maus)
* the JSON API (`/api/homematic.cgi`) escapes all control characters
  (U+0000 to U+001F) in strings as JSON requires; a name or value with
  such a character, e.g. a vertical tab, made the whole response invalid
  JSON before.
  ([#343](https://github.com/OpenCCU/OpenCCU-Base/pull/343), @jens-maus)
* the WebUI is branded as OpenCCU: the OpenCCU logos (installed to
  `www/ise/img/occu-logo*.png`) replace the Homematic logos in the header,
  on the login and logout pages, the help pages, the error pages and while
  the WebUI is loading, and the product name in the English and German texts
  is "OpenCCU". The help page shows the OpenCCU version and platform, the
  OpenCCU and eQ-3 copyright, links to the OpenCCU project and
  documentation, the Icons8 attribution of the menu icons and tables with
  information on the hardware, software, operating system and the
  Homematic IP and BidCos radio modules. The available software version is
  read from `https://openccu.de/LATEST-VERSION.js`; the download button opens
  the latest OpenCCU release on GitHub, and the direct download stores the
  release image of the own platform in `/usr/local/tmp/firmwareUpdateFile`.
  The current software version shows the platform and is taken from
  `WEBUI_VERSION` (filled in by the OpenCCU build) instead of the firmware
  of the BidCos-RF interface. In containers (OCI, LXC) the maintenance page
  explains that updates are done with the container platform instead of
  showing the update steps; in OCI containers the network settings only
  offer the host name, and in OCI and LXC containers the time cannot be set
  manually and the NTP settings are hidden. Saving the location updates the
  time zone of the system (`/bin/updateTZ.sh`) before the time zone offsets
  are read. The UPnP device description (`upnp/basic_dev.cgi`) describes an
  OpenCCU Basic:1 device without services and finds the IP address with
  `ip`, the entry page of the WebUI (`index.htm`) redirects in its own
  frame instead of the top window, so the WebUI also works inside a frame,
  and "external USB storage" is called "external storage" (OpenCCU patch
  0001). Compared to the patch, the direct download reports a failure
  instead of a script error when the latest version or the platform cannot
  be determined, and the help page shows "n/a" for values missing from
  `/var/hm_mode`, `/VERSION` or `/etc/config/netconfig` instead of failing,
  and uses the board serial number when the Homematic IP radio module
  reports none. The help page also escapes `&`, `<`, `>` and quotes in the
  shown values correctly (the patch produced `<lt;`) and leaves out an
  unknown CPU speed, the UPnP description no longer fails for a host name consisting
  only of hexadecimal letters (for example `cafe`), which it ran as a Tcl
  command, and the direct download reads only the `PLATFORM=` line of
  `/VERSION`.
  ([#341](https://github.com/OpenCCU/OpenCCU-Base/pull/341), @jens-maus)
* the date, time and name filters of the system protocol put the keyboard
  focus into their input field when they are opened, as the filters of the
  other lists already do.
  ([#298](https://github.com/OpenCCU/OpenCCU-Base/pull/298), fixes
  [OpenCCU/OpenCCU#3150](https://github.com/OpenCCU/OpenCCU/issues/3150),
  @MichaelN0815)
* the script editor of programs and the "Execute script" dialog use
  CodeMirror 6 with syntax highlighting of HomeMatic script, line numbers,
  code folding, bracket matching, search and autocompletion; both dialogs
  take 80% of the browser window. The script editor of programs got a button
  to run the script, and both run a script only after its syntax check
  passed and show the syntax errors otherwise. The global font rule
  `* { font-size: 12px !important }` is replaced by rules for `body` and the
  form elements, so the editor can use its own fonts. The CodeMirror bundle
  is installed to `www/webui/js/extern/codemirror6`; it is built with
  `scripts/update-codemirror.sh` from `scripts/codemirror6`, which the new
  "Update CodeMirror" workflow runs weekly to propose updates. Compared to
  the patch, both dialogs show the error of a failed script again, run
  exactly the checked script and not one whose syntax check failed to
  complete, the bundle is rebuilt from the current CodeMirror packages, the
  editor has a single border, and the key bindings of the editor work: Esc
  leaves the full screen mode (F11), Ctrl-Q folds a block, Alt-F opens the
  search, and Tab and Shift-Tab insert or remove spaces at the cursor
  instead of always indenting the whole line (OpenCCU patch 0046).
  ([#340](https://github.com/OpenCCU/OpenCCU-Base/pull/340), @jens-maus)
* deleting the last action of the terminal "else" branch of a program no
  longer leaves an empty "else" rule behind in the program. The same
  applies when "stop all running delays" is ticked in the empty "else"
  branch and cleared again. The program editor then shows the empty "else"
  placeholder again.
  ([#303](https://github.com/OpenCCU/OpenCCU-Base/pull/303), fixes
  [OpenCCU/OpenCCU#2968](https://github.com/OpenCCU/OpenCCU/issues/2968),
  @MichaelN0815)
* `hm_startup` no longer tries to name an object it failed to create while
  creating the default rooms and functions of an empty CCU, which caused a
  script error in ReGa; it continues with the next object as before.
  ([#339](https://github.com/OpenCCU/OpenCCU-Base/pull/339), @jens-maus)
* the size of the WebUI follows the browser window with CSS instead of
  JavaScript: the header, menu bar and footer have fixed heights, the
  content area takes the remaining height and scrolls by itself, and the
  room, function and device lists of "Status and control" as well as the
  login and logout pages use the full window. The resize handlers of the
  WebUI and its pages (`WebUI.resize()`, `resize()` of the pages,
  `recalcDivs()` of the login and logout pages) are gone; the duty cycle on
  the start page is shown when the page is loaded (OpenCCU patch 0154).
  ([#338](https://github.com/OpenCCU/OpenCCU-Base/pull/338), @jens-maus)
* a system language (German or English) can be chosen under "Settings" >
  "User management" ("Set system language"); the dialog also opens after
  login as long as none is chosen. It renames the default rooms, functions
  and system variables (name, description and value names) that still carry
  their default name to the chosen language and remembers the untranslated
  name as metadata, so a later change of the language renames them again;
  names changed by the user are kept. The rain system variables created by
  `hm_autoconf` get their name in the chosen language, and `hm_autoconf`
  finds the default functions by their untranslated name. New JSON-RPC
  methods `CCU.getSystemLanguage` and `CCU.setSystemLanguage` (admin only).
  Compared to the patch, `CCU.setSystemLanguage` only accepts `de` and `en`
  (OpenCCU patch 0109).
  ([#336](https://github.com/OpenCCU/OpenCCU-Base/pull/336), @jens-maus)
* the buttons of the control panel ("Settings" > "Control panel") are no
  longer laid out in a fixed table of four columns but wrap according to the
  width of the window, so they stay usable in narrow windows and on mobile
  devices (OpenCCU patch 0150).
  ([#324](https://github.com/OpenCCU/OpenCCU-Base/pull/324), @jens-maus)
* the file selection of the software update, the certificate upload, the
  backup restore, the add-on installation and the device firmware upload
  shows a "Choose file..." button and the name of the selected file instead
  of the browser's file input; the selection stays reachable with the
  keyboard and the button shows a focus outline. Except for the add-on
  installation, it only offers files of the expected type, and the buttons
  of the software update, certificate upload and backup restore are placed
  below their description. Compared to the patch, the download button of the
  software update is aligned with the other buttons again, other file inputs
  of the WebUI stay visible, the software update also offers tar archives
  and SD card, rootfs and bootfs images, and cancelling the file selection
  shows "No file selected." again instead of failing (OpenCCU patch 0163).
  ([#323](https://github.com/OpenCCU/OpenCCU-Base/pull/323), @jens-maus)
* the error pages shown while the CCU is starting (HTTP 500 and 503) center
  the logo and the hint to wait in the middle of the window and no longer
  show a separate heading. The content is shown and the check for the
  redirect starts as soon as the page is translated instead of waiting for
  the logo, and the check no longer blocks the page while it waits for an
  answer and continues after a failed request; without JavaScript the
  content stays hidden as before (OpenCCU patch 0149).
  ([#322](https://github.com/OpenCCU/OpenCCU-Base/pull/322), @jens-maus)
* style fixes across the WebUI: the lists of "Status and control", the
  device, room, function, program, system variable and user lists, the
  service and alarm messages, the system protocol, the device parameters,
  direct links and profiles, the firmware overview and the diagram and group
  pages of the HMServer use the full width with fixed widths only for icon,
  picture and action columns, have uniform header cells and buttons, and no
  longer set their height in JavaScript. Entries of "Status and control" are
  highlighted under the mouse pointer, and an administrator opens the
  configuration of a device by clicking its picture there. Device pictures
  are centered, the blind and light controls are aligned, the German tree
  view buttons of the footer break into two lines, a horizontal rule uses the
  separator color of the theme and checkboxes are aligned with their label.
  The key and serial number of a Homematic IP device are entered in upper
  case. The favorites viewer uses a table of its own, and the header of the
  function column in the room list is closed with `</th>`. Loading the
  channels of a room or function in the room and function list resets only
  the sort header, so the filter buttons keep working (OpenCCU patch 0039).
  ([#321](https://github.com/OpenCCU/OpenCCU-Base/pull/321), @jens-maus)
* fix the time settings reporting that the position was transferred to the
  Homematic IP devices when reading the position data failed: the page now
  says that the devices were not updated, and a newly added device keeps its
  own position in this case instead of stopping with a script error.
  ([#320](https://github.com/OpenCCU/OpenCCU-Base/pull/320), @jens-maus)
* fix saving a system variable in its dialog when its name or description
  contains characters the dialog does not allow, as scripts or other tools
  can set them: the dialog then refused to save, also when only the value
  was changed. Name and description are now only checked when they were
  edited, and are escaped for the ReGa script. Saving also no longer
  replaces the name, the description and the value names of variables like
  the presence variable (`${sysVarPresence}`) by their translation, and a
  quote no longer cuts off the description.
  ([#319](https://github.com/OpenCCU/OpenCCU-Base/pull/319), @jens-maus)
* HTML-escape the names of devices, channels, rooms, functions, programs,
  system variables and favorites where the WebUI writes them into HTML, so
  markup like `<b>` that scripts or other tools put into a name is shown as
  text, and a quote no longer cuts off the name in the edit dialog of a
  system variable. This covers "Status and control", the device, room,
  function and program lists, the favorites and their editor, the start
  page, the service and alarm messages, the program editor and the channel
  chooser. Room and function names that are updated after assigning a
  channel, and the alarm and service entries of the event log, are also
  escaped for JavaScript now, as they broke on an apostrophe or a quote.
  ([#315](https://github.com/OpenCCU/OpenCCU-Base/pull/315); refs
  [OpenCCU/OpenCCU#4632](https://github.com/OpenCCU/OpenCCU/issues/4632),
  @jens-maus)
* fix the translation of pages decoding %-escapes like `%3C` in names and
  other texts next to a translation placeholder, so that they could be
  rendered as HTML. Only the translations themselves are decoded now. Unknown
  placeholders in translated strings are no longer decoded either, and `$&`
  or `$1` in a translation is inserted literally.
  ([#316](https://github.com/OpenCCU/OpenCCU-Base/pull/316); refs
  [OpenCCU/OpenCCU#4632](https://github.com/OpenCCU/OpenCCU/issues/4632),
  @jens-maus)
* more countries, cities and time zones in the time settings: the location
  list has about 150 countries with their cities and IANA time zones, and the
  time zone selection also offers all zones of `zone.tab`. The UTC offsets
  set on Homematic IP devices with a week profile are now taken from the
  configured time zone of the system instead of a fixed table, also in the
  southern hemisphere. A saved time zone with an old name (like
  `Europe/Kiev`) is selected under its current name (OpenCCU patch 0054).
  ([#318](https://github.com/OpenCCU/OpenCCU-Base/pull/318), @jens-maus)
* advanced editing of a system variable: the type of a system variable
  used in programs can no longer be changed, and the dialog names these
  programs. An existing variable cannot become an alarm variable and an alarm
  variable keeps its type. A changed value list shows the affected programs
  and can move their references to the new positions of the entries, a
  narrowed number range shows the programs that use values outside it. An
  empty value list and a minimum above the maximum are rejected. Value names
  and value lists are shown as text and escaped for the ReGa script, and the
  value selection follows the edited value names and value list. Saving no
  longer keeps the value names and value list of the previous type (OpenCCU
  patch 0206).
  ([#317](https://github.com/OpenCCU/OpenCCU-Base/pull/317), @jens-maus)
* change the value of a system variable directly: administrators can click
  the value of a system variable (except the presence variable) in "Status
  and control", in a favorite on the start page or in the system variables of
  the user on the start page to change it in a small dialog, and the dialog
  for creating and editing a system variable gets a field for its value. The
  channel assignment of the dialog is now a checkbox. Text values and units
  are shown as text in the dialog, so a text value with entities like `&amp;`
  is no longer changed on saving and `</textarea>` in it no longer breaks the
  dialog (OpenCCU patch 0097).
  ([#313](https://github.com/OpenCCU/OpenCCU-Base/pull/313), @jens-maus)
* fix the program list, the device, channel, room and function lists, the
  inbox, the service messages and the user administration failing to load,
  and deleting a program or choosing a user on the login page failing, when
  the name of a device, channel, room, function, program or user, or the
  description of a program, contains an apostrophe, a quote or a backslash,
  as scripts or other tools can set them. These names are now escaped
  wherever they are passed to JavaScript, and program names in the program
  list XML.
  ([#312](https://github.com/OpenCCU/OpenCCU-Base/pull/312); refs
  [OpenCCU/OpenCCU#4632](https://github.com/OpenCCU/OpenCCU/issues/4632),
  @jens-maus)
* show the value of the presence variable in "Status and control", in the
  favorites and in the system variables of a user on the start page, where
  it was empty. It is shown as the name of its value, like a logic value.
  ([#314](https://github.com/OpenCCU/OpenCCU-Base/pull/314), @jens-maus)
* fix the program chooser, the system protocol and the value input of
  number variables in the program editor failing, and texts that a program
  sets or compares for string variables being cut off in the program editor,
  when value names, value list entries, units or descriptions of system
  variables contain apostrophes, quotes or backslashes. These texts are now also
  HTML-escaped in the program editor, the program list, the system variable
  views of "Status and control", the alarm messages, the favorites and the
  system variables of a user, so markup like `<b>` is shown as text. Values
  of string variables are still shown as HTML. Texts with quotes or
  backslashes that a program sets or compares for string variables, and
  units with quotes, can now also be saved in the program editor.
  ([#306](https://github.com/OpenCCU/OpenCCU-Base/pull/306); refs
  [OpenCCU/OpenCCU#4632](https://github.com/OpenCCU/OpenCCU/issues/4632),
  @jens-maus)
* sort the entries of the main menu's submenus alphabetically and show an
  icon before each entry. The programs menu gets a "Test script" entry, and
  the overview pages of the main menu show their sections as flexible tiles
  (OpenCCU patch 0061). The menu icons are Icons8 Material icons, see
  `www/ise/img/menuicons/README.md`.
  ([#308](https://github.com/OpenCCU/OpenCCU-Base/pull/308), @jens-maus)
* remove the unused Expect-based multipart reader from `cgi.tcl`; file uploads
  that still reach `cgi.tcl` always use the binary-safe Tcl reader, as before
  (OpenCCU patch 0203).
  ([#307](https://github.com/OpenCCU/OpenCCU-Base/pull/307), @jens-maus)
* upload firmware, add-on, backup and certificate files through a small shell
  CGI that writes the file directly to `/usr/local/tmp` instead of the Tcl
  multipart parser of `cgi.tcl`, and update `cgi.tcl` to 1.10.0. Only the
  known upload targets and files written by this CGI are accepted, and a
  certificate upload needs a readable certificate with its matching private
  key (OpenCCU patch 0031).
  ([#301](https://github.com/OpenCCU/OpenCCU-Base/pull/301); refs
  [OpenCCU/OpenCCU#4633](https://github.com/OpenCCU/OpenCCU/issues/4633),
  [OpenCCU/OpenCCU#4636](https://github.com/OpenCCU/OpenCCU/issues/4636),
  @jens-maus)
* fix the system variable chooser of the program editor staying empty, and
  the system variable lists losing a variable or failing to load, when the
  name, description, value list, value names or unit of a system variable
  contain an apostrophe (allowed in value lists and value names since
  [OpenCCU/OpenCCU#4413](https://github.com/OpenCCU/OpenCCU/pull/4413)), a
  backslash or `</script>`. These texts are now escaped wherever they are
  passed to JavaScript.
  ([#304](https://github.com/OpenCCU/OpenCCU-Base/pull/304); refs
  [OpenCCU/OpenCCU#4632](https://github.com/OpenCCU/OpenCCU/issues/4632),
  @jens-maus)
* show the duty cycle and carrier sense of every gateway (CCU, LAN gateways,
  HmIP-HAP) as one row each on the start page. Rows of gateways that
  disappear are now hidden and disconnected gateways are shown as not
  available (OpenCCU patch 0057).
  ([#293](https://github.com/OpenCCU/OpenCCU-Base/pull/293); refs
  [OpenCCU/OpenCCU#4629](https://github.com/OpenCCU/OpenCCU/issues/4629),
  @jens-maus)
* group the device firmware update dialog of the start page by device type
  and current version, with device counts and expandable serial numbers.
  Versions are now compared and sorted numerically, and the table layout is
  fixed (OpenCCU patch 0183).
  ([#292](https://github.com/OpenCCU/OpenCCU-Base/pull/292); refs
  [OpenCCU/OpenCCU#4465](https://github.com/OpenCCU/OpenCCU/issues/4465),
  [OpenCCU/OpenCCU#4625](https://github.com/OpenCCU/OpenCCU/issues/4625),
  [OpenCCU/OpenCCU#4361](https://github.com/OpenCCU/OpenCCU/issues/4361),
  @jens-maus)
* show available add-on updates on the start page. Add-on names are now
  escaped, each add-on check has a 5 second time limit, and the notice loads
  without delaying the start page (OpenCCU patch 0131).
  ([#290](https://github.com/OpenCCU/OpenCCU-Base/pull/290); refs
  [OpenCCU/OpenCCU#4619](https://github.com/OpenCCU/OpenCCU/issues/4619),
  [OpenCCU/OpenCCU#4621](https://github.com/OpenCCU/OpenCCU/issues/4621),
  @jens-maus)
* fix the switching thresholds of HmIP power meters failing to save for
  values like 1.1, and round decimal ties correctly (1.005 to 1.01).
  ([#286](https://github.com/OpenCCU/OpenCCU-Base/pull/286); refs
  [#276](https://github.com/OpenCCU/OpenCCU-Base/issues/276),
  [OpenCCU/OpenCCU#4615](https://github.com/OpenCCU/OpenCCU/issues/4615),
  @jens-maus)
* show the "Restore Config" button for BidCos-Wired devices too, now that
  hs485d supports restoring the stored configuration to a device (not yet
  tested on Wired hardware).
  ([#217](https://github.com/OpenCCU/OpenCCU-Base/pull/217); refs
  [#214](https://github.com/OpenCCU/OpenCCU-Base/issues/214),
  [#216](https://github.com/OpenCCU/OpenCCU-Base/issues/216), @jens-maus)
* validate and round parameter values in the device settings with the
  decimal places of their range instead of a fixed precision. Stored values
  no longer carry floating point residue, and the visible input of BidCos-RF
  parameters also shows the rounded or clamped value (OpenCCU patch 0119).
  ([#276](https://github.com/OpenCCU/OpenCCU-Base/pull/276); refs
  [OpenCCU/OpenCCU#4602](https://github.com/OpenCCU/OpenCCU/issues/4602),
  [OpenCCU/OpenCCU#4606](https://github.com/OpenCCU/OpenCCU/issues/4606),
  [OpenCCU/OpenCCU#4613](https://github.com/OpenCCU/OpenCCU/issues/4613),
  @jens-maus)
* add a "Service messages" checkbox to the device settings to switch off the
  service messages of a device. Saving it now succeeds for devices without
  service message datapoints (OpenCCU patch 0044).
  ([#275](https://github.com/OpenCCU/OpenCCU-Base/pull/275); refs
  [OpenCCU/OpenCCU#4600](https://github.com/OpenCCU/OpenCCU/issues/4600),
  @jens-maus)
* keep the list filters in the browser and restore them when a list is shown
  again; active filter captions are shown in red. Filters of slowly loading
  popups are now restored too, and filtering keeps working when the browser
  blocks storage (OpenCCU patch 0056).
  ([#273](https://github.com/OpenCCU/OpenCCU-Base/pull/273); refs
  [OpenCCU/OpenCCU#601](https://github.com/OpenCCU/OpenCCU/issues/601),
  [OpenCCU/OpenCCU#617](https://github.com/OpenCCU/OpenCCU/issues/617),
  [OpenCCU/OpenCCU#638](https://github.com/OpenCCU/OpenCCU/issues/638),
  [OpenCCU/OpenCCU#4590](https://github.com/OpenCCU/OpenCCU/issues/4590),
  [OpenCCU/OpenCCU#4592](https://github.com/OpenCCU/OpenCCU/issues/4592),
  [OpenCCU/OpenCCU#4595](https://github.com/OpenCCU/OpenCCU/issues/4595),
  @jens-maus)
* separate values and units consistently with a space (e.g. "21.5 °C", "100
  ms") and show ESI energy values with two decimals. Fix the free value
  input showing "°;C", a Tcl error in the PDA temperature control, and the
  ESI energy cost being calculated from the rounded value (OpenCCU patch
  0132). ([#262](https://github.com/OpenCCU/OpenCCU-Base/pull/262); refs
  [OpenCCU/OpenCCU#1670](https://github.com/OpenCCU/OpenCCU/issues/1670),
  [OpenCCU/OpenCCU#4584](https://github.com/OpenCCU/OpenCCU/issues/4584),
  [OpenCCU/OpenCCU#4585](https://github.com/OpenCCU/OpenCCU/issues/4585),
  @jens-maus)
* show humidity, battery voltage and valve state in the heating controls of
  the control pages ("n/a" for groups without a humidity sensor). A humidity
  or valve state of 0 % is now shown instead of hidden (OpenCCU patch 0042).
  ([#261](https://github.com/OpenCCU/OpenCCU-Base/pull/261); refs
  [OpenCCU/OpenCCU#2106](https://github.com/OpenCCU/OpenCCU/issues/2106),
  [OpenCCU/OpenCCU#2274](https://github.com/OpenCCU/OpenCCU/issues/2274),
  [OpenCCU/OpenCCU#2276](https://github.com/OpenCCU/OpenCCU/issues/2276),
  [OpenCCU/OpenCCU#4579](https://github.com/OpenCCU/OpenCCU/issues/4579),
  [OpenCCU/OpenCCU#4582](https://github.com/OpenCCU/OpenCCU/issues/4582),
  @jens-maus)
* remove the field test option ("Show unpublished device firmware"); device
  firmware is always fetched from the regular update server. The storage
  settings dialog no longer refers to the removed option (OpenCCU patch
  0205). ([#259](https://github.com/OpenCCU/OpenCCU-Base/pull/259); refs
  [OpenCCU/OpenCCU#3477](https://github.com/OpenCCU/OpenCCU/issues/3477),
  [OpenCCU/OpenCCU#4574](https://github.com/OpenCCU/OpenCCU/issues/4574),
  [OpenCCU/OpenCCU#4575](https://github.com/OpenCCU/OpenCCU/issues/4575),
  @jens-maus)
* place the channel highlights onto the buttons of the device images of
  HmIP-WRC6, HmIP-BSL and HmIPW-DRAP/-DRS4/-DRS8. All WRC6 variants now use
  the corrected positions, also in the older configuration pages (OpenCCU
  patch 0125). ([#256](https://github.com/OpenCCU/OpenCCU-Base/pull/256);
  refs
  [OpenCCU/OpenCCU#4565](https://github.com/OpenCCU/OpenCCU/issues/4565),
  [OpenCCU/OpenCCU#4570](https://github.com/OpenCCU/OpenCCU/issues/4570),
  [OpenCCU/OpenCCU#4571](https://github.com/OpenCCU/OpenCCU/issues/4571),
  @jens-maus)
* let the text filters of the WebUI lists match regular expressions. Fix
  plain names with "(", ")" or "+" no longer matching, and keep the filter
  text as entered when a filter is reopened (OpenCCU patch 0170).
  ([#253](https://github.com/OpenCCU/OpenCCU-Base/pull/253); refs
  [OpenCCU/OpenCCU#2035](https://github.com/OpenCCU/OpenCCU/issues/2035),
  [OpenCCU/OpenCCU#2530](https://github.com/OpenCCU/OpenCCU/issues/2530),
  [OpenCCU/OpenCCU#4560](https://github.com/OpenCCU/OpenCCU/issues/4560),
  [OpenCCU/OpenCCU#4561](https://github.com/OpenCCU/OpenCCU/issues/4561),
  @jens-maus)
* add "Rename channels" to the device configuration dialog to name all
  channels "<device name><separator><number>". The confirmation is now
  translated and invalid names are rejected before renaming (OpenCCU patch
  0099). ([#252](https://github.com/OpenCCU/OpenCCU-Base/pull/252); refs
  [OpenCCU/OpenCCU#1020](https://github.com/OpenCCU/OpenCCU/issues/1020),
  [OpenCCU/OpenCCU#4552](https://github.com/OpenCCU/OpenCCU/issues/4552),
  [OpenCCU/OpenCCU#4556](https://github.com/OpenCCU/OpenCCU/issues/4556),
  [OpenCCU/OpenCCU#4558](https://github.com/OpenCCU/OpenCCU/issues/4558),
  @jens-maus)
* fix the system protocol logging event-only boolean datapoints (e.g. the
  valve state flags of HmIP-eTRV-CL) by their label regardless of value; it
  now shows their yes/no value. Add the missing "Quick veto duration" label.
  ([#251](https://github.com/OpenCCU/OpenCCU-Base/pull/251); refs
  [OpenCCU/OpenCCU#4557](https://github.com/OpenCCU/OpenCCU/issues/4557),
  @jens-maus)
* add a Homematic IP log level to the logging settings and start, stop and
  restart the HMIPServer via monit. Fix a missing log level preselecting
  "Tracing" instead of "Errors" (OpenCCU patch 0164).
  ([#250](https://github.com/OpenCCU/OpenCCU-Base/pull/250); refs
  [OpenCCU/OpenCCU#1682](https://github.com/OpenCCU/OpenCCU/issues/1682),
  [OpenCCU/OpenCCU#4549](https://github.com/OpenCCU/OpenCCU/issues/4549),
  [OpenCCU/OpenCCU#4550](https://github.com/OpenCCU/OpenCCU/issues/4550),
  @jens-maus)
* add the Tailscale VPN switch and authentication button to the network
  settings. Saving changed network settings now says that they take effect
  after a restart, and the help mentions Tailscale's relays (OpenCCU patch
  0136). ([#249](https://github.com/OpenCCU/OpenCCU-Base/pull/249); refs
  [OpenCCU/OpenCCU#4543](https://github.com/OpenCCU/OpenCCU/issues/4543),
  [OpenCCU/OpenCCU#4544](https://github.com/OpenCCU/OpenCCU/issues/4544),
  [OpenCCU/OpenCCU#4545](https://github.com/OpenCCU/OpenCCU/issues/4545),
  @jens-maus)
* add up/down arrows to reorder the shared system variables of a user. Fix
  the arrows emptying the variable table when creating a new user; they are
  now shown only for existing users (OpenCCU patch 0095).
  ([#247](https://github.com/OpenCCU/OpenCCU-Base/pull/247); refs
  [OpenCCU/OpenCCU#1000](https://github.com/OpenCCU/OpenCCU/issues/1000),
  [OpenCCU/OpenCCU#4538](https://github.com/OpenCCU/OpenCCU/issues/4538),
  @jens-maus)
* allow assigning rooms and functions to channel 0 (maintenance channel) of
  devices and show maintenance channels in the device list. Internal
  channels are now reported as not writable, and the empty channel chooser
  hint is shown again (OpenCCU patch 0104).
  ([#246](https://github.com/OpenCCU/OpenCCU-Base/pull/246); refs
  [OpenCCU/OpenCCU#1040](https://github.com/OpenCCU/OpenCCU/issues/1040),
  [OpenCCU/OpenCCU#4533](https://github.com/OpenCCU/OpenCCU/issues/4533),
  @jens-maus)
* let administrators open the channel settings and the program editor
  directly from the status and control pages, returning there afterwards.
  Fix the editor losing its origin after its own reloads and settings links
  failing before the device list has loaded (OpenCCU patch 0138).
  ([#245](https://github.com/OpenCCU/OpenCCU-Base/pull/245); refs
  [OpenCCU/OpenCCU#1444](https://github.com/OpenCCU/OpenCCU/issues/1444),
  [OpenCCU/OpenCCU#4528](https://github.com/OpenCCU/OpenCCU/issues/4528),
  [OpenCCU/OpenCCU#4529](https://github.com/OpenCCU/OpenCCU/issues/4529),
  [OpenCCU/OpenCCU#4530](https://github.com/OpenCCU/OpenCCU/issues/4530),
  @jens-maus)
* add a "when"/"not when" selection to negate single program conditions. The
  program list now also shows "not in value range" for negated number
  variable conditions (OpenCCU patch 0077).
  ([#244](https://github.com/OpenCCU/OpenCCU-Base/pull/244); refs
  [OpenCCU/OpenCCU#884](https://github.com/OpenCCU/OpenCCU/issues/884),
  [OpenCCU/OpenCCU#4524](https://github.com/OpenCCU/OpenCCU/issues/4524),
  @jens-maus)
* show the free user space on the maintenance page and disable the update
  buttons if it is below the 2.8 GB an update needs. If the free space
  cannot be determined, show it as unknown instead of 0 MB and do not block
  the update (OpenCCU patch 0165).
  ([#242](https://github.com/OpenCCU/OpenCCU-Base/pull/242); refs
  [OpenCCU/OpenCCU#1737](https://github.com/OpenCCU/OpenCCU/issues/1737),
  [OpenCCU/OpenCCU#4513](https://github.com/OpenCCU/OpenCCU/issues/4513),
  [OpenCCU/OpenCCU#4514](https://github.com/OpenCCU/OpenCCU/issues/4514),
  @jens-maus)
* add "Activate"/"Deactivate" buttons to the channel configuration dialog to
  forward button events of a channel to the CCU without a program. Fix the
  missing translations, the wrong interface for HmIP key channels and the
  result message (OpenCCU patch 0171).
  ([#240](https://github.com/OpenCCU/OpenCCU-Base/pull/240); refs
  [OpenCCU/OpenCCU#2017](https://github.com/OpenCCU/OpenCCU/issues/2017),
  [OpenCCU/OpenCCU#1567](https://github.com/OpenCCU/OpenCCU/issues/1567),
  [OpenCCU/OpenCCU#4507](https://github.com/OpenCCU/OpenCCU/issues/4507),
  [OpenCCU/OpenCCU#4508](https://github.com/OpenCCU/OpenCCU/issues/4508),
  @jens-maus)
* fix the device, room and function control pages jumping to the first entry
  when a column header is clicked or a stored filter is reapplied; the
  selected entry now stays selected.
  ([#239](https://github.com/OpenCCU/OpenCCU-Base/pull/239); fixes
  [OpenCCU/OpenCCU#4505](https://github.com/OpenCCU/OpenCCU/issues/4505),
  @jens-maus)
* speed up the translation of WebUI pages by caching translations. Fix texts
  added or overridden by the device settings pages not being used, and
  translations with HTML entities being shown literally (OpenCCU patch
  0111). ([#237](https://github.com/OpenCCU/OpenCCU-Base/pull/237); refs
  [OpenCCU/OpenCCU#1136](https://github.com/OpenCCU/OpenCCU/issues/1136),
  [OpenCCU/OpenCCU#4503](https://github.com/OpenCCU/OpenCCU/issues/4503),
  @jens-maus)
* fix descending sorts of the device list and channel chooser swapping
  entries that compare as equal, and sort empty (null) values first instead
  of as the text "null".
  ([#236](https://github.com/OpenCCU/OpenCCU-Base/pull/236); refs
  [#234](https://github.com/OpenCCU/OpenCCU-Base/issues/234),
  [OpenCCU/OpenCCU#4500](https://github.com/OpenCCU/OpenCCU/issues/4500),
  @jens-maus)
* fix the simplified device view showing the wrong virtual channels (e.g. of
  HmIPW-DRS4 or HmIP-BSM) when channels are named. The channels of a device
  are listed by channel number again by default.
  ([#235](https://github.com/OpenCCU/OpenCCU-Base/pull/235); fixes
  [OpenCCU/OpenCCU#2939](https://github.com/OpenCCU/OpenCCU/issues/2939),
  [OpenCCU/OpenCCU#2944](https://github.com/OpenCCU/OpenCCU/issues/2944),
  @jens-maus)
* sort WebUI lists naturally ("Raum 2" before "Raum 10"), ignoring case and
  accents. Missing values now sort as empty, and descending sorts keep equal
  rows in order (OpenCCU patch 0145).
  ([#234](https://github.com/OpenCCU/OpenCCU-Base/pull/234); refs
  [OpenCCU/OpenCCU#1491](https://github.com/OpenCCU/OpenCCU/issues/1491),
  [OpenCCU/OpenCCU#4499](https://github.com/OpenCCU/OpenCCU/issues/4499),
  @jens-maus)
* fix the device list showing old gateway names after renaming, adding or
  removing a LAN gateway; the names are now refreshed after saving.
  ([#233](https://github.com/OpenCCU/OpenCCU-Base/pull/233); refs
  [#230](https://github.com/OpenCCU/OpenCCU-Base/issues/230),
  [OpenCCU/OpenCCU#4497](https://github.com/OpenCCU/OpenCCU/issues/4497),
  @jens-maus)
* fix gateway names with markup or quotes being inserted unescaped into the
  interface filter of the device list, which allowed script injection.
  ([#232](https://github.com/OpenCCU/OpenCCU-Base/pull/232); refs
  [#230](https://github.com/OpenCCU/OpenCCU-Base/issues/230),
  [OpenCCU/OpenCCU#4497](https://github.com/OpenCCU/OpenCCU/issues/4497),
  @jens-maus)
* fix the new run-at-startup option wrapping over several lines in the
  program editor; it is now labelled "autostart" in an "Options" column. Add
  the "autostart" checkbox to the program list as well.
  ([#231](https://github.com/OpenCCU/OpenCCU-Base/pull/231); fixes
  [OpenCCU/OpenCCU#4496](https://github.com/OpenCCU/OpenCCU/issues/4496),
  @jens-maus)
* show the assigned HM-LGW-O-TW-W-EU gateway of BidCos-RF devices in the
  device list and device settings, where the gateway and roaming can also be
  changed. Fix device and gateway names with special characters, a wrong
  initial roaming state, and the display changing even when the assignment
  was rejected (OpenCCU patch 0161).
  ([#230](https://github.com/OpenCCU/OpenCCU-Base/pull/230); refs
  [OpenCCU/OpenCCU#1620](https://github.com/OpenCCU/OpenCCU/issues/1620),
  [OpenCCU/OpenCCU#1671](https://github.com/OpenCCU/OpenCCU/issues/1671),
  [OpenCCU/OpenCCU#1672](https://github.com/OpenCCU/OpenCCU/issues/1672),
  [OpenCCU/OpenCCU#4493](https://github.com/OpenCCU/OpenCCU/issues/4493),
  [OpenCCU/OpenCCU#4494](https://github.com/OpenCCU/OpenCCU/issues/4494),
  [OpenCCU/OpenCCU#4495](https://github.com/OpenCCU/OpenCCU/issues/4495),
  @jens-maus)
* show the duty cycle and firmware of a HM-LGW-O-TW-W-EU only while it is
  connected, not next to a connection error.
  ([#229](https://github.com/OpenCCU/OpenCCU-Base/pull/229); refs
  [#228](https://github.com/OpenCCU/OpenCCU-Base/issues/228),
  [OpenCCU/OpenCCU#4492](https://github.com/OpenCCU/OpenCCU/issues/4492),
  @jens-maus)
* fix LAN gateways keeping an old connection state when the state request
  fails or reports another gateway; they are now shown as "not active".
  ([#228](https://github.com/OpenCCU/OpenCCU-Base/pull/228); refs
  [OpenCCU/OpenCCU#4361](https://github.com/OpenCCU/OpenCCU/issues/4361),
  @jens-maus)
* add an "Advanced Settings" dialog to the control panel for OpenCCU options
  and the system name, which is shown in the page title and breadcrumb. Fix
  system names with special characters, report failed service restarts and
  validate the backup count before saving (OpenCCU patch 0135).
  ([#227](https://github.com/OpenCCU/OpenCCU-Base/pull/227); refs
  [OpenCCU/OpenCCU#1415](https://github.com/OpenCCU/OpenCCU/issues/1415),
  [OpenCCU/OpenCCU#4484](https://github.com/OpenCCU/OpenCCU/issues/4484),
  [OpenCCU/OpenCCU#4487](https://github.com/OpenCCU/OpenCCU/issues/4487),
  [OpenCCU/OpenCCU#4488](https://github.com/OpenCCU/OpenCCU/issues/4488),
  @jens-maus)
* fix the LAN gateway table showing "undefined%" or "undefined" when the
  duty cycle or firmware is missing; the cells stay empty instead.
  ([#226](https://github.com/OpenCCU/OpenCCU-Base/pull/226); refs
  [#225](https://github.com/OpenCCU/OpenCCU-Base/issues/225),
  [OpenCCU/OpenCCU#4483](https://github.com/OpenCCU/OpenCCU/issues/4483),
  @jens-maus)
* show the duty cycle and firmware version of the LAN gateways in the LAN
  gateway configuration. Column headers are now translated, and a gateway
  missing from an update no longer keeps stale values (OpenCCU patch 0032).
  ([#225](https://github.com/OpenCCU/OpenCCU-Base/pull/225); refs
  [OpenCCU/OpenCCU#301](https://github.com/OpenCCU/OpenCCU/issues/301),
  [OpenCCU/OpenCCU#4481](https://github.com/OpenCCU/OpenCCU/issues/4481),
  [OpenCCU/OpenCCU#4482](https://github.com/OpenCCU/OpenCCU/issues/4482),
  @jens-maus)
* add the program option "Bei Zentralenstart ausführen" (run at startup) to
  the program editor; new programs no longer run at startup unless it is
  checked. ([#223](https://github.com/OpenCCU/OpenCCU-Base/pull/223); refs
  [OpenCCU/OpenCCU#223](https://github.com/OpenCCU/OpenCCU/issues/223),
  @jens-maus)
* sort favorites manually with up/down buttons in the favorites overview,
  per user list. Fix editing a favorite losing its position in other users'
  lists and favorite names with special characters breaking the page
  (OpenCCU patch 0062).
  ([#220](https://github.com/OpenCCU/OpenCCU-Base/pull/220); refs
  [OpenCCU/OpenCCU#4461](https://github.com/OpenCCU/OpenCCU/issues/4461),
  [OpenCCU/OpenCCU#4473](https://github.com/OpenCCU/OpenCCU/issues/4473),
  @jens-maus)
* improve the system variable selection dialog: select a variable by
  clicking its row, highlight internal variables and show long names in
  full, and add a "String" type filter. Rows can now also be selected with
  the keyboard (Enter/Space), and the missing filter row is fixed (OpenCCU
  patch 0029). ([#218](https://github.com/OpenCCU/OpenCCU-Base/pull/218);
  refs
  [OpenCCU/OpenCCU#4467](https://github.com/OpenCCU/OpenCCU/issues/4467),
  [OpenCCU/OpenCCU#4468](https://github.com/OpenCCU/OpenCCU/issues/4468),
  @jens-maus)
* show the "Restore Config" button only for BidCos-RF devices; on other
  interfaces it always ended with an error.
  ([#216](https://github.com/OpenCCU/OpenCCU-Base/pull/216); refs
  [#214](https://github.com/OpenCCU/OpenCCU-Base/issues/214),
  [OpenCCU/OpenCCU#4466](https://github.com/OpenCCU/OpenCCU/issues/4466),
  @jens-maus)
* fix the alarm messages page leaving the message column empty when the
  alarm was triggered by a system variable or a time module; it now shows
  the trigger and the alarm's message text.
  ([#215](https://github.com/OpenCCU/OpenCCU-Base/pull/215); refs
  [OpenCCU/OpenCCU#291](https://github.com/OpenCCU/OpenCCU/issues/291),
  @jens-maus)
* add a "Restore Config" button to the device settings page to send the
  stored configuration back to a device. It is now shown only to
  administrators, and a failed restore shows an error message (OpenCCU patch
  0151). ([#214](https://github.com/OpenCCU/OpenCCU-Base/pull/214); refs
  [OpenCCU/OpenCCU#4462](https://github.com/OpenCCU/OpenCCU/issues/4462),
  @jens-maus)
* name the object in the delete confirmation dialogs of system variables,
  users, favorites and direct links. Names with special characters are now
  shown correctly and the German word order is fixed (OpenCCU patch 0156).
  ([#213](https://github.com/OpenCCU/OpenCCU-Base/pull/213); refs
  [OpenCCU/OpenCCU#1579](https://github.com/OpenCCU/OpenCCU/issues/1579),
  [OpenCCU/OpenCCU#4458](https://github.com/OpenCCU/OpenCCU/issues/4458),
  @jens-maus)
* support the HmIP-RFUSB stick as central radio module, named "Homematic IP
  Central Control Unit" like the HmIP-CCU3 and RPI-RF-MOD. The device
  settings dialogs now also know the HmIP-RFUSB and show its image (OpenCCU
  patch 0155). ([#210](https://github.com/OpenCCU/OpenCCU-Base/pull/210),
  @jens-maus)
* fix a control panel popup that fails to load staying empty and blocking
  the WebUI; it is now closed and an error is shown. Network errors (HTTP
  status 0) are now handled as well (OpenCCU patch 0089).
  ([#205](https://github.com/OpenCCU/OpenCCU-Base/pull/205); refs
  [OpenCCU/OpenCCU#4453](https://github.com/OpenCCU/OpenCCU/issues/4453),
  @jens-maus)
* use the common thermostat settings page for HmIP-eTRV-B, -B1, -C, -C-2 and
  -CL, with window-open temperature, valve, decalcification and boost
  parameters. The valve percentage options now always select the stored
  value (OpenCCU patch 0193).
  ([#200](https://github.com/OpenCCU/OpenCCU-Base/pull/200); refs
  [OpenCCU/OpenCCU#2919](https://github.com/OpenCCU/OpenCCU/issues/2919),
  [OpenCCU/OpenCCU#2893](https://github.com/OpenCCU/OpenCCU/issues/2893),
  [OpenCCU/OpenCCU#4444](https://github.com/OpenCCU/OpenCCU/issues/4444),
  @jens-maus)
* show the maintenance datapoints of a device, such as battery, signal
  strength, error flags and operating time, in the tile of its maintenance
  channel. Wrong labels were fixed: an active sabotage error is no longer
  shown as "Sabotage OK" (and vice versa), heating and cooling are no longer
  swapped, and the particulate matter sensor error gets a readable label
  (OpenCCU patch 0144).
  ([#199](https://github.com/OpenCCU/OpenCCU-Base/pull/199); refs
  [OpenCCU/OpenCCU#1487](https://github.com/OpenCCU/OpenCCU/issues/1487),
  [OpenCCU/OpenCCU#1538](https://github.com/OpenCCU/OpenCCU/issues/1538),
  [OpenCCU/OpenCCU#2008](https://github.com/OpenCCU/OpenCCU/issues/2008),
  [OpenCCU/OpenCCU#4440](https://github.com/OpenCCU/OpenCCU/issues/4440),
  [OpenCCU/OpenCCU#4441](https://github.com/OpenCCU/OpenCCU/issues/4441),
  [OpenCCU/OpenCCU#4442](https://github.com/OpenCCU/OpenCCU/issues/4442),
  @jens-maus)
* add a "Restart in recovery mode" button to the maintenance page. The
  restart was changed to report an error when saving the settings or
  starting the restart fails, without leaving the recovery flag behind, so a
  later normal restart no longer boots into the recovery system unexpectedly
  (OpenCCU patch 0012).
  ([#194](https://github.com/OpenCCU/OpenCCU-Base/pull/194); refs
  [OpenCCU/OpenCCU#4433](https://github.com/OpenCCU/OpenCCU/issues/4433),
  [OpenCCU/OpenCCU#4434](https://github.com/OpenCCU/OpenCCU/issues/4434),
  [OpenCCU/OpenCCU#4435](https://github.com/OpenCCU/OpenCCU/issues/4435),
  [OpenCCU/OpenCCU#4436](https://github.com/OpenCCU/OpenCCU/issues/4436),
  [OpenCCU/OpenCCU#4379](https://github.com/OpenCCU/OpenCCU/issues/4379),
  [#134](https://github.com/OpenCCU/OpenCCU-Base/issues/134), @jens-maus)
* remove the ineffective ReGa version selection ("Version Logikschicht")
  from the maintenance page. The unused API method `User.setReGaVersion`,
  which let any user write `/etc/config/ReGaHssVersion`, is removed as well
  (OpenCCU patch 0008).
  ([#193](https://github.com/OpenCCU/OpenCCU-Base/pull/193); refs
  [OpenCCU/OpenCCU#4431](https://github.com/OpenCCU/OpenCCU/issues/4431),
  @jens-maus)
* add an offset and an optional duration in minutes to the daytime and
  nighttime astro options of the time module in programs. The program text
  of normal time ranges was fixed to show the end time ("until HH:MM") again
  (OpenCCU patch 0073).
  ([#188](https://github.com/OpenCCU/OpenCCU-Base/pull/188); refs
  [OpenCCU/OpenCCU#4426](https://github.com/OpenCCU/OpenCCU/issues/4426),
  [OpenCCU/OpenCCU#4427](https://github.com/OpenCCU/OpenCCU/issues/4427),
  @jens-maus)
* keep the right column of the status and control pages by device, room and
  function in sync with the name filter of the left column. The case where
  the filter hides all entries was fixed: the right column is now emptied
  instead of still showing the channels of an entry that is no longer listed
  (OpenCCU patch 0196).
  ([#186](https://github.com/OpenCCU/OpenCCU-Base/pull/186); refs
  [OpenCCU/OpenCCU#2973](https://github.com/OpenCCU/OpenCCU/issues/2973),
  [OpenCCU/OpenCCU#2974](https://github.com/OpenCCU/OpenCCU/issues/2974),
  [OpenCCU/OpenCCU#4424](https://github.com/OpenCCU/OpenCCU/issues/4424),
  [OpenCCU/OpenCCU#4425](https://github.com/OpenCCU/OpenCCU/issues/4425),
  @jens-maus)
* add favicons, an Apple touch icon and a web app manifest, so browsers and
  mobile devices show a high-resolution icon and the app name OpenCCU. The
  manifest icons were made usable as normal app icons too, not only as
  maskable icons (OpenCCU patch 0036).
  ([#158](https://github.com/OpenCCU/OpenCCU-Base/pull/158); refs
  [OpenCCU/OpenCCU#1559](https://github.com/OpenCCU/OpenCCU/issues/1559),
  [OpenCCU/OpenCCU#4409](https://github.com/OpenCCU/OpenCCU/issues/4409),
  [OpenCCU/OpenCCU#4410](https://github.com/OpenCCU/OpenCCU/issues/4410),
  [OpenCCU/OpenCCU#4361](https://github.com/OpenCCU/OpenCCU/issues/4361),
  @jens-maus)
* fix the type label of the HmIP-PS-A, which was shown as "HMIP-PS-A" (from
  eQ-3).
  ([homematicip#15](https://github.com/homematicip/OpenCCU-Base/pull/15),
  @cn-eq3)
* show HTML system variable values in the user favorites on the start page
  as HTML also after they are updated, and stop quotes in values from
  breaking the update. The escaping was corrected so that backslashes in
  values are no longer lost and no longer break the update (OpenCCU patch
  0075). ([#136](https://github.com/OpenCCU/OpenCCU-Base/pull/136); refs
  [OpenCCU/OpenCCU#856](https://github.com/OpenCCU/OpenCCU/issues/856),
  [OpenCCU/OpenCCU#4383](https://github.com/OpenCCU/OpenCCU/issues/4383),
  [OpenCCU/OpenCCU#4385](https://github.com/OpenCCU/OpenCCU/issues/4385),
  [OpenCCU/OpenCCU#4361](https://github.com/OpenCCU/OpenCCU/issues/4361),
  @jens-maus)
* add a button to the system variable list to show or hide internal system
  variables, show them with a grey background, and add a checkbox to mark a
  variable as internal. The page was corrected to reload only after the
  change is saved, so it no longer shows the old state (OpenCCU patch 0134).
  ([#132](https://github.com/OpenCCU/OpenCCU-Base/pull/132); refs
  [OpenCCU/OpenCCU#1400](https://github.com/OpenCCU/OpenCCU/issues/1400),
  [OpenCCU/OpenCCU#4375](https://github.com/OpenCCU/OpenCCU/issues/4375),
  [OpenCCU/OpenCCU#4376](https://github.com/OpenCCU/OpenCCU/issues/4376),
  [OpenCCU/OpenCCU#4377](https://github.com/OpenCCU/OpenCCU/issues/4377),
  @jens-maus)
* fix system variables with a line break in their description or value list,
  which broke the system variable selection and the system variable list.
  The system variable list was corrected to show these line breaks as line
  breaks instead of visible "<br/>" text (OpenCCU patch 0035).
  ([#130](https://github.com/OpenCCU/OpenCCU-Base/pull/130); refs
  [OpenCCU/OpenCCU#4368](https://github.com/OpenCCU/OpenCCU/issues/4368),
  [OpenCCU/OpenCCU#4370](https://github.com/OpenCCU/OpenCCU/issues/4370),
  @jens-maus)
* show the LED colour of the HM-OU-LED16 keys next to the keys on the
  control page. The layout of other devices with short-press-only keys
  (HM-Sen-DB) was fixed, which had lost a table cell (OpenCCU patch 0091).
  ([#129](https://github.com/OpenCCU/OpenCCU-Base/pull/129); refs
  [OpenCCU/OpenCCU#985](https://github.com/OpenCCU/OpenCCU/issues/985),
  [OpenCCU/OpenCCU#4366](https://github.com/OpenCCU/OpenCCU/issues/4366),
  [OpenCCU/OpenCCU#4367](https://github.com/OpenCCU/OpenCCU/issues/4367),
  @jens-maus)
* store install wizard and firewall hint acknowledgements per user ID, so
  accounts with similar names no longer share them and a session can only
  acknowledge for its own account. Existing acknowledgements are taken over.
  ([#128](https://github.com/OpenCCU/OpenCCU-Base/pull/128); refs
  [OpenCCU/OpenCCU#4361](https://github.com/OpenCCU/OpenCCU/issues/4361),
  @jens-maus)
* show the role and UI mode of the logged-on user in the header; users and
  administrators can click their name to open their account settings. This
  was fixed so that the install wizard or firewall hint no longer reappears
  whenever the user's role, UI mode or language changes (OpenCCU patch
  0141). ([#127](https://github.com/OpenCCU/OpenCCU-Base/pull/127); refs
  [OpenCCU/OpenCCU#1463](https://github.com/OpenCCU/OpenCCU/issues/1463),
  [OpenCCU/OpenCCU#4360](https://github.com/OpenCCU/OpenCCU/issues/4360),
  [OpenCCU/OpenCCU#4361](https://github.com/OpenCCU/OpenCCU/issues/4361),
  [OpenCCU/OpenCCU#4364](https://github.com/OpenCCU/OpenCCU/issues/4364),
  [#126](https://github.com/OpenCCU/OpenCCU-Base/issues/126), @jens-maus)
* stop the install wizard or the firewall hint from appearing on every login
  for user names with several blanks, slashes or umlauts. The WebUI was
  corrected to also remove all other special characters, so it always finds
  the confirmation the CCU saved for the user (OpenCCU patch 0055).
  ([#126](https://github.com/OpenCCU/OpenCCU-Base/pull/126); refs
  [OpenCCU/OpenCCU#600](https://github.com/OpenCCU/OpenCCU/issues/600),
  [OpenCCU/OpenCCU#4362](https://github.com/OpenCCU/OpenCCU/issues/4362),
  [OpenCCU/OpenCCU#4363](https://github.com/OpenCCU/OpenCCU/issues/4363),
  @jens-maus)
* add a "Save changes" button to the header that saves the configuration
  permanently. A script error was fixed that guest users got on every page
  update and when clicking the header logo (OpenCCU patch 0090).
  ([#125](https://github.com/OpenCCU/OpenCCU-Base/pull/125); refs
  [OpenCCU/OpenCCU#979](https://github.com/OpenCCU/OpenCCU/issues/979),
  [OpenCCU/OpenCCU#4354](https://github.com/OpenCCU/OpenCCU/issues/4354),
  [OpenCCU/OpenCCU#4357](https://github.com/OpenCCU/OpenCCU/issues/4357),
  @jens-maus)
* allow device firmware updates on systems with HmIP-RF only, by checking
  the duty cycle of the HmIP-RF interface when there is no BidCos-RF
  interface. The check was corrected to also use HmIP-RF when BidCos-RF
  reports no interface, instead of starting the update without a duty cycle
  check (OpenCCU patch 0068).
  ([#124](https://github.com/OpenCCU/OpenCCU-Base/pull/124); refs
  [OpenCCU/OpenCCU#770](https://github.com/OpenCCU/OpenCCU/issues/770),
  [OpenCCU/OpenCCU#4349](https://github.com/OpenCCU/OpenCCU/issues/4349),
  [OpenCCU/OpenCCU#4351](https://github.com/OpenCCU/OpenCCU/issues/4351),
  @jens-maus)
* report failed add-on operations such as an uninstall correctly instead of
  "Failure Success", point to an error log, and refresh the add-on list
  afterwards. A failed uninstall was changed to keep the add-on so it can be
  retried, error output of a successful script no longer counts as a
  failure, and a failure to write the error log is reported (OpenCCU patch
  0147). ([#123](https://github.com/OpenCCU/OpenCCU-Base/pull/123); refs
  [OpenCCU/OpenCCU#1500](https://github.com/OpenCCU/OpenCCU/issues/1500),
  [OpenCCU/OpenCCU#4347](https://github.com/OpenCCU/OpenCCU/issues/4347),
  [OpenCCU/OpenCCU#4348](https://github.com/OpenCCU/OpenCCU/issues/4348),
  [OpenCCU/OpenCCU#4350](https://github.com/OpenCCU/OpenCCU/issues/4350),
  @jens-maus)
* show the extended channel descriptions of HmIP channels again, for example
  in the device settings. A script error was fixed for HmIP-WGT/WGTC
  channels that are not loaded yet; they now get the generic description
  instead (OpenCCU patch 0190).
  ([#121](https://github.com/OpenCCU/OpenCCU-Base/pull/121); refs
  [OpenCCU/OpenCCU#2898](https://github.com/OpenCCU/OpenCCU/issues/2898),
  [OpenCCU/OpenCCU#2902](https://github.com/OpenCCU/OpenCCU/issues/2902),
  [OpenCCU/OpenCCU#4343](https://github.com/OpenCCU/OpenCCU/issues/4343),
  [OpenCCU/OpenCCU#4344](https://github.com/OpenCCU/OpenCCU/issues/4344),
  @jens-maus)
* keep the arrow, page and space keys scrolling the page after a page
  change, without clicking into the page first. The content area was taken
  out of the tab order, so the Tab key again moves through the text fields
  of the e-paper status display dialog in the right order (OpenCCU patch
  0114). ([#118](https://github.com/OpenCCU/OpenCCU-Base/pull/118); refs
  [OpenCCU/OpenCCU#1144](https://github.com/OpenCCU/OpenCCU/issues/1144),
  [OpenCCU/OpenCCU#4337](https://github.com/OpenCCU/OpenCCU/issues/4337),
  [OpenCCU/OpenCCU#4338](https://github.com/OpenCCU/OpenCCU/issues/4338),
  @jens-maus)
* allow renaming and deleting the built-in Admin user in the user
  management. The built-in Admin was made to always stay an administrator,
  also after a rename, so it can no longer be downgraded by mistake and lock
  everyone out of the user management. Only administrators can now change
  access levels (OpenCCU patch 0093).
  ([#114](https://github.com/OpenCCU/OpenCCU-Base/pull/114); refs
  [OpenCCU/OpenCCU#987](https://github.com/OpenCCU/OpenCCU/issues/987),
  [OpenCCU/OpenCCU#988](https://github.com/OpenCCU/OpenCCU/issues/988),
  [OpenCCU/OpenCCU#4331](https://github.com/OpenCCU/OpenCCU/issues/4331),
  [OpenCCU/OpenCCU#4332](https://github.com/OpenCCU/OpenCCU/issues/4332),
  [OpenCCU/OpenCCU#4333](https://github.com/OpenCCU/OpenCCU/issues/4333),
  @jens-maus)
* include all log files in /var/log in the log file download of the
  maintenance page, not only the system and HMServer logs. Hidden log files
  were added and the files are now sorted, and an empty /var/log gives an
  empty download instead of an error (OpenCCU patch 0175).
  ([#108](https://github.com/OpenCCU/OpenCCU-Base/pull/108); refs
  [OpenCCU/OpenCCU#2186](https://github.com/OpenCCU/OpenCCU/issues/2186),
  [OpenCCU/OpenCCU#4323](https://github.com/OpenCCU/OpenCCU/issues/4323),
  [OpenCCU/OpenCCU#4324](https://github.com/OpenCCU/OpenCCU/issues/4324),
  @jens-maus)
* sort the add-ons in the additional software dialog by their name, ignoring
  case. The sorting was corrected so that add-ons with the same name are all
  listed, and an add-on whose information cannot be read no longer breaks
  the whole page (OpenCCU patch 0096).
  ([#105](https://github.com/OpenCCU/OpenCCU-Base/pull/105); refs
  [OpenCCU/OpenCCU#1003](https://github.com/OpenCCU/OpenCCU/issues/1003),
  [OpenCCU/OpenCCU#4319](https://github.com/OpenCCU/OpenCCU/issues/4319),
  [OpenCCU/OpenCCU#4320](https://github.com/OpenCCU/OpenCCU/issues/4320),
  @jens-maus)
* show a progress bar and disable the logout button while logging out, and
  save the configuration in the background so logging out is faster. The
  order of the steps was corrected so that the configuration is actually
  saved on logout; before, the save was rejected because the session had
  already ended (OpenCCU patch 0168).
  ([#93](https://github.com/OpenCCU/OpenCCU-Base/pull/93); refs
  [OpenCCU/OpenCCU#1858](https://github.com/OpenCCU/OpenCCU/issues/1858),
  [OpenCCU/OpenCCU#1859](https://github.com/OpenCCU/OpenCCU/issues/1859),
  [OpenCCU/OpenCCU#4297](https://github.com/OpenCCU/OpenCCU/issues/4297),
  [OpenCCU/OpenCCU#4298](https://github.com/OpenCCU/OpenCCU/issues/4298),
  @jens-maus)
* fix the script error logged when the general channel settings are closed
  with "OK", by passing the device ID when a device is set visible. The fix
  was corrected so that the "visible" checkbox of new devices in the inbox
  works again instead of failing with a script error (OpenCCU patch 0082).
  ([#85](https://github.com/OpenCCU/OpenCCU-Base/pull/85); refs
  [OpenCCU/OpenCCU#919](https://github.com/OpenCCU/OpenCCU/issues/919),
  [OpenCCU/OpenCCU#936](https://github.com/OpenCCU/OpenCCU/issues/936),
  [OpenCCU/OpenCCU#4283](https://github.com/OpenCCU/OpenCCU/issues/4283),
  [OpenCCU/OpenCCU#4284](https://github.com/OpenCCU/OpenCCU/issues/4284),
  @jens-maus)
* add German and English descriptions for 51 channel types that had none.
  Two German typos of the previous patch are corrected ("Helligkeitssensor",
  "Türschlossantrieb") (OpenCCU patch 0194).
  ([#68](https://github.com/OpenCCU/OpenCCU-Base/pull/68); refs
  [OpenCCU/OpenCCU#2922](https://github.com/OpenCCU/OpenCCU/issues/2922),
  @jens-maus)
* fix the comfort/eco temperature check of HM-CC-RT-DN, HM-TC-IT-WM-W-EU and
  HM-CC-VG-1 ignoring decimals and, since the previous patch, not working at
  all and writing NaN into the dialog. The check now compares the full
  decimal values and rejects an eco temperature above the comfort
  temperature again (OpenCCU patch 0117).
  ([#66](https://github.com/OpenCCU/OpenCCU-Base/pull/66), @jens-maus)
* fix the system protocol breaking when a string system variable value
  contains a single quote. Backslashes in such values are now also escaped
  (OpenCCU patch 0158).
  ([#58](https://github.com/OpenCCU/OpenCCU-Base/pull/58), @jens-maus)
* show the currently assigned IP address, netmask, gateway and DNS servers
  in the network settings when DHCP is used. Saving the settings in DHCP
  mode no longer overwrites the stored manual network settings with these
  values (OpenCCU patch 0180).
  ([#54](https://github.com/OpenCCU/OpenCCU-Base/pull/54), @jens-maus)
* fix ReGa script injection through crafted favorite IDs in the PDA (mobile)
  favorites pages and repair their broken "execute program" command. In
  addition, a program favorite can now only be executed if it is a usable
  program (OpenCCU patch 0207).
  ([#46](https://github.com/OpenCCU/OpenCCU-Base/pull/46), @jens-maus)

### Migrated from OpenCCU patches

These changes were OpenCCU rootfs patches of the WebUI before and are part
of the WebUI sources now, without changes. For OpenCCU users nothing
changes; other users of OpenCCU-Base get them for the first time.

* patch 0002: add the Bootstrap 5 framework to the WebUI pages as a base for
  upcoming WebUI changes.
  ([#155](https://github.com/OpenCCU/OpenCCU-Base/pull/155), @jens-maus)
* patch 0004: restart ReGaHss, sshd, lighttpd and syslogd from the WebUI
  through monit. ([#65](https://github.com/OpenCCU/OpenCCU-Base/pull/65),
  @jens-maus)
* patch 0007: run firmware updates through the OpenCCU recovery system
  (accepting .tar.gz, .zip and SD card/partition images) and create and
  restore backups with the OpenCCU backup tools.
  ([#202](https://github.com/OpenCCU/OpenCCU-Base/pull/202); refs
  [OpenCCU/OpenCCU#1336](https://github.com/OpenCCU/OpenCCU/issues/1336),
  @jens-maus)
* patch 0010: remove the obsolete hint in the time module dialog that
  discouraged intervals shorter than 15 minutes.
  ([#61](https://github.com/OpenCCU/OpenCCU-Base/pull/61), @jens-maus)
* patch 0013: show the security key change counter on the security settings
  page. ([#64](https://github.com/OpenCCU/OpenCCU-Base/pull/64), @jens-maus)
* patch 0014: fix the control panel layout when the security wizard or
  coupling entries are not shown.
  ([#62](https://github.com/OpenCCU/OpenCCU-Base/pull/62), @jens-maus)
* patch 0019: add a "not equal" value condition to programs.
  ([#181](https://github.com/OpenCCU/OpenCCU-Base/pull/181), @jens-maus)
* patch 0021: remove the HomeMatic logo from the login and logout pages.
  ([#77](https://github.com/OpenCCU/OpenCCU-Base/pull/77), @jens-maus)
* patch 0026: rely on the HTTP cache headers instead of version parameters
  and no-cache tags, and no longer ask to clear the browser cache after a
  firmware update.
  ([#157](https://github.com/OpenCCU/OpenCCU-Base/pull/157); refs
  [OpenCCU/OpenCCU#245](https://github.com/OpenCCU/OpenCCU/issues/245),
  @jens-maus)
* patch 0027: do not show an empty system variable row for CUxD channels in
  the status and control view.
  ([#72](https://github.com/OpenCCU/OpenCCU-Base/pull/72), @jens-maus)
* patch 0033: fix missing direct link/program hints in the device parameters
  for channels without a ReGa name.
  ([#73](https://github.com/OpenCCU/OpenCCU-Base/pull/73), @jens-maus)
* patch 0037: improve the devconfig tool: separate address/type columns,
  more delete options, firmware update only when a newer one exists, RSSI
  values for Homematic IP devices and a more detailed status view.
  ([#69](https://github.com/OpenCCU/OpenCCU-Base/pull/69), @jens-maus)
* patch 0038: show a status column in the device list with pending
  config/updates, low battery, unreachable and other alarms, operating
  voltage, color-coded RSSI and duty cycle.
  ([#270](https://github.com/OpenCCU/OpenCCU-Base/pull/270), @jens-maus)
* patch 0040: install add-ons without a forced reboot; the CCU only restarts
  when the add-on requests it, and installation errors are reported.
  ([#160](https://github.com/OpenCCU/OpenCCU-Base/pull/160), @jens-maus)
* patch 0041: add CUxD and CCU-Jack to the interface filter of the device
  list. ([#88](https://github.com/OpenCCU/OpenCCU-Base/pull/88); refs
  [OpenCCU/OpenCCU#2445](https://github.com/OpenCCU/OpenCCU/issues/2445),
  @jens-maus)
* patch 0043: add a button to sort a user's system variable favorites
  alphabetically in the user account dialog.
  ([#144](https://github.com/OpenCCU/OpenCCU-Base/pull/144), @jens-maus)
* patch 0045: show system variables that are assigned to a channel in the
  system variable lists and selection popups, so they can be used like
  global ones. ([#106](https://github.com/OpenCCU/OpenCCU-Base/pull/106),
  @jens-maus)
* patch 0059: fix a deactivated program being reactivated when it is edited
  and saved. ([#75](https://github.com/OpenCCU/OpenCCU-Base/pull/75),
  @jens-maus)
* patch 0060: end the session and save the ReGa object model on logout.
  ([#92](https://github.com/OpenCCU/OpenCCU-Base/pull/92), @jens-maus)
* patch 0063: open add-on update downloads in a new tab instead of leaving
  the WebUI. ([#78](https://github.com/OpenCCU/OpenCCU-Base/pull/78),
  @jens-maus)
* patch 0064: update the URL parser (purl) to 2.3.1 to fix URLs with @ in
  parameter values being parsed incorrectly.
  ([#70](https://github.com/OpenCCU/OpenCCU-Base/pull/70); refs
  [OpenCCU/OpenCCU#742](https://github.com/OpenCCU/OpenCCU/issues/742),
  @jens-maus)
* patch 0065: avoid needless link and program usage counts that could stall
  ReGaHss on the rooms and functions lists of large systems.
  ([#131](https://github.com/OpenCCU/OpenCCU-Base/pull/131); refs
  [OpenCCU/OpenCCU#751](https://github.com/OpenCCU/OpenCCU/issues/751),
  @jens-maus)
* patch 0066: always show expert channels in the program channel chooser
  dialogs, fixing missing or wrong channels after renaming.
  ([#113](https://github.com/OpenCCU/OpenCCU-Base/pull/113); refs
  [OpenCCU/OpenCCU#810](https://github.com/OpenCCU/OpenCCU/issues/810),
  @jens-maus)
* patch 0067: fix the direct link list showing a Tcl error instead of the
  list for broken links, and fix its "Programs and connections" path link.
  ([#107](https://github.com/OpenCCU/OpenCCU-Base/pull/107), @jens-maus)
* patch 0070: show inactive programs grayed out in the program list, updated
  right away when the "active" checkbox changes.
  ([#153](https://github.com/OpenCCU/OpenCCU-Base/pull/153); refs
  [OpenCCU/OpenCCU#779](https://github.com/OpenCCU/OpenCCU/issues/779),
  @jens-maus)
* patch 0071: show the program name in the confirmation before deleting a
  program. ([#134](https://github.com/OpenCCU/OpenCCU-Base/pull/134); refs
  [OpenCCU/OpenCCU#785](https://github.com/OpenCCU/OpenCCU/issues/785),
  @jens-maus)
* patch 0074: fix a JavaScript error that could freeze the WebUI when a new
  room or function name was confirmed with Return.
  ([#95](https://github.com/OpenCCU/OpenCCU-Base/pull/95); refs
  [OpenCCU/OpenCCU#855](https://github.com/OpenCCU/OpenCCU/issues/855),
  @jens-maus)
* patch 0076: allow ^ characters in scripts of the script editor; such
  scripts failed the syntax check and could not be saved.
  ([#91](https://github.com/OpenCCU/OpenCCU-Base/pull/91); refs
  [OpenCCU/OpenCCU#225](https://github.com/OpenCCU/OpenCCU/issues/225),
  @jens-maus)
* patch 0083: fix ReGaHss logging a script error every 3 seconds while a
  function test runs for a whole device.
  ([#83](https://github.com/OpenCCU/OpenCCU-Base/pull/83); refs
  [OpenCCU/OpenCCU#939](https://github.com/OpenCCU/OpenCCU/issues/939),
  @jens-maus)
* patch 0084: fix the room list and room channel list failing to display
  when a room contains a channel without a valid device.
  ([#104](https://github.com/OpenCCU/OpenCCU-Base/pull/104); refs
  [OpenCCU/OpenCCU#944](https://github.com/OpenCCU/OpenCCU/issues/944),
  @jens-maus)
* patch 0085: make the content of the control panel dialogs (maintenance,
  network, security, additional software) scrollable so their buttons stay
  reachable. ([#111](https://github.com/OpenCCU/OpenCCU-Base/pull/111); refs
  [OpenCCU/OpenCCU#592](https://github.com/OpenCCU/OpenCCU/issues/592),
  @jens-maus)
* patch 0086: fix "500 Internal Server Error" responses of the reboot,
  shutdown and update actions.
  ([#109](https://github.com/OpenCCU/OpenCCU-Base/pull/109); refs
  [OpenCCU/OpenCCU#959](https://github.com/OpenCCU/OpenCCU/issues/959),
  @jens-maus)
* patch 0087: fix message box content requests with a doubled session id
  that could fail with HTTP error 500.
  ([#122](https://github.com/OpenCCU/OpenCCU-Base/pull/122); refs
  [OpenCCU/OpenCCU#959](https://github.com/OpenCCU/OpenCCU/issues/959),
  @jens-maus)
* patch 0092: fix the "Konfigurationsdaten werden geladen" message staying
  on screen forever at the end of a device replacement.
  ([#117](https://github.com/OpenCCU/OpenCCU-Base/pull/117); refs
  [OpenCCU/OpenCCU#879](https://github.com/OpenCCU/OpenCCU/issues/879),
  @jens-maus)
* patch 0094: wrap long names, descriptions and values in the system
  variable table of the user settings instead of widening the dialog.
  ([#89](https://github.com/OpenCCU/OpenCCU-Base/pull/89), @jens-maus)
* patch 0100: fix the translated group description not being filled in when
  creating a direct link.
  ([#76](https://github.com/OpenCCU/OpenCCU-Base/pull/76), @jens-maus)
* patch 0101: fix the JSON-RPC method system.describe returning invalid JSON
  (trailing commas).
  ([#42](https://github.com/OpenCCU/OpenCCU-Base/pull/42); refs
  [OpenCCU/OpenCCU#1037](https://github.com/OpenCCU/OpenCCU/issues/1037),
  @jens-maus)
* patch 0102: fix the firewall configuration not saving when the allowed IP
  list ends with a line break.
  ([#84](https://github.com/OpenCCU/OpenCCU-Base/pull/84); refs
  [OpenCCU/OpenCCU#1036](https://github.com/OpenCCU/OpenCCU/issues/1036),
  @jens-maus)
* patch 0105: fix an error message about the BidCos-RF install mode when
  opening the inbox on systems with only an HmIP radio module.
  ([#100](https://github.com/OpenCCU/OpenCCU-Base/pull/100); refs
  [OpenCCU/OpenCCU#372](https://github.com/OpenCCU/OpenCCU/issues/372),
  @jens-maus)
* patch 0106: show an unset condition operator (OPERATOR_NONE) as "OR"
  instead of "?" in the program editor.
  ([#43](https://github.com/OpenCCU/OpenCCU-Base/pull/43), @jens-maus)
* patch 0107: fix a ReGa script error when opening the RGBW color picker of
  a device without DEFAULT metadata.
  ([#39](https://github.com/OpenCCU/OpenCCU-Base/pull/39); refs
  [OpenCCU/OpenCCU#1052](https://github.com/OpenCCU/OpenCCU/issues/1052),
  @jens-maus)
* patch 0108: offer HmIP channels set to invisible in program conditions and
  activities. ([#120](https://github.com/OpenCCU/OpenCCU-Base/pull/120),
  @jens-maus)
* patch 0110: fix the Configure button missing in the additional software
  dialog for add-ons that only declare a Config-Url.
  ([#38](https://github.com/OpenCCU/OpenCCU-Base/pull/38); refs
  [eq-3/occu#110](https://github.com/eq-3/occu/issues/110), @jens-maus)
* patch 0112: fix broken hidden comfort/eco temperature fields in the HmIP
  heating channel dialog that could turn the previous value into NaN when
  invalid input was reverted.
  ([#40](https://github.com/OpenCCU/OpenCCU-Base/pull/40); refs
  [OpenCCU/OpenCCU#1058](https://github.com/OpenCCU/OpenCCU/issues/1058),
  @jens-maus)
* patch 0115: sort the device list of the LAN gateway configuration by name.
  ([#87](https://github.com/OpenCCU/OpenCCU-Base/pull/87), @jens-maus)
* patch 0116: fix the header cell of the sorted column being taller than the
  others in Chrome. ([#82](https://github.com/OpenCCU/OpenCCU-Base/pull/82);
  refs
  [OpenCCU/OpenCCU#1152](https://github.com/OpenCCU/OpenCCU/issues/1152),
  @jens-maus)
* patch 0118: fix backup, log file download and the time settings dialog
  failing with an internal error because of the new date -Iseconds time zone
  format (+02:00). ([#97](https://github.com/OpenCCU/OpenCCU-Base/pull/97),
  @jens-maus)
* patch 0120: mark the user name and password fields of the login, account
  and install wizard forms so password managers can fill them reliably.
  ([#135](https://github.com/OpenCCU/OpenCCU-Base/pull/135), @jens-maus)
* patch 0122: offer two start buttons for programs: "Execute" with condition
  check and "Execute (only 1st THEN)".
  ([#238](https://github.com/OpenCCU/OpenCCU-Base/pull/238); refs
  [OpenCCU/OpenCCU#1291](https://github.com/OpenCCU/OpenCCU/issues/1291),
  @jens-maus)
* patch 0123: fix program channel actions with a duration of 31 seconds or
  31 minutes switching on permanently; only 31 hours means permanent.
  ([#86](https://github.com/OpenCCU/OpenCCU-Base/pull/86); refs
  [OpenCCU/OpenCCU#1306](https://github.com/OpenCCU/OpenCCU/issues/1306),
  @jens-maus)
* patch 0124: fix several consecutive spaces in string system variable
  values being shown as one.
  ([#204](https://github.com/OpenCCU/OpenCCU-Base/pull/204); refs
  [OpenCCU/OpenCCU#1310](https://github.com/OpenCCU/OpenCCU/issues/1310),
  [OpenCCU/OpenCCU#1311](https://github.com/OpenCCU/OpenCCU/issues/1311),
  @jens-maus)
* patch 0127: sort the device firmware overview on the start page by device
  type and address.
  ([#119](https://github.com/OpenCCU/OpenCCU-Base/pull/119), @jens-maus)
* patch 0128: fix the line break in the English "Update Access Points with
  incompatible FW" button label.
  ([#81](https://github.com/OpenCCU/OpenCCU-Base/pull/81), @jens-maus)
* patch 0133: add a button to show internal device channels (e.g. the
  maintenance channel) in Status and control, and include enabled internal
  channels in rooms, functions, alarms and favorites.
  ([#198](https://github.com/OpenCCU/OpenCCU-Base/pull/198); refs
  [OpenCCU/OpenCCU#1475](https://github.com/OpenCCU/OpenCCU/issues/1475),
  [OpenCCU/OpenCCU#1477](https://github.com/OpenCCU/OpenCCU/issues/1477),
  [OpenCCU/OpenCCU#1751](https://github.com/OpenCCU/OpenCCU/issues/1751),
  @jens-maus)
* patch 0137: warn in the teach-in dialog when no radio module or LAN
  gateway is available, and fix HmIP blind channels failing to load without
  an HmIP-RF interface.
  ([#151](https://github.com/OpenCCU/OpenCCU-Base/pull/151), @jens-maus)
* patch 0139: fix the device view only showing the first channel and logging
  a ReGa script error for devices with unknown data points.
  ([#80](https://github.com/OpenCCU/OpenCCU-Base/pull/80); refs
  [OpenCCU/OpenCCU#1456](https://github.com/OpenCCU/OpenCCU/issues/1456),
  @jens-maus)
* patch 0140: show channel pictures in the channel lists of Status and
  control (by device, room and function).
  ([#183](https://github.com/OpenCCU/OpenCCU-Base/pull/183), @jens-maus)
* patch 0142: fix guest users seeing the untranslated placeholder
  ${lblWithoutDescription} for favorites without a description on the start
  page. ([#41](https://github.com/OpenCCU/OpenCCU-Base/pull/41); refs
  [OpenCCU/OpenCCU#1470](https://github.com/OpenCCU/OpenCCU/issues/1470),
  @jens-maus)
* patch 0143: translate the wind direction abbreviations and fix several
  German and English translations, typos and energy counter labels.
  ([#197](https://github.com/OpenCCU/OpenCCU-Base/pull/197); refs
  [OpenCCU/OpenCCU#3009](https://github.com/OpenCCU/OpenCCU/issues/3009),
  [OpenCCU/OpenCCU#3072](https://github.com/OpenCCU/OpenCCU/issues/3072),
  @jens-maus)
* patch 0146: show date and time, sunrise and sunset, and an available
  firmware update in one line each on the start page; administrators open
  the time settings by clicking the date.
  ([#248](https://github.com/OpenCCU/OpenCCU-Base/pull/248); refs
  [OpenCCU/OpenCCU#1495](https://github.com/OpenCCU/OpenCCU/issues/1495),
  [OpenCCU/OpenCCU#4541](https://github.com/OpenCCU/OpenCCU/issues/4541),
  @jens-maus)
* patch 0148: reboot and shut down in the background after answering the
  request, so the WebUI can show the result (e.g. after installing an
  add-on). ([#110](https://github.com/OpenCCU/OpenCCU-Base/pull/110); refs
  [OpenCCU/OpenCCU#1496](https://github.com/OpenCCU/OpenCCU/issues/1496),
  @jens-maus)
* patch 0152: add a button to show or hide internal system variables in the
  system variable chooser; all choosers now start with internal variables
  hidden. ([#133](https://github.com/OpenCCU/OpenCCU-Base/pull/133),
  @jens-maus)
* patch 0153: update the blinking header logo and the alarm/service message
  counters only when they change, instead of reloading the images on every
  refresh. ([#212](https://github.com/OpenCCU/OpenCCU-Base/pull/212),
  @jens-maus)
* patch 0157: fix the SysVar JSON-RPC methods returning invalid JSON and
  resolving objects outside the system variables.
  ([#57](https://github.com/OpenCCU/OpenCCU-Base/pull/57), @jens-maus)
* patch 0159: fix several JSON-RPC methods (e.g. restarting ReGa or sshd,
  SSH and sticky-unreach settings) returning an empty response, and encode
  JSON-RPC requests and responses as UTF-8.
  ([#67](https://github.com/OpenCCU/OpenCCU-Base/pull/67); refs
  [OpenCCU/OpenCCU#1593](https://github.com/OpenCCU/OpenCCU/issues/1593),
  @jens-maus)
* patch 0162: fix EVENT_DELAY_UNIT of acceleration sensor channels (e.g.
  HmIP-SAM) not being saved.
  ([#71](https://github.com/OpenCCU/OpenCCU-Base/pull/71); refs
  [OpenCCU/OpenCCU#1654](https://github.com/OpenCCU/OpenCCU/issues/1654),
  [OpenCCU/OpenCCU#1656](https://github.com/OpenCCU/OpenCCU/issues/1656),
  @jens-maus)
* patch 0166: fix the IEC power meter control breaking when the device does
  not provide all electricity/gas data points, and show gas power in m³/h.
  ([#50](https://github.com/OpenCCU/OpenCCU-Base/pull/50), @jens-maus)
* patch 0167: fix internal Tcl session requests (login, renewal, session
  creation) using URLs without the http:// scheme.
  ([#45](https://github.com/OpenCCU/OpenCCU-Base/pull/45), @jens-maus)
* patch 0172: fix a script error when the additional software dialog is
  closed before the add-on version check returns.
  ([#79](https://github.com/OpenCCU/OpenCCU-Base/pull/79), @jens-maus)
* patch 0173: send device, link and easy mode configuration commands by
  POST, so long parameter sets are no longer cut off by the URL length and
  values containing "&" or "=" stay intact.
  ([#243](https://github.com/OpenCCU/OpenCCU-Base/pull/243); refs
  [OpenCCU/OpenCCU#4520](https://github.com/OpenCCU/OpenCCU/issues/4520),
  @jens-maus)
* patch 0176: fix the valve state of several wall thermostat (BWTH) heating
  controls on one page updating the wrong control.
  ([#51](https://github.com/OpenCCU/OpenCCU-Base/pull/51), @jens-maus)
* patch 0177: fix empty text fields in device settings (e.g. the HmIP-WKP
  PIN) being filled with two quote characters ('').
  ([#52](https://github.com/OpenCCU/OpenCCU-Base/pull/52), @jens-maus)
* patch 0178: reject forbidden characters in the name and description when
  saving a system variable.
  ([#53](https://github.com/OpenCCU/OpenCCU-Base/pull/53), @jens-maus)
* patch 0181: always use HTTPS (without port 8443) for firmware update
  checks and downloads.
  ([#55](https://github.com/OpenCCU/OpenCCU-Base/pull/55), @jens-maus)
* patch 0182: fix dimmer controls always highlighting the same On/Off button
  instead of the one matching the current level.
  ([#49](https://github.com/OpenCCU/OpenCCU-Base/pull/49), @jens-maus)
* patch 0184: fix the channel behaviour of HM-MOD-EM8 input channels staying
  locked although the channel has no direct link or program.
  ([#103](https://github.com/OpenCCU/OpenCCU-Base/pull/103), @jens-maus)
* patch 0185: fix the time/position and additional software dialogs no
  longer being centered on the screen.
  ([#94](https://github.com/OpenCCU/OpenCCU-Base/pull/94); refs
  [OpenCCU/OpenCCU#2775](https://github.com/OpenCCU/OpenCCU/issues/2775),
  @jens-maus)
* patch 0187: fix saving a group while assignable devices are still in the
  inbox, show device images for inbox devices and fix the group's
  "Einstellen" button.
  ([#101](https://github.com/OpenCCU/OpenCCU-Base/pull/101), @jens-maus)
* patch 0191: sort lists by name in natural order ("Room 2" before "Room
  10") in administration, status and control, and favorites.
  ([#141](https://github.com/OpenCCU/OpenCCU-Base/pull/141), @jens-maus)
* patch 0197: keep the "device acts as router" option available for HmIP
  devices such as the HmIP-PSM.
  ([#99](https://github.com/OpenCCU/OpenCCU-Base/pull/99); refs
  [OpenCCU/OpenCCU#3067](https://github.com/OpenCCU/OpenCCU/issues/3067),
  @jens-maus)
* patch 0198: fix special-value options of direct link parameters showing a
  markup fragment instead of the translated value in newer Chromium-based
  browsers. ([#98](https://github.com/OpenCCU/OpenCCU-Base/pull/98),
  @jens-maus)
* patch 0199: show the date before the time in the system protocol.
  ([#137](https://github.com/OpenCCU/OpenCCU-Base/pull/137), @jens-maus)
* patch 0200: fix the WebUI briefly freezing on every refresh because of a
  synchronous request for the showAPITools tweak.
  ([#90](https://github.com/OpenCCU/OpenCCU-Base/pull/90); refs
  [OpenCCU/OpenCCU#3385](https://github.com/OpenCCU/OpenCCU/issues/3385),
  @jens-maus)
* patch 0201: fix syntax errors in system.fn.
  ([#96](https://github.com/OpenCCU/OpenCCU-Base/pull/96), @jens-maus)
* patch 0204: allow setting ACTIVE_PROFILE of a thermostat from a system
  variable in program actions.
  ([#44](https://github.com/OpenCCU/OpenCCU-Base/pull/44), @jens-maus)
* patch 0208: fix a ReGa script error for door lock channels in program
  actions and only offer the target lock level (LOCK_TARGET_LEVEL) there.
  ([#47](https://github.com/OpenCCU/OpenCCU-Base/pull/47), @jens-maus)

## Older versions

Changes of earlier versions are only recorded in the git history of this
repository.
