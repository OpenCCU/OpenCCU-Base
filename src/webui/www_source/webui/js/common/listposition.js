/**
 * listposition.js
 **/

/**
 * Keeps the scroll position of a page while another page is shown.
 *
 * Every page is written into #content, so its scroll position is lost when it
 * is left. ListPosition remembers the position of the pages the user came
 * from, as the browser does for its history: a page that is opened again
 * (Back, OK or Cancel of a page opened from it, or a reload) gets its position
 * back, and the pages opened after it are forgotten. A page opened from the
 * main menu or from one of the OVERVIEW_PAGES starts at the top. The positions
 * are only kept in memory.
 *
 * A position is the first visible row of a list (tr with an id) and its
 * distance to the top, so it also fits after rows above it were added or
 * removed. The offset in pixels is used if that row is gone or hidden. A list
 * wider than the page also keeps its horizontal position.
 **/
ListPosition = new function()
{
  // pages with links to the lists: the way back ends there
  var OVERVIEW_PAGES = [
    "/pages/tabs/startpage.htm",
    "/pages/tabs/control.htm",
    "/pages/tabs/admin/linkprog.htm",
    "/pages/tabs/admin/systemconfig.htm",
    "/pages/tabs/user/systemConfigUser.htm"
  ];

  // Prototype runs the scripts of loaded content after 10 ms (Function.defer);
  // many lists are hidden until then. A timer with the same delay that is set
  // later runs right after them, before the browser shows the list at the top.
  var SCRIPT_DELAY = 10;

  var m_entries = [];          // {key, part, areas} of the pages left, the last one at the end
  var m_key = null;            // the page shown, null if none or if it is not to be remembered
  var m_node = null;           // first element of the page shown, see leave()
  var m_pending = null;        // entry of the page shown until its position is set
  var m_isLoaded = false;      // contentLoaded() was called for the page shown
  var m_part = null;           // the part of the page shown, see partLoading()
  var m_isPartLoading = false; // this part is loading
  var m_partShown = null;      // the part whose content is shown, see partLoaded()
  var m_page = 0;              // number of the page shown, see show()
  var m_partRequest = 0;       // number of the last request for a part, see partLoading()
  var m_isMenu = false;        // an action of the main menu is running

  // Returns the first visible row of a scroll area below its sticky head.
  var getAnchor = function(area)
  {
    var rows = area.querySelectorAll("tr[id]");
    var areaTop = area.getBoundingClientRect().top;
    var head = area.querySelector("table.StickyHeader > thead");
    // the head stops below the top of the area (style.css)
    var top = (head !== null) ? head.getBoundingClientRect().bottom : areaTop;
    for (var i = 0; i < rows.length; i++)
    {
      var rect = rows[i].getBoundingClientRect();
      if ((rect.height > 0) && (rect.bottom > top) && !rows[i].closest("thead"))
      {
        return {id: rows[i].id, offset: rect.top - areaTop};
      }
    }
    return null;
  };

  // Returns the positions of the scroll areas of the page that are scrolled.
  var getAreas = function()
  {
    var content = $("content");
    var elements = [content].concat(Array.from(content.querySelectorAll("div[id]")));
    return elements.filter(function(element) {
      return (element.scrollTop > 0) || (element.scrollLeft > 0);
    }).map(function(element) {
      // a list at the top stays there, also if there is a new first row
      var anchor = (element.scrollTop > 0) ? getAnchor(element) : null;
      return {id: element.id, top: element.scrollTop, left: element.scrollLeft, anchor: anchor};
    });
  };

  // Scrolls the areas of the page to the positions of m_pending.
  var restore = function()
  {
    if (m_pending === null) { return; }
    m_pending.areas.forEach(function(position) {
      var area = $(position.id);
      if (!area) { return; }
      var row = (position.anchor !== null) ? $(position.anchor.id) : null;
      var rect = (row && area.contains(row)) ? row.getBoundingClientRect() : null;
      if ((rect !== null) && (rect.height > 0))
      {
        area.scrollTop += rect.top - area.getBoundingClientRect().top - position.anchor.offset;
      }
      else
      {
        area.scrollTop = position.top;
      }
      area.scrollLeft = position.left;
    });
  };

  /**
   * Runs an action of the main menu: if it opens a page, that page starts at
   * the top and all positions are forgotten.
   **/
  this.runMenuAction = function(action)
  {
    m_isMenu = true;
    try     { action(); }
    finally { m_isMenu = false; }
  };

  /**
   * Called before the content of the page shown is replaced: remembers its
   * position.
   **/
  this.leave = function()
  {
    var key = m_key;
    m_key = null;
    if (m_isMenu)
    {
      m_entries = [];
    }
    // While a part is loading, the page still shows the rows of the part
    // before: their position does not fit to the part selected.
    else if (m_isPartLoading && (m_pending === null)) {}
    // m_node is gone if the page has replaced #content by itself
    else if ((key !== null) && (m_node !== null) && $("content").contains(m_node))
    {
      // a page left before its position was set keeps the old one
      m_entries.push((m_pending !== null) ? m_pending : {key: key, part: m_part, areas: getAreas()});
    }
    m_node = null;
    m_pending = null;
    m_partRequest++; // answers for the page left are ignored
  };

  /**
   * The page shown now is not remembered when it is left, so it starts at the
   * top when it is loaded again, e.g. with another sort order.
   **/
  this.forget = function()
  {
    m_key = null;
  };

  /**
   * Called when a page was written into #content. key names the page and its
   * arguments. A page opened with startAtTop does not get its position back.
   * Returns the number of the page for contentLoaded().
   **/
  this.show = function(key, startAtTop)
  {
    var index = m_entries.findIndex(function(entry) { return (entry.key === key); });
    m_pending = null;
    if (index >= 0)
    {
      if (!startAtTop) { m_pending = m_entries[index]; }
      m_entries.length = index;
    }
    if (OVERVIEW_PAGES.indexOf(key) >= 0) { m_entries = []; }
    m_key = key;
    m_node = $("content").firstElementChild;
    m_isLoaded = false;
    m_part = null;
    m_isPartLoading = false;
    m_partShown = null;
    m_partRequest++;
    if (m_pending !== null) { window.setTimeout(restore, SCRIPT_DELAY); }
    return ++m_page;
  };

  /**
   * Called when the scripts of the page have run and its filters are set.
   * page is the number returned by show(): the call for a page that was
   * replaced meanwhile is ignored.
   **/
  this.contentLoaded = function(page)
  {
    if (page !== m_page) { return; }
    m_isLoaded = true;
    restore();
    if (!m_isPartLoading) { m_pending = null; }
  };

  /**
   * Returns the part of the page shown, null if it has none.
   **/
  this.getPart = function()
  {
    return m_part;
  };

  /**
   * Called when a page starts to load a part of its content by itself, e.g.
   * the channels of the room id: the position is set again when partLoaded()
   * was called. If the page shows another part than before, it starts at the
   * top. Returns the number of the request for partLoaded().
   **/
  this.partLoading = function(id)
  {
    if ((m_pending !== null) && (m_pending.part !== String(id)))
    {
      m_pending.areas.forEach(function(position) {
        var area = $(position.id);
        if (area) { area.scrollTop = 0; area.scrollLeft = 0; }
      });
      m_pending = null;
    }
    m_part = String(id);
    m_isPartLoading = true;
    return ++m_partRequest;
  };

  /**
   * Called with the answer to the request for a part: writes it into the
   * element id and runs its scripts. The answer is ignored if another page or
   * part was opened since the request, so an answer that comes late does not
   * replace the part shown. Another part than the one shown before starts at the
   * top: the scroll areas around the element id are not replaced with it.
   **/
  this.partLoaded = function(request, id, html)
  {
    var element = $(id);
    if ((request !== m_partRequest) || !element) { return; }
    element.update(html.stripScripts());
    if ((m_pending === null) && (m_partShown !== m_part))
    {
      for (var area = element; area && (area !== $("content")); area = area.parentNode)
      {
        area.scrollTop = 0;
      }
    }
    m_partShown = m_part;
    window.setTimeout(function() {
      // another page or part was opened since the request
      if (request !== m_partRequest) { return; }
      try { html.evalScripts(); }
      finally
      {
        if (request === m_partRequest)
        {
          m_isPartLoading = false;
          restore();
          if (m_isLoaded) { m_pending = null; }
        }
      }
    }, SCRIPT_DELAY);
  };
}();
