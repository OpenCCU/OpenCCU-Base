/**
 * cp_functions.js
 **/

showAddDeviceCP = function(activate_install_mode)
{
  var path = "/config/";
  if (PLATFORM != "Central") {path = "/configapp/";}
  
  if(activate_install_mode)CreateCPPopup(path + "cp_add_device.cgi", "call_js=rf_install_mode(true);");
  else CreateCPPopup(path + "cp_add_device.cgi");
  dlgPopup.setWidth("925");
};

showDisplayCP = function()
 {
  CreateCPPopup("/config/cp_display.cgi");
};

showSecurityCP = function()
 {
  CreateCPPopup("/config/cp_security.cgi");
};

showNetworkSecurityCP = function()
 {
  CreateCPPopup("/config/cp_cert.cgi");
};

showNetworkCP = function()
 {
  CreateCPPopup("/config/cp_network.cgi");
};
showGeneralSettingsCP = function()
 {
  CreateCPPopup("/pages/jpages/system/StorageSettings/show");
};

showCouplingCP = function()
{
  CreateCPPopup("/pages/jpages/system/Coupling/show");
};

showTimeCP = function() {
  CreateCPPopup("/config/cp_time.cgi");
};

showSoftwareCP = function()
{
  CreateCPPopup("/config/cp_software.cgi");
};

showMaintenanceCP = function()
{
  CreateCPPopup("/config/cp_maintenance.cgi");
};

showAdvancedSettingsCP = function()
{
  CreateCPPopup("/config/cp_advancedsettings.cgi");
};

showNewFirmwareDownload = function() {
  CreateCPPopup("/config/cp_maintenance.cgi", "downloadOnly=1");
};

CreateCPPopup = function(src, pb, errorLbl) {
  dlgPopup = new cpMessageBox(src, pb, errorLbl);

  PopupClose = function() {
    dlgPopup.close();
    if (typeof addOnUninstall != "undefined") {
      reloadPage();
      delete addOnUninstall;
    }
  };
  
  PopupReload = function() {
    dlgPopup.reload();
    dlgPopup.ShowPopup();
  };
  
  dlgPopup.ShowPopup();
};

CreateCPPopup2 = function(src, pb) {
  dlgPopup2 = new cpMessageBox2(src, pb);
  
  Popup2Close = function() {
    dlgPopup2.close();
  };
  
  Popup2Reload = function() {
    dlgPopup2.reload();
    dlgPopup2.ShowPopup();
  };
  
  dlgPopup2.ShowPopup();
  //new Draggable("messagebox");
};

cp_adddev_updater=null;

cpMessageBox = Class.create();

cpMessageBox.prototype =
{
  initialize: function(src, pb, errorLbl)
  {
    if ( $('messagebox') ){
      $("messagebox").hide();
    }

    this.setTopMargin(6);
    this.setLeftMargin(6);
    
    this.setWidth(800);

    this.createMessagebox();
    this.LoadFromFile(src, pb, errorLbl);
  },

  getViewPortDim : function()
  {
    var win = jQuery(window);
    return {"height":win.height(), "width": win.width()};
  },

  setWidth: function(width)
  {
    this.width = width;
    if( $('messagebox') ){
        $('messagebox').style.width=this.width+"px";
    }
  },
  
  setHeight: function(height)
  {
    this.height = height;
  },
  
  setLeftMargin: function(left)
  {
    this.LeftMargin = left;
  },
  
  setTopMargin: function(top)
  {
    this.TopMargin = top;
  },  
  
  createMessagebox: function()
  {
    if ( !$('messagebox') )
    {      
      var newDiv = document.createElement("div");
      var newDivId = document.createAttribute("id");
      newDivId.nodeValue = "messagebox";
      newDiv.setAttributeNode(newDivId);
      var newDivStyle = document.createAttribute("style");
      //newDivStyle.nodeValue = "width:"+this.width+"px;height:"+this.height+"px;padding: 0px;position:absolute;left: 50%;margin-left: -"+(this.width/2)+"px;margin-top: -"+(this.height/2)+"px;";
      newDivStyle.nodeValue = "width:"+this.width+"px;height:"+this.height+"px;padding: 0px;position:absolute;left: 50%;margin-left: -"+(this.width/2)+"px;margin-top: -"+"0px;";
      if( typeof( newDiv.style.cssText ) == "string" ) {
        newDiv.style.cssText = newDivStyle.nodeValue;
      } else {
        newDiv.setAttributeNode(newDivStyle);
      }
      $('centerbox').appendChild(newDiv);
      makeDialogDraggable("#messagebox");
    }  else {
        $('messagebox').style.width=this.width+"px";
    }
    jQuery("#messagebox").addClass("j_translate");
  },
  
  removeMessagebox: function()
  {
    clearTimeout(this.resizeTimer);
    if ( $('messagebox') )
    {
      disableDialogResize("#messagebox");
      $('messagebox').remove();
    }
  },
  /* makes the dialog resizable by the grip in its lower right corner if its
     page marks the area that takes the height (its list or long content) with
     the class DialogGrowArea, see enableDialogResize(); the size set by the
     grip is kept per page, e.g. as "cp_software" or "Coupling" */
  enableResize: function(src)
  {
    var t = this, tries = 0;
    // the page loaded before into the dialog (e.g. the step before of an
    // installation) may have made it resizable
    clearTimeout(this.resizeTimer);
    disableDialogResize("#messagebox");
    if (jQuery("#messagebox .DialogGrowArea").length == 0) { return; }

    // the page shows the dialog once its texts are translated (class
    // j_translate, see translatePage()), measured only then
    var enable = function() {
      var box = jQuery("#messagebox");
      if ((box.length == 0) || (box.find(".DialogGrowArea").length == 0)) { return; }
      if (!box.is(":visible")) {
        if (++tries < DIALOG_SHOW_WAIT_TRIES) { t.resizeTimer = setTimeout(enable, DIALOG_SHOW_WAIT_INTERVAL); }
        return;
      }
      // translated: show() of translatePage() gave the dialog "display: block",
      // which would replace the column layout of a resizable dialog (dialog.css)
      box.removeClass("j_translate").css("display", "");
      enableDialogResize(box, {
        minWidth: DIALOG_LIST_MIN_WIDTH,
        minHeight: DIALOG_LIST_MIN_HEIGHT,
        growElement: ".DialogGrowArea",
        growElementMinHeight: DIALOG_LIST_AREA_MIN_HEIGHT,
        // e.g. "cp_software" of /config/cp_software.cgi, "Coupling" of the
        // page of the HMServer /pages/jpages/system/Coupling/show
        storageKey: src.replace(/[?#].*$/, "").replace(/\/show$/, "").replace(/^.*\//, "").replace(/\.cgi$/, ""),
        restoreSize: true
      });
      // centered in the size it has now (the size kept or limited to the window)
      box.css("top", "");
      centerMessageBox();
    };
    enable();
  },

   // TODO Es wird zur Zeit nur die Höhe ausgewertet und angepasst, die Breite ist noch nicht implementiert.
  /**
   * Adds a scrollbar and adjusts the position when the height of the message
   * box is > than those of the viewport
   * @param boxHeight
   */
  setCSS: function(boxHeight) {
    var centerBoxSel = jQuery("#centerbox"),
      messageBoxSel = jQuery("#messagebox"),
      oViewPortDim = this.getViewPortDim();

    if (parseInt(oViewPortDim.height) < boxHeight )
    {
      centerBoxSel.css({
        "overflow":"scroll",
        "height":"95%",
        "top":"-0px"
      });
      messageBoxSel.css("margin-top", "-0px");
    } else {
      centerBoxSel.css({"overflow":"", "top":"50%"});
    }
  },

  readaptSize: function()
  {
    var messageBox = $("messagebox");
    if ( messageBox )
    {
      var h = messageBox.getHeight();
      messageBox.style.marginLeft = (messageBox.style.width.replace(/px$/,"")/2)*(-1)+"px";
      messageBox.style.marginTop = (h/2)*(-1)+"px";
      this.setCSS(h);
    }
  },

  show: function()
  {
    this.readaptSize();
    $('trlayer').show();
    $('centerbox').show();
  },  
  
  close: function(o)
  {
    $('centerbox').hide();
    this.remove();
    $('trlayer').hide();
  },
  
  hide: function(o)
  {
    $('messagebox').style.display="none";
  },
  
  remove: function()
  {
    this.removeMessagebox();
  },
  
  LoadFromFile: function(src, pb, errorLbl) {
    var url = src;
    if(url.indexOf('?sid=') === -1)
    {                                                                                 
      url = url+'?sid='+SessionId;                                                  
    }                                                                 
    var t = this;
    var showLoadError = function(statusText) {
      $('centerbox').hide();
      $('trlayer').hide();
      if(typeof errorLbl != 'undefined') {
        MessageBox.show(translateKey('lblError'), translateKey(errorLbl), '', 480,120);
      } else {
        Ajax_failure(url, statusText);
      }
    };
    var opt = 
    {
      method: 'post',
      evalScripts: true,
      postBody: pb,
      sendXML: false,
      onComplete: function(trans) {
        // Prototype treats status 0 (e.g. a network error) as success and does not call onFailure
        if(trans.status == 0) {
          showLoadError(trans.statusText);
          return;
        }
        centerMessageBox();
        $('messagebox').style.display="";
        t.enableResize(src);
      },
      onFailure: function(response) {
        showLoadError(response.statusText);
      }
    };
    new Ajax.Updater('messagebox',url,opt);
  },
  
  ShowPopup: function() {
    this.show();
    setTimeout(function() {
      eQ3.HomeMatic.Event.fire({type:'ContentLoaded'});
    }, 100);
  }
};

cpMessageBox2 = Class.create();

cpMessageBox2.prototype =
{
  initialize: function(src, pb)
  {
    this.setTopMargin(6);
    this.setLeftMargin(6);
    
    this.setWidth(400); 
    
    this.createMessagebox();
    this.LoadFromFile(src, pb);
  },
  
  setWidth: function(width)
  {
    this.width = width;
    if( $('messagebox2') ){
        $('messagebox2').style.width=this.width+"px";
    }
  },
  
  setHeight: function(height)
  {
    this.height = height;
  },
  
  setLeftMargin: function(left)
  {
    this.LeftMargin = left;
  },
  
  setTopMargin: function(top)
  {
    this.TopMargin = top;
  },  
  
  createMessagebox: function()
  {
    if ( !$('messagebox2') )
    {      
      var newDiv = document.createElement("div");
      var newDivId = document.createAttribute("id");
      newDivId.nodeValue = "messagebox2";
      newDiv.setAttributeNode(newDivId);
      var newDivStyle = document.createAttribute("style");
      newDivStyle.nodeValue = "width:"+this.width+"px;height:"+this.height+"px;padding: 0px;position:absolute;left: 50%;margin-left: -"+(this.width/2)+"px;margin-top: -"+(this.height/2)+"px;";
      
      if( typeof( newDiv.style.cssText ) == "string" )
        newDiv.style.cssText = newDivStyle.nodeValue;
      else
        newDiv.setAttributeNode(newDivStyle);
      
      $('centerbox2').appendChild(newDiv);
      makeDialogDraggable("#messagebox2");
    }  else {
        $('messagebox2').style.width=this.width+"px";
    }
  },
  
  removeMessagebox: function()
  {
    if ( $('messagebox2') )
    {
      $('messagebox2').remove();
    }
  },
  
  readaptSize: function()
  {
    if ( $('messagebox2') )
    {
      var h = $("messagebox2").getHeight();
      $('messagebox2').style.marginLeft = ($('messagebox2').style.width.replace(/px$/,"")/2)*(-1)+"px";
      $('messagebox2').style.marginTop = (h/2)*(-1)+"px";
    }
  },
  
  show: function()
  {
    this.readaptSize();
    $('trlayer2').show();
    $('centerbox2').show();
  },  
  
  close: function(o)
  {
    $('centerbox2').hide();
    this.remove();
    $('trlayer2').hide();
  },
  
  hide: function(o)
  {
    $('messagebox2').style.display="none";
  },
  
  remove: function()
  {
    this.removeMessagebox();
  },
  
  LoadFromFile: function(src, pb)
  {
    var url = src;
    if(url.indexOf('?sid=') === -1)
    {                                                                                 
      url = url+'?sid='+SessionId;                                                  
    }                                                                 
    var t = this;
    var opt = 
    {
      method: 'post',
      evalScripts: true,
      postBody: pb,
      sendXML: false,
      onComplete: function(trans) {
        centerMessageBox();
        $('messagebox2').style.display="";
      }
    };
    new Ajax.Updater('messagebox2',url,opt);
  },
  
  ShowPopup: function()
  {
    this.show();
    setTimeout(function() {
      eQ3.HomeMatic.Event.fire({type:'ContentLoaded'});
    }, 100);
  }
};
