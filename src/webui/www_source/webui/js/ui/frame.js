/**
 * frame.js
 **/

/**
 * Rahmen für Dialog-Fenster
 **/ 
UI.Frame = Class.create(UI.Container, {

  initialize: function()
  {
    var _this_ = this;
  
    this.m_isEnabled  = true; 
    this.m_components = [];
  
    this.m_contentWidth  = UI.Frame.DEFAULT_CONTENT_WIDTH;
    this.m_contentHeight = UI.Frame.DEFAULT_CONTENT_HEIGHT;

    this.m_element = document.createElement("div");
    this.m_element.className = UI.Frame.CLASS_NAME;
  
    this.m_title = document.createElement("div");
    this.m_title.className = UI.Frame.TITLE_CLASS;
    this.m_title.appendChild(document.createTextNode(UI.Frame.DEFAULT_TITLE));
    Event.observe(this.m_title, "mousedown", function(event) {
        new Drag(_this_.m_element, event); 
    });
    this.m_element.appendChild(this.m_title);
  
    this.m_content = document.createElement("div");
    this.m_content.className = UI.Frame.CONTENT_CLASS;
    this.m_element.appendChild(this.m_content);
  
    this.m_resize();
  },

  /**
   * Aktualisiert die Abmessungen des Frames
   **/
  m_resize: function()
  {
    this.m_width  = this.m_contentWidth  + (2 * UI.Frame.BORDER_SIZE);
    this.m_height = this.m_contentHeight + (3 * UI.Frame.BORDER_SIZE) + UI.Frame.TITLE_HEIGHT;
    
    Element.setStyle(this.m_element, {
      width : this.m_width  + "px",
      height: this.m_height + "px"
    });
    Element.setStyle(this.m_title, {
      top   : UI.Frame.BORDER_SIZE  + "px",
      left  : UI.Frame.BORDER_SIZE  + "px",
      width : this.m_contentWidth   + "px",
      height: UI.Frame.TITLE_HEIGHT + "px",
      lineHeight: UI.Frame.TITLE_HEIGHT + "px"
    });
    Element.setStyle(this.m_content, {
      top   : ((2 * UI.Frame.BORDER_SIZE) + UI.Frame.TITLE_HEIGHT) + "px",
      left  : UI.Frame.BORDER_SIZE + "px",
      width : this.m_contentWidth  + "px",
      height: this.m_contentHeight + "px"
    });
    
    return this;
  },
  
  /**
   * Setzt die Höhe und Breite des Content-Bereichs.
   **/
  setContentSize: function(contentWidth, contentHeight)
  {
    this.m_contentWidth  = parseInt(contentWidth);
    this.m_contentHeight = parseInt(contentHeight);
    
    this.m_resize();
    return this;
  },
  
  /**
   * Liefert die Breite des Content-Bereichs in Pixeln
   **/
  getContentWidth: function()
  {
    return this.m_contentWidth;
  },
  
  /**
   * Liefert die Höhe des Content-Bereichs in Pixeln
   **/
  getContentHeight: function()
  {
    return this.m_contentHeight;
  },
  
  /**
   * Liefert die Gesamtbreite des Frames in Pixlen
   **/
  getWidth: function()
  {
    return this.m_width;
  },
  
  /**
   * Liefert die Gesamthöhe des Frames in Pixeln
   **/
  getHeight: function()
  {
    return this.m_height;
  },
  
  /**
   * Setzt den Titel
   **/
  setTitle: function(title)
  {
    this.m_title.innerHTML = "";
    this.m_title.appendChild(document.createTextNode(title));
    return this;
  },
  
  /**
   * Makes the frame resizable by the grip in its lower right corner (jQuery
   * UI resizable), as enableDialogResize() does for #messagebox. The content
   * area takes the size and scrolls if its components need more space.
   * options:
   *   minWidth, minHeight  smallest size of the content area (px), by
   *                        default the size it has now
   *   onResize             function(contentWidth, contentHeight) laying out
   *                        the components, also called once here
   *   storageKey           the size set by the grip is kept under this key
   *                        and restored, see loadDialogSize()
   * The frame stays within the browser window: the grip may not leave it,
   * and the frame is made smaller and moved back into it if needed, also
   * when the window changes.
   **/
  setResizable: function(options)
  {
    var _this_ = this;
    var opts = jQuery.extend({
      minWidth: this.m_contentWidth,
      minHeight: this.m_contentHeight,
      onResize: null,
      storageKey: null
    }, options);
    // the frame around the content area: border and title
    var extraWidth  = 2 * UI.Frame.BORDER_SIZE;
    var extraHeight = (3 * UI.Frame.BORDER_SIZE) + UI.Frame.TITLE_HEIGHT;

    var applySize = function(width, height) {
      _this_.setContentSize(width - extraWidth, height - extraHeight);
      if (typeof opts.onResize == "function") {
        opts.onResize(_this_.m_contentWidth, _this_.m_contentHeight);
      }
    };

    var element = jQuery(this.m_element);

    // limits of the size of the frame (with border and title)
    var setLimits = function(maxWidth, maxHeight) {
      element.resizable("option", {
        minWidth:  Math.min(opts.minWidth  + extraWidth,  maxWidth),
        minHeight: Math.min(opts.minHeight + extraHeight, maxHeight),
        maxWidth:  maxWidth,
        maxHeight: maxHeight
      });
    };

    // moved back into the window if a part of it is outside
    var keepInWindow = function() {
      var rect = _this_.m_element.getBoundingClientRect();
      if ((rect.left >= 0) && (rect.top >= 0) && (rect.right <= WebUI.getWidth()) && (rect.bottom <= WebUI.getHeight())) { return; }
      var dx = getDialogShiftIntoWindow(rect.left, rect.width,  WebUI.getWidth());
      var dy = getDialogShiftIntoWindow(rect.top,  rect.height, WebUI.getHeight());
      Element.setStyle(_this_.m_element, {
        left: ((parseFloat(_this_.m_element.style.left) || 0) + dx) + "px",
        top:  ((parseFloat(_this_.m_element.style.top)  || 0) + dy) + "px"
      });
    };

    // within the window: smaller if needed (not kept, the size set by the
    // grip stays kept for a larger window), see enableDialogResize()
    var limitToWindow = function() {
      var maxSize = getDialogMaxSize();
      setLimits(maxSize.width, maxSize.height);
      if ((_this_.m_width > maxSize.width) || (_this_.m_height > maxSize.height)) {
        applySize(Math.min(_this_.m_width, maxSize.width), Math.min(_this_.m_height, maxSize.height));
      }
      keepInWindow();
    };

    var onWindowResize = function(event) {
      // the resize events of jQuery UI bubble up to the window as well
      if (event.target !== window) { return; }
      if (!jQuery.contains(document.documentElement, _this_.m_element)) {
        jQuery(window).off("resize", onWindowResize);
        return;
      }
      limitToWindow();
    };

    element.addClass("DialogResizable " + UI.Frame.CLASS_NAME_RESIZABLE).resizable({
      handles: "se",
      minWidth:  opts.minWidth  + extraWidth,
      minHeight: opts.minHeight + extraHeight,
      // the grip may not leave the window
      start: function() {
        var maxSize = getDialogMaxSize();
        var rect = _this_.m_element.getBoundingClientRect();
        setLimits(Math.min(maxSize.width,  WebUI.getWidth()  - DIALOG_VIEWPORT_MARGIN - rect.left),
                  Math.min(maxSize.height, WebUI.getHeight() - DIALOG_VIEWPORT_MARGIN - rect.top));
      },
      resize: function(event, ui) { applySize(ui.size.width, ui.size.height); },
      stop: function(event, ui) {
        applySize(ui.size.width, ui.size.height);
        if (!opts.storageKey) { return; }
        try {
          localStorage.setItem(DIALOG_SIZE_STORAGE_PREFIX + opts.storageKey, _this_.m_width + "x" + _this_.m_height);
        } catch (e) {}
      }
    });
    // the larger grip icon of the jQuery UI theme, the small one is hard to see
    element.children(".ui-resizable-se").removeClass("ui-icon-gripsmall-diagonal-se").addClass("ui-icon-grip-diagonal-se");

    var savedSize = opts.storageKey ?
      loadDialogSize(opts.storageKey, opts.minWidth + extraWidth, opts.minHeight + extraHeight) : null;
    if (savedSize) {
      applySize(savedSize.width, savedSize.height);
    } else {
      applySize(this.m_width, this.m_height);
    }
    // placed for the size it had before: within the window, also when the
    // window changes
    limitToWindow();
    jQuery(window).on("resize", onWindowResize);
    return this;
  },

  _enable: function()
  {
    this.m_isEnabled = true;
    Element.removeClassName(this.m_element, UI.Frame.CLASS_NAME_DISABLED);
    Element.removeClassName(this.m_title, UI.Frame.TITLE_CLASS_DISABLED);
    Element.removeClassName(this.m_content, UI.Frame.CONTENT_CLASS_DISABLED);
    return this;
  },
  
  _disable: function()
  {
    this.m_isEnabled = false;
    Element.addClassName(this.m_element, UI.Frame.CLASS_NAME_DISABLED);
    Element.addClassName(this.m_title, UI.Frame.TITLE_CLASS_DISABLED);
    Element.addClassName(this.m_content, UI.Frame.CONTENT_CLASS_DISABLED);
    return this;
  }
  
}); 

/**
 * Konstanten
 **/
UI.Frame.DEFAULT_CONTENT_WIDTH  = 320; 
UI.Frame.DEFAULT_CONTENT_HEIGHT = 240;
UI.Frame.DEFAULT_TITLE = "UI.Frame";
UI.Frame.TITLE_HEIGHT = 20;
UI.Frame.BORDER_SIZE = 2;
UI.Frame.CLASS_NAME    = "UIFrame";
UI.Frame.CLASS_NAME_RESIZABLE = "UIFrameResizable";
UI.Frame.TITLE_CLASS   = "UIFrameTitle";
UI.Frame.CONTENT_CLASS = "UIFrameContent";
UI.Frame.CLASS_NAME_DISABLED = "UIFrameDisabled";
UI.Frame.TITLE_CLASS_DISABLED = "UIFrameTitleDisabled";
UI.Frame.CONTENT_CLASS_DISABLED = "UIFrameContentDisabled";
