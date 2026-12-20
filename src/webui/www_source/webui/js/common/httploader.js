/**
 * httploader.js
 **/
 
/**
 * Lädt XML- bzw Textdateien synchron.
 * Synchronous requests block the page: load the texts in advance with
 * HttpLoader.preload() wherever possible.
 **/ 
HttpLoader = new function()
{
  /*####################*/
  /*# Private Elemente #*/
  /*####################*/
  
  /**
   * Lädt synchron Daten und gibt das XMLHttpRequest-Objekt zurück.
   **/
  var load = function(method, url, data)
  {
    var xhr = XMLHttpRequest_create();
    
    if (null !== xhr)
    {
      xhr.open(method, url, false);
      xhr.send(data);
      if ((xhr.status != 200) && (xhr.status !== 0)) { xhr = null; }
    }
    
    return xhr;
  };
 
  /*########################*/
  /*# Öffentliche Elemente #*/
  /*########################*/
  
  /**
   * Texts loaded by preload(), by their URL.
   **/
  var cache = {};

  /**
   * Loads texts asynchronously and keeps them for getText(), which then
   * returns them without a synchronous request. callback is called when all
   * of them are loaded; a text that failed to load is not kept.
   **/
  this.preload = function(urls, callback)
  {
    var pending = urls.length;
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
    
    for (var i = 0, len = urls.length; i < len; i++)
    {
      (function(url) {
        var xhr = XMLHttpRequest_create();
        
        if (null === xhr) { done(); return; }
        
        xhr.open("GET", url, true);
        xhr.onreadystatechange = function()
        {
          if (4 == xhr.readyState)
          {
            xhr.onreadystatechange = function() { };
            // status 0 without a text is a failed request: getText() then tries again
            if ((200 == xhr.status) || ((0 === xhr.status) && ("" !== xhr.responseText))) { cache[url] = xhr.responseText; }
            else                                                                          { delete cache[url]; }
            done();
          }
        };
        xhr.send(null);
      })(urls[i]);
    }
  };
  
  /**
   * Lädt einen Text synchron, sofern er nicht mit preload() geladen wurde.
   **/
  this.getText = function(url)
  {
    if (cache.hasOwnProperty(url)) { return cache[url]; }
    
    var xhr = load("GET", url, null);
    
    if (null !== xhr) { return xhr.responseText; }
    else              { return ""; }
  };
  
  /**
   * Lädt ein XML-Dokument synchron.
   **/
  this.getXML = function(url)
  {
    var xhr = load("GET", url, null);
    
    if (null !== xhr) { return xhr.responseXML; }
    else              { return null; }
  };

}();
