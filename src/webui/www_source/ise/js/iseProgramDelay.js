/**
 * Input of the delay of an activity ("delayed by") in the program editor, esp/side.inc.
 * ReGa keeps the delay as a time of day, the longest one is 23:59:59. It takes longer ones without an
 * error, but reads them wrong (24 hours as 0, 48 hours as 8), so they are not sent.
 * - iseProgramDelay.changed(id)      the number or the unit was changed: store the delay, if it is valid
 * - iseProgramDelay.left(id, event)  the number or the unit lost the focus: correct a delay that is not
 *                                    valid. Not on the way from the number to the unit and back: "130"
 *                                    may be too long only until the unit is changed.
 * - iseProgramDelay.beforeSave()     false while the hint about a corrected delay is open: the click on
 *                                    "OK" that left the field must not save and close the program
 * - iseProgramDelay.discard(container)  the editor is left without saving: back to the stored delays
 *                                    without a hint (a browser may report the lost focus only when the
 *                                    fields are removed)
 * - iseProgramDelay.requestStarted(id, isReload), iseProgramDelay.requestDone(id, isReload, failed)
 *                                    a delay is stored (isReload: the activity is loaded again).
 *                                    requestDone() answers true if the activity has to be loaded again:
 *                                    nothing is running any more, but both ran at the same time, so that
 *                                    the activity may show the previous delay, or ReGa refused the delay
 * - iseProgramDelay.setTooltips(container)  the limits as tooltip
 * id: ID of the activity (single destination)
 **/
(function (win) {
  'use strict';
  if (win.iseProgramDelay) { return; }
  var delay = win.iseProgramDelay = {};
  // Units in the order of the options in esp/side.inc.
  var UNITS = [
    { seconds: 1, max: 86399, key: 'ruleActivitySelectSeconds' },
    { seconds: 60, max: 1439, key: 'ruleActivitySelectMinutes' },
    { seconds: 3600, max: 23, key: 'ruleActivitySelectHours' }
  ];
  var DIALOG_WIDTH = 400;
  var DIALOG_HEIGHT = 110;
  var hintOpen = false;
  // Running requests by activity: number of reloads and stores, outdated: load the activity again.
  var requests = {};

  function twoDigits(value) {
    return (value < 10 ? '0' : '') + value;
  }

  function fields(id) {
    return {
      number: win.document.getElementById('delay' + id),
      unit: win.document.getElementById('tm' + id + 'unit')
    };
  }

  // Returns the whole number of a text, NaN for anything else.
  delay.parse = function (text) {
    return (/^\s*\d+\s*$/).test(text) ? parseInt(text, 10) : NaN;
  };

  // Returns the delay as ReGa expects it (hh:mm:ss).
  delay.format = function (value, unitIndex) {
    var seconds = value * UNITS[unitIndex].seconds;
    return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map(twoDigits).join(':');
  };

  delay.isValid = function (value, unitIndex) {
    return (value >= 0) && (value <= UNITS[unitIndex].max);
  };

  // Text of the limits, hours first.
  delay.limits = function () {
    return UNITS.reduceRight(function (text, unit) {
      return text.replace('%s', unit.max);
    }, win.translateKey('programDelayLimits'));
  };

  // The attributes hold the stored delay: "innerHTML +=", which adds the further branches of a program,
  // creates the fields anew from them, and an invalid input returns to them.
  function store(id, number, unit, value) {
    number.value = String(value);
    number.setAttribute('value', number.value);
    var selected = unit.selectedIndex;
    for (var i = 0; i < unit.options.length; i++) {
      unit.options[i].defaultSelected = (i === selected);
    }
    unit.selectedIndex = selected;
    win.iseSingleDestination.SetValueParam(id, delay.format(value, selected));
  }

  function restore(number, unit) {
    number.value = number.defaultValue;
    for (var i = 0; i < unit.options.length; i++) {
      if (unit.options[i].defaultSelected) { unit.selectedIndex = i; return; }
    }
    unit.selectedIndex = 0;
  }

  function showHint(text) {
    hintOpen = true;
    win.MessageBox.show(win.translateKey('dialogHint'), text + '<br/><br/>' + delay.limits(),
      function () { hintOpen = false; }, DIALOG_WIDTH, DIALOG_HEIGHT);
  }

  delay.beforeSave = function () {
    return !hintOpen;
  };

  delay.changed = function (id) {
    var elem = fields(id);
    if (!elem.number || !elem.unit) { return; }
    var value = delay.parse(elem.number.value);
    if (delay.isValid(value, elem.unit.selectedIndex)) { store(id, elem.number, elem.unit, value); }
  };

  delay.left = function (id, event) {
    var elem = fields(id);
    var next = event.relatedTarget;
    if (!elem.number || !elem.unit || (next && ((next === elem.number) || (next === elem.unit)))) { return; }
    // (only the window lost the focus)
    if (win.document.activeElement === event.target) { return; }
    var value = delay.parse(elem.number.value);
    var unit = UNITS[elem.unit.selectedIndex];
    if (delay.isValid(value, elem.unit.selectedIndex)) { return; }
    if (isNaN(value)) {
      restore(elem.number, elem.unit);
      showHint(win.translateKey('programDelayInvalid'));
    } else {
      store(id, elem.number, elem.unit, unit.max);
      showHint(win.translateKey('programDelayTooLong').replace('%s', unit.max)
        .replace('%s', win.translateKey(unit.key)));
    }
  };

  delay.discard = function (container) {
    win.jQuery(container).find('input.programDelay').each(function () {
      var elem = fields(this.id.substr('delay'.length));
      restore(elem.number, elem.unit);
    });
  };

  delay.requestStarted = function (id, isReload) {
    var running = requests[id] = requests[id] || { reloads: 0, stores: 0, outdated: false };
    running[isReload ? 'reloads' : 'stores']++;
    if (running.reloads && running.stores) { running.outdated = true; }
  };

  delay.requestDone = function (id, isReload, failed) {
    var running = requests[id];
    running[isReload ? 'reloads' : 'stores']--;
    if (failed) { running.outdated = true; }
    if (running.reloads || running.stores) { return false; }
    delete requests[id];
    return running.outdated;
  };

  delay.setTooltips = function (container) {
    win.jQuery(container).find('.programDelay').attr('title', delay.limits());
  };
})(window);
