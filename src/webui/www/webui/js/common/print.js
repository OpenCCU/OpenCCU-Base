/**
 * isePrint: print view of programs, direct links and device parameters.
 *
 * The print view is a browser tab of its own with a print button. The WebUI
 * builds its content: programs from the ReGa (head of each program and its
 * rules as the program editor shows them, scripts in full, time modules with
 * their serial pattern and validity), the other pages
 * from the page shown. Form fields become text, buttons and images are left
 * out. The number of script lines shown can be chosen in the print view.
 *
 * Calls (footer buttons):
 * - isePrint.programs(ids)              the programs of the program list
 *                                       (IDs in the order of the list)
 * - isePrint.program(prgId, origPrgId)  the program in the program editor
 * - isePrint.page()                     direct links, profile settings of a
 *                                       direct link, device parameters
 */
var isePrint = (function () {
  "use strict";

  var WINDOW_NAME = "isePrintWindow";
  // print.css: based on the print view of the former addon hm-print
  var STYLESHEETS = ["/webui/css/print.css"];
  var ESP_URL = "/esp/programs.htm?sid=";
  // requests to the ReGa at the same time while the print view is built
  var MAX_PARALLEL_REQUESTS = 4;

  // number of script lines shown, kept per browser ("" = all lines)
  var LINES_STORAGE_KEY = "isePrintScriptLines";

  // pages printed by isePrint.page(): ID of their content, key of the title
  var PAGES = [
    {id: "ic_setprofiles", titleKey: "profileSettings"},
    {id: "ic_deviceparameters", titleKey: "setDeviceAndChannelParams"},
    {id: "ic_linkpeerlist", titleKey: "submenuDirectLinks"}
  ];

  // left out of the print: buttons, images, scripts and the note icons
  // (programs.fn::WriteProgramNoteIcon()) of the page
  var REMOVE_SELECTOR = "script, img, .ProgramNoteIcon, .CLASS20009, .CLASS20009a, .CLASS21000";
  // input types printed as checked or unchecked box (the print view has no
  // handlers, a click there changes nothing in the CCU)
  var CHECK_TYPES = ["checkbox", "radio"];
  // input types left out of the print
  var REMOVE_TYPES = ["button", "submit", "reset", "image", "hidden", "file"];
  // selection of the operator for the next condition (rule.inc): no setting
  // of the program
  var OPERATOR_SELECT = /OperatorType\(/;
  // headings of the branches (rule.inc): left without the prefixes of these
  // texts ("Bedingung:", "Aktivitaet:"), the selections in them unmarked
  var HEADING_CLASS = "CLASS02300";
  var HEADING_PREFIX_KEYS = ["ruleCondition", "ruleActivity"];
  // beginning of the script of an activity (side.inc)
  var SCRIPT_ACTIVITY = /^\s*EditScript\(\s*(\d+)\s*\)/;
  // a condition (sico.inc) or an activity (side.inc) in the rules
  var ENTRY_SELECTOR = "[id^='sico'], [id^='side']";
  // text of the time module of a condition (sico.inc): ID of the time module
  var TIME_CONDITION = /^\s*ShowTimeEditor\(\s*\d+\s*,\s*'?(\d+)'?\s*\)/;
  // hidden until translated (style.css), the WebUI shows them afterwards
  var TRANSLATE_CLASS = "j_translate";

  var scripts = {};

  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function toId(value) {
    var id = parseInt(value, 10);
    return (isNaN(id) || (id < 0)) ? 0 : id;
  }

  function loadLines() {
    try {
      var value = window.localStorage.getItem(LINES_STORAGE_KEY);
      return (value === null) ? "" : value;
    } catch (e) {
      return "";
    }
  }

  function saveLines(value) {
    try {
      window.localStorage.setItem(LINES_STORAGE_KEY, value);
    } catch (e) {}
  }

  // null: all lines, else the number of lines (0 or more)
  function parseLines(value) {
    var lines = parseInt(value, 10);
    return (isNaN(lines) || (lines < 0)) ? null : lines;
  }

  // the lines of a script; a line break at the end starts no line of its own
  function splitLines(text) {
    var lines = String(text).split(/\r\n|\r|\n/);
    if ((lines.length > 1) && (lines[lines.length - 1] === "")) {
      lines.pop();
    }
    return lines;
  }

  // text shown of a script with at most maxLines lines (null: all) and the
  // number of lines left out
  function limitScript(text, maxLines) {
    var lines = splitLines(text);
    if ((maxLines === null) || (lines.length <= maxLines)) {
      return {text: lines.join("\n"), more: 0};
    }
    return {text: lines.slice(0, maxLines).join("\n"), more: lines.length - maxLines};
  }

  function openWindow(title, withLines) {
    var win = window.open("", WINDOW_NAME);
    if (!win) {
      return null;
    }
    var html = "<!DOCTYPE html><html><head><title>" + title + "</title>";
    for (var i = 0; i < STYLESHEETS.length; i++) {
      html += "<link rel=\"stylesheet\" type=\"text/css\" href=\"" + STYLESHEETS[i] + "\" />";
    }
    html += "</head><body class=\"isePrintPage\">";
    html += "<div class=\"isePrintBar\">";
    html += "<div id=\"isePrintClose\" class=\"FooterButton\">" + escapeHtml(translateKey("footerBtnPageBack")) + "</div>";
    html += "<div id=\"isePrintButton\" class=\"FooterButton\">" + escapeHtml(translateKey("footerBtnPrint")) + "</div>";
    if (withLines) {
      html += "<label class=\"isePrintLines\">" + escapeHtml(translateKey("lblPrintScriptLines")) + " ";
      html += "<input type=\"number\" id=\"isePrintLines\" min=\"0\" step=\"1\" placeholder=\"" + escapeHtml(translateKey("lblPrintAllLines")) + "\" /></label>";
    }
    html += "</div>";
    html += "<div id=\"isePrintContent\">" + escapeHtml(translateKey("lblPleaseWaitAMoment")) + "</div>";
    html += "</body></html>";

    var doc = win.document;
    doc.open();
    doc.write(html);
    doc.close();

    doc.getElementById("isePrintClose").onclick = function () {
      win.close();
    };
    doc.getElementById("isePrintButton").onclick = function () {
      win.focus();
      win.print();
    };
    var linesInput = doc.getElementById("isePrintLines");
    if (linesInput) {
      linesInput.value = loadLines();
      linesInput.oninput = function () {
        saveLines(linesInput.value);
        showScripts(doc);
      };
    }
    win.focus();
    return win;
  }

  // shows the content in the print view
  function showContent(win, content, incomplete) {
    if (win.closed) {
      return;
    }
    var doc = win.document;
    var target = doc.getElementById("isePrintContent");
    target.innerHTML = "";
    if (incomplete) {
      var note = doc.createElement("div");
      note.className = "isePrintIncomplete";
      note.textContent = translateKey("lblPrintIncomplete");
      target.appendChild(note);
    }
    var holder = doc.createElement("div");
    holder.innerHTML = content.innerHTML;
    while (holder.firstChild) {
      target.appendChild(holder.firstChild);
    }
    showScripts(doc);
  }

  // shows the scripts with the number of lines chosen
  function showScripts(doc) {
    var input = doc.getElementById("isePrintLines");
    var maxLines = parseLines(input ? input.value : "");
    var boxes = doc.querySelectorAll(".isePrintScript");
    for (var i = 0; i < boxes.length; i++) {
      var box = boxes[i];
      var text = scripts[box.getAttribute("data-sdid")];
      var shown = limitScript((text === undefined) ? "" : text, maxLines);
      // the lines left out as last line of the script
      var pre = box.querySelector("pre");
      pre.textContent = shown.text;
      if (shown.more > 0) {
        var more = doc.createElement("span");
        more.className = "isePrintMoreLines";
        more.textContent = translateKey("lblPrintMoreScriptLines").replace("%s", shown.more);
        if (shown.text !== "") {
          pre.appendChild(doc.createTextNode("\n"));
        }
        pre.appendChild(more);
      }
      pre.style.display = ((shown.text === "") && (shown.more === 0)) ? "none" : "";
    }
  }

  // replaces the beginning of each script by a box for the whole script and
  // the text of each time module by a box with the text and the lines of
  // PrintTimeModule(); returns the requests for their content
  function markBoxes(root) {
    var requests = [];
    var elems = root.querySelectorAll("b[onclick]");
    for (var i = 0; i < elems.length; i++) {
      var onclick = elems[i].getAttribute("onclick");
      var script = SCRIPT_ACTIVITY.exec(onclick);
      var time = TIME_CONDITION.exec(onclick);
      if (!script && !time) {
        continue;
      }
      var box = document.createElement("div");
      var pre = document.createElement("pre");
      box.appendChild(pre);
      if (script) {
        box.className = "isePrintScript";
        box.setAttribute("data-sdid", script[1]);
        requests.push({action: "PrintScript", param: "sdid", id: script[1], done: storeScript});
      } else {
        box.className = "isePrintTime";
        pre.textContent = elems[i].textContent.replace(/^\s+|\s+$/g, "");
        requests.push({action: "PrintTimeModule", param: "tmid", id: time[1], done: addTimeLines(pre)});
      }
      // behind the rest of the condition or activity ("zu Zeitpunkten
      // ausloesen", "sofort"), else in place
      var entry = elems[i].parentNode.closest ? elems[i].parentNode.closest(ENTRY_SELECTOR) : null;
      if (entry) {
        elems[i].parentNode.removeChild(elems[i]);
        entry.appendChild(box);
      } else {
        elems[i].parentNode.replaceChild(box, elems[i]);
      }
    }
    return requests;
  }

  function storeScript(request, text) {
    scripts[request.id] = text;
  }

  // a line of PrintTimeModule(): text key and values, separated by tabs; the
  // values replace %1, %2, ... of the text
  function timeLine(line) {
    var parts = line.split("\t").map(translateString);
    return parts[0].replace(/%(\d)/g, function (all, n) {
      return (parts[n] === undefined) ? all : parts[n];
    });
  }

  // the lines of PrintTimeModule() below the text of the time module
  function addTimeLines(pre) {
    return function (request, text) {
      var lines = text.replace(/^\s+|\s+$/g, "").split(/\r?\n/);
      for (var i = 0; i < lines.length; i++) {
        if (lines[i] !== "") {
          pre.appendChild(document.createTextNode("\n" + timeLine(lines[i])));
        }
      }
    };
  }

  function textValue(text) {
    var elem = document.createElement("b");
    elem.className = "isePrintValue";
    elem.textContent = text;
    return elem;
  }

  // form fields become text: their state is taken from the same field of
  // source (the page shown), without source from the field itself
  function convertFields(root, source) {
    var fields = root.querySelectorAll("select, input, textarea");
    var states = source ? source.querySelectorAll("select, input, textarea") : fields;
    if (states.length !== fields.length) {
      states = fields;
    }
    for (var i = 0; i < fields.length; i++) {
      var field = fields[i];
      var state = states[i];
      var tag = field.tagName.toLowerCase();
      if (tag === "select") {
        if (OPERATOR_SELECT.test(field.getAttribute("onchange") || "")) {
          field.parentNode.removeChild(field);
        } else {
          var option = (state.selectedIndex >= 0) ? state.options[state.selectedIndex] : null;
          var text = option ? option.text : "";
          var heading = field.parentNode.classList && field.parentNode.classList.contains(HEADING_CLASS);
          field.parentNode.replaceChild(heading ? document.createTextNode(text) : textValue(text), field);
        }
      } else if (tag === "textarea") {
        var pre = document.createElement("pre");
        pre.className = "isePrintText";
        pre.textContent = state.value;
        field.parentNode.replaceChild(pre, field);
      } else {
        var type = (field.getAttribute("type") || "text").toLowerCase();
        if (CHECK_TYPES.indexOf(type) !== -1) {
          if (state.checked) {
            field.setAttribute("checked", "checked");
          } else {
            field.removeAttribute("checked");
          }
          // (not reachable with the keyboard either, see print.css)
          field.setAttribute("tabindex", "-1");
        } else if (REMOVE_TYPES.indexOf(type) !== -1) {
          field.parentNode.removeChild(field);
        } else {
          field.parentNode.replaceChild(textValue(state.value), field);
        }
      }
    }
  }

  // without the event handlers of the page: they only work in the WebUI
  function removeHandlers(root) {
    var elems = root.querySelectorAll("*");
    for (var i = 0; i < elems.length; i++) {
      var attrs = elems[i].attributes;
      for (var j = attrs.length - 1; j >= 0; j--) {
        if (attrs[j].name.toLowerCase().indexOf("on") === 0) {
          elems[i].removeAttribute(attrs[j].name);
        }
      }
    }
  }

  // the headings of the branches without "Bedingung:" and "Aktivitaet:"
  function shortenHeadings(root) {
    var prefixes = HEADING_PREFIX_KEYS.map(function (key) { return translateKey(key); });
    var headings = root.querySelectorAll("." + HEADING_CLASS);
    for (var i = 0; i < headings.length; i++) {
      var node = headings[i].firstChild;
      if (!node || (node.nodeType !== 3)) {
        continue;
      }
      var text = node.nodeValue.replace(/^\s+/, "");
      for (var j = 0; j < prefixes.length; j++) {
        if (prefixes[j] && (text.indexOf(prefixes[j]) === 0)) {
          node.nodeValue = text.substr(prefixes[j].length).replace(/^\s+/, "");
          break;
        }
      }
    }
  }

  function showTranslated(root) {
    var elems = root.querySelectorAll("." + TRANSLATE_CLASS);
    for (var i = 0; i < elems.length; i++) {
      elems[i].classList.remove(TRANSLATE_CLASS);
    }
  }

  function removeElements(root) {
    var elems = root.querySelectorAll(REMOVE_SELECTOR);
    for (var i = 0; i < elems.length; i++) {
      if (elems[i].parentNode) {
        elems[i].parentNode.removeChild(elems[i]);
      }
    }
  }

  // ReGa request of programs.htm; done(text) gets null if it failed
  function request(postBody, done) {
    new Ajax.Request(ESP_URL + SessionId, {
      postBody: postBody,
      onComplete: function (t) {
        done(t.request.success() ? t.responseText : null);
      }
    });
  }

  // loads the rules of the program pid from its first rule rid (LoadRule() as
  // in the program editor, which writes "IF" for the first rule of pid and
  // "ELSE IF" for the others); done(ok)
  function loadRules(container, pid, rid, done) {
    var pb = "string action = \"LoadRule\";";
    pb += "string pid = \"" + toId(pid) + "\";";
    pb += "string rid = \"" + toId(rid) + "\";";
    request(pb, function (res) {
      var pos = (res === null) ? -1 : res.indexOf("|");
      if (pos === -1) {
        done(false);
        return;
      }
      var last = res.substr(0, pos);
      res = res.substr(pos + 1);
      if (last === "false") {
        pos = res.indexOf("|");
        if (pos === -1) {
          done(false);
          return;
        }
        var next = res.substr(0, pos);
        container.insertAdjacentHTML("beforeend", res.substr(pos + 1));
        loadRules(container, pid, next, done);
      } else {
        container.insertAdjacentHTML("beforeend", res);
        done(true);
      }
    });
  }

  // runs the tasks, at most MAX_PARALLEL_REQUESTS at the same time; a task
  // gets a callback for its result (ok); done(ok) when all have ended
  function runTasks(tasks, done) {
    var ok = true;
    var started = 0;
    var ended = 0;
    if (tasks.length === 0) {
      done(true);
      return;
    }
    var startNext = function () {
      if (started >= tasks.length) {
        return;
      }
      var task = tasks[started];
      started++;
      task(function (taskOk) {
        ok = ok && taskOk;
        ended++;
        if (ended === tasks.length) {
          done(ok);
        } else {
          startNext();
        }
      });
    };
    for (var i = 0; (i < MAX_PARALLEL_REQUESTS) && (i < tasks.length); i++) {
      startNext();
    }
  }

  // runs the requests of markBoxes(); done(ok)
  function loadBoxes(requests, done) {
    runTasks(requests.map(function (req) {
      return function (taskDone) {
        var pb = "string action = \"" + req.action + "\";";
        pb += "string " + req.param + " = \"" + toId(req.id) + "\";";
        request(pb, function (res) {
          if (res !== null) {
            req.done(req, res);
          }
          taskDone(res !== null);
        });
      };
    }), done);
  }

  // programs: prgIds of the program list or prgId of the program editor
  function printPrograms(prgIds, prgId, origPrgId) {
    var win = openWindow(translateKey("submenuPrograms"), true);
    if (!win) {
      return;
    }
    scripts = {};
    var pb = "string action = \"PrintPrograms\";";
    if (prgId) {
      pb += "string prgId = \"" + toId(prgId) + "\";";
      pb += "string origPrgId = \"" + toId(origPrgId) + "\";";
    } else {
      // separated by tabs ("\t" in the ReGa string)
      pb += "string prgIds = \"" + prgIds.map(toId).filter(function (id) { return id > 0; }).join("\\t") + "\";";
    }
    request(pb, function (res) {
      var content = document.createElement("div");
      if (res === null) {
        showContent(win, content, true);
        return;
      }
      content.innerHTML = res;
      // the rules of a program one after the other (each answer names the
      // next rule), the programs side by side; their place in content is fixed
      var programs = Array.prototype.slice.call(content.querySelectorAll(".isePrintProgram"));
      runTasks(programs.map(function (program) {
        return function (taskDone) {
          loadRules(program.querySelector(".isePrintRules"), program.getAttribute("data-pid"), program.getAttribute("data-rid"), taskDone);
        };
      }), function (ok) {
        var requests = markBoxes(content);
        translatePage(content);
        showTranslated(content);
        shortenHeadings(content);
        convertFields(content, null);
        removeElements(content);
        removeHandlers(content);
        loadBoxes(requests, function (loaded) {
          showContent(win, content, !(ok && loaded));
        });
      });
    });
  }

  // the page shown: direct links, profile settings, device parameters
  function printPage() {
    var source = null;
    var page = null;
    for (var i = 0; (i < PAGES.length) && !source; i++) {
      source = document.getElementById(PAGES[i].id);
      page = PAGES[i];
    }
    if (!source) {
      return;
    }
    var win = openWindow(translateKey(page.titleKey), false);
    if (!win) {
      return;
    }
    scripts = {};
    var content = document.createElement("div");
    content.appendChild(source.cloneNode(true));
    showTranslated(content);
    convertFields(content, source);
    removeElements(content);
    removeHandlers(content);
    showContent(win, content, false);
  }

  return {
    programs: function (prgIds) { printPrograms(prgIds || [], 0, 0); },
    program: function (prgId, origPrgId) {
      if (toId(prgId) > 0) {
        printPrograms([], toId(prgId), origPrgId);
      }
    },
    page: printPage,
    // for the tests
    limitScript: limitScript,
    parseLines: parseLines
  };
})();
