/**
 * iseScriptLayout.js
 * Heights of the script and its output in the script dialogs ("Skript testen"
 * and the script editor of the program editor). The lower edge of the script is
 * a divider: dragging it sets the height of the output, which is kept in the
 * browser for each of the dialogs.
 **/

iseScriptLayout = Class.create({

  /**
   * input, output: CodeMirror 6 adapters (CCUCodeMirror6.fromTextArea)
   * storageKey:    of the height of the output, see HMScriptExecutor.loadPixels()
   **/
  initialize: function(input, output, storageKey)
  {
    this.m_input = input;
    this.m_output = output;
    this.m_storageKey = storageKey;
    this.m_editorHeight = 0; // of both editors together (px)
    // height of the output set by the divider last time, null until it is moved
    this.m_outputHeight = HMScriptExecutor.loadPixels(storageKey);
  },

  /**
   * Lays out the editors for a dialog of the given height (px): they get the
   * height left by the rest. getHeight returns the current height of the
   * dialog with both editors.
   **/
  layout: function(dialogHeight, getHeight)
  {
    var minHeight = iseScriptLayout.EDITOR_MIN_HEIGHT;
    this.m_input.setSize("100%", minHeight);
    this.m_output.setSize("100%", minHeight);
    var others = getHeight() - (2 * minHeight);
    this.m_editorHeight = Math.max(2 * minHeight, dialogHeight - others);
    this.m_setHeights(this.m_getOutputHeight(this.m_outputHeight));
  },

  /**
   * Height of the output (px) for the wanted height, or for the default
   * height if wanted is null. The output gets at most OUTPUT_MAX_RATIO of the
   * editor height, so it gets smaller with a small dialog, and the input keeps
   * at least EDITOR_MIN_HEIGHT.
   **/
  m_getOutputHeight: function(wanted)
  {
    var editorHeight = this.m_editorHeight;
    if (wanted === null) { wanted = editorHeight * iseScriptLayout.OUTPUT_HEIGHT_RATIO; }
    var maxHeight = Math.min(editorHeight * iseScriptLayout.OUTPUT_MAX_RATIO,
                             editorHeight - iseScriptLayout.EDITOR_MIN_HEIGHT);
    return Math.round(Math.max(iseScriptLayout.EDITOR_MIN_HEIGHT, Math.min(wanted, maxHeight)));
  },

  /* sizes the editors: the output in the given height, the input in the rest */
  m_setHeights: function(outputHeight)
  {
    this.m_input.setSize("100%", Math.max(0, this.m_editorHeight - outputHeight));
    this.m_output.setSize("100%", outputHeight);
  },

  /**
   * The output keeps the height set by the divider when the dialog is
   * resized, within the limits of m_getOutputHeight().
   **/
  enableDivider: function()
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
        _this_.m_setHeights(_this_.m_outputHeight);
      },
      stop: function() {
        HMScriptExecutor.savePixels(_this_.m_storageKey, _this_.m_outputHeight);
      }
    });
  }

});

iseScriptLayout.OUTPUT_HEIGHT_RATIO = 0.4; // default height of the output: part of the editor height
iseScriptLayout.OUTPUT_MAX_RATIO    = 0.5; // the output gets at most this part of the editor height
iseScriptLayout.EDITOR_MIN_HEIGHT   = 50;  // smallest height of each editor (px): about 3 lines
                                           // (".cm-line" has a line height of 14px)
// storage keys of the height of the output
iseScriptLayout.EXECUTOR_STORAGE_KEY = "scriptExecutorOutput";
iseScriptLayout.PROGRAM_STORAGE_KEY  = "editScriptOutput";
