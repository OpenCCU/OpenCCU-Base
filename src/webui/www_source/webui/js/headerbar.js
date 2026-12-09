/**
 * Kopfleiste
 **/
HeaderBar = new function()
{

  this.FILE = "/ise/htm/header.htm";

  // WebUI.start() loads the file in advance with HttpLoader.preload()
  this.load = function() {
    jQuery("#header").html(HttpLoader.getText(this.FILE));
  };

}();