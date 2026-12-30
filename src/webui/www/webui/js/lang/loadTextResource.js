langJSON = {};
HMIdentifier = {};

jQuery.each(getAvailableLang(), function(index, language) {
  if (getLang() != language) {
    langJSON[language] = {};
    HMIdentifier[language] = {};
  }
});

/**
 * This function returns the default language
 * @return {String} Default language
 */
function getDefaultLang() {
  return "en";
}

/**
 * This function returns the available languages
 * @return {Array} Available languages
 */
function getAvailableLang() {
  return ["de", "en"];
}

/**
 * This function checks if a given language is supported.
 * Useful with e. g. URL-Parameter
 * @param lang {String} Language like "de" or "en"
 * @return {Boolean} True / False
 */
function isLanguageSupported(lang) {
  var langSupported = false;
  if (lang == undefined) return false;
  jQuery.each(getAvailableLang(), function(index, val) {
    if (lang == val) {
      langSupported = true;
      return false; // leave the each-loop
    }
  });
  return langSupported;
};

/**
 * This function determines the language used by the browser
 * The original browser string will be stripped to e. g. "de" or "en"
 * If the browser language is not supported the default language will be returned
 * @return {String} Either the browser language or the default language
 */
function getBrowserLang() {
  var lang = navigator.language || navigator.userLanguage;
  lang = lang.split("-")[0];
  if (jQuery.inArray(lang, getAvailableLang()) != -1) {
    return lang;
  } else {
    return getDefaultLang();
  }
};

/**
 * This function returns the chosen language from the user account.
 * For temporary testing it´s possible to set a language by url parameter, e. g. "lang=de"
 * If the given language is not supported the parameter has no effect.
 *
 * @param {String} [userLang] The language of the user account ("0" = auto, "1" = first available language, ...).
 *                            Without it the language the WebUI has stored in its header is used.
 * @return {String} The detected language - e. g. "en"
 */
function getLang(userLang) {

    var lang,
      defaultLang = getDefaultLang(),
      urlLang = jQuery.url().param('lang'),
      arrLang = getAvailableLang();

    // Add 'auto' as first element to the array
    arrLang.unshift("auto");

    // If a url-parameter is given ....
    if (urlLang != undefined) {
      lang = (isLanguageSupported(urlLang)) ? urlLang : undefined;
    }

    if (lang != undefined) {
      return lang;
    }

    // When only one language is supported uncomment the next line and return the relevant language shorthand symbol.
    // return "de";

    var langID = (userLang != undefined) ? String(userLang) : jQuery("#header").attr("lang");

    if (langID == undefined) {
      //Use the browser settings!
      return getBrowserLang();
    } else {
      if (langID == "0") {
      // The user has chosen "Auto" which will use the browser settings
      return getBrowserLang();
      } else {
        return (parseInt(langID) < arrLang.length) ? arrLang[parseInt(langID)] : getBrowserLang();
      }
    }
    return defaultLang;
}

/**
 * The language files of a language, in the order they are executed.
 * @return {Array} File names
 */
function getTextResources() {
  return [
    "translate.lang.js",
    "translate.lang.extension.js",
    "translate.lang.deviceDescription.js",
    "translate.lang.group.js",
    "translate.lang.system.js",
    "translate.lang.channelDescription.js",
    "translate.lang.help.js",
    "translate.lang.option.js",
    "translate.lang.label.js",
    "translate.lang.stringtable.js",
    "translate.lang.diagram.js",
    "translate.lang.errorLog.js",
    "translate.lang.notTranslated.js"
  ];
}

/**
 * Loads the language files of the language of the user, unless they are loaded already.
 *
 * The files are loaded as script elements and never with a synchronous request, which would block the page.
 * While the page is parsed (the call at the end of this file) the script elements are written into the page,
 * so the texts are available to all scripts following this one. A later call, when the language of the user
 * is known or was changed, adds the script elements to the page: the texts are then available when callback
 * is called.
 *
 * @param {Function} [callback] Called when the language files are executed (also when one of them failed to load;
 *                              the next call then loads the language again)
 * @param {String} [userLang] The language of the user account, see getLang()
 */
function loadTextResource(callback, userLang) {
  var lang = getLang(userLang),
    url = "/webui/js/lang/" + lang + "/",
    arResource = getTextResources(),
    state = loadTextResource.state,
    script = document.currentScript;

  if (state[lang] === true) {
    if (typeof callback == "function") { callback(); }
    return;
  }
  if (jQuery.isArray(state[lang])) {
    // The files of this language are being loaded.
    if (typeof callback == "function") { state[lang].push(callback); }
    return;
  }
  state[lang] = (typeof callback == "function") ? [callback] : [];

  // document.write() is only safe while the parser runs this script: called later it would replace the page.
  if ((document.readyState == "loading") && script && (script.async === false) && (script.defer === false)) {
    var html = "";
    jQuery.each(arResource, function(index, res) {
      html += '<script type="text/javascript" src="' + url + res + '" onerror="loadTextResource.failed[\'' + lang + '\'] = true;"><\/script>';
    });
    html += '<script type="text/javascript">loadTextResource.finished("' + lang + '");<\/script>';
    document.write(html);
    return;
  }

  var pending = arResource.length,
    head = document.head || document.getElementsByTagName("head")[0];

  jQuery.each(arResource, function(index, res) {
    var elem = document.createElement("script");
    elem.type = "text/javascript";
    elem.async = false; // execute the files in this order
    elem.onload = elem.onerror = function(event) {
      elem.onload = elem.onerror = null;
      if (event && (event.type == "error")) { loadTextResource.failed[lang] = true; }
      pending--;
      if (pending === 0) { loadTextResource.finished(lang); }
    };
    elem.src = url + res;
    head.appendChild(elem);
  });
};

/**
 * The languages whose files are loaded (true) or being loaded (the callbacks waiting for them).
 */
loadTextResource.state = {};

/**
 * The languages of which a file failed to load.
 */
loadTextResource.failed = {};

/**
 * Called when the language files of a language are executed.
 * A language of which a file failed to load is not kept as loaded: the next call of loadTextResource() loads it again.
 * @param {String} lang Language like "de" or "en"
 */
loadTextResource.finished = function(lang) {
  var callbacks = loadTextResource.state[lang];
  if (loadTextResource.failed[lang] === true) {
    delete loadTextResource.failed[lang];
    delete loadTextResource.state[lang];
  } else {
    loadTextResource.state[lang] = true;
  }
  if (jQuery.isArray(callbacks)) {
    jQuery.each(callbacks, function(index, callback) { callback(); });
  }
};

loadTextResource();
