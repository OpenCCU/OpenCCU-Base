/**
 * Input of the delay of an activity ("delayed by") in the program editor, esp/side.inc.
 * ReGa keeps the delay as a time of day, the longest one is 23:59:59. It takes longer ones without an
 * error, but reads them wrong (24 hours as 0, 48 hours as 8), so they are not sent.
 * ReGa may process requests in another order than they were sent. So the delays of an activity are sent
 * one after the other, and an activity that was loaded while its delay was stored is loaded again, as it
 * may show the previous delay.
 * - iseProgramDelay.changed(id)      the number or the unit was changed: store the delay, if it is valid
 * - iseProgramDelay.left(id, event)  the number or the unit lost the focus: correct a delay that is not
 *                                    valid. Not on the way from the number to the unit and back: "130"
 *                                    may be too long only until the unit is changed.
 * - iseProgramDelay.beforeSave()     false while the hint about a corrected delay is open: the click on
 *                                    "OK" that left the field must not save and close the program
 * - iseProgramDelay.discard(container)  the editor is left without saving: back to the stored delays
 *                                    without a hint (a browser may report the lost focus only when the
 *                                    fields are removed)
 * - iseProgramDelay.readStarted(isNew), iseProgramDelay.readDone(isNew)
 *                                    an activity or a branch with its activities is loaded, isNew: it is
 *                                    added, nothing shown is replaced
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
  // Number of running reads, and of those that replace activities already shown.
  var reads = 0;
  var replacing = 0;
  // The activities whose delay is being stored or that have to be loaded again:
  // id -> { running: a request is running, next: delay to send afterwards or null,
  //         outdated: load the activity again }
  var stores = {};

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
    queue(id, delay.format(value, selected));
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

  // Loads the outdated activities again, as soon as nothing is running for them any more.
  function reloadOutdated() {
    if (reads) { return; }
    Object.keys(stores).forEach(function (id) {
      var store = stores[id];
      if (store.running) { return; }
      delete stores[id];
      // (without the field the activity was deleted or is executed immediately)
      if (store.outdated && fields(id).number) { win.ReloadSingleDestination(id); }
    });
  }

  function send(id) {
    var store = stores[id];
    var value = store.next;
    store.next = null;
    store.running = true;
    win.iseSingleDestination.SetValueParam(id, value, function (stored) {
      if (store.next !== null) { send(id); return; }
      store.running = false;
      if (!stored) { store.outdated = true; }
      reloadOutdated();
    });
  }

  function queue(id, value) {
    var store = stores[id] = stores[id] || { running: false, next: null, outdated: false };
    store.next = value;
    if (replacing) { store.outdated = true; }
    if (!store.running) { send(id); }
  }

  delay.readStarted = function (isNew) {
    reads++;
    if (!isNew) { replacing++; }
    Object.keys(stores).forEach(function (id) { stores[id].outdated = true; });
  };

  delay.readDone = function (isNew) {
    reads--;
    if (!isNew) { replacing--; }
    reloadOutdated();
  };

  delay.setTooltips = function (container) {
    win.jQuery(container).find('.programDelay').attr('title', delay.limits());
  };
})(window);
