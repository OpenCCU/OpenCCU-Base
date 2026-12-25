/**
 * homematic.js
 **/
  
/**
 * Stellt eine Anfrage an die HomeMatic Zentrale
 * Der Parameter callback ist optional. Wird er weggelassen, so ist die Anfrage synchron.
 **/
homematic = function(method, params, callback)
{
  var _params_ = params;
  if (!_params_) { _params_ = { }; }
  
  if (typeof(callback) == "undefined")
  {
    // requests of homematic.send() that still wait have to arrive first
    if (homematic.m_sendQueue.length > 0) { homematic.m_sendFlush(); }
    
    if (homematic.m_preloadedCount > 0)
    {
      var key = homematic.m_getKey(method, _params_);
      if (homematic.m_preloaded.hasOwnProperty(key))
      {
        var result = homematic.m_preloaded[key];
        
        // each caller gets its own copy, like from a request: one that
        // changes a list or an object must not change it for the others
        if ((null !== result) && (typeof(result) == "object")) { result = Object.toJSON(result).evalJSON(); }
        return result;
      }
    }
  }
  else if (homematic.m_sendActive || (homematic.m_sendQueue.length > 0))
  {
    // keeps the order with the requests of homematic.send()
    homematic.send(method, _params_, callback);
    homematic.m_sendQueue[homematic.m_sendQueue.length - 1].wait = true;
    return true;
  }
  
  _params_["_session_id_"] = getSessionId();
  
  if (typeof(callback) != "undefined") 
  {
    var _callback_ = callback;
    return jsonrpc(homematic.URL, method, _params_, function(response) {
      _callback_(homematic._checkResponse(response), response.error);
    });
  }
  else
  {
    return homematic._checkResponse(jsonrpc(homematic.URL, method, _params_));
  }
};

/**
 * URL zur HomeMatic JSON API
 **/
homematic.URL = "/api/homematic.cgi";

/**
 * Results of homematic.preload(), by method and parameters.
 **/
homematic.m_preloaded = { };
homematic.m_preloadedCount = 0;
homematic.m_preloadGeneration = 0;

/**
 * Returns the key of a request in homematic.m_preloaded.
 **/
homematic.m_getKey = function(method, params)
{
  var _params_ = { };
  
  if (params)
  {
    for (var name in params)
    {
      if (params.hasOwnProperty(name) && (name != "_session_id_")) { _params_[name] = params[name]; }
    }
  }
  
  return method + " " + Object.toJSON(_params_);
};

/**
 * Sends requests asynchronously and keeps their results: until
 * homematic.forgetPreloaded() a synchronous request with the same method and
 * parameters, i.e. a call of homematic without a callback, returns the
 * kept result instead of blocking the page. Only for requests that read.
 * The result of a failed request is not kept.
 *
 * calls:    list of requests, each [method, params]
 * callback: called when all requests are answered
 **/
homematic.preload = function(calls, callback)
{
  var pending = calls.length;
  // the results of an earlier preload are no longer wanted: its answers
  // that are still on their way are not kept either
  var generation = ++homematic.m_preloadGeneration;
  
  homematic.m_preloaded = { };
  homematic.m_preloadedCount = 0;
  var done = function()
  {
    pending--;
    if ((0 === pending) && callback) { callback(); }
  };
  
  if (0 === pending)
  {
    if (callback) { callback(); }
    return;
  }
  
  for (var i = 0, len = calls.length; i < len; i++)
  {
    (function(method, params) {
      var key = homematic.m_getKey(method, params);
      
      homematic(method, params, function(result, error) {
        if ((null === error) && (generation === homematic.m_preloadGeneration) && !homematic.m_preloaded.hasOwnProperty(key))
        {
          homematic.m_preloaded[key] = result;
          homematic.m_preloadedCount++;
        }
        done();
      });
    })(calls[i][0], calls[i][1]);
  }
};

/**
 * Discards the results of homematic.preload().
 **/
homematic.forgetPreloaded = function()
{
  homematic.m_preloadGeneration++;
  homematic.m_preloaded = { };
  homematic.m_preloadedCount = 0;
};

/**
 * Requests of homematic.send() that are not sent yet, in their order.
 **/
homematic.m_sendQueue = [ ];
homematic.m_sendActive = false;
homematic.m_sendScheduled = false;
// requests with a callback that a synchronous request sent out of turn
homematic.m_sendPending = 0;
// number of requests that were not answered in time so far
homematic.m_sendTimeouts = 0;

/**
 * Time in milliseconds after which the next request is sent although the
 * one before is not answered.
 **/
homematic.SEND_TIMEOUT = 30000;

/**
 * Sends a request without blocking the page, for requests whose result
 * the caller does not need at once, i.e. requests that write. The
 * requests arrive in the order of the calls: one is sent when the one
 * before is answered. A request with a callback that is made in the
 * meantime waits its turn too, and a synchronous request sends the
 * waiting ones first, those with a callback asynchronously at their
 * place. It cannot wait for a request that is already on
 * its way, though, and requests that do not go through this file, like
 * the reload of a page, do not wait at all: a request whose effect has to
 * be there for what follows needs the callback. When the page is left,
 * the requests that still wait are sent at once.
 *
 * callback: optional, called with the result and the error
 **/
homematic.send = function(method, params, callback)
{
  var _params_ = { };
  
  // the parameters as they are now, the caller may change them afterwards
  if (params) { _params_ = Object.toJSON(params).evalJSON(); }
  
  homematic.m_sendQueue.push({method: method, params: _params_, callback: callback});
  
  if (!homematic.m_sendActive && !homematic.m_sendScheduled)
  {
    // Starts when the running script is done: a synchronous request that
    // follows in the same script then finds all its predecessors waiting.
    homematic.m_sendScheduled = true;
    homematic.m_defer(function() {
      homematic.m_sendScheduled = false;
      homematic.m_sendNext();
    });
  }
};

/**
 * Calls a function when the requests of homematic.send() made so far are
 * answered, e.g. to load a page that reads what they wrote. It is called
 * with false when one of them was not answered in time: the function is
 * then called all the same, but what it reads may be the old state.
 **/
homematic.whenSent = function(callback)
{
  if (!homematic.m_sendActive && (0 === homematic.m_sendPending) && (0 === homematic.m_sendQueue.length)) { callback(true); return; }
  
  homematic.m_sendQueue.push({method: null, params: { }, callback: callback, timeouts: homematic.m_sendTimeouts});
};

/**
 * Calls a function after the running script.
 **/
homematic.m_defer = function(callback)
{
  if (typeof(Promise) == "function") { Promise.resolve().then(callback); }
  else { window.setTimeout(callback, 0); }
};

/**
 * Passes the answer of a request of homematic.send() on.
 **/
homematic.m_sendDone = function(request, response)
{
  if ((null !== response.error) && (typeof(console) != "undefined"))
  {
    console.warn("homematic.send: " + request.method + " failed", response.error);
  }
  
  if (typeof(request.callback) == "function")
  {
    request.callback(homematic._checkResponse(response), response.error);
  }
};

/**
 * Sends the next waiting request of homematic.send().
 **/
homematic.m_sendNext = function()
{
  if (homematic.m_sendActive || (0 === homematic.m_sendQueue.length)) { return; }
  
  // a function of homematic.whenSent() also waits for the requests that a
  // synchronous request sent on their way
  if ((null === homematic.m_sendQueue[0].method) && (homematic.m_sendPending > 0)) { return; }
  
  var request = homematic.m_sendQueue.shift();
  
  // a function of homematic.whenSent()
  if (null === request.method)
  {
    try     { request.callback(request.timeouts === homematic.m_sendTimeouts); }
    finally { homematic.m_sendNext(); }
    return;
  }
  
  homematic.m_sendActive = true;
  request.params["_session_id_"] = getSessionId();
  homematic.m_sendWithTimeout(request, function() {
    homematic.m_sendActive = false;
    homematic.m_sendNext();
  });
};

/**
 * Sends a request of homematic.send() asynchronously and calls next once,
 * when it is answered or, so that a request that is never answered does
 * not hold up the others, after homematic.SEND_TIMEOUT.
 **/
homematic.m_sendWithTimeout = function(request, next)
{
  var isOpen = true;
  var timer  = null;
  var close  = function()
  {
    if (!isOpen) { return false; }
    isOpen = false;
    window.clearTimeout(timer);
    return true;
  };
  
  timer = window.setTimeout(function() {
    if (!close()) { return; }
    homematic.m_sendTimeouts++;
    if (typeof(console) != "undefined") { console.warn("homematic.send: " + request.method + " was not answered in time"); }
    next();
  }, homematic.SEND_TIMEOUT);
  
  jsonrpc(homematic.URL, request.method, request.params, function(response) {
    var isInTime = close();
    
    try     { homematic.m_sendDone(request, response); }
    finally { if (isInTime) { next(); } }
  });
};

/**
 * Sends the waiting requests of homematic.send() now and in their order:
 * synchronously, except those with a callback that only wait their turn,
 * which stay asynchronous.
 **/
homematic.m_sendFlush = function()
{
  var queue = homematic.m_sendQueue;
  
  homematic.m_sendQueue = [ ];
  for (var i = 0, len = queue.length; i < len; i++)
  {
    // A function of homematic.whenSent() stays: it is called when the
    // requests before it are answered, also those that are on their way.
    if (null === queue[i].method) { homematic.m_sendQueue.push(queue[i]); }
    else                          { homematic.m_sendNow(queue[i], queue[i].wait === true); }
  }
  
  homematic.m_sendNext();
};

/**
 * Error of a request that was not sent, see homematic.discardWaiting().
 **/
homematic.ERROR_NOT_SENT = {"code": 0, "message": "request not sent, the session has ended"};

/**
 * Discards the requests that still wait, for a page that may go on with
 * another session: they were made for the one that has ended. Those with a
 * callback are answered with ERROR_NOT_SENT after the running script.
 **/
homematic.discardWaiting = function()
{
  var queue = homematic.m_sendQueue;
  
  homematic.m_sendQueue = [ ];
  queue.forEach(function(request) {
    // a function of homematic.whenSent() stays, as in m_sendFlush()
    if (null === request.method) { homematic.m_sendQueue.push(request); }
    else if (typeof(request.callback) == "function")
    {
      homematic.m_defer(function() { request.callback(null, homematic.ERROR_NOT_SENT); });
    }
  });
};

/**
 * Sends the waiting requests of homematic.send() when the page is left:
 * they would be lost with it. The browser completes such a request after
 * the page is gone; its answer is not waited for.
 **/
homematic.m_sendOnLeave = function()
{
  var queue = homematic.m_sendQueue;
  
  homematic.m_sendQueue = [ ];
  for (var i = 0, len = queue.length; i < len; i++)
  {
    var request = queue[i];
    
    // nothing to send: a function waiting for the queue, for a page that is gone
    if (null === request.method) { continue; }
    
    try
    {
      request.params["_session_id_"] = getSessionId();
      var body = Object.toJSON({"version": "1.1", "method": request.method, "params": request.params});
      
      if (typeof(fetch) == "function")
      {
        // (the answer is not used, and neither is a failure)
        fetch(homematic.URL, {method: "POST", body: body, keepalive: true, headers: {"Content-Type": "application/json"}})["catch"](function() { });
      }
      else if ((typeof(navigator) != "undefined") && navigator.sendBeacon)
      {
        navigator.sendBeacon(homematic.URL, body);
      }
    }
    catch (ex) { if (typeof(console) != "undefined") { console.error(ex); } }
  }
};

if ((typeof(window) != "undefined") && window.addEventListener)
{
  window.addEventListener("pagehide", homematic.m_sendOnLeave);
}

/**
 * Sends a request of homematic.send() without regard to the others.
 **/
homematic.m_sendNow = function(request, isAsync)
{
  request.params["_session_id_"] = getSessionId();
  
  try
  {
    if (isAsync)
    {
      homematic.m_sendPending++;
      homematic.m_sendWithTimeout(request, function() {
        homematic.m_sendPending--;
        homematic.m_sendNext();
      });
    }
    else
    {
      homematic.m_sendDone(request, jsonrpc(homematic.URL, request.method, request.params));
    }
  }
  catch (ex) { if (typeof(console) != "undefined") { console.error(ex); } }
};

/**
 * Prüft die JSON-Antwort ud liefert deren Resultat
 **/
homematic._checkResponse = function(response)
{
  if (null === response.error)
  {
    return response.result;
  }
  else
  {
    // handle errors
    return null;
  }
};
