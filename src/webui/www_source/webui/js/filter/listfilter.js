/**
 * listfilter.js
 **/

/**
 * Konstruktor. ListFilter
 **/
ListFilter = Class.create({
  
  /**
   * Konstruktor
   **/
  initialize: function(name, list, callback)
  {
    this.name     = name;
    this.callback = callback;
    this.id       = name.replace(/\./g, "_");
    // Entries of its own: the rooms and functions are the same objects for all
    // filters, but each filter has its own selection. It is still there when
    // the page or dialog is opened again.
    var selection = ListFilter.selections[this.id] || [];
    this.list = [];
    for (var i = 0, len = list.length; i < len; i++)
    {
      this.list.push({
        id       : list[i].id,
        name     : list[i].name,
        _selected: (selection.indexOf(String(list[i].id)) !== -1)
      });
    }
    this.formId   = this.id + "Form";
    var self = this;
    function fltrHandler() {
      self.restoreFilters();
      eQ3.HomeMatic.Event.unsubscribe('DeviceListPageLoaded', fltrHandler);
    }
    eQ3.HomeMatic.Event.subscribe('DeviceListPageLoaded', fltrHandler);
  },

  /**
   * Returns the check boxes of the form as a list. form.values is the element
   * itself if there is only one, e.g. "(no room)" without any rooms.
   **/
  getCheckboxes: function()
  {
    return $(this.formId).querySelectorAll('input[name="values"]');
  },

  restoreFilters: function() {
    var filterValues = null;
    try { filterValues = localStorage.getItem(this.id); } catch (e) {}
    if(filterValues) {
      try {
        filterValues = JSON.parse(filterValues);
        if (!$(this.formId)) { return; }
        var values = this.getCheckboxes();
        for (var i = 0, len = values.length; i < len; i++) {
         if(filterValues.indexOf(values[i].value) !== -1) {
            values[i].checked = true;
          }
        }
        this.set();
      } catch(e) { console.log(e); }
    }
  },

  /**
   * Prüft, ob der Filter aktiv ist
   **/
  isSet: function()
  {
    for (var i = 0, len = this.list.length; i < len; i++)
    {
      if (true === this.list[i]._selected) { return true; }
    }
    return false;
  },
  
  /**
   * Wählt ein Listenelement aus
   **/
  select: function(id, selected)
  {
    for (var i = 0, len = this.list.length; i < len; i++)
    {
      if (id == this.list[i].id) 
      {
        this.list[i]._selected = selected;
        break;
      }
    }
  },
  
  /**
   * Prüft, ob ein Listenelement ausgewählt ist
   **/
  isSelected: function(id)
  {
    for (var i = 0, len = this.list.length; i < len; i++)
    {
      if (id == this.list[i].id) { return (true === this.list[i]._selected); }
    }
    return false;
  },
    
  /**
   * Shows the filter, in the sticky head of a list inside the visible area of
   * the list (ListFilter.fitToList()).
   **/
  show: function()
  {
    var wrapper = $(this.id);
    var form = $(this.formId);
    if (!wrapper || !form) { return; }
    wrapper.show();
    ListFilter.fitToList(wrapper, form);
  },

  /**
   * Liefert den HTML-Code des Filters
   **/
  getHTML: function()
  {
    return ListFilter.TEMPLATE.process({
      list  : this.list,
      isSet : this.isSet(),
      name  : this.name,
      id    : this.id,
      formId: this.formId
    });
  },
   
  matchString: function(str)
  {
    if (false === this.isSet()) { return true; }
    
    for (var i = 0, len = this.list.length; i < len; i++)
    {
      if (true === this.list[i]._selected) 
      {
        if (this.list[i].name == str) { return true; }
      } 
    }
    return false;
  },
  
  matchStringArray: function(list)
  {
    if (false === this.isSet()) { return true; }
    
    for (var i = 0, len = this.list.length; i < len; i++)
    {
      if (true === this.list[i]._selected) 
      {
        var name = this.list[i].name;
        if (0 <= list.indexOf(name)) { return true; }
      } 
    }
    return false;
  },
  
  matchArray: function(list)
  {
    if (false === this.isSet()) { return true; }
    
    for (var i = 0, len = this.list.length; i < len; i++)
    {
      if (true === this.list[i]._selected) 
      {
        var id = this.list[i].id;
        if ((id === ListFilter.NONE_ID) && (list.length === 0)) { return true; }
        for (var j = 0; j < list.length; j++)
        {
          if (list[j].id == id) { return true; }
        }
      } 
    }
    return false;
  },
  
  /**
   * Schließt den Filter und ruft die Callback-Funktion auf
   **/
  set: function()
  {
    if ($(this.formId))
    {
      var values = this.getCheckboxes();
      var filterValues = [];

      for (var i = 0, len = values.length; i < len; i++)
      {
        this.select(values[i].value, values[i].checked);
        if(values[i].checked) filterValues.push(values[i].value);
      }

      if ($(this.id))    {
        $(this.id).hide();
        try {jQuery("#"+ this.id).draggable("destroy");} catch (e) {}
      }
      ListFilter.selections[this.id] = filterValues;
      // JSON.stringify encodes an array twice???
      try { localStorage.setItem(this.id, JSON.parse(JSON.stringify(filterValues))); } catch (e) {}
      if (this.callback) { this.callback(); }
    }
  },
  
  /**
   * Schließt den Filter ohne Änderungen zu übernhemen
   **/
  close: function()
  {
    if ($(this.formId))
    {
      var values = this.getCheckboxes();
      
      for (var i = 0, len = values.length; i < len; i++)
      {
        values[i].checked = this.isSelected(values[i].value);
      }
    }
    
    if ($(this.id))    {
      $(this.id).hide();
      //try {jQuery("#"+ this.id).draggable("destroy");} catch (e) {}
    }
    //try {if (this.callback) { this.callback(); } } catch (e) {};
  },
  
  /**
   * Setzt den Filter zurück
   **/
  reset: function()
  {
    for (var i = 0, len = this.list.length; i < len; i++)
    {
      this.list[i]._selected = false;
    }

    delete ListFilter.selections[this.id];
    try { localStorage.removeItem(this.id); } catch (e) {}
    this.close();
  }
  
});

// the selected entries of each filter, until the WebUI is loaded again
ListFilter.selections = {};

// id of the entry for objects without any room or function
ListFilter.NONE_ID = "NONE";

/**
 * Returns the list for a filter of matchArray() with a first entry for the
 * objects that have none of its items, e.g. the channels without a room.
 * nameKey is the translation key of this entry.
 **/
ListFilter.withNone = function(list, nameKey)
{
  return [{id: ListFilter.NONE_ID, name: translateKey(nameKey)}].concat(list);
};

ListFilter.TEMPLATE = TrimPath.parseTemplate(LISTFILTER_JST);

/**
 * In the sticky head of a list (table.StickyHeader in style.css) a filter does
 * not move when the list scrolls: a long one is kept inside the visible area
 * of the list and scrolls its entries. Called with the .FilterBody of a
 * ListFilter or StringFilter when it is shown and when the list changes its
 * size.
 **/
ListFilter.fitToList = function(wrapper, form)
{
  form.style.maxHeight = "";
  form.style.overflowY = "";
  form.style.boxSizing = "";
  form.style.visibility = "";
  if (jQuery(wrapper).closest(".StickyHeader > thead").length === 0) { return; }

  // the element that scrolls the list
  var pane = wrapper.parentNode;
  while (pane && (pane.nodeType === 1) && !/(auto|scroll)/.test(jQuery(pane).css("overflow-y"))) {
    pane = pane.parentNode;
  }
  var bottom = ((pane && (pane.nodeType === 1)) ? pane.getBoundingClientRect().bottom : document.documentElement.clientHeight);
  var space = Math.floor(bottom - form.getBoundingClientRect().top);
  // no room for its border, padding and a line (a list smaller than its head)
  if (space < ListFilter.MIN_SPACE) {
    form.style.visibility = "hidden";
    return;
  }
  var available = space - 10;
  if (form.offsetHeight > available) {
    form.style.boxSizing = "border-box";
    // at least 60px, unless the list leaves less space below the head
    form.style.maxHeight = Math.min(Math.max(available, 60), space) + "px";
    form.style.overflowY = "auto";
  }
};

// smallest space below the head of a list in which a filter is shown (px)
ListFilter.MIN_SPACE = 20;

/**
 * Fits the open filters in container (e.g. a dialog that was resized) to
 * their lists again.
 **/
ListFilter.fitVisible = function(container)
{
  jQuery(container).find(".FilterBodyWrapper").each(function() {
    var form = jQuery(this).children(".FilterBody")[0];
    if ((this.style.display != "none") && form) {
      ListFilter.fitToList(this, form);
    }
  });
};

// (the device list, whose filters are open while the window is resized)
jQuery(window).on("resize", function() {
  ListFilter.fitVisible(document.body);
});
