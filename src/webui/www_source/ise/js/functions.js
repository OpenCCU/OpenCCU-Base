/**
 * ise/functions.js
 **/

/**
 * @fileOverview Allgemeine Funktionen
 * @author ise, Änderungen durch Falk Werner (eQ-3)
 **/

/* * * * * * * * * * * * * * * * * * * * * * * * *
 * * * * *      Global Constants         * * * * *
 * * * * * * * * * * * * * * * * * * * * * * * * */

iseDOM_BuildLabel = "R1.00.0381.0100";
dbg = false;
rfr = true;

ID_EDIT_SYSVAR_VALUE   = 9921;

ID_ROOMS     = 101;  // Rooms collection ID.
ID_FUNCTIONS = 151;  // Functions collection ID.
ID_FAVORITES = 201;  // Favorites collection ID.
ID_LINKS     = 301;  // Links collection ID.
ID_TRANSFER_PARAMETERS = 1001;
ID_NEW_SYSVAR          = 1003;
ID_EDIT_SCRIPT         = 1006;
ID_INSERT_VALUE        = 1008;
ID_SET_VALUE_RANGE     = 1010;
ID_SYS_VARS_SELECTION  = 1012;
ID_SYS_VARS_SELECTION_FAV = 1020;
ID_TIMEMODULE          = 1013;
ID_USER_ACCOUNT_CONFIG_ADMIN = 1016;
ID_AUTO_LOGIN_CONFIG     = 1018;
ID_PROGRAM_CHOOSER       = 1019;
ID_EDIT_SYSVAR           = 1021;
ID_SET_HBOUCFM_MODE      = 1923;
ID_SET_HBRC6LED_MODE     = 1924;
ID_SET_HBOURGBWLEDFX_MODE = 1925;
ID_CHOOSE_LED            = 1022;
ID_SET_OUCFM_MODE        = 1023;
ID_BIDCOS_INTERFACE = 1025;
ID_SYSTEM_LANGUAGE_CONFIG = 2001;

nUA = navigator.userAgent;
NAV_IE = false;
NAV_MOZ = false;

if (nUA.toLowerCase().indexOf("msie") > -1) {
  NAV_IE = true;
}
if (nUA.toLowerCase().indexOf("gecko") > -1) {
  NAV_MOZ = true;
}
SCREEN_HEIGHT = 0; // wird in index.htm gesetzt
SCREEN_WIDTH  = 0; // wird in index.htm gesetzt

// Sortier-IDs
SORT_NAME = 1;
SORT_TYPE = 2;
SORT_DESC = 3;
SORT_SN = 4;
SORT_IFACE = 5;
SORT_IMODE = 6;
SORT_FUNC = 7;
SORT_ROOM = 8;

// Sysvar Types
SYSVAR_ALARM = 6;
SYSVAR_BOOL = 2;
SYSVAR_ENUM = 29;
SYSVAR_GENERIC = 0;
SYSVAR_STRING = 11;

// Filter-IDs
FIL_NAME     = 1;
FIL_TYPE     = 2;
FIL_DESC     = 3;
FIL_SN       = 4;
FIL_IFACE    = 5;
FIL_IFACE_S  = 6;
FIL_IFACE_R  = 7;
FIL_MODE     = 8;
FIL_MODE_AES = 9;
FIL_MODE_STD = 10;
FIL_FUNCS    = 11;
FIL_ROOMS    = 12;
FIL_UNIT     = 13;
FIL_CHN      = 14;
FIL_TIME     = 15;
FIL_DATE     = 16;
FIL_USERS    = 17;

// Sorting table rows by dragging a handle, see enableRowSort() (sizes in px)
ROW_SORT_DISTANCE           = 5;  // the mouse moves this far before the drag starts
ROW_SORT_SCROLL_SENSITIVITY = 24; // a scrolling list scrolls when the mouse is this near to its edge
ROW_SORT_SCROLL_SPEED       = 10; // pixels scrolled per step
ROW_SORT_BUSY_KEY           = "rowSortBusy"; // jQuery data of a list whose new order is being saved

TM_ONCE = 8; // ttCalOnce
TM_PERIODIC = 4; // ttCalPeriodic
TM_DAILY = 9; // ttCalDaily
TM_WEEKLY = 5; // ttCalWeekly
TM_MONTHLY = 6; // ttCalMonthly
TM_YEARLY = 7; // ttCalYearly
TM_MON = 1;
TM_TUE = 2;
TM_WED = 4;
TM_THU = 8;
TM_FRI = 16;
TM_SAT = 32;
TM_SUN = 64;
TM_WEEKEND = 96;
TM_WORKDAYS = (TM_FRI * 2) - 1;

CALL_STRCUT = 1;
CALL_SPACECUT = 2;

// Dialogs that adapt to the browser window, see getDialogMaxSize(),
// enableDialogResize() and iseMessageBox.setWidthInViewport() (sizes in px)
DIALOG_VIEWPORT_MARGIN              = 12;  // smallest gap between a dialog and the window edge (per side)
DIALOG_VIEWPORT_MIN_WIDTH           = 240; // a dialog never gets narrower, even in a very small window
DIALOG_VIEWPORT_MIN_HEIGHT          = 180; // a dialog never gets lower, even in a very small window
DIALOG_REACH_WIDTH                  = 100; // part of a dialog that stays in the window while it is dragged,
DIALOG_REACH_HEIGHT                 = 40;  // see limitDialogPosition()
DIALOG_USER_ACCOUNT_MIN_WIDTH       = 360; // user account dialog: smallest size when resized
DIALOG_USER_ACCOUNT_MIN_HEIGHT      = 320;
DIALOG_USER_ACCOUNT_LIST_MIN_HEIGHT = 100; // smallest height of its list of system variables
DIALOG_USER_ACCOUNT_WIDTH_PERCENT   = 65;  // user account dialog when opened: width, top and
DIALOG_USER_ACCOUNT_TOP_PERCENT     = 10;  // height in percent of the browser window
DIALOG_USER_ACCOUNT_HEIGHT_PERCENT  = 80;
DIALOG_LIST_MIN_WIDTH               = 400; // dialogs with a list or a long content, made resizable
DIALOG_LIST_MIN_HEIGHT              = 250; // by iseMessageBox.setResizable() or cpMessageBox:
DIALOG_LIST_AREA_MIN_HEIGHT         = 80;  // smallest size and smallest height of the list
DIALOG_EDIT_SCRIPT_MIN_WIDTH        = 500; // dialog of the script of a program activity:
DIALOG_EDIT_SCRIPT_MIN_HEIGHT       = 350; // smallest size when resized
DIALOG_CHANNEL_CHOOSER_MIN_WIDTH    = 700; // channel selections (ChannelChooser, MultiChannelChooser):
DIALOG_CHANNEL_CHOOSER_MIN_HEIGHT   = 300; // smallest size when resized
DIALOG_CONFIG_MIN_WIDTH             = 800; // settings of a device or channel (DeviceConfigDialog,
DIALOG_CONFIG_MIN_HEIGHT            = 300; // ChannelConfigDialog): smallest size when resized
DIALOG_SHOW_WAIT_INTERVAL           = 50;  // cpMessageBox: a dialog shown after its translation is
DIALOG_SHOW_WAIT_TRIES              = 40;  // made resizable then, checked every 50ms for at most 2s
DIALOG_RESIZE_DATA_KEY              = "dialogResize"; // jQuery data of a resizable dialog
DIALOG_SIZE_STORAGE_PREFIX          = "dialogSize_";  // localStorage key of a size set by the grip

GROUPASSIGNMENT = null;

dlgResult = "";
sPreviousPage = "";
sPreviousPage2 = "";
sPreviousPageArgs = "";
sPreviousPageArgs2 = "";
sActPage = "";
sActPageArgs = "";
sPrevVal = "";
ul = 0;
var wndHelp;
bTxtEditMode = 0;
tmpNoOfChannels = [];
timeoutCounter = [];
deviceInputCheckedDevices = [];
doClearTempView = true;
bUpdateContentRunning = false;
bCheckForAllChannels = false;

/*#########################*/
/*# Erweiterte Funktionen #*/
/*#########################*/

setTime = function(time)
{
  if ($("maintime")) { $("maintime").innerHTML = time; }
};

setDate = function(date)
{
  if ($("maindate")) { $("maindate").innerHTML = date; }
};

resetReGaSaveButton = function () {
  var btnReGaSave = document.getElementById("btnReGaSave");
  if (btnReGaSave) {
    btnReGaSave.style.color=WebUI.getColor("textColorB");
    btnReGaSave.onclick=function() { LogoClick(); };
  }
};

setAlarmMessageCount = function (count) {
  if ($("msgAlarms")) {
    const newMsg = translateKey('alarmMsg') + " (" + count + ")";
    if ($("msgAlarms").innerHTML !== newMsg) {
      $("msgAlarms").innerHTML = newMsg;
    }
  }
  if ($("imgAlarms")) {
    const newImg = (count === 0 ? '/ise/img/dot/green.png' : '/ise/img/dot/red.png');
    if ($("imgAlarms").getAttribute('src') !== newImg) {
      $("imgAlarms").src = newImg;
    }
  }
};

setServiceMessageCount = function (count) {
  if ($("msgServices")) {
    const newMsg = translateKey('serviceMsg') + " (" + count + ")";
    if ($("msgServices").innerHTML !== newMsg) {
      $("msgServices").innerHTML = newMsg;
    }
  }
  if ($("imgServices")) {
    const newImg = (count === 0 ? '/ise/img/dot/green.png' : '/ise/img/dot/yellow.png');
    if ($("imgServices").getAttribute('src') !== newImg) {
      $("imgServices").src = newImg;
    }
  }
};

ReceiptAlarm = function(id,reload)
{
  var url = '/esp/functions.htm?sid='+SessionId;
  var pb = "";
  pb += 'string action = "ReceiptAlarm";';
  pb += 'string id = "'+id+'";';
  var opt =  {
    postBody: pb,
    onComplete: function(transport)
    {
      if( $("al"+id) )
      {
        hide( "al"+id );
      }
      else
      {
        if( typeof(reload) == "undefined" )
        {
          reloadPage();
        }
      }
    }
  };
  new Ajax.Request(url,opt);
};

/*setOldEnergyCounterVal = function(chn, value) {
  arrOldEnergyCounterVal[chn] = value;
};

getOldEnergyCounterVal = function(chn) {

  if (typeof arrOldEnergyCounterVal === "undefined") {
    arrOldEnergyCounterVal = [];
    arrOldEnergyCounterVal[chn] = 0;
  }

  return arrOldEnergyCounterVal[chn];
};*/

setValueOfEnergyCounters = function() {
  jQuery.each(arrEnergyCounter, function(index, counter){
    var id = counter.name.split("_")[1],
    chnVal = homematic("Channel.getValue", {"id": id});

    // Setze EnergyCounter-Variable
    homematic.send("SysVar.setFloat", {"name" : counter.name, "value" : chnVal});
  });
};

/**
 * Ermittelt die Systemvariablen f. d. Energiemessung
 */
updateSysVarEnergyCounter = function() {
 // conInfo("update SysVar EnergyCounter");

  if (typeof readEnergyCounter === "undefined" || readEnergyCounter == true) {
    var allSysVars = homematic("SysVar.getAll", {});

    arrEnergyCounter = [];

    jQuery.each(allSysVars, function(index, sysvar){
      if (sysvar.name.match(/EnergyCounter/) != null) {
        arrEnergyCounter.push(sysvar);
      }
    });
    readEnergyCounter = false; // wird beim Anlernen eines neuen Gerätes wieder auf true gesetzt
  }
  setValueOfEnergyCounters();
 };

/**
 * Markiert ein Gerät im Posteingang als fertig bzw. nicht fertig
 **/
setDeviceReadyConfig = function(id, isReady)
{
  var readyButton = $("readyBtn" + id);
  
  if (readyButton)
  {
    readyButton._isReady = isReady; 
  }
};

/**
 * Markiert einen Kanal im Posteingang als ferig bzw. nicht fertig
 **/
setChannelReadyConfig = function(id, isReady)
{
  var readyBox = $("inp" + id);

  if (readyBox)
  {
    readyBox.checked  = isReady;
    readyBox._isReady = isReady;
  }
};

/* * * * * * * * * * * * * * * * * * * * * * * * *
 * * * * *   Navigation Functions        * * * * *
 * * * * * * * * * * * * * * * * * * * * * * * * */
 
LoadingHTML = function()
{
  return '<img style="margin: 30px;" src="/ise/img/loading.gif" alt=""/>';
};



// The page of the WebUI menu that is shown (WebUI.enter() sets it before it
// calls updateContent()), null before the WebUI is set up.
updateContentCurrentPage = function()
{
  return ((typeof WebUI != "undefined") && WebUI) ? WebUI.currentPage : null;
};

// Called when a page requested by updateContent() is loaded. Prototype
// runs the scripts of the page right after this (deferred), and the WebUI
// fires ContentLoaded 100 ms later. A call remembered meanwhile is carried
// out after that, so it does not replace the page before its scripts ran.
// It is dropped if another page of the menu was opened since, which then
// shows its own content. Only the load that kept bUpdateContentRunning set
// carries it out: after a load without a remembered call, the next page
// load can start before the timer below runs, and a call remembered during
// that load is carried out when that load is complete.
updateContentLoaded = function()
{
  iseRefr(true);
  var page = ListPosition.show(sActPage + (sActPageArgs || ""), updateContentStartsAtTop);
  // the error page of ReGaHss for an invalid or expired session is shown in
  // the language of the WebUI (see translateSessionInvalid() in translate.js)
  if( typeof translateSessionInvalid == "function" )
  {
    translateSessionInvalid();
  }
  var keepsLock = (updateContentPending !== null);
  if( !keepsLock )
  {
    bUpdateContentRunning=false;
  }
  setTimeout(function() {
    try
    {
      eQ3.HomeMatic.Event.fire({type:'ContentLoaded'});
    }
    finally
    {
      // the filters of the page are set now
      ListPosition.contentLoaded(page);
      // also after an error of a ContentLoaded handler, so the page load is
      // not blocked
      var pending = updateContentPending;
      if( keepsLock && (pending !== null) )
      {
        updateContentPending = null;
        bUpdateContentRunning=false;
        if( pending.page === updateContentCurrentPage() )
        {
          doClearTempView = pending.clearTempView;
          updateContent(pending.file, pending.argsForUrl, pending.codeToExec, pending.bDontSaveUrl);
        }
        else
        {
          conInfo("updateContent: another page was opened, dropping ["+pending.file+"].");
        }
      }
    }
  }, 100);
};

// A call of updateContent() while a page is loading is not dropped any more:
// the last such call is remembered and carried out once the loading page is
// complete (after its scripts ran and ContentLoaded was fired). So a reload
// requested meanwhile, e.g. by a second save of the system variable list,
// still shows the saved state. Until then bUpdateContentRunning stays true,
// so further calls replace the remembered one and the order is kept.
updateContentPending = null;

// The page is requested with code to run, e.g. for a filter or another sort
// order: it shows something else than before and does not get its scroll
// position back.
updateContentStartsAtTop = false;

// Number of the calls of updateContent() that open something else than the page
// shown: another page, other arguments or code to run, e.g. for the programs of
// another device. A reload of the page shown does not count.
updateContentOpened = 0;

updateContent = function(file, argsForUrl, codeToExec, bDontSaveUrl)
{
  if( (file != sActPage) || (argsForUrl != sActPageArgs) || codeToExec ) { updateContentOpened++; }
  if( bUpdateContentRunning )
  {
    // A reload of the loading page, as reloadPage() and reloadSortedPage()
    // make it: same file and arguments, no code to run. A call with other
    // arguments (e.g. another channel) or code is a new navigation.
    var isReloadOfLoadingPage = (file == sActPage) && (argsForUrl == sActPageArgs) && !codeToExec;
    if( (updateContentPending !== null) && isReloadOfLoadingPage && (updateContentPending.file != file) )
    {
      // Another page is to be opened after the loading one (e.g. from the
      // menu), so a reload of the loading page, e.g. by reloadPage() from a
      // save of that page, is not needed and must not replace it.
      conInfo("updateContent: page load running, keeping ["+updateContentPending.file+"] instead of reloading ["+file+"].");
      return;
    }
    conInfo("updateContent: page load running, carrying out ["+file+"] afterwards.");
    // doClearTempView is read when the page is requested, so keep the value
    // reloadPage() and reloadSortedPage() set for this call.
    updateContentPending = {
      file: file,
      argsForUrl: argsForUrl,
      codeToExec: codeToExec,
      bDontSaveUrl: bDontSaveUrl,
      clearTempView: doClearTempView,
      page: updateContentCurrentPage()
    };
  }
  else
  {
    bUpdateContentRunning=true;
    iseRefr(false);
    /* <!-- ELV */
    if( !bDontSaveUrl )
    {
      if( sActPage != file )
      {
        conInfo("updateContent: Saving previous page ["+file+"].");
        sPreviousPage2 = sPreviousPage;
        sPreviousPageArgs2 = sPreviousPageArgs;
        sPreviousPage = sActPage;
        sPreviousPageArgs = sActPageArgs;
      }
    }
    sActPage = file;
    sActPageArgs = argsForUrl;
    /* ELV --> */
    updateContentStartsAtTop = !!codeToExec;
    ListPosition.leave();
    if (dbg) { alert(file); }
    $("content").innerHTML = LoadingHTML();
    //sPreviousPage = sActPage;
    //sActPage = file;
    var pb = '';
    if( doClearTempView )
    {
      pb += 'system.SetSessionVar("sessionCTV", "true");';
    }
    else
    {
      pb += 'system.SetSessionVar("sessionCTV", "false");';
    }
    if(codeToExec)
    {
      pb += codeToExec;
    }
    
    iseInitUpdateArrays();
    
    /* <!-- ELV */
    var opts;
    if (file.substring(0, UI_PATH.length) == UI_PATH)
    {
      //method: 'get' ist für die ELV-CGIs notwendig.
      opts = {
        evalScripts: true,
        method: 'get',
        onComplete: updateContentLoaded
      };
    }
    else
    {
      opts = {
        postBody: ReGa.encode(pb),
        evalScripts: true,
        onComplete: updateContentLoaded
      };
    }
    /* ELV --> */
    
    var url = file + "?sid=" + SessionId;
    if (argsForUrl){ url += argsForUrl; }
    
    //console.info( "updateContent with "+pb );
    
    new Ajax.Updater("content", url, opts);
  }
};

clearUserTempViewIDs2Room = function()
{
  clearUserTempViewIDs2('/pages/tabs/admin/views/rooms.htm');
};

clearUserTempViewIDs2Function = function()
{
  clearUserTempViewIDs2('/pages/tabs/admin/views/functions.htm');
};

clearUserTempViewIDs2 = function(file, args)
{
  // $("content").innerHTML = LoadingHTML();
  sPreviousPage = sActPage;
  sActPage = file;
  var pb = '';
  pb += 'system.SetSessionVar("sessionCTV2", "true");';
  var opts = 
  {
    postBody: ReGa.encode(pb),
    evalScripts: true
  };  
  var url = file + "?sid=" + SessionId;
  if (args){ url += args; }
  // new Ajax.Updater("content", url, opts);
};

reloadSortedPage = function() {
  doClearTempView = false;
  updateContent(sActPage, sActPageArgs, "", true);
};

reloadPage = function() {
  doClearTempView = true;
  updateContent(sActPage, sActPageArgs);
};

/**
 * Sorting of table rows by dragging a handle (jQuery UI Sortable).
 *
 * The element around the rows (table or tbody) names its function in
 * rowSortHandlers in data-row-sort. Each row that can be moved has the ID of
 * its object in data-row-sort-id and the ID of its list in data-row-sort-group
 * (a row only moves among the rows of its list); its handle has the class
 * RowSortHandle. The sorting is set up when a handle is pressed, so it also
 * works for rows written again later.
 *
 * The function gets (group, id, targetId, after): the object id was dropped
 * directly before (after false) or after (after true) the object targetId. It
 * saves the new order and then shows the list again as the CCU returns it;
 * until then the list cannot be sorted again.
 **/
rowSortHandlers = {
  favorites: function(group, id, targetId, after) {
    iseFavorites.MovePositionTo(group, id, targetId, after);
  },
  userSysVars: function(group, id, targetId, after) {
    iseUser.MoveSysVarTo(group, id, targetId, after);
  }
};

/* IDs from the page are checked before they are sent to the CCU */
isRowSortId = function(value) {
  return /^[1-9][0-9]*$/.test(value || "");
};

enableRowSort = function(handle) {
  var row = jQuery(handle).closest("[data-row-sort-id]");
  var list = row.closest("[data-row-sort]");
  var handlerName = list.attr("data-row-sort");
  var group = row.attr("data-row-sort-group");
  if ((list.length == 0) || (typeof jQuery.fn.sortable != "function") ||
      !Object.prototype.hasOwnProperty.call(rowSortHandlers, handlerName) ||
      !isRowSortId(group) || !isRowSortId(row.attr("data-row-sort-id"))) {
    return;
  }
  // only the rows of the same list are moved and taken as target
  var items = "[data-row-sort-id][data-row-sort-group='" + group + "']";
  if (list.hasClass("ui-sortable")) {
    list.sortable("option", "items", items);
    return;
  }

  var canceled = false;
  var rowHeight = 0;
  var cancelOnEscape = function(event) {
    if (event.key == "Escape") {
      canceled = true;
      list.sortable("cancel");
    }
  };

  list.sortable({
    items: items,
    handle: ".RowSortHandle",
    axis: "y",
    tolerance: "pointer",
    cursor: "grabbing",
    distance: ROW_SORT_DISTANCE,
    scrollSensitivity: ROW_SORT_SCROLL_SENSITIVITY,
    scrollSpeed: ROW_SORT_SCROLL_SPEED,
    placeholder: "RowSortPlaceholder",
    forcePlaceholderSize: true,
    // a copy of the row that keeps the widths of its cells
    helper: function(event, item) {
      rowHeight = item.outerHeight(); // the row is hidden once the drag has started
      var cells = item.children();
      var helper = item.clone().removeAttr("id data-row-sort-id data-row-sort-group");
      helper.width(item.width());
      helper.children().each(function(index) {
        jQuery(this).width(cells.eq(index).width());
      });
      return helper;
    },
    start: function(event, ui) {
      canceled = false;
      // jQuery UI sizes the free place only if it would have no height at all,
      // but its empty row is about one line high: it gets the height of the row
      ui.placeholder.children().css("height", rowHeight + "px");
      jQuery(document).on("keydown", cancelOnEscape);
    },
    stop: function() {
      jQuery(document).off("keydown", cancelOnEscape);
    },
    // called only when the row is at another position
    update: function(event, ui) {
      if (canceled) { return; }
      var itemsNow = list.sortable("option", "items");
      var next = ui.item.nextAll(itemsNow).first();
      var target = (next.length > 0) ? next : ui.item.prevAll(itemsNow).first();
      var id = ui.item.attr("data-row-sort-id");
      var targetId = target.attr("data-row-sort-id");
      var groupNow = ui.item.attr("data-row-sort-group");
      if (!isRowSortId(id) || !isRowSortId(targetId) || !isRowSortId(groupNow)) { return; }
      list.data(ROW_SORT_BUSY_KEY, true);
      rowSortHandlers[handlerName](groupNow, id, targetId, next.length == 0);
    }
  });
};

// Set up the sorting before the mousedown reaches the list (capture phase),
// a list whose new order is being saved ignores the mousedown.
document.addEventListener("mousedown", function(event) {
  var handle = event.target.closest ? event.target.closest(".RowSortHandle") : null;
  if (!handle) { return; }
  if (jQuery(handle).closest("[data-row-sort]").data(ROW_SORT_BUSY_KEY)) {
    event.preventDefault();
    event.stopPropagation();
    return;
  }
  enableRowSort(handle);
}, true);

// translatePage() only translates text, so the handle gets its tooltip here
jQuery(document).on("mouseover", ".RowSortHandle", function() {
  if (!this.title) { this.title = translateKey("lblRowSortHandle"); }
});

loadStartPage = function(fid)
{
  var startPage = "/pages/tabs/startpage.htm";

  //wenn Konfigtool, dann eine andere Startseite anzeigen
  if (PLATFORM != "Central") {startPage = "/configapp/devices.cgi";}

  doClearTempView = true;
  if( typeof(fid) == "undefined" )
  {
    updateContent(startPage);
  }
  else
  {
    updateContent(startPage,"&fid="+fid);
  }
};

loadStartPageGuest = function() {
  doClearTempView = true;
  if( typeof fid == "undefined" )
  {
    updateContent("/pages/tabs/guest/startpageguest.htm");
  }
  else
  {
    updateContent("/pages/tabs/guest/startpageguest.htm","&fid="+fid);
  }
  
};

_loadHandling = function(fid) {
  doClearTempView = true;
  if (typeof fid == "undefined")
    updateContent("/pages/tabs/handling.htm");
  else 
    updateContent("/pages/tabs/handling.htm", "&fid="+fid);
};
  
loadDeviceConfig = function() {
  doClearTempView = true;
  updateContent("/pages/tabs/admin/deviceconfig.htm");
};

loadHelp = function()
{
  wndHelp = null;
  doClearTempView = true;
  updateContent("/config/help.cgi", "&from=internal");
};

loadStatus = function() {
  doClearTempView = true;
  updateContent("/pages/tabs/control.htm");
};

loadAlarmMessages = function() {
  doClearTempView = true;
  updateContent("/pages/tabs/statusviews/alarmMessages.htm");
};

loadServiceMessages = function() {
  var file = "serviceMessages.htm";
  if (PLATFORM != "Central") {file = "serviceMessages.cgi";}
  doClearTempView = true;
  updateContent("/pages/tabs/statusviews/" + file);
};

loadFavorites = function() {
  doClearTempView = true;
  updateContent("/pages/tabs/favorites.htm");
};

loadFavViewer = function(id) {
  doClearTempView = true;
  updateContent("/pages/tabs/favViewer.htm","&id="+id);
};

loadFavOverview = function() {
  doClearTempView = true;
  updateContent("/pages/tabs/user/favOverview.htm");
};

loadNewFav = function() {
  doClearTempView = true;
  updateContent("/pages/tabs/user/newFav.htm");
};

loadLinkProg = function() {
  doClearTempView = true;
  updateContent("/pages/tabs/admin/linkprog.htm");
};

loadSystemConfig = function() {
  doClearTempView = true;
  updateContent("/pages/tabs/admin/systemconfig.htm");
};

loadSystemConfigUser = function() {
  doClearTempView = true;
  updateContent("/pages/tabs/user/systemConfigUser.htm");
};

loadSystemVars = function() {
  doClearTempView = true;
  updateContent("/pages/tabs/admin/systemvars.htm");
};

loadPrograms = function()
{
  doClearTempView = true;
  updateContent("/pages/tabs/admin/views/programs.htm");
};

loadProgramList = function(filter)
{
  doClearTempView = true;
  if( typeof filter == "string" )
  {
    conInfo("loadProgramList: Filter = ["+filter+"]");
    updateContent("/pages/tabs/admin/views/programlist.htm", "", 'system.SetSessionVar("sessionPrgIsFiltered", true);system.SetSessionVar("sessionPrgFilter","'+filter+'");' );
  }
  else
  {
    updateContent("/pages/tabs/admin/views/programlist.htm");
  }
};

loadHandlingRooms = function(roomId)
{
  doClearTempView = true; 
  if (typeof(roomId) == "undefined") { updateContent('/pages/tabs/control/rooms.htm'); }
  else                               { updateContent('/pages/tabs/control/rooms.htm', roomId); }
};

loadHandlingFunctions = function(funcId)
{
  doClearTempView = true; 
  if (typeof(funcId) == "undefined") { updateContent('/pages/tabs/control/functions.htm'); }
  else                               { updateContent('/pages/tabs/control/functions.htm', funcId); }
};

loadHandlingDevices = function()
{
  doClearTempView = true; 
  updateContent('/pages/tabs/control/devices.htm');
};

loadHandlingPrograms = function()
{
  doClearTempView = true; 
  updateContent('/pages/tabs/control/programs.htm');
};

ccuAdminFirstStartup = function() {
  doClearTempView = true;
  updateContent('/pages/tabs/admin/adminFirstStart.htm');
};

ccuUserFirstStartup = function() {
  doClearTempView = true;
  updateContent('/pages/tabs/user/userFirstStart.htm');
};

loadSysconfigUserAdmin = function()
{
  doClearTempView = true; 
  updateContent('/pages/tabs/admin/userAdministration.htm');
};

loadSysconfigSysVars = function()
{
  doClearTempView = true; 
  updateContent('/pages/tabs/admin/systemvars.htm');
};

loadStatusviewSysProtocol = function()
{
  doClearTempView = true; 
  updateContent('/pages/tabs/control/systemProtocol.htm');
};


loadStatusviewSysVars = function()
{
  doClearTempView = true; 
  updateContent('/pages/tabs/control/sysvars.htm');
};


loadNewDevices = function(options) {
  doClearTempView = true;
  bCheckForAllChannels = true;
  //bCheckForAllChannels = false;
  /*
  if (options) {
    bCheckForAllChannels = (options.fromTeachIn == true) ? true : false;
  }
  */

  updateContent("/pages/tabs/admin/views/newdevices.htm");
};

loadDevicesToChange = function(SNNewDev, TypeNewDev, IDNewDev)
{
  doClearTempView = true;
  updateContent("/config/ic_seldevice.cgi", "&SNNewDev="+SNNewDev+"&TypeNewDev="+TypeNewDev+"&IDNewDev="+IDNewDev);
};

loadRoomList = function() {
  doClearTempView = true;
  updateContent("/pages/tabs/admin/views/rooms.htm");
};

loadFunctionList = function() {
  doClearTempView = true;
  updateContent("/pages/tabs/admin/views/functions.htm");
};

loadSystemControl = function() {
  doClearTempView = true;
  updateContent("/config/control_panel.cgi");
};
  
loadNewLinkPage = function()
{
  updateContent("/config/ic_selchannel.cgi");
};

setPath = function (path) {
  var title=document.title;
  if (title != 'OpenCCU WebUI') {
    title = '[' + title.escapeHTML() + '] ';
  } else {
    title = '';
  }

  if ($("PagePath")) {
    var s = '';
    if (path.length > 0) {
      s = "<span onclick='WebUI.enter(StartPage);'>" + title + translateKey('startPage') + "</span>&nbsp;&gt; " + path;
    } else {
      s = "<span id='PagePathSpan'>" + title + translateKey('startPage') + "</span>";
    }

    $("PagePath").innerHTML = s;
    translatePage("#PagePath");
  }
};  



logout = function() {
  // disable logout button
  jQuery("#btnLogOut > div").css('color', 'graytext');
  jQuery("#btnLogOut > div").attr("onclick", "").unbind("click");

  // create ProgressBar
  ProgressBar = new ProgressBarMsgBox(translateKey('logoutInProgress'), 1);
  ProgressBar.show();
  ProgressBar.StartKnightRiderLight();

  // stop all update monitors
  regaMonitor.stop();
  InterfaceMonitor.stop();

  // save the regadom first, since Session.logout ends the session
  homematic('system.saveObjectModel', {}, function() {
    homematic('Session.logout', {}, function() {
      ProgressBar.hide();
      ProgressBar.StopKnightRiderLight();
      location.href = "/logout.htm?lang="+getLang();
    });
  });
};


/* * * * * * * * * * * * * * * * * * * * * * * * *
 * * * * *     Misc Functions        * * * * * * *
 * * * * * * * * * * * * * * * * * * * * * * * * */

/* Funktion für Popup */
CreatePopup = function(id, type)
{
  dlgPopup = new iseMessageBox(id, type, false);
  PopupClose = function()
  {
    dlgPopup.hide();
  };
  dlgPopup.ShowPopup();
};

buildPropTable= function(id) {
  var opts = {
    evalScripts: true,
    onComplete: function(trans) {
      centerMessageBox();
    }
  };
  var url = "/esp/system.htm?sid=" + SessionId + "&action=buildPropTable&id="+id;
  new Ajax.Updater("propTable", url, opts);
};

TestMe = function(id) {
  iseChannel.Test(id);
};

initCenterBox = function() {
  var centerBoxSel = jQuery("#centerbox");
  centerBoxSel.css({"overflow":"", "top":"50%"});
};

centerMessageBox = function() {
  var  dimCenterBox = $("centerbox").getDimensions();

  initCenterBox();

  if ($("messagebox")) {
    var msgbox = $("messagebox"),
    dimMsgBox = msgbox.getDimensions();
    msgbox.style.marginLeft = -(dimMsgBox.width / 2) + 'px';
    msgbox.style.left = '50%';
    msgbox.style.marginTop = -(dimMsgBox.height / 2) + 'px';

    /*if(dimCenterBox.height == 0) {
      msgbox.style.marginTop = -(dimMsgBox.height / 2) + 'px';
    } else {
      msgbox.style.marginTop = (dimMsgBox.height / 2) + 'px';
    }*/
  }
};

/**
 * Largest size of a dialog in the current browser window: the window without
 * its margins, but at least the minimum size, and never more than the window.
 **/
getDialogMaxSize = function() {
  var windowWidth = WebUI.getWidth(), windowHeight = WebUI.getHeight();
  return {
    width:  Math.min(windowWidth,  Math.max(DIALOG_VIEWPORT_MIN_WIDTH,  windowWidth  - 2 * DIALOG_VIEWPORT_MARGIN)),
    height: Math.min(windowHeight, Math.max(DIALOG_VIEWPORT_MIN_HEIGHT, windowHeight - 2 * DIALOG_VIEWPORT_MARGIN))
  };
};

/**
 * Shift that brings a dialog into the browser window along one axis.
 *
 * start: left or top edge of the dialog in the window
 * size:  width or height of the dialog
 * room:  width or height of the window
 *
 * The margin to the window edge is kept only as far as there is room for it,
 * and a dialog larger than the window keeps its left or top edge visible.
 **/
getDialogShiftIntoWindow = function(start, size, room) {
  var margin = Math.min(DIALOG_VIEWPORT_MARGIN, Math.max(0, (room - size) / 2));
  var lowest = margin;
  var highest = Math.max(lowest, room - margin - size);
  return Math.min(Math.max(start, lowest), highest) - start;
};

/**
 * Shift that keeps a dragged dialog reachable along one axis, i.e. with a part
 * of it inside the browser window (parameters as in getDialogShiftIntoWindow).
 *
 * lowest: smallest start allowed
 * strip:  part that stays visible at the right or lower edge of the window
 **/
getDialogShiftToReach = function(start, size, room, lowest, strip) {
  var highest = room - Math.min(strip, size);
  return Math.max(Math.min(start, highest), lowest) - start;
};

/**
 * Limits the position a dialog is dragged to, so that it can always be dragged
 * back: DIALOG_REACH_WIDTH of it stay visible at the left and right edge of the
 * window and DIALOG_REACH_HEIGHT, i.e. its title, at the lower edge. It does not
 * leave the window at the upper edge, unless it is higher than the window: then
 * up to its lower edge, to reach the buttons there.
 *
 * position: new position {left, top} in px, as for the CSS properties
 * current:  the position the dialog has now, in the same way
 *
 * Returns the position to use.
 **/
limitDialogPosition = function(element, position, current) {
  var rect = element.getBoundingClientRect();
  var left = rect.left + position.left - current.left;
  var top  = rect.top  + position.top  - current.top;
  var windowWidth = WebUI.getWidth(), windowHeight = WebUI.getHeight();
  return {
    left: position.left + getDialogShiftToReach(left, rect.width, windowWidth,
      Math.min(DIALOG_REACH_WIDTH, rect.width) - rect.width, DIALOG_REACH_WIDTH),
    top:  position.top  + getDialogShiftToReach(top, rect.height, windowHeight,
      Math.min(0, windowHeight - rect.height), DIALOG_REACH_HEIGHT)
  };
};

/**
 * Makes a dialog draggable by jQuery UI (options as there) and keeps it
 * reachable, see limitDialogPosition().
 **/
makeDialogDraggable = function(element, options) {
  var opts = jQuery.extend({}, options);
  jQuery(element).draggable(jQuery.extend({}, opts, {
    drag: function(event, ui) {
      var box = jQuery(this);
      var position = limitDialogPosition(this, ui.position,
        {left: parseFloat(box.css("left")) || 0, top: parseFloat(box.css("top")) || 0});
      ui.position.left = position.left;
      ui.position.top  = position.top;
      if (typeof opts.drag == "function") { return opts.drag.call(this, event, ui); }
    }
  }));
};

/**
 * The same as option "snap" for a dialog made draggable by script.aculo.us
 * (new Draggable(element, {snap: snapDialogPosition})).
 **/
snapDialogPosition = function(left, top, draggable) {
  var current = draggable.currentDelta();
  var position = limitDialogPosition(draggable.element, {left: left, top: top},
    {left: current[0], top: current[1]});
  return [position.left, position.top];
};

/**
 * Size of a dialog (px, with border) last set by the grip and kept under
 * storageKey by enableDialogResize(), within the minimum size and the size of
 * the browser window (see getDialogMaxSize()). null if no valid size is kept.
 **/
loadDialogSize = function(storageKey, minWidth, minHeight) {
  var value = null;
  try { value = localStorage.getItem(DIALOG_SIZE_STORAGE_PREFIX + storageKey); } catch (e) {}
  // written as "<width>x<height>", but the browser storage can be changed by anyone
  var match = /^(\d{1,5})x(\d{1,5})$/.exec(value || "");
  if (!match) { return null; }

  var maxSize = getDialogMaxSize();
  return {
    width:  Math.min(maxSize.width,  Math.max(minWidth,  parseInt(match[1], 10))),
    height: Math.min(maxSize.height, Math.max(minHeight, parseInt(match[2], 10)))
  };
};

/**
 * Makes a dialog resizable by the grip in its lower right corner. The dialog
 * stays within the browser window, also when the window gets smaller.
 *
 * element: the dialog (element, selector or jQuery object)
 * options: minWidth, minHeight  smallest size of the dialog
 *          growElement          optional selector of an element inside the dialog
 *                               whose height follows the height of the dialog
 *          growElementMinHeight smallest height of growElement
 *          height               optional height of the dialog when made resizable
 *          onResize             optional function(width, height), called after
 *                               each size change of the dialog
 *          storageKey           optional key under which the size set by the grip
 *                               is kept in the browser, see loadDialogSize()
 *          restoreSize          with storageKey: the dialog gets the size kept
 *                               under it when made resizable (instead of height)
 **/
enableDialogResize = function(element, options) {
  var dialog = jQuery(element);
  if ((dialog.length == 0) || (typeof jQuery.fn.resizable != "function")) { return; }

  disableDialogResize(dialog);

  var opts = jQuery.extend({
    minWidth: 0,
    minHeight: 0,
    growElement: null,
    growElementMinHeight: 0,
    height: null,
    onResize: null,
    storageKey: null,
    restoreSize: false
  }, options);
  var growElement = opts.growElement ? dialog.find(opts.growElement) : jQuery();

  // largest overflow of the dialog and of the scrolling areas around growElement
  var getOverflow = function() {
    var overflow = 0;
    growElement.parentsUntil(dialog).add(dialog).each(function() {
      if (jQuery(this).css("overflow-y") != "visible") {
        overflow = Math.max(overflow, this.scrollHeight - this.clientHeight);
      }
    });
    return overflow;
  };

  // gives growElement the height that is left: first surely too high, then
  // reduced by what overflows, so wrapped text and tables are measured as
  // the browser lays them out; 1px less, because scrollHeight is rounded
  var fitGrowElement = function() {
    // (a max-height of the page, e.g. of #tableContainer, would keep it small)
    growElement.css("max-height", "none");
    var height = growElement.height() + dialog[0].clientHeight;
    growElement.height(height);
    growElement.height(Math.max(opts.growElementMinHeight, height - getOverflow() - 1));
  };

  var applySize = function() {
    if (growElement.length) { fitGrowElement(); }
    if (typeof opts.onResize == "function") {
      opts.onResize(dialog.width(), dialog.height());
    }
  };

  // move the dialog back into the window if a part of it is outside
  var keepInWindow = function() {
    var rect = dialog[0].getBoundingClientRect();
    var dx = getDialogShiftIntoWindow(rect.left, rect.width,  WebUI.getWidth());
    var dy = getDialogShiftIntoWindow(rect.top,  rect.height, WebUI.getHeight());
    if (dx != 0) { dialog.css("left", (parseFloat(dialog.css("left")) + dx) + "px"); }
    if (dy != 0) { dialog.css("top",  (parseFloat(dialog.css("top"))  + dy) + "px"); }
  };

  // limits of the size of the dialog, given as size including its border
  var setLimits = function(maxWidth, maxHeight) {
    var frameWidth  = dialog.outerWidth()  - dialog.width();
    var frameHeight = dialog.outerHeight() - dialog.height();
    dialog.resizable("option", {
      minWidth:  Math.min(opts.minWidth,  maxWidth)  - frameWidth,
      minHeight: Math.min(opts.minHeight, maxHeight) - frameHeight,
      maxWidth:  maxWidth  - frameWidth,
      maxHeight: maxHeight - frameHeight
    });
    return {width: maxWidth - frameWidth, height: maxHeight - frameHeight};
  };

  // at the start of a resize: the grip may not leave the window
  var onResizeStart = function() {
    var maxSize = getDialogMaxSize();
    var rect = dialog[0].getBoundingClientRect();
    setLimits(Math.min(maxSize.width,  WebUI.getWidth()  - DIALOG_VIEWPORT_MARGIN - rect.left),
              Math.min(maxSize.height, WebUI.getHeight() - DIALOG_VIEWPORT_MARGIN - rect.top));
  };

  var limitToWindow = function() {
    var maxSize = getDialogMaxSize();
    var limit = setLimits(maxSize.width, maxSize.height);
    if ((dialog.width() > limit.width) || (dialog.height() > limit.height)) {
      dialog.width(Math.min(dialog.width(), limit.width));
      dialog.height(Math.min(dialog.height(), limit.height));
      applySize();
    }
    keepInWindow();
  };

  var onWindowResize = function(event) {
    // the resize events of jQuery UI bubble up to the window as well
    if (event.target !== window) { return; }
    if (!jQuery.contains(document.documentElement, dialog[0])) {
      jQuery(window).off("resize", onWindowResize);
      return;
    }
    limitToWindow();
  };

  // at the end of a resize: keep the size the user has set (not a size the
  // dialog gets from a smaller window), as "<width>x<height>" with border
  var saveSize = function() {
    if (!opts.storageKey) { return; }
    try {
      localStorage.setItem(DIALOG_SIZE_STORAGE_PREFIX + opts.storageKey,
        Math.round(dialog.outerWidth()) + "x" + Math.round(dialog.outerHeight()));
    } catch (e) {}
  };

  dialog.addClass("DialogResizable").resizable({
    handles: "se",
    start: onResizeStart,
    resize: applySize,
    stop: saveSize
  });
  // the larger grip icon of the jQuery UI theme, the small one is hard to see
  dialog.children(".ui-resizable-se").removeClass("ui-icon-gripsmall-diagonal-se").addClass("ui-icon-grip-diagonal-se");
  var savedSize = (opts.restoreSize && opts.storageKey) ?
    loadDialogSize(opts.storageKey, opts.minWidth, opts.minHeight) : null;
  if (savedSize) {
    dialog.width(savedSize.width - (dialog.outerWidth() - dialog.width()));
    dialog.height(savedSize.height - (dialog.outerHeight() - dialog.height()));
  } else if (opts.height) {
    dialog.height(opts.height - (dialog.outerHeight() - dialog.height()));
  }
  if (dialog[0].style.height) {
    applySize();
  }
  limitToWindow();
  jQuery(window).on("resize", onWindowResize);
  dialog.data(DIALOG_RESIZE_DATA_KEY, {options: options, onWindowResize: onWindowResize});
};

/**
 * Ends enableDialogResize() for a dialog. The dialog gets its automatic height
 * back. Returns the options it was made resizable with (null if it was not).
 **/
disableDialogResize = function(element) {
  var dialog = jQuery(element);
  var state = dialog.data(DIALOG_RESIZE_DATA_KEY);
  if (!state) { return null; }

  jQuery(window).off("resize", state.onWindowResize);
  if (dialog.hasClass("ui-resizable")) { dialog.resizable("destroy"); }
  dialog.removeClass("DialogResizable").removeData(DIALOG_RESIZE_DATA_KEY).css("height", "");
  return state.options;
};

/**
 * Makes a dialog resizable that is built again from its template when its
 * content changes (ChannelChooser, MultiChannelChooser: updateView() after a
 * filter or sort), see enableDialogResize(): it gets the size and place of
 * the dialog it replaces, previousRect (getBoundingClientRect() of it), or,
 * when shown (previousRect null), the size kept under options.storageKey,
 * centered in the window.
 **/
enableRebuiltDialogResize = function(element, previousRect, options) {
  var dialog = jQuery(element);
  if (dialog.length == 0) { return; }
  if (previousRect) {
    // (also if the browser could not keep the size)
    dialog.width(previousRect.width - (dialog.outerWidth() - dialog.width()));
    dialog.height(previousRect.height - (dialog.outerHeight() - dialog.height()));
  }
  enableDialogResize(dialog, jQuery.extend({restoreSize: !previousRect}, options));

  var width = dialog.outerWidth(), height = dialog.outerHeight();
  if (previousRect) {
    var parentRect = dialog.offsetParent()[0].getBoundingClientRect();
    var left = previousRect.left + getDialogShiftIntoWindow(previousRect.left, width,  WebUI.getWidth());
    var top  = previousRect.top  + getDialogShiftIntoWindow(previousRect.top,  height, WebUI.getHeight());
    dialog.css({position: "absolute", marginLeft: "0px", marginTop: "0px",
      left: (left - parentRect.left) + "px", top: (top - parentRect.top) + "px"});
  } else {
    // centered by its left and top of 50%, in the size it has now
    dialog.css({left: "50%", top: "50%",
      marginLeft: -(width / 2) + "px", marginTop: -(height / 2) + "px"});
  }
};

saveDlgResult = function(id) {
  dlgResult = id; 
};

checkTimeVal = function(val) {
  var sSplit = new Array(2);

  if (val.length != 5) { return false; }
  sSplit = val.split(':');
  if (sSplit.length != 2) { return false; }
  if (isNaN(sSplit[0]))   { return false; }
  if (isNaN(sSplit[1]))   { return false; }

  var iTmp = parseInt(sSplit[0],10);
  if ((iTmp < 0) || (iTmp > 23)) { return false; }
  iTmp = parseInt(sSplit[1],10);
  if ( (iTmp < 0) || (iTmp > 59) ) { return false; }
  
  return true;
};

setFooter = function(s)
{
   $("footer").innerHTML = s;
   translatePage("#footer");
};

SetFilter = function(id)
{
  return;
/*  
  if ($(id)) {
    var inplist = $(id).getElementsByTagName('input');
    for (var i = 0; i < inplist.length; i++) {
      var tmpId = inplist[i].id.substr(6);
      if (inplist[i].checked === true) 
        filterOptions.addFilter(tmpId);
      else 
        filterOptions.removeFilter(tmpId);
      // TODO: Channel-Liste neu laden (mit Filtern)
    }
  }
*/
};

 // Prüft anhand der filterOptions ob Checkboxen in Submenüs gesetzt werden sollen
selectFilters = function(divToShow) {
 if ($(divToShow)) {
    var inplist = $(divToShow).getElementsByTagName('input');
    for (var i = 0; i < inplist.length; i++) {
      var tmpId = inplist[i].id.substr(6);
      if (filterOptions.isFilterId(tmpId)) 
        inplist[i].checked = true;
      else 
        inplist[i].checked = false;
    }
  }
};

writeDevProg = function(tdParent, chnObj, bClosePopup) {
  var tblSub = Builder.node('table', {width: '100%'});
  var tbodySub = Builder.node('tbody');
  var trSub = Builder.node('tr');
  var tdSub = Builder.node('td');
  var divSub = Builder.node('div', {className: 'StdButton'}, translateKey('btnDirectLinks'));

  divSub = $(divSub);
  var iTmp = 0;
  if( chnObj['gm'] )
    iTmp = 1;
  divSub.onclick = function() 
  { 
    WebUI.enter(LinkListPage, {
      "iface"  : chnObj['deviface'],
      "channel": chnObj['sn'],
      "keypair": iTmp
    });
    if (bClosePopup) { PopupClose(); }
  };
  tdSub.appendChild(divSub);
  trSub.appendChild(tdSub);
  tbodySub.appendChild(trSub);
  trSub = Builder.node('tr');
  tdSub = Builder.node('td');
  divSub = Builder.node('div', {className: 'StdButton'}, translateKey('btnPrograms'));

  divSub.onclick = function() { loadProgramList(chnObj['enumprgfilter']); if(bClosePopup)PopupClose();  };
  tdSub.appendChild(divSub);
  trSub.appendChild(tdSub);
  tbodySub.appendChild(trSub);
  tblSub.appendChild(tbodySub);
  tdParent.appendChild(tblSub);
};

writeTestField = function(td, ids, tm, exist, running)
{
  var cn = "TestButtonDisabled";
  var sDate = '--:--:--';
  var sStyle = "OkButton";
  if( running )
  {
    sStyle = "OkButtonRunning";
  }
  else
  {
    sDate = tm;
    if( exist ) { cn = "TestButton colorGradient borderRadius2px"; }
  }

  var chid = ids.toString().split("\t").join("T");
  var div = Builder.node('div', {id:'TestButtonCH'+chid,className: cn}, translateKey('btnTest') /*'Test'*/);
  td.appendChild(div);

  if( exist && !running )
  {
    div.onclick = function()
    {
      iseChannels.Test(ids);
      $('TestButtonCH'+chid).className = 'TestButtonDisabled';
      $('OkButtonCH'+chid).className = 'OkButtonRunning';
      $('TestDateCH'+chid).innerHTML = '--:--:--';
    };
  }
  div = Builder.node('div', {id:'OkButtonCH'+chid,className: sStyle}, translateKey('btnOk') /*'OK'*/);
  td.appendChild(div);
  div = Builder.node('div', {id:'TestDateCH'+chid,className: 'TestDate'}, sDate);
  td.appendChild(div);
};

startUpdateTest = function(chid)
{
  setTimeout( "callbackStartUpdateTest("+chid+")", 5000 );
};

callbackStartUpdateTest = function(chid)
{
  var url = "/esp/system.htm?sid=" + SessionId;
  var pb = "string action = 'TestRunning';";
  pb += 'string id = "' + chid + '";';
  var opts = 
  {
    postBody: ReGa.encode(pb),
    onComplete: function(t) 
    {
      $("TestDateCH"+chid).innerHTML = t.responseText;
      if( t.responseText == "--:--:--" )
      {
        $("OkButtonCH"+chid).className = "OkButton";
      }
      else
      {
        $("OkButtonCH"+chid).className = "OkButtonRunning";
      }
    }
  };  
  new Ajax.Request(url, opts);
};

showInvisibleElems = function(devID) {
  var jBtnAddToGroupElm = jQuery("#btnAddToGroup" + devID),
    jBtnCreateNewGroupElm = jQuery("#btnCreateNewGroup" + devID),
    jActionElms = jQuery("[name='newDevAction" + devID + "']"),
    jBtnAutoRename = jQuery("#btnRename_" + devID);
  jActionElms.show();
  jBtnAddToGroupElm.show();
  jBtnCreateNewGroupElm.show();
  jBtnAutoRename.show();
};

showDeviceError = function(devID) {
  jQuery("#readyBtn" + devID).text(translateKey("stringTableError"));
};

allChannelsAvailable = function(devID) {
  var numberOfLoops = 60;
  conInfo("timeoutCounter " + devID + ": " + timeoutCounter[devID] );
  if (timeoutCounter[devID] < numberOfLoops) {
    timeoutCounter[devID]++;

    homematic("Device.get", {"id": devID}, function (device) {
      devID = devID.toString();
      var numberOfChannels = device.channels.length;
      conInfo("numberOfChannels: " + numberOfChannels);

      // Noch kein Kanal vorhanden
      if (numberOfChannels == 0) {
        window.setTimeout(function () {
          conInfo("No channels available yet. Check again");
          allChannelsAvailable(devID);
        }, 1000);
      } else {
        if (numberOfChannels != tmpNoOfChannels[devID]) {
          window.setTimeout(function () {
            conInfo("tmpNoOfChannels: " + tmpNoOfChannels[devID] + "- numberOfChannels: " + numberOfChannels + " Check again number of channels");
            tmpNoOfChannels[devID] = numberOfChannels;
            allChannelsAvailable(devID);
          }, 1000);
        } else {
          conInfo("All channels available - number of channels: " + numberOfChannels);
          var jReadyBtnElm = jQuery("#readyBtn" + devID),
            jWaitAnimationElm = jQuery("#waitForReadyBtn"+devID);
          jWaitAnimationElm.hide();
          jReadyBtnElm.addClass("StdButton CLASS04308 border1px");
          jReadyBtnElm.text(translateKey('btnReady'));
          jReadyBtnElm.bind("click", function () {
            arrayDeleteVal(deviceInputCheckedDevices, devID.toString());
            SetReadyConfigAndHideImgs(devID);
           });
          showInvisibleElems(devID);
          deviceInputCheckedDevices.push(devID);
        }
      }
    });
  } else {
    // Emergency - timeout reached :-(
    jQuery("#newDevActionDEL"+devID).show();
    showDeviceError(devID);
    if (sessionStorage) {
      sessionStorage.setItem("teachInFailure_" + devID, "true");
    }
    return;
  }
};

deviceAlreadyChecked = function(devID) {
  var result = false;
  jQuery.each(deviceInputCheckedDevices, function(index,deviceID){
    if (deviceID == devID) {
      result = true;
    }
  });
  return result;
};

writeReadyField = function(tdParent, obj) {
  var devAlreadyChecked = deviceAlreadyChecked(obj.id),
    devFailure = false;

  if (bCheckForAllChannels && ! devAlreadyChecked) {
    timeoutCounter[obj.id] = 0;
    tmpNoOfChannels[obj.id.toString()] = -1;
    allChannelsAvailable(obj.id);
  } else {
    if (sessionStorage) {
      if (sessionStorage.getItem("teachInFailure_" + obj.id) == "true") {
        devFailure = true;
      }
    }
  }

  var sn = obj['sn'];
  var objId = obj['id'];
  var tbl = Builder.node('table', {width: '100%', cellpadding: '0', id:obj['sn'] });
  var tr = Builder.node('tr');
  var td = Builder.node('td');
  var div;

  if ((bCheckForAllChannels && (! devAlreadyChecked)) || (devFailure)) {
    div = Builder.node('div', {
       id: 'readyBtn' + objId
    }, '' /*show waiting animation*/ );

    img = Builder.node('img', {
      id: 'waitForReadyBtn' + objId,
      src: '/ise/img/ajaxload_white.gif'
    }, '');

    div.appendChild(img);

  } else {
    div = Builder.node('div', {
      className: 'StdButton CLASS04308 border1px',
      id: 'readyBtn' + objId,
      onclick: "SetReadyConfigAndHideImgs(" + objId + ")"
    }, translateKey('btnReady') /*"Fertig"*/);
    window.setTimeout(function() {jQuery("#btnRename_" + objId).show();}, 100); // Show the auto rename btn
  }

  if( ! obj['readyconfig'] )
  {
    div._isReady = false;
  }
  else
  {
    div._isReady = true;
  }
  td.appendChild(div);
  tr.appendChild(td);
  tbl.appendChild(tr);
  tdParent.appendChild(tbl);
};

removeErrorFlag = function(devID) {
  if (sessionStorage && sessionStorage.getItem("teachInFailure_" + devID) != null) {
    sessionStorage.removeItem("teachInFailure_" + devID);
  }
};

writeDeviceAction = function(tdParent, includeChecks, bIsDev, bDelBtn, obj, bIsGroup) {
  var HmIPIfaceSelector = "HmIP-RF",
    devFailure = false;

  if (sessionStorage) {
    if (sessionStorage.getItem("teachInFailure_" + obj.id) == "true") {
      devFailure = true;
    }
  }

  var id = 0;
  var hidden = ((! bCheckForAllChannels || deviceAlreadyChecked(obj.id)) && (devFailure == false)) ? "" : "hidden";

  if (obj) { id = obj['id']; }
  var tbl = Builder.node('table', {
    width: '100%',
    cellpadding: '0'
  }, [
   Builder.node('colgroup', [
     Builder.node('col', {width: '40%'}),
     Builder.node('col', {width: '60%'})
   ])
  ]);
  var tbody = Builder.node('tbody');
  var tr = Builder.node('tr');
  var tdLeft = Builder.node('td');
  var tdRight = Builder.node('td');

  // buttons Löschen / Einstellen
  var tblSub = Builder.node('table', {width: '100%'});
  var tbodySub = Builder.node('tbody');
  var trSub;

  if (!devFailure) {
    trSub = Builder.node('tr', {id: "newDevActionDEL" + id, name: 'newDevAction' + id, className: hidden});
  } else {
    window.setTimeout(function() {showDeviceError(id);},500);
    trSub = Builder.node('tr', {id: "newDevActionDEL" + id, name: 'newDevAction' + id});
  }
  var tdSub = Builder.node('td');
  var s;

  if (bIsDev && bDelBtn) {
   s = "PrepareDeleteDeviceForm('"+ obj['iface']+"', '"+obj['sn']+"', '"+obj['name']+"', '"+obj['type']+"'), arrayDeleteVal(deviceInputCheckedDevices, "+obj['id']+"), removeErrorFlag("+obj['id']+");";

   var divSub = Builder.node('div', {
     className: 'StdButton',
     onclick: s}, translateKey('btnRemove'));
   tdSub.appendChild(divSub);
   trSub.appendChild(tdSub);
   tbodySub.appendChild(trSub);
  }
  trSub = Builder.node('tr', {name: 'newDevAction' + id, className: hidden});
  tdSub = Builder.node('td');
  
  s = "";
  if (
    (obj['type'] != "HmIPW-DRBL4")
    && (obj['type'] != "HmIP-DRBLI4")
    && (obj['type'] != "HmIP-RGBW")
    && (obj['type'] != "HmIP-WGD")
    && (obj['type'] != "HmIP-WGD-PL")
    && (obj['type'] != "HmIPW-WGD")
    && (obj['type'] != "HmIPW-WGD-PL")
    && (obj['type'] != "HmIP-ESI")
    && (obj['type'] != "HmIP-DRG-DALI")
    && (obj['type'] != "HmIP-FALMOT-C8")
    && (obj['type'] != "HmIP-FALMOT-C12")
  ) {

    if (bIsDev) {
      s = "WebUI.enter(DeviceConfigPage, {'iface': '" + obj['iface'] + "', 'address': '" + obj['sn'] + "', 'redirect_url':'GO_BACK'});";
    } else {
      if (bIsGroup) {
        s = "WebUI.enter(DeviceConfigPage, {'iface': '" + obj['deviface'] + "' ,'address': '" + obj['sn'] + "', 'redirect_url':'GO_BACK', 'with_group': 1});";
      } else {
        s = "WebUI.enter(DeviceConfigPage, {'iface': '" + obj['deviface'] + "' ,'address': '" + obj['sn'] + "', 'redirect_url':'GO_BACK'});";
      }
    }
  } else {
    s = "alert(translateKey('hintSetReady'));";
  }
  divSub = Builder.node('div', {className: 'StdButton', onclick: s + "devToConfigure=" + obj['id']}, translateKey('btnConfigure') /*'Einstellen'*/);

  tdSub.appendChild(divSub);
  trSub.appendChild(tdSub);
  tbodySub.appendChild(trSub);

  /* Geraetetausch */
  if (bIsDev && bDelBtn && (obj['iface'] != HmIPIfaceSelector)) {
    //divSub = Builder.node('div', {className: 'StdButton', onclick: 'loadDevicesToChange(\''+obj['sn']+'\',\''+obj['type']+'\')'}, translateKey('replaceDeviceBtn'));
    divSub = Builder.node('div', {className: 'StdButton', onclick: 'loadDevicesToChange(\''+obj['sn']+'\',\''+obj['type']+'\',\''+obj['id']+'\')'}, translateKey('replaceDeviceBtn'));
    tdSub.appendChild(divSub);
    trSub.appendChild(tdSub);
    tbodySub.appendChild(trSub);
  }
  /* END Geraetetausch */
  
  tblSub.appendChild(tbodySub);
  tdLeft.appendChild(tblSub);

  // checkboxes
  if (includeChecks)
  {
    tblSub = Builder.node('table', {name: 'newDevAction' + id, width: '100%', className: hidden});
    tbodySub = Builder.node('tbody');
    trSub = Builder.node('tr');
    var h = {type: 'checkbox', id: 'ha' + id};
    var sH = "";

    
    if( bIsDev )
    {
      sH = 'iseDevices.setHandling('+id+',id)';
    }
    else
    {
      sH = 'iseChannels.setHandling('+id+',id)';
    }
    switch( obj['handle'] )
    {
      case "YES":
        h = Object.extend(h, {checked: ''});
        break;
      case "READONLY":
        sH = "";
        h = Object.extend(h, {disabled: ''});
        h = Object.extend(h, {readonly: ''});
        break;
      default: break;
    }
    h = Object.extend(h, {onclick: sH});
    tdSub = Builder.node('td', [Builder.node('input', h), translateKey('lblUsable') /*'bedienbar'*/]);
    Element.setStyle(tdSub, {textAlign:"left"});
    trSub.appendChild(tdSub);
    tbodySub.appendChild(trSub);
    trSub = Builder.node('tr');
    var v = {type: 'checkbox', id: 'vi' + id};
    if( obj['vis'] )
    {
      v = Object.extend(v, {checked: ''});
      conInfo("Object "+obj['id']+":"+obj['name']+" is visble");
    }
    else
    {
      conInfo("Object "+obj['id']+":"+obj['name']+" is NOT visble");
    }
    if( bIsDev )
    {
      v = Object.extend(v, {onclick: 'iseDevices.setVisible('+id+',id)'});
    }
    else
    {
      v = Object.extend(v, {onclick: 'iseChannels.setVisible('+id+',id)'});
    }
    tdSub = Builder.node('td', [Builder.node('input', v), translateKey('lblVisible') /*'sichtbar'*/]);
    Element.setStyle(tdSub, {textAlign:"left"});

    trSub.appendChild(tdSub);
    tbodySub.appendChild(trSub);
    trSub = Builder.node('tr');
    var p = {type: 'checkbox', id: 'pr' + id};
    if (obj['proto'])
     p = Object.extend(p, {checked: ''});
    if (bIsDev)
     p = Object.extend(p, {onclick: 'iseDevices.setProto('+id+',id)'});
    else
     p = Object.extend(p , {onclick: 'iseChannels.setProto('+id+',id)'});
    tdSub = Builder.node('td', [Builder.node('nobr', [Builder.node('input', p), translateKey('lblRecorded') /*'protokolliert'*/])]);
    Element.setStyle(tdSub, {textAlign:"left"});
    trSub.appendChild(tdSub);
    tbodySub.appendChild(trSub);
    tblSub.appendChild(tbodySub);
    tdRight.appendChild(tblSub);
  }

  tr.appendChild(tdLeft);
  tr.appendChild(tdRight);
  tbody.appendChild(tr);
  tbl.appendChild(tbody);
  tdParent.appendChild(tbl);
};

spaceCut = function(s) {
  if (s)
  {
    var arTmp = s.split(' ');
    var z = new Array();
    
    for(var i = 0; i < arTmp.length; i++)
    {
      if (arTmp[i] !== "")
      {
        z[z.length] = document.createTextNode(arTmp[i]);
        z[z.length] = document.createElement('br');
      }
    }
    z.pop();
    return z;
  }
  return "";
};

spaceCutHtmlIf = function(s, iCount) {
  if (s)
  {
    var sRet = "";
    var arTmp = s.split(' ');
    var iTmp = 0;
    
    if (arTmp.length > iCount)
    {
      for (var i = 0; i < arTmp.length; i++)
      {
        sRet += arTmp[i] + " ";
        iTmp++;
        if (iTmp == iCount)
        {
          sRet += "<br />";
          iTmp = 0;
        }
      }
      return sRet;
    }
    else { return s; }
  }
  else { return ""; }
};

semCut = function(s) {
  if (s)
  {
    var arTmp = s.split(';');
    var z = new Array();
    for (var i = 0; i < arTmp.length; i++)
    {
      if (arTmp[i] !== "")
      {
        z[z.length] = document.createTextNode(arTmp[i]);
        z[z.length] = document.createElement('br');
      }
    }
    z.pop();
    return z;
  }
  return "";
};

strCut = function(s, bCountOnly, bPlainText) {
  var CUTS = ".:-";
  var MAX_WITHOUT_CUT = 8;
  var bCutChar = false;
  var iSinceLastCut = 0;
  var ret = "";
  var arSplit = new Array();
  var iLastCutPos = 0;
  var i;
  
  if(s)
  {
    for (i = 0; i < s.length; i++) {
      var c = s.charAt(i);
      
      if (!bCountOnly) {
        for (var x = 0; x < CUTS.length; x++) {
          bCutChar = false;
          if (c == CUTS.charAt(x)) {
            arSplit[arSplit.length] = s.slice(iLastCutPos, i+1);
            iLastCutPos = i+1;
            iSinceLastCut = 0;
          }
        }
      }
    
      iSinceLastCut++;
      if (iSinceLastCut == MAX_WITHOUT_CUT) {
        arSplit[arSplit.length] = s.slice(iLastCutPos, i);
        iLastCutPos = i;
        iSinceLastCut = 0;
      }
    }
    if (iLastCutPos !== 0) { arSplit[arSplit.length] = s.slice(iLastCutPos, i); }
    else                   { arSplit[arSplit.length] = s; }
    
    if (bPlainText) {
      var _s = "";
      for (i = 0; i < arSplit.length; i++) {
        _s += arSplit[i] + "<br />";
      } 
      return _s;
    }
    else {
      var z = new Array();
      for (i = 0; i < arSplit.length; i++) {
        z[z.length] = document.createTextNode(arSplit[i]);
        z[z.length] = document.createElement('br');
      }
      return z;
    }
  }
};

tabToBr = function(s) {
  if (s) {
    var arTmp = s.split('\t');
    var z = new Array();
    for(var i = 0; i < arTmp.length; i++)
    {
      if (arTmp[i] !== "")
      {
        z[z.length] = document.createTextNode(arTmp[i]);
        z[z.length] = document.createElement('br');
      }
    }
    z.pop();
    return z;
  }
  return "";
};

insertBR = function(s) {
  var z = new Array();
  var arSplit = s.split('\t');
  for (var i = 0; i < arSplit.length; i++)
  {
    if (arSplit[i] !== "") 
    {
      z[z.length] = document.createTextNode(arSplit[i]);
      z[z.length] = document.createElement('br');
    }
  }
  if (z.length > 1)
    z.pop();
  return z;
};

show = function(id) {
  if ($(id))
    $(id).show();
};

hide = function(id) {
  if($(id))
    $(id).hide();
};

setProtoIfExist = function(id, bProto) {
  if ($("pr" + id)) {
    $("pr" + id).checked = bProto;
  }  
};

setHandlingIfExist = function(id, bHand) {
  if ($("ha" + id)) {
    $("ha" + id).checked = bHand;
  }  
};

setVisibleIfExist = function(id, bVisi) {
  if ($("vi" + id)) {
    $("vi" + id).checked = bVisi;
  }  
};

/*
textEdit = function(ctrlId, id, allowEmptyString, callback, callStrFunc) 
{
  bTxtEditMode = true;
  var iSize = 8;
  if (screen.availWidth >= 1024) iSize = 12;
  if (!$(ctrlId+"inp"))  
  {
    sPrevVal = $(ctrlId).innerHTML;
    var isEmptyAllowed = false;
    if ((allowEmptyString !== null) && (allowEmptyString === true))
    {
      isEmptyAllowed = true;
    }
    var sValue = $(ctrlId).innerHTML;
    while (sValue.indexOf("<br>") > -1){
      sValue = sValue.replace("<br>","");
    }
    while (sValue.indexOf("<BR>") > -1){
      sValue = sValue.replace("<BR>","");
    }
    sValue = sValue.replace(/^\s+/,""); // Left trim
    sValue = sValue.replace(/$\s+/,""); // Left trim         
    sValue = sValue.replace(/<br>/gi, "");
      var s = "<input id='"+ctrlId+"inp' value='"+sValue+"' size='"+iSize+"' maxlength='100' onblur='saveEdit(id, "+id+","+isEmptyAllowed+"," + callback +"," + callStrFunc+")' onkeypress='checkkey(id, "+id+","+isEmptyAllowed+"," + callback + "," + callStrFunc + ", event)'/>";
    //var s = "<input id='"+ctrlId+"inp' value='"+sValue+"' size='"+iSize+"' maxlength='100' onblur=\"saveEdit(id, '"+id+"',"+isEmptyAllowed+"," + callback +"," + callStrFunc+")\" onkeypress=\"checkkey(id, '"+id+"',"+isEmptyAllowed+"," + callback + "," + callStrFunc + ", event)\"/>";
    s = s+"<input type=hidden id='"+ctrlId+"old' value='"+sValue+"'>";
    // var s = "<input id='"+ctrlId+"inp' value='"+sValue+"' size='"+iSize+"' onkeypress='checkkey(id, "+id+","+isEmptyAllowed+"," + callback +", event)'/>";
    $(ctrlId).innerHTML = s;
    $(ctrlId+'inp').focus();
    $(ctrlId+'inp').select();
  }
};
*/

// Text of a cell to edit with textEdit() or textEditInfo(): the name or
// description is HTML encoded in the cell, and its input field gets the text
// as value, not as markup, so that a quote or "<" in a text set by a script
// stays text (OpenCCU/OpenCCU-Base#518).
getTextEditValue = function(cell)
{
  var sValue = (typeof cell.textContent == "string") ? cell.textContent : cell.innerText;
  return (sValue || "").replace(/^\s+|\s+$/g, ""); // trim, also &nbsp;
};

// Input field of textEdit() or textEditInfo() with the text of the cell as
// its value (and as its default value, which saveEdit()/saveEditInfo()
// compare it with). The default value is taken from the value, which the
// input field has already normalized (it drops line breaks).
createTextEditInput = function(ctrlId, sValue, iSize, maxLength)
{
  var inp = document.createElement("input");
  inp.id = ctrlId + "inp";
  inp.value = sValue;
  inp.defaultValue = inp.value;
  inp.size = iSize;
  if (maxLength) inp.maxLength = maxLength;
  return inp;
};

textEdit = function(ctrlId, id, allowEmptyString, callback, callStrFunc) 
{
  bTxtEditMode = true;
  var iSize = 8;
  if (screen.availWidth >= 1024) iSize = 12;
  if (!$(ctrlId+"inp"))  
  {
    var cell = $(ctrlId);
    sPrevVal = cell.innerHTML;
    var isEmptyAllowed = ((allowEmptyString !== null) && (allowEmptyString === true));
    var sValue = getTextEditValue(cell);
    var inp = createTextEditInput(ctrlId, sValue, iSize, 100);
    inp.onblur = function() { saveEdit(this.id, id, isEmptyAllowed, callback, callStrFunc); };
    inp.onkeypress = function(e) { checkkey(this.id, id, isEmptyAllowed, callback, callStrFunc, e); };
    var inpOld = document.createElement("input");
    inpOld.type = "hidden";
    inpOld.id = ctrlId + "old";
    inpOld.value = sValue;
    cell.innerHTML = "";
    cell.appendChild(inp);
    cell.appendChild(inpOld);
    inp.focus();
    inp.select();
  }
};

checkkey = function(ctrlId, id, allowEmptyString, callback, callStrFunc, e) {
  var keycode = 0;
  if (window.event) keycode = window.event.keyCode;
  else if(e) keycode = e.which;
  if (keycode == 13)
    saveEdit(ctrlId, id, allowEmptyString, callback, callStrFunc);
};

checkKeyInfo = function(ctrlId, id, allowEmptyString, e) {
  var keycode = 0;
  if (window.event) keycode = window.event.keyCode;
  else if(e) keycode = e.which;
  if (keycode == 13)
    saveEditInfo(ctrlId, id, allowEmptyString);
};

// The cells whose description is being saved. Such a cell is not edited again until
// the server has answered: a refused description is replaced by the saved one, which
// is what the cell showed before this edit.
infoSavePending = {};

textEditInfo = function(ctrlId, id, allowEmptyString) 
{
  if (infoSavePending[ctrlId]) { return; }
  bTxtEditMode = true;
  var iSize = 8;
  if (screen.availWidth >= 1024) iSize = 12;
  if (!$(ctrlId+"inp"))  
  {
    var cell = $(ctrlId);
    var isEmptyAllowed = ((allowEmptyString !== null) && (allowEmptyString === true));
    sPrevValInfo = cell.innerHTML;
    var inp = createTextEditInput(ctrlId, getTextEditValue(cell), iSize);
    inp.onblur = function() { saveEditInfo(this.id, id, isEmptyAllowed); };
    inp.onkeypress = function(e) { checkKeyInfo(this.id, id, isEmptyAllowed, e); };
    cell.innerHTML = "";
    cell.appendChild(inp);
    inp.focus();
    inp.select();
  }
};

isPasswordAllowed = function(text,minLen,suppressAlert)
{
  var re = new RegExp( '^[a-zA-Z0-9.=!$():;#*ßüäö-]{'+minLen+',}$', 'i' );
  var bRet = re.test( text );
  var bShowAlert = (typeof(suppressAlert)=="undefined");
  //if( !bRet && ( bShowAlert ) ) alert( "Bitte verwenden Sie nur die erlaubten Sonderzeichen [., !, $, (, ), :, ;, #, ß, ä, ö, ü, -]." );
  if( !bRet && ( bShowAlert ) ) alert( translateKey("alertUseOnlySpecialChars") );
  return bRet;
};

/**
 * Prüft, ob ein Text verbotene Sonderzeichen verwendet.
 * Zu diesen Zeichen gehören: <, >, ', ", &, $, [, ], {, } und \
 * --> Es ist alles erlaubt, was nicht verboten ist
 **/
isTextAllowed = function(text, minLen, suppressAlert)
{
  var forbidden   = /[<>'"&$\[\]\{\}\\]/;
  var isForbidden = forbidden.test( text );
  
  if ((isForbidden) && (typeof(suppressAlert) == "undefined"))
  {
    //alert("Bezeichnungen dürfen keines der folgenden Zeichen enthalten: <, >, ', \", &, $, [, ], {, } und \\");
    alert(translateKey("alertCharsNotAllowed"));
  }
  
  return !(isForbidden);
};

// true if the input field of textEdit()/textEditInfo() still has the text it
// was opened with and isTextAllowed() would reject it (a name or description
// set by a script): saving then leaves the text as it is, without an alert.
isUnchangedTextNotAllowed = function(inp, minLen)
{
  return (inp.value == inp.defaultValue) && !isTextAllowed(inp.value, minLen, true);
};



isNumber = function(str) {
  var reg = new RegExp('^[0-9]+$');
  return reg.test(str);
};

if (PLATFORM == "Central")
{  
  saveEdit = function(ctrlId, id, allowEmptyString, callback, callStrFunc)
  {
    // verhindern dass das OnBlur-Event ausgelöst wird wenn mit ENTER bestätigt wurde
    if (!bTxtEditMode) return;
    bTxtEditMode = false;
    var divId = ctrlId.substr(0, ctrlId.length - 3);
    var newVal = $(ctrlId).value;
    var oldV = "";
    if($(divId+"old")){
      oldV = $(divId+"old").value;
      oldV = oldV.replace(/\n/,""); //  trim        
      if (NAV_IE) {
        oldV = oldV.replace(/^\s+|$\s+/,""); // trim
      } else {
        oldV = oldV.replace(/^\s+|\s+$/,""); // trim      
      }
    }
    var minLen = 1;
    if ((allowEmptyString !== null) && (allowEmptyString === true))
    {
      minLen = 0;
    }
    if ( isUnchangedTextNotAllowed($(ctrlId), minLen) )
    {
      $(divId).innerHTML = sPrevVal;
    }
    else if ( isTextAllowed(newVal,minLen) )
    {
      if( id !== 0 )
      {
        if (typeof callback == "function")
        {
          callback(id, newVal);
        }
        iseSystem.saveName(id, newVal, divId, callStrFunc);
        $(divId).innerHTML = newVal;
      }
      else
      {
        if (newVal != oldV){
          iseSystem.checkName( newVal, divId );        
        } else {
          $(divId).innerHTML = sPrevVal;
        }
      }
    }
    else
    {
      $(divId).innerHTML = sPrevVal;
    }
  };
  
  saveEditInfo = function(ctrlId, id, allowEmptyString) 
  {
    // verhindern dass das OnBlur-Event ausgelöst wird wenn mit ENTER bestätigt wurde
    if (!bTxtEditMode) return;
    bTxtEditMode = false;
    var divId = ctrlId.substr(0, ctrlId.length - 3);
    var newVal = $(ctrlId).value;
    var minLen = 1;
    if ((allowEmptyString !== null) && (allowEmptyString === true))
    {
      minLen = 0;
    }
    if ( isUnchangedTextNotAllowed($(ctrlId), minLen) )
    {
      $(divId).innerHTML = sPrevValInfo;
    }
    else if ( isTextAllowed(newVal,minLen) )
    {
      $(divId).innerHTML = newVal;
      // (a refused description: the cell shows the saved one again)
      var prevValInfo = sPrevValInfo;
      if( id !== 0 )
      {
        infoSavePending[divId] = true;
        iseSystem.saveDesc(id, newVal, function() { if ($(divId)) { $(divId).innerHTML = prevValInfo; } }, function() { delete infoSavePending[divId]; });
      }
    }
    else 
    {
      $(divId).innerHTML = sPrevValInfo;
    }
  };
} 
else 
{
  //Funktionen für das Konfigtool
  saveEdit = function(ctrlId, id, allowEmptyString, callback, callStrFunc)
  {
    // verhindern dass das OnBlur-Event ausgelöst wird wenn mit ENTER bestätigt wurde
    if (!bTxtEditMode) return;
    bTxtEditMode = false;
    var divId = ctrlId.substr(0, ctrlId.length - 3);
    var newVal = $(ctrlId).value;
    var oldV = "";
    if($(divId+"old")){
      oldV = $(divId+"old").value;
      oldV = oldV.replace(/\n/,""); //  trim        
      if (NAV_IE) {
        oldV = oldV.replace(/^\s+|$\s+/,""); // trim
      } else {
        oldV = oldV.replace(/^\s+|\s+$/,""); // trim      
      }
    }
    var minLen = 1;
    if(allowEmptyString != null && allowEmptyString == true)
    {
      minLen = 0;
    }
    if ( isUnchangedTextNotAllowed($(ctrlId), minLen) )
    {
      $(divId).innerHTML = sPrevVal;
    }
    else if ( isTextAllowed(newVal,minLen) )
    {
      if( id != 0 )
      {
        if (typeof callback == "function")
        {
          callback(id, newVal);
        }else{
          configMetadata.save(id, newVal, divId, callStrFunc);
        }
        $(divId).innerHTML = newVal;
      }
      else
      {
        if (newVal != oldV){
          //iseSystem.checkName( newVal, divId );        
        } else {
          $(divId).innerHTML = sPrevVal;
        }
      }
    }
    else
    {
      $(divId).innerHTML = sPrevVal;
    }
  };
  saveEditInfo = function(ctrlId, id, allowEmptyString) 
  {
    // verhindern dass das OnBlur-Event ausgelöst wird wenn mit ENTER bestätigt wurde
    if (!bTxtEditMode) return;
    bTxtEditMode = false;
    var divId = ctrlId.substr(0, ctrlId.length - 3);
    var newVal = $(ctrlId).value;
    var minLen = 1;
    if(allowEmptyString != null && allowEmptyString == true)
    {
      minLen = 0;
    }
    if ( isUnchangedTextNotAllowed($(ctrlId), minLen) )
    {
      $(divId).innerHTML = sPrevValInfo;
    }
    else if ( isTextAllowed(newVal,minLen) )
    {
      $(divId).innerHTML = newVal;
      // (a refused description: the cell shows the saved one again)
      var prevValInfo = sPrevValInfo;
      if( id != 0 )
      {
        infoSavePending[divId] = true;
        iseSystem.saveDesc(id, newVal, function() { if ($(divId)) { $(divId).innerHTML = prevValInfo; } }, function() { delete infoSavePending[divId]; });
      }
    }
    else 
    {
      $(divId).innerHTML = sPrevValInfo;
    }
  };
}


/* * * * * * *  Overlay  * * * * * * * * * * * * * * * * * * * */
showRoomOverlay = function(tdId, chnId) {
  var chnType = homematic("Channel.getChannelType", {"id": chnId});
  iLastChnId = chnId;

  // A channel of type CCESSPOINT_GENERIC_RECEIVER (e. g. DRAP chn 1 and 2) is not eligible for assigning to a room
  if (chnType != "ACCESSPOINT_GENERIC_RECEIVER") {
    translatePage("#roomOverlay");
    var elmPos = getElemCenterPos("#roomOverlay");
    $("roomOverlay").style.top = elmPos.top; //tdPos[1]+"px";
    $("roomOverlay").style.left = elmPos.left; //tdPos[0]+"px";
    iseChannels.showOverlay(chnId, ID_ROOMS);
  } else {
    alert(translateKey("lblChnNotAllowedInRoom"));
  }
};

showFuncOverlay = function(tdId, chnId) {
  var chnType = homematic("Channel.getChannelType", {"id": chnId});
  iLastChnId = chnId;

  // A channel of type ACCESSPOINT_GENERIC_RECEIVER (e. g. DRAP chn 1 and 2) is not eligible for assigning to a function
  if (chnType != "ACCESSPOINT_GENERIC_RECEIVER") {
    translatePage("#funcOverlay");
    var elmPos = getElemCenterPos("#funcOverlay");
    $("funcOverlay").style.top = elmPos.top; //tdPos[1]+"px";
    $("funcOverlay").style.left = elmPos.left; //tdPos[0]+"px";
    iseChannels.showOverlay(chnId, ID_FUNCTIONS);
  } else {
    alert(translateKey("lblChnNotAllowedInFunc"));
  }
};

addRoom = function(ctrlId, roomId) {
  iseChannels.chnToRoom(iLastChnId, roomId, $(ctrlId).checked);
};

addFunc = function(ctrlId, funcId) {
  iseChannels.chnToFunc(iLastChnId, funcId, $(ctrlId).checked);
};

convertDomDate = function(s)
{
  var arTmp = s.split(' ');
  arTmp = arTmp[0].split('-');
  return arTmp[2]+'.'+arTmp[1]+'.'+arTmp[0];
};

convertDomTime = function(s) {
  if (s.length === 0) { return ""; }
  var arTmp = s.split(' ');
  arTmp = arTmp[1].split(':');
  return arTmp[0]+':'+arTmp[1];
};

ExecuteProgram = function(dpid, thenOnly)
{
  // (the parameters of an action of /esp/system.htm instead of a script)
  var url = "/esp/system.htm?sid=" + SessionId;
  var pb = "string action = 'ExecuteProgram';";
  pb += "integer dpid = "+dpid+";";
  pb += "boolean thenOnly = "+(thenOnly === true)+";";
  var opts = {postBody: ReGa.encode(pb)};
  if(dbg)alert(pb);
  new Ajax.Request(url, opts);
};

setDpState = function(dpid, iState, boolVal)
{
  conInfo("setDPState - dpID: " + dpid + " - value: " + iState);
  var url = "/esp/system.htm?sid="+SessionId;
  var pb = "string action = 'setDpState';";
  pb += "integer dpid = "+dpid+";";
  if (boolVal)
  {
    pb += "boolean iState = "+(iState == 1? true : false)+";";
  }
  else
  {
    pb += "integer iState = '"+iState+"';";
  }
  var opts =
  {
    postBody: ReGa.encode(pb)
  };
  if(dbg)alert(pb);
  new Ajax.Request(url, opts);
};

removeDuplicates = function(s1, s2, splitChar, bPlainText) {
  var arTmp = new Array();
  var iAr;
  var bFound;
  var sSC = ' ';
  if (splitChar) { sSC = splitChar; }
  var ar1 = s1.split(sSC);
  var ar2 = s2.split(sSC);
  
  for (var i1 = 0; i1 < ar1.length; i1++) {
    bFound = false;
    for (iAr = 0; iAr < arTmp.length; iAr++) {
      if (ar1[i1] == arTmp[iAr]) {
        bFound = true;
        break;
      }
    }
    if (!bFound) {
      arTmp[arTmp.length] = ar1[i1];
    }
  }
  for (var i2 = 0; i2 < ar2.length; i2++) {
    bFound = false;
    for (iAr = 0; iAr < arTmp.length; iAr++) {
      if (ar2[i2] == arTmp[iAr]) {
        bFound = true;
        break;
      }
    }
    if (!bFound) {
      arTmp[arTmp.length] = ar2[i2];
    }
  }
  
  var i;
  if (bPlainText)
  {
    var sRet = "";
    for(i = 0; i < arTmp.length; i++) {
      if (arTmp[i] !== "") {
        sRet += arTmp[i] + "<br>";
      }
    }
    sRet = sRet.substr(0, sRet.length - 4);
    return sRet;
  }
  else {
    var z = new Array();
    for(i = 0; i < arTmp.length; i++) {
      if (arTmp[i] !== "") {
        z[z.length] = document.createTextNode(arTmp[i]);
        z[z.length] = document.createElement('br');
      }
    }
    z.pop();
    return z;
  }
};

lastSort = "";
lastDir = 0;

lastSort2 = "";
lastDir2 = 0;

iseSetLastSort = function(sort)
{
  lastSort = sort;
};

iseClearLastSort = function()
{
  lastSort = "";
  iseResetDirection();
  iseClearLastSort2();
};

iseClearLastSort2 = function()
{
  lastSort2 = "";
  iseResetDirection2();
};

iseChangeDirection = function()
{
  if( lastDir == 1 )
  {
    lastDir = 0;
  }
  else
  {
    lastDir = 1;
  }
};

iseChangeDirection2 = function()
{
  if( lastDir2 == 1 )
  {
    lastDir2 = 0;
  }
  else
  {
    lastDir2 = 1;
  }
};

iseResetDirection = function()
{
  lastDir = 0;
};

iseResetDirection2 = function()
{
  lastDir2 = 0;
};

iseArraySwap = function(arr,entryA,entryB)
{
  var tmp = arr[entryA];
  arr[entryA] = arr[entryB];
  arr[entryB] = tmp;
  return arr;
};

iseSortMultiArray = function(arr,dsc,dir,sln, sessionVar,popup)
{
  conInfo("Sort multi array.");
  const collator = new Intl.Collator(undefined, {numeric: true, sensitivity: 'base'});
  // a missing (undefined or null) value sorts as an empty string; the stable sort keeps rows with equal values in order in both directions
  var order = (dir === 1) ? -1 : 1;
  arr.sort( (x, y) => {
    var a = (x[dsc] == null) ? "" : String(x[dsc]);
    var b = (y[dsc] == null) ? "" : String(y[dsc]);
    return order * collator.compare(a, b);
  } );
  if (!popup) iseTransferSortedArray(arr,dsc,sln, sessionVar);
};

iseTransferSortedArray = function(arr,dsc,sortListNumber, sessionVar)
{
  conInfo("Transferring sorted array.");
  var url = "/esp/system.htm?sid="+SessionId;
  var pb = "";
  pb += 'string action = "AddToTempView'+sortListNumber+'";';
  
  var s = "sessionLS";
  if (typeof(sessionVar) != 'undefined') s = sessionVar;
  pb += 'system.SetSessionVar("'+s+'", "'+dsc+'");';
  pb += 'string ids = "';
  for(var i=0;i<arr.length;i++)
  {
    pb += arr[i]["id"];
    if( i != (arr.length-1) )
    {
      pb += "\t";
    }
  }
  pb += '";';
  if(dbg)alert(pb);
  var page = updateContentCurrentPage();
  var opened = updateContentOpened;
  var part = ListPosition.getPart();
  var opts = 
  {
    postBody: ReGa.encode(pb),
    onComplete: function(t)
    {
      if(dbg){alert(t.responseText);}
      // not if another page or another list, e.g. of another device, was opened meanwhile
      if(rsp && (updateContentCurrentPage() === page) && (updateContentOpened === opened) && (ListPosition.getPart() === part)){conInfo("RELOAD SORTED PAGE");ListPosition.forget();reloadSortedPage();}
      if(gac){conInfo("GET ALL CHANNELS"); if (typeof GetAllChannels() == "function") {GetAllChannels();}}
      isSorting = false;
    }
  };
  new Ajax.Request(url,opts); 

};

iseRemoveSpecialCharacters = function(s, bBrToSpace)
{
  var newVal;
  
  // replace all whitespaces (\f, \n, \t, \v) 
  if( bBrToSpace ) { newVal = s.replace(/\s/g, " "); }
  else             { newVal = s.replace(/\s/g, ""); }
  return newVal;
};

iseStripAll = function(s)
{
  var retVal = s;
  retVal = retVal.replace(/\r/g, "");
  retVal = retVal.replace(/\n/g, "");
  retVal = retVal.replace(/\t/g, "");
  return retVal;
};

rsp = true;
gac = false;
isSorting = false;

IseSort = function(array, colName, reload, popup)
{
  conInfo("Start IseSort");
  if (!isSorting)
  {
    isSorting = true;
    Cursor.set(Cursor.WAIT);
    gac = false;
    rsp = reload;
    conInfo( "IseSort: SET RSP = "+rsp );
    if( lastSort == colName ) { iseChangeDirection(); } else { iseResetDirection(); }
    if (popup) 
    {
      iseSortMultiArray(array,colName,lastDir,1,this.popup);
    }
    else
    {
      iseSortMultiArray(array,colName,lastDir,1);
    }
    lastSort = colName;
  }
};

IseSort2 = function(array, colName, reload, gacCall,utvNo, sessionVar)
{
  conInfo("Start IseSort2");
  if (!isSorting)
  { 
    isSorting = true;
    Cursor.set(Cursor.WAIT);
    if(typeof utvNo == "undefined")
    {
      utvNo = 2;
    }
    gac = gacCall;
    rsp = reload;
    conInfo( "IseSort2: SET RSP = "+rsp );
    if( lastSort2 == colName ) { iseChangeDirection2(); } else { iseResetDirection2(); }
    iseSortMultiArray(array,colName,lastDir2,utvNo, sessionVar);
    lastSort2 = colName;
  }
};

iseUpdateIDArray = new Array();
iseUpdateTMArray = new Array();

iseInitUpdateArrays = function()
{
  iseUpdateIDArray = new Array();
  iseUpdateTMArray = new Array();
};

updateChannelControl = function( chnId, lastTimestamp )
{
  conInfo("updateChannelControl");
  if(dbg)alert("new update dp "+chnId);
  //if(rfr)setTimeout( "callbackUpdateChannelControl(" + chnId + ",'" + lastTimestamp + "')", 10000 );
  var iPos = iseUpdateIDArray.indexOf(chnId);
  if( iPos > -1 )
  {
    iseUpdateTMArray[iPos] = lastTimestamp;
  }
  else
  {
    iseUpdateIDArray.push( chnId );
    iseUpdateTMArray.push( lastTimestamp );
  }

  translatePage("#tblfav");

};

callbackUpdateChannelControl = function( chnId, lastTimestamp )
{
  conInfo("callbackUpdateChannelControl");
  var url = "/esp/system.htm?sid=" + SessionId;
  var pb = "string action = 'getLastTimeOfChn';";
  pb += 'string chnId = "' + chnId + '";';
  var opts = 
  {
    postBody: Rega.encode(pb),
    onComplete: function(t) 
    {
      var sResp = t.responseText;
      // CR or LF may be appended which must be ignored
      if( sResp.length > lastTimestamp.length )
      {
        sResp = sResp.substr( 0, lastTimestamp.length );
      }
      if( sResp != lastTimestamp )
      {
        reloadPage();
      }
      else
      {
        updateChannelControl( chnId, lastTimestamp );
      }
    }
  };  
  
  new Ajax.Request(url, opts);
};

changeTransMode = function(chnId, ctrlId) {
  dlgPopup = new iseMessageBox(ID_TRANSFER_PARAMETERS, chnId);
  PopupClose = function(selIdx)
  {
    dlgPopup.hide();
    if (selIdx === 0) {
      $(ctrlId).innerHTML = translateKey("lblStandard");
    }
    else {
      $(ctrlId).innerHTML = translateKey("lblSecured");
    }
  };
  if (PLATFORM != 'Central') {
    SendRequest('/popupTransEditor.cgi');
  }
  dlgPopup.ShowPopup();
};

recreateControl = function(chnId,sTimeStamp)
{
  var url;
  var pb;
  var opts;
  
  //alert("recreating control "+chnId+" at "+sTimeStamp);
  conInfo("recreateControl");
  if( $("tmc"+chnId) )
  {
    if( typeof sTimeStamp == "undefined" )
    {
      url = "/esp/system.htm?sid="+SessionId;
      pb = "string action = 'getLastTimeOfChn';";
      pb += "integer cId = "+chnId+";";
      opts =
      {
        postBody: ReGa.encode(pb),
        onSuccess: function(t) {
          translatePage("#dpc"+chnId);
        }
      };
      new Ajax.Updater("tmc"+chnId, url, opts);
    }
    else if( sTimeStamp !== "" )
    {
      // (without a time the hint "no change since start" of the cell stays, see writeChnNoChangeText())
      $("tmc"+chnId).innerHTML = sTimeStamp;
    }
  }
  
  if( $("dpc" + chnId) )
  {
    var iStatusOnly = 0;
    if (sActPage.indexOf("statusviews") > -1) 
    {
      iStatusOnly = 1;    
    }
    url = "/esp/datapointconfigurator.htm?sid="+SessionId;
    pb = "string action = 'dcCreate';";
    pb += "integer cId = "+chnId+";";
    pb += "integer iStatusOnly = " + iStatusOnly + ";";
    opts =
    {
      postBody: ReGa.encode(pb),
      evalScripts: true,
      onComplete: function(t)
      {
        //alert(t.responseText);
        translatePage("#dpc"+chnId);
      }
    };
    //alert(pb);
    new Ajax.Updater("dpc"+chnId, url, opts);
  }
};

LogoClick = function()
{
  var btnReGaSave = document.getElementById("btnReGaSave");
  if (btnReGaSave) {
    btnReGaSave.style.color=WebUI.getColor("grayText");
    btnReGaSave.onclick="";
  }

  //alert( iseUpdateIDArray.join("_") );
  //alert( iseUpdateTMArray.join("_") );
  //loadLinkList();
  saveObjectModel();

};

updateGroupCell = function(prefix, chnId1, chnId2, content) {
  var sCellId = prefix + chnId1 + chnId2;
  if ($(sCellId)) 
    $(sCellId).innerHTML = content;
  else {
    sCellId = prefix + chnId2 + chnId1;
    if ($(sCellId))
      $(sCellId).innerHTML = content;
  }
};


saveObjectModel = function() {
  var userNameElm = jQuery("#UserName"),
    savingColor = "#afafaf",
    restoreColor = "white";
  conInfo("The CCU is saving the ObjectModel");
  userNameElm.css('color',savingColor);
  homematic("system.saveObjectModel", {}, function () {
    conInfo("ObjectModel saved");
    userNameElm.css('color',restoreColor);
  });
};

pause = function(ms)
{
  var currentTime = new Date();
  var exitTime = currentTime.getTime() + ms;
  while( true )
  {
    currentTime = new Date();
    if( currentTime.getTime() > exitTime ) return;
  }
};

iseFlasher = null;

StartFlashing = function()
{
  iseFlasher = new PeriodicalExecuter(
    function(pe)
    {
      if( $("headerLogo") )
      {
        if( $("headerLogo").src.indexOf("_red") >= 0 )
        {
          $("headerLogo").src = "/ise/img/occu-logo_small.png";
        }
        else
        {
          $("headerLogo").src = "/ise/img/occu-logo_small_red.png";
        }
      }
    },
    1);
};

StopFlashing = function()
{
  iseFlasher.stop();
  iseFlasher = null;
};

SwitchOnFlashLight = function()
{
  if ($("headerLogo")) { $("headerLogo").classList.add('hidden'); }
  if ($("headerLogoRed")) { $("headerLogoRed").classList.remove('hidden'); }
};

SwitchOffFlashLight = function()
{
  if ($("headerLogo")) { $("headerLogo").classList.remove('hidden'); }
  if ($("headerLogoRed")) { $("headerLogoRed").classList.add('hidden'); }
};

getAjaxLoadElem = function() {
  return jQuery("#ajaxload");
};

getWaitAnimElem = function() {
  return jQuery("#waitAnim");
};

isWaitAnimActive = function() {
  var waitAnimElem = getWaitAnimElem();
  var result = false;
  if (!waitAnimElem.hasClass("hidden")) {
    result = true;
  }
  return result;
};

// Only visible when the waitAnimElem is hidden
// See ShowWaitAnim ...
ShowAjaxLoad = function()
{
  var ajaxLoadElem = getAjaxLoadElem();
  if (ajaxLoadElem && !isWaitAnimActive())
    ajaxLoadElem.show().removeClass('hidden');
};

HideAjaxLoad = function()
{
  var ajaxLoadElem = getAjaxLoadElem();
  if (ajaxLoadElem)
    ajaxLoadElem.hide().addClass('hidden');
};

ShowWaitAnim = function() {
  var waitAnimElem = getWaitAnimElem(),
  ajaxLoadElem = getAjaxLoadElem();
  ajaxLoadElem.hide().addClass('hidden');
  waitAnimElem.show().removeClass('hidden');
};

HideWaitAnim = function() {
  var waitAnimElem = getWaitAnimElem();
  waitAnimElem.hide().addClass('hidden');

};

HideWaitAnimAutomatically = function(seconds) {
  window.setTimeout("HideWaitAnim()", seconds * 1000);

};

buildObj = function(id, trId, ctrlId, name, rooms, funcs, roomIDs, funcIDs) {
  var tmp = new Object();
  tmp['id'] = id;
  tmp['trid'] = trId;
  tmp['ctrlId'] = ctrlId;
  tmp['name'] = name;
  tmp['room'] = rooms;
  tmp['func'] = funcs;
  tmp['fltOpts'] = new Object();
  tmp['fltOpts']['rooms'] = roomIDs;
  tmp['fltOpts']['funcs'] = funcIDs;
  return tmp;
};

RemoveAllRowsFromTable = function(table)
{
  if( $(table) )
  {
    while($(table).rows.length )
    {
      $(table).deleteRow(0);
    }
  }
};

array_merge = function(one,two)
{
  one.push(two);
  return one.flatten();
};

arrayDeleteVal = function(arr, item) {
  var index = arr.indexOf(item);
  arr.splice(index, 1);
};

DeleteObject = function(id)
{
  var url = "/esp/system.htm?sid="+SessionId;
  var pb = "";
  pb += 'string action = "DeleteObject";';
  pb += 'string id = "'+id+'";';
  var opts = 
  {
    postBody: ReGa.encode(pb),
    onSuccess: function(t) 
    {
      if( t.responseText == "false" )
      {
        //if(dbg){alert("Objekt konnte nicht gelöscht werden.");}
        if(dbg){alert(translateKey("alertErrorDeleteObject"));}
      }
      reloadPage();
    }
  };
  new Ajax.Request(url, opts);
};

DeleteObject2 = function(id)
{
  var url = "/esp/system.htm?sid="+SessionId;
  var pb = "";
  pb += 'string action = "DeleteObject";';
  pb += 'string id = "'+id+'";';
  var opts = { 
    postBody: ReGa.encode(pb), 
    onSuccess: function(t) 
    { 
      if( t.responseText == "false" )
      {
        //if(dbg){alert("Objekt konnte nicht gelöscht werden.");}
        if(dbg){alert(translateKey("alertErrorDeleteObject"));}
      }
      dlgPopup.load(); 
    }
  };
  new Ajax.Request(url, opts);
};

iseRefr = function(state)
{
  //rfr = state;
};

conInfo = function(msg)
{
  if( (typeof console != "undefined") && (urlDebug =="true") )
  {
    console.info(msg);
  }
};

conError = function(msg)
{
  if( typeof console != "undefined" )
  {
    console.error(msg);
  }
};

ResetGAC = function()
{
  conInfo("ResetGAC called.");
  GetAllChannels = function()
  {
    conInfo("GetAllChannels: NOP");
  };
};

addLeadingZero = function( iValue )
{
  var sRet = ""+iValue;
  if( iValue < 10 )
  {
    sRet = "0"+iValue;
  }
  return sRet;
};

addTrailingZero = function(val) {
  var sVal = val.toString(),
  decPlace = sVal.split(".")[1];
  if (!decPlace) {
    return sVal + ".00";
  }
  if (decPlace.length == 1) {
    return sVal + "0";
  }
  return sVal;
};

roundValue05 = function(val) {
  var intVal = Math.floor(val);
  if (val - intVal > 0.5) {
    return Math.ceil(val);
  }

  if (val - intVal == 0) {
    return val;
  }

  return intVal + 0.5;
};

round = function(x, n)
{ 
  // x = Fließkommazahl, n = gewünschte Nachkommastellen
  if (!n) n = 2; //wenn n fehlt wird n = 2
  if (n < 1 || n > 14) return false;
  var e = Math.pow(10, n);
  var k = (Math.round(x * e) / e).toString();
  if (k.indexOf('.') == -1) k += '.';
  k += e.toString().substring(1);
  return k.substring(0, k.indexOf('.') + n+1);
};

convertMin2Hour = function(valMin) {
  var min = parseInt(valMin),
  hours = Math.floor(valMin / 60),
  minutes = valMin % 60;

  hours = (isNaN(hours)) ? 0 : hours;
  minutes = (isNaN(minutes)) ? 0 : minutes;

  return hours + ' h : ' + ((minutes <= 9) ? "0"+minutes+" m" : minutes+" m");
};

// Check if a bit is set in val (max. 32 bit operation)
// Returns true/false
isBitSet = function (val, bit) {
  return ((val>>bit) % 2 != 0);
};

// another way to check the bit (64 bit operation possible)
_isBitSet = function(no, index) {
  var bin = no.toString(2);
  // Convert to Binary

  index = bin.length - index;
  // Reverse the index, start from right to left

  return bin[index] == 1;
};

/**
 * Entfernt einen Kanal aus einem Raum.
 **/
removeChannelFromRoom = function(roomId, channelId)
{
  decChnCount(roomId);
  iseChannels.delChnFromID(channelId, roomId, true);
  clearUserTempViewIDs2Room();
  
  var room = RoomList.get(roomId);
  if (room)
  {
    room.removeChannel(channelId);
  }
};

/**
 * Entfernt einen Kanal aus allen Räumen.
 **/
removeChannelFromAllRooms = function(roomId, channelId)
{
  decChnCount(roomId);
  iseChannels.delChnFromAllRooms(channelId, true);
  clearUserTempViewIDs2Room();
  
  RoomList.list().each(function (room) {
    room.removeChannel(channelId);
  });
};

removeChannelFromSubsection = function(subsectionId, channelId)
{
  decChnCount(subsectionId);
  iseChannels.delChnFromID(channelId, subsectionId, true);
  clearUserTempViewIDs2Function();
  
  var subsection = SubsectionList.get(subsectionId);
  if (subsection)
  {
    subsection.removeChannel(channelId);
  }
};

removeChannelFromAllSubsections = function(subsectionId, channelId)
{
  decChnCount(subsectionId);
  iseChannels.delChnFromAllFunctions(channelId, true);
  clearUserTempViewIDs2Function();
  
  SubsectionList.list().each(function (subsection) {
    subsection.removeChannel(channelId);
  });
};

removeRoomOrSubsection = function(id)
{
  var room = RoomList.get(id);
  if (room) { RoomList.remove(room); }
  
  var subsection = SubsectionList.get(id);
  if (subsection) { SubsectionList.remove(subsection); }
  
};

changeRoomOrSubsection = function(id)
{
  var room = RoomList.get(id);
  if (room) { RoomList.beginUpdate(id); }
  
  var subsection = SubsectionList.get(id);
  if (subsection) { SubsectionList.beginUpdate(id); }
};


var dutyCycleRequestId = 0;

showDutyCycle = function() {
  if (jQuery("#PagePathSpan").text().endsWith(translateKey("startPage"))) {
    var ifaceBidCosRF = "BidCos-RF",
      ifaceHmIPRF = "HmIP-RF",
      arInterfaceDutyCycle = {},
      arInterfaceCarrierSense = {},
      showPartingLine = false,
      dcUnit = "%",
      dcNotAvailable = -1,
      csNotAvailable = -1,
      dcWarn  = 69,  // Warning when dc >= 70%
      dcAlarm = 89,  // Attention when dc >= 90%
      csWarn  = 10,  // Warning when cs >= 11%
      csAlarm = 19;  // Attention when cs >= 20%

    var requestId = ++dutyCycleRequestId;
    homematic("Interface.getDutyCycle", {}, function(dcArray) {
      // ignore the response of a request that a newer one has superseded
      if (requestId !== dutyCycleRequestId) { return; }
      if(jQuery.isArray(dcArray)) {
        jQuery.each(dcArray, function(index, iface) {
          var dutyCycleValElm = jQuery("#dutyCycleVal"+index),
            dutyCycleAddrElm = jQuery("#dutyCycleAddr"+index),
            trDutyCycle = jQuery("[name='trDutyCycle"+index+"']"),
            dutyCycleBar = jQuery("[name='dutyCycleBar"+index+"']"),
            carrierSenseValElm = jQuery("#carrierSenseVal"+index),
            carrierSenseBar = jQuery("[name='carrierSenseBar"+index+"']"),
            carrierSenseCol = jQuery("[name='carrierSenseCol"+index+"']"),
            trPartingLineElm = jQuery("#partingLine0, #partingLine1"),
            csVal,
            dcVal;

          if (typeof iface.dutyCycle !== "undefined") {
            dcVal = Math.floor(iface.dutyCycle);
            csVal = Math.floor(iface.carrierSense);
            conInfo("dutyCycle - " + ifaceBidCosRF + ": " + dcVal + " " + dcUnit);
            conInfo("carrierSense - " + ifaceBidCosRF + ": " + csVal + " " + dcUnit);
            arInterfaceDutyCycle[ifaceBidCosRF] = ((dcVal >= 0) && (dcVal <= 100)) ? dcVal : dcNotAvailable;
            arInterfaceCarrierSense[ifaceBidCosRF] = ((csVal >= 0) && (csVal <= 100)) ? csVal : csNotAvailable;
          } else {
            conInfo("No gateway status for the interface " + ifaceBidCosRF + " available!");
            arInterfaceDutyCycle[ifaceBidCosRF] = dcNotAvailable;
          }

          if (arInterfaceDutyCycle[ifaceBidCosRF] != dcNotAvailable) {
            dutyCycleValElm.text(arInterfaceDutyCycle[ifaceBidCosRF] + " " + dcUnit);
            if (iface.type === "CCU2") {
              dutyCycleAddrElm.text("CCU:");
            } else if(iface.type === "HMIP-HAP") {
              if(iface.name !== "") {
                dutyCycleAddrElm.text("HAP ("+iface.name+"):");
              } else {
                dutyCycleAddrElm.text("HAP ("+iface.address+"):");
              }
            } else if(iface.name !== "") {
              dutyCycleAddrElm.text("LGW ("+iface.name+"):");
            } else {
              dutyCycleAddrElm.text("LGW ("+iface.address+"):");
            }

            dutyCycleBar.css("width", arInterfaceDutyCycle[ifaceBidCosRF]+"%").attr('aria-valuenow', arInterfaceDutyCycle[ifaceBidCosRF]);
            dutyCycleBar.removeClass("bg-success");
            dutyCycleBar.removeClass("bg-warning");
            dutyCycleBar.removeClass("bg-danger");

            if (arInterfaceDutyCycle[ifaceBidCosRF] > dcAlarm) {
              dutyCycleBar.addClass("bg-danger");
            } else if (arInterfaceDutyCycle[ifaceBidCosRF] > dcWarn) {
              dutyCycleBar.addClass("bg-warning");
            } else {
              dutyCycleBar.addClass("bg-success");
            }

            if (arInterfaceCarrierSense[ifaceBidCosRF] != csNotAvailable) {
              carrierSenseValElm.text(arInterfaceCarrierSense[ifaceBidCosRF] + " " + dcUnit);
              carrierSenseBar.css("width", arInterfaceCarrierSense[ifaceBidCosRF]+"%").attr('aria-valuenow', arInterfaceCarrierSense[ifaceBidCosRF]);
              carrierSenseBar.removeClass("bg-info");
              carrierSenseBar.removeClass("bg-warning");
              carrierSenseBar.removeClass("bg-danger");

              if (arInterfaceCarrierSense[ifaceBidCosRF] > csAlarm) {
                carrierSenseBar.addClass("bg-danger");
              } else if (arInterfaceCarrierSense[ifaceBidCosRF] > csWarn) {
                carrierSenseBar.addClass("bg-warning");
              } else {
                carrierSenseBar.addClass("bg-info");
              }
            } else {
              carrierSenseValElm.text("n/a");
              carrierSenseBar.css("width", "0%").removeAttr("aria-valuenow");
            }
            trPartingLineElm.show();
            showPartingLine = true;
            trDutyCycle.css("display", "table-row");
          } else {
            trDutyCycle.css("display", "none");
          }

          if (!showPartingLine) {
            trPartingLineElm.hide();
          }
        });

        // hide the rows of interfaces that are missing in this response
        jQuery("[name^='trDutyCycle']").each(function() {
          if (parseInt(jQuery(this).attr("name").substr(11), 10) >= dcArray.length) {
            jQuery(this).css("display", "none");
          }
        });
        if (!showPartingLine) {
          jQuery("#partingLine0, #partingLine1").hide();
        }
      }
    });
  }
};

showDutyCycleHmIP = function() {
  // Currently only in use for HAPs. Here we collect the available HAP addresses.
  // The display of the HAP-DutyCycle is done in showDCAllInterfaces()
  if (jQuery("#PagePathSpan").text().endsWith(translateKey("startPage"))) {
    var linkElem = jQuery("#iFaceShowAll"),
      arRelevantAddresses = [];

    jQuery.each(DeviceList.devices, function(index, dev) {
      //if ((dev.typeName == "HmIP-CCU3") || (dev.typeName.indexOf("HmIP-HAP") > -1)) {
      // We fetch only the HAP addresses
      if (dev.typeName.indexOf("HmIP-HAP") > -1) {
        arRelevantAddresses.push(dev.channels[0].address.split(":")[0]);
      }
    });

    if ((arRelevantAddresses.length > 0) && (!linkElem.hasClass("UILink"))) {
      linkElem
        .addClass("UILink")
        .on("click", function () {
          showDutyCycle(); // actualize the dc value of the start page
          showDCAllInterfaces(arRelevantAddresses);
        });
    }
  }
};

//Attention: To work properly Adapter.Local.Device.Enabled of the crRFD.conf must be set to true
showCarrierSense = function() {
  if (jQuery("#PagePathSpan").text().endsWith(translateKey("startPage"))) {
    var ccuAddress = homematic("CCU.getSerial"),
      linkElem = jQuery("#lblCarrierSense"),
      arHAPAddresses = [];

    jQuery.each(DeviceList.devices, function(index, dev) {
      if (dev.typeName.indexOf("HmIP-HAP") > -1) {
        arHAPAddresses.push(dev.channels[0].address.split(":")[0]);
      }
    });

    if ((arHAPAddresses.length > 0) && (!linkElem.hasClass("UILink"))) {
      linkElem
        .addClass("UILink")
        .on("click", function () {
          showCarrierSense(); // actualize the cs value of the start page
          showAllCarrierSense(ccuAddress, arHAPAddresses);
        });
    }

    if ((typeof ccuAddress != "undefined") && (ccuAddress != "")) {
      homematic("Interface.getValue", {
        "interface": "HmIP-RF",
        "address": ccuAddress + ":0",
        "valueKey": "CARRIER_SENSE_LEVEL"
      }, function (result) {
        if (result != null) {
          var carrierSenseProgressElm = jQuery("#carrierSenseProgress"),
            carrierSenseProgressBarElm = jQuery("#carrierSenseProgressBar"),
            carrierSenseValElm = jQuery("#carrierSenseVal"),
            trCarrierSense = jQuery("[name='trCarrierSense']"),
            csUnit = "%",
            csVal = parseInt(result),
            width, value;

          if ((typeof csVal == "number") && ((csVal >= 0) && (csVal <= 100))) {
            trCarrierSense.css("visibility", "visible");

            width = parseInt(carrierSenseProgressElm.css("width"));
            value = width - (width / 100 * csVal);

            carrierSenseValElm.text(csVal + csUnit);
            carrierSenseProgressBarElm.css("margin-left", (width - parseInt(value)) + "px");

          } else {
            trCarrierSense.css("visibility", "hidden");
          }
        }
      });
    }
  }
};

// Show the duty cycle of all relevant interfaces and available HAPs
showDCAllInterfaces = function(arRelevantAddresses) {
  var ifaceBidCosRF = "BidCos-RF",
    arInterfaceDutyCycle = {},
    showPartingLine = false,
    dcUnit = "%",
    dcNotAvailable = -1,
    dcAlarm = 89,  // Attention when dc >= 90%
    elmCounter = 0,
    html = "",
    dlg;

  homematic("Interface.listBidcosInterfaces", {"interface": ifaceBidCosRF}, function (BidCosIFaces) {
    html += "<table class='center' style='width: 75%;'>";

    jQuery.each(BidCosIFaces, function(index, iFace){
      var dcVal = (typeof iFace.dutyCycle != 'undefined') ? parseInt(iFace.dutyCycle) : 'unknown';
      elmCounter = index;
      html += "<tr>";
        html += "<td>";
          html += "<table class='center'>";

            html += "<tr class='alignCenter'>";
            if (iFace.type != "CCU2") {
              html += "<td><h2>" + iFace.type + " - " + translateKey('dialogSettingsBidCosRFLblSN') + ": " + iFace.address + "</h2></td>";
            } else {
              html += "<td><h2>" + translateKey('LabelCCU') + getProduct() + "</h2></td>";
            }
            html += "</tr>";

            html += "<tr class='alignCenter'>";
              html += "<td><div id='dutyCycleVal_"+index+"'>" + dcVal + dcUnit + "</div></td>";
            html += "</tr>";

          html += "</table>";
        html += "</td>";
      html += "</tr>";

      html += "<tr>";
        html += "<td> <div><div id='dutyCycleProgress_"+index+"' class='dutyCycleProgress' align='right' style='margin-left: auto; margin-right: auto;'><div id='dutyCycleProgressBar_"+index+"' class='dutyCycleProgressBar' style='width:100%;'></div></div><div></td>";
      html += "</tr>";

      window.setTimeout(function() {
        var dutyCycleProgressElem = jQuery("#dutyCycleProgress_" + index),
          dutyCycleProgressBarElm = jQuery("#dutyCycleProgressBar_" + index),
          dutyCycleValElm = jQuery("#dutyCycleVal" + index),
          trDutyCycle = jQuery("[name='trDutyCycle']"),
          dcVal,
          width, value;



        if (typeof iFace.dutyCycle != "undefined") {
          dcVal = parseInt(iFace.dutyCycle);
          conInfo("dutyCycle - " + ifaceBidCosRF + ": " + dcVal + dcUnit);
          arInterfaceDutyCycle[ifaceBidCosRF] = ((dcVal >= 0) && (dcVal <= 100)) ? dcVal : dcNotAvailable;
        } else {
          conInfo("No gateway status for the interface " + ifaceBidCosRF + " available!");
          arInterfaceDutyCycle[ifaceBidCosRF] = dcNotAvailable;
        }

        if (arInterfaceDutyCycle[ifaceBidCosRF] != dcNotAvailable) {
          dutyCycleValElm.text(arInterfaceDutyCycle[ifaceBidCosRF] + dcUnit);

          width = parseInt(dutyCycleProgressElem.css("width"));
          value = width - (width / 100 * arInterfaceDutyCycle[ifaceBidCosRF]);

          dutyCycleProgressBarElm.css("width", value + "px");
        }
      }, 50);
    });

    /* Show HmIP HAPs */
    if (typeof arRelevantAddresses == "object" && (arRelevantAddresses.length > 0)) {
      var dc = [], counter = [],
        lastIndex = elmCounter + 1;

      jQuery.each(arRelevantAddresses, function (index, address) {
        counter[index] = lastIndex + index;
        dc[index] = parseInt(homematic("Interface.getValue", {
          "interface": "HmIP-RF",
          "address": address + ":0",
          "valueKey": "DUTY_CYCLE_LEVEL"
        }));

        if (!isNaN(dc[index])) {
          html += "<tr>";
            html += "<td>";
              html += "<table class='center'>";
                html += "<tr><td><hr></td></tr>";
                html += "<tr class='alignCenter'>";
                 html += "<td><h2>" + translateKey('HmIP-HAP') + "  - " + translateKey('dialogSettingsBidCosRFLblSN') + ": " + address + "</h2></td>";
                html += "</tr>";
                html += "<tr class='alignCenter'>";
                  html += "<td><div id='dutyCycleVal_" + counter[index] + "'>" + dc[index] + dcUnit + "</div></td>";
                html += "</tr>";
              html += "</table>";
            html += "</td>";
          html += "</tr>";
          html += "<tr>";
            html += "<td> <div><div id='dutyCycleProgress_" + counter[index] + "' class='dutyCycleProgress' align='right' style='margin-left: auto; margin-right: auto;'><div id='dutyCycleProgressBar_" + counter[index] + "' class='dutyCycleProgressBar' style='width:100%;'></div></div><div></td>";
          html += "</tr>";

          window.setTimeout(function () {
            var dutyCycleProgressElem = jQuery("#dutyCycleProgress_" + counter[index]),
              dutyCycleProgressBarElm = jQuery("#dutyCycleProgressBar_" + counter[index]),
              dutyCycleValElm = jQuery("#dutyCycleVal" + counter[index]),
              trDutyCycle = jQuery("[name='trDutyCycle']"),
              dcVal = parseInt(dc[index]),
              width, value;

            dcVal = ((dcVal >= 0) && (dcVal <= 100)) ? dcVal : dcNotAvailable;

            if (dcVal != dcNotAvailable) {
              dutyCycleValElm.text(dcVal + dcUnit);

              width = parseInt(dutyCycleProgressElem.css("width"));
              value = width - (width / 100 * dcVal);

              dutyCycleProgressBarElm.css("width", value + "px");
            }
          }, 50);
        }
      });
    }
    /* END HAP's */

    html += "</table>";

    dlg = new YesNoDialog(translateKey("lblDutyCycle"), html, "", "html");
    dlg.btnNoHide();
    dlg.btnTextYes(translateKey("btnOk"));
  });
};

// Show the Carrier Sense of the CCU and all available HAPs
showAllCarrierSense = function(ccuAddress, arHapAddress) {
  var csCCU = null,
    csHap = null,
    csHAPs = [],
    csUnit = "%",
    html = "",
    dlg;

  if ((typeof ccuAddress != "undefined") && (ccuAddress != "")) {
   csCCU = homematic("Interface.getValue", {
      "interface": "HmIP-RF",
      "address": ccuAddress + ":0",
      "valueKey": "CARRIER_SENSE_LEVEL"
    });
  }

  jQuery.each(arHapAddress, function(index, hapAddress) {
    csHap =  homematic("Interface.getValue", {
      "interface": "HmIP-RF",
      "address": hapAddress + ":0",
      "valueKey": "CARRIER_SENSE_LEVEL"
    });
    csHAPs.push(csHap);
  });

  var getHtml = function(index, address, csVal) {

    var csValUnknown = "--";

    var lblDev = (index == 0) ? translateKey("LabelCCU") : translateKey('HmIP-HAP');
    lblDev += " - " + translateKey('dialogSettingsBidCosRFLblSN') + ": " + address;

    var csValue = (! isNaN(parseInt(csVal))) ? parseInt(csVal) : csValUnknown,
    html = "";

    if (csValue == csValUnknown) {csUnit = "";}

    html += "<tr>";
    html += "<td>";
    html += "<table class='center'>";

    html += "<tr class='alignCenter'>";
    html += "<td><h2>"+ lblDev +"</h2></td>";
    html += "</tr>";

    html += "<tr class='alignCenter'>";
    html += "<td><div id='carrierSenceVal_"+index+"'>" + csValue + csUnit + "</div></td>"; // CCU Carrier Sense
    html += "</tr>";

    html += "</table>";
    html += "</td>";
    html += "</tr>";

    html += "<tr>";
    html += "<td> <div><div id='carrierSenseProgress_"+index+"' class='dutyCycleProgress' align='right' style='margin-left: auto; margin-right: auto;'><div id='carrierSenseProgressBar_"+index+"' class='dutyCycleProgressBar' style='width:100%;'></div></div><div></td>";
    html += "</tr>";

    html += "<tr><td><hr></td></tr>";

    window.setTimeout(function() {
      var carrierSenseProgressElem = jQuery("#carrierSenseProgress_" + index),
        carrierSenseProgressBarElm = jQuery("#carrierSenseProgressBar_" + index),
        carrierSenseValElm = jQuery("#carrierSenseVal" + index),
        width, value;


      carrierSenseValElm.text(csValue + csUnit);

      width = parseInt(carrierSenseProgressElem.css("width"));
      value = (csValue != csValUnknown) ? width - (width / 100 * csValue) : width;

      carrierSenseProgressBarElm.css("width", value + "px");

    }, 50);

    return html;
  };

  html += "<table class='center' style='width: 75%;'>";
    html += getHtml(0, ccuAddress, csCCU);

    jQuery.each(arHapAddress, function(index, hapAddress) {
      html += getHtml(index + 1, hapAddress, csHAPs[index]);
    });

  html += "</table>";

  dlg = new YesNoDialog(translateKey("lblCarrierSense"), html, "", "html");
  dlg.btnNoHide();
  dlg.btnTextYes(translateKey("btnOk"));

};

encodeStringStatusDisplay = function(elmID, is4Dis, specialSZ)
{
	//Wird zur Zeit nur für die Textzeilen des HM-PB-4Dis-WM und des HM-Dis-WM55 genutzt,
	//da dort einige Zeichen im Speicher an anderer Stelle liegen.
  var jElm = jQuery("#"+elmID),
  inString = jElm.val(),
  outString = "",
  szKey = "0x5f";

  conInfo("encodeStringStatusDisplay - inString: " + inString);

  // Beim HM-PB-4Dis-WM wird die Tilde zum Darstellen des ß benutzt.
  // Hier ist kein ReGa im Spiel.
  // Beim HM-Dis-WM55 ist ReGA im Spiel. Leider wandelt Ise-Script
  // die Tilde in ein " um, so daß der generierte String zerstört wird.
  // Daher hier die Prüfung ....
  szKey = (is4Dis == true) ? "~" : szKey;

  if (specialSZ) {
    szKey = specialSZ;
  }

  if (is4Dis == true) {
    outString = inString.replace(/Ä/g, "[");
    outString = outString.replace(/Ö/g, "#");
    outString = outString.replace(/Ü/g, "$");
    outString = outString.replace(/ä/g, "{");
    outString = outString.replace(/ö/g, "|");
    outString = outString.replace(/ü/g, "}");
    outString = outString.replace(/ß/g, szKey);
    outString = outString.replace(/&/g, "]");
    outString = outString.replace(/=/g, "'");
    jQuery("#"+elmID.replace(/^_/, "")).val(outString);
    return;
  } else {
    outString = inString.replace(/0xc4/g, "0x5b"); //Ä
    outString = outString.replace(/0xd6/g, "0x23"); // Ö
    outString = outString.replace(/0xdc/g, "0x24"); // Ü
    outString = outString.replace(/0xe4/g, "0x7b"); // ä
    outString = outString.replace(/0xf6/g, "0x7c"); // ö
    outString = outString.replace(/0xfc/g, "0x7d"); // ü
    outString = outString.replace(/0xdf/g, szKey); // ß
    outString = outString.replace(/0x26/g, "0x5d"); // &
    outString = outString.replace(/0x3d/g, "0x27"); // =
  }
  jElm.val(outString);
};

decodeStringStatusDisplay = function(sString) {
  var outString = sString.replace(/\[/g,"Ä");
  outString = outString.replace(/#/g,"Ö");
  outString = outString.replace(/\$/g,"Ü");
  outString = outString.replace(/{/g,"ä");
  outString = outString.replace(/\|/g,"ö");
  outString = outString.replace(/}/g,"ü");
  outString = outString.replace(/\_/g,"ß");
  outString = outString.replace(/\]/g,"&");
  outString = outString.replace(/\'/g,"=");
  return outString;
};

// For testing only
showInterfaces = function()
{
  var elemInfoPanel = jQuery("#infoPanel");
  if (elemInfoPanel.hasClass('hidden')) {
    jQuery("#btnInterfaces").removeClass("hidden").bind("click", function() {showAllInterfaces();});
    elemInfoPanel.removeClass("hidden");
  }
};

setReGaBtn = function() {
  homematic("ReGa.isPresent", null, function(result) {
    //console.log("ReGa is present: " + result + " - typeof result: " + typeof result);
    jQuery("#btnRestartReGa").children().first().css("color", "red").html("ReGa<br/>Ready");
  });
};

showHmAPITools = function()
{
  if (getUPL() == UPL_ADMIN) {
    var elemInfoPanel = jQuery("#infoPanel");
    if (elemInfoPanel.hasClass('hidden')) {
      jQuery("#btnAPITools").removeClass("hidden");
        jQuery("#btnShowAPITools").bind("click", function () {
        showAllAPITools();
      });
      elemInfoPanel.removeClass("hidden");
    }
    jQuery("#btnRestartReGa").bind("click", function () {
      jQuery(this).children().first().css("color", "green");
      homematic.send("CCU.restartReGa");
      setReGaBtn();
    });
  }
};

getParamset = function(method) {
  var iFace = jQuery("#iFace").val(),
    address = jQuery("#address").val(),
    paramsetKey = jQuery("#paramset").val();

  var paramSet = homematic("Interface." + method, {"interface":iFace, "address" : address, "paramsetKey" : paramsetKey});
  console.log(address + ": " + method + " - " + paramsetKey + "\n", paramSet);
};

getDeviceDescription = function(method) {
  var iFace = jQuery("#iFace").val(),
    address = jQuery("#address").val();

  homematic("Interface." + method, {"interface":iFace, "address" : address}, function(result) {
    // result contains the device description
    if (result != null) {
      if (address.split(":").length == 1) {
        var rfAddress = homematic("Device.getRFAddressByAddress", {'address': address});
        console.log(address + "\n" + rfAddress + " hex: 0x" + parseInt(rfAddress.split(":")[1]).toString(16) + "\n\n" + method + "\n", result);
      } else {
        console.log(address + ": " + method + "\n", result);
      }
    } else {
      console.log(address + " doesn't exist");
    }
  });
};

getRFAddressOfAllDevices = function(method) {
  var result = homematic("Device.getRFAddressOfAllDevices"),
    arResult = result.split("\n"),
    arOut = [],
    sOut = "";
  jQuery.each(arResult, function(index,val) {
    arOut = val.split("\t");
    if (typeof arOut[1] != "undefined") {
      sOut = arOut[0] + " hex: 0x" + parseInt(arOut[0].split(":")[1]).toString(16);
      sOut += " - " + arOut[1] + " - " + arOut[2];
      console.log((index + 1) + ": " + sOut);
    }
  });
};

getAllSysVars = function() {
  homematic("SysVar.getAll",{}, function(result) {
    console.log(result);
  });
};

getAllDataPointIds = function() {
  var
    devAddress,
    arValue,
    counter = 0,
    style = "color:blue",
    tmpDevAddress,
    ind,
    html = "";


  homematic("ReGa.getAllDatapoints",{}, function(result) {
    jQuery.each(result, function(index, value){
      arValue = value.split("--");
      ind = (typeof arValue[4] != "undefined") ? 4 : 3;
      if (typeof arValue[ind] != "undefined") { // Device address
        devAddress = arValue[ind].split(":")[0];
        if (tmpDevAddress != devAddress)  {
          tmpDevAddress = devAddress;
          counter++;
        }
        style = (counter%2 == 0) ? "color:blue" : "color:red";
        console.log("%c" + translateString(value), style);
        //html += "<div>" + translateString(value) + "</div>";
      } else {
        console.log(translateString(value));
        //html += "<div>" + translateString(value) + "</div>";
      }
    });

    //var outWindow = window.open();
    //outWindow.document.write(html);
  });
};

getProduct = function() {
 // Returns the mayor number of the WEBUI_VERSION
 return WEBUI_VERSION.split(".")[0];
};

getDevFirmware = function(addr, iface) {
  if (typeof addr == "undefined" ) {
    return "x.y.z";
  }
  var iFace = (typeof iface == "undefined") ? "HmIP-RF" : iface,
    devAddress = addr.split(":")[0],
    devDescr = homematic("Interface.getDeviceDescription", {
      "interface" : iFace,
      "address" : devAddress
    });

  return devDescr.firmware;
};

showAllAPITools = function() {
  var self = this;
  var url = "/tools/HomeMatic-API.html";

  var req = jQuery.ajax({
    url : url +"?sid=" + SessionId,
    cache: false,
    dataType: "html"
  });

  req.done(function(htmlContent) {
    var boxWidth = 470,
      boxHeight = 200;

    if (getUPL() != UPL_ADMIN) {
      boxHeight = 105;
    }

    MessageBox.show("HomeMatic API - CCU-SN: " + homematic("CCU.getSerial") + " - HmIP-Address: " + homematic("CCU.getHmIPAddress"), htmlContent, null, boxWidth, boxHeight, null, null,translateKey("btnCancel"));
    window.setTimeout(function() {
      if (getUPL() != UPL_ADMIN) {
        jQuery("[name='uLevel8']").remove();
      } else if((window.navigator.userAgent.toLowerCase().indexOf("firefox") == -1) && ((window.navigator.userAgent.toLowerCase().indexOf("chrome")) == -1)) {
        jQuery("#allDPIds").hide();
      }
    },100);
  });

  req.fail(function() {
    alert("Error while loading " + url);
  });
};

showAllInterfaces = function() {
  var sOutput = "";
  var iface = "Unknown Iface";

  homematic("Interface.listBidcosInterfaces", {"interface": "BidCos-RF"}, function(interfaceStatus) {
    iface = "BidCos-RF";
    if (interfaceStatus)
    {
      for (var loop = 0; loop < interfaceStatus.length; loop++) {
        sOutput += iface + " address: " + interfaceStatus[loop].address;
        sOutput += "<br/>"+iface + " type: " + interfaceStatus[loop].type;
        sOutput += "<br/>"+iface + " fwVersion: " + interfaceStatus[loop].fwVersion;
        sOutput += "<br/>"+iface + " description: " + interfaceStatus[loop].description;
        sOutput += "<br/>"+iface + " dutyCycle: " + interfaceStatus[loop].dutyCycle;
        sOutput += "<br/>"+iface + " isConnected: " + interfaceStatus[loop].isConnected;
        sOutput += "<br/>"+iface + " isDefault: " + interfaceStatus[loop].isDefault;
        sOutput += "<br/><br/><br/>";
      }
      MessageBox.show(translateKey("dialogAllRFInterfacesTitle"), sOutput, null, 350,150);
    }

    homematic("Interface.listBidcosInterfaces", {"interface": "BidCos-Wired"}, function(interfaceStatus) {
      iface = "BidCos-Wired";
      if (interfaceStatus)
      {
        for (var loop = 0; loop < interfaceStatus.length; loop++) {
          sOutput += iface + " address: " + interfaceStatus[loop].address;
          sOutput += "<br/>"+iface + " type: " + interfaceStatus[loop].type;
          sOutput += "<br/>"+iface + " fwVersion: " + interfaceStatus[loop].fwVersion;
          sOutput += "<br/>"+iface + " description: " + interfaceStatus[loop].description;
          sOutput += "<br/>"+iface + " dutyCycle: " + interfaceStatus[loop].dutyCycle;
          sOutput += "<br/>"+iface + " isConnected: " + interfaceStatus[loop].isConnected;
          sOutput += "<br/>"+iface + " isDefault: " + interfaceStatus[loop].isDefault;
          sOutput += "<br/><br/><br/>";
        }
        MessageBox.close();
        MessageBox.show(translateKey("dialogAllRFInterfacesTitle"), sOutput, null, 350,300);
      }

      homematic("Interface.listBidcosInterfaces", {"interface": "HmIP-RF"}, function(interfaceStatus) {
        iface = "HmIP-RF";
        if (interfaceStatus)
        {
          for (var loop = 0; loop < interfaceStatus.length; loop++) {
            sOutput += iface + " address: " + interfaceStatus[loop].address;
            sOutput += "<br/>"+iface + " type: " + interfaceStatus[loop].type;
            sOutput += "<br/>"+iface + " fwVersion: " + interfaceStatus[loop].fwVersion;
            sOutput += "<br/>"+iface + " description: " + interfaceStatus[loop].description;
            sOutput += "<br/>"+iface + " dutyCycle: " + interfaceStatus[loop].dutyCycle;
            sOutput += "<br/>"+iface + " isConnected: " + interfaceStatus[loop].isConnected;
            sOutput += "<br/>"+iface + " isDefault: " + interfaceStatus[loop].isDefault;
            sOutput += "<br/><br/><br/>";
          }
          MessageBox.close();
          MessageBox.show(translateKey("dialogAllRFInterfacesTitle"), sOutput, null, 350,300);
        }
      });
    });
  });
  return sOutput;
};

setBtnPress = function(elmId, time) {
  var onTime = (time) ? time : 500,
  elm = jQuery("#"+elmId);

  elm.removeClass("ControlBtnOff").addClass("ControlBtnOn");
  window.setTimeout(function() {elm.removeClass("ControlBtnOn").addClass("ControlBtnOff");},onTime);
};

getExtendedDescription = function(oChannelDescr)  {
  var result = "";
  var noDescrNecessary = "noDescrNecessary";
  var chType = "unknown";
  var channelAddress = oChannelDescr.channelAddress,
    channelRegaID = oChannelDescr.channelID,
    deviceType = oChannelDescr.deviceType,
    channelType = oChannelDescr.channelType,
    channelIndex = parseInt(oChannelDescr.channelIndex),
    channelIsVisible = oChannelDescr.isVisible,
    multiMode = oChannelDescr.multiMode;
  var tmpDev;
  var channel;

  // The channel object is needed for more than the channel type (visibility,
  // mode of a blind channel), so look it up even if the caller names the type.
  if ((typeof channelAddress != "undefined") && (typeof DeviceList != "undefined")) {
    channel = DeviceList.getChannelByAddress(channelAddress);
  }

  if (typeof channelType != "undefined") {
    chType = channelType;
  } else if (channel) {
    chType = channel.channelType;
  }

  // The visibility named by the caller wins, the channel object is the fallback.
  if ((typeof channelIsVisible == "undefined") && channel) {
    channelIsVisible = channel.isVisible;
  }

  if (chType == "KEY_TRANSCEIVER") {
    if (deviceType.toLowerCase().indexOf("hmip-asir") != -1) {
      result = translateKey("chType_SABOTAGECONTACT");
    }

    if (deviceType.toLowerCase() == "hmip-mod-rc8") {
      result = translateKey("chType_MOD_RC8");
    }

    if (deviceType.toLowerCase().indexOf("hmip-wgs") != -1) {
      if (channelIndex == 5) {
        result = translateKey("chType_" + chType + "_PATSCH");
      }
    }

  }

  if (chType == "SWITCH_TRANSMITTER") {
    var devType = deviceType.toLowerCase();

    switch (devType) {
      case "hmip-mod-oc8" :
        result = translateKey("chType_SWITCH_TRANSMITTER_OC");
        break;
      case "elv-sh-sb8" :
        result = translateKey("chType_SWITCH_TRANSMITTER_LED");
        break;
    }
  }

  // HM-LC-RGBW-WM - special description for the HM-LC-RGBW-WM
  /* Uncomment this to hide the channel description of a general dimmer
  if (chType == "DIMMER") {
    result = (deviceType == "HM-LC-RGBW-WM" ) ? translateKey("chType_DIMMER") : noDescrNecessary;
  }
  */

  if (chType == "DIMMER_TRANSMITTER") {
    if (deviceType == "HmIP-WUA" || deviceType == "ELV-SH-WUA") {
      result = translateKey("chType_UNIVERSAL_ACTOR_TRANSMITTER_010V");
    }

    if (deviceType == "HmIP-BSL") {
      result = translateKey("chType_OPTICAL_SIGNAL_RECEIVERB");
    }
  }

  if (chType == "DIMMER_VIRTUAL_RECEIVER") {
    if (deviceType == "HmIP-WUA" || deviceType == "ELV-SH-WUA") {
      result = translateKey("chType_UNIVERSAL_ACTOR_VIRTUAL_RECEIVER_010V");
    }

    if (deviceType == "HmIP-BSL") {
      // console.log("B firmware:q! " + getDevFirmware(channelAddress));
      result = translateKey("chType_OPTICAL_SIGNAL_RECEIVER");
    }
  }

  if (chType == "SWITCH_VIRTUAL_RECEIVER") {
    if ((deviceType.toLowerCase() == "hmip-ps"
      || deviceType.toLowerCase() == "hmip-psm"
      || deviceType.toLowerCase() == "hmip-psm-pe"
      || deviceType.toLowerCase() == "hmip-ps-uk"
      || deviceType.toLowerCase() == "hmip-psm-it"
      || deviceType.toLowerCase() == "hmip-psm-ch"
      ) && (typeof channelIsVisible != "undefined") && (! channelIsVisible)) {
      // (a channel of unknown visibility is not reported as unsupported)
      result = translateKey("lblHmIP_NotSupported");
    } else {

      switch (deviceType.toLowerCase()) {
        case "elv-sh-sb8":
          result = translateKey("chType_SWITCH_VIRTUAL_RECEIVER_LED");
          break;
        case "hmip-wgt":
        case "hmip-wgt-a":
        case "hmip-wgtc":
        case "hmip-wgtc-a":
          if (channel === undefined) {
            result = translateKey("chType_SWITCH_VIRTUAL_RECEIVER");
            break;
          }
          var channelMode = homematic("Interface.getMetadata", {
            "objectId": channel.id,
            "dataId": "channelMode"
          });

          var descrID = (channelMode == "modeBWTH") ? "chType_SWITCH_VIRTUAL_RECEIVER_BWTH" : "chType_SWITCH_VIRTUAL_RECEIVER",
            descr = translateKey(descrID);

          if (channel.nameExtention != "") {
            if (channel.nameExtention != "<br/>" + descr) {
              channel.nameExtention = "<br/>" + descr;
            }
          }

          result = descr;
          break;

        default: result = translateKey("chType_SWITCH_VIRTUAL_RECEIVER");
      }
    }
  }

  if (chType == "SWITCH_SENSOR") {
    tmpDev = deviceType.toLowerCase();
    if (tmpDev == "hm-sec-sir-wm" && channelIndex == 1) {
      result = translateKey("chType_SWITCH_SENSOR_Int");
    } else if (tmpDev == "hm-sec-sir-wm" && channelIndex == 2) {
      result = translateKey("chType_SWITCH_SENSOR_Ext");
    }
  }

  if (chType == "COND_SWITCH_TRANSMITTER") {
    tmpDev = deviceType.toLowerCase();

    switch (tmpDev) {
      case "hmip-stho":
      case "hmip-stho-a":
      case "elv-sh-cth":
        if (channelIndex == 2) result = translateKey("chType_COND_TEMPERATURE");
        if (channelIndex == 3) result = translateKey("chType_COND_HUMIDITY");
        break;
      case "hmip-scth230":
        if (channelIndex == 2) result = translateKey("chType_COND_CO2");
        if (channelIndex == 3) result = translateKey("chType_COND_CO2");
        if (channelIndex == 5) result = translateKey("chType_COND_TEMPERATURE");
        if (channelIndex == 6) result = translateKey("chType_COND_HUMIDITY");
        break;
      case "elv-sh-cap":
        if (channelIndex == 2) result = translateKey("chType_COND_TEMPERATURE");
        if (channelIndex == 3) result = translateKey("chType_COND_AIR_PRESSURE");
        break;
      case "elv-sh-smsi":
        if (channelIndex == 2 || channelIndex == 3) result = translateKey("chType_COND_SOIL_TEMPERATURE");
        if (channelIndex == 4 || channelIndex == 5) result = translateKey("chType_COND_SOIL_MOISTURE");
        break;
    }
  }

  if (chType == "LEVEL_COMMAND_TRANSMITTER_CO2") {
    result = translateKey("chType_COND_CO2");
  }

  if (chType == "LEVEL_COMMAND_TRANSMITTER_HUMIDITY") {
    result = translateKey("chType_COND_HUMIDITY");
  }

  if (chType == "LEVEL_COMMAND_TRANSMITTER_TEMPERATURE") {
    result = translateKey("chType_COND_TEMPERATURE");
  }

  if (chType == "PASSAGE_DETECTOR_DIRECTION_TRANSMITTER") {
    if (channelIndex == 2) result = translateKey("chType_PASSAGE_DETECTOR_DIRECTION_TRANSMITTER_RL");
    if (channelIndex == 3) result = translateKey("chType_PASSAGE_DETECTOR_DIRECTION_TRANSMITTER_LR");
  }

  if (chType == "ROTARY_CONTROL_TRANSCEIVER") {
    if (deviceType.toLowerCase() == "hmip-wrcr") {
      if (channelIndex == 2) result = translateKey("chType_ROTARY_CONTROL_TRANSCEIVER_TR");
      if (channelIndex == 3) result = translateKey("chType_ROTARY_CONTROL_TRANSCEIVER_TL");
    }
  }

  if (chType == "DOOR_RECEIVER") {
    switch ( deviceType.toLowerCase()) {
      case "hmip-mod-tm":
        result = translateKey("chType_DOOR_RECEIVER_MOD_TM");
        break;
      case "hmip-mod-ho":
        result = translateKey("chType_DOOR_RECEIVER_MOD_HO");
        break;
    }
  }

  if (chType == "SIMPLE_SWITCH_RECEIVER") {
    switch ( deviceType.toLowerCase()) {
      case "hmip-mod-tm":
        result = translateKey("chType_SIMPLE_SWITCH_RECEIVER_MOD_TM");
        break;
      case "hmip-mod-ho":
        result = translateKey("chType_SIMPLE_SWITCH_RECEIVER_MOD_HO");
        break;
    }
  }

  if (chType == "MULTI_MODE_INPUT_TRANSMITTER") {
    var getMode = false,
      typeExt = "";

    if (typeof channelRegaID != "undefined") {
      getMode = true;
    } else if (typeof channel != "undefined" ) {
        channelRegaID = channel.id;
        getMode = true;
    }

    if (getMode) {
      if ((multiMode != "--") && (typeof multiMode != "undefined")) {
        typeExt = "_" + multiMode;
      } else {
        if (channelAddress != "undefined") {
          var chn = DeviceList.getChannelByAddress(channelAddress);
          if (typeof chn != "undefined") {
          var chnMode = parseInt(chn.multiMode);
          if (! isNaN(chnMode)) {
            typeExt = "_" + chnMode;
          } else {
            typeExt = "";
          }
          }
        } else {
          typeExt = "_1";
        }
      }
    }
    result = translateKey("chType_MULTI_MODE_INPUT_TRANSMITTER" + typeExt);
  }

  if (((deviceType.indexOf("HmIPW-") != -1) && (chType.indexOf("BLIND_") != -1))
    || (deviceType.toLowerCase() == "hmip-drbli4")
    || (deviceType.toLowerCase() == "hmip-bbl-2")
    ) {

    if (chType == "BLIND_WEEK_PROFILE") {
      result = translateKey("chType_BLIND_WEEK_PROFILE");
    } else {
      if (typeof channel != "undefined") {
        // (the mode is unknown until the channel has set its virtual channel type)
        var virtChannelType = channel.getVirtChannelType();
        if (typeof virtChannelType == "string") {
          var devMode = virtChannelType.split("_")[0].toLowerCase();
          result = (devMode == "shutter") ? translateKey("chType_" + chType.replace("BLIND", "SHUTTER")) : translateKey("chType_" + chType.replace("SHUTTER", "BLIND"));
        }
      }
    }
  }

  if ((chType == "COND_SWITCH_TRANSMITTER_TEMPERATURE") && (deviceType.toLowerCase() == "hmip-ste2-pcb")) {
    if (channelIndex == 3) {
      result = translateKey("chType_COND_SWITCH_TRANSMITTER_TEMPERATURE_DIFF");
    }
  }

  if ((chType == "COND_SWITCH_TRANSMITTER_PARTICULATE_MATTER") && (deviceType.toLowerCase() == "hmip-sfd")) {
    if (channelIndex == 4) {
      result = translateKey("chType_COND_SWITCH_TRANSMITTER_PARTICULATE_MATTER25");
    }

    if (channelIndex == 5) {
      result = translateKey("chType_COND_SWITCH_TRANSMITTER_PARTICULATE_MATTER100");
    }

    if (channelIndex == 6) {
      result = translateKey("chType_COND_SWITCH_TRANSMITTER_PARTICULATE_MATTER10");
    }

  }

  if (chType == "OPTICAL_SIGNAL_RECEIVER") {
    //HmIPW-WRC6 - ch. 13 activates all keys
    //HmIP-WRC6-230 - ch 18 activates all keys
    var maxSingleChn = -1;
    if (deviceType.toLowerCase() == "hmipw-wrc6") {maxSingleChn = 12;}
    else if (deviceType.toLowerCase() == "hmip-wrc6-230") {maxSingleChn = 17;}
    result = (channelIndex <= maxSingleChn) ? translateKey("chType_OPTICAL_SIGNAL_RECEIVER") : translateKey("chType_OPTICAL_SIGNAL_RECEIVERA");
  }

  if (chType == "ACCESS_RECEIVER") {
    if ((deviceType.toLowerCase() == "hmip-dld") || (deviceType.toLowerCase() == "hmip-dld-a") || (deviceType.toLowerCase() == "hmip-dld-s")  ) {
      result = translateKey("chType_ACCESS_RECEIVER") + " " + (channelIndex - 1);
    }
  }

  if (chType == "DOOR_LOCK_STATE_TRANSMITTER") {
    if ((deviceType.toLowerCase() == "hmip-dld") || (deviceType.toLowerCase() == "hmip-dld-a") || (deviceType.toLowerCase() == "hmip-dld-s") ) {
      result = translateKey("chType_DOOR_LOCK_STATE_TRANSMITTER");
    }
  }

  if (chType == "SERVO_TRANSMITTER") {
    if (deviceType.toLowerCase() == "hmip-wsc") {
      result = translateKey("chType_SERVO_TRANSMITTER");
    }
  }

  if (chType == "SERVO_VIRTUAL_RECEIVER") {
    if (deviceType.toLowerCase() == "hmip-wsc") {
      result = translateKey("chType_SERVO_VIRTUAL_RECEIVER");
    }
  }

  // The user number follows from the channel number, as the list of direct
  // links describes the same channel several times and in any order
  // (OpenCCU/OpenCCU#2375).
  if (chType == "ACCESS_TRANSCEIVER") {
    if (deviceType.toLowerCase() == "hmip-fwi") {
      // channel 1 = user 1, channel 2 = user 2, ...
      result = translateKey("lblUser") + " " + channelIndex + " ";
    }

    if (deviceType.toLowerCase() == "hmip-wkp") {
      // channels 1 (lock) and 2 (unlock) = user 1, channels 3 and 4 = user 2, ...
      result = translateKey("lblUser") + " " + Math.ceil(channelIndex / 2) + " ";

      if (channelIndex % 2 != 0) {
        result += translateKey("chType_ACCESS_TRANSCEIVER_LOCk");
      } else {
        result += translateKey("chType_ACCESS_TRANSCEIVER_UNLOCk");
      }
    }
  }

  if ((chType == "DISPLAY_INPUT_TRANSMITTER") && (deviceType.includes("-WGD"))) {
    var oddChn = [1,3,5,7,9,11,13,15,17,19,21,23,25,27,29,31,33,35,37,39, 41];
    jQuery.each(oddChn, function(index, value) {
      if (channelIndex == value) {
        if (channelIndex <=7) {
          result = translateKey("chType_DISPLAY_SCREEN") + " 1 - " + translateKey("chType_DISPLAY_TILE") + " " + (index + 1) + translateKey("chType_DISPLAY_KEY");
          return; // leave each loop
        } else if (channelIndex >=9 && channelIndex <= 15) {
          result = translateKey("chType_DISPLAY_SCREEN") + " 2 - " + translateKey("chType_DISPLAY_TILE") + " " + (index -3) + translateKey("chType_DISPLAY_KEY");
          return; // leave each loop
        } else if (channelIndex >=17 && channelIndex <= 23) {
          result = translateKey("chType_DISPLAY_SCREEN") + " 3 - " + translateKey("chType_DISPLAY_TILE") + " " + (index - 7) + translateKey("chType_DISPLAY_KEY");
          return; // leave each loop
        } else if (channelIndex >=25 && channelIndex <= 31) {
          result = translateKey("chType_DISPLAY_SCREEN") + " 4 - " + translateKey("chType_DISPLAY_TILE") + " " + (index - 11) + translateKey("chType_DISPLAY_KEY");
          return; // leave each loop
        } else if (channelIndex >=33 && channelIndex <= 39) {
          result = translateKey("chType_DISPLAY_SCREEN") + " 5 - " + translateKey("chType_DISPLAY_TILE") + " " + (index - 15) + translateKey("chType_DISPLAY_KEY");
          return; // leave each loop
        } else if (channelIndex == 41) {
          result = translateKey(("chType_DISPLAY_UNKNOWN"));
        }
      }
    });
  }

  if ((chType == "DISPLAY_LEVEL_INPUT_TRANSMITTER") && (deviceType.includes("-WGD"))) {
    var evenChn = [2,4,6,8,10,12,14,16,18,20,22,24,26,28,30,32,34,36,38,40];

    jQuery.each(evenChn, function(index, value) {
      if (channelIndex == value) {
        if (channelIndex <= 8) {
          result = translateKey("chType_DISPLAY_SCREEN") + " 1 - " + translateKey("chType_DISPLAY_TILE") + " " + (index + 1) + translateKey("chType_DISPLAY_LEVEL");
          return; // leave each loop
        } else if (channelIndex >= 10 && channelIndex <= 16) {
          result = translateKey("chType_DISPLAY_SCREEN") + " 2 - " + translateKey("chType_DISPLAY_TILE") + " " + (index - 3) + translateKey("chType_DISPLAY_LEVEL");
          return; // leave each loop
        } else if (channelIndex >= 18 && channelIndex <= 24) {
          result = translateKey("chType_DISPLAY_SCREEN") + " 3 - " + translateKey("chType_DISPLAY_TILE") + " " + (index - 7) + translateKey("chType_DISPLAY_LEVEL");
          return; // leave each loop
        } else if (channelIndex >= 26 && channelIndex <= 32) {
          result = translateKey("chType_DISPLAY_SCREEN") + " 4 - " + translateKey("chType_DISPLAY_TILE") + " " + (index - 11) + translateKey("chType_DISPLAY_LEVEL");
          return; // leave each loop
        } else if (channelIndex >= 34 && channelIndex <= 40) {
          result = translateKey("chType_DISPLAY_SCREEN") + " 5 - " + translateKey("chType_DISPLAY_TILE") + " " + (index - 15) + translateKey("chType_DISPLAY_LEVEL");
          return; // leave each loop
        }
      }
    });
  }

  if ((chType == "DISPLAY_THERMOSTAT_INPUT_TRANSMITTER") && (deviceType.includes("-WGD"))) {
    var oddChn = [43,45,47,49,51],
      evenChn = [42,44,46,48,50];

    jQuery.each(oddChn, function(index, value) {
      if (channelIndex == value) {
        result = translateKey("chType_DISPLAY_SCREEN") + " " + (index + 6) + " - " + translateKey("chType_DISPLAY_TILE") + " 2" + translateKey("chType_DISPLAY_CLIMATE");
        return; // leave each loop
      }
    });

    jQuery.each(evenChn, function(index, value) {
      if (channelIndex == value) {
        result = translateKey("chType_DISPLAY_SCREEN") + " " + (index + 6) + " - " + translateKey("chType_DISPLAY_TILE") + " 1" + translateKey("chType_DISPLAY_CLIMATE");
        return; // leave each loop
      }
    });
  }

  if ((deviceType.toLowerCase() == "hmip-drg-dali") && ((chType == "MAINTENANCE") || (chType == "UNIVERSAL_LIGHT_RECEIVER"))) {
    result = translateKey("chType_DALI_UNIVERSAL_LIGHT_RECEIVER");
    if (channelIndex > 32) {
      result += "<br/>" + translateKey("lblGroup") + " " + (channelIndex - 32);
    }
  }

  if ((deviceType.toLowerCase().includes("hmip-smo230")) || (deviceType.toLowerCase().includes("hmipw-smo230"))) {
    var arAppendix = ["", "LEFT", "RIGHT", "BOTTOM", "VIRTUEL", "ZONE1", "ZONE2", "ZONE3", "VIRTUEL"];

    if ((channelIndex >= 1) && (channelIndex <= 8)) {
      result = translateKey("chType_" + chType + "_" + arAppendix[channelIndex]);
    }
  }

  if (chType == "CLIMATE_TRANSCEIVER") {
    if (deviceType == "ELV-SH-TACO") {
      result = translateKey("chType_CLIMATE_TRANSCEIVER_TEMP");
    }
  }

  if (chType == "SHUTTER_TRANSMITTER") {
    if (deviceType.toLowerCase().includes("hmip-m-td")) {
      result = translateKey("chType_SHUTTER_TRANSMITTER_TUBULAR_MOTOR");
    }
  }

  if (chType == "SHUTTER_VIRTUAL_RECEIVER") {
    if (deviceType.toLowerCase().includes("hmip-m-td")) {
      result = translateKey("chType_SHUTTER_VIRTUAL_RECEIVER_TUBULAR_MOTOR");
    }
  }

  /* Uncomment this to hide the channel description of a particular channel type
  if (chType == "KEY") {
    result = noDescrNecessary;
  }
  */

  if (result == "") {result = translateKey("chType_" + chType);}
  if (result == noDescrNecessary) {result = "";}
  return (result.split("_")[0] == "chType") ? "" : result;
};

getElemCenterPos = function(jElemStr) {
  var elmWindow = jQuery(window),
  elm = jQuery(jElemStr),
  viewPortHeight = elmWindow.height(),
  viewPortWidth = elmWindow.width(),
  elmHeight = elm.height(),
  elmWidth = elm.width();

  return {
    "top" : ((viewPortHeight / 2) - (elmHeight / 2)) + "px",
    "left" : ((viewPortWidth / 2) - (elmWidth / 2)) + "px"
  };

};

getVerticalCenterPos = function(jElemStr) {
  var viewPortHeight = jQuery(window).height(),
  elemHeight = jQuery(jElemStr).height();
  return ((viewPortHeight / 2) - (elemHeight / 2)) + "px";
};

getHorizontalCenterPos = function(jElemStr) {
  var viewPortWidth = jQuery(window).width(),
  elemWidth = jQuery(jElemStr).width();
  return ((viewPortWidth / 2) - (elemWidth / 2)) + "px";
};

getDefaultPartyModeString = function() {
  var curDate = new Date(),
  partyTemp = "21",
  strPartyMode = "";

  strPartyMode += partyTemp + ",";
  strPartyMode += (parseInt(curDate.getHours()) + 1) * 60 + ",";
  strPartyMode += curDate.getDate() + ",";
  strPartyMode += curDate.getMonth() + 1 + ",";
  strPartyMode += curDate.getFullYear() - 2000 + ",";

  strPartyMode += (parseInt(curDate.getHours()) + 3) * 60 + ",";
  strPartyMode += curDate.getDate() + ",";
  strPartyMode += curDate.getMonth() + 1 + ",";
  strPartyMode += curDate.getFullYear() - 2000;

  return strPartyMode;
};

isIPv4AddressValid = function(ipAddress) {
  var validator = /^(\d|[1-9]\d|1\d\d|2([0-4]\d|5[0-5]))\.(\d|[1-9]\d|1\d\d|2([0-4]\d|5[0-5]))\.(\d|[1-9]\d|1\d\d|2([0-4]\d|5[0-5]))\.(\d|[1-9]\d|1\d\d|2([0-4]\d|5[0-5]))$/;
  return ipAddress.match(validator);
};

// This validates IPv4 (e. g. 192.168.0.1 or 192.168.0.0/16 - whereas the /16 is cut off and not examined) AND IPv6 addresses
isIPAddressValid = function(ipAddress) {
  ipAddress = ipAddress.split("/")[0];
  var validator = /^(([0-9]|[1-9][0-9]|1[0-9]{2}|2[0-4][0-9]|25[0-5])\.){3}([0-9]|[1-9][0-9]|1[0-9]{2}|2[0-4][0-9]|25[0-5])$|^(([a-zA-Z]|[a-zA-Z][a-zA-Z0-9\-]*[a-zA-Z0-9])\.)*([A-Za-z]|[A-Za-z][A-Za-z0-9\-]*[A-Za-z0-9])$|^\s*((([0-9A-Fa-f]{1,4}:){7}([0-9A-Fa-f]{1,4}|:))|(([0-9A-Fa-f]{1,4}:){6}(:[0-9A-Fa-f]{1,4}|((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3})|:))|(([0-9A-Fa-f]{1,4}:){5}(((:[0-9A-Fa-f]{1,4}){1,2})|:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3})|:))|(([0-9A-Fa-f]{1,4}:){4}(((:[0-9A-Fa-f]{1,4}){1,3})|((:[0-9A-Fa-f]{1,4})?:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}))|:))|(([0-9A-Fa-f]{1,4}:){3}(((:[0-9A-Fa-f]{1,4}){1,4})|((:[0-9A-Fa-f]{1,4}){0,2}:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}))|:))|(([0-9A-Fa-f]{1,4}:){2}(((:[0-9A-Fa-f]{1,4}){1,5})|((:[0-9A-Fa-f]{1,4}){0,3}:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}))|:))|(([0-9A-Fa-f]{1,4}:){1}(((:[0-9A-Fa-f]{1,4}){1,6})|((:[0-9A-Fa-f]{1,4}){0,4}:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}))|:))|(:(((:[0-9A-Fa-f]{1,4}){1,7})|((:[0-9A-Fa-f]{1,4}){0,5}:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}))|:)))(%.+)?\s*$/;
  return ipAddress.match(validator);
};

isSubnetMaskValid = function(subNet) {
  var validator = /^(((255\.){3}(255|254|252|248|240|224|192|128|0+))|((255\.){2}(255|254|252|248|240|224|192|128|0+)\.0)|((255\.)(255|254|252|248|240|224|192|128|0+)(\.0+){2})|((255|254|252|248|240|224|192|128|0+)(\.0+){3}))$/g;
  return subNet.match(validator);
};

// Currently this function checks, if the device or channel is an coupling device/channel, e. g. OSRAM-Lightify device or an OSRAM-Lightify gateway
// The parameter is either a device object, channel object or a label
isNonCCUDevice = function(dev_chn_lbl) {
  var result = false;

  // Check if this an coupling device, e. g OSRAM-Lightify device
  if (dev_chn_lbl.typeName != undefined) {
    var headChannelType = dev_chn_lbl.typeName.slice(0,7),
        isGatewayLightify = dev_chn_lbl.typeName.match("VIR-OL-GTW"),
        isGatewayHue = dev_chn_lbl.typeName.match("VIR-HUE-GTW");
    result = (
         (headChannelType == "VIR-LG-")
      || isGatewayLightify != null
      || isGatewayHue != null
    ) ? true : false;
  } else if (typeof dev_chn_lbl == "string") {
    result = (
         (dev_chn_lbl.slice(0,7) == "VIR-LG-")
      || (dev_chn_lbl.match("VIR-OL-GTW") != null)
      || (dev_chn_lbl.match("VIR-HUE-GTW") != null)
    ) ? true : false;
  }
  return result;
};

// Currently this function checks, if the device or channel is a coupling gateway (e. g. OSRAM-Lightify)
// For more tests this function must be extended.
isNonCCUGateway = function(oDevChn) {
  var result = false;
  if (oDevChn != undefined) {
    result = (
       (oDevChn.typeName.match("VIR-OL-GTW") != undefined)
    || (oDevChn.typeName.match("VIR-HUE-GTW") != undefined)
    ) ? true : false;
  }
  return result;
};

isDevTypeHmIPW = function(type) {
  return (type.indexOf("HmIPW-") != -1) ? true : false;
};

// Global object for the diagrams of the dual white controller
getDualWhiteControllerDiagramURLs = function() {
  if (typeof dualWhiteControllerDiagramURL != "object") {
    var path = "/ise/img/icons_hm_lc_dw/";
    dualWhiteControllerDiagramURL = {};

    dualWhiteControllerDiagramURL["0000"] = path + "Crossfade_linear_konstant_niedrigistwarm.png";
    dualWhiteControllerDiagramURL["0001"] = path + "Crossfade_linear_konstant_niedrigistkalt.png";
    dualWhiteControllerDiagramURL["0010"] = path + "Crossfade_linear_maximal_niedrigistwarm.png";
    dualWhiteControllerDiagramURL["0011"] = path + "Crossfade_linear_maximal_niedrigistkalt.png";
    dualWhiteControllerDiagramURL["0100"] = path + "Crossfade_quadratisch_konstant_niedrigistwarm.png";
    dualWhiteControllerDiagramURL["0101"] = path + "Crossfade_quadratisch_konstant_niedrigistkalt.png";
    dualWhiteControllerDiagramURL["0110"] = path + "Crossfade_quadratisch_maximal_niedrigistwarm.png";
    dualWhiteControllerDiagramURL["0111"] = path + "Crossfade_quadratisch_maximal_niedrigistkalt.png";

    dualWhiteControllerDiagramURL["1000"] = path + "Dim2Warm_linear_halb_niedrigistwarm.png";
    dualWhiteControllerDiagramURL["1001"] = path + "Dim2Warm_linear_halb_niedrigistkalt.png";
    dualWhiteControllerDiagramURL["1010"] = path + "Dim2Warm_linear_maximal_niedrigistwarm.png";
    dualWhiteControllerDiagramURL["1011"] = path + "Dim2Warm_linear_maximal_niedrigistkalt.png";
    dualWhiteControllerDiagramURL["1100"] = path + "Dim2Warm_quadratisch_halb_niedrigistwarm.png";
    dualWhiteControllerDiagramURL["1101"] = path + "Dim2Warm_quadratisch_halb_niedrigistkalt.png";
    dualWhiteControllerDiagramURL["1110"] = path + "Dim2Warm_quadratisch_maximal_niedrigistwarm.png";
    dualWhiteControllerDiagramURL["1111"] = path + "Dim2Warm_quadratisch_maximal_niedrigistkalt.png";

    dualWhiteControllerDiagramURL["2000"] = path + "Dim2Hot_linear_halb_niedrigistwarm.png";
    dualWhiteControllerDiagramURL["2001"] = path + "Dim2Hot_linear_halb_niedrigistkalt.png";
    dualWhiteControllerDiagramURL["2010"] = path + "Dim2Hot_linear_maximal_niedrigistwarm.png";
    dualWhiteControllerDiagramURL["2011"] = path + "Dim2Hot_linear_maximal_niedrigistkalt.png";
    dualWhiteControllerDiagramURL["2100"] = path + "Dim2Hot_quadratisch_halb_niedrigistwarm.png";
    dualWhiteControllerDiagramURL["2101"] = path + "Dim2Hot_quadratisch_halb_niedrigistkalt.png";
    dualWhiteControllerDiagramURL["2110"] = path + "Dim2Hot_quadratisch_maximal_niedrigistwarm.png";
    dualWhiteControllerDiagramURL["2111"] = path + "Dim2Hot_quadratisch_maximal_niedrigistkalt.png";
  }
};

setPositionAllDevices = function() {
  if (ConfigData.isPresent) {

  homematic("system.getPositionData", {}, function(posData, error) {
    // The position is saved already, only the devices could not be updated.
    if (!posData || (posData.length < 4)) {
      conInfo("system.getPositionData failed, the devices were not updated");
      MessageBox.show(translateKey("Info"), translateKey("dialogSettingsTimePositionMessageSetPositionDevicesFailure") + String((error && error.message) || "").escapeHTML());
      return;
    }
    var lon = posData[0].split(":")[1],
      lat = posData[1].split(":")[1],
      utcOffset = posData[2].split(":")[1],
      utcOffsetDST = posData[3].split(":")[1];

    // Collect the requests first, so the result can be reported once all of
    // them have answered.
    var requests = [];
    jQuery.each(DeviceList.devices, function (index, device) {
      var iFace = device.interfaceName;
      if ((iFace.toLowerCase() == "hmip-rf") && (device.typeName.toLowerCase() != "hmip-rcv-50") && (device.typeName.toLowerCase() != "hmip-dld") && (device.typeName.toLowerCase() != "hmip-dld-a") && (device.typeName.toLowerCase() != "hmip-dld-s") ) {
        // Check if the device has the channel *_WEEK_PROFILE
        jQuery.each(device.channels, function (index, channel) {
          if (channel.channelType.indexOf("_WEEK_PROFILE") != -1) {
            conInfo("Set utcOffsets+position of this device: " + channel.address.split(":")[0] + ":0 - lon: " + lon + " - lat: " + lat + " - utcOffset: " + utcOffset + " - utcOffsetDST: " + utcOffsetDST );

            requests.push({
              device: device,
              params: {
                'interface': iFace,
                'address': channel.address.split(":")[0] + ":0",
                'paramsetKey': 'MASTER',
                'set':
                  [
                    {name: 'LONGITUDE', type: 'double', value: lon},
                    {name: 'LATITUDE', type: 'double', value: lat},
                    {name: 'UTC_OFFSET', type: 'double', value: utcOffset},
                    {name: 'UTC_DST_OFFSET', type: 'double', value: utcOffsetDST}
                  ]
              }
            });
          } else if (channel.channelType == "HEATING_CLIMATECONTROL_TRANSCEIVER") {
            conInfo("Set utcOffsets of this device: " + channel.address.split(":")[0] + ":0 - utcOffset: " + utcOffset + " - utcOffsetDST: " + utcOffsetDST );

            requests.push({
              device: device,
              params: {
                'interface': iFace,
                'address': channel.address.split(":")[0] + ":0",
                'paramsetKey': 'MASTER',
                'set':
                  [
                    {name: 'UTC_OFFSET', type: 'double', value: utcOffset},
                    {name: 'UTC_DST_OFFSET', type: 'double', value: utcOffsetDST}
                  ]
              }
            });
          }
        });
      }
    });

    // Report the devices whose update failed, once every request answered.
    var pending = requests.length;
    var failedDevices = [];
    jQuery.each(requests, function (index, request) {
      homematic("Interface.putParamset", request.params, function (result, error) {
        conInfo(result);
        if (result !== true) {
          var label = String(request.device.name) + " (" + request.params.address.split(":")[0] + ")";
          if (jQuery.inArray(label, failedDevices) == -1) {
            failedDevices.push(label);
          }
          conInfo("Interface.putParamset failed for " + request.params.address + ": " + ((error && error.message) || ""));
        }
        pending--;
        if ((pending == 0) && (failedDevices.length > 0)) {
          MessageBox.show(translateKey("Info"), translateKey("dialogSettingsTimePositionMessageSetPositionSomeDevicesFailure") + "<br/><br/>" + jQuery.map(failedDevices, function (label) { return label.escapeHTML(); }).join("<br/>"));
        }
      });
    });
  });
  } else {
    window.setTimeout(function() {
      conInfo("ConfigData.isPresent: " + ConfigData.isPresent);
      counterSetPosition++;
      if (counterSetPosition < 30) {
        setPositionAllDevices();
      }
    }, 2500);
  }
};

setNewDevicePos2SystemPos = function(oDevice) {
  homematic("system.getPositionData", {}, function(posData) {
    // Without position data the device keeps its own position.
    if (!posData || (posData.length < 4)) {
      conInfo("system.getPositionData failed, the position of " + oDevice.sn + " was not set");
      return;
    }
    var lon = posData[0].split(":")[1],
      lat = posData[1].split(":")[1],
      utcOffset = posData[2].split(":")[1],
      utcOffsetDST = posData[3].split(":")[1];

    var iFace = oDevice.iface;
    if (iFace.toLowerCase() == "hmip-rf" && (oDevice.type.toLowerCase() != "hmip-rcv-50") && (oDevice.type.toLowerCase() != "hmip-dld") && (oDevice.type.toLowerCase() != "hmip-dld-a") && (oDevice.type.toLowerCase() != "hmip-dld-s")) {
      // Check if the device has the channel *_WEEK_PROFILE
      jQuery.each(oDevice.chnTypes, function (index, channelType) {
        if (channelType.indexOf("_WEEK_PROFILE") != -1) {
          conInfo("Set the position of this device: " + oDevice.sn +":0 - lon: " + lon + " - lat: " + lat );

          homematic("Interface.putParamset", {
            'interface': iFace,
            'address': oDevice.sn + ":0",
            'paramsetKey': 'MASTER',
            'set':
              [
                {name: 'LONGITUDE', type: 'double', value: lon},
                {name: 'LATITUDE', type: 'double', value: lat},
                {name: 'UTC_OFFSET', type: 'double', value: utcOffset},
                {name: 'UTC_DST_OFFSET', type: 'double', value: utcOffsetDST}
              ]
          }, function (result) {
            conInfo(result);
          });
          return false ; // leave jQuery.each
        }
      });
    }
  });
};

setColorWebUI = function() {
  var colorKeys = [
    "background",
    "activeBackground",
    "contentBackground",
    "white"
  ];

  var counter = 0,
    copyFile = 0;

  var modifiyColorMap = function () {
    copyFile = ((counter + 1) == dlg.key.length) ? 1 : 0;
    homematic("WebUI.setWebUIColors", {"key": colorKeys[counter], "color": dlg.key[counter], "cpFile" : copyFile}, function (result) {
      counter++;
      if (counter == colorKeys.length) {
        window.location.reload();
      } else {
        modifiyColorMap();
      }
    });
  };

  var html = "<table>";
  jQuery.each(colorKeys, function(index, val) {
    html += "<tr><td>"+val+"</td><td><input id='colorPicker_" + val +"' class='_hidden' size='5'/></td></tr>";
  });

  html += "</table>";

  dlg = new YesNoDialog(translateKey("SetWebUIScheme"), html, function(result) {
    if ((result == YesNoDialog.RESULT_YES)) {
      modifiyColorMap();
    }
  }, "html");

  dlg.key = [];
  dlg.btnYesHide();
  dlg.btnTextNo(translateKey("btnCancel"));
  dlg.btnTextYes(translateKey("btnOk"));

  dlg.run = function() {
    jQuery.each(colorKeys, function(index, val) {
      jQuery("#colorPicker_"+val).spectrum({
        preferredFormat: 'hex',
        //showInput: true,
        color: WebUI.getColor(val),
        //showPalette: true,
        cancelText: translateKey('btnCancel'),
        chooseText: translateKey('btnOk'),

        show: function () {
          jQuery("#colorPicker_" + val).val(WebUI.getColor(val));
          dlg.btnYesHide();
        },
        hide: function (color) {
          dlg.changeColor = true;
          dlg.btnYesShow();
          dlg.key[index] = color.toHexString();
        }
      });
    });
  };
  dlg.run();
  dlg.resetHeight();
};

/**
 *
 * Tmporarily introduced with the HmIP-RGBW - this may not be the best place here
 *
 */

// `hsvToRgb`
// Converts an HSV color value to RGB.
// *Assumes:* h is contained in [0, 1] or [0, 360] and s and v are contained in [0, 1] or [0, 100]
// *Returns:* { r, g, b } in the set [0, 255]

function isOnePointZero(n) {
  return typeof n == "string" && n.indexOf('.') != -1 && parseFloat(n) === 1;
}

// Check to see if string passed in is a percentage
function isPercentage(n) {
  return typeof n === "string" && n.indexOf('%') != -1;
};


function bound01(n, max) {
  if (isOnePointZero(n)) { n = "100%"; }

  var processPercent = isPercentage(n);
  n = Math.min(max, Math.max(0, parseFloat(n)));

  // Automatically convert percentage into number
  if (processPercent) {
    n = parseInt(n * max, 10) / 100;
  }

  // Handle floating point rounding errors
  if ((Math.abs(n - max) < 0.000001)) {
    return 1;
  }

  // Convert into [0, 1] range if it isn't already
  return (n % max) / parseFloat(max);
};


function hsvToRgb(h, s, v) {

  h = bound01(h, 360) * 6;
  s = bound01(s, 100);
  v = bound01(v, 100);

  var i = Math.floor(h),
    f = h - i,
    p = v * (1 - s),
    q = v * (1 - f * s),
    t = v * (1 - (1 - f) * s),
    mod = i % 6,
    r = [v, q, p, p, t, v][mod],
    g = [t, v, v, q, p, p][mod],
    b = [p, p, t, v, v, q][mod];

  return { r: r * 255, g: g * 255, b: b * 255 };
};
/**
 * Returns the value of a system variable as HTML that keeps only text
 * formatting and structure. The values of string system variables may contain
 * HTML (line breaks become <br/>), but can be set by other users, so they
 * must not run scripts or load content.
 *
 * Kept: text formatting (br, b, strong, i, em, u, s, strike, del, ins, mark,
 * small, big, sub, sup, tt, code, span, font), blocks (div, p, pre,
 * blockquote, center, hr, h1 to h6), lists (ul, ol, li, dl, dt, dd) and
 * tables (table, caption, colgroup, col, thead, tbody, tfoot, tr, td, th).
 * Of their attributes only the presentational ones are kept, each with a
 * checked value (e.g. align, width, colspan, bgcolor; color, size and face of
 * font), and the declarations of style that set a harmless property (colors,
 * fonts, text, spacing, borders, sizes) to a value without url(), escapes or
 * other functions than rgb() and hsl(). Other elements are removed but keep
 * their text; the content of script, style and similar elements is removed as
 * well. All other attributes (event handlers, class, id, href, src, ...) are
 * removed.
 */
sanitizeSysVarHtml = function(html) {
  var allowed = {BR: 1, B: 1, STRONG: 1, I: 1, EM: 1, U: 1, S: 1, STRIKE: 1, DEL: 1, INS: 1, MARK: 1,
      SMALL: 1, BIG: 1, SUB: 1, SUP: 1, TT: 1, CODE: 1, SPAN: 1, FONT: 1,
      DIV: 1, P: 1, PRE: 1, BLOCKQUOTE: 1, CENTER: 1, HR: 1, H1: 1, H2: 1, H3: 1, H4: 1, H5: 1, H6: 1,
      UL: 1, OL: 1, LI: 1, DL: 1, DT: 1, DD: 1,
      TABLE: 1, CAPTION: 1, COLGROUP: 1, COL: 1, THEAD: 1, TBODY: 1, TFOOT: 1, TR: 1, TD: 1, TH: 1},
    isVoid = {BR: 1, HR: 1, COL: 1},
    dropWithContent = {SCRIPT: 1, STYLE: 1, IFRAME: 1, FRAME: 1, FRAMESET: 1, OBJECT: 1, EMBED: 1, APPLET: 1,
      NOSCRIPT: 1, NOEMBED: 1, NOFRAMES: 1, TEMPLATE: 1, TEXTAREA: 1, TITLE: 1, SELECT: 1, XMP: 1,
      SVG: 1, MATH: 1, HEAD: 1},
    reColor = /^(#[0-9a-f]{3,8}|[a-z]+|rgba?\([0-9\s.,%]+\)|hsla?\([0-9\s.,%deg]+\))$/i,
    reCount = /^\d{1,3}$/,
    reSize = /^\d{1,4}%?$/,
    // the attributes kept besides style, and the values they may have
    attrValues = {
      align: /^(left|right|center|justify)$/i,
      valign: /^(top|middle|bottom|baseline)$/i,
      bgcolor: reColor,
      color: reColor,
      face: /^[a-z0-9 ,\-]{1,100}$/i,
      size: /^[+\-]?\d$/,
      width: reSize,
      height: reSize,
      border: reCount,
      cellpadding: reCount,
      cellspacing: reCount,
      colspan: reCount,
      rowspan: reCount,
      span: reCount
    },
    tableSection = ["align", "valign", "bgcolor", "height"],
    tableCell = ["align", "valign", "bgcolor", "width", "height", "colspan", "rowspan"],
    column = ["span", "width", "align", "valign"],
    block = ["align"],
    elementAttrs = {
      FONT: ["color", "size", "face"],
      TABLE: ["align", "bgcolor", "border", "cellpadding", "cellspacing", "width", "height"],
      THEAD: tableSection, TBODY: tableSection, TFOOT: tableSection, TR: tableSection,
      TD: tableCell, TH: tableCell,
      COLGROUP: column, COL: column,
      DIV: block, P: block, CAPTION: block, H1: block, H2: block, H3: block, H4: block, H5: block, H6: block,
      HR: ["align", "width"]
    },
    // the style properties kept: none of them positions the element outside
    // of its place or loads content
    reStyleProperty = new RegExp("^(color|background-color|opacity|"
      + "font|font-(family|size|style|weight|variant)|"
      + "text-(align|decoration|transform|indent)|vertical-align|line-height|"
      + "letter-spacing|word-spacing|white-space|word-break|word-wrap|overflow-wrap|"
      + "(padding|margin)(-(top|right|bottom|left))?|"
      + "border(-(top|right|bottom|left))?(-(width|style|color))?|border-(collapse|spacing|radius)|"
      + "(min-|max-)?(width|height)|display|table-layout|empty-cells|caption-side|list-style-type)$"),
    // no quotes, backslashes, slashes, colons or exclamation marks: neither
    // url(...), escapes, comments nor !important can be written
    reStyleValue = /^[a-z0-9\s.,%#()+\-]{1,200}$/i,
    reStyleFunction = /([a-z\-]*)\s*\(/gi,
    doc = null;

  var escapeText = function(text) {
    return String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  };

  var trim = function(text) {
    return (text == null) ? "" : String(text).replace(/^\s+|\s+$/g, "");
  };

  var validStyleValue = function(value) {
    var match;
    // no negative values, which could move the content over other elements
    if (!reStyleValue.test(value) || /(^|[\s,(])-/.test(value)) {
      return false;
    }
    reStyleFunction.lastIndex = 0;
    while ((match = reStyleFunction.exec(value)) !== null) {
      if (!/^(rgba?|hsla?)$/i.test(match[1])) {
        return false;
      }
    }
    return true;
  };

  var sanitizeStyle = function(style) {
    var parts = trim(style).split(";"), out = [], i, pos, property, value;
    for (i = 0; i < parts.length; i++) {
      pos = parts[i].indexOf(":");
      if (pos < 1) {
        continue;
      }
      property = trim(parts[i].substring(0, pos)).toLowerCase();
      value = trim(parts[i].substring(pos + 1)).replace(/\s+/g, " ");
      if (reStyleProperty.test(property) && validStyleValue(value)) {
        out.push(property + ":" + value);
      }
    }
    return out.join(";");
  };

  var attributes = function(node, name) {
    var names = elementAttrs[name] || [], out = "", i, value;
    for (i = 0; i < names.length; i++) {
      value = node.getAttribute(names[i]);
      if (value == null) {
        continue;
      }
      value = trim(value);
      if (attrValues[names[i]].test(value)) {
        out += " " + names[i] + '="' + escapeText(value) + '"';
      }
    }
    value = node.getAttribute("style");
    if (value != null) {
      value = sanitizeStyle(value);
      if (value !== "") {
        out += ' style="' + escapeText(value) + '"';
      }
    }
    return out;
  };

  var walk = function(node) {
    var out = "", child, name, tag;
    for (child = node.firstChild; child; child = child.nextSibling) {
      if (child.nodeType === 3) {
        out += escapeText(child.nodeValue);
        continue;
      }
      if (child.nodeType !== 1) {
        continue;
      }
      name = String(child.nodeName).toUpperCase();
      if (dropWithContent[name]) {
        continue;
      }
      if (!allowed[name]) {
        out += walk(child);
        continue;
      }
      tag = name.toLowerCase();
      if (isVoid[name]) {
        out += "<" + tag + attributes(child, name) + "/>";
        continue;
      }
      out += "<" + tag + attributes(child, name) + ">" + walk(child) + "</" + tag + ">";
    }
    return out;
  };

  html = (html == null) ? "" : String(html);
  // Parse into a document without a window: it runs no scripts and loads
  // nothing.
  try {
    if (typeof DOMParser != "undefined") {
      doc = new DOMParser().parseFromString(html, "text/html");
    }
  } catch (e) {
    doc = null;
  }
  if ((!doc || !doc.body) && document.implementation && document.implementation.createHTMLDocument) {
    doc = document.implementation.createHTMLDocument("");
    doc.body.innerHTML = html;
  }
  if (!doc || !doc.body) {
    return escapeText(html);
  }
  return walk(doc.body);
};

/**
 * Translates the ${key} placeholders of a system variable value.
 */
translateSysVarValue = function(value) {
  return translateString(String(value));
};

/**
 * Shows the values of system variables, which the pages write HTML-escaped
 * into data-sysvar-value (startpage.htm, esp/system.fn::writeSysVarVal()),
 * in the parent elements of these placeholders.
 */
showSysVarValues = function(root) {
  var show = function() {
    var cell = this.parentNode;
    if (cell) {
      cell.innerHTML = sanitizeSysVarHtml(translateSysVarValue(this.getAttribute("data-sysvar-value")));
    }
  };
  root = jQuery(root || document);
  root.filter("[data-sysvar-value]").each(show);
  root.find("[data-sysvar-value]").each(show);
};

// The pages with system variable values are loaded in many ways (Ajax.Updater,
// popups, channel loaders), so the values are shown as soon as their
// placeholders are inserted into the document.
if (typeof MutationObserver != "undefined") {
  new MutationObserver(function(mutations) {
    var i, j, nodes;
    for (i = 0; i < mutations.length; i++) {
      nodes = mutations[i].addedNodes;
      for (j = 0; j < nodes.length; j++) {
        if (nodes[j].nodeType === 1) {
          showSysVarValues(nodes[j]);
        }
      }
    }
  }).observe(document.documentElement, {childList: true, subtree: true});
}
/**
 * Keyboard operation of elements that act as buttons (role="button" and
 * tabindex="0"). Elements without visible text name the translation key of
 * their label in data-aria-key; images also get it as their alt text.
 */
applyAriaKeys = function(root) {
  jQuery(root || document).find("[data-aria-key]").addBack("[data-aria-key]").each(function() {
    var label = translateKey(this.getAttribute("data-aria-key"));
    this.setAttribute("aria-label", label);
    if (String(this.tagName).toUpperCase() === "IMG") {
      this.setAttribute("alt", label);
    }
  });
};

jQuery(document).on("focusin", "[data-aria-key]", function() {
  applyAriaKeys(this);
});

// Enter and Space press the button. Elements that react to mousedown instead
// of click name that event in data-keyevent="mousedown". A held key presses
// the button only once.
jQuery(document).on("keydown", "[role='button']", function(event) {
  var key = event.key,
    keyCode = event.keyCode || event.which,
    eventType, mouseEvent;

  if (event.target !== this || /^(A|BUTTON|INPUT|SELECT|TEXTAREA)$/.test(this.tagName)) {
    return;
  }
  if (!(key === "Enter" || key === " " || key === "Spacebar" || keyCode === 13 || keyCode === 32)) {
    return;
  }
  if (event.altKey || event.ctrlKey || event.metaKey) {
    return;
  }
  event.preventDefault();
  if (event.repeat || (event.originalEvent && event.originalEvent.repeat)) {
    return;
  }

  if (this.getAttribute("data-keyevent") === "mousedown") {
    for (eventType = "mousedown"; eventType; eventType = (eventType === "mousedown") ? "mouseup" : null) {
      if (typeof MouseEvent === "function") {
        mouseEvent = new MouseEvent(eventType, {bubbles: true, cancelable: true, view: window, button: 0});
      } else {
        mouseEvent = document.createEvent("MouseEvents");
        mouseEvent.initMouseEvent(eventType, true, true, window, 0, 0, 0, 0, 0, false, false, false, false, 0, null);
      }
      this.dispatchEvent(mouseEvent);
    }
  } else if (typeof this.click === "function") {
    this.click();
  } else {
    jQuery(this).trigger("click");
  }
});
