/**
 * hmscriptexecutor.js
 **/
 
/**
 * @fileOverview HM Script Executor
 * @author F. Werner (eQ-3)
 **/
 
/**
 * @class HMScriptExecturor
 * Dialog zum Testen von HomeMatic Script.
 **/
HMScriptExecutor = Class.create({

  initialize: function()
  {
    var screenWidth  = WebUI.getWidth();
    var screenHeight = WebUI.getHeight();
    var frameWidth   = parseInt(screenWidth * HMScriptExecutor.WIDTH_RATIO);
    var frameHeight  = parseInt(screenHeight * HMScriptExecutor.HEIGHT_RATIO);
    // wide enough for the buttons also in a narrow browser window
    var minWidth     = Math.min(HMScriptExecutor.MIN_WIDTH, getDialogMaxSize().width);
    frameWidth = Math.max(frameWidth, HMScriptExecutor.getContentSize(minWidth, 0).width);
    // the size set by the grip last time, if there is one
    var savedSize    = loadDialogSize(HMScriptExecutor.STORAGE_KEY, HMScriptExecutor.MIN_WIDTH, HMScriptExecutor.MIN_HEIGHT);
    if (savedSize) {
      var savedContentSize = HMScriptExecutor.getContentSize(savedSize.width, savedSize.height);
      frameWidth  = savedContentSize.width;
      frameHeight = savedContentSize.height;
    }
    var frameX       = parseInt((screenWidth  - frameWidth)  / 2);
    var frameY       = parseInt((screenHeight - frameHeight) / 2);

    HMScriptExecutor.TITLE = translateKey("dialogScriptExecuterTitle");
    HMScriptExecutor.TEXT_RUN = translateKey("dialogScriptExecuterBtnExecute");
    HMScriptExecutor.TEXT_CLOSE = translateKey("dialogScriptExecuterBtnClose");
    
    this.m_layer = document.createElement("div");
    // The texts of the dialog are set by translateKey(). translatePage() must
    // not change the script and its output in the editors (see isNoTranslateNode).
    this.m_layer.className = "DialogLayer j_noTranslate";

    // positioned by m_layout()
    this.m_runButton = new UI.Button()
      .setText(HMScriptExecutor.TEXT_RUN)
      .setAction(this.run, this);
    this.m_closeButton = new UI.Button()
      .setText(HMScriptExecutor.TEXT_CLOSE)
      .setAction(this.close, this);
    this.m_importButton = new UI.Button()
      .setAction(function() { iseScriptFile.load(this.m_input); }, this);
    this.m_exportButton = new UI.Button()
      .setAction(function() { iseScriptFile.save(this.m_input); }, this);
    this.m_helpImage = new UI.Image()
      .setPath(HMScriptExecutor.HELP_IMAGE)
      .setWidth(HMScriptExecutor.HELP_IMAGE_SIZE)
      .setHeight(HMScriptExecutor.HELP_IMAGE_SIZE);
    this.m_helpImage.getElement().style.cursor = "pointer";
    this.m_helpImage.getElement().onclick = function() { iseScriptCheck.showHelp(false); };

    var outputLabel = new UI.Text()
      .setStyle('margin-left: 5px')
      .setHtml('<b>' + translateKey("dialogScriptExecuterLblOutput") + '</b>')
      .setClass("");

    this.m_frame = new UI.Frame(true)
      .setTitle(HMScriptExecutor.TITLE)
      .setContentSize(frameWidth, frameHeight)
      .setPosition(frameX, frameY)
      .add(new UI.Text()
        .setStyle('margin-left: 5px')
        .setHtml('<b>' + translateKey("dialogScriptExecuterLblInput") + '</b>')
        .setClass("")
      )
      .add(new UI.Textarea()
        .setID("code")
        .setName("code")
        .setText('WriteLine("'+ translateKey("dialogScriptExecuterHelloWorld") +'");')
      )
      .add(outputLabel)
      .add(new UI.Textarea()
        .setID("output")
        .setName("output")
      )
      .add(this.m_runButton)
      .add(this.m_helpImage)
      .add(this.m_importButton)
      .add(this.m_exportButton)
      .add(this.m_closeButton);
      
    this.m_layer.appendChild(this.m_frame.getElement());
    Layer.add(this.m_layer);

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
    outputLabel.getElement().appendChild(iseScriptOutput.createCopyButton(this.m_output));
    // no second execution or import while one is running
    this.m_input.onScriptBusy = this.m_setBusy.bind(this);
    // side bar with the values of the script
    this.m_liveLog = new iseScriptLiveLog(this.m_input, {
      getContentWidth: function() { return this.m_frame.getContentWidth(); }.bind(this),
      editorMinWidth: HMScriptExecutor.EDITOR_MIN_WIDTH,
      onLayout: this.m_layoutLiveLog.bind(this)
    });
    this.m_frame.m_content.appendChild(this.m_liveLog.getToggleButton());
    this.m_frame.m_content.appendChild(this.m_liveLog.getElement());
    // height of the output set by the divider last time, null until it is moved
    this.m_outputHeight = HMScriptExecutor.loadOutputHeight();
    this.m_layout(frameWidth, frameHeight);

    var _this_ = this;
    this.m_enableDivider();
    this.m_liveLog.enableDivider();
    enableDialogResize(this.m_frame.getElement(), {
      minWidth: HMScriptExecutor.MIN_WIDTH,
      minHeight: HMScriptExecutor.MIN_HEIGHT,
      storageKey: HMScriptExecutor.STORAGE_KEY,
      onResize: function(width, height) {
        var contentSize = HMScriptExecutor.getContentSize(width, height);
        _this_.m_layout(contentSize.width, contentSize.height);
      }
    });
  },

  /**
   * Lays out the dialog for a content area of the given size (px): the
   * buttons at its bottom, the close button left of the resize grip, and the
   * input and output editor in the height left by the labels and buttons. The
   * import and export button are centered in the dialog, as far as the help
   * and the close button leave room. In a narrow dialog the import and export
   * button get a short text, then the run and close button get narrower, and
   * at last the import and export button show only a letter (see
   * getButtonWidths). The live log, if it is shown, is right of the editors.
   **/
  m_layout: function(contentWidth, contentHeight)
  {
    var buttonY = contentHeight - HMScriptExecutor.BUTTON_BOTTOM;
    var widths = HMScriptExecutor.getButtonWidths(contentWidth);
    var helpX = HMScriptExecutor.BUTTON_MARGIN + widths.main + HMScriptExecutor.HELP_IMAGE_GAP;
    var closeX = contentWidth - widths.main - HMScriptExecutor.BUTTON_MARGIN - HMScriptExecutor.RESIZE_GRIP_SIZE;
    // room for the import and export button between the help and the close button
    var fileMinX = helpX + HMScriptExecutor.HELP_IMAGE_SIZE + HMScriptExecutor.HELP_IMAGE_GAP;
    var fileMaxX = closeX - HMScriptExecutor.HELP_IMAGE_GAP;
    var fileButtonWidth = widths.file;
    var fileGroupWidth = (2 * fileButtonWidth) + HMScriptExecutor.FILE_BUTTON_GAP;
    var importX = Math.max(fileMinX, Math.min(parseInt((contentWidth - fileGroupWidth) / 2), fileMaxX - fileGroupWidth));

    this.m_editorHeight = contentHeight - HMScriptExecutor.EDITOR_RESERVED_HEIGHT;
    this.m_frame.setContentSize(contentWidth, contentHeight);
    this.m_runButton.setWidth(widths.main).setPosition(HMScriptExecutor.BUTTON_MARGIN, buttonY);
    this.m_helpImage.setPosition(helpX, buttonY + (UI.Button.DEFAULT_HEIGHT - HMScriptExecutor.HELP_IMAGE_SIZE) / 2);
    this.m_importButton.setWidth(fileButtonWidth).setPosition(importX, buttonY);
    this.m_exportButton.setWidth(fileButtonWidth).setPosition(importX + fileButtonWidth + HMScriptExecutor.FILE_BUTTON_GAP, buttonY);
    this.m_setFileButtonText(this.m_importButton, "dialogScriptFileBtnImport", widths.textSuffix);
    this.m_setFileButtonText(this.m_exportButton, "dialogScriptFileBtnExport", widths.textSuffix);
    this.m_closeButton.setWidth(widths.main).setPosition(closeX, buttonY);
    this.m_layoutLiveLog();
  },

  /**
   * Lays out the editors and right of them, if it is shown, the live log,
   * which ends with the output. Its button is above the right end of the input.
   **/
  m_layoutLiveLog: function()
  {
    var width = this.m_liveLog.layout();
    var outputHost = this.m_output.view.dom.parentNode;
    this.m_editorWidth = this.m_frame.getContentWidth() - width;
    this.m_layoutEditors(this.m_getOutputHeight(this.m_outputHeight));
    this.m_liveLog.getElement().style.height = (outputHost.offsetTop + outputHost.offsetHeight) + "px";
    this.m_liveLog.getToggleButton().style.right = (width + HMScriptExecutor.BUTTON_MARGIN) + "px";
  },

  /* disables the run and the import button while the script is busy (see iseScriptCheck.isBusy) */
  m_setBusy: function(isBusy)
  {
    this.m_runButton.setEnabled(!isBusy);
    this.m_importButton.setEnabled(!isBusy);
    if (!isBusy) { iseScriptObjects.forget(); } // the script may have changed them
    this.m_liveLog.onScriptBusy(isBusy);
  },

  /* text of the import or export button: if shortened, the full text is its tooltip */
  m_setFileButtonText: function(button, key, textSuffix)
  {
    button.setText(translateKey(key + textSuffix));
    button.getElement().title = textSuffix ? translateKey(key) : "";
  },

  /**
   * Height of the output (px) for the wanted height, or for the default
   * height if wanted is null: the default is a part of the editor height, at
   * most OUTPUT_MAX_HEIGHT. The output gets at most OUTPUT_MAX_RATIO of the
   * editor height, so it gets smaller with a small dialog, and the input keeps
   * at least EDITOR_MIN_HEIGHT.
   **/
  m_getOutputHeight: function(wanted)
  {
    var editorHeight = this.m_editorHeight;
    if (wanted === null) {
      wanted = Math.min(HMScriptExecutor.OUTPUT_MAX_HEIGHT, editorHeight * HMScriptExecutor.OUTPUT_HEIGHT_RATIO);
    }
    var maxHeight = Math.min(editorHeight * HMScriptExecutor.OUTPUT_MAX_RATIO,
                             editorHeight - HMScriptExecutor.EDITOR_MIN_HEIGHT);
    return Math.round(Math.max(HMScriptExecutor.EDITOR_MIN_HEIGHT, Math.min(wanted, maxHeight)));
  },

  /* sizes the editors: the output in the given height, the input in the rest */
  m_layoutEditors: function(outputHeight)
  {
    this.m_input.setSize(this.m_editorWidth, Math.max(0, this.m_editorHeight - outputHeight));
    this.m_output.setSize(this.m_editorWidth, outputHeight);
  },

  /**
   * The lower edge of the input is a divider to the output: dragging it sets
   * the height of the output, which is kept in the browser. The output keeps
   * this height when the dialog is resized, within the limits of
   * m_getOutputHeight().
   **/
  m_enableDivider: function()
  {
    var _this_ = this;
    var inputHost = jQuery(this.m_input.view.dom).parent();
    // jQuery UI gives and limits the height of the input without its border,
    // the editors are sized with it (box-sizing: border-box)
    var borderHeight = 0;
    if (typeof jQuery.fn.resizable != "function") { return; }

    inputHost.resizable({
      handles: "s",
      // limits of the divider by the current editor height
      start: function() {
        borderHeight = inputHost.outerHeight() - inputHost.height();
        inputHost.resizable("option", {
          minHeight: _this_.m_editorHeight - _this_.m_getOutputHeight(_this_.m_editorHeight) - borderHeight,
          maxHeight: _this_.m_editorHeight - _this_.m_getOutputHeight(0) - borderHeight
        });
      },
      resize: function(event, ui) {
        _this_.m_outputHeight = _this_.m_getOutputHeight(_this_.m_editorHeight - ui.size.height - borderHeight);
        _this_.m_layoutEditors(_this_.m_outputHeight);
      },
      stop: function() {
        HMScriptExecutor.saveOutputHeight(_this_.m_outputHeight);
      }
    });
  },

  run: function()
  {
    this.m_output.setValue("");
    iseScriptCheck.check(this.m_input, this.m_output, {val: "", ths: "2459", src: ""}, true);
  },
  
  close: function()
  {
    var inputHost = jQuery(this.m_input.view.dom).parent();
    if (inputHost.hasClass("ui-resizable")) { inputHost.resizable("destroy"); }
    disableDialogResize(this.m_frame.getElement());
    this.m_liveLog.dispose();
    Layer.remove(this.m_layer);
  }
  
});

HMScriptExecutor.WIDTH_RATIO  = 0.65; // content area when opened, as part of the
HMScriptExecutor.HEIGHT_RATIO = 0.8;  // browser window
HMScriptExecutor.MIN_WIDTH    = 505;  // smallest size of the dialog (px, with border)
HMScriptExecutor.MIN_HEIGHT   = 300;  // when resized by the grip
HMScriptExecutor.EDITOR_RESERVED_HEIGHT = 70;  // height of the content area not used by the editors
HMScriptExecutor.OUTPUT_HEIGHT_RATIO    = 0.3; // default height of the output: part of the editor
HMScriptExecutor.OUTPUT_MAX_HEIGHT      = 180; // height, at most this (px)
HMScriptExecutor.OUTPUT_MAX_RATIO       = 0.5; // the output gets at most this part of the editor height
HMScriptExecutor.EDITOR_MIN_HEIGHT      = 50;  // smallest height of each editor (px): about 3 lines
                                               // (".cm-line" has a line height of 14px)
HMScriptExecutor.BUTTON_MARGIN    = 5;  // gap of the buttons to the left and right edge
HMScriptExecutor.BUTTON_BOTTOM    = 30; // top of the buttons above the bottom of the content area
HMScriptExecutor.HELP_IMAGE       = "/ise/img/help.png"; // opens the help, right of the run button
HMScriptExecutor.HELP_IMAGE_SIZE  = 18; // (px), like the help images of the other dialogs
HMScriptExecutor.HELP_IMAGE_GAP   = 10; // gap to the run button (px)
HMScriptExecutor.FILE_BUTTON_WIDTH       = 80; // import and export button, centered (px),
HMScriptExecutor.FILE_BUTTON_SHORT_WIDTH = 50; // and with the short text in a narrow dialog
HMScriptExecutor.FILE_BUTTON_LETTER_WIDTH = 25; // and with a letter only in a very narrow dialog
HMScriptExecutor.FILE_BUTTON_GAP         = 15; // gap between the import and the export button (px)
HMScriptExecutor.MAIN_BUTTON_MIN_WIDTH   = 90; // run and close button, at least (px)
HMScriptExecutor.EDITOR_MIN_WIDTH        = 200; // smallest width of the editors beside the live log (px)
// added to the translation key of the import and export text for the short
// text and the letter (dialogScriptFileBtnImportShort, ...Letter)
HMScriptExecutor.FILE_TEXT_SHORT  = "Short";
HMScriptExecutor.FILE_TEXT_LETTER = "Letter";
HMScriptExecutor.RESIZE_GRIP_SIZE = 16; // grip of enableDialogResize(), see
                                        // ".DialogResizable > .ui-resizable-se" in dialog.css
HMScriptExecutor.STORAGE_KEY = "scriptExecutor"; // the size set by the grip, see loadDialogSize()
HMScriptExecutor.OUTPUT_STORAGE_KEY = "scriptExecutorOutput"; // the height of the output set by the divider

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

/* height of the output, see loadPixels() */
HMScriptExecutor.loadOutputHeight = function()
{
  return HMScriptExecutor.loadPixels(HMScriptExecutor.OUTPUT_STORAGE_KEY);
};

HMScriptExecutor.saveOutputHeight = function(height)
{
  HMScriptExecutor.savePixels(HMScriptExecutor.OUTPUT_STORAGE_KEY, height);
};

/**
 * Size of the content area for a size of the frame including its border, as
 * the grip and loadDialogSize() give it.
 **/
HMScriptExecutor.getContentSize = function(frameWidth, frameHeight)
{
  return {
    width:  frameWidth  - (2 * UI.Frame.BORDER_SIZE),
    height: frameHeight - (3 * UI.Frame.BORDER_SIZE) - UI.Frame.TITLE_HEIGHT
  };
};

/**
 * Widths of the buttons at the bottom for a content area contentWidth wide
 * (px): {main: run and close button, file: import and export button,
 * textSuffix: added to the translation key of the import and export text}.
 * As long as there is room, the import and export button show their text,
 * then a short text, then the run and close button get narrower down to
 * MAIN_BUTTON_MIN_WIDTH, and at last the import and export button show only
 * a letter. Below that the buttons overlap.
 **/
HMScriptExecutor.getButtonWidths = function(contentWidth)
{
  // room left for the run and the close button with import and export buttons fileWidth wide
  var mainWidth = function(fileWidth) {
    return parseInt((contentWidth - (2 * HMScriptExecutor.BUTTON_MARGIN) - HMScriptExecutor.RESIZE_GRIP_SIZE
                     - (3 * HMScriptExecutor.HELP_IMAGE_GAP) - HMScriptExecutor.HELP_IMAGE_SIZE
                     - (2 * fileWidth) - HMScriptExecutor.FILE_BUTTON_GAP) / 2);
  };
  if (mainWidth(HMScriptExecutor.FILE_BUTTON_WIDTH) >= UI.Button.DEFAULT_WIDTH) {
    return {main: UI.Button.DEFAULT_WIDTH, file: HMScriptExecutor.FILE_BUTTON_WIDTH, textSuffix: ""};
  }
  if (mainWidth(HMScriptExecutor.FILE_BUTTON_SHORT_WIDTH) >= HMScriptExecutor.MAIN_BUTTON_MIN_WIDTH) {
    return {main: Math.min(UI.Button.DEFAULT_WIDTH, mainWidth(HMScriptExecutor.FILE_BUTTON_SHORT_WIDTH)),
            file: HMScriptExecutor.FILE_BUTTON_SHORT_WIDTH, textSuffix: HMScriptExecutor.FILE_TEXT_SHORT};
  }
  return {main: Math.max(HMScriptExecutor.MAIN_BUTTON_MIN_WIDTH,
                         Math.min(UI.Button.DEFAULT_WIDTH, mainWidth(HMScriptExecutor.FILE_BUTTON_LETTER_WIDTH))),
          file: HMScriptExecutor.FILE_BUTTON_LETTER_WIDTH, textSuffix: HMScriptExecutor.FILE_TEXT_LETTER};
};

