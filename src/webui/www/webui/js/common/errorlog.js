/**
 * iseErrorLog: window "error log" (/pages/errorlog.htm, opened by the control
 * panel) with the entries of all logs of the CCU in the order of time.
 *
 * The window reads the logs with CCU.readLog and keeps the entries, all
 * filters work in the browser. It works while the tab of the WebUI
 * that opened it is open with the same session (see iseSessionLink), otherwise it
 * pauses. CCU.readLog does not renew
 * the session, so the window never keeps it alive.
 */
var iseErrorLog = (function () {
  "use strict";

  // time between the answer of a request and the next request
  var POLL_INTERVAL_MS = 2000;
  // the same after the CCU did not answer
  var RETRY_INTERVAL_MS = 10000;
  var REQUEST_TIMEOUT_MS = 30000;
  // after a longer pause the logs are read anew: they may have been rotated
  var RESTART_AFTER_MS = 5 * 60 * 1000;
  // new entries replace the oldest ones above this number of entries (older
  // entries loaded on request are added to it)
  var MAX_ENTRIES = 20000;
  // entries shown at first, and further ones with each request for older ones
  var SHOWN_STEP = 3000;
  // distance to the end of the list in which it follows new entries
  var FOLLOW_DISTANCE_PX = 30;
  var FILTER_DELAY_MS = 200;
  var COPIED_HINT_MS = 2000;
  var SECOND_MS = 1000;
  var DAY_MS = 24 * 60 * 60 * SECOND_MS;
  var ERROR_ACCESS_DENIED = 400;
  // sources whose state was changed by the user, kept per browser
  var SOURCES_STORAGE_KEY = "iseErrorLogHiddenSources";
  // level chosen by the user, kept per browser
  var LEVEL_STORAGE_KEY = "iseErrorLogLevel";

  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  // severity of an entry: "" for an unknown level. Such entries are left out
  // of "errors only", but not of the other choices.
  var ERROR = "error", WARNING = "warning", INFO = "info", DEBUG = "debug", UNKNOWN = "";
  // further value of the list of levels, the other ones are severities
  var WITHOUT_DEBUG = "nodebug";
  var SEVERITIES = {
    // syslog
    emerg: ERROR, alert: ERROR, crit: ERROR, err: ERROR, warn: WARNING,
    // Java and others
    fatal: ERROR, severe: ERROR, error: ERROR, warning: WARNING,
    notice: INFO, info: INFO, config: INFO, debug: DEBUG, trace: DEBUG,
    fine: DEBUG, finer: DEBUG, finest: DEBUG
  };
  var LEVEL_NAMES = "FATAL|SEVERE|ERROR|WARNING|WARN|NOTICE|INFO|CONFIG|DEBUG|TRACE|FINEST|FINER|FINE";

  // syslogd of busybox: "Dec 25 12:17:01 ccu3-webui user.err rfd: text"
  var SYSLOG_LINE = /^([A-Z][a-z]{2}) +(\d{1,2}) (\d\d):(\d\d):(\d\d) \S+ [a-z0-9]+\.([a-z]+) (.*)$/;
  var SYSLOG_TAG = /^([^\s:\[]+)(?:\[\d+\])?: ?(.*)$/;
  // "2026-12-25 12:17:01,123 ..."
  var ISO_LINE = /^(\d{4})-(\d\d)-(\d\d)[ T](\d\d):(\d\d):(\d\d)(?:[.,](\d{1,3})\d*)?(.*)$/;
  // level after the time: "|INFO   |text", ": text", "[ERROR] text"
  var LEVEL_FIRST = new RegExp("^[\\s|:\\[-]*(" + LEVEL_NAMES + ")\\b[\\s|:\\]-]*(.*)$");
  // hmserver.log: " class LEVEL [thread] text"
  var LEVEL_AFTER_CLASS = new RegExp("^ (\\S+) (" + LEVEL_NAMES + ") +(\\[.*)$");

  // names of the sources of files other than the syslog
  var SOURCE_NAMES = {"hmserver.log": "HMIPServer", "lighttpd-error.log": "lighttpd"};
  var SOURCE_UNKNOWN = "syslog";

  // The output of the boot process has no times. /var/log is empty after a
  // restart, so its lines are the oldest ones: they are always at the top and
  // independent of the time filter, but switched off by default.
  var BOOT_FILE = "boot.log";
  var BOOT_SOURCE = "boot";
  var BOOT_TIME = 0;
  var HIDDEN_BY_DEFAULT = [BOOT_SOURCE];

  function sourceOfFile(name) {
    return SOURCE_NAMES.hasOwnProperty(name) ? SOURCE_NAMES[name] : name.replace(/(-\d+)?\.log$/, "");
  }

  // "/usr/sbin/irqbalance" -> "irqbalance", "ifplugd(eth0)" -> "ifplugd"
  function sourceOfTag(tag) {
    return tag.replace(/\(.*$/, "").replace(/^.*\//, "") || SOURCE_UNKNOWN;
  }

  // The bytes of a line are UTF-8 or ISO-8859-1, depending on the program.
  function decodeLine(bytes) {
    try {
      return decodeURIComponent(escape(bytes));
    } catch (e) {
      return bytes;
    }
  }

  // Times are local times of the CCU, calculated as if they were UTC: the
  // time zone of the browser does not matter.
  function parseNow(text) {
    var m = ISO_LINE.exec(text);
    return m ? Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]) : NaN;
  }

  function pad(value) {
    return (value < 10 ? "0" : "") + value;
  }

  function formatTime(time) {
    if (time === BOOT_TIME) {
      return "";
    }
    var d = new Date(time);
    return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate()) + " " +
      pad(d.getUTCHours()) + ":" + pad(d.getUTCMinutes()) + ":" + pad(d.getUTCSeconds());
  }

  function parseSyslogLine(line, now) {
    var m = SYSLOG_LINE.exec(line);
    var month = m ? MONTHS.indexOf(m[1]) : -1;
    if (month < 0) {
      return null;
    }
    // The syslog has no year: the latest one that is not in the future.
    var year = new Date(now).getUTCFullYear();
    var time = Date.UTC(year, month, +m[2], +m[3], +m[4], +m[5]);
    if (time > now + DAY_MS) {
      time = Date.UTC(year - 1, month, +m[2], +m[3], +m[4], +m[5]);
    }
    var tag = SYSLOG_TAG.exec(m[7]);
    return {
      time: time,
      source: tag ? sourceOfTag(tag[1]) : SOURCE_UNKNOWN,
      level: m[6],
      text: tag ? tag[2] : m[7]
    };
  }

  function parseIsoLine(line, source) {
    var m = ISO_LINE.exec(line);
    if (!m) {
      return null;
    }
    var entry = {
      time: Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6], +((m[7] || "") + "00").substring(0, 3)),
      source: source,
      level: "",
      text: m[8].replace(/^[:\s]+/, "")
    };
    var level = LEVEL_AFTER_CLASS.exec(m[8]);
    if (level) {
      entry.level = level[2].toLowerCase();
      entry.text = level[1] + " " + level[3];
    } else if ((level = LEVEL_FIRST.exec(m[8]))) {
      entry.level = level[1].toLowerCase();
      entry.text = level[2];
    }
    return entry;
  }

  function createBootEntry(line) {
    return {time: BOOT_TIME, source: BOOT_SOURCE, level: "", text: line};
  }

  // number of entries of the boot process, they are the first ones
  function countBootEntries(list) {
    var count = 0;
    while ((count < list.length) && (list[count].time === BOOT_TIME)) {
      count++;
    }
    return count;
  }

  /**
   * Splits the text of a file into entries. A line without a time belongs to
   * the entry before it (e.g. a stack trace); last is the last entry of the
   * file so far. Returns {entries, extended: last got further lines, head:
   * lines at the beginning that belong to an entry not loaded}. The offset of
   * an entry is the position of its first line in the text.
   */
  function parseText(name, text, now, last) {
    var source = sourceOfFile(name);
    var lines = text.split("\n");
    var result = {entries: [], extended: false, head: []};
    var next = 0;
    for (var i = 0; i < lines.length; i++) {
      var offset = next;
      next += lines[i].length + 1;
      var line = decodeLine(lines[i].replace(/[\0\r]/g, ""));
      if (line === "") {
        continue;
      }
      var entry = (name === BOOT_FILE) ? createBootEntry(line) :
        (parseSyslogLine(line, now) || parseIsoLine(line, source));
      if (entry && !isNaN(entry.time)) {
        entry.severity = SEVERITIES.hasOwnProperty(entry.level) ? SEVERITIES[entry.level] : UNKNOWN;
        entry.offset = offset;
        result.entries.push(entry);
        last = entry;
      } else if (last) {
        last.text += "\n" + line;
        result.extended = result.extended || (result.entries.length === 0);
      } else {
        result.head.push(line);
      }
    }
    return result;
  }

  function entryToText(entry) {
    return (formatTime(entry.time) + " " + entry.source + " " + (entry.level || "-") + " " + entry.text).replace(/^ /, "");
  }

  // filter: {seconds: number or null, level, text}
  function matches(entry, filter, now) {
    if ((filter.seconds !== null) && (entry.time !== BOOT_TIME) && (entry.time < now - filter.seconds * SECOND_MS)) {
      return false;
    }
    if ((filter.level === ERROR) && (entry.severity !== ERROR)) {
      return false;
    }
    if ((filter.level === WARNING) && ((entry.severity === INFO) || (entry.severity === DEBUG))) {
      return false;
    }
    if ((filter.level === WITHOUT_DEBUG) && (entry.severity === DEBUG)) {
      return false;
    }
    return (filter.text === "") || (entryToText(entry).toLowerCase().indexOf(filter.text) >= 0);
  }

  // Entries of the same time keep their order (Array.prototype.sort is stable).
  function sortEntries(entries) {
    return entries.sort(function (a, b) { return a.time - b.time; });
  }

  // Adds new entries in the order of time, drops the oldest ones above max and
  // returns them. The entries of the boot process stay and do not count.
  function addEntries(entries, added, max) {
    var inOrder = true;
    for (var i = 0; i < added.length; i++) {
      if (entries.length && (added[i].time < entries[entries.length - 1].time)) {
        inOrder = false;
      }
      entries.push(added[i]);
    }
    if (!inOrder) {
      sortEntries(entries);
    }
    var boot = countBootEntries(entries);
    return entries.splice(boot, Math.max(0, entries.length - boot - max));
  }

  /* ---------------------------------------------------------------- window */

  var entries = [];
  var maxEntries = MAX_ENTRIES;
  var maxShown = SHOWN_STEP;
  // name -> {id: of the file, position: for the next call, start: of the text
  // loaded, first: time of the first entry, last: last entry, head: see
  // parseText(), truncated: older lines are not loaded, unknown: format}. A
  // rotated file gets a new object; its entries refer to it as file.
  var files = {};
  var shown = [];        // entries in the list
  var changed = {};      // sources whose state differs from the default
  var now = 0;           // time of the CCU at the last answer
  var loaded = false;
  var lastAnswer = 0;    // time of the browser at the last answer
  var watcher = null;    // of the session, see iseSessionLink
  var pollTimer = null;
  var isPolling = false; // a request is running
  var isWaiting = false; // for the WebUI, while it is loaded again
  var olderRequested = false;
  var filterTimer = null;
  var copyTimer = null;

  function byId(id) {
    return document.getElementById(id);
  }

  function format(key) {
    var values = Array.prototype.slice.call(arguments, 1);
    return translateKey(key).replace(/%s/g, function () { return values.shift(); });
  }

  function setVisible(id, isVisible) {
    byId(id).style.display = isVisible ? "" : "none";
  }

  function showText(id, text) {
    byId(id).textContent = text;
    setVisible(id, text !== "");
  }

  function getFilter() {
    var seconds = byId("errorLogTime").value;
    return {
      seconds: (seconds === "") ? null : parseInt(seconds, 10),
      level: byId("errorLogLevel").value,
      text: byId("errorLogText").value.toLowerCase()
    };
  }

  function loadLevel() {
    var list = byId("errorLogLevel");
    var stored = null;
    try {
      stored = window.localStorage.getItem(LEVEL_STORAGE_KEY);
    } catch (e) {}
    // the browser storage can be changed by anyone: only a value of the list
    for (var i = 0; i < list.options.length; i++) {
      if (list.options[i].value === stored) {
        list.selectedIndex = i;
      }
    }
  }

  function saveLevel() {
    try {
      window.localStorage.setItem(LEVEL_STORAGE_KEY, byId("errorLogLevel").value);
    } catch (e) {}
  }

  function loadChanged() {
    try {
      // the browser storage can be changed by anyone
      var stored = JSON.parse(window.localStorage.getItem(SOURCES_STORAGE_KEY));
      Object.keys(stored).forEach(function (name) {
        if (stored[name] === true) {
          changed[name] = true;
        }
      });
    } catch (e) {}
  }

  // (an object: prototype.js breaks JSON.stringify() of an array)
  function saveChanged() {
    try {
      window.localStorage.setItem(SOURCES_STORAGE_KEY, JSON.stringify(changed));
    } catch (e) {}
  }

  function isHiddenByDefault(source) {
    return HIDDEN_BY_DEFAULT.indexOf(source) >= 0;
  }

  function isHidden(source) {
    return (changed[source] === true) !== isHiddenByDefault(source);
  }

  function setHidden(source, hide) {
    if (hide !== isHiddenByDefault(source)) {
      changed[source] = true;
    } else {
      delete changed[source];
    }
  }

  // the sources of all entries, with the number of matches of the other filters
  function showSources(counts) {
    var names = Object.keys(counts).sort(function (a, b) {
      return a.toLowerCase() < b.toLowerCase() ? -1 : 1;
    });
    var active = names.filter(function (name) { return !isHidden(name); }).length;
    byId("errorLogSourcesState").textContent =
      (active === names.length) ? translateKey("errorLogSourcesAll") :
      (active === 0) ? translateKey("errorLogSourcesNone") : format("errorLogSourcesSome", active, names.length);

    var list = byId("errorLogSourcesList");
    var boxes = list.querySelectorAll("input");
    var isSame = (boxes.length === names.length) &&
      names.every(function (name, i) { return boxes[i].value === name; });
    if (!isSame) {
      list.textContent = "";
      names.forEach(function (name) {
        var label = document.createElement("label");
        var box = document.createElement("input");
        box.type = "checkbox";
        box.value = name;
        label.appendChild(box);
        label.appendChild(document.createElement("span"));
        list.appendChild(label);
      });
      boxes = list.querySelectorAll("input");
    }
    names.forEach(function (name, i) {
      boxes[i].checked = !isHidden(name);
      boxes[i].nextSibling.textContent = " " + name + " (" + counts[name] + ")";
    });
  }

  function createRow(entry) {
    var row = document.createElement("div");
    row.className = "errorLogEntry" +
      (entry.severity === ERROR ? " errorLogError" : entry.severity === WARNING ? " errorLogWarning" : "");
    [["Time", formatTime(entry.time)], ["Source", entry.source], ["Level", entry.level], ["Text", entry.text]]
      .forEach(function (cell) {
        var element = document.createElement("span");
        element.className = "errorLogEntry" + cell[0];
        element.textContent = cell[1];
        row.appendChild(element);
      });
    return row;
  }

  // Shows the matching entries. Rows that stay are left as they are, so a
  // selection and the position in the list survive new entries.
  function showEntries(visible, redraw) {
    var list = byId("errorLogList");
    var follow = isAtEnd();
    // old entries leave the list after those of the boot process
    var boot = countBootEntries(visible);
    var isBootSame = (countBootEntries(shown) === boot);
    var oldest = visible[boot];
    var removed = (redraw || !isBootSame) ? -1 :
      (shown.length === boot) ? 0 : shown.indexOf(oldest) - boot;
    var kept = shown.length - removed;
    if ((removed < 0) || (kept > visible.length) || (kept > 0 && visible[kept - 1] !== shown[shown.length - 1])) {
      removed = shown.length;
      kept = 0;
      list.textContent = "";
    } else if (shown.length === 0) {
      list.textContent = ""; // the hint for an empty list
    } else {
      for (var i = 0; i < removed; i++) {
        list.removeChild(list.children[boot]);
      }
    }
    var fragment = document.createDocumentFragment();
    visible.slice(kept).forEach(function (entry) { fragment.appendChild(createRow(entry)); });
    list.appendChild(fragment);
    shown = visible;
    if (visible.length === 0) {
      var empty = document.createElement("div");
      empty.className = "errorLogEmpty";
      empty.textContent = translateKey(loaded ? "errorLogEmpty" : "errorLogLoading");
      list.appendChild(empty);
    }
    if (follow) {
      scrollToEnd();
    }
  }

  function isAtEnd() {
    var list = byId("errorLogList");
    return list.scrollHeight - list.scrollTop - list.clientHeight <= FOLLOW_DISTANCE_PX;
  }

  function scrollToEnd() {
    var list = byId("errorLogList");
    list.scrollTop = list.scrollHeight;
  }

  // names of the files with entries that are not loaded, although the time
  // chosen reaches back to them
  function getTruncated() {
    var seconds = getFilter().seconds;
    return Object.keys(files).filter(function (name) {
      var file = files[name];
      return file.truncated && !file.unknown &&
        ((seconds === null) || !(file.first <= now - seconds * SECOND_MS));
    });
  }

  function showNotes(found) {
    var unknown = Object.keys(files).filter(function (name) { return files[name].unknown; });
    var truncated = getTruncated();
    var notes = [];
    if (found > maxShown) {
      notes.push(format("errorLogLimited", maxShown));
    }
    if (truncated.length) {
      notes.push(format("errorLogTruncated", truncated.join(", ")));
    }
    if (unknown.length) {
      notes.push(format("errorLogUnknownFormat", unknown.join(", ")));
    }
    byId("errorLogNoteText").textContent = notes.join("\n");
    setVisible("errorLogNote", notes.length > 0);
    setVisible("errorLogOlder", (found > maxShown) || (truncated.length > 0));
    byId("errorLogOlder").disabled = olderRequested;
  }

  function update(redraw) {
    var filter = getFilter();
    var counts = {};
    var visible = entries.filter(function (entry) {
      var isMatch = matches(entry, filter, now);
      counts[entry.source] = (counts[entry.source] || 0) + (isMatch ? 1 : 0);
      return isMatch && !isHidden(entry.source);
    });
    showSources(counts);
    byId("errorLogCount").textContent = format("errorLogCount", visible.length, entries.length);
    showNotes(visible.length - countBootEntries(visible));
    // (the entries of the boot process are not subject to the limit)
    var boot = countBootEntries(visible);
    showEntries(visible.slice(0, boot).concat(visible.slice(boot).slice(-maxShown)), redraw === true);
  }

  function filterChanged() {
    maxShown = SHOWN_STEP;
    update(true);
    scrollToEnd();
  }

  // Shows older entries, the oldest one so far stays in the middle.
  function showOlder() {
    var list = byId("errorLogList");
    var oldest = shown[countBootEntries(shown)];
    maxShown += SHOWN_STEP;
    update(true);
    var row = list.children[shown.indexOf(oldest)];
    if (row) {
      list.scrollTop = row.offsetTop - list.offsetTop - list.clientHeight / 2;
    }
  }

  // The button for older entries: those loaded already come first, then the
  // next block of the files is read.
  function requestOlder() {
    var filter = getFilter();
    var found = entries.filter(function (entry) {
      return (entry.time !== BOOT_TIME) && !isHidden(entry.source) && matches(entry, filter, now);
    }).length;
    if (found > maxShown) {
      showOlder();
      return;
    }
    olderRequested = true;
    byId("errorLogOlder").disabled = true;
    if (!isPolling) {
      window.clearTimeout(pollTimer);
      poll();
    }
  }

  function offsetOf(position) {
    return parseInt(position.split(":")[1], 10);
  }

  // parseText() for the text of a file in the answer of CCU.readLog
  function parseFile(file, state, last) {
    var parsed = parseText(file.name, file.text, now, last);
    parsed.entries.forEach(function (entry) {
      entry.file = state;
      entry.offset += offsetOf(file.start);
    });
    return parsed;
  }

  function addOlder(result) {
    var added = [];
    result.older.forEach(function (file) {
      var state = files[file.name];
      var parsed = parseFile(file, state, null);
      var count = parsed.entries.length;
      state.start = file.start;
      state.truncated = file.truncated;
      if (count) {
        // the first lines loaded so far belong to the last entry before them
        parsed.entries[count - 1].text += state.head.map(function (line) { return "\n" + line; }).join("");
        state.first = parsed.entries[0].time;
        state.head = parsed.head;
      } else {
        state.head = parsed.head.concat(state.head);
      }
      added = added.concat(parsed.entries);
    });
    maxEntries += added.length;
    entries = sortEntries(added.concat(entries));
  }

  // Dropped entries can be loaded again: the text loaded of their files starts
  // with the oldest entry left.
  function moveStart(dropped) {
    Object.keys(files).forEach(function (name) {
      var state = files[name];
      var isOfFile = function (entry) { return entry.file === state; };
      if (!dropped.some(isOfFile)) {
        return;
      }
      var oldest = entries.filter(isOfFile)[0];
      var offset = oldest ? oldest.offset : offsetOf(state.position);
      state.start = state.id + ":" + offset;
      state.truncated = (offset > 0);
      state.first = oldest ? oldest.time : now;
      state.head = [];
      if (dropped.indexOf(state.last) >= 0) {
        state.last = null;
      }
    });
  }

  function reset() {
    entries = [];
    files = {};
    maxEntries = MAX_ENTRIES;
  }

  // Returns {more: a file holds more lines, extended: see parseText()}.
  function addFiles(result) {
    var added = [];
    var extended = false;
    var more = false;
    result.files.forEach(function (file) {
      var state = files[file.name];
      if (!state || file.restarted) {
        state = files[file.name] = {
          id: file.start.split(":")[0], start: file.start, truncated: file.truncated,
          first: NaN, last: null, head: [], unknown: false
        };
      }
      var parsed = parseFile(file, state, state.last);
      if (parsed.entries.length) {
        if (isNaN(state.first)) {
          state.first = parsed.entries[0].time;
        }
        state.last = parsed.entries[parsed.entries.length - 1];
      }
      if (!state.unknown) { // else the lines would be kept, but never shown
        state.head = state.head.concat(parsed.head);
      }
      state.unknown = isNaN(state.first) && (state.unknown || (file.text !== ""));
      state.position = file.position;
      added = added.concat(parsed.entries);
      extended = extended || parsed.extended;
      more = more || file.more;
    });
    moveStart(addEntries(entries, added, maxEntries));
    return {more: more, extended: extended};
  }

  // Adds the answer of CCU.readLog. The older entries come first: new ones may
  // drop them again.
  function addResult(result) {
    now = parseNow(result.now);
    addOlder(result);
    return addFiles(result);
  }

  // the time of the next request, none while the window is locked
  function schedule(delay) {
    if (watcher.isLocked()) {
      return;
    }
    window.clearTimeout(pollTimer);
    pollTimer = window.setTimeout(poll, delay);
  }

  // called by the watcher of the session
  function setLocked(isLocked) {
    jQuery("#errorLog > .errorLogLocked").toggle(isLocked);
    if (isLocked) {
      isWaiting = false;
      window.clearTimeout(pollTimer);
      showText("errorLogState", "");
    } else if (!isPolling) {
      poll();
    }
  }

  function poll() {
    if (isWaiting || isPolling || watcher.isLocked()) {
      return;
    }
    if (document.hidden) {
      schedule(POLL_INTERVAL_MS);
      return;
    }
    isWaiting = true;
    watcher.whenPresent(function () {
      isWaiting = false;
      sendRequest();
    });
  }

  function sendRequest() {
    if (lastAnswer && (Date.now() - lastAnswer > RESTART_AFTER_MS)) {
      reset();
    }

    var positions = {};
    Object.keys(files).forEach(function (name) { positions[name] = files[name].position; });

    var params = {_session_id_: getSessionId(), positions: positions};
    var isOlder = olderRequested;
    if (isOlder) {
      params.before = {};
      getTruncated().forEach(function (name) {
        params.before[name] = files[name].start;
      });
    }

    isPolling = true;
    var request = new XMLHttpRequest();
    request.open("POST", "/api/homematic.cgi", true);
    request.setRequestHeader("Content-Type", "application/json");
    request.timeout = REQUEST_TIMEOUT_MS;
    request.onloadend = function () {
      isPolling = false;
      var delay = RETRY_INTERVAL_MS;
      var state = "errorLogNoConnection";
      try {
        var response = JSON.parse(request.responseText);
        if (response.error && (response.error.code === ERROR_ACCESS_DENIED)) {
          state = "errorLogNoAccess";
          watcher.checkSession(); // locks the window if the session has ended
        } else if (response.result) {
          var added = addResult(response.result);
          delay = added.more ? 0 : POLL_INTERVAL_MS;
          loaded = true;
          if (isOlder) {
            olderRequested = false;
            showOlder();
          } else {
            update(added.extended);
          }
          lastAnswer = Date.now();
          state = "";
        }
      } catch (e) {
        // no answer or not the one of the JSON API
      }
      showText("errorLogState", (state && !watcher.isLocked()) ? translateKey(state) : "");
      schedule(delay);
    };
    request.send(JSON.stringify({
      version: "1.1",
      method: "CCU.readLog",
      params: params
    }));
  }

  // navigator.clipboard needs https, the WebUI is often used without
  function copyText(text) {
    var area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    var isCopied = false;
    try {
      isCopied = document.execCommand("copy");
    } catch (e) {}
    document.body.removeChild(area);
    return isCopied;
  }

  function copyShown() {
    var button = byId("errorLogCopy");
    button.textContent = translateKey(copyText(shown.map(entryToText).join("\n")) ? "errorLogCopied" : "errorLogCopyFailed");
    window.clearTimeout(copyTimer);
    copyTimer = window.setTimeout(function () { button.textContent = translateKey("errorLogCopy"); }, COPIED_HINT_MS);
  }

  function setAllHidden(hide) {
    var boxes = byId("errorLogSourcesList").querySelectorAll("input");
    for (var i = 0; i < boxes.length; i++) {
      setHidden(boxes[i].value, hide);
    }
    saveChanged();
    filterChanged();
  }

  function resetFilters() {
    ["errorLogTime", "errorLogLevel"].forEach(function (id) {
      var options = byId(id).options;
      for (var i = 0; i < options.length; i++) {
        options[i].selected = options[i].defaultSelected;
      }
    });
    byId("errorLogText").value = "";
    saveLevel();
    changed = {};
    saveChanged();
    filterChanged();
  }

  /* hint while the window is locked */
  function initLockedHint() {
    var hint = jQuery("#errorLog > .errorLogLocked");
    // (the name of the user is a user text: set as text, "$" has no meaning in it)
    hint.children("span").text(format("errorLogLocked", document.body.getAttribute("data-user")));
    hint.children("button").click(function () { watcher.openWebui(); });
  }

  function start() {
    translatePage("#errorLog");
    document.title = translateKey("errorLogTitle") + " - " + document.title;
    initLockedHint();
    loadLevel();
    loadChanged();
    byId("errorLogTime").onchange = filterChanged;
    byId("errorLogLevel").onchange = function () {
      saveLevel();
      filterChanged();
    };
    byId("errorLogText").oninput = function () {
      window.clearTimeout(filterTimer);
      filterTimer = window.setTimeout(filterChanged, FILTER_DELAY_MS);
    };
    byId("errorLogSourcesList").onchange = function (event) {
      setHidden(event.target.value, !event.target.checked);
      saveChanged();
      filterChanged();
      if ((event.target.value === BOOT_SOURCE) && event.target.checked) {
        byId("errorLogList").scrollTop = 0; // they are at the top
      }
    };
    byId("errorLogSourcesAll").onclick = function () { setAllHidden(false); };
    byId("errorLogSourcesNone").onclick = function () { setAllHidden(true); };
    byId("errorLogReset").onclick = resetFilters;
    byId("errorLogCopy").onclick = copyShown;
    byId("errorLogOlder").onclick = requestOlder;
    byId("errorLogToEnd").onclick = scrollToEnd;
    byId("errorLogList").onscroll = function () { setVisible("errorLogToEnd", !isAtEnd()); };
    // like an open listbox: a click beside it or Escape closes it
    document.addEventListener("click", function (event) {
      if (!byId("errorLogSources").contains(event.target)) {
        byId("errorLogSources").open = false;
      }
    });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") {
        byId("errorLogSources").open = false;
      }
    });
    update();
    byId("errorLog").style.visibility = "visible"; // see errorlog.htm
    watcher = new iseSessionLink.Watcher(setLocked);
    poll();
  }

  return {
    start: start,
    // for tests/webui/test-error-log.js
    parseText: parseText,
    parseNow: parseNow,
    formatTime: formatTime,
    matches: matches,
    addEntries: addEntries,
    addResult: addResult,
    getEntries: function () { return entries; },
    getFiles: function () { return files; }
  };
})();
