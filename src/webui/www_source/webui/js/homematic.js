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
  
  if ((typeof(callback) == "undefined") && (homematic.m_preloadedCount > 0))
  {
    var key = homematic.m_getKey(method, _params_);
    if (homematic.m_preloaded.hasOwnProperty(key)) { return homematic.m_preloaded[key]; }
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
        if ((null === error) && !homematic.m_preloaded.hasOwnProperty(key))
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
  homematic.m_preloaded = { };
  homematic.m_preloadedCount = 0;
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
