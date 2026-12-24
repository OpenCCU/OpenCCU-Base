/**
 * ise/iseMessageBox.js
 **/

/**
 * @fileOverview ?
 * @author ise
 **/

/**
 * @class
 **/
iseMessageBox = Class.create();

iseMessageBox.prototype =
{
  /* id:        Steuert welches Popup dargestellt wird
   * type:      "Extra-parameter" für einige Popups
   * secondary: Popup wird über einem anderen Popup eingeblendet
   * showAll:   All Kanäle auch virtuelle sollen angezeigt werden
   * popUpTitle:Titel der auf dem popUp angezeigt werden soll
   */
  initialize: function(id, type, secondary)
  {
    iseRefr(false);
    this.id = id;
    this.setTopMargin(6);
    this.setLeftMargin(6);
    this.type = type;
    this.operations = iufVisible|iufReadyState|iufOperated|iufReadable|iufWriteable|iufEventable;
    this.bMultiChooser = true;
    this.title = "";
    this.pb = "";
    this.file = "";
    this.draggable = true;
    this.resizable = null; // options for enableDialogResize(), set in initPopup
    this.topPercent = null; // distance from the top of the window, see setTopInViewport

    if(secondary)
    {
      this.secondary = true;
      this.oldMsgHeight = jQuery("#messagebox").height();
      // place of the parent dialog in the window, see restorePrevious
      this.oldMsgRect = $("messagebox").getBoundingClientRect();
      // the secondary dialog is centered (centerMessageBox), not placed where
      // the parent was moved to or put by setTopInViewport
      $("messagebox").style.top = "";
      this.oldMsgResizable = disableDialogResize("#messagebox");
      this.oldMsgHtml = $("messagebox").innerHTML;
      this.oldMsgWidth = $("messagebox").getWidth();
      //$("messagebox").style.width = this.width + "px"; 
    }
    else
    {
      this.secondary = false;
      if (PLATFORM == 'Central') {
        this.createMessagebox();
      }
    }
    
    this.initPopup(id);
    
    this.load();
  },
  initPopup: function(id)
  {
    var screenWidth  = WebUI.getWidth();
    var screenHeight = WebUI.getHeight();

    switch(this.id)
    {
      case ID_ROOMS:
        this.setTitle( translateKey("dialogEditRoom") /*"Raum bearbeiten"*/ );
        this.setWidth75Perc();
        this.setResizable("rooms", "#tableContainer");
        this.setFile( "/pages/msg/popupPropEditor.htm" );
        break;
      case ID_FUNCTIONS: 
        this.setTitle( translateKey("dialogEditFunction") /*"Gewerk bearbeiten"*/ );
        this.setWidth75Perc();
        this.setResizable("functions", "#tableContainer");
        this.setFile( "/pages/msg/popupPropEditor.htm" );
        break;
      case ID_TRANSFER_PARAMETERS:
        
        if (PLATFORM == 'Central') {
          this.setTitle( translateKey("dialogChooseTransmitMode") /*"Auswahl &Uuml;bertragungsmodus"*/ );
          this.addToPostBody( 'integer chnId = '+this.type+';' );
          this.setWidth(1000);
          this.setFile( "/pages/msg/popupTransEditor.htm" );
        } else {
          
        //ConfigTool
          ResetPostString();
          poststr += "&title=" + translateKey("dialogChooseTransmitMode") /*"Auswahl &Uuml;bertragungsmodus"*/;
          poststr += "&channel=" + this.type;
          //SendRequest('/popupTransEditor.cgi');
        }
        
        break;
      case ID_CHANNEL_LIST:
        this.setTitle( translateKey("dialogChannelOverView") /*"Kanal&uuml;bersicht"*/ );
        //this.stretchToMax();
        this.setHeight(700);
        this.setFile( "/pages/msg/channelList.htm" );
        break;
      case ID_NEW_SYSVAR:
        this.setTitle( translateKey("dialogCreateNewSysVar") /*"Systemvariable neu anlegen"*/ );
        this.addToPostBody( 'integer varid = 0;' );
        this.addToPostBody( 'integer createNew = 1;' );
        this.setWidth(1100);
        this.setFile( "/pages/tabs/admin/msg/newSysVar.htm" );
        break;
      case ID_EDIT_SYSVAR:
        this.setTitle( translateKey("dialogEditSysVar") /*"Systemvariable bearbeiten"*/ );
        this.addToPostBody( 'integer varid = '+this.type+';' );
        this.addToPostBody( 'integer createNew = 0;' );
        this.setWidth(1100);
        this.setFile( "/pages/tabs/admin/msg/newSysVar.htm" );
        break;
      case ID_EDIT_SYSVAR_VALUE:
        this.setTitle( translateKey("dialogEditSysVarValue") /*"Systemvariablenwert bearbeiten"*/ );
        this.addToPostBody( 'integer varid = '+this.type+';' );
        this.addToPostBody( 'integer createNew = 0;' );
        this.addToPostBody( 'boolean editValueOnly = 1;' );
        this.setWidth(240);
        this.setFile( "/pages/tabs/admin/msg/newSysVar.htm" );
        break;
      case ID_CREATE_SCRIPT:
        this.setTitle( translateKey("dialogCreateScript") /*"Skript erstellen"*/ );
        this.addToPostBody( 'string iSDID = "'+this.type+'";' );
        this.setWidth(800);
        this.setFile( "/pages/msg/createScript.htm" );
        break;
      case ID_EDIT_SCRIPT:
        this.setTitle( translateKey("dialogEditScript") /*"Skript bearbeiten"*/ );
        this.setWidth(parseInt(screenWidth * 0.8));
        this.setHeight(parseInt(screenHeight * 0.8));
        // the size set by the grip last time: the page lays out its editors
        // for frameHeight, and again by layoutScriptEditors() when resized
        var scriptSize = loadDialogSize("editScript", DIALOG_EDIT_SCRIPT_MIN_WIDTH, DIALOG_EDIT_SCRIPT_MIN_HEIGHT);
        if (scriptSize) {
          this.setWidth(scriptSize.width);
          this.setHeight(scriptSize.height);
        }
        this.setResizable("editScript", null, {
          minWidth: DIALOG_EDIT_SCRIPT_MIN_WIDTH,
          minHeight: DIALOG_EDIT_SCRIPT_MIN_HEIGHT,
          onResize: function(width, height) {
            if (typeof layoutScriptEditors == "function") { layoutScriptEditors(height); }
          }
        });
        this.addToPostBody( 'string sdid = "'+this.type+'";' );
        this.addToPostBody( 'string frameHeight = "'+this.height+'";' );
        this.setFile( "/pages/msg/editScript.htm" );
        break;
      case ID_CONTROL_TEST:
        this.setWidth(800);
        this.setFile( "/pages/msg/controls.htm" );
        break;
      case ID_INSERT_VALUE:
        this.setTitle( translateKey("dialogEnterValue") /*"Wert eingeben"*/ );
        this.addToPostBody( 'string type = "'+this.type+'";' );
        this.setWidth(800);
        this.setFile( "/pages/msg/insertValue.htm" );
        break;
      case ID_INSERT_STRING:
        this.setTitle( translateKey("dialogEnterText") /*"Text eingeben" */);
        this.addToPostBody( 'integer type = '+this.type+';' );
        this.setWidth(800);
        this.setFile( "/pages/msg/insertValue.htm" );
        break;
      case ID_SET_VALUE_RANGE:
        this.setTitle( translateKey("dialogRangeOfValues") /*"Einstellung des Wertebereiches"*/ );
        this.addToPostBody( 'integer type = '+this.type+';' );
        this.setWidth(500);
        this.setFile( "/pages/msg/setValueRange.htm" );
        break;
      case ID_DEL_SYS_VARIABLE:
        this.setTitle( translateKey("dialogDeleteSysVar") /*"Systemvariable l&ouml;schen" */);
        this.setWidth(800);
        this.setFile( "/pages/msg/delSysVariable.htm" );
        break;
      case ID_SYS_VARS_SELECTION:
        this.setTitle( translateKey("dialogProgChoseSysVar") );
        this.addToPostBody( 'integer iShowAll = ' + this.type + ';' );
        this.addToPostBody( 'integer iSecondary = '+(this.secondary?"1":"0")+';' );
        this.setWidth(1000);
        this.setResizable("sysVarsSelection", ".CLASS00300");
        this.setFile( "/pages/msg/sysVarsSelection.htm" );
        this.draggable = false; // Scroll bar not working otherwise
        break;
      case ID_GROUPINGS_EDIT:
        this.setTitle( translateKey("dialogEditGroupings") );
        this.setWidthInViewport(900);
        this.setResizable("groupings", "#tableContainer");
        this.setFile( "/pages/msg/popupGroupings.htm" );
        break;
      case ID_GROUPINGS_ASSIGN:
        this.setWidthInViewport(500);
        this.setResizable("groupingAssign", "#tableContainer");
        this.setFile( "/pages/msg/popupGroupingAssign.htm" );
        break;
      case ID_GROUPINGS_PROGRAMS:
      case ID_GROUPINGS_SYSVARS:
        this.addToPostBody( 'integer groupId = '+(parseInt(this.type, 10) || 0)+';' );
        this.addToPostBody( 'string kind = "'+((this.id == ID_GROUPINGS_PROGRAMS) ? 'programs' : 'sysvars')+'";' );
        this.setWidthInViewport(700);
        this.setResizable("groupingMembers", "#tableContainer");
        this.setFile( "/pages/msg/popupGroupingMembers.htm" );
        break;
      case ID_PROGRAM_CHOOSER:
        this.setTitle( translateKey("dialogCreateFavChooseProg") /*"Favoritenerstellung - Programmauswahl" */);
        this.addToPostBody( 'integer iSecondary = '+(this.secondary?"1":"0")+';' );
        this.setWidth(1000);
        this.setResizable("programChooser", ".CLASS01300");
        this.setFile( "/pages/msg/programChooser.htm" );
        break;
      case ID_TIMEMODULE:
        this.setTitle( translateKey("dialogSetTimeModul") /*"Einstellung des Zeitmoduls"*/ );
        this.addToPostBody( 'integer tmId = '+this.type+';' );
        this.setWidth(700);
        this.setFile( "/pages/tabs/admin/msg/timemodule.htm" );
        break;
      case ID_STATUSINFO:
        this.setTitle( translateKey("dialogStateInfoDataTransferToDeviceSuccess") /*"Statusinfo: Daten&uuml;bertragung zum Ger&auml;t erfolgreich abgeschlossen!" */);
        this.setWidth(800);
        this.setFile( "/pages/msg/statusinfo.htm" );
        break;
      case ID_STATUSINFO_WARNING:
        this.setTitle( translateKey("dialogWarningDataTransferToDeviceNotPossible") /*"Warnung: &Uuml;bertragung der Daten zum Ger&auml;t nicht m&ouml;glich!" */);
        this.setWidth(800);
        this.setFile( "/pages/msg/statusinfoWarning.htm" );
        break;
      case ID_USER_ACCOUNT_CONFIG_ADMIN:
        this.setTitle(translateKey("dialogUserAccountTitle")/*"Benutzerkonto - Konfiguration"*/);
        this.addToPostBody( 'integer userid = '+this.type+';' );
        this.setWidthInViewport(Math.max(800, WebUI.getWidth() * DIALOG_USER_ACCOUNT_WIDTH_PERCENT / 100));
        this.setTopInViewport(DIALOG_USER_ACCOUNT_TOP_PERCENT);
        this.resizable = {
          minWidth: DIALOG_USER_ACCOUNT_MIN_WIDTH,
          minHeight: DIALOG_USER_ACCOUNT_MIN_HEIGHT,
          height: WebUI.getHeight() * DIALOG_USER_ACCOUNT_HEIGHT_PERCENT / 100,
          growElement: "#userSysVarTbl",
          growElementMinHeight: DIALOG_USER_ACCOUNT_LIST_MIN_HEIGHT,
          storageKey: "userAccount",
          restoreSize: true
        };
        this.setFile( "/pages/msg/userAccountConfigAdmin.htm" );
        break;   
      case ID_USER_ACCOUNT_CONFIG_USER:
        this.setTitle(translateKey("dialogUserAccountTitle")/*"Benutzerkonto - Konfiguration" */);
        this.setWidth(1000);
        this.setFile( "/pages/msg/userAccountConfigUser.htm" );
        break;
      case ID_AUTO_LOGIN_CONFIG:
        this.setTitle( translateKey("dialogConfigAutomaticLogin") /*"Automatische Anmeldung - Konfiguration" */);
        this.setWidth(800);
        this.setFile( "/pages/msg/autoLoginConfig.htm" );
        break;
      case ID_SYSTEM_LANGUAGE_CONFIG:
        this.setTitle( translateKey("dialogConfigSystemLanguage") /*"Systemsprache waehlen - Konfiguration" */);
        this.setWidth(800);
        this.setFile( "/pages/msg/systemLanguageConfig.htm" );
        break;
        case ID_CHOOSE_LED:
        this.setTitle( translateKey("dialogEnterValue") /*"Wert eingeben" */);
        this.addToPostBody( 'string type = "'+this.type+'";' );
        this.setWidth(800);
        this.setFile( "/pages/msg/chooseOULED16.htm" );
        break;       
        case ID_SET_OUCFM_MODE:
        this.setTitle( translateKey("dialogEnterValue") /*"Wert eingeben" */);
        this.addToPostBody( 'string type = "'+this.type+'";' );
        this.setWidth(400);
        this.setFile( "/pages/msg/setOUCFMMode.htm" );
        break;
        case ID_SET_HBOUCFM_MODE:
        this.setTitle( translateKey("dialogEnterValue") /*"Wert eingeben" */);
        this.addToPostBody( 'string type = "'+this.type+'";' );
        this.setWidth(400);
        this.setFile( "/pages/msg/setHBOUCFMMode.htm" );
        break;
        case ID_SET_HBRC6LED_MODE:
        this.setTitle( translateKey("dialogEnterValue") /*"Wert eingeben" */);
        this.addToPostBody( 'string type = "'+this.type+'";' );
        this.setWidth(400);
        this.setFile( "/pages/msg/setHBRC6LEDMode.htm" );
        break;
        case ID_SET_HBOURGBWLEDFX_MODE:
        this.setTitle( translateKey("dialogEnterValue") /*"Wert eingeben" */);
        this.addToPostBody( 'string type = "'+this.type+'";' );
        this.setWidth(480);
        this.setFile( "/pages/msg/setHBOURGBWLEDFXMode.htm" );
        break;
        case ID_SET_STATUS_DISPLAY:
        this.setTitle( translateKey("dialogEnterValue") /*"Wert eingeben" */);
        this.addToPostBody( 'string type = "'+this.type+'";' );
        this.setWidth(400);
        this.setFile( "/pages/msg/setStatusDisplay.htm" );
        break;
      //ConfigTool
      case ID_BIDCOS_INTERFACE:
        ResetPostString();
        poststr += "&title=" + translateKey("dialogChooseBidCosInterface") /*"Auswahl BidCoS-Interface"*/;
        poststr += "&channel=" + this.type;
        //SendRequest('/popupInterfaceEditor.cgi');
        break;
      
      default:
        throw new Error("unknown id (" + this.id + ")");
        break;
    }

    if (this.draggable) {
      jQuery("#messagebox").draggable({
        cancel: "input,textarea,button,select,option,.FooterButton,.StdButton,.CodeMirror,.CodeMirror-line,.cm-editor,.cm-line",
        // an open filter menu of a list with a sticky head moves along
        drag: function() { setTimeout(iseSubMenuControl.placeOpenMenus, 0); }
      });
    } else if (this.secondary && jQuery("#messagebox").hasClass("ui-draggable")) {
      // a secondary dialog shares #messagebox with its parent, whose draggable
      // is still active: a drag on a list row would select that row
      jQuery("#messagebox").draggable("disable");
      this.oldMsgDraggable = true;
    }

  },
  buildPostBody: function()
  {
    this.pb += 'integer id='+this.id+';';
    this.pb += 'string title="'+this.title+'";';
    this.pb += 'string sOperations = "'+this.operations+'";';
    if( this.bMultiChooser )
    {
      this.pb += 'string MultiChooser = "'+this.type+'";';
    }
  },
  load: function()
  {
    this.buildPostBody();
    //alert("PB:"+this.pb);
    //alert("FN:"+this.file);
    this.LoadFromFile(this.file, this.pb);
  },
  setWidth: function(width)
  {
    this.width = width;
  },
  stretchToMax: function() {
    var maxHeight = 0;
    if (window.innerHeight) {
      maxHeight = window.innerHeight;
    }
    else {
      if (window.document.documentElement && window.document.documentElement.clientHeight) 
        maxHeight = window.document.documentElement.clientHeight;
      else
        maxHeight = window.document.body.offsetHeight;
      
      this.setHeight(maxHeight - 50);  
    }
    var maxWidth = screen.availWidth;
    this.setWidth(maxWidth - 50);
  },
  setWidth75Perc: function(perc)
  {
    var maxHeight = 0;
    if (window.innerHeight)
    {
      maxHeight = window.innerHeight;
    }
    else
    {
      if (window.document.documentElement && window.document.documentElement.clientHeight) 
        maxHeight = window.document.documentElement.clientHeight;
      else
        maxHeight = window.document.body.offsetHeight;
      
      // this.setHeight(maxHeight * 0.5);  
    }

    var maxWidth = document.body.offsetWidth;
    if(typeof(perc) == 'undefined')
    {
      this.setWidth(maxWidth * 0.75);
    }
    else
    {
      this.setWidth(maxWidth * perc);
    }
  },
  /* like setWidth(), but at most as wide as the browser window allows */
  setWidthInViewport: function(width)
  {
    this.setWidth(Math.min(width, getDialogMaxSize().width));
  },
  /* place the top edge at this percentage of the window height instead of centering */
  setTopInViewport: function(percent)
  {
    this.topPercent = percent;
  },
  /* moves the dialog to the top as in setTopInViewport; measured in the window,
     because #centerbox itself starts at 50% (initCenterBox); keeps the margins */
  applyTopInViewport: function()
  {
    var box = jQuery("#messagebox"), rect = box[0].getBoundingClientRect();
    var top = WebUI.getHeight() * this.topPercent / 100;
    // higher up if the dialog does not fit below (e.g. in the size kept by the grip)
    top += getDialogShiftIntoWindow(top, rect.height, WebUI.getHeight());
    box.css("top", ((parseFloat(box.css("top")) || 0) + top - rect.top) + "px");
  },
  setHeight: function(height)
  {
    this.height = height;
  },
  /* makes the dialog resizable by the grip in its lower right corner, see
     enableDialogResize(): growArea (selector of an element of the page, e.g.
     its list) takes the height, and the size set by the grip is kept in the
     browser under storageKey and given to the dialog when opened again;
     options can replace these settings */
  setResizable: function(storageKey, growArea, options)
  {
    this.resizable = jQuery.extend({
      minWidth: DIALOG_LIST_MIN_WIDTH,
      minHeight: DIALOG_LIST_MIN_HEIGHT,
      growElement: growArea,
      growElementMinHeight: DIALOG_LIST_AREA_MIN_HEIGHT,
      storageKey: storageKey,
      restoreSize: true
    }, options);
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
      
      if ((this.baseId != ID_CHANNEL_LIST))
      {
        newDivStyle.nodeValue = "width:"+this.width+"px;height:"+this.height+"px;padding: 0px;position:absolute;left: 50%;margin-left: -"+(this.width/2)+"px;margin-top: -"+(this.height/2)+"px;";
      }
      else
      {
        newDivStyle.nodeValue = "width:"+this.width+"px;height:"+this.height+"px;padding: 0px;position:absolute;";
      }
      
      if( typeof( newDiv.style.cssText ) == "string" )
        newDiv.style.cssText = newDivStyle.nodeValue;
      else
        newDiv.setAttributeNode(newDivStyle);
      
      $('centerbox').appendChild(newDiv);

    }
  },
  removeMessagebox: function()
  {
    if ( $('messagebox') )
    {
      disableDialogResize("#messagebox");
      $('messagebox').remove();
    }
  },
  readaptSize: function()
  {
    if ( $('messagebox') )
    {
      if ((this.baseId != ID_CHANNEL_LIST))
      {
        var h = $("messagebox").getHeight();
        $('messagebox').style.marginLeft = ($('messagebox').style.width.replace(/px$/,"")/2)*(-1)+"px";
        $('messagebox').style.marginTop = (h/2)*(-1)+"px";
      }
    }
  },
  show: function()
  {
    this.readaptSize();
    $('trlayer').show();
    $('centerbox').show();
  },
  hide: function(o)
  {
    $('centerbox').hide();
    this.remove();
    $('trlayer').hide();
    //this.peKeepAlive.stop();
    iseRefr(true);
  },
  remove: function()
  {
    this.removeMessagebox();
  },
  LoadFromFile: function(fn,pb) {
    var url = fn;
    if(url.indexOf('?sid=') === -1)
    {                                                                                 
      url = url+'?sid='+SessionId;                                                  
    }                                                                 
    var t = this;
    var opt = 
    {
      method: 'post',
      evalScripts: true,
      postBody: ReGa.encode(pb), 
      onComplete: function(trans)
      {
        //$("messagebox").style.width = t.width + "px";
        if(typeof t.width !== "undefined") {
          jQuery("#messagebox").width(t.width + "px");
        }
        if(typeof t.height !== "undefined") {
          jQuery("#messagebox").height(t.height + "px");
        }
        jQuery("#tableContainer").css("max-height",(parseInt(jQuery(window).height() * 0.75)) + "px");
        centerMessageBox();
        iseRefr(true);
        translatePage("#messagebox");
        if (t.resizable) {
          enableDialogResize("#messagebox", t.resizable);
          centerMessageBox();
        }
        if (t.topPercent !== null) {
          t.applyTopInViewport();
        }
        setTimeout(function() {
          eQ3.HomeMatic.Event.fire({type:'ContentLoaded'});
        }, 100);
      }
    };
    new Ajax.Updater('messagebox',url,opt);
  },  
  ShowPopup: function() {
    this.show();
    setTimeout(function() {
      eQ3.HomeMatic.Event.fire({type:'ContentLoaded'});
    }, 100);
  },
  
  restorePrevious: function() {
    // the secondary dialog may be resizable itself
    disableDialogResize("#messagebox");
    $("messagebox").innerHTML = this.oldMsgHtml;
    $("messagebox").setStyle({width: this.oldMsgWidth + "px"});
    if (this.oldMsgDraggable) {
      jQuery("#messagebox").draggable("enable");
    }
    if (this.oldMsgResizable) {
      jQuery("#messagebox").height(this.oldMsgHeight);
    }
    // The dialogs call readaptSize() after restorePrevious(), which sets the
    // margins by the size the dialog has now: set them here already and move
    // the dialog back to its place in the window by left and top, so it stays
    // there also if it was resized or moved before
    this.readaptSize();
    var box = jQuery("#messagebox"), rect = box[0].getBoundingClientRect();
    box.css({
      left: ((parseFloat(box.css("left")) || 0) + this.oldMsgRect.left - rect.left) + "px",
      top:  ((parseFloat(box.css("top"))  || 0) + this.oldMsgRect.top  - rect.top)  + "px"
    });
    if (this.oldMsgResizable) {
      // keep the size the dialog had, not the one it opened with or the one kept
      enableDialogResize("#messagebox", jQuery.extend({}, this.oldMsgResizable, {height: null, restoreSize: false}));
    }
  },
  
  keepAlive: function() {
    var url = "/esp/system.htm?sid="+SessionId+"&action=keepAlive";
    new Ajax.Updater("divTitle", url, {});
  },
  
  addToPostBody: function(pb)
  {
    this.pb += pb;
  },

  setOperations: function(iOperations)
  {
    this.operations = iOperations;
  },

  setTitle: function(sTitle)
  {
    this.title = sTitle;
  },
  
  setFile: function(sFile)
  {
    this.file = sFile;
  }
};
