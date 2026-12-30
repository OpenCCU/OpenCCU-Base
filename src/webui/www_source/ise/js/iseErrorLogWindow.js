/**
 * iseErrorLogWindow.js
 * Opens the window with the logs of the CCU ("Fehlerprotokoll",
 * /pages/errorlog.htm): from the control panel and the script editors.
 **/

iseErrorLogWindow = {

  URL: "/pages/errorlog.htm",
  NAME: "webuiErrorLog", // with the ID of the user behind
  FEATURES: "popup=yes,resizable=yes,scrollbars=yes,width=1200,height=800",

  /**
   * Opens the window or brings the open one to the front. To be called on the
   * page that was clicked: Firefox blocks a window opened by another page, and
   * does not bring it to the front. The window finds the WebUI also when it was
   * opened by the window of a script editor, see iseSessionLink.
   **/
  show: function()
  {
    // an empty address does not load a window again that is already open
    var win = window.open("", iseErrorLogWindow.NAME + userId, iseErrorLogWindow.FEATURES);
    if (!win) {
      MessageBox.show(translateKey("errorLogTitle"), translateKey("errorLogBlocked"));
      return;
    }
    // new, or an error page, e.g. after it was loaded again with an ended session
    var isEmpty = true;
    try {
      isEmpty = (win.location.href === "about:blank") || ((win.document.readyState === "complete") && !win.iseErrorLog);
    } catch (e) {}
    if (isEmpty) { win.location.href = iseErrorLogWindow.URL + "?sid=" + SessionId + "&lang=" + getLang(); }
    win.focus();
  }

};
