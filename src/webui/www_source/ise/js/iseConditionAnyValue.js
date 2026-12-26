/**
 * Name of the data point of the condition "any value" ("bei jedem Wert", OpenCCU/OpenCCU#1157) of
 * programs: a device can have several data points, so the text alone does not tell which one is meant.
 * - iseConditionAnyValue.labelOptions(container)  the selections of the value in the program editor
 *                                                 and in the print view (esp/sico.inc)
 * - iseConditionAnyValue.labelTexts(container)    the conditions in the program list and in the head
 *                                                 of the program editor (esp/programs.fn,
 *                                                 WriteConditionAnyValue())
 * Both are called after the container was translated and label each entry only once.
 **/
(function (win) {
  'use strict';
  if (win.iseConditionAnyValue) { return; }
  var anyValue = win.iseConditionAnyValue = {};
  // Number of values in a name, "..." stands for further ones.
  var MAX_VALUES = 3;
  // Value of the option "any value": "<id of the data point>:[ANY]".
  var OPTION_ANY = ':[ANY]';
  // Marker of a labeled option. An attribute, not jQuery.data(): it has to survive "innerHTML +=",
  // which adds the further branches of a program and creates all options anew.
  var LABELED = 'data-any-value-labeled';

  // Returns the name of a data point. texts: translated labels of its values. The name is taken from
  // a label like "Fensterzustand: verriegelt". If the labels have no name (e.g. "offen",
  // "geschlossen"), the values themselves are the name ("offen / geschlossen").
  anyValue.name = function (texts) {
    for (var i = 0; i < texts.length; i++) {
      var pos = texts[i].indexOf(': ');
      if (pos > 0) { return texts[i].substr(0, pos); }
    }
    if (texts.length > MAX_VALUES) {
      texts = texts.slice(0, MAX_VALUES).concat('...');
    }
    return texts.join(' / ');
  };

  // Returns the name for the option with the value optionValue. options: value and text of the other
  // options of its selection. Values without a name are only used if the selection has other data
  // points, too: otherwise "any value" is unambiguous there.
  anyValue.optionName = function (options, optionValue) {
    var dpPrefix = optionValue.substr(0, optionValue.indexOf(':') + 1);
    var texts = [];
    var otherDPs = false;
    var hasName = false;
    options.forEach(function (option) {
      if (option.value.indexOf(dpPrefix) !== 0) {
        otherDPs = true;
      } else if (option.value.indexOf('[') === -1) {
        texts.push(option.text);
        hasName = hasName || (option.text.indexOf(': ') > 0);
      }
    });
    return (otherDPs || hasName) ? anyValue.name(texts) : '';
  };

  anyValue.labelOptions = function (container) {
    var jQuery = win.jQuery;
    jQuery(container).find("select[name='selectConditionWhen'] option").each(function () {
      var option = jQuery(this);
      var value = String(option.val());
      if ((value.indexOf(OPTION_ANY) === -1) || option.attr(LABELED)) { return; }
      option.attr(LABELED, 'true');
      var name = anyValue.optionName(option.siblings('option').map(function () {
        return { value: String(jQuery(this).val()), text: jQuery(this).text() };
      }).get(), value);
      if (name) { option.text(name + ': ' + option.text()); }
    });
  };

  // The labels of the values are hidden elements in front of the text; they are replaced by the name.
  anyValue.labelTexts = function (container) {
    var jQuery = win.jQuery;
    jQuery(container).find('.conditionAnyValue').each(function () {
      var elem = jQuery(this);
      var values = elem.children('.conditionAnyValueLabel');
      if (!values.length) { return; }
      var name = anyValue.name(values.map(function () { return jQuery(this).text(); }).get());
      values.remove();
      if (name) { elem.text(name + ': ' + elem.text()); }
    });
  };
})(window);
