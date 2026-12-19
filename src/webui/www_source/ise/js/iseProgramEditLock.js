/**
 * Editor lock: only one program editor at a time on the CCU, also across tabs, browsers and
 * sessions (OpenCCU/OpenCCU#4863). Saving a program deletes the editor copies of all programs,
 * so every other open editor would lose its changes. The CCU keeps the lock in the metadata of
 * the program list (esp/programs.fn: SetProgram, NewProgram, RestoreProgram, CopyToNewProgram).
 * It names the browser tab by a token kept in the sessionStorage of the tab, so a reload of the
 * page keeps it.
 * The program list and the program page of "Status und Bedienung" open the editor with
 * iseProgramEditLock.edit() and iseProgramEditLock.newProgram(). isePrograms.Restore() and
 * isePrograms.CopyToNewProgram() send the token with the save and pass the answer to
 * iseProgramEditLock.saveRefused().
 **/
(function (win) {
  'use strict';
  if (win.iseProgramEditLock) { return; }
  var editLock = win.iseProgramEditLock = {};
  // Key of the token of this tab in the sessionStorage.
  var TOKEN_KEY = 'iseProgramEditToken';
  // Random bytes of a token, written as hex digits. A stored token must look like this.
  var TOKEN_BYTES = 8;
  var TOKEN_PATTERN = /^[0-9a-f]{16}$/;
  // Answer of SetProgram()/NewProgram() while another tab holds the editor: "locked|<time>|<name>".
  var ANSWER_LOCKED = 'locked|';
  var ANSWER_SEPARATOR = '|';
  // Answers of RestoreProgram()/CopyToNewProgram(): another tab took the editor over, or the
  // editor copy no longer exists. Nothing was saved in both cases.
  var ANSWER_LOCK_LOST = 'lockLost';
  var ANSWER_COPY_LOST = 'copyLost';

  var tokenOfTab = '';
  // A request of newProgram() is running (TWIST-573: one new program per click).
  var newProgramPending = false;

  // Translated text.
  function tr(key) { return win.translateKey(key); }
  // URL of the program functions of the CCU.
  function requestUrl() { return '/esp/programs.htm?sid=' + win.SessionId; }

  // Creates a new token of hex digits.
  function newToken() {
    var bytes = [];
    var i;
    try {
      var random = new win.Uint8Array(TOKEN_BYTES);
      win.crypto.getRandomValues(random);
      for (i = 0; i < TOKEN_BYTES; i++) { bytes.push(random[i]); }
    } catch (e) {
      bytes = [];
      for (i = 0; i < TOKEN_BYTES; i++) { bytes.push(Math.floor(Math.random() * 256)); }
    }
    return bytes.map(function (b) { return (b < 16 ? '0' : '') + b.toString(16); }).join('');
  }

  // Token of this browser tab. Without sessionStorage it lasts until the page is loaded again.
  editLock.token = function () {
    if (tokenOfTab) { return tokenOfTab; }
    var stored = null;
    try { stored = win.sessionStorage.getItem(TOKEN_KEY); } catch (e) { stored = null; }
    if (stored && TOKEN_PATTERN.test(stored)) {
      tokenOfTab = stored;
    } else {
      tokenOfTab = newToken();
      try { win.sessionStorage.setItem(TOKEN_KEY, tokenOfTab); } catch (e) { /* kept for this page only */ }
    }
    return tokenOfTab;
  };

  // Asks whether to take over the editor of another tab (answer "locked|<time>|<name>").
  function askTakeOver(answer, takeOver) {
    var rest = answer.slice(ANSWER_LOCKED.length);
    var cut = rest.indexOf(ANSWER_SEPARATOR);
    var since = (cut < 0) ? rest : rest.slice(0, cut);
    var name = (cut < 0) ? '' : rest.slice(cut + ANSWER_SEPARATOR.length);
    var text = tr('programEditLocked')
      .replace(/%s/, function () { return since; })
      .replace(/%s/, function () { return name; });
    // YesNoDialog shows the text as text, the name needs no escaping.
    new win.YesNoDialog(tr('dialogSafetyCheck'), text, function (result) {
      if (result == win.YesNoDialog.RESULT_YES) { takeOver(); }
    });
  }

  // Shows a message in the same dialog as the question above, with a single OK button.
  function showMessage(key, onOk) {
    var dlg = new win.YesNoDialog(tr('dialogHint'), tr(key), function () {
      if (onOk) { onOk(); }
    });
    dlg.btnNoHide();
    dlg.btnTextYes(tr('btnOk'));
  }

  // Sends action (SetProgram, NewProgram) with the token and opens the editor when it is free.
  function openEditor(pb, force, takeOver, done) {
    pb += 'string token = "' + editLock.token() + '";';
    if (force) { pb += 'string force = "true";'; }
    var opt = {
      postBody: pb,
      onComplete: function (t) {
        var answer = String(t.responseText);
        if (win.dbg) { win.alert(answer); }
        if (done) { done(); }
        if (answer === 'true') {
          win.loadPrograms();
        } else if (answer.indexOf(ANSWER_LOCKED) === 0) {
          askTakeOver(answer, takeOver);
        }
      }
    };
    new win.Ajax.Request(requestUrl(), opt);
  }

  // Opens the program id in the editor. While another tab has an editor open, it is opened only
  // after the user agreed to take the editor over; that tab can no longer save then.
  editLock.edit = function (id, force) {
    openEditor('string action = "SetProgram";string id = "' + id + '";', force,
      function () { editLock.edit(id, true); });
  };

  // Creates a new program and opens it in the editor, like edit().
  editLock.newProgram = function (force) {
    if (newProgramPending) { return; }
    newProgramPending = true;
    openEditor('string action = "NewProgram";', force,
      function () { editLock.newProgram(true); },
      function () { newProgramPending = false; });
  };

  // Answers true when RestoreProgram() or CopyToNewProgram() did not save and tells the user.
  // "lockLost": another tab took the editor over, the editor stays open and can only be left
  // (an editor of a new program edited in place is left, see below).
  // "copyLost": the editor copy no longer exists, leave() is called after the message.
  // inPlace: the editor edits a new program in place (no editor copy). Its changes are made to the
  // program itself, which the other tab may have opened and saved, so that editor is left after the
  // message instead of staying open.
  editLock.saveRefused = function (answer, leave, inPlace) {
    answer = String(answer).trim();
    if (answer === ANSWER_LOCK_LOST) {
      if (inPlace) {
        showMessage('programEditLockLost', leave);
        return true;
      }
      // The editor stays open: sorting is no longer locked for the saving.
      if (win.iseProgramSort && win.iseProgramSort.saveAborted) { win.iseProgramSort.saveAborted(); }
      showMessage('programEditLockLost');
      return true;
    }
    if (answer === ANSWER_COPY_LOST) {
      showMessage('programEditCopyLost', leave);
      return true;
    }
    return false;
  };

  // Answers true when Back (DeleteProgram()) deleted nothing because another tab took the editor
  // over ("lockLost"): the program, or the editor copy of that tab, is kept. leave() is called after
  // the message.
  editLock.backRefused = function (answer, leave) {
    if (String(answer).trim() === ANSWER_LOCK_LOST) {
      showMessage('programEditBackKept', leave);
      return true;
    }
    return false;
  };
})(window);
