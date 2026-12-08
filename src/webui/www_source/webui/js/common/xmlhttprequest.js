/*******************************************************************************
 * xmlhttprequest.js
 * Browserunabhängiger Zugriff auf das XMLHttpRequest-Objekt.
 *
 * Autor      : Falk Werner
 * Erstellt am: 04.06.2008
 ******************************************************************************/

/*############################################################################*/
/*# Funktionen                                                               #*/
/*############################################################################*/
 
/*******************************************************************************
 * XMLHttpRequest_create ()
 * Erstellt browserunabhängig ein neuen XMLHttpRequest-Objekt.
 *
 * Dieser Code wurde inspiriert von folgendem Buch:
 * Titel : Ajax - schnell und kompakt
 * Autor : Christian Wenz
 * Verlag: entwickler.press (Software & Support verlag GmbH)
 * ISBN  : 978-3-939084-81-5
 ******************************************************************************/
XMLHttpRequest_create = function ()
{
  var xmlHttp = null;
  
  if ( window.XMLHttpRequest )
  {
    xmlHttp = new XMLHttpRequest();
  }
  else if ( window.ActiveXObject )
  {
    try
    {
      xmlHttp = new ActiveXObject("Msxml2.XMLHTTP");
    }
    catch (ex)
    {
      try 
      {
        xmlHttp = new ActiveXObject("Microsoft.XMLHTTP");
      }
      catch (ex)
      {
        // leer
      }
    }
  }
  
  return xmlHttp;
};

/*******************************************************************************
 * XMLHttpRequest_supported ()
 * Prüft, ob das XMLHttpRequest-Objekt verfügbar ist.
 *
 * Rückgabe:
 *  true  - Das XMLHttpRequest-Objekt ist verfügbar.
 *  false - Das XMLHttpRequest-Objekt ist NICHT verfügbar.
 ******************************************************************************/
XMLHttpRequest_supported = function ()
{
  var request = XMLHttpRequest_create();
  
  if (null !== xmlHttpRequest) { return true;  }
  else                        { return false; }
};

/*******************************************************************************
 * XMLHttpRequest_debugSync ()
 * Logs each synchronous XMLHttpRequest with its caller to the console of the
 * browser and collects them in XMLHttpRequest_debugSync.log. Synchronous
 * requests block the page until the CCU has answered.
 *
 * Enabled in the console of the browser, for the following page loads, with
 *   localStorage.setItem("webui.debugSyncXHR", "1");
 * and disabled with
 *   localStorage.removeItem("webui.debugSyncXHR");
 ******************************************************************************/
XMLHttpRequest_debugSync = function ()
{
  var enabled = false;
  try { enabled = (window.localStorage.getItem("webui.debugSyncXHR") == "1"); }
  catch (ex) { enabled = false; }

  if ((!enabled) || (!window.XMLHttpRequest) || (XMLHttpRequest_debugSync.log)) { return; }

  var open = window.XMLHttpRequest.prototype.open;
  XMLHttpRequest_debugSync.log = [];

  window.XMLHttpRequest.prototype.open = function (method, url, async)
  {
    if (async === false)
    {
      XMLHttpRequest_debugSync.log.push({"method": method, "url": String(url), "stack": new Error().stack});
      if (window.console && console.warn) { console.warn("synchronous XMLHttpRequest: " + method + " " + url); }
      if (window.console && console.trace) { console.trace(); }
    }
    return open.apply(this, arguments);
  };
};

XMLHttpRequest_debugSync();
