/**
 * iseScriptLiveLog.js
 * Side bar of the script dialogs ("Skript testen" and the script editor of the
 * program editor) with the last values of the data points and system variables
 * a script uses. ReGaHss delivers the values
 * (ValueChange.* of the JSON API, see api/ValueChange.md): one request waits
 * on the CCU until a value is written and returns all values written since
 * the last one, also the same value again and those a script overwrites at
 * once. Nothing is requested unless the user switches the live log on.
 * Below them, it shows the variables of the script with their values at the end
 * of its last execution, which come with its output (see showVariables()).
 **/

iseScriptLiveLog = Class.create({

  /**
   * editor:  CodeMirror 6 adapter (CCUCodeMirror6.fromTextArea) of the script
   * options: getContentWidth  width (px) the dialog has for the editors and the side bar
   *          editorMinWidth   smallest width of the editors beside the side bar (px)
   *          onLayout         called when the side bar is shown or hidden or got
   *                           another width, has to call layout()
   *          getVars          optional function: the values of $val$, $this$ and
   *                           $src$ of the script ({val, ths, src})
   * The dialog adds getElement() and getShowButton(), then calls enableDivider().
   **/
  initialize: function(editor, options)
  {
    this.m_editor = editor;
    this.m_options = options || {};
    // set by the left edge of the side bar last time, null until it is moved
    this.m_width = HMScriptExecutor.loadPixels(iseScriptLiveLog.STORAGE_KEY);
    this.m_isShown = false;
    this.m_isOn = false;
    // increased when the live log is switched on or off: a reply to a request
    // of an earlier run is discarded
    this.m_run = 0;
    this.m_client = null;        // client of ReGaHss (ValueChange.subscribe)
    this.m_isPolling = false;
    this.m_isPollUrgent = false; // no pause after the poll that is on its way
    this.m_hasPolled = false;    // a poll was answered since the last subscription
    this.m_isUpdating = false;   // requests of m_update() are on their way
    this.m_needsUpdate = false;  // another m_update() is needed after them
    this.m_version = null;       // m_getVersion() of the script last read
    this.m_refs = {};            // key of an object of the script: its ID, "" if there is none
    this.m_infos = {};           // ID: {id, name, channel, valueType, ...}, see m_parseInfos()
    this.m_entries = [];         // shown entries, see m_addEntry()
    this.m_manualIds = [];       // IDs added by the user
    this.m_variables = [];       // {name, value} of the last execution, see showVariables()
    this.m_choices = [];         // functions of the shown suggestions
    this.m_selected = -1;
    this.m_today = "";           // date of the CCU
    this.m_createElements();
    // shown or hidden as last time, but always switched off
    this.setShown(HMScriptExecutor.loadPixels(iseScriptLiveLog.SHOWN_STORAGE_KEY) === 1);

    this.m_onVisibilityChange = this.m_checkVisibility.bind(this);
    document.addEventListener("visibilitychange", this.m_onVisibilityChange);
    this.m_editTimer = window.setInterval(this.m_checkEditor.bind(this), iseScriptLiveLog.EDIT_CHECK_INTERVAL);
  },

  getElement: function()
  {
    return this.m_element;
  },

  /* button that shows the side bar, only visible while it is hidden */
  getShowButton: function()
  {
    return this.m_showButton;
  },

  isShown: function()
  {
    return this.m_isShown;
  },

  /* sets the width of the side bar for the current size of the dialog and returns it (px), 0 if it is hidden */
  layout: function()
  {
    var width = this.m_isShown ? this.m_getWidth(this.m_width) : 0;
    this.m_element.style.left = "auto"; // set by jQuery UI while the edge is dragged
    this.m_element.style.width = width + "px";
    return width;
  },

  m_getWidth: function(wanted)
  {
    return iseScriptLiveLog.getWidth(this.m_options.getContentWidth(), this.m_options.editorMinWidth, wanted);
  },

  /**
   * The left edge of the side bar is a divider to the editors: dragging it
   * sets the width of the side bar, which is kept in the browser, within the
   * limits of getWidth().
   **/
  enableDivider: function()
  {
    var _this_ = this;
    var element = jQuery(this.m_element);
    // jQuery UI gives and limits the width without padding and border
    var borderWidth = 0;
    if (typeof jQuery.fn.resizable != "function") { return; }

    element.resizable({
      handles: "w",
      start: function() {
        borderWidth = element.outerWidth() - element.width();
        element.resizable("option", {
          minWidth: _this_.m_getWidth(0) - borderWidth,
          maxWidth: _this_.m_getWidth(Infinity) - borderWidth
        });
      },
      resize: function(event, ui) {
        // (the event also reaches the dialog, which is resizable itself)
        event.stopPropagation();
        _this_.m_width = _this_.m_getWidth(ui.size.width + borderWidth);
        _this_.m_options.onLayout();
      },
      stop: function() {
        HMScriptExecutor.savePixels(iseScriptLiveLog.STORAGE_KEY, _this_.m_width);
      }
    });
  },

  /* shows or hides the side bar; while it is hidden, nothing is requested */
  setShown: function(isShown)
  {
    this.m_isShown = isShown;
    this.m_element.style.display = isShown ? "" : "none";
    this.m_showButton.style.display = isShown ? "none" : "";
    this.m_applyState();
  },

  /**
   * Has to be called when an execution of the script starts and when it has
   * ended: before, the objects of a script just edited are read, afterwards
   * the written values are fetched at once instead of after POLL_PAUSE.
   **/
  onScriptBusy: function(isBusy)
  {
    if (this.m_disposeIfClosed() || !this.m_isOn) { return; }
    if (!isBusy) {
      // the script may have created, renamed or deleted objects
      this.m_refs = {};
      this.m_version = null;
      if (this.m_pollTimer) { this.m_poll(); }
      // the poll on its way may have only the first values of the script
      else { this.m_isPollUrgent = true; }
    }
    this.m_readScript();
  },

  /**
   * Shows the variables of the script ({name, value}) after an execution, also
   * while the live log is switched off: they need no request.
   **/
  showVariables: function(variables)
  {
    var _this_ = this;
    this.m_variables = variables;
    this.m_variablesTime.textContent = iseScriptLiveLog.formatClock(new Date());
    this.m_variablesStatus.textContent = variables.length > 0 ? "" : translateKey("dialogScriptVariablesNone");
    this.m_variablesList.textContent = "";
    this.m_variablesList.style.display = variables.length > 0 ? "" : "none";
    variables.forEach(function(variable) {
      var line = _this_.m_create(_this_.m_variablesList, "div", "scriptLiveLogValue");
      _this_.m_create(line, "span", "scriptLiveLogTime", variable.name + " =");
      _this_.m_create(line, "span", "", variable.value);
      line.title = variable.name + "\n" + variable.value;
    });
  },

  /**
   * The shown values as text, the newest one of an object at the bottom like in
   * the side bar, but never cut. Below them the variables of the script.
   **/
  getText: function()
  {
    var _this_ = this;
    var parts = this.m_entries.filter(function(entry) { return entry.history.length > 0; }).map(function(entry) {
      var info = _this_.m_infos[entry.id];
      return [iseScriptLiveLog.getLabel(info)].concat(entry.history.slice().reverse().map(function(item) {
        var time = iseScriptLiveLog.formatTime(item.time, _this_.m_today); // "" if never written
        return (time ? time + " " : "") + iseScriptLiveLog.formatValue(info, item.value);
      })).join("\n");
    });
    if (this.m_variables.length > 0) {
      parts.push([translateKey("dialogScriptVariables") + " " + this.m_variablesTime.textContent].concat(
        this.m_variables.map(function(variable) { return variable.name + " = " + variable.value; })).join("\n"));
    }
    return parts.join("\n\n");
  },

  /* ends the live log, when the dialog is closed (see also m_disposeIfClosed) */
  dispose: function()
  {
    var element = jQuery(this.m_element);
    if (element.hasClass("ui-resizable")) { element.resizable("destroy"); }
    this.m_checkbox.checked = false;
    this.m_applyState();
    window.clearInterval(this.m_editTimer);
    window.clearTimeout(this.m_hiddenTimer);
    document.removeEventListener("visibilitychange", this.m_onVisibilityChange);
  },

  /*##########################################################################
    Elements. Names and values are user texts: they are only set as text.
    ##########################################################################*/

  m_create: function(parent, tagName, className, text)
  {
    var element = document.createElement(tagName);
    if (className) { element.className = className; }
    if (typeof text != "undefined") { element.appendChild(document.createTextNode(text)); }
    if (parent) { parent.appendChild(element); }
    return element;
  },

  m_createElements: function()
  {
    var _this_ = this;
    this.m_showButton = this.m_createShownButton("dialogScriptLiveLogShow", true);

    // names and values are not translated (see isNoTranslateNode)
    this.m_element = this.m_create(null, "div", "scriptLiveLog j_noTranslate");
    this.m_element.style.display = "none";

    var head = this.m_create(this.m_element, "div", "scriptAreaTitle");
    this.m_create(head, "span", "", translateKey("dialogScriptLiveLogTitle"));
    head.appendChild(iseScriptOutput.createCopyButton(function() { return _this_.getText(); }));
    head.appendChild(this.m_createShownButton("dialogScriptLiveLogHide", false));

    var label = this.m_create(this.m_element, "label", "scriptLiveLogSwitch");
    this.m_checkbox = this.m_create(label, "input");
    this.m_checkbox.type = "checkbox";
    this.m_checkbox.checked = false;
    this.m_checkbox.onchange = function() { _this_.m_applyState(); };
    label.appendChild(document.createTextNode(translateKey("dialogScriptLiveLogSwitch")));
    label.title = translateKey("dialogScriptLiveLogSwitchHint");

    this.m_search = this.m_create(this.m_element, "input", "scriptLiveLogSearch");
    this.m_search.type = "text";
    this.m_search.disabled = true;
    this.m_search.setAttribute("autocomplete", "off");
    this.m_search.placeholder = translateKey("dialogScriptLiveLogSearch");
    this.m_search.title = translateKey("dialogScriptLiveLogSearchHint").replace("%s", iseScriptLiveLog.SEARCH_MIN_LENGTH);
    this.m_search.oninput = function() { _this_.m_showMatches(); };
    this.m_search.onkeydown = function(event) { _this_.m_onSearchKey(event); };

    this.m_suggestions = this.m_create(this.m_element, "div", "scriptLiveLogSuggestions");
    this.m_suggestions.style.display = "none";
    this.m_status = this.m_create(this.m_element, "div", "scriptLiveLogStatus");
    this.m_list = this.m_create(this.m_element, "div", "scriptLiveLogList");

    var variables = this.m_create(this.m_element, "div", "scriptLiveLogVariables");
    var title = this.m_create(variables, "div", "scriptLiveLogVariablesTitle");
    title.title = translateKey("dialogScriptVariablesHint");
    this.m_create(title, "span", "", translateKey("dialogScriptVariables"));
    this.m_variablesTime = this.m_create(title, "span", "scriptLiveLogVariablesTime");
    this.m_variablesStatus = this.m_create(variables, "div", "scriptLiveLogVariablesStatus", translateKey("dialogScriptVariablesNotExecuted"));
    this.m_variablesList = this.m_create(variables, "div", "scriptLiveLogValues");
    this.m_variablesList.style.display = "none";
    this.m_setStatus("");
  },

  /* button that shows or hides the side bar, which is kept in the browser */
  m_createShownButton: function(key, isShown)
  {
    var _this_ = this;
    var button = this.m_create(null, "button", "scriptSmallButton scriptAreaTitleRight j_noTranslate", translateKey(key));
    button.type = "button";
    button.onclick = function() {
      _this_.setShown(isShown);
      HMScriptExecutor.savePixels(iseScriptLiveLog.SHOWN_STORAGE_KEY, isShown ? 1 : 0);
      _this_.m_options.onLayout();
    };
    return button;
  },

  /* shows the text of a translation key, "" for none */
  m_setStatus: function(key)
  {
    this.m_status.textContent = key ? translateKey(key).replace("%s", iseScriptLiveLog.HIDDEN_MINUTES) : "";
    this.m_status.style.display = key ? "" : "none";
  },

  /**
   * Adds an entry for the object id. Its history has the last values, the
   * newest first: {time, value}. early has the changes that arrived before the
   * reply with its first value, seed is this value until the client delivers
   * it or a later one (see m_addChanges).
   **/
  m_addEntry: function(id)
  {
    var _this_ = this;
    var info = this.m_infos[id];
    var entry = {id: id, isSubscribed: false, history: [], early: [], seed: null};
    entry.element = this.m_create(this.m_list, "div", "scriptLiveLogEntry");
    var head = this.m_create(entry.element, "div", "scriptLiveLogName", iseScriptLiveLog.getLabel(info));
    head.title = info.name + " (ID " + id + ")";
    entry.removeButton = this.m_create(null, "button", "scriptLiveLogRemove", "x");
    entry.removeButton.type = "button";
    entry.removeButton.title = translateKey("dialogScriptLiveLogRemove");
    entry.removeButton.onclick = function() {
      _this_.m_manualIds = _this_.m_manualIds.without(id);
      _this_.m_requestUpdate();
    };
    head.insertBefore(entry.removeButton, head.firstChild);
    entry.values = this.m_create(entry.element, "div", "scriptLiveLogValues");
    this.m_entries.push(entry);
    this.m_showValues(entry);
    return entry;
  },

  m_getEntry: function(id)
  {
    return this.m_entries.find(function(entry) { return entry.id === id; });
  },

  /* the newest value is the last one; always HISTORY_LENGTH lines, so that the list does not move with a new value */
  m_showValues: function(entry)
  {
    var info = this.m_infos[entry.id];
    var items = entry.history.slice().reverse();
    entry.values.textContent = "";
    for (var i = 0; i < iseScriptLiveLog.HISTORY_LENGTH; i++) {
      var item = items[i];
      var line = this.m_create(entry.values, "div", "scriptLiveLogValue");
      if (!item) { line.appendChild(document.createTextNode("\u00A0")); continue; }
      var text = iseScriptLiveLog.formatValue(info, item.value);
      this.m_create(line, "span", "scriptLiveLogTime", iseScriptLiveLog.formatTime(item.time, this.m_today));
      this.m_create(line, "span", "", text);
      line.title = item.time + "\n" + text;
    }
  },

  /*##########################################################################
    State
    ##########################################################################*/

  /* starts or ends the live log to match the check box and the side bar */
  m_applyState: function()
  {
    var isOn = this.m_isShown && this.m_checkbox.checked;
    if (isOn === this.m_isOn) { return; }
    this.m_isOn = isOn;
    this.m_run++;
    this.m_search.disabled = !isOn;
    this.m_isUpdating = false;
    this.m_needsUpdate = false;
    if (isOn) {
      this.m_setStatus("");
      this.m_version = null;
      this.m_refs = {};
      this.m_hasPolled = true;
      this.m_checkVisibility();
      this.m_readScript();
    } else {
      this.m_releaseClient();
      this.m_search.value = "";
      this.m_hideSuggestions();
      this.m_setStatus("");
    }
  },

  /* disabled, the live log is off and cannot be switched on */
  setEnabled: function(isEnabled)
  {
    this.m_checkbox.checked = false;
    this.m_checkbox.disabled = !isEnabled;
    this.m_applyState();
  },

  /* switches the live log off and tells why by a translation key */
  m_switchOff: function(key)
  {
    this.m_checkbox.checked = false;
    this.m_applyState();
    this.m_setStatus(key);
  },

  /* switches the live log off when the page was not visible for HIDDEN_MINUTES */
  m_checkVisibility: function()
  {
    var _this_ = this;
    window.clearTimeout(this.m_hiddenTimer);
    if (!this.m_isOn || !document.hidden) { return; }
    this.m_hiddenTimer = window.setTimeout(function() {
      if (_this_.m_isOn && document.hidden) { _this_.m_switchOff("dialogScriptLiveLogHidden"); }
    }, iseScriptLiveLog.HIDDEN_MINUTES * 60000);
  },

  /* ends the live log if its dialog is gone: iseMessageBox does not tell its page when it is closed */
  m_disposeIfClosed: function()
  {
    if (document.documentElement.contains(this.m_element)) { return false; }
    this.dispose();
    return true;
  },

  /* the objects of the script are read when it was not edited since the last check */
  m_checkEditor: function()
  {
    if (this.m_disposeIfClosed() || !this.m_isOn) { return; }
    var version = this.m_getVersion();
    if (version !== this.m_checkedVersion) { this.m_checkedVersion = version; }
    else { this.m_readScript(); }
  },

  /* values of $val$, $this$ and $src$ in the order they are replaced */
  m_getVars: function()
  {
    var vars = this.m_options.getVars ? this.m_options.getVars() : {};
    return [["$val$", vars.val], ["$this$", vars.ths], ["$src$", vars.src]];
  },

  /* changes with the script and the values of its placeholders */
  m_getVersion: function()
  {
    return this.m_editor.changeGeneration() + "\n" + this.m_getVars().join("\n");
  },

  m_readScript: function()
  {
    var version = this.m_getVersion();
    if (version === this.m_version) { return; }
    this.m_version = version;
    this.m_checkedVersion = version;
    // the values are set like ReGa.runScript does, an empty one is not
    var code = this.m_editor.getValue();
    this.m_getVars().forEach(function(item) {
      if (item[1]) { code = code.split(item[0]).join(item[1]); }
    });
    this.m_scriptObjects = CCUCodeMirror6.findReGaObjects(code);
    this.m_requestUpdate();
  },

  /*##########################################################################
    Requests
    ##########################################################################*/

  /* switches the live log off if a request is not answered for REQUEST_TIMEOUT; the reply has to clear the timer */
  m_startTimeout: function()
  {
    var _this_ = this;
    var run = this.m_run;
    return window.setTimeout(function() {
      if (run === _this_.m_run) { _this_.m_switchOff("dialogScriptLiveLogError"); }
    }, iseScriptLiveLog.REQUEST_TIMEOUT);
  },

  /**
   * Executes a script of the live log and calls callback with its lines,
   * split at the tabs. The scripts write names, values and other user texts
   * by UriEncode(), so they have neither a tab nor a line break.
   **/
  m_runScript: function(script, callback)
  {
    var _this_ = this;
    var run = this.m_run;
    var timeout = this.m_startTimeout();
    homematic("ReGa.runScript", {script: script}, function(response, error) {
      window.clearTimeout(timeout);
      if (run !== _this_.m_run) { return; }
      if (error !== null) { _this_.m_switchOff("dialogScriptLiveLogError"); return; }
      callback(iseScriptObjects.getLines(response));
    });
  },

  m_requestUpdate: function()
  {
    if (!this.m_isOn) { return; }
    this.m_needsUpdate = true;
    if (!this.m_isUpdating) { this.m_update(); }
  },

  /* finds the objects of the script which are not known yet, then shows the entries */
  m_update: function()
  {
    var _this_ = this;
    this.m_needsUpdate = false;
    this.m_isUpdating = true;
    var unknown = this.m_scriptObjects.filter(function(object) {
      return typeof _this_.m_refs[iseScriptLiveLog.getKey(object)] == "undefined";
    });
    if (unknown.length === 0) { this.m_updateEntries(); return; }
    // an execution of the script replaces m_refs: what was found before is not valid then
    var refs = this.m_refs;
    this.m_resolve(unknown, function(ids) {
      unknown.forEach(function(object, i) { refs[iseScriptLiveLog.getKey(object)] = ids[i]; });
      // The script was edited or executed meanwhile: not all of its objects
      // are known now, their entries would be removed with their values.
      if (_this_.m_needsUpdate) { _this_.m_updateDone(); return; }
      _this_.m_updateEntries();
    });
  },

  /**
   * Calls callback with the IDs of objects ({list, name, dp}, see
   * findReGaObjects() of the script editor), "" for one that is no data point
   * or system variable. Their m_infos are read with them.
   **/
  m_resolve: function(objects, callback)
  {
    var _this_ = this;
    this.m_runScript(iseScriptLiveLog.getResolveScript(objects), function(lines) {
      var ids = objects.map(function() { return ""; });
      lines.forEach(function(fields) {
        var info = iseScriptLiveLog.parseInfo(fields);
        if (!info || !(info.index in ids)) { return; }
        _this_.m_infos[info.id] = info;
        ids[info.index] = info.id;
      });
      callback(ids);
    });
  },

  /* adds and removes entries to match the script and the IDs added by the user */
  m_updateEntries: function()
  {
    var _this_ = this;
    var scriptIds = this.m_scriptObjects.map(function(object) {
      return _this_.m_refs[iseScriptLiveLog.getKey(object)];
    }).filter(function(id) { return id; });
    // (filter() is the one of Prototype here: it calls its function without the array)
    var ids = this.m_manualIds.concat(scriptIds).uniq();

    var removedIds = [];
    this.m_entries = this.m_entries.filter(function(entry) {
      if (ids.indexOf(entry.id) >= 0) { return true; }
      Element.remove(entry.element);
      removedIds.push(entry.id);
      return false;
    });
    ids.forEach(function(id, i) {
      var entry = _this_.m_getEntry(id) || _this_.m_addEntry(id);
      // an object of the script stays, only an added one can be removed
      entry.removeButton.style.display = scriptIds.indexOf(id) >= 0 ? "none" : "";
      // only if needed: a moved element would lose the position of the list
      if (_this_.m_list.childNodes[i] !== entry.element) {
        _this_.m_list.insertBefore(entry.element, _this_.m_list.childNodes[i] || null);
      }
    });
    // in the order of the side bar, also for getText()
    this.m_entries = ids.map(function(id) { return _this_.m_getEntry(id); });
    this.m_setStatus(ids.length === 0 ? "dialogScriptLiveLogEmpty" : "");

    if (ids.length === 0) {
      // ReGaHss has only a few clients for all systems
      this.m_releaseClient();
      this.m_updateDone();
      return;
    }
    if (this.m_client === null) {
      // what a client of ReGaHss subscribed before is gone with it
      this.m_entries.forEach(function(entry) { entry.isSubscribed = false; entry.early = []; entry.seed = null; });
      this.m_subscribe(ids);
      return;
    }
    this.m_readValues(removedIds);
  },

  m_updateDone: function()
  {
    this.m_isUpdating = false;
    if (this.m_needsUpdate) { this.m_update(); }
  },

  m_subscribe: function(ids)
  {
    var _this_ = this;
    var run = this.m_run;
    var timeout = this.m_startTimeout();
    homematic("ValueChange.subscribe", {
      ids: ids.join(","),
      maxWait: iseScriptLiveLog.POLL_MAX_WAIT,
      minWait: iseScriptLiveLog.POLL_MIN_WAIT
    }, function(result, error) {
      window.clearTimeout(timeout);
      if (run !== _this_.m_run) {
        // switched off meanwhile
        if (error === null) { _this_.m_unsubscribe(result.client); }
        return;
      }
      if (error !== null) {
        _this_.m_switchOff(error.code === iseScriptLiveLog.ERROR_NO_FREE_CLIENT ?
          "dialogScriptLiveLogNoClient" : "dialogScriptLiveLogError");
        return;
      }
      _this_.m_client = result.client;
      _this_.m_readValues([]);
    });
  },

  /* ends the polling; a client whose poll still waits is removed when that is answered, see m_poll() */
  m_releaseClient: function()
  {
    window.clearTimeout(this.m_pollTimer);
    window.clearTimeout(this.m_pollTimeout);
    this.m_pollTimer = null;
    if (!this.m_isPolling) { this.m_unsubscribe(this.m_client); }
    this.m_client = null;
    this.m_isPolling = false;
    this.m_isPollUrgent = false;
  },

  /* a client that was not removed is removed by ReGaHss after twice POLL_MAX_WAIT */
  m_unsubscribe: function(client)
  {
    if (client !== null) { homematic.send("ValueChange.unsubscribe", {client: client}); }
  },

  /**
   * Subscribes the entries that are not subscribed yet and reads their
   * values, in one request for all, and unsubscribes removedIds.
   **/
  m_readValues: function(removedIds)
  {
    var _this_ = this;
    var entries = this.m_entries.filter(function(entry) { return !entry.isSubscribed; });
    if ((entries.length === 0) && (removedIds.length === 0)) {
      this.m_updateDone();
      this.m_startPolling();
      return;
    }
    var script = iseScriptLiveLog.getValuesScript(this.m_client, entries.pluck("id"), removedIds);
    this.m_runScript(script, function(lines) {
      if (lines.length > 0) { _this_.m_setToday(lines.shift()[0]); }
      lines.forEach(function(fields) {
        var entry = _this_.m_getEntry(fields[0]);
        if (!entry || (fields.length < 3)) { return; }
        var item = {
          time: fields[1],
          value: iseScriptLiveLog.normalizeValue(_this_.m_infos[entry.id].valueType, unescape(fields[2]))
        };
        entry.isSubscribed = true;
        // "" for a data point that never had a value
        if (item.value !== "" || !iseScriptLiveLog.NO_TIME_PATTERN.test(item.time)) {
          if (!entry.history[0] || !iseScriptLiveLog.isSame(entry.history[0], item)) {
            entry.seed = item;
            _this_.m_addValues(entry, [item]);
          }
        }
        _this_.m_addChanges(entry, entry.early);
        entry.early = [];
      });
      _this_.m_updateDone();
      _this_.m_startPolling();
    });
  },

  /* items: the new values in the order they were written */
  m_addValues: function(entry, items)
  {
    entry.history = items.slice(-iseScriptLiveLog.HISTORY_LENGTH).reverse().concat(entry.history)
      .slice(0, iseScriptLiveLog.HISTORY_LENGTH);
    this.m_showValues(entry);
  },

  /* sets the date of the CCU (YYYY-MM-DD): the values of another day show theirs */
  m_setToday: function(date)
  {
    if (!date || (date === this.m_today)) { return; }
    this.m_today = date;
    this.m_entries.forEach(this.m_showValues.bind(this));
  },

  m_startPolling: function()
  {
    if (!this.m_isPolling && !this.m_pollTimer) { this.m_poll(); }
  },

  /**
   * Waits on the CCU for the next values. Not by homematic(): it would hold
   * up the requests of homematic.send() for as long as it waits.
   **/
  m_poll: function()
  {
    var _this_ = this;
    var run = this.m_run;
    var client = this.m_client;
    window.clearTimeout(this.m_pollTimer);
    this.m_pollTimer = null;
    if (this.m_isPolling || (client === null)) { return; }
    this.m_isPolling = true;
    // e.g. the CCU was switched off: such a request may never be answered
    this.m_pollTimeout = this.m_startTimeout();
    jsonrpc(homematic.URL, "ValueChange.poll", {client: client, "_session_id_": getSessionId()}, function(response) {
      if ((run !== _this_.m_run) || (client !== _this_.m_client)) {
        // Switched off or released meanwhile. The client is removed only now: ReGaHss
        // writes a warning to the log for one that is removed while it polls.
        if (response.error === null) { _this_.m_unsubscribe(client); }
        return;
      }
      window.clearTimeout(_this_.m_pollTimeout);
      _this_.m_isPolling = false;
      if (response.error !== null) {
        if ((response.error.code === iseScriptLiveLog.ERROR_UNKNOWN_CLIENT) && _this_.m_hasPolled) {
          // e.g. after a restart of ReGaHss: register again and read the
          // values. Not if the new client is unknown too: this would be
          // repeated without a pause and use up the clients of ReGaHss.
          _this_.m_hasPolled = false;
          _this_.m_client = null;
          _this_.m_requestUpdate();
        } else {
          _this_.m_switchOff("dialogScriptLiveLogError");
        }
        return;
      }
      _this_.m_hasPolled = true;
      _this_.m_applyChanges(response.result.changes);
      if (response.result.lost > 0) {
        _this_.m_entries.forEach(function(entry) { entry.isSubscribed = false; });
        _this_.m_requestUpdate();
      }
      // the values written meanwhile are kept by ReGaHss
      _this_.m_pollTimer = window.setTimeout(function() { _this_.m_poll(); },
        _this_.m_isPollUrgent ? 0 : iseScriptLiveLog.POLL_PAUSE);
      _this_.m_isPollUrgent = false;
    });
  },

  /* changes: [{id, time, value}, ...] in the order they were written, time may be missing */
  m_applyChanges: function(changes)
  {
    var _this_ = this;
    if (changes.length > 0) { this.m_setToday((changes[changes.length - 1].time || "").split(" ")[0]); }
    this.m_entries.forEach(function(entry) {
      var valueType = _this_.m_infos[entry.id].valueType;
      var items = changes.filter(function(change) { return change.id === entry.id; }).map(function(change) {
        return {time: change.time || "", value: iseScriptLiveLog.normalizeValue(valueType, change.value)};
      });
      if (entry.isSubscribed) { _this_.m_addChanges(entry, items); }
      else { entry.early = entry.early.concat(items); }
    });
  },

  /**
   * Adds changes to an entry. The client also has the changes between its
   * subscription and the first value read (seed). Each change is a value that
   * was written, so all of them are kept, but seed only if none of them has
   * its time and value: it is not counted twice then.
   **/
  m_addChanges: function(entry, items)
  {
    if (items.length === 0) { return; }
    var seed = entry.seed;
    if (seed) {
      var isWritten = items.some(function(item) { return iseScriptLiveLog.isSame(item, seed); });
      var older = 0;
      while ((older < items.length) && items[older].time && (items[older].time < seed.time)) { older++; }
      entry.history = entry.history.filter(function(item) { return item !== seed; });
      // the change with this value is still to come if all are older
      if (isWritten || (older < items.length)) { entry.seed = null; }
      if (!isWritten) { items = items.slice(0, older).concat([seed], items.slice(older)); }
    }
    this.m_addValues(entry, items);
  },

  /*##########################################################################
    Search
    ##########################################################################*/

  m_hideSuggestions: function()
  {
    this.m_choices = [];
    this.m_selected = -1;
    this.m_suggestions.textContent = "";
    this.m_suggestions.style.display = "none";
  },

  /* shows options ({text, title, action}) and notes ({text}) as suggestions */
  m_showSuggestions: function(options)
  {
    var _this_ = this;
    this.m_hideSuggestions();
    options.forEach(function(option) {
      var element = _this_.m_create(_this_.m_suggestions, "div", "scriptLiveLogNote", option.text);
      if (!option.action) { return; }
      element.className = "scriptLiveLogOption";
      element.title = option.title || option.text;
      element.onclick = option.action;
      // the search field keeps the focus
      element.onmousedown = function(event) { event.preventDefault(); };
      _this_.m_choices.push({element: element, action: option.action});
    });
    this.m_suggestions.style.display = "";
    this.m_suggestions.scrollTop = 0;
  },

  m_select: function(index)
  {
    if (this.m_choices.length === 0) { return; }
    if (this.m_selected >= 0) { Element.removeClassName(this.m_choices[this.m_selected].element, "scriptLiveLogSelected"); }
    this.m_selected = Math.max(0, Math.min(index, this.m_choices.length - 1));
    var element = this.m_choices[this.m_selected].element;
    Element.addClassName(element, "scriptLiveLogSelected");
    element.scrollIntoView({block: "nearest"});
  },

  m_onSearchKey: function(event)
  {
    switch (event.key) {
      case "ArrowDown": this.m_select(this.m_selected + 1); break;
      case "ArrowUp":   this.m_select(this.m_selected - 1); break;
      case "Escape":    this.m_search.value = ""; this.m_hideSuggestions(); break;
      case "Enter":
        if (this.m_selected >= 0) { this.m_choices[this.m_selected].action(); }
        else { this.m_addByName(this.m_search.value.trim()); }
        break;
      default: return;
    }
    event.preventDefault();
  },

  /* shows the system variables and channels whose name or address has the entered text */
  m_showMatches: function()
  {
    var _this_ = this;
    var run = this.m_run;
    if (this.m_search.value.trim().length < iseScriptLiveLog.SEARCH_MIN_LENGTH) { this.m_hideSuggestions(); return; }
    iseScriptObjects.load(function(objects) {
      if (run !== _this_.m_run) { return; }
      if (!objects) { _this_.m_switchOff("dialogScriptLiveLogError"); return; }
      var text = _this_.m_search.value.trim();
      var lowerText = text.toLowerCase();
      if (text.length < iseScriptLiveLog.SEARCH_MIN_LENGTH) { return; }
      var options = objects.filter(function(object) {
        return (object.kind !== iseScriptObjects.DEVICE) &&
          ((object.name + "\n" + object.address).toLowerCase().indexOf(lowerText) >= 0);
      }).map(function(object) {
        if (object.kind === iseScriptObjects.VARIABLE) {
          return {text: object.name, action: function() { _this_.m_addByName(object.id); }};
        }
        return {text: object.name + " \u203A", title: object.name + "\n" + object.address,
                action: function() { _this_.m_showDatapoints(object); }};
      });
      // e.g. the name of a data point ("BidCos-RF.ABC1234567:1.STATE") or an ID
      if (options.length === 0) {
        options.push({
          text: translateKey("dialogScriptLiveLogAdd").replace("%s", function() { return text; }),
          action: function() { _this_.m_addByName(text); }
        });
      }
      _this_.m_showSuggestions(options);
    });
  },

  /* shows the data points of a channel ({id, name}) */
  m_showDatapoints: function(channel)
  {
    var _this_ = this;
    var text = this.m_search.value;
    var run = this.m_run;
    iseScriptObjects.loadChannel(channel.id, function(datapoints) {
      if (run !== _this_.m_run) { return; }
      if (!datapoints) { _this_.m_switchOff("dialogScriptLiveLogError"); return; }
      // another text was entered meanwhile
      if (text !== _this_.m_search.value) { return; }
      var options = datapoints.map(function(datapoint) {
        return {text: datapoint.name, action: function() { _this_.m_addByName(datapoint.id); }};
      });
      options.unshift({text: "\u2039 " + translateKey("dialogScriptLiveLogBack"), action: function() { _this_.m_showMatches(); }});
      options.unshift({text: channel.name});
      _this_.m_showSuggestions(options);
      _this_.m_search.focus();
    });
  },

  /* adds the data point or system variable with a name or ID */
  m_addByName: function(name)
  {
    var _this_ = this;
    var text = this.m_search.value;
    if (name === "") { return; }
    this.m_resolve([{list: "", name: name, dp: ""}], function(ids) {
      var isCurrent = (text === _this_.m_search.value); // else another text was entered meanwhile
      if (ids[0] === "") {
        if (isCurrent) { _this_.m_showSuggestions([{text: translateKey("dialogScriptLiveLogNotFound")}]); }
        return;
      }
      if (isCurrent) {
        _this_.m_search.value = "";
        _this_.m_hideSuggestions();
      }
      // the last one added is the first entry
      _this_.m_manualIds = [ids[0]].concat(_this_.m_manualIds.without(ids[0]));
      _this_.m_list.scrollTop = 0;
      _this_.m_requestUpdate();
    });
  }

});

/**
 * Number of values shown per entry.
 **/
iseScriptLiveLog.HISTORY_LENGTH = 3;

/**
 * Requests of the values (ms): the longest time one waits on the CCU for a
 * value (a client that was not removed is removed by ReGaHss after twice this
 * time), how long it collects further values after the first one, and the
 * pause until the next one, which limits the load of values written often.
 **/
iseScriptLiveLog.POLL_MAX_WAIT = 10000;
iseScriptLiveLog.POLL_MIN_WAIT = 200;
iseScriptLiveLog.POLL_PAUSE    = 2000;

/**
 * The live log is switched off when one of its requests is not answered
 * for this time (ms), clearly longer than POLL_MAX_WAIT.
 **/
iseScriptLiveLog.REQUEST_TIMEOUT = iseScriptObjects.REQUEST_TIMEOUT;

/**
 * The live log is switched off when its page was not visible for this time.
 **/
iseScriptLiveLog.HIDDEN_MINUTES = 10;

/**
 * An edited script is read when it did not change for this time (ms).
 **/
iseScriptLiveLog.EDIT_CHECK_INTERVAL = 1000;

iseScriptLiveLog.SEARCH_MIN_LENGTH = 3;

/**
 * Width of the side bar (px): by default a part of the width of the dialog
 * within two limits, and the smallest width. The width set by its left edge
 * is kept for all script dialogs, see HMScriptExecutor.loadPixels().
 **/
iseScriptLiveLog.WIDTH_RATIO       = 0.35;
iseScriptLiveLog.DEFAULT_MIN_WIDTH = 200;
iseScriptLiveLog.DEFAULT_MAX_WIDTH = 340;
iseScriptLiveLog.MIN_WIDTH         = 150;
iseScriptLiveLog.STORAGE_KEY       = "scriptLiveLog";

/**
 * Whether the side bar is shown (1) or hidden (0), kept like its width.
 **/
iseScriptLiveLog.SHOWN_STORAGE_KEY = "scriptLiveLogShown";

/**
 * Smallest width of the editors beside the side bar in the script editor of a
 * program (px), for the test values and buttons between them.
 **/
iseScriptLiveLog.PROGRAM_EDITOR_MIN_WIDTH = 350;

/**
 * Errors of ValueChange.*, see api/ValueChange.md.
 **/
iseScriptLiveLog.ERROR_UNKNOWN_CLIENT = 404;
iseScriptLiveLog.ERROR_NO_FREE_CLIENT = 409;

/**
 * ValueType() and ValueSubType() of ReGaHss.
 **/
iseScriptLiveLog.TYPE_BINARY  = 2;  // ivtBinary
iseScriptLiveLog.TYPE_FLOAT   = 4;  // ivtFloat
iseScriptLiveLog.TYPE_INTEGER = 16; // ivtInteger
iseScriptLiveLog.SUBTYPE_ENUM = 29; // istEnum

/**
 * Date that Timestamp() has if there is no value yet (0, in local time).
 **/
iseScriptLiveLog.NO_TIME_PATTERN = /^19(69|70)-/;

/**
 * Lists a script can take an object from: they are written into the script of
 * getResolveScript() as they are.
 **/
iseScriptLiveLog.OBJECT_LIST_PATTERN = /^ID_[A-Z_]+$/;

/**
 * Width of the side bar (px) in a dialog contentWidth wide for the wanted
 * width, null for the default. The editors keep at least editorMinWidth.
 **/
iseScriptLiveLog.getWidth = function(contentWidth, editorMinWidth, wanted)
{
  if (wanted === null) {
    wanted = Math.max(iseScriptLiveLog.DEFAULT_MIN_WIDTH,
      Math.min(iseScriptLiveLog.DEFAULT_MAX_WIDTH, contentWidth * iseScriptLiveLog.WIDTH_RATIO));
  }
  return Math.round(Math.max(iseScriptLiveLog.MIN_WIDTH, Math.min(wanted, contentWidth - editorMinWidth)));
};

iseScriptLiveLog.getKey = function(object)
{
  return [object.list, object.name, object.dp].join("\n");
};

/**
 * Script that finds objects and writes a line per data point or system
 * variable, see parseInfo().
 **/
iseScriptLiveLog.getResolveScript = function(objects)
{
  var script = 'object o; string found = "";\n';
  objects.forEach(function(object, i) {
    var name = '"' + ReGa.escapeString(object.name) + '"';
    script += iseScriptLiveLog.OBJECT_LIST_PATTERN.test(object.list) ?
      'o = dom.GetObject(' + object.list + ').Get(' + name + ');\n' : 'o = dom.GetObject(' + name + ');\n';
    if (object.dp) {
      // DPByHssDP() of another object would end the script
      script += 'if (o) { if (o.IsTypeOf(OT_CHANNEL)) { o = o.DPByHssDP("' + ReGa.escapeString(object.dp) + '"); } }\n';
    }
    script += 'if (o) { if (o.IsTypeOf(OT_DP)) { found = found # "' + i + '" # "=" # o.ID() # ","; } }\n';
  });
  return script +
    'string item;\n' +
    'foreach (item, found.Split(",")) {\n' +
    '  o = dom.GetObject(item.StrValueByIndex("=", 1));\n' +
    '  if (o) {\n' +
    '    string channel = ""; string name0 = ""; string name1 = "";\n' +
    '    object c = dom.GetObject(o.Channel());\n' +
    '    if (c) { channel = c.Name(); }\n' +
    '    if (o.IsTypeOf(OT_VARDP) || o.IsTypeOf(OT_ALARMDP)) { name0 = o.ValueName0(); name1 = o.ValueName1(); }\n' +
    '    WriteLine(item.StrValueByIndex("=", 0) # "\\t" # o.ID() # "\\t" # o.Name().UriEncode() # "\\t" # channel.UriEncode()\n' +
    '      # "\\t" # o.ValueType() # "\\t" # o.ValueSubType() # "\\t" # o.ValueUnit().UriEncode()\n' +
    '      # "\\t" # o.ValueList().UriEncode() # "\\t" # name0.UriEncode() # "\\t" # name1.UriEncode()\n' +
    '      # "\\t" # o.IsTypeOf(OT_VARDP) # "\\t" # o.IsTypeOf(OT_ALARMDP));\n' +
    '  }\n' +
    '}\n';
};

/* the fields of a line of getResolveScript(), null if it is none */
iseScriptLiveLog.parseInfo = function(fields)
{
  if ((fields.length < 12) || !/^\d+$/.test(fields[0]) || !/^\d+$/.test(fields[1])) { return null; }
  return {
    index: Number(fields[0]),
    id: fields[1],
    name: unescape(fields[2]),
    channel: unescape(fields[3]),
    valueType: Number(fields[4]),
    valueSubType: Number(fields[5]),
    unit: iseScriptLiveLog.decodeEntities(unescape(fields[6])),
    valueList: unescape(fields[7]).split(";"),
    valueNames: [unescape(fields[8]), unescape(fields[9])],
    isVariable: (fields[10] === "true") || (fields[11] === "true")
  };
};

/**
 * Script that subscribes ids for client, unsubscribes removedIds and writes
 * the date, then a line per ID: ID, time of the last write and value. The
 * value of a data point that has none yet is not read: Value() would request
 * it from the interface and set its time.
 **/
iseScriptLiveLog.getValuesScript = function(client, ids, removedIds)
{
  var isId = function(id) { return /^\d+$/.test(id); };
  var script = 'WriteLine(system.Date("%F"));\n';
  if (!isId(client)) { return script; }
  removedIds = removedIds.filter(isId);
  ids = ids.filter(isId);
  if (removedIds.length > 0) { script += 'dom.ClientRemoveObjectIDs(' + client + ', "' + removedIds.join(",") + '");\n'; }
  if (ids.length > 0) {
    script +=
      'string id;\n' +
      'dom.ClientAddObjectIDs(' + client + ', "' + ids.join(",") + '");\n' +
      'foreach (id, "' + ids.join(",") + '".Split(",")) {\n' +
      '  object o = dom.GetObject(id);\n' +
      '  if (o) {\n' +
      '    boolean isRead = (o.Timestamp().ToInteger() > 0);\n' +
      '    if (o.IsTypeOf(OT_VARDP) || o.IsTypeOf(OT_ALARMDP)) { isRead = true; }\n' +
      '    string value = "";\n' +
      '    if (isRead) { value = o.Value().ToString().UriEncode(); }\n' +
      '    WriteLine(id # "\\t" # o.Timestamp() # "\\t" # value);\n' +
      '  }\n' +
      '}\n';
  }
  return script;
};

/* time of a date as HH:MM:SS */
iseScriptLiveLog.formatClock = function(date)
{
  return [date.getHours(), date.getMinutes(), date.getSeconds()].map(function(number) {
    return (number < 10 ? "0" : "") + number;
  }).join(":");
};

/* a unit can have character references, e.g. "&deg;C" */
iseScriptLiveLog.decodeEntities = function(text)
{
  if (text.indexOf("&") < 0) { return text; }
  return new DOMParser().parseFromString(text, "text/html").documentElement.textContent;
};

/* a system variable by its name, a data point by its channel and parameter */
iseScriptLiveLog.getLabel = function(info)
{
  if (info.isVariable || !info.channel) { return info.name; }
  return info.channel + " " + info.name.substring(info.name.lastIndexOf(".") + 1);
};

/**
 * A value as text, equal for a value read by a script and one of
 * ValueChange.poll (e.g. "21.500000" and 21.5).
 **/
iseScriptLiveLog.normalizeValue = function(valueType, value)
{
  var text = String(value);
  if (text === "") { return text; }
  if (valueType === iseScriptLiveLog.TYPE_BINARY) { return String((text === "true") || (text === "1")); }
  if ((valueType === iseScriptLiveLog.TYPE_FLOAT) || (valueType === iseScriptLiveLog.TYPE_INTEGER)) {
    return isNaN(Number(text)) ? text : String(Number(text));
  }
  return text;
};

/* a value of normalizeValue() with its unit or its name, e.g. "2 (gelb)" */
iseScriptLiveLog.formatValue = function(info, value)
{
  var name = "";
  if (value === "") { return value; }
  if (info.valueType === iseScriptLiveLog.TYPE_BINARY) {
    name = info.valueNames[value === "true" ? 1 : 0];
  } else if ((info.valueType === iseScriptLiveLog.TYPE_INTEGER) && (info.valueSubType === iseScriptLiveLog.SUBTYPE_ENUM)) {
    name = info.valueList[value] || "";
  } else if (info.unit) {
    return value + " " + info.unit;
  }
  return name ? value + " (" + translateString(name) + ")" : value;
};

/* the time without the date if it is today, "" for a value never written */
iseScriptLiveLog.formatTime = function(time, today)
{
  if (iseScriptLiveLog.NO_TIME_PATTERN.test(time)) { return ""; }
  var parts = time.split(" ");
  if ((parts.length < 2) || (parts[0] === today)) { return parts[parts.length - 1]; }
  var date = parts[0].split("-");
  return date[2] + "." + date[1] + ". " + parts[1];
};

iseScriptLiveLog.isSame = function(a, b)
{
  return (a.time === b.time) && (a.value === b.value);
};
