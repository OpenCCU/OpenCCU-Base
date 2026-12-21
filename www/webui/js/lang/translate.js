
// This one should not be initialized for each lang, 
// as that is lateron used for indication of loaded Ressources
var EscapedLangDict = {};

/**
 * Whether setTextContent() may put a text with a word like roomX or funcX into
 * ${...} to translate it: not in the rules of the program editor. The scripts
 * of the script editors and of the activities are not translated at all, they
 * are in j_noTranslate elements (see isNoTranslateNode()).
 * @param {string} cont The container given to setTextContent()
 * @return {boolean}
 */
function isNoProgramScript(cont) {
  return cont != "#prgrulecontent";
}

/**
 * Whether a node is inside an element with the class j_noTranslate, whose
 * text is user text that is shown as written (e.g. the notes of the program
 * editor): setTextContent() neither translates ${key} placeholders in it nor
 * trims it.
 * @param {Node} node A node of the page, e.g. a text node
 * @return {boolean}
 */
function isNoTranslateNode(node) {
  for (var elem = node ? node.parentNode : null; elem && elem.nodeType === 1; elem = elem.parentNode) {
    if ((" " + elem.className + " ").indexOf(" j_noTranslate ") != -1) {
      return true;
    }
  }
  return false;
}

function setTextContent(cont, callback) {
  var lang = getLang(),
    container = "#header, #menubar, #content, #footer",
    invisibleBeforeTranslationSelector = ".j_translate";
  container = (cont == undefined) ? container : cont;

  jQuery(container)
    .find("*")
    .addBack()
    .contents()
    .filter(function () {
      return this.nodeType === 3 && !isNoTranslateNode(this);
    })
    .filter(function () {
      if (this.nodeValue.match(/room[A-Z]/) || this.nodeValue.match(/func[A-Z]/)) {
        var result = this.nodeValue.match(/\${\w+}/g);
        if((result == null) && isNoProgramScript(container)) {
          // Remove leading and trailing space and add ${}
          this.nodeValue = "\${"+this.nodeValue.replace(/^\s+|\s+$/g, '')+"}";
        } else {
          // Remove leading and trailing space
          this.nodeValue = this.nodeValue.replace(/^\s+|\s+$/g, '');
        }
      }
      // Only match when contains 'simple string' anywhere in the text
      return this.nodeValue.indexOf('${') != -1;
    })
    .each(function (index, elem) {
      try {
        var jElem = jQuery(elem),
        jElemParent = jElem.parent(),
        value = jElemParent.html(),
        arrSearchStrings = value.match(/\${\w+}/g);

        jQuery.each(arrSearchStrings, function (index, val) {
          var transKey = val.substring(val.search(/\$\{/) + 2 , val.search(/\}/)).replace(/\<br\/\>|\<br\>/gi,""), // remove possible line breaks
          translatedVal = langJSON[lang][transKey];
          if (translatedVal != undefined) {
            // Only the translation is %-escaped. Decoding the whole HTML would
            // also decode user texts like names, e.g. %3C into <.
            translatedVal = unescape(translatedVal);
            value = value.replace(val, function () { return translatedVal; });
          }
        });
        if (value != undefined) {
          jElemParent.html(value);
        }
      } catch(e) {}
    });

  // Labels of elements without visible text (see applyAriaKeys in functions.js)
  if (typeof applyAriaKeys == "function") {
    try { applyAriaKeys(container); } catch(e) {}
  }

  if (callback) {
    callback();
  }

  jQuery(invisibleBeforeTranslationSelector).show();
}

function translatePage(container, callback) {
  setTextContent(container, callback);
}

/**
 * Translates a single key
 * @param {string} key The key to translate
 * @return {*} The translated key
 */
function translateKey(key, lang) {
  if(null == lang) lang = getLang();
  // This check is more performant then always processing all Keys.
  if(EscapedLangDict[lang] === undefined) {
    if (Object.keys(HMIdentifier[lang]).length === 0 ||
        Object.keys(langJSON[lang]).length === 0) {
      loadTextResource();
    } else {
      EscapedLangDict[lang] = {};
    }
    var text = langJSON[lang][key];
    if(text === undefined) text = key;
    return unescape(text);
  }
  
  // Use the cached unescaped text only while the text in langJSON is unchanged,
  // because resources loaded later (e.g. by the easymodes) add or override keys
  var keyText = langJSON[lang][key];
  if(keyText === undefined) keyText = key;
  var cached = EscapedLangDict[lang][key];
  if(cached !== undefined && cached.text === keyText) {
    return cached.result;
  }

  // Unescape the ressource and cache it
  var result = unescape(keyText);
  EscapedLangDict[lang][key] = {text: keyText, result: result};
  return result;
}

/**
 * Translates all buttons with the name key to the value of key
 * @param {string} key The key(s) (can be a comma separated list) to translate
 */
function translateButtons(key) {
  jQuery.each(key.replace(/ /g,"").split(","), function(index,val){
    jQuery('input[name='+val+']').val(translateKey(val));
  });
}

/**
 * Translates all elements within a container with a name attribute.
 * The value of the name attribute has to be the key for the translation table.
 * When a key is successful translated the innerHTML of the elem will be set to the translated text.
 * This is necessary because some html-pages are templates using TrimPath (e. g. devicelist_tree.jst).
 * It´s not possible to translate these pages with our usual translatePage() because TrimPath is unfortunately using the same
 * placeholder char ($) like setTextContent() which is being used by translatePage().
 * @param container {string} The container as jQuery selector, e. g. ".class" or "#id"
 */
function translateJSTemplate(container) {
  var origKey, translatedKey;
  var lang = getLang();
  jQuery.each(jQuery(container+" *[name]"), function(i, e) {
    origKey = e.getAttribute("name");
    translatedKey =  translateKey(origKey, lang);

    // Set the html of an element or the title of an image only if a valid translation is available.
    if (origKey != translatedKey) {
      //console.log("val: " + origKey +  " - translated: " + translatedKey);

      switch (this.tagName) {
        case "IMG":
          // An image gets the tooltip translated.
          e.setAttribute("title", translatedKey);
          break;
        default:
          // Replacing textContent with translation is faster
          // but elements with html tags <..> or entities &..; have
          // to be stored using innerHTML
          if(translatedKey.indexOf("<") >= 0 || translatedKey.indexOf("&") >= 0) {
            e.innerHTML = translatedKey;
          } else {
            e.textContent = translatedKey;
          }
          break;
      }
    }
  });
}

/**
 * Translates the error page of ReGaHss for an invalid or expired session,
 * which the WebUI loads into its content area: its message and link carry the
 * keys of their translations as name ("sessionInvalid", "sessionInvalidLogin"), see
 * translateJSTemplate(). Without the page (or with an older ReGaHss, which
 * does not mark it) nothing is changed.
 */
function translateSessionInvalid() {
  if (jQuery("#sessionInvalid").length > 0) {
    translateJSTemplate("#sessionInvalid");
  }
}

/**
 * Translates an attribute of a given element.
 * This can e. g. be useful for translating tooltips
 * @param elemSelector {string} jQuery selector like ".class" of "#id"
 * @param attr {string} attribute to set, e. g. the title attribute
 * @param key {string} key of the string to translate
 */
function translateAttribute(elemSelector, attr, key) {
  jQuery(elemSelector).attr(attr, translateKey(key));
}

/**
 * Translates an ordinary string
 * @param stringToTranslate
 * @return {*}
 */
function translateString(stringToTranslate) {

  if (typeof stringToTranslate == "undefined") {
    conInfo("stringToTranslate = undefined");
    return;
  }

  // Each placeholder is matched on its own: a key ends at the first "}" and
  // has no whitespace, but can contain other characters (e.g. "HM-LC-Sw1-FM"),
  // so "${a}<br/>${b}" or "${a};${b}" are two placeholders. All placeholders
  // are replaced in one pass, so an inserted translation is not searched again.
  return stringToTranslate.replace(/\$\{([^\s}]+)\}/g, function (val, transKey) {
    var translatedVal = translateKey(transKey),
      dict = langJSON[getLang()];
    // translateKey() returns an unknown key %-decoded. Keep the key as it is
    // then, as the string can be a user text like a name.
    if (!dict || dict[transKey] === undefined) {
      translatedVal = transKey;
    }
    return translatedVal;
  });
}

function translateFilter() {
  jQuery(".j_Filter_MODE_DEFAULT").html(translateKey("lblStandard"));
  jQuery(".j_Filter_MODE_AES").html(translateKey("lblSecured"));
  jQuery(".j_Filter_INTERFACE_BIDCOS_RF").html(translateKey("BidCosRF-Filter"));
  jQuery(".j_Filter_INTERFACE_BIDCOS_WIRED").html(translateKey("BidCosWired-Filter"));
  jQuery(".j_Filter_INTERFACE_HMIP_RF").html(translateKey("HmIPRF"));
  jQuery(".j_Filter_INTERFACE_VIRTUAL_DEVICES").html(translateKey("VirtualDevices"));
}

/**
 * Sets an image according to the selected language
 * The image will be searched within the path /ise/img/lang/*
 * @param elem {string} Selector of an image element, e. g. "#pic1"
 * @param nameOfPic {string} Name of the picture, e. g. "testPic.png"
 */
function translateAndSetImage(elem, nameOfPic) {
  jQuery(elem).attr("src", "/ise/img/lang/"+getLang()+"/"+nameOfPic);
}

function showHelp(topic, x, y) {
  var width = (! isNaN(x)) ? x : 450;
  var height = (! isNaN(y)) ? y : 260;
  if ((typeof showRamptimeOff != "undefined") && (showRamptimeOff == true)) {
    topic += "WithRampOff";
  }
  MessageBox.show(translateKey("HelpTitle"), translateKey(topic), "", width, height);
}

function translateAvailable() {
  alert("translateAvailable");
}
