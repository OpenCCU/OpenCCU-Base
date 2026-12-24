/**
 * Groups of programs and system variables (OpenCCU/OpenCCU#328, OpenCCU/OpenCCU#932). ReGa keeps
 * them in the collection ID_GROUPINGS (ReGaHss R1.00.0388.0283 and later, OpenCCU/OpenCCU#4836),
 * see esp/groupings.fn.
 * The lists of programs and system variables (Programme, Einstellungen > Systemvariablen and both
 * lists of "Status und Bedienung") pass the groups of WriteGroupingsData() to setData() and their
 * rows to applyToList(): it fills the column of the groups and the keys of the sort
 * (item.groups) and of the group filter (item.groupIds, see FIL_GROUPS in iseFilter.js).
 * initView() adds the group view, which shows the rows of a list below the heads of their groups.
 * The dialogs to manage the groups (openEditor), to put an object into groups (openAssign) and
 * to choose the members of a group (openMembers) send their changes to esp/groupings.htm.
 * All names are shown as text.
 **/
(function (win) {
  'use strict';
  if (win.iseGroupings) { return; }
  var groupings = win.iseGroupings = {};

  // Key of the objects in no group in the group filter (item.groupIds).
  groupings.NONE_ID = 'none';
  // Separator of the names in the column of the groups and in its sort key.
  var NAME_SEPARATOR = ', ';
  // Separator of the IDs in a request: a tab in the ReGa string literal.
  var REGA_ID_SEPARATOR = '\\t';
  // Answer of a request that succeeded, and the separator of a value after it.
  var ANSWER_OK = 'true';
  var ANSWER_SEPARATOR = '|';
  // Kinds of members, as esp/groupings.fn names them.
  var KIND_PROGRAMS = 'programs';
  var KIND_SYSVARS = 'sysvars';
  // Prefixes of the ids of the checkboxes: group filter, dialog to assign groups, dialog of the
  // members.
  var FILTER_CHECKBOX_PREFIX = 'gf';
  var ASSIGN_CHECKBOX_PREFIX = 'ga';
  var MEMBER_CHECKBOX_PREFIX = 'gm';
  // Prefixes of the localStorage keys of the group view, the ID of the page follows: whether it is
  // shown, and the IDs of its collapsed groups.
  var VIEW_STORAGE_PREFIX = 'iseGroupingsView_';
  var COLLAPSED_STORAGE_PREFIX = 'iseGroupingsCollapsed_';
  var IMG_EXPAND = '/ise/img/plus.png';
  var IMG_COLLAPSE = '/ise/img/minus.png';
  // Same order as the sort of the lists (iseSortMultiArray in functions.js).
  var collator = new win.Intl.Collator(undefined, {numeric: true, sensitivity: 'base'});

  // The groups of the page, sorted by name: {id, name, members: {<id>: true}}.
  var groups = [];
  // The rows given to applyToList().
  var listItems = [];
  // The dialog to manage the groups changed something; the list is loaded again when it closes.
  var editorChanged = false;
  // The dialog of the members was opened from the dialog to manage the groups.
  var membersFromEditor = false;
  // Object in the dialog to assign groups: {id, name}.
  var assignObject = null;
  // Group and kind in the dialog of the members: {id, kind}.
  var membersOf = null;
  // IDs checked in the dialog to assign groups or in the dialog of the members when it was opened.
  var checkedBefore = [];
  // Group view of the list, see initView().
  var view = null;

  // Translated text.
  function tr(key) { return win.translateKey(key); }
  // Replaces the placeholders %s of a text one after the other; a value is taken as it is, also
  // with "%s" or "$" in it.
  function fill(text) {
    var values = Array.prototype.slice.call(arguments, 1);
    return text.replace(/%s/g, function (placeholder) { return values.length ? String(values.shift()) : placeholder; });
  }
  function byName(a, b) { return collator.compare(a.name, b.name); }
  // URL of the requests.
  function requestUrl() { return '/esp/groupings.htm?sid=' + win.SessionId; }
  // A string literal of a ReGa script.
  function regaString(value) { return '"' + win.ReGa.escapeString(value) + '"'; }
  // An ID of an object as digits only.
  function regaId(id) { return String(parseInt(id, 10) || 0); }

  // Sends a request, done(answer) gets the answer without surrounding white space.
  function send(pb, done) {
    new win.Ajax.Request(requestUrl(), {
      postBody: win.ReGa.encode(pb),
      onComplete: function (t) {
        var answer = String(t.responseText).trim();
        if (win.dbg) { win.alert(answer); }
        done(answer);
      }
    });
  }

  // The value of the answer "true|<value>" of a request that succeeded, otherwise null.
  function answerValue(answer) {
    var prefix = ANSWER_OK + ANSWER_SEPARATOR;
    return (answer.indexOf(prefix) === 0) ? answer.slice(prefix.length) : null;
  }

  // Whether this dialog (dlgPopup when its request was sent) is still open.
  function isOpen(dialog) { return (win.dlgPopup === dialog) && !!document.getElementById('messagebox'); }

  // A change was saved by this dialog: calls inDialog() if it is still open. Otherwise the answer
  // must not touch the dialog or page shown now: the groups are read again by the dialog to manage
  // them, unless a name is edited there, or by the list. If the user left the list meanwhile (e.g.
  // for the program editor), nothing is loaded again: a list reads the groups when it is opened.
  function changeSaved(dialog, inDialog) {
    if (isOpen(dialog)) { inDialog(); return; }
    var editor = document.getElementById('groupingTable');
    if (!editor) {
      if (view && document.body.contains(view.table)) { win.reloadPage(); }
      return;
    }
    editorChanged = true;
    if (!editor.querySelector('input')) { reopenEditor(); }
  }

  // Tells that a change was not saved.
  function showError() {
    var dlg = new win.YesNoDialog(tr('dialogHint'), tr('lblGroupingError'), function () {});
    dlg.btnNoHide();
    dlg.btnTextYes(tr('btnOk'));
  }

  // A new element with text.
  function element(tag, className, text) {
    var el = document.createElement(tag);
    if (className) { el.className = className; }
    if (text !== undefined) { el.textContent = text; }
    return el;
  }

  // An element that is used like a button, also with the keyboard (see functions.js).
  function buttonElement(tag, className, text, onClick) {
    var el = element(tag, className, text);
    el.setAttribute('role', 'button');
    el.setAttribute('tabindex', '0');
    if (onClick) { el.onclick = onClick; }
    return el;
  }

  // A button of the WebUI (StdButton) that calls onClick.
  function button(text, onClick) { return buttonElement('div', 'StdButton', text, onClick); }

  // Text in a cell that reacts to clicks: it can be pressed with the keyboard, its click reaches
  // the cell. An empty text gets a space, so that its focus is seen.
  function buttonText(cell, text, title) {
    var el = buttonElement('span', '', text || '\u00a0');
    if (!text) { el.setAttribute('aria-label', title); }
    cell.title = title;
    cell.textContent = '';
    cell.appendChild(el);
  }

  // A row of a dialog: checkbox and its label.
  function checkboxRow(id, label, checked, className) {
    var row = element('tr', className || 'popupWhiteCells');
    var cellBox = element('td');
    var box = element('input');
    box.type = 'checkbox';
    box.id = id;
    box.checked = checked;
    cellBox.appendChild(box);
    var cellName = element('td');
    var lbl = element('label', '', label);
    lbl.htmlFor = id;
    cellName.appendChild(lbl);
    row.appendChild(cellBox);
    row.appendChild(cellName);
    return row;
  }

  // The checked checkboxes with this id prefix below the element as list of IDs.
  function checkedIds(container, prefix) {
    var ids = [];
    jQuery(container).find('input[type=checkbox]').each(function () {
      if (this.checked && (this.id.indexOf(prefix) === 0)) { ids.push(this.id.slice(prefix.length)); }
    });
    return ids;
  }

  // The parameters add and remove of a request: the checkboxes changed since the dialog was
  // opened, '' without a change. The rest is not sent, so a change made meanwhile elsewhere (and
  // members the dialog does not show) is kept.
  function changedIds(ids) {
    var add = ids.filter(function (id) { return checkedBefore.indexOf(id) < 0; });
    var remove = checkedBefore.filter(function (id) { return ids.indexOf(id) < 0; });
    if (!add.length && !remove.length) { return ''; }
    return 'string add = "' + add.map(regaId).join(REGA_ID_SEPARATOR) + '";' +
      'string remove = "' + remove.map(regaId).join(REGA_ID_SEPARATOR) + '";';
  }

  // Reads and writes a value (as JSON) of the localStorage; no arrays, Prototype.js makes
  // JSON.stringify() write them as text.
  function load(key) {
    try { return JSON.parse(win.localStorage.getItem(key)); } catch (e) { return null; }
  }
  function store(key, value) {
    try { win.localStorage.setItem(key, JSON.stringify(value)); } catch (e) {}
  }

  /*---------------------------------*/
  /*-----   Data of the page    -----*/
  /*---------------------------------*/

  // Takes the groups of esp/groupings.fn::WriteGroupingsData().
  groupings.setData = function (list) {
    groups = (list || []).map(function (g) {
      var members = {};
      String(g.members).split(',').forEach(function (id) { if (id) { members[id] = true; } });
      return {id: String(g.id), name: String(g.name), members: members};
    });
    groups.sort(byName);
  };

  // The groups of the object id, sorted by name.
  groupings.groupsOf = function (id) {
    id = String(id);
    return groups.filter(function (g) { return g.members[id] === true; });
  };

  // Fills the column of the groups (cell <trid>_groups) of the rows and their keys of the sort
  // (groups) and of the group filter (groupIds). assign: a click on the cell opens the dialog to
  // assign groups (lists of the administrator).
  groupings.applyToList = function (items, assign) {
    listItems = items || [];
    listItems.forEach(function (item) {
      var list = groupings.groupsOf(item.id);
      item.groups = list.map(function (g) { return g.name; }).join(NAME_SEPARATOR);
      item.groupIds = list.length ? list.map(function (g) { return g.id; }) : [groupings.NONE_ID];
      var cell = document.getElementById(item.trid + '_groups');
      if (!cell) { return; }
      cell.textContent = item.groups;
      if (assign) {
        cell.style.cursor = 'pointer';
        buttonText(cell, item.groups, tr('lblGroupingAssign'));
        cell.onclick = function () { groupings.openAssign(item.id); };
      }
    });
  };

  /*---------------------------------*/
  /*-----   Group view          -----*/
  /*---------------------------------*/

  // Prepares the group view of the list given to applyToList() and shows it if it was shown last
  // time. tableId: table of the list, filter: its iseFilter, kind: kind of its rows. If the list has
  // a column of the actions (#groupingActionColumn, lists of the administrator), the heads of the
  // groups have the button to choose the members there. Called when the page and its footer
  // (#btnGroupingView) are complete; updateTable() of the page calls updateView().
  groupings.initView = function (tableId, filter, kind) {
    var actionHead = document.getElementById('groupingActionColumn');
    view = {
      table: document.getElementById(tableId),
      filter: filter,
      kind: kind,
      actionColumn: actionHead ? actionHead.cellIndex : -1,
      // (sorting changes the array of the page before the list is loaded again)
      items: listItems.slice(),
      on: load(VIEW_STORAGE_PREFIX + filter.pageID) === true,
      collapsed: load(COLLAPSED_STORAGE_PREFIX + filter.pageID) || {}
    };
    showViewButton();
    groupings.updateView();
  };

  // The button in the footer names the view it changes to.
  function showViewButton() {
    var btn = document.getElementById('btnGroupingView');
    if (btn) { btn.textContent = tr(view.on ? 'footerBtnListView' : 'footerBtnGroupingView'); }
  }

  // Changes between the list and the group view.
  groupings.toggleView = function () {
    view.on = !view.on;
    store(VIEW_STORAGE_PREFIX + view.filter.pageID, view.on);
    showViewButton();
    if (!view.on) {
      var body = view.table.tBodies[0];
      removeViewRows();
      view.items.forEach(function (item) { body.appendChild(document.getElementById(item.trid)); });
    }
    win.updateTable();
  };

  // Removes the heads and references of the group view.
  function removeViewRows() {
    jQuery(view.table.tBodies[0]).children('.GroupingHead, .GroupingReference').remove();
  }

  // Expands or collapses the group id; groups that no longer exist are not stored again.
  function setCollapsed(id, collapse) {
    var known = {};
    groups.map(function (g) { return g.id; }).concat(groupings.NONE_ID).forEach(function (gid) {
      if ((gid === id) ? collapse : (view.collapsed[gid] === true)) { known[gid] = true; }
    });
    view.collapsed = known;
    store(COLLAPSED_STORAGE_PREFIX + view.filter.pageID, known);
    win.updateTable();
  }

  // A row of the group view that starts with a cell with this content over count columns.
  function viewRow(className, content, count) {
    var row = element('tr', className);
    var cell = element('td');
    cell.colSpan = count;
    cell.appendChild(content);
    row.appendChild(cell);
    return row;
  }

  // The head of a group: name and number of the rows shown, a click expands or collapses it.
  function headRow(g, count, columns) {
    var collapsed = (view.collapsed[g.id] === true);
    var toggle = buttonElement('div', 'GroupingToggle', '', function () { setCollapsed(g.id, !collapsed); });
    toggle.setAttribute('aria-expanded', String(!collapsed));
    var img = element('img');
    img.src = collapsed ? IMG_EXPAND : IMG_COLLAPSE;
    img.alt = '';
    toggle.appendChild(img);
    toggle.appendChild(document.createTextNode(g.name + ' (' + count + ')'));
    var manage = (view.actionColumn > 0) && (g.id !== groupings.NONE_ID);
    var row = viewRow('GroupingHead', toggle, manage ? view.actionColumn : columns);
    if (manage) {
      var cell = element('td');
      cell.appendChild(button(tr('btnGroupingManage'), function () { groupings.openMembers(g.id, view.kind); }));
      row.appendChild(cell);
      // the columns behind the actions
      if (view.actionColumn < columns - 1) {
        var rest = element('td');
        rest.colSpan = columns - 1 - view.actionColumn;
        row.appendChild(rest);
      }
    }
    return row;
  }

  // The reference to an object whose row stands in the group g, a click on its name goes there.
  function referenceRow(item, g, columns) {
    var name = buttonElement('span', 'GroupingToggle', item.name, function () {
      if (view.collapsed[g.id]) { setCollapsed(g.id, false); }
      document.getElementById(item.trid).scrollIntoView({block: 'center'});
    });
    var row = viewRow('GroupingReference', name, 1);
    var cell = element('td', '', fill(tr('lblGroupingSee'), g.name));
    cell.colSpan = columns - 1;
    row.appendChild(cell);
    return row;
  }

  // Arranges the rows below the heads of their groups. The row of an object, whose elements have
  // IDs (e.g. for the updates of its state), stands in the first of its groups shown, the others
  // refer to it. With a group filter only the chosen groups are shown, otherwise empty ones, too.
  // Within a group, the rows keep the order of the list.
  groupings.updateView = function () {
    if (!view || !view.on) { return; }
    removeViewRows();
    var columns = view.table.rows[0].cells.length;
    var fragment = document.createDocumentFragment();
    var filtered = (view.filter.filGroups !== '');
    // the objects that pass the filters, and the groups the rows stand in, by the IDs of the objects
    var shown = {};
    var placed = {};
    view.items.forEach(function (item) { shown[item.id] = view.filter.objPassFilter(item); });
    groups.concat({id: groupings.NONE_ID, name: tr('lblNoGrouping')}).forEach(function (g) {
      if (filtered && !view.filter.isFilterId(g.id, FIL_GROUPS)) { return; }
      var members = view.items.filter(function (item) { return item.groupIds.indexOf(g.id) >= 0; });
      if ((g.id === groupings.NONE_ID) && !members.length) { return; }
      var expanded = (view.collapsed[g.id] !== true);
      var count = members.filter(function (item) { return shown[item.id]; }).length;
      fragment.appendChild(headRow(g, count, columns));
      if (expanded && !count) {
        fragment.appendChild(viewRow('GroupingReference', document.createTextNode(tr('lblGroupingEmpty')), columns));
      }
      members.forEach(function (item) {
        if (!placed[item.id]) {
          placed[item.id] = g;
          var row = document.getElementById(item.trid);
          row.style.display = (expanded && shown[item.id]) ? '' : 'none';
          fragment.appendChild(row);
        } else if (expanded && shown[item.id]) {
          fragment.appendChild(referenceRow(item, placed[item.id], columns));
        }
      });
    });
    view.table.tBodies[0].appendChild(fragment);
  };

  /*---------------------------------*/
  /*-----   Group filter        -----*/
  /*---------------------------------*/

  // Fills the menu of the group filter (#btnFilterGroupSub): a checkbox for every group and one
  // for the objects in no group, then the buttons. The button "Setzen" has the id
  // btnFilterGroupSet, iseFilter.restoreFilters() presses it.
  groupings.buildFilterMenu = function (fltObj) {
    var sub = document.getElementById('btnFilterGroupSub');
    if (!sub) { return; }
    sub.textContent = '';
    var table = element('table');
    var addRow = function (id, name) {
      var row = element('tr');
      var nameCell = element('td');
      var label = element('label', '', name);
      label.htmlFor = FILTER_CHECKBOX_PREFIX + id;
      nameCell.appendChild(label);
      row.appendChild(nameCell);
      var cell = element('td');
      var box = element('input');
      box.type = 'checkbox';
      box.id = FILTER_CHECKBOX_PREFIX + id;
      cell.appendChild(box);
      row.appendChild(cell);
      table.appendChild(row);
    };
    groups.forEach(function (g) { addRow(g.id, g.name); });
    addRow(groupings.NONE_ID, tr('lblNoGrouping'));
    sub.appendChild(table);
    var setBtn = buttonElement('div', 'FilterSetButton', tr('filterSet'), function () {
      win.setAFilter(fltObj, 'groups');
      win.updateTable();
      jQuery(sub).hide();
    });
    setBtn.id = 'btnFilterGroupSet';
    sub.appendChild(setBtn);
    sub.appendChild(buttonElement('div', 'FilterSetButton', tr('filterClose'), function () { jQuery(sub).hide(); }));
  };

  // The groups checked in the menu of the group filter, separated by tabs.
  groupings.readFilterMenu = function () {
    return checkedIds('#btnFilterGroupSub', FILTER_CHECKBOX_PREFIX).join('\t');
  };

  // Checks the groups of the filter in its menu.
  groupings.checkFilterMenu = function (fltObj) {
    jQuery('#btnFilterGroupSub input[type=checkbox]').each(function () {
      this.checked = fltObj.isFilterId(this.id.slice(FILTER_CHECKBOX_PREFIX.length), FIL_GROUPS);
    });
  };

  // Checks the stored groups of the filter in its menu, the groups that no longer exist have no
  // checkbox. Answers whether the menu exists.
  groupings.restoreFilterMenu = function (ids) {
    var setBtn = document.getElementById('btnFilterGroupSet');
    if (!setBtn) { return false; }
    jQuery('#btnFilterGroupSub input[type=checkbox]').each(function () {
      this.checked = (ids.indexOf(this.id.slice(FILTER_CHECKBOX_PREFIX.length)) >= 0);
    });
    setBtn.click();
    return true;
  };

  /*---------------------------------*/
  /*-----   Manage the groups   -----*/
  /*---------------------------------*/

  // Opens the dialog to manage the groups.
  groupings.openEditor = function () {
    editorChanged = false;
    win.CreatePopup(win.ID_GROUPINGS_EDIT);
  };

  // Shows the dialog to manage the groups again with the current groups.
  function reopenEditor() {
    win.PopupClose();
    win.CreatePopup(win.ID_GROUPINGS_EDIT);
  }

  // Closes the dialog to manage the groups, the list is loaded again after a change.
  groupings.closeEditor = function () {
    win.PopupClose();
    if (editorChanged) {
      editorChanged = false;
      win.reloadPage();
    }
  };

  // Fills the dialog to manage the groups with the groups of
  // esp/groupings.fn::WriteGroupingsEditorData().
  groupings.buildEditor = function (list) {
    var body = document.getElementById('groupingTable');
    if (!body) { return; }
    body.textContent = '';
    list = (list || []).map(function (g) {
      return {id: String(g.id), name: String(g.name), programs: g.programs, sysvars: g.sysvars};
    });
    list.sort(byName);
    if (!list.length) {
      var row = element('tr', 'popupWhiteCells');
      var cell = element('td', '', tr('lblNoGroupings'));
      cell.colSpan = 4;
      row.appendChild(cell);
      row.id = 'groupingNone';
      body.appendChild(row);
    }
    list.forEach(function (g) { body.appendChild(editorRow(g)); });
    // (iseMessageBox centered the dialog before its content was filled in)
    win.centerMessageBox();
  };

  // A row of the dialog to manage the groups.
  function editorRow(g) {
    var row = element('tr', 'popupWhiteCells');
    var nameCell = element('td');
    buttonText(nameCell, g.name, tr('lblGroupingRename'));
    nameCell.onclick = function () { editName(nameCell, g); };
    row.appendChild(nameCell);
    row.appendChild(element('td', '', String(g.programs)));
    row.appendChild(element('td', '', String(g.sysvars)));
    var actions = element('td');
    actions.appendChild(button(tr('btnGroupingPrograms'), function () { openMembersFromEditor(g, KIND_PROGRAMS); }));
    actions.appendChild(button(tr('btnGroupingSysVars'), function () { openMembersFromEditor(g, KIND_SYSVARS); }));
    actions.appendChild(button(tr('btnRemove'), function () { removeGroup(g); }));
    row.appendChild(actions);
    return row;
  }

  // A text field in the cell; save(value) is called with the entered text (Enter or leaving the
  // field), Escape restores the cell.
  function editCell(cell, value, save, restore) {
    if (cell.querySelector('input')) { return; }
    var input = element('input');
    input.type = 'text';
    input.value = value;
    var done = false;
    var finish = function (bSave) {
      if (done) { return; }
      done = true;
      if (bSave) { save(input.value.trim()); } else { restore(); }
    };
    input.onkeydown = function (event) {
      if (event.key === 'Enter') { finish(true); }
      if (event.key === 'Escape') { finish(false); }
    };
    input.onblur = function () { finish(true); };
    input.onclick = function (event) { event.stopPropagation(); };
    cell.textContent = '';
    cell.appendChild(input);
    input.focus();
    input.select();
  }

  // Renames the group g by the text field in its cell.
  function editName(cell, g) {
    var restore = function () { buttonText(cell, g.name, tr('lblGroupingRename')); };
    editCell(cell, g.name, function (name) {
      if ((name === '') || (name === g.name)) { restore(); return; }
      if (!win.isTextAllowed(name, 1)) { restore(); return; }
      cell.textContent = name;
      var dialog = win.dlgPopup;
      send('string action = "RenameGrouping";string id = "' + regaId(g.id) + '";string name = ' + regaString(name) + ';', function (answer) {
        var newName = answerValue(answer);
        if (newName !== null) {
          g.name = newName;
          changeSaved(dialog, function () { editorChanged = true; restore(); });
        } else {
          restore();
          showError();
        }
      });
    }, restore);
  }

  // Adds a row with a text field for the name of a new group.
  groupings.addNewRow = function () {
    var body = document.getElementById('groupingTable');
    if (!body || document.getElementById('groupingNewRow')) { return; }
    jQuery('#groupingNone').remove();
    var row = element('tr', 'popupWhiteCells');
    row.id = 'groupingNewRow';
    var cell = element('td');
    row.appendChild(cell);
    var rest = element('td');
    rest.colSpan = 3;
    row.appendChild(rest);
    body.appendChild(row);
    editCell(cell, '', function (name) {
      if ((name === '') || !win.isTextAllowed(name, 1)) { jQuery(row).remove(); return; }
      cell.textContent = name;
      var dialog = win.dlgPopup;
      send('string action = "CreateGrouping";string name = ' + regaString(name) + ';', function (answer) {
        if (answer === ANSWER_OK) {
          changeSaved(dialog, function () { editorChanged = true; reopenEditor(); });
        } else {
          jQuery(row).remove();
          showError();
        }
      });
    }, function () { jQuery(row).remove(); });
    cell.querySelector('input').placeholder = tr('lblNewGrouping');
  };

  // Deletes the group g after a question; its members are kept.
  function removeGroup(g) {
    var text = fill(tr('dialogQuestionRemoveGrouping'), g.name, g.programs, g.sysvars);
    new win.YesNoDialog(tr('dialogSafetyCheck'), text, function (result) {
      if (result != win.YesNoDialog.RESULT_YES) { return; }
      var dialog = win.dlgPopup;
      send('string action = "DeleteGrouping";string id = "' + regaId(g.id) + '";', function (answer) {
        if (answer === ANSWER_OK) {
          changeSaved(dialog, function () { editorChanged = true; reopenEditor(); });
        } else {
          showError();
        }
      });
    });
  }

  /*---------------------------------*/
  /*-----   Members of a group  -----*/
  /*---------------------------------*/

  // Opens the dialog of the programs (kind "programs") or system variables ("sysvars") of the
  // group id.
  groupings.openMembers = function (id, kind) {
    membersOf = {id: String(id), kind: kind};
    win.CreatePopup((kind === KIND_PROGRAMS) ? win.ID_GROUPINGS_PROGRAMS : win.ID_GROUPINGS_SYSVARS, regaId(id));
  };

  // Opens the dialog of the members instead of the dialog to manage the groups, which comes back
  // when it is closed.
  function openMembersFromEditor(g, kind) {
    win.PopupClose();
    membersFromEditor = true;
    groupings.openMembers(g.id, kind);
  }

  // Closes the dialog of the members; changed: the members were changed.
  groupings.closeMembers = function (changed) {
    win.PopupClose();
    if (membersFromEditor) {
      membersFromEditor = false;
      if (changed) { editorChanged = true; }
      win.CreatePopup(win.ID_GROUPINGS_EDIT);
    } else if (changed) {
      win.reloadPage();
    }
  };

  // Fills the dialog of the members with the data of esp/groupings.fn::WriteGroupingMembersData().
  groupings.buildMembers = function (data) {
    var body = document.getElementById('groupingMemberTable');
    if (!body) { return; }
    if (!data) {
      groupings.closeMembers(false);
      showError();
      return;
    }
    membersOf = {id: String(data.id), kind: data.kind};
    var title = (data.kind === KIND_PROGRAMS) ? 'dialogGroupingPrograms' : 'dialogGroupingSysVars';
    document.getElementById('groupingMembersTitle').textContent = fill(tr(title), data.name);
    body.textContent = '';
    var items = (data.items || []).map(function (item) {
      return {id: String(item.id), name: String(item.name), internal: item.internal === true, member: item.member === true};
    });
    // the members first
    items.sort(function (a, b) { return (b.member - a.member) || byName(a, b); });
    checkedBefore = items.filter(function (item) { return item.member; }).map(function (item) { return item.id; });
    items.forEach(function (item) {
      var label = item.internal ? (item.name + ' (' + tr('lblSystemIntern') + ')') : item.name;
      var row = checkboxRow(MEMBER_CHECKBOX_PREFIX + item.id, label, item.member, item.internal ? 'LightGrayBkg' : '');
      row.setAttribute('data-name', item.name.toLowerCase());
      body.appendChild(row);
    });
    var filter = document.getElementById('groupingMembersFilter');
    filter.oninput = function () {
      var text = filter.value.trim().toLowerCase();
      jQuery(body).children('tr').each(function () {
        var show = (text === '') || (this.getAttribute('data-name').indexOf(text) >= 0);
        this.style.display = show ? '' : 'none';
      });
    };
    // (iseMessageBox centered the dialog before its content was filled in)
    win.centerMessageBox();
    filter.focus();
  };

  // Saves the members checked in the dialog (also those hidden by its filter).
  groupings.saveMembers = function () {
    if (!membersOf) { return; }
    var changes = changedIds(checkedIds('#groupingMemberTable', MEMBER_CHECKBOX_PREFIX));
    if (changes === '') { groupings.closeMembers(false); return; }
    var pb = 'string action = "SetGroupingMembers";string id = "' + regaId(membersOf.id) + '";';
    pb += 'string kind = "' + ((membersOf.kind === KIND_PROGRAMS) ? KIND_PROGRAMS : KIND_SYSVARS) + '";';
    pb += changes;
    var dialog = win.dlgPopup;
    send(pb, function (answer) {
      if (answer === ANSWER_OK) {
        changeSaved(dialog, function () { groupings.closeMembers(true); });
      } else {
        showError();
      }
    });
  };

  /*---------------------------------*/
  /*-----   Groups of an object -----*/
  /*---------------------------------*/

  // Opens the dialog to put the object id of the list into groups.
  groupings.openAssign = function (id) {
    id = String(id);
    var item = listItems.filter(function (it) { return String(it.id) === id; })[0];
    assignObject = {id: id, name: item ? String(item.name) : ''};
    win.CreatePopup(win.ID_GROUPINGS_ASSIGN, regaId(id));
  };

  // Fills the dialog to assign groups: a checkbox for every group of the page.
  groupings.buildAssign = function () {
    var body = document.getElementById('groupingAssignTable');
    if (!body || !assignObject) { return; }
    document.getElementById('groupingAssignTitle').textContent = fill(tr('dialogAssignGroupingsTo'), assignObject.name);
    body.textContent = '';
    if (!groups.length) {
      var row = element('tr', 'popupWhiteCells');
      row.appendChild(element('td', '', tr('lblNoGroupings')));
      body.appendChild(row);
    }
    checkedBefore = groupings.groupsOf(assignObject.id).map(function (g) { return g.id; });
    groups.forEach(function (g) {
      body.appendChild(checkboxRow(ASSIGN_CHECKBOX_PREFIX + g.id, g.name, g.members[assignObject.id] === true));
    });
    // (iseMessageBox centered the dialog before its content was filled in)
    win.centerMessageBox();
  };

  // Saves the groups checked in the dialog and shows them in the list.
  groupings.saveAssign = function () {
    if (!assignObject) { return; }
    var obj = assignObject;
    var ids = checkedIds('#groupingAssignTable', ASSIGN_CHECKBOX_PREFIX);
    var changes = changedIds(ids);
    if (changes === '') { win.PopupClose(); return; }
    var pb = 'string action = "SetObjectGroupings";string id = "' + regaId(obj.id) + '";';
    var dialog = win.dlgPopup;
    send(pb + changes, function (answer) {
      var now = answerValue(answer);
      if (now === null) {
        showError();
        return;
      }
      changeSaved(dialog, function () {
        win.PopupClose();
        // If the object is not in the groups checked here, they were changed elsewhere meanwhile
        // (e.g. a group was deleted or added): the list is loaded again.
        if (now.split('\t').filter(Boolean).sort().join() !== ids.slice().sort().join()) { win.reloadPage(); return; }
        groups.forEach(function (g) {
          if (ids.indexOf(g.id) >= 0) { g.members[obj.id] = true; } else { delete g.members[obj.id]; }
        });
        groupings.applyToList(listItems, true);
        win.updateTable();
      });
    });
  };
})(window);
