/**
 * iseSessionLink.js
 * Link between the WebUI and the windows it opened that work on their own
 * ("Skript testen", see HMScriptExecutor, and the error log, see
 * iseErrorLogWindow). Such a window uses the session of
 * the WebUI, but must not keep it alive: it works only as long as the page of
 * the WebUI that opened it is open with this session. Otherwise it is locked
 * until the same user has logged in again, and then goes on with the new session.
 *
 * The window looks at the page of the WebUI itself: at the one that opened it
 * (window.opener), and at the one opened by openWebui(). It does not know other
 * tabs of the WebUI. If it was opened by another window of this kind, it looks at
 * the page of the WebUI that window belongs to. Looking at a page requests
 * nothing from the CCU.
 **/

iseSessionLink = {

  /**
   * SessionId as ReGaHss writes it into a page.
   **/
  SID_PATTERN: /^@[0-9A-Za-z]{10}@$/,

  /**
   * A window looks at the pages of the WebUI every CHECK_INTERVAL (ms). It may
   * take RELOAD_TIMEOUT (ms) to load a page of the WebUI again.
   **/
  CHECK_INTERVAL: 2000,
  RELOAD_TIMEOUT: 15000,

  /**
   * The user of the same session is asked for again after this time (ms), if
   * the session was not valid or the request was not answered.
   **/
  VERIFY_TIMEOUT: 40000,

  /* of a page of the WebUI: null until it is started, false after a logout */
  m_isOpen: null,

  /* in a window that was opened by the WebUI: its Watcher, else null */
  m_watcher: null,

  /* true in a page of the WebUI that is open and logged in, read by the window */
  isWebuiOpen: function()
  {
    return iseSessionLink.m_isOpen === true;
  },

  /* true in a page of the WebUI that is loaded, but not started yet, read by the window */
  isWebuiStarting: function()
  {
    return iseSessionLink.m_isOpen === null;
  },

  /* the page of the WebUI is open from now on */
  startWebui: function()
  {
    iseSessionLink.m_isOpen = true;
  },

  /* the user logs out */
  stopWebui: function()
  {
    iseSessionLink.m_isOpen = false;
  }

};

/**
 * The side of the window that was opened by the WebUI.
 **/
iseSessionLink.Watcher = Class.create({

  /**
   * onChange: function(isLocked), called when the window is locked or unlocked,
   * never by the constructor.
   **/
  initialize: function(onChange)
  {
    this.m_onChange = onChange;
    this.m_isLocked = false;
    this.m_waiting = [];       // callbacks of whenPresent() while the WebUI is loaded again
    this.m_loadingSince = null;
    this.m_verified = {};      // time when the user of a session was asked for, see m_tryUnlock()
    this.m_webui = null;       // page of the WebUI opened by this window
    this.m_openerWebui = null; // page of the WebUI of the window that opened this one, see m_getOpener()
    iseSessionLink.m_watcher = this;
    this.m_getOpener(); // known from now on, also when the window that opened this one is closed

    window.setInterval(this.m_check.bind(this), iseSessionLink.CHECK_INTERVAL);
  },

  isLocked: function()
  {
    return this.m_isLocked;
  },

  /**
   * Calls callback if the WebUI is open with the session of this window, else
   * locks the window. While the WebUI is loaded again, this waits for it.
   **/
  whenPresent: function(callback)
  {
    if (this.m_isLocked) { return; }
    this.m_waiting.push(callback);
    this.m_check();
  },

  /* locks the window if the session has ended, e.g. after a failed request */
  checkSession: function()
  {
    var _this_ = this;
    if (this.m_isLocked) { return; }
    var sid = SessionId;
    this.m_verify(sid, function(isValid) {
      if (!isValid && (sid === SessionId)) { _this_.m_lock(); }
    });
  },

  /* opens the WebUI, e.g. for the login, or shows the one that was opened before */
  openWebui: function()
  {
    if (this.m_webui && !this.m_webui.closed) { this.m_webui.focus(); }
    else { this.m_webui = window.open("/", "_blank"); }
  },

  /**
   * The tab of the WebUI this window belongs to: the one that is open with its
   * session, else one that is not closed, e.g. while it is loaded again. null if
   * there is none. Whether its session is valid has to be checked by the caller.
   **/
  getWebuiTab: function()
  {
    var webui = this.m_getWebui();
    var index = webui.sessions.indexOf(SessionId);
    if (index >= 0) { return webui.tabs[index]; }
    return [this.m_webui, this.m_getOpener()].find(function(page) { return page && !page.closed; }) || null;
  },

  /* looks at the pages of the WebUI, and locks or unlocks the window */
  m_check: function()
  {
    if (this.m_isLocked) { this.m_tryUnlock(); return; }

    var webui = this.m_getWebui();
    if (webui.sessions.indexOf(SessionId) >= 0) {
      this.m_loadingSince = null;
      var waiting = this.m_waiting;
      this.m_waiting = [];
      waiting.forEach(function(callback) { callback(); });
      return;
    }
    if (webui.isLoading) {
      var now = new Date().getTime();
      if (this.m_loadingSince === null) { this.m_loadingSince = now; }
      if (now - this.m_loadingSince < iseSessionLink.RELOAD_TIMEOUT) { return; }
    }
    this.m_lock();
  },

  /**
   * The page of the WebUI that opened this window, or the one of the window
   * that did. The last one known is kept when that window is closed, until
   * this window is opened by another page of the WebUI.
   **/
  m_getOpener: function()
  {
    var page = window.opener;
    // fails if a page of another address is in its tab now
    try {
      var watcher = (page && !page.closed && page.iseSessionLink) ? page.iseSessionLink.m_watcher : null;
      if (watcher) {
        this.m_openerWebui = watcher.getWebuiTab() || this.m_openerWebui;
        return this.m_openerWebui;
      }
      if (page && !page.closed && page.iseSessionLink && page.iseSessionLink.isWebuiOpen()) { this.m_openerWebui = null; }
    } catch (e) {}
    return this.m_openerWebui || page;
  },

  /**
   * State of the pages of the WebUI this window knows: the sessions of the ones
   * that are open with the user of this window with their tabs, and whether one
   * is being loaded.
   **/
  m_getWebui: function()
  {
    var webui = {sessions: [], tabs: [], isLoading: false};
    [this.m_webui, this.m_getOpener()].forEach(function(page) {
      // fails if a page of another address is in its tab now
      try {
        if (!page || page.closed) { return; }
        var link = page.iseSessionLink; // the pages for login and logout have none
        if (link && link.isWebuiOpen()) {
          var sid = String(page.SessionId);
          if ((page.userId === userId) && iseSessionLink.SID_PATTERN.test(sid)) {
            webui.sessions.push(sid);
            webui.tabs.push(page);
          }
        }
        else if (link ? link.isWebuiStarting() : (page.document.readyState !== "complete")) { webui.isLoading = true; }
      } catch (e) {}
    });
    return webui;
  },

  m_lock: function()
  {
    if (this.m_isLocked) { return; }
    this.m_waiting = [];
    this.m_loadingSince = null;
    this.m_isLocked = true;
    this.m_onChange(true);
    // the user may have logged in again already
    this.m_tryUnlock();
  },

  /* goes on with the session of a page of the WebUI, if it is one of the same user */
  m_tryUnlock: function()
  {
    var _this_ = this;
    var now = new Date().getTime();
    this.m_getWebui().sessions.forEach(function(sid) {
      if (now - _this_.m_verified[sid] < iseSessionLink.VERIFY_TIMEOUT) { return; }
      _this_.m_verified[sid] = now;
      _this_.m_verify(sid, function(isValid) {
        if (!isValid) { return; }
        delete _this_.m_verified[sid];
        // the user may have logged out or closed the WebUI meanwhile
        if (!_this_.m_isLocked || (_this_.m_getWebui().sessions.indexOf(sid) < 0)) { return; }
        SessionId = sid;
        // the window can be loaded again with this session
        try { history.replaceState(null, "", location.pathname + "?sid=" + sid + "&lang=" + getLang()); } catch (e) {}
        _this_.m_isLocked = false;
        _this_.m_onChange(false);
      });
    });
  },

  /* calls callback with true if the session is valid and one of the user of this window */
  m_verify: function(sid, callback)
  {
    var id = sid.replace(/@/g, "");
    var script = 'Write(system.GetSessionVarStr("' + id + '"));';
    // not by homematic(): it uses the session of the window
    jsonrpc(homematic.URL, "ReGa.runScript", {script: script, "_session_id_": id}, function(response) {
      // "<ID of the user>;<level>;<name>;..."
      callback((response.error === null) && (String(response.result).split(";")[0] === String(userId)));
    });
  }

});
