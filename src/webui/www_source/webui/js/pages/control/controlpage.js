ControlPage = new function()
{
  var MAINMENU_ID = "MAINMENU_CONTROL";
  
  this.enter = function(options)
  {
    MainMenu.select(MAINMENU_ID);
    loadStatus(options);
  };
  
  this.leave = function()
  {
    // open the systemLanguage config dialog if no systemLanguage was selected yet
    homematic('CCU.getSystemLanguage', null, function(systemLanguage) {
      // the answer may come late: leave a dialog alone that was opened meanwhile
      if ((systemLanguage === 'none') && (0 === jQuery("#messagebox:visible").length)) {
        CreatePopup(ID_SYSTEM_LANGUAGE_CONFIG);
      }
    });
  };

}();
