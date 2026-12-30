/**
 * hmscriptexecutor.js
 **/
 
/**
 * @fileOverview HM Script Executor
 * @author F. Werner (eQ-3)
 **/
 
/**
 * @class HMScriptExecutor
 * Window for testing HomeMatic Script ("Skript testen"). It is a browser window
 * of its own, opened by HMScriptExecutor.open(), and fills it completely. Its
 * page (/pages/scripteditor.htm) has the layout of the script editor of a
 * program (editScript.htm). It works while the tab of the WebUI that opened it is
 * open with the same session, see iseSessionLink.
 **/
HMScriptExecutor = Class.create({

  initialize: function()
  {
    var _this_ = this;
    this.m_element = jQuery(".scriptWindow");
    this.m_lockedHint = this.m_element.children(".scriptWindowLocked");
    this.m_liveLogHost = this.m_element.children(".scriptLiveLogHost");
    this.m_fields = {val: "Text1", ths: "Text2", src: "Text3"};

    // the script and its output are not translated (see isNoTranslateNode)
    translatePage(".scriptWindow");
    this.m_initLockedHint();
    document.title = translateKey("dialogScriptExecuterTitle") + " - " + document.title;
    $("code").value = 'WriteLine("'+ translateKey("dialogScriptExecuterHelloWorld") +'");';

    // the fields of the test values show their placeholder, the hint is a tooltip
    [["Text1", "$val$", "dialogScriptEditHintVal"],
     ["Text2", "$this$", "dialogScriptEditHintThis"],
     ["Text3", "$src$", "dialogScriptEditHintSrc"]].forEach(function(field) {
      $(field[0]).placeholder = field[1];
      jQuery("#" + field[0]).data("powertip", translateKey(field[2])).powerTip({placement: "se", followMouse: true});
    });

    var onClick = function(name, action) {
      _this_.m_element.find(name).click(function() { action.call(_this_); });
    };
    onClick(".j_check", function() { this.m_check(false); });
    onClick(".j_errorLog", function() { this.m_showErrorLog(); });
    onClick(".j_run", function() { this.m_check(true); });
    onClick(".j_import", function() { iseScriptFile.load(this.m_input); });
    onClick(".j_export", this.m_export);
    onClick(".j_help", function() { iseScriptCheck.showHelp(true); });
    onClick(".j_close", this.close);

    iseScriptObjects.forget();
    this.m_input = CCUCodeMirror6.fromTextArea(document.getElementById('code'), {
      mode: "text/x-rega",
      objectNames: iseScriptObjects,
      autofocus: true,
      matchBrackets: true,
      autoCloseBrackets: true,
      lineWrapping: true,
      lineNumbers: true,
      foldGutter: true,
      indentUnit: 2,
      tabSize: 2,
      indentWithTabs: false,
      gutters: ["CodeMirror-linenumbers", "CodeMirror-foldgutter"],
      extraKeys: {"Ctrl-Space": "autocomplete",
                  "Ctrl-Q": function(cm){ cm.foldCode(cm.getCursor()); },
                  "F11": function(cm) { cm.setOption("fullScreen", !cm.getOption("fullScreen")); },
                  "Esc": function(cm) { if (cm.getOption("fullScreen")) cm.setOption("fullScreen", false); },
                  "Alt-F": "findPersistent",
                  "Tab": function(cm) {
                    if (cm.somethingSelected()) {
                      var sel = cm.getSelection("\n");
                      // Indent only if there are multiple lines selected, or if the selection spans a full line
                      if (sel.length > 0 && (sel.indexOf("\n") > -1 || sel.length === cm.getLine(cm.getCursor().line).length)) {
                        cm.execCommand("indentMore");
                        return;
                      }
                    }
                    if (cm.options.indentWithTabs)
                      cm.execCommand("insertTab");
                    else
                      cm.execCommand("insertSoftTab");
                  },
                  "Shift-Tab": function(cm) {
                    if (cm.somethingSelected()) {
                      var sel = cm.getSelection("\n");
                      // Outdent only if there are multiple lines selected, or if the selection spans a full line
                      if (sel.length > 0 && (sel.indexOf("\n") > -1 || sel.length === cm.getLine(cm.getCursor().line).length)) {
                        cm.execCommand("indentLess");
                        return;
                      }
                    }
                    var charSize = cm.options.tabSize;
                    if (cm.options.indentWithTabs)
                      charSize = 1;
                    var c = cm.getCursor();
                    var lineText = cm.getRange({line: c.line, ch: c.ch - charSize}, {line: c.line, ch: c.ch});
                    var m = /^(\s+)/.exec(lineText.reverse());
                    if(m && m.length == 2)
                      cm.replaceRange('', {line: c.line, ch: c.ch - m[1].length}, {line: c.line, ch: c.ch});
                  }}
    });

    this.m_output = CCUCodeMirror6.fromTextArea(document.getElementById('output'), {
      mode: "default",
      readOnly: true,
      lineWrapping: true,
      lineNumbers: false
    });
    this.m_element.find(".j_outputTitle > span").after(iseScriptOutput.createCopyButton(function() { return _this_.m_output.getValue(); }));
    // no second execution or import while one is running
    this.m_isBusy = false;
    this.m_input.onScriptBusy = this.m_setBusy.bind(this);
    // side bar with the values of the script
    this.m_liveLog = new iseScriptLiveLog(this.m_input, {
      getContentWidth: function() { return _this_.m_liveLogHost.outerWidth(); },
      editorMinWidth: iseScriptLiveLog.PROGRAM_EDITOR_MIN_WIDTH,
      onLayout: this.m_layout.bind(this),
      getVars: this.m_getVars.bind(this)
    });
    this.m_input.onScriptVariables = this.m_liveLog.showVariables.bind(this.m_liveLog);
    this.m_liveLogHost.append(this.m_liveLog.getElement());
    this.m_element.find(".scriptAreaTitle").first().append(this.m_liveLog.getShowButton());
    this.m_editors = new iseScriptLayout(this.m_input, this.m_output, iseScriptLayout.EXECUTOR_STORAGE_KEY);
    this.m_layout();
    this.m_element.css("visibility", "visible"); // see scripteditor.htm
    this.m_input.focus(); // autofocus does nothing while it is hidden

    this.m_editors.enableDivider();
    this.m_liveLog.enableDivider();

    window.addEventListener("resize", this.m_onWindowResize.bind(this));
    window.addEventListener("beforeunload", this.m_onBeforeUnload.bind(this));

    this.m_sessionWatcher = new iseSessionLink.Watcher(this.m_setLocked.bind(this));
    this.m_input.onScriptFailed = function() { this.m_sessionWatcher.checkSession(); }.bind(this);
  },

  /* hint above the editors while the window is locked, see m_setLocked() */
  m_initLockedHint: function()
  {
    // (the name of the user is a user text: set as text, "$" has no meaning in it)
    this.m_lockedHint.children("span").text(translateKey("dialogScriptWindowLocked")
      .replace("%s", function() { return document.body.getAttribute("data-user"); }));
    this.m_lockedHint.children("button").click(function() { this.m_sessionWatcher.openWebui(); }.bind(this));
  },

  /* the test values of $val$, $this$ and $src$, an empty one is not replaced in the script */
  m_getVars: function()
  {
    return {val: $F(this.m_fields.val), ths: $F(this.m_fields.ths), src: $F(this.m_fields.src)};
  },

  /**
   * Without the WebUI, or after a logout, the window is locked: the script can
   * be edited, copied, imported and exported, but nothing is requested from
   * the CCU, which would keep the session alive.
   **/
  m_setLocked: function(isLocked)
  {
    // a script that still waits to be sent must not run with the next session
    if (isLocked) { homematic.discardWaiting(); }
    this.m_lockedHint.toggle(isLocked);
    this.m_updateButtons();
    this.m_liveLog.setEnabled(!isLocked);
    iseScriptObjects.isEnabled = !isLocked;
    iseScriptObjects.forget();
    // after the live log is off: it would poll once more
    if (isLocked) { iseScriptCheck.cancelCheck(this.m_input); }
    this.m_layout();
  },

  /* the size of the window is kept in the browser for the next time */
  m_onWindowResize: function(event)
  {
    // the resize events of jQuery UI bubble up to the window as well
    if (event.target !== window) { return; }
    try {
      localStorage.setItem(DIALOG_SIZE_STORAGE_PREFIX + HMScriptExecutor.STORAGE_KEY,
                           window.innerWidth + "x" + window.innerHeight);
    } catch (e) {}
    this.m_layout();
  },

  m_export: function()
  {
    iseScriptFile.save(this.m_input);
    this.m_exportedGeneration = this.m_input.changeGeneration();
  },

  /* true if the script was changed since it was imported or exported */
  m_isUnsaved: function()
  {
    return iseScriptFile.isChanged(this.m_input) && (this.m_input.changeGeneration() !== this.m_exportedGeneration);
  },

  /**
   * The browser asks before an unsaved script is lost, if the window is closed
   * or loaded again without the close button. Its question cannot be changed.
   **/
  m_onBeforeUnload: function(event)
  {
    if (this.m_isClosing || !this.m_isUnsaved()) { return; }
    event.preventDefault();
    event.returnValue = "";
  },

  /**
   * Lays out the content for the size of the browser window, but at least the
   * smallest size of the script editor of a program (see iseScriptLayout).
   * The live log, if it is shown, is right of all but the header.
   **/
  m_layout: function()
  {
    var element = this.m_element;
    element.css("width", Math.max(DIALOG_EDIT_SCRIPT_MIN_WIDTH, document.documentElement.clientWidth) + "px");
    this.m_liveLogHost.css("padding-right", this.m_liveLog.layout() + "px");
    this.m_editors.layout(Math.max(DIALOG_EDIT_SCRIPT_MIN_HEIGHT, document.documentElement.clientHeight),
                          function() { return element.outerHeight(); });
  },

  /* disables the buttons while the script is busy (see iseScriptCheck.isBusy) */
  m_setBusy: function(isBusy)
  {
    this.m_isBusy = isBusy;
    this.m_updateButtons();
    if (!isBusy) { iseScriptObjects.forget(); } // the script may have changed them
    this.m_liveLog.onScriptBusy(isBusy);
  },

  /* j_scriptBusy: disabled while the script is busy, j_scriptCcu: disabled while the window is locked */
  m_updateButtons: function()
  {
    var isBusy = this.m_isBusy;
    var isLocked = this.m_sessionWatcher.isLocked();
    this.m_element.find(".j_scriptBusy, .j_scriptCcu").each(function() {
      var button = jQuery(this);
      button.toggleClass(UI.Button.DISABLED_CLASS_NAME,
        (isBusy && button.hasClass("j_scriptBusy")) || (isLocked && button.hasClass("j_scriptCcu")));
    });
  },

  /* opens the error log, not while the window is locked: it would be locked too */
  m_showErrorLog: function()
  {
    if (this.m_sessionWatcher.isLocked()) { return; }
    iseErrorLogWindow.show();
  },

  /* checks the script and, with run, executes it then */
  m_check: function(run)
  {
    var generation = this.m_input.changeGeneration();
    var vars = this.m_getVars();
    this.m_sessionWatcher.whenPresent(function() {
      if (iseScriptCheck.isBusy(this.m_input)) { return; }
      // edited while the WebUI was loaded again: not the script of the click
      if (this.m_input.changeGeneration() !== generation) { return; }
      this.m_output.setValue("");
      iseScriptCheck.check(this.m_input, this.m_output, vars, run, true);
    }.bind(this));
  },

  close: function()
  {
    var _this_ = this;
    var close = function() {
      _this_.m_isClosing = true;
      window.close();
    };
    if (!this.m_isUnsaved()) { close(); return; }
    new YesNoDialog(translateKey("dialogSafetyCheck"), translateKey("dialogScriptWindowClose"), function(answer) {
      if (answer === YesNoDialog.RESULT_YES) { close(); }
    });
  }

});

HMScriptExecutor.URL          = "/pages/scripteditor.htm";
HMScriptExecutor.WINDOW_NAME  = "webuiScriptEditor"; // with the ID of the user behind
HMScriptExecutor.WIDTH_RATIO  = 0.65; // window when opened for the first time, as part
HMScriptExecutor.HEIGHT_RATIO = 0.8;  // of the browser window of the WebUI
HMScriptExecutor.STORAGE_KEY = "scriptExecutor"; // the size of the window, "<width>x<height>"

/**
 * A size (px) last set by a divider, kept in the browser as a number. null if
 * none is kept or the value is not valid.
 **/
HMScriptExecutor.loadPixels = function(storageKey)
{
  var value = null;
  try { value = localStorage.getItem(DIALOG_SIZE_STORAGE_PREFIX + storageKey); } catch (e) {}
  // the browser storage can be changed by anyone
  return /^\d{1,5}$/.test(value || "") ? parseInt(value, 10) : null;
};

HMScriptExecutor.savePixels = function(storageKey, value)
{
  if (value === null) { return; } // the divider was not moved
  try { localStorage.setItem(DIALOG_SIZE_STORAGE_PREFIX + storageKey, String(Math.round(value))); } catch (e) {}
};

/**
 * Opens the window for testing scripts. There is one for a tab of the WebUI: if
 * it is open, it is brought to the front and its script is kept.
 **/
HMScriptExecutor.open = function()
{
  var size = HMScriptExecutor.getWindowSize();
  // an empty address does not load a window again that is already open
  var win = window.open("", HMScriptExecutor.WINDOW_NAME + userId,
    "popup=yes,resizable=yes,scrollbars=yes,width=" + size.width + ",height=" + size.height +
    ",left=" + Math.round(window.screenX + (window.outerWidth - size.width) / 2) +
    ",top=" + Math.round(window.screenY + (window.outerHeight - size.height) / 2));
  if (!win) {
    MessageBox.show(translateKey("dialogScriptExecuterTitle"), translateKey("dialogScriptWindowBlocked"));
    return;
  }
  // new, or an error page, e.g. after it was loaded again with an ended session
  var isEmpty = true;
  try {
    isEmpty = (win.location.href === "about:blank") || ((win.document.readyState === "complete") && !win.HMScriptExecutor);
  } catch (e) {}
  if (isEmpty) { win.location.href = HMScriptExecutor.URL + "?sid=" + SessionId + "&lang=" + getLang(); }
  win.focus();
};

/**
 * Size of the window (px, its content): the last one, or a part of the browser
 * window of the WebUI, but not larger than the screen.
 **/
HMScriptExecutor.getWindowSize = function()
{
  var value = null;
  try { value = localStorage.getItem(DIALOG_SIZE_STORAGE_PREFIX + HMScriptExecutor.STORAGE_KEY); } catch (e) {}
  // the browser storage can be changed by anyone
  var match = /^(\d{1,5})x(\d{1,5})$/.exec(value || "");
  var limit = function(size, minSize, maxSize) { return Math.round(Math.max(minSize, Math.min(size, maxSize))); };
  return {
    width: limit(match ? parseInt(match[1], 10) : WebUI.getWidth() * HMScriptExecutor.WIDTH_RATIO,
                 DIALOG_EDIT_SCRIPT_MIN_WIDTH, window.screen.availWidth),
    height: limit(match ? parseInt(match[2], 10) : WebUI.getHeight() * HMScriptExecutor.HEIGHT_RATIO,
                  DIALOG_EDIT_SCRIPT_MIN_HEIGHT, window.screen.availHeight)
  };
};
