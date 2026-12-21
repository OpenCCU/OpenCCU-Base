/**
 * iseScriptFile.js
 * Import and export of a ReGa script as a text file in the script dialogs
 * ("Skript testen" and the script editor of the program editor). The browser
 * reads and writes the file, nothing is sent to the CCU.
 **/

iseScriptFile = {

  /**
   * Largest file that is imported (kB).
   **/
  MAX_SIZE_KB: 512,

  /**
   * Extension of an exported file and its name, if there is no better one.
   **/
  FILE_EXTENSION: ".hm",
  DEFAULT_NAME: "skript",

  /**
   * Added to the name of a program with more than one script, followed by the
   * number of the script.
   **/
  SCRIPT_NUMBER_PREFIX: "_Skript",

  /**
   * Not "text/plain": some browsers then change the extension to ".txt".
   **/
  MIME_TYPE: "application/octet-stream",

  /**
   * Byte order mark at the start of an exported file: without it, editors
   * like the Lister of Total Commander take a short UTF-8 text for a text in
   * a codepage and show its umlauts wrong. The import removes it again.
   **/
  UTF8_BOM: "\uFEFF",

  /**
   * How long the browser may read the exported data after the click (ms).
   **/
  REVOKE_DELAY: 10000,

  /**
   * Size of the message about a file that is not imported (px).
   **/
  MESSAGE_WIDTH: 320,
  MESSAGE_HEIGHT: 60,

  /**
   * Characters that are not possible in a file name (Windows has the most),
   * and the names Windows reserves for devices, also with an extension.
   **/
  FORBIDDEN_NAME_PATTERN: /[\x00-\x1F\x7F-\x9F\\\/:*?"<>|]/g,
  RESERVED_NAME_PATTERN: /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i,

  /**
   * Control characters that are not part of a text (all but tab, line feed,
   * form feed and carriage return): the file is a binary file.
   **/
  BINARY_PATTERN: /[\x00-\x08\x0B\x0E-\x1F\x7F-\x9F]/,

  /**
   * Name (without extension) for the export of the opened program script, set
   * by EditScript() of the program editor.
   **/
  programScriptName: "",

  /**
   * Saves the script of editor as a text file (UTF-8 with byte order mark).
   * The browser asks for the folder or uses its download folder, depending on
   * its settings. The page does not learn whether the file was saved, so a
   * changed script still counts as changed (see isChanged).
   *
   * editor: CodeMirror 6 adapter (CCUCodeMirror6.fromTextArea) of the script
   * name:   optional name of the file without extension; else the name of the
   *         last imported file or DEFAULT_NAME
   **/
  save: function(editor, name)
  {
    var url = URL.createObjectURL(new Blob([iseScriptFile.UTF8_BOM, editor.getValue()], {type: iseScriptFile.MIME_TYPE}));
    var link = document.createElement("a");
    link.href = url;
    link.download = iseScriptFile.getFileName(name || editor.m_scriptFileName);
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(function() { URL.revokeObjectURL(url); }, iseScriptFile.REVOKE_DELAY);
  },

  /**
   * Lets the user choose a file and replaces the script of editor by its
   * text. A file that is too large, empty or not a text is not imported. Asks
   * before, if the script was changed since it was opened or imported. Undo of the editor brings the replaced script back.
   **/
  load: function(editor)
  {
    // not while a check or an execution is running (see iseScriptCheck.isBusy)
    if( iseScriptCheck.isBusy(editor) ) { return; }
    var input = document.createElement("input");
    input.type = "file";
    input.onchange = function()
    {
      if( input.files.length > 0 ) { iseScriptFile.readFile(editor, input.files[0]); }
    };
    // keeps the element until a file is chosen, it is not part of the page
    editor.m_scriptFileInput = input;
    input.click();
  },

  readFile: function(editor, file)
  {
    // only the file chosen last is imported (an earlier one may be read later)
    var request = (editor.m_scriptFileRequest || 0) + 1;
    editor.m_scriptFileRequest = request;

    if( file.size > (iseScriptFile.MAX_SIZE_KB * 1024) )
    {
      iseScriptFile.showError("dialogScriptFileTooLarge");
      return;
    }
    // no check or execution while the file is read
    iseScriptCheck.setBusy(editor, true);
    var reader = new FileReader();
    // only for the file chosen last, while the dialog is open
    var isCurrent = function()
    {
      return editor.m_scriptFileRequest === request && document.body.contains(editor.view.dom);
    };
    reader.onerror = function()
    {
      if( !isCurrent() ) { return; }
      iseScriptCheck.setBusy(editor, false);
      iseScriptFile.showError("dialogScriptFileReadError");
    };
    reader.onload = function()
    {
      if( !isCurrent() ) { return; }
      iseScriptCheck.setBusy(editor, false);

      var result = iseScriptFile.decode(new Uint8Array(reader.result));
      if( result.error )
      {
        iseScriptFile.showError(result.error);
      }
      else if( iseScriptFile.isChanged(editor) )
      {
        new YesNoDialog(translateKey("dialogSafetyCheck"), translateKey("dialogScriptFileReplace"), function(answer)
        {
          if( answer === YesNoDialog.RESULT_YES ) { iseScriptFile.replaceScript(editor, result.text, file.name); }
        });
      }
      else
      {
        iseScriptFile.replaceScript(editor, result.text, file.name);
      }
    };
    reader.readAsArrayBuffer(file);
  },

  replaceScript: function(editor, text, fileName)
  {
    // the result of a check that is still running is about the old script
    iseScriptCheck.discard(editor);
    editor.setValue(text);
    editor.m_scriptFileName = fileName.replace(/\.[^.]*$/, "");
    iseScriptFile.markUnchanged(editor);
    editor.focus();
  },

  /**
   * Text of a file (Uint8Array) as {text: ...}, or {error: <translation key>}
   * if it is empty or not a text. UTF-16 is recognized by its byte order mark;
   * a text that is not valid UTF-8 is read as Windows-1252, which includes the
   * printable characters of ISO-8859-1.
   **/
  decode: function(bytes)
  {
    var text;
    var encoding = "utf-8";
    if( bytes[0] === 0xFF && bytes[1] === 0xFE ) { encoding = "utf-16le"; }
    else if( bytes[0] === 0xFE && bytes[1] === 0xFF ) { encoding = "utf-16be"; }

    try
    {
      text = new TextDecoder(encoding, {fatal: true}).decode(bytes);
    }
    catch( e )
    {
      if( encoding !== "utf-8" ) { return {error: "dialogScriptFileNoText"}; }
      text = new TextDecoder("windows-1252").decode(bytes);
    }
    if( iseScriptFile.BINARY_PATTERN.test(text) ) { return {error: "dialogScriptFileNoText"}; }
    if( text.trim() === "" ) { return {error: "dialogScriptFileEmpty"}; }
    return {text: text};
  },

  /**
   * File name with FILE_EXTENSION for name, which can be any text (e.g. the
   * name of a program).
   **/
  getFileName: function(name)
  {
    // Windows ignores dots and spaces at the end of a name
    name = String(name || "").replace(iseScriptFile.FORBIDDEN_NAME_PATTERN, "_").trim().replace(/[. ]+$/, "");
    if( name === "" ) { name = iseScriptFile.DEFAULT_NAME; }
    if( iseScriptFile.RESERVED_NAME_PATTERN.test(name) ) { name = "_" + name; }
    return name + iseScriptFile.FILE_EXTENSION;
  },

  /**
   * Name for the export of a script of the opened program: the name of the
   * program and, if it has more than one script, the number of the script,
   * counted from the top over all branches.
   *
   * nameElementId: ID of the element with the name of the program
   * sdid:          ID of the activity (SingleDestination) with the script
   **/
  getProgramScriptName: function(nameElementId, sdid)
  {
    var name = jQuery("#" + nameElementId).text().trim() || iseScriptFile.DEFAULT_NAME;
    // the activities with a script, see side.inc
    var scripts = jQuery("#prgrulecontent span[id^='side']").has("[onclick^='EditScript(']");
    if( scripts.length > 1 )
    {
      name += iseScriptFile.SCRIPT_NUMBER_PREFIX + (scripts.index(jQuery("#side" + sdid)) + 1);
    }
    return name;
  },

  markUnchanged: function(editor)
  {
    editor.m_scriptFileGeneration = editor.changeGeneration();
  },

  isChanged: function(editor)
  {
    return editor.changeGeneration() !== (editor.m_scriptFileGeneration || 0);
  },

  showError: function(key)
  {
    MessageBox.show(translateKey("dialogScriptFileBtnImport"), translateKey(key).replace("%s", iseScriptFile.MAX_SIZE_KB), "",
                    iseScriptFile.MESSAGE_WIDTH, iseScriptFile.MESSAGE_HEIGHT);
  }
};
