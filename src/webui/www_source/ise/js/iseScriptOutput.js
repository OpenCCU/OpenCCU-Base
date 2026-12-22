/**
 * iseScriptOutput.js
 * Copy button for the output of the script dialogs ("Skript testen" and the
 * script editor of the program editor).
 **/

iseScriptOutput = {

  /**
   * Time the copy button shows its confirmation (ms).
   **/
  FEEDBACK_MS: 2000,

  /**
   * Button that copies the text of output, the CodeMirror 6 adapter
   * (CCUCodeMirror6.fromTextArea) of the read-only output.
   **/
  createCopyButton: function(output)
  {
    var button = document.createElement("button");
    var timer = null;
    button.type = "button";
    button.className = "scriptSmallButton scriptCopyButton j_noTranslate";
    button.textContent = translateKey("dialogScriptOutputCopy");
    button.onclick = function()
    {
      if (!iseScriptOutput.copyText(output.getValue())) { return; }
      // the copying took the focus from the button
      button.focus();
      window.clearTimeout(timer);
      button.textContent = translateKey("dialogHelpCopySystemInfoDone");
      timer = window.setTimeout(function() {
        button.textContent = translateKey("dialogScriptOutputCopy");
      }, iseScriptOutput.FEEDBACK_MS);
    };
    return button;
  },

  /**
   * Copies text to the clipboard and returns whether it worked, false for an
   * empty text. navigator.clipboard needs HTTPS, the CCU mostly runs on HTTP,
   * hence execCommand.
   **/
  copyText: function(text)
  {
    if (text === "") { return false; }
    var isCopied = false;
    var area = document.createElement("textarea");
    area.className = "scriptCopyArea";
    area.readOnly = true;
    area.value = text;
    document.body.appendChild(area);
    area.select();
    try { isCopied = document.execCommand("copy"); } catch (e) {}
    document.body.removeChild(area);
    return isCopied;
  }
};
