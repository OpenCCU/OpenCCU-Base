LinkListPage = new function()
{
  var m_menuId = "MAINMENU_LINKSANDPROGRAMS";
  var m_channel = {}; // iface, channel and keypair of the list opened last, empty: all links
  
  this.enter = function(options)
  {
    var args = "";
    
    MainMenu.select(m_menuId);
    if (typeof(options) != "undefined") 
    {    
      for(key in options)
      {
        args += "&" + key + "=" + options[key];
      }
    }
    m_channel = {};
    if (options && options.channel)
    {
      ["iface", "channel", "keypair"].forEach(function(key) {
        if (typeof(options[key]) != "undefined") { m_channel[key] = options[key]; }
      });
    }
    LinkListFilter.setView(options);
    updateContent("/config/ic_linkpeerlist.cgi", args);
  };
  
  this.leave = function()
  {
  };

  /**
   * Opens the list again, e.g. after a link was edited or deleted: the links
   * of the same channel or device, else all links.
   **/
  this.reopen = function()
  {
    WebUI.enter(LinkListPage, Object.extend({}, m_channel));
  };

  /**
   * Sorts the list by SENDER, LINK or RECEIVER.
   **/
  this.sort = function(sortBy)
  {
    WebUI.enter(LinkListPage, Object.extend({LINKLISTSORTBY: sortBy}, m_channel));
  };

  /**
   * reopen() shows all links: a new link may belong to another channel.
   **/
  this.forgetChannel = function()
  {
    m_channel = {};
  };

}();
