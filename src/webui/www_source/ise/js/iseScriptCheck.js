/**
 * iseScriptCheck.js
 * Syntax check of a ReGa script in the script dialogs ("Skript testen" and
 * the script editor of the program editor), with the reported error marked
 * in the editor.
 **/

iseScriptCheck = {

  /**
   * system.SyntaxCheck() of ReGaHss reports the first error of a script as
   * "Error <n> at row <row> col <col> near ^<text>^", row and col counted from
   * one. Has to follow ReGaHss if it ever changes this text; without a match
   * the reply is only shown in the output, as before.
   **/
  ERROR_PATTERN: /\bError\s+\d+\s+at\s+row\s+([1-9]\d*)\s+col\s+(\d+)/i,

  /**
   * After the error, the reply repeats the whole script behind this text.
   * The output shows the full reply; the tooltip of the marker ends here.
   **/
  PARSE_DUMP_PATTERN: /Parse following code failed/i,

  /**
   * Longest tooltip text of the marker, in characters, in case the reply has
   * no PARSE_DUMP_PATTERN.
   **/
  TOOLTIP_MAX_LENGTH: 300,

  /**
   * First and second unit of a surrogate pair (UTF-16), see editorColumn.
   **/
  HIGH_SURROGATE_MIN: 0xD800,
  HIGH_SURROGATE_MAX: 0xDBFF,
  LOW_SURROGATE_MIN: 0xDC00,
  LOW_SURROGATE_MAX: 0xDFFF,

  /**
   * Size of the help window of the script dialogs (px), without and with the
   * section about the placeholders.
   **/
  HELP_WIDTH: 480,
  HELP_HEIGHT: 330,
  HELP_HEIGHT_PLACEHOLDERS: 450,

  /**
   * Checks the script of editor by system.SyntaxCheck() of ReGaHss and shows
   * the result in output. With run, a script that passed the check is executed
   * then and output shows what it wrote; otherwise output shows lblNoError.
   * A reported error is marked in editor (see markError).
   *
   * editor:   CodeMirror 6 adapter (CCUCodeMirror6.fromTextArea) of the script
   * output:   adapter of the read-only output
   * vars:     values of $val$, $this$ and $src$ for the check ({val, ths, src})
   * run:      execute the script after a passed check
   * withVars: execute it with vars, which ReGa.runScriptWithVariables replaces
   *           in the script like a program does (the script editor of a program)
   * After an execution, the variables of the script ({name, value}, in the
   * order of their declaration) are passed to the function
   * editor.onScriptVariables(variables), if it has one.
   **/
  check: function(editor, output, vars, run, withVars)
  {
    // one check or execution at a time (see setBusy)
    if( iseScriptCheck.isBusy(editor) ) { return; }
    var code = editor.getValue();
    var generation = editor.changeGeneration();
    // only the reply of the last check of an editor is shown (an earlier one
    // may come later)
    var request = (editor.m_scriptCheckRequest || 0) + 1;
    editor.m_scriptCheckRequest = request;
    editor.clearError();
    iseScriptCheck.setBusy(editor, true);
    editor.m_isCheckRunning = true; // the syntax check, not the execution behind it
    // the check or execution has ended
    var done = function()
    {
      if( editor.m_scriptCheckRequest === request ) { iseScriptCheck.setBusy(editor, false); }
    };
    // a request has failed, perhaps because the session has ended
    var failed = function()
    {
      if( editor.onScriptFailed ) { editor.onScriptFailed(); }
    };

    var pb = "";
    pb += 'string action = "SyntaxCheck";';
    pb += 'string code = ^'+code.replace(/\^/g, '^#\'^\'#^')+'^;';
    pb += 'string val = "'+ReGa.escapeString(vars.val)+'";';
    pb += 'string ths = "'+ReGa.escapeString(vars.ths)+'";';
    pb += 'string src = "'+ReGa.escapeString(vars.src)+'";';
    var opt =
    {
      postBody: ReGa.encode(pb),
      onComplete: function(t)
      {
        if( editor.m_scriptCheckRequest !== request ) { return; }
        editor.m_isCheckRunning = false;
        conInfo( "iseScriptCheck: SyntaxCheck returned: ["+iseStripAll(t.responseText)+"]" );
        if( t.status < 200 || t.status >= 300 )
        {
          done();
          output.setValue(translateKey("lblError") + ": HTTP " + t.status);
          failed();
        }
        else if( iseStripAll(t.responseText).length == 0 )
        {
          if( run )
          {
            // only run the script that passed a completed syntax check
            var params = {script: code};
            if( withVars )
            {
              params = {script: code, val: vars.val, "this": vars.ths, src: vars.src};
            }
            homematic("ReGa.runScriptWithVariables", params, function(result, error)
            {
              // a later check of the editor has started meanwhile
              if( editor.m_scriptCheckRequest !== request ) { return; }
              done();
              if (error === null)
              {
                output.setValue(result.output);
                if( editor.onScriptVariables ) { editor.onScriptVariables(result.variables); }
              }
              else
              {
                output.setValue(translateKey("lblError") + ": " + Object.toJSON(error));
                failed();
              }
            });
          }
          else
          {
            done();
            output.setValue(translateKey("lblNoError"));
          }
        }
        else
        {
          done();
          output.setValue(t.responseText);
          iseScriptCheck.markError(editor, generation, t.responseText);
        }
      }
    };
    new Ajax.Request('/esp/system.htm?sid='+SessionId, opt);
  },

  /**
   * Discards a check of editor that is still running, so that its script is not
   * executed. An execution goes on, the CCU cannot stop it.
   **/
  cancelCheck: function(editor)
  {
    if( editor.m_isCheckRunning ) { iseScriptCheck.discard(editor); }
  },

  /**
   * Discards the reply of a check of editor that is still running and the
   * marked error, for a script that replaces the checked one.
   **/
  discard: function(editor)
  {
    editor.m_scriptCheckRequest = (editor.m_scriptCheckRequest || 0) + 1;
    editor.m_isCheckRunning = false;
    editor.clearError();
    iseScriptCheck.setBusy(editor, false);
  },

  /**
   * Whether a check, an execution or the read of an imported file is running
   * for editor. Meanwhile the dialog disables its buttons that would start
   * another one, so that the reply of a running execution is not discarded
   * (the script cannot be stopped on the CCU). The state belongs to the
   * editor, so a dialog opened anew is not disabled.
   **/
  isBusy: function(editor)
  {
    return editor.m_scriptBusy === true;
  },

  /**
   * Sets whether editor is busy (see isBusy) and tells the dialog of a change
   * by the function editor.onScriptBusy(isBusy), if it has one.
   **/
  setBusy: function(editor, isBusy)
  {
    if( iseScriptCheck.isBusy(editor) === isBusy ) { return; }
    editor.m_scriptBusy = isBusy;
    if( typeof editor.onScriptBusy == "function" ) { editor.onScriptBusy(isBusy); }
  },

  /**
   * Marks the error of a SyntaxCheck reply in editor and moves the cursor to
   * it. Nothing happens if the reply has no position (see ERROR_PATTERN), if
   * the row is not in the script or if the script was edited after the check
   * started (generation: changeGeneration() of editor then).
   **/
  markError: function(editor, generation, responseText)
  {
    if( editor.changeGeneration() !== generation ) { return; }
    var error = iseScriptCheck.ERROR_PATTERN.exec(responseText || "");
    if( !error ) { return; }
    var row = Number(error[1]);
    if( row > editor.lineCount() ) { return; }
    var col = Number(error[2]);
    var ch = iseScriptCheck.editorColumn(editor.getLine(row - 1), col);
    editor.showError({line: row - 1, ch: ch}, iseScriptCheck.tooltipText(responseText));
    editor.focus();
  },

  /**
   * Shows the help of the script dialogs: the keys of the editor and, with
   * placeholders (the script editor of a program), the placeholders $val$,
   * $this$ and $src$ with their test values.
   **/
  showHelp: function(placeholders)
  {
    var text = translateKey("dialogScriptHelpKeys");
    var height = iseScriptCheck.HELP_HEIGHT;
    if( placeholders )
    {
      text += translateKey("dialogScriptHelpPlaceholders");
      height = iseScriptCheck.HELP_HEIGHT_PLACEHOLDERS;
    }
    MessageBox.show(translateKey("HelpTitle"), text, "", iseScriptCheck.HELP_WIDTH, height);
  },

  /**
   * Position in the editor (UTF-16 units) of the column col (counted from one)
   * that SyntaxCheck reports for line. ReGa.encode() sends a character beyond
   * ISO-8859-1 as one "?", also an emoji, which the editor counts as two units
   * (a surrogate pair); a unit of a surrogate pair without its other unit
   * is one "?" too. At most the length of line.
   **/
  editorColumn: function(line, col)
  {
    var ch = 0;
    for( var n = 1; n < col && ch < line.length; ++n )
    {
      var code = line.charCodeAt(ch);
      var next = line.charCodeAt(ch + 1);
      var pair = code >= iseScriptCheck.HIGH_SURROGATE_MIN && code <= iseScriptCheck.HIGH_SURROGATE_MAX &&
                 next >= iseScriptCheck.LOW_SURROGATE_MIN && next <= iseScriptCheck.LOW_SURROGATE_MAX;
      ch += pair ? 2 : 1;
    }
    return ch;
  },

  /**
   * Text of a SyntaxCheck reply for the tooltip of the marker: the error
   * without the repeated script (see PARSE_DUMP_PATTERN), at most
   * TOOLTIP_MAX_LENGTH characters.
   **/
  tooltipText: function(responseText)
  {
    var text = responseText;
    var dump = iseScriptCheck.PARSE_DUMP_PATTERN.exec(text);
    if( dump ) { text = text.substring(0, dump.index); }
    text = text.trim();
    if( text.length > iseScriptCheck.TOOLTIP_MAX_LENGTH )
    {
      text = text.substring(0, iseScriptCheck.TOOLTIP_MAX_LENGTH) + "...";
    }
    return text;
  }
};
