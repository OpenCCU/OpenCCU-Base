/**
 * linklistfilter.js
 **/

/**
 * Filters of the list of direct links (ic_linkpeerlist.cgi), the same text
 * filters as in the device list (StringFilter).
 *
 * Sorted by sender or receiver, the name and serial number of a channel are
 * merged cells (rowspan) in the row of its first link. They are moved to the
 * first row that is shown and span the rows shown.
 *
 * The links of a single channel or device (opened from the device list) have
 * filters of their own, which are empty when another one is opened. Else the
 * filters set in the list of all links would hide them. The text stored for
 * them is not read again: it may be the one of another channel, opened in
 * another tab of the browser.
 **/
LinkListFilter = new function()
{
  // the columns of the list, null: no filter (the buttons)
  var COLUMNS = ["SenderNameFilter", "SenderAddressFilter", "LinkNameFilter", "LinkDescriptionFilter", null, "ReceiverNameFilter", "ReceiverAddressFilter"];
  var ACTIVE_CLASS = "LinkListFilterActive";
  // not part of the text of a cell: the button to add a link partner
  var BUTTON_CLASS = "CLASS21000";

  var m_view = "AllLinks";
  var m_channel = null; // the channel whose links were shown last
  var m_rows = [];      // {element, columns: [cells], isShown} of the links
  var m_groups = [];    // {cells, isFront, rows} of the merged cells

  /**
   * The filters by name. Those of all links are created when the list is
   * opened, as StringFilter reads the text stored for it then.
   **/
  this.AllLinks = null;
  this.ChannelLinks = null;

  var getTable = function()
  {
    return document.querySelector("#ic_linkpeerlist .LinkListTbl");
  };

  var createFilters = function(view)
  {
    var filters = {};
    COLUMNS.forEach(function(name) {
      if (name) { filters[name] = new StringFilter("LinkListFilter." + view + "." + name, LinkListFilter.update); }
    });
    return filters;
  };

  var resetFilters = function(filters)
  {
    COLUMNS.forEach(function(name) { if (name) { filters[name].reset(); } });
  };

  // The text of a cell as it is shown.
  var getText = function(node)
  {
    if (node.nodeType === 3) { return node.nodeValue; }
    if ((node.nodeType !== 1) || (node.tagName === "SCRIPT") || node.classList.contains(BUTTON_CLASS)) { return ""; }
    return Array.from(node.childNodes).map(getText).join(" ");
  };

  var normalize = function(text)
  {
    return text.replace(/[\s\u00a0]+/g, " ").trim();
  };

  // Reads the links of the table and which cells they share.
  var readRows = function(table)
  {
    m_rows = [];
    m_groups = [];
    var group = null;
    Array.from(table.tBodies[0].rows).forEach(function(row) {
      var cells = Array.from(row.cells);
      // (the text shown if there are no links)
      if (cells.length === 1) { return; }

      if (cells.length === COLUMNS.length)
      {
        var merged = cells.filter(function(cell) { return cell.hasAttribute("rowspan"); });
        group = null;
        if (merged.length > 0)
        {
          group = {cells: merged, isFront: (merged[0] === cells[0]), rows: []};
          m_groups.push(group);
        }
      }
      else if (group)
      {
        cells = group.isFront ? group.cells.concat(cells) : cells.concat(group.cells);
      }

      var entry = {element: row, columns: cells, isShown: true};
      if (group) { group.rows.push(entry); }
      m_rows.push(entry);
    });
  };

  // Moves the merged cells to the first row shown.
  var updateGroup = function(group)
  {
    var shown = group.rows.filter(function(row) { return row.isShown; });
    if (shown.length === 0) { return; }
    var first = shown[0].element;
    if (group.cells[0].parentNode !== first)
    {
      var before = group.isFront ? first.firstChild : null;
      group.cells.forEach(function(cell) { first.insertBefore(cell, before); });
    }
    group.cells.forEach(function(cell) { cell.rowSpan = shown.length; });
  };

  // Shows the links that match all filters.
  var updateRows = function()
  {
    var filters = LinkListFilter[m_view];
    m_rows.forEach(function(row) {
      row.isShown = COLUMNS.every(function(name, column) {
        return !name || filters[name].match(normalize(getText(row.columns[column])));
      });
      row.element.style.display = row.isShown ? "" : "none";
    });
    m_groups.forEach(updateGroup);
  };

  // Writes the filter row of the head.
  var updateFilterRow = function(table, filters)
  {
    var row = table.querySelector(".LinkListFilterRow");
    row.innerHTML = COLUMNS.map(function(name) {
      return name ? filters[name].getHTML() : "<th class=\"Filter\">&nbsp;</th>";
    }).join("");
    translateJSTemplate("#ic_linkpeerlist .LinkListFilterRow");

    // the print view (print.js, print.css) shows the texts of the filters set
    var active = Array.from(row.querySelectorAll(".Filter_Active"));
    active.forEach(function(cell) { cell.setAttribute("data-filter", cell.querySelector(".FilterText").value); });
    row.classList.toggle(ACTIVE_CLASS, active.length > 0);
  };

  /**
   * Selects the list that is opened next. options are those of LinkListPage.
   **/
  this.setView = function(options)
  {
    var channel = (options && options.channel) ? [options.iface, options.channel, options.keypair].join(";") : null;
    m_view = channel ? "ChannelLinks" : "AllLinks";
    // (the filters of the same channel are kept)
    if (channel && (channel === m_channel)) { return; }
    this[m_view] = createFilters(m_view);
    if (channel)
    {
      resetFilters(this[m_view]);
      m_channel = channel;
    }
  };

  /**
   * Called when the list was loaded and translated.
   **/
  this.init = function()
  {
    var table = getTable();
    if (!table) { return; }
    if (!this[m_view]) { this[m_view] = createFilters(m_view); }
    readRows(table);
    this.update();
  };

  /**
   * Shows the links that match all filters.
   **/
  this.update = function()
  {
    // (the filters call this function without this)
    var table = getTable();
    if (!table) { return; }
    updateRows();
    updateFilterRow(table, LinkListFilter[m_view]);
  };

  /**
   * Called when a text of the list was filled in later. The filter row stays
   * as it is, a filter may be open.
   **/
  this.refresh = function()
  {
    if (getTable()) { updateRows(); }
  };

  /**
   * Shows all links again.
   **/
  this.reset = function()
  {
    resetFilters(this[m_view]);
    this.update();
  };
}();
