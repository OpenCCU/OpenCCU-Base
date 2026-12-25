/**
 * iseSessionLink.js
 * Link between the WebUI and the windows it opened that work on their own
 * ("Skript testen", see HMScriptExecutor), over a BroadcastChannel of the
 * browser. Such a window uses the session of the WebUI, but must not keep it
 * alive: it works only as long as a page of the WebUI with this session is
 * open. Otherwise it is locked until the same user has logged in again, and
 * then goes on with the new session.
 *
 * Messages: {type, sid, userId}
 *   ASK      a window asks which pages of the WebUI are open
 *   PRESENT  a page of the WebUI is open: when it starts and as answer to ASK
 *   GONE     a page of the WebUI is closed or loaded again
 *   LOGOUT   the user logs out
 *   FIND     a page of the WebUI asks for an open window of its user, with a
 *            token of this page
 *   FOUND    answer of the window: the token, and isOwn if this page opened it
 **/

iseSessionLink = {

  CHANNEL: "webuiSession",

  ASK:     "ask",
  PRESENT: "present",
  GONE:    "gone",
  LOGOUT:  "logout",
  FIND:    "find",
  FOUND:   "found",

  /**
   * SessionId as ReGaHss writes it into a page.
   **/
  SID_PATTERN: /^@[0-9A-Za-z]{10}@$/,

  /**
   * An open page of the WebUI has to answer within ANSWER_TIMEOUT (ms). It may
   * take RELOAD_TIMEOUT (ms) to load a page of the WebUI again. A window asks
   * every CHECK_INTERVAL (ms), as a crashed page does not tell that it is gone.
   * An open window has to answer within FIND_TIMEOUT (ms). It must be short: the
   * browser allows a new window only shortly after the click.
   **/
  ANSWER_TIMEOUT: 3000,
  RELOAD_TIMEOUT: 15000,
  CHECK_INTERVAL: 30000,
  FIND_TIMEOUT:   100,

  /**
   * A check of a session that is not answered for this time (ms) is repeated.
   **/
  VERIFY_TIMEOUT: 40000,

  m_channel: null,   // of a page of the WebUI
  m_isGone: false,   // it is being closed
  m_token: null,     // of the running findWindow(), read by the window as well
  m_onFound: null,

  /* opens the channel, null if the browser has none */
  open: function(onMessage)
  {
    var channel = null;
    try {
      channel = new BroadcastChannel(iseSessionLink.CHANNEL);
      channel.onmessage = function(event) {
        // other pages of the CCU, e.g. of an addon, can write to the channel too
        var message = event.data;
        if (message && (typeof message === "object")) { onMessage(message); }
      };
    } catch (e) {}
    return channel;
  },

  /* a page of the WebUI is open from now on, until it is closed or the user logs out */
  startWebui: function()
  {
    if (iseSessionLink.m_channel) { return; }
    iseSessionLink.m_channel = iseSessionLink.open(function(message) {
      if ((message.type === iseSessionLink.ASK) && !iseSessionLink.m_isGone) { iseSessionLink.m_send(iseSessionLink.PRESENT); }
      else if ((message.type === iseSessionLink.FOUND) && iseSessionLink.m_token && (message.token === iseSessionLink.m_token)) {
        iseSessionLink.m_onFound({isOwn: message.isOwn === true});
      }
    });
    window.addEventListener("pagehide", function() {
      iseSessionLink.m_isGone = true;
      iseSessionLink.m_send(iseSessionLink.GONE);
    });
    // shown again from the cache of the browser
    window.addEventListener("pageshow", function(event) {
      if (!event.persisted) { return; }
      iseSessionLink.m_isGone = false;
      iseSessionLink.m_send(iseSessionLink.PRESENT);
    });
    iseSessionLink.m_send(iseSessionLink.PRESENT);
  },

  /* the user logs out: this page does not answer any more */
  stopWebui: function()
  {
    iseSessionLink.m_send(iseSessionLink.LOGOUT);
    if (iseSessionLink.m_channel) { iseSessionLink.m_channel.close(); }
    iseSessionLink.m_channel = null;
  },

  /**
   * Looks for an open window of this user, also one that another page of the
   * WebUI has opened. Calls callback with {isOwn}, or null if there is none.
   * A call while another one is running is ignored.
   **/
  findWindow: function(callback)
  {
    if (iseSessionLink.m_token) { return; }
    if (!iseSessionLink.m_channel) { callback(null); return; }
    var done = function(found) {
      window.clearTimeout(timer);
      iseSessionLink.m_token = null;
      callback(found);
    };
    var timer = window.setTimeout(function() { done(null); }, iseSessionLink.FIND_TIMEOUT);
    iseSessionLink.m_onFound = done;
    iseSessionLink.m_token = String(Math.random());
    iseSessionLink.m_channel.postMessage({type: iseSessionLink.FIND, userId: userId, token: iseSessionLink.m_token});
  },

  m_send: function(type)
  {
    if (!iseSessionLink.m_channel) { return; }
    iseSessionLink.m_channel.postMessage({type: type, sid: SessionId, userId: userId});
  }

};

/**
 * The side of the window that was opened by the WebUI.
 **/
iseSessionLink.Watcher = Class.create({

  /**
   * onChange: function(isLocked), called when the window is locked or unlocked.
   **/
  initialize: function(onChange)
  {
    this.m_onChange = onChange;
    this.m_isLocked = false;
    this.m_waiting = [];       // requests of m_checkWebui(): {callback, timer}
    this.m_reloadEnd = 0;      // until then a page of the WebUI may be loaded again
    this.m_verifying = null;   // session whose user is asked for, and since when
    this.m_channel = iseSessionLink.open(this.m_onMessage.bind(this));

    this.m_check();
    window.setInterval(this.m_check.bind(this), iseSessionLink.CHECK_INTERVAL);
  },

  isLocked: function()
  {
    return this.m_isLocked;
  },

  /* calls callback if a page of the WebUI with the session is open, else locks the window */
  whenPresent: function(callback)
  {
    var _this_ = this;
    if (this.m_isLocked) { return; }
    var request = {callback: callback};
    var timeout = Math.max(iseSessionLink.ANSWER_TIMEOUT, this.m_reloadEnd - new Date().getTime());
    request.timer = window.setTimeout(function() { _this_.m_lock(); }, timeout);
    this.m_waiting.push(request);
    this.m_ask();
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

  /* asks while the window is locked too, in case a message was missed */
  m_check: function()
  {
    if (this.m_isLocked) { this.m_ask(); }
    else { this.whenPresent(function() {}); }
  },

  m_ask: function()
  {
    if (this.m_channel) { this.m_channel.postMessage({type: iseSessionLink.ASK}); }
  },

  m_onMessage: function(message)
  {
    var isOwn = (message.sid === SessionId);
    switch (message.type) {
      case iseSessionLink.PRESENT:
        if (this.m_isLocked) { this.m_tryUnlock(message); }
        else if (isOwn) { this.m_answered(); }
        break;
      case iseSessionLink.GONE:
        if (!isOwn || this.m_isLocked) { return; }
        this.m_reloadEnd = new Date().getTime() + iseSessionLink.RELOAD_TIMEOUT;
        this.whenPresent(function() {});
        break;
      case iseSessionLink.LOGOUT:
        if (isOwn) { this.m_lock(); }
        break;
      case iseSessionLink.FIND:
        // the window of another user stays locked, it is of no use for this one
        if (message.userId === userId) {
          this.m_channel.postMessage({type: iseSessionLink.FOUND, token: message.token, isOwn: this.m_isOpenedBy(message.token)});
        }
        break;
    }
  },

  /* true if the page of the WebUI with this token is the one that opened the window */
  m_isOpenedBy: function(token)
  {
    // fails if there is another page in its tab now
    try { return window.opener.iseSessionLink.m_token === token; } catch (e) { return false; }
  },

  m_answered: function()
  {
    this.m_reloadEnd = 0;
    this.m_takeWaiting().forEach(function(request) { request.callback(); });
  },

  m_takeWaiting: function()
  {
    var waiting = this.m_waiting;
    this.m_waiting = [];
    waiting.forEach(function(request) { window.clearTimeout(request.timer); });
    return waiting;
  },

  m_lock: function()
  {
    if (this.m_isLocked) { return; }
    this.m_takeWaiting();
    this.m_reloadEnd = 0;
    this.m_isLocked = true;
    this.m_onChange(true);
    // the user may have logged in on another page of the WebUI already
    this.m_ask();
  },

  /* goes on with the session of a page of the WebUI, if it is one of the same user */
  m_tryUnlock: function(message)
  {
    var _this_ = this;
    var sid = message.sid;
    if ((typeof sid !== "string") || !iseSessionLink.SID_PATTERN.test(sid)) { return; }
    // spares the request, the CCU is asked in any case
    if (message.userId !== userId) { return; }
    var now = new Date().getTime();
    if (this.m_verifying && (this.m_verifying.sid === sid) &&
        (now - this.m_verifying.time < iseSessionLink.VERIFY_TIMEOUT)) { return; }

    var verifying = this.m_verifying = {sid: sid, time: now};
    this.m_verify(sid, function(isValid) {
      if (_this_.m_verifying !== verifying) { return; }
      _this_.m_verifying = null;
      if (!isValid || !_this_.m_isLocked) { return; }
      SessionId = sid;
      // the window can be loaded again with this session
      try { history.replaceState(null, "", location.pathname + "?sid=" + sid + "&lang=" + getLang()); } catch (e) {}
      _this_.m_isLocked = false;
      _this_.m_onChange(false);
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
