getGatewayStatus = function()
{
  return [
    {address: "ABC1234567", description: "", isConnected: true, isDefault: true},
    {address: "ABC0234567", description: "", isConnected: false, isDefault: false}
  ];
};

var globalLGWTypeMap = {};
var globalLGWTypes = {LANIF : "Lan Interface", HMWLGW : "HMWLGW", HMLGW2 : "HMLGW2"};
var globalGWClasses = {RF : "RF", Wired : "Wired"};
// BidCos LAN gateway serial numbers always have 10 characters (an OpenCCU used as LGW strips its serial to 10 characters).
var globalLGWSerialPattern = /^[A-Z0-9]{10}$/i;
// HmIP device address (14 hex digits) or SGTIN (24 hex digits) as printed on HmIP devices, e.g. the access point HmIP-HAP.
var globalHmIPSerialPattern = /^([0-9A-F]{14}|[0-9A-F]{24})$/i;

BidcosRfPage =
{
  UPDATE_INTERVALL: 5,
  
  m_page: null,
  m_optionsContainer: null,
  m_optionsHeadline: null,
  m_optionsForm: null,
  m_gatewayContainer: null,
  m_gatewayTableHead: null,
  m_gatewayTableHeadRow: null,
  m_gatewayTableAddressHeader: null,
  m_gatewayTableKeyHeader: null,
  m_gatewayTableIPHeader: null,
  m_gatewayTableStateHeader: null,
  m_gatewayTableDCStateHeader: null,
  m_gatewayTableFWStateHeader: null,
  m_gatewayTableActionHeader: null,
  m_gatewayTableBody: null,
  m_optionsButtonBar: null,
  m_addGatewayButton: null,
  m_applyButton: null,
  m_optionButtonClear: null,
  m_optionsFooter: null,
  m_allocationContainer: null,
  m_allocationHeadline: null,
  m_allocationTable: null,
  m_allocationTableHead: null,
  m_allocationTableBody: null,

  // The columns of the assignment: get is the method of BidcosRfPage.Device that returns the
  // text by which the column is sorted and filtered, filter the name of its filter
  ALLOCATION_COLUMNS: [
    { id: "NAME",    title: "thName",         get: "getName",         filter: "NameFilter" },
    { title: "thPicture" },
    { id: "ADDRESS", title: "thSerialNumber", get: "getAddress",      filter: "AddressFilter" },
    { id: "GATEWAY", title: null,             get: "getGatewayLabel", filter: "GatewayFilter" },
    { title: "thAction" }
  ],
  NameFilter: null,
  AddressFilter: null,
  GatewayFilter: null,
  m_sortId: "NAME",
  m_sortDescend: false,
  m_onSourceChangedHandler: null,
  m_onAddGatewayHandlerRF: null,
  m_onApplyHandler: null,
  m_onUpdateHandler: null,
  m_periodicalUpdater: null,
  m_defaultGateway: null,
  // changes with every edit of the gateway list and when the page is left: a pending
  // Apply of an older state is dropped
  m_configGeneration: 0,
  // the running correction of the assignments, see correctAssignments()
  m_correction: null,

  m_devices: [],


  create: function()
  {
    this.m_page = document.createElement("div");
    this.m_page.className = "bidcosrf_page";

    globalLGWTypeMap[globalLGWTypes.HMWLGW] = "HomeMatic RS485 Gateway";
    globalLGWTypeMap[globalLGWTypes.HMLGW2] = "HomeMatic RF-LAN Gateway";
    globalLGWTypeMap[globalLGWTypes.LANIF] = "HM Configuration Tool LAN";
        
    /* Event-Handler */
    this.m_onUpdateHandler = function() { BidcosRfPage.onUpdate(); };
    this.m_onSourceChangedHandler = function() { BidcosRfPage.onSourceChanged(); };
    this.m_onAddGatewayHandlerRF = function() { BidcosRfPage.onAddGateway(); };
    this.m_onApplyHandler = function() { BidcosRfPage.onApply(); };
    this.m_onFilterHandler = function() { BidcosRfPage.updateAllocationTable(); };
    
    /* Periodisches Update */
    this.m_periodicalUpdater = new PeriodicalExecuter(this.m_onUpdateHandler, this.UPDATE_INTERVALL);
    
    /* Allgmeine Einstellungen */
    this.m_optionsContainer = document.createElement("div");
    this.m_page.appendChild(this.m_optionsContainer);
    
    /* Überschrift */
    this.m_optionsHeadline = document.createElement("h1");
    //this.m_optionsHeadline.appendChild(document.createTextNode("Allgmeine Einstellungen"));
    this.m_optionsHeadline.appendChild(document.createTextNode(translateKey("dialogSettingsBidCosRFConfLblSettings")));    
    this.m_optionsContainer.appendChild(this.m_optionsHeadline);
    
    /* Formular zur Auswahl der Quelle */
    this.m_optionsForm = document.createElement("form");
    this.m_optionsContainer.appendChild(this.m_optionsForm);
    
    /* Container für BidCoS-RF Gateways */
    this.m_gatewayContainer = document.createElement("div");
    $(this.m_gatewayContainer).hide();
    this.m_optionsContainer.appendChild(this.m_gatewayContainer);
    
    /* Tabelle für BidCoS-RF Gateways */
    this.m_gatewayTable = document.createElement("table");
    this.m_gatewayTable.className = "bidcosrf_table";
    $(this.m_gatewayTable).writeAttribute("cellspacing", "0");
    this.m_gatewayContainer.appendChild(this.m_gatewayTable);
    
    /* Tabellenkopf (Tabelle für BidCoS-RF Gateways) */
    this.m_gatewayTableHead = document.createElement("thead");
    this.m_gatewayTable.appendChild(this.m_gatewayTableHead);
    
    /* Kopfzeile (Tabelle für BidCoS-RF Gateways) */
    this.m_gatewayTableHeadRow = document.createElement("tr");
    this.m_gatewayTableHead.appendChild(this.m_gatewayTableHeadRow);

    /* Spaltenüberschrift Name (Tabelle für BidCoS-RF Gateways */
    this.m_gatewayTableAddressHeader = document.createElement("th");
    this.m_gatewayTableAddressHeader.className = "bidcosrf_tableheader";
    this.m_gatewayTableAddressHeader.appendChild(document.createTextNode(translateKey("thName")));
    this.m_gatewayTableHeadRow.appendChild(this.m_gatewayTableAddressHeader);

    /* Spaltenüberschrift Seriennummer (Tabelle für BidCoS-RF Gateways */
    this.m_gatewayTableAddressHeader = document.createElement("th");
    this.m_gatewayTableAddressHeader.className = "bidcosrf_tableheader";
    //this.m_gatewayTableAddressHeader.appendChild(document.createTextNode("Seriennummer"));
    this.m_gatewayTableAddressHeader.appendChild(document.createTextNode("Gateway"));
    this.m_gatewayTableHeadRow.appendChild(this.m_gatewayTableAddressHeader);
    
    /* Spaltenüberschrift AES-Schlüssel (Tabelle für BidCoS-RF Gateways */
    this.m_gatewayTableKeyHeader = document.createElement("th");
    this.m_gatewayTableKeyHeader.className = "bidcosrf_tableheader";
    //this.m_gatewayTableKeyHeader.appendChild(document.createTextNode("Zugriffscode"));
    this.m_gatewayTableKeyHeader.appendChild(document.createTextNode(translateKey("dialogSettingsBidcosRFSecurityKey")));
    this.m_gatewayTableHeadRow.appendChild(this.m_gatewayTableKeyHeader);

    /* Spaltenüberschrift IP (Tabelle für BidCoS-RF Gateways */
    this.m_gatewayTableIPHeader = document.createElement("th");
    this.m_gatewayTableIPHeader.className = "bidcosrf_tableheader";
    //this.m_gatewayTableIPHeader.appendChild(document.createTextNode("IP-Adresse"));
    this.m_gatewayTableIPHeader.appendChild(document.createTextNode(translateKey("thIPAddress")));
    this.m_gatewayTableHeadRow.appendChild(this.m_gatewayTableIPHeader);

    /* Spaltenüberschrift Status (Tabelle für BidCoS-RF Gateways */
    this.m_gatewayTableStateHeader = document.createElement("th");
    this.m_gatewayTableStateHeader.className = "bidcosrf_tableheader";
    //this.m_gatewayTableStateHeader.appendChild(document.createTextNode("Status"));
    this.m_gatewayTableStateHeader.appendChild(document.createTextNode(translateKey("thState")));
    this.m_gatewayTableHeadRow.appendChild(this.m_gatewayTableStateHeader);

    /* Spaltenüberschrift DutyCycle Status (Tabelle für BidCoS-RF Gateways */
    this.m_gatewayTableDCStateHeader = document.createElement("th");
    this.m_gatewayTableDCStateHeader.className = "bidcosrf_tableheader";
    this.m_gatewayTableDCStateHeader.appendChild(document.createTextNode(translateKey("lblDutyCycle")));
    this.m_gatewayTableHeadRow.appendChild(this.m_gatewayTableDCStateHeader);

    /* Spaltenüberschrift Firmware Status (Tabelle für BidCoS-RF Gateways */
    this.m_gatewayTableFWStateHeader = document.createElement("th");
    this.m_gatewayTableFWStateHeader.className = "bidcosrf_tableheader";
    this.m_gatewayTableFWStateHeader.appendChild(document.createTextNode(translateKey("thFirmware")));
    this.m_gatewayTableHeadRow.appendChild(this.m_gatewayTableFWStateHeader);

    /* Spaltenüberschrift Verbunden (Tabelle für BidCoS-RF Gateways */
    this.m_gatewayTableActionHeader = document.createElement("th");
    this.m_gatewayTableActionHeader.className = "bidcosrf_tableheader";
    //this.m_gatewayTableActionHeader.appendChild(document.createTextNode("Aktion"));
    this.m_gatewayTableActionHeader.appendChild(document.createTextNode(translateKey("thAction")));
    this.m_gatewayTableHeadRow.appendChild(this.m_gatewayTableActionHeader);
    
    /* Tabellenkörper (Tabelle für BidCoS-RF Gateways) */
    this.m_gatewayTableBody = document.createElement("tbody");
    this.m_gatewayTable.appendChild(this.m_gatewayTableBody);
    
    /* Optionsmenü */
    this.m_optionsButtonBar = document.createElement("div");
    this.m_optionsContainer.appendChild(this.m_optionsButtonBar);
    
    /* Button zum Übernehmen der Einstellungen */
    this.m_applyButton = document.createElement("div");
    //this.m_applyButton.appendChild(document.createTextNode("Übernehmen"));
    this.m_applyButton.appendChild(document.createTextNode(translateKey("dialogSettingsBidCosRFConfBtnSave")));
    Event.observe($(this.m_applyButton), "click", this.m_onApplyHandler);
    this.m_applyButton.className = "StdButton bidcosrf_optionbutton";
    this.m_optionsButtonBar.appendChild(this.m_applyButton);
    
    /* Button zum Hinzufügen von RF Gateways */
    this.m_addGatewayButton = document.createElement("div");
    $(this.m_addGatewayButton).hide();
    //this.m_addGatewayButton.appendChild(document.createTextNode("Hinzufügen"));
    this.m_addGatewayButton.appendChild(document.createTextNode(translateKey("dialogSettingsBidCosRFConfBtnAdd")));
    Event.observe($(this.m_addGatewayButton), "click", this.m_onAddGatewayHandlerRF);
    this.m_addGatewayButton.className = "StdButton bidcosrf_optionbutton";
    this.m_optionsButtonBar.appendChild(this.m_addGatewayButton);  

    /* float-Bereich löschen */
    this.m_optionButtonClear = document.createElement("div");
    this.m_optionButtonClear.className = "bidcosrf_clear";
    this.m_optionsButtonBar.appendChild(this.m_optionButtonClear);
    
    /* Footer für allgemeine Einstellungen*/
    this.m_optionsFooter = document.createElement("div");
    this.m_optionsFooter.className = "bidcosrf_footer";
    this.m_optionsContainer.appendChild(this.m_optionsFooter);
    
    /* Gateway-Zuordnung */  
    this.m_allocationContainer = document.createElement("div");
    this.m_page.appendChild(this.m_allocationContainer);
    
    /* Überschrift für Gateway-Zuordnung */
    this.m_allocationHeadline = document.createElement("h1");
    //this.m_allocationHeadline.appendChild(document.createTextNode("Interface-Zuordnung"));
    this.m_allocationHeadline.appendChild(document.createTextNode(translateKey("dialogSettingsBidCosRFConfIfaceAssignment")));
    this.m_allocationContainer.appendChild(this.m_allocationHeadline);

    /* Hint for assignments to gateways that no longer exist */
    this.m_onCorrectAssignmentsHandler = function() { BidcosRfPage.onCorrectAssignments(); };
    this.m_unresolvedHint = document.createElement("div");
    this.m_unresolvedHint.className = "bidcosrf_assignment_hint";
    this.m_unresolvedHint.style.display = "none";
    this.m_unresolvedHintText = document.createElement("span");
    this.m_unresolvedHint.appendChild(this.m_unresolvedHintText);
    this.m_unresolvedButton = document.createElement("div");
    this.m_unresolvedButton.className = "StdButton bidcosrf_hintbutton";
    this.m_unresolvedButton.appendChild(document.createTextNode(translateKey("bidcosUnresolvedAssignmentsBtn")));
    Event.observe($(this.m_unresolvedButton), "click", this.m_onCorrectAssignmentsHandler);
    this.m_unresolvedHint.appendChild(this.m_unresolvedButton);
    this.m_allocationContainer.appendChild(this.m_unresolvedHint);
    
    /* Tabelle für Gateway-Zuordnung */
    this.m_allocationTable = document.createElement("table");
    this.m_allocationTable.className = "bidcosrf_table StickyHeader";
    this.m_allocationTable.id = "BidcosRfAllocationTable";
    $(this.m_allocationTable).writeAttribute("cellspacing", "0");
    this.m_allocationContainer.appendChild(this.m_allocationTable);
    
    /* Tabellenkopf (Tabelle für Gateway-Zuordnung) */
    this.m_allocationTableHead = document.createElement("thead");
    this.m_allocationTable.appendChild(this.m_allocationTableHead);
    
    /* Tabellenkörper (Tabelle für Gateway-Zuordnung) */
    this.m_allocationTableBody = document.createElement("tbody");
    this.m_allocationTable.appendChild(this.m_allocationTableBody);

    /* Sortierung und Filter (Tabelle für Gateway-Zuordnung) */
    this.m_sortId = "NAME";
    this.m_sortDescend = false;
    this.ALLOCATION_COLUMNS.forEach(function(column) {
      if (column.filter) {
        this[column.filter] = new StringFilter("BidcosRfPage." + column.filter, this.m_onFilterHandler);
      }
    }, this);

    this.m_gatewayContainer.show();
    this.m_addGatewayButton.show();
    
  },

  destroy: function()
  {
    var i, len;
    
    this.m_configGeneration++;
    // the devices of a running correction are no longer up to date
    this.m_correction = null;

    /* Periodisches Update deaktivieren */
    this.m_periodicalUpdater.stop();
    
    /* Ereignis-Handler  abmelden */
    //Event.stopObserving($(this.m_antennaRadioButton), "click", this.m_sourceChangedHandler);
    //Event.stopObserving($(this.m_hmcfgRadioButton), "click", this.m_sourceChangedHandler);
    Event.stopObserving($(this.m_applyButton), "click", this.m_onApplyHandler);
    Event.stopObserving($(this.m_addGatewayButton), "click", this.m_onAddGatewayHandlerRF);
    Event.stopObserving($(this.m_unresolvedButton), "click", this.m_onCorrectAssignmentsHandler);
    
    /* Gateways entfernen */
    for (i = 0, len = this.m_gateways.length; i < len; i++)
    {
      var gateway = this.m_gateways[i];
      gateway.destroy();
    }
    this.m_gateways = [];
    
    /* Geräte entfernen */
    for (i = 0, len = this.m_devices.length; i < len; i++)
    {
      var device = this.m_devices[i];
      device.destroy();
    }
    this.m_devices = [];
  },

  enter: function()
  {


    MainMenu.select("MAINMENU_OPTIONS");

    var PATH_HTML= "" +
      "<span onclick='WebUI.enter(SystemConfigPage);'>"+translateKey("menuSettingsPage")+"</span>" +
      " &gt; " +
      "<span onclick='WebUI.enter(SystemControlPage);'>"+translateKey("submenuSysControl")+"</span>" +
      " &gt; " +
      translateKey("dialogSettingsBidCosRFConfPath"),

    FOOTER_HTML= "" +
      "<table border='0' cellspacing='8'>" +
        "<tr>" +
          "<td style='text-align:center;vertical-align=middle;' ><div class='FooterButton' onclick='WebUI.goBack();'>"+translateKey("footerBtnPageBack")+"</div></td>" +
          "<td style='text-align:center;vertical-align:middle;' ><div class='FooterButton CLASS04312' onclick='BidcosRfPage.resetFilters();'>"+translateKey("footerBtnResetFilter")+"</div></td>" +
        "</tr>" +
      "</table>";

    setPath(PATH_HTML);
    setFooter(FOOTER_HTML);
    InterfaceMonitor.stop();
    
    this.create();
    this.loadGateways();
    this.loadDevices();
    // the gateway states and the interfaces rfd uses, without waiting for the periodical update
    this.onUpdate();
        
    WebUI.setContent(this.m_page);
    // (its texts are translated in the document)
    this.updateAllocationHead();
  },
  
  leave: function()
  {
    this.destroy();
    InterfaceMonitor.start();
  },
  
  onSourceChanged: function()
  {
 /*   if (this.m_hmcfgRadioButton.checked)
    {
      $(this.m_gatewayContainer).show();
      $(this.m_addGatewayButton).show();
    }
    else
    {
      $(this.m_gatewayContainer).hide();
      $(this.m_addGatewayButton).hide();
    }*/
  },
  
  onAddGateway: function()
  {
  
  	 var wiredGWExists = false;    
     for (var i = 0, len = this.m_gateways.length; i < len; i++)
     {
      var gateway = this.m_gateways[i];
      if( globalGWClasses.Wired == gateway.getGatewayClass()) {
      	wiredGWExists = true;
      	break;
	  }
    }
    new BidcosRfPage.AddGatewayDialog(wiredGWExists)
      .setAction(this.onGatewayAdded, this);
  },
  
  onGatewayAdded: function(dialog)
  {
    var gateway = new BidcosRfPage.Gateway()
      .setGatewayClass(dialog.getGatewayClass())
      .setType(dialog.getType())
      .setUserName(dialog.getUserName())
      .setAddress(dialog.getSerial())
      .setKey(dialog.getKey())
      .setIP(dialog.getIp())
      .setState(translateKey("lanGatewayLblNotActive"));
      
    this.m_gatewayTableBody.appendChild(gateway.getElement());
    this.m_gateways.push(gateway);
    this.m_configGeneration++;
  },
  
  
  onApply: function()
  {
    var changes = [];
    var gateways = this.getGateways();
    var configured = {};
    for (var i = 0; i < gateways.length; i++) {
      if (gateways[i].getGatewayClass() === "RF") {
        configured[gateways[i].getAddress()] = true;
      }
    }

    for (var i = 0; i < gateways.length; i++) {
      var gateway = gateways[i];
      var previous = gateway.m_savedAddress;
      if (gateway.getGatewayClass() === "RF" && previous &&
          previous !== gateway.getAddress() && !configured[previous] &&
          !this.m_savedRfSerials[gateway.getAddress()]) {
        changes.push({ gateway: gateway, previous: previous, count: 0 });
      }
    }

    if (changes.length === 0) {
      this.saveConfiguration([]);
      return;
    }

    var that = this;
    var generation = this.m_configGeneration;
    homematic("Interface.listDevices", { "interface": "BidCos-RF" }, function(devices) {
      // the page was left or the gateways were edited meanwhile: Apply again decides anew
      if (generation !== that.m_configGeneration) { return; }
      if (!Array.isArray(devices)) {
        MessageBox.show(translateKey("dialogInfo"), translateKey("bidcosGatewayMigrationReadError"));
        return;
      }
      for (var i = 0; i < changes.length; i++) {
        var change = changes[i];
        var sources = [change.previous].concat(change.gateway.m_migrationSources || []);
        for (var j = 0; j < devices.length; j++) {
          var device = devices[j];
          if (typeof device.address === "string" && device.address.indexOf(":") === -1 &&
              sources.indexOf(device["interface"]) !== -1 && !configured[device["interface"]]) {
            change.count++;
          }
        }
      }
      var migrations = changes.filter(function(change) { return change.count > 0; });
      if (migrations.length === 0) {
        that.saveConfiguration([]);
        return;
      }

      new BidcosRfPage.GatewayMigrationDialog(migrations, function(migrate) {
        if (generation !== that.m_configGeneration) { return; }
        that.saveConfiguration(migrate ? migrations : []);
      });
    });
  },

  saveConfiguration: function(migrations)
  {
    var gatewaysRF = [];
    var gatewaysWired = [];
    var serialChanged = false;

/*    var useInternalAntenna = this.m_antennaRadioButton.checked;
    if (this.ss.length == 0) 
    {
      useInternalAntenna = true;
    }
  */  
    
    /* RF-Gateways */
    for (var i = 0, len = this.m_gateways.length; i < len; i++)
    {
      var gateway = this.m_gateways[i];
      if( globalGWClasses.RF == gateway.getGatewayClass()) {
        if (gateway.m_savedAddress && gateway.m_savedAddress !== gateway.getAddress()) {
          serialChanged = true;
        }
        var migrateFrom = "";
        for (var j = 0; j < migrations.length; j++) {
          if (migrations[j].gateway === gateway) {
            migrateFrom = migrations[j].previous;
            break;
          }
        }
		  gatewaysRF.push({
		    type         : gateway.getType(),
        userName     : gateway.getUserName(),
		    serialNumber : gateway.getAddress(),
        migrateFrom  : migrateFrom,
		    encryptionKey: gateway.getKey(),
		    ipAddress    : gateway.getIP()
		  });
	  }
	  else { //gatewayClass is: Wired
		  gatewaysWired.push({
		    type         : gateway.getType(),
        userName     : gateway.getUserName(),
		    serialNumber : gateway.getAddress(),
		    encryptionKey: gateway.getKey(),
		    ipAddress    : gateway.getIP()
		  });	  	
	  }
    }
    
    if (homematic("BidCoS_RF.setConfigurationRF", {
      "interfaces": gatewaysRF
    }) !== true) {
      MessageBox.show(translateKey("dialogInfo"), translateKey("bidcosGatewayMigrationSaveError"));
      return;
    }
    
    homematic("BidCoS_Wired.setConfigurationWired", {
      "interfaces": gatewaysWired
    });

    // show the saved gateway names in the device list
    DeviceList.refreshBidCosGateways();
  
    
 //   if (/*(useInternalAntenna == false) &&*/ (homematic("BidCoS_RF.isKeySet", null))) //TODO Check if this is okay
 //   {
 //     new BidcosRfPage.OptionsDialog();
 //   }
 //   else
 //   {
      //MessageBox.show("Info", "Die Konfiguration wurde an die HomeMatic Zentrale übertragen.\nDie Änderungen werden mit dem nächsten Start der HomeMatic Zentrale wirksam.");
    var message = serialChanged ? "bidcosGatewaySerialRestartRequired" : "dialogSettingsBidcosRFSaveConfigSucceed";
    MessageBox.show(translateKey("dialogInfo"), translateKey(message));
    WebUI.enter(BidcosRfPage);
 //   }
  },
  
  // Text for the connection state of a LAN gateway (Interface.getLGWConnectionStatus)
  getLGWConnectionText: function(connstat)
  {
    if (connstat == "NO_ERROR") {
      return translateKey("lanGatewayLblConnected");
    }
    if (connstat == "WRONG_KEY") {
      return translateKey("errorWrongPassword");
    }
    return translateKey("lanGatewayLblNotConnected");
  },
  
  onUpdate: function()
  { 
    var that = this;
    //Sort gateways into own arrays to avoid interferences when doing more than one homematic() calls.
    var rfGateways = new Array();
    var wiredGateways = new Array();
    
    for(var i = 0, len = that.m_gateways.length; i < len; i++) 
    {
    	if(that.m_gateways[i].getGatewayClass() == globalGWClasses.Wired) {
    		wiredGateways.push(that.m_gateways[i]);
    	}
    	else {
    		rfGateways.push(that.m_gateways[i]);
    	}
    }
    /* RF-Gateways */
    homematic("Interface.listBidcosInterfaces", {"interface": "BidCos-RF"}, function(gatewayStatus) {
      if (gatewayStatus)
      {
        // rfd answers: the assignments may not have been read before, see reloadAssignments()
        DeviceList.retryBidCosRefreshes();
        for (var i = 0, len = rfGateways.length; i < len; i++)
        {
   	      if(globalLGWTypes.HMLGW2 == rfGateways[i].getType()) {//NEW RF Gateway
   	        // Keep the gateway of this request, the loop variable is stale in the callback
   	        (function(lgw) {
		      homematic("Interface.getLGWConnectionStatus", {"interface" : "BidCos-RF", "serial" : lgw.getAddress()}, function(lgwStatus) {
		        var textB = translateKey("lanGatewayLblNotActive");
		        lgw.setDCState("");
		        lgw.setFWState("");
		        if (lgwStatus && lgwStatus.serial == lgw.getAddress())
		        {
		          // Duty cycle and firmware are only valid while the gateway is connected
		          for (var loop = 0; lgwStatus.connstat == "NO_ERROR" && loop < gatewayStatus.length; loop++) {
		            if (lgwStatus.serial == gatewayStatus[loop].address) {
		              var dutyCycle = gatewayStatus[loop].dutyCycle;
		              var textDC = (dutyCycle == null || dutyCycle === "") ? "" : dutyCycle + "%";
		              lgw.setDCState(textDC);

		              var textFW = (gatewayStatus[loop].fwVersion == null) ? "" : String(gatewayStatus[loop].fwVersion);
		              lgw.setFWState(textFW);
		            }
		          }
		          textB = BidcosRfPage.getLGWConnectionText(lgwStatus.connstat);
		        }
		        lgw.setState(textB);
		      });
   	        })(rfGateways[i]);
   	      }
		  else //all other rf gateways
		  {
			  var text = "";
	   	      var status = rfGateways[i].determineState(gatewayStatus);
	   	      var cfglan = rfGateways[i].getAddress(gatewayStatus);

	   	      rfGateways[i].setDCState("");
	   	      rfGateways[i].setFWState("");

	   	      for (var loop = 0; loop < gatewayStatus.length; loop++) {
	   	      	var gatewaysn = gatewayStatus[loop].address;

	   	      	if (cfglan == gatewaysn) {
	   	      		var dutyCycle = gatewayStatus[loop].dutyCycle;
	   	      		var textDC = (dutyCycle == null || dutyCycle === "") ? "" : dutyCycle + "%";
	   	      		rfGateways[i].setDCState(textDC);

	   	      		// HM-CFG-LAN reports its firmware 0.965 as "965"
	   	      		var fwVersion = String(gatewayStatus[loop].fwVersion || "");
	   	      		var textFW = fwVersion;
	   	      		if (/^[0-9]+$/.test(fwVersion)) {
	   	      			textFW = "0." + fwVersion;
	   	      			if (parseInt(fwVersion, 10) < 965) {
	   	      				textFW += " (Update: 0.965)";
	   	      			}
	   	      		}
	   	      		rfGateways[i].setFWState(textFW);
	   	      	}
	   	  	  }

		      if (status)
		      {
		        text = (status.isConnected) ? translateKey("lanGatewayLblConnected") : translateKey("lanGatewayLblNotConnected");
		        if (status.isDefault) { text += " " + translateKey("lanGatewayLblStandard"); }
		      }
		      else
		      {
		        //text = "inaktiv";
		        text = translateKey("lanGatewayLblNotActive");
		      }
		      rfGateways[i].setState(text);
		  }
        }
        
        // Remember the default gateway and the interfaces rfd uses
        that.setKnownInterfaces(gatewayStatus);
      }
    });
    /* Wired Gateways */
    for(var k = 0, length = wiredGateways.length; k < length ; k++)
    {
      // Keep the gateway of this request, the loop variable is stale in the callback
      (function(lgw) {
		homematic("Interface.getLGWConnectionStatus", {"interface" : "BidCos-Wired", "serial" : lgw.getAddress()}, function(lgwStatus) {
		  var textB = translateKey("lanGatewayLblNotActive");
		  if (lgwStatus && lgwStatus.serial == lgw.getAddress())
		  {
		    textB = BidcosRfPage.getLGWConnectionText(lgwStatus.connstat);
		  }
		  lgw.setState(textB);
		});
      })(wiredGateways[k]);
    }
  },
  
  loadGateways: function()
  {
    var i, len;
    this.m_gateways = [];
    
    // Keep saved serials even after a gateway is removed from the editor.
    this.m_savedRfSerials = Object.create(null);
    // Interfaces rfd uses (Interface.listBidcosInterfaces), unknown until onUpdate() got them
    this.m_knownInterfaces = null;
    this.m_knownInterfacesKey = null;
    //HomeMatic RF Gateways
    var response = homematic("BidCoS_RF.getConfigurationRF");
    if (response)
    {
 //     this.m_antennaRadioButton.checked = response.useInternalAntenna;
 //     this.m_hmcfgRadioButton.checked = !response.useInternalAntenna;
      this.onSourceChanged();
      
      for (i = 0, len = response.interfaces.length; i < len; i++)
      {
        var gateway = response.interfaces[i];
        var entry = new BidcosRfPage.Gateway()
          .setGatewayClass("RF")
          .setType(gateway.type)
          .setUserName(gateway.userName)
          .setAddress(gateway.serialNumber)
          .setKey(gateway.encryptionKey)
          .setIP(gateway.ipAddress);
        entry.m_savedAddress = gateway.serialNumber;
        this.m_savedRfSerials[gateway.serialNumber] = true;
        entry.m_migrationSources = (gateway.migrationSources || "").split(" ").filter(function(source) { return source !== ""; });
        this.m_gateways.push(entry);
      }
    
    }
    
   //HomeMatic Wired Gateways
	response = homematic("BidCoS_Wired.getConfigurationWired");
	if(response)
	{
      for (i = 0, len = response.interfaces.length; i < len; i++)
      {
        var gateway = response.interfaces[i];
        this.m_gateways.push(new BidcosRfPage.Gateway()
          .setGatewayClass(globalGWClasses.Wired)
          .setType(gateway.type)
          .setUserName(gateway.userName)
          .setAddress(gateway.serialNumber)
          .setKey(gateway.encryptionKey)
          .setIP(gateway.ipAddress));
      }
	}

	//Add all gateways to table
    for (i = 0, len = this.m_gateways.length; i < len; i++)
    {
      var gateway = this.m_gateways[i];
      this.m_gatewayTableBody.appendChild(gateway.getElement());
    }
      
  },
  
  removeGateway: function(gateway)
  {
    gateway.destroy();
    this.m_gateways = this.m_gateways.without(gateway);
    this.m_configGeneration++;
  },
  
  loadDevices: function()
  {
    var i, len, device;
    this.m_devices = [];
    
    var devices = DeviceList.listDevices().ex_sortBy("name");
    
    for (i = 0, len = devices.length; i < len; i++)
    {
      device = devices[i];
      if (device.interfaceName == "BidCos-RF")
      {
        this.m_devices.push(new BidcosRfPage.Device()
          .setName(device.name)
          .setImageHtml(device.getThumbnailHTML())
          .setAddress(device.address)
          );
      }
    }
    
    this.updateAllocationRows();

    this.reloadAssignments();
  },

  // Writes the head of the assignment: the titles, which sort the table, and the filters
  updateAllocationHead: function()
  {
    var titles = "";
    var filters = "";
    this.ALLOCATION_COLUMNS.forEach(function(column) {
      var title = column.title ? translateKey(column.title) : "Gateway";
      if (column.id) {
        var isActive = (column.id === this.m_sortId);
        titles += "<th class='bidcosrf_tableheader clickable" + (isActive ? " bidcosrf_tableheader_active" : "") + "'" +
          " onclick='BidcosRfPage.sortBy(\"" + column.id + "\");'>" + title +
          (isActive ? "&#160;<img src='/ise/img/arrow_" + (this.m_sortDescend ? "down" : "up") + ".gif' />" : "") + "</th>";
        filters += this[column.filter].getHTML();
      } else {
        titles += "<th class='bidcosrf_tableheader'>" + title + "</th>";
        filters += "<th class='Filter'>&nbsp;</th>";
      }
    }, this);
    this.m_allocationTableHead.innerHTML = "<tr>" + titles + "</tr><tr>" + filters + "</tr>";
    translateJSTemplate("#BidcosRfAllocationTable > thead");
  },

  // Sorts the devices of the assignment and shows those that match all filters
  updateAllocationRows: function()
  {
    var column = this.ALLOCATION_COLUMNS.find(function(column) { return column.id === this.m_sortId; }, this);
    // (m_devices is sorted by name: devices with the same gateway stay in this order)
    var devices = this.m_devices.slice().ex_sortByProperty(column.get, this.m_sortDescend);
    devices.forEach(function(device, index) {
      var element = device.getElement();
      var isShown = this.ALLOCATION_COLUMNS.every(function(column) {
        return !column.filter || this[column.filter].match(device[column.get]());
      }, this);
      element.style.display = isShown ? "" : "none";
      // moved only if its position changed
      var current = this.m_allocationTableBody.rows[index] || null;
      if (current !== element) { this.m_allocationTableBody.insertBefore(element, current); }
    }, this);
  },

  updateAllocationTable: function()
  {
    this.updateAllocationHead();
    this.updateAllocationRows();
  },

  sortBy: function(sortId)
  {
    this.m_sortDescend = (this.m_sortId === sortId) ? !this.m_sortDescend : false;
    this.m_sortId = sortId;
    this.updateAllocationTable();
  },

  resetFilters: function()
  {
    this.ALLOCATION_COLUMNS.forEach(function(column) { if (column.filter) { this[column.filter].reset(); } }, this);
    this.updateAllocationTable();
  },

  // Called when gateways of devices changed. The head stays as it is, a filter may be open.
  onAssignmentsChanged: function()
  {
    this.updateAllocationRows();
    this.updateUnresolvedHint();
  },
  
  // Takes the interfaces rfd reports and updates the gateway column if they changed
  setKnownInterfaces: function(gatewayStatus)
  {
    var known = [];
    var defaultAddress = null;
    for (var i = 0, len = gatewayStatus.length; i < len; i++) {
      var address = gatewayStatus[i].address;
      if (typeof address !== "string" || address === "") { continue; }
      known.push(address);
      if (gatewayStatus[i].isDefault) { defaultAddress = address; }
    }
    var key = known.slice().sort().join(" ") + "|" + defaultAddress;
    if (key === this.m_knownInterfacesKey) { return; }
    this.m_knownInterfacesKey = key;
    this.m_knownInterfaces = known;
    if (defaultAddress && (!this.m_defaultGateway || this.m_defaultGateway.getAddress() !== defaultAddress)) {
      this.m_defaultGateway = new BidcosRfPage.Gateway().setAddress(defaultAddress);
    }
    this.refreshAssignments();
  },

  refreshAssignments: function()
  {
    for (var i = 0, len = this.m_devices.length; i < len; i++) {
      var device = this.m_devices[i];
      if (device.getGatewayAddress() != null) { device.setGateway(device.getGatewayAddress()); }
    }
    this.onAssignmentsChanged();
  },

  /**
   * Describes the assignment of a device to the interface with the given serial number:
   * state "standard", "gateway", "pending" (an approved serial change takes it over at the
   * next start of rfd) or "missing" (rfd does not know the serial and uses its default interface).
   **/
  resolveAssignment: function(address)
  {
    if (address == null || address === "") { return { state: "none", label: "" }; }
    var defaultGateway = this.getDefaultGateway();
    if (defaultGateway && address === defaultGateway.getAddress()) {
      return { state: "standard", label: translateKey("lanGatewayLblStandard") };
    }
    var gateways = this.getGateways();
    var known = this.m_knownInterfaces;
    var i, gateway;
    for (i = 0; i < gateways.length; i++) {
      gateway = gateways[i];
      if (gateway.getGatewayClass() === globalGWClasses.RF && address === gateway.getAddress()) {
        return { state: "gateway", label: gateway.getUserName() || address };
      }
    }
    if (!known) { return { state: "gateway", label: address }; }
    // Until rfd restarts it still uses the old serial and does not know the new one. Once it
    // no longer uses the old serial either (e.g. the new gateway could not be set up), the
    // assignment is missing and can be corrected.
    for (i = 0; i < gateways.length; i++) {
      gateway = gateways[i];
      if (gateway.getGatewayClass() === globalGWClasses.RF && gateway.m_savedAddress &&
          known.indexOf(address) !== -1 && known.indexOf(gateway.m_savedAddress) === -1 &&
          (gateway.m_migrationSources || []).indexOf(address) !== -1) {
        return {
          state: "pending",
          label: (gateway.getUserName() || gateway.m_savedAddress) + " (" + translateKey("bidcosGatewayMigrationPending") + ")"
        };
      }
    }
    if (known.indexOf(address) !== -1) { return { state: "gateway", label: address }; }
    return { state: "missing", label: BidcosRfPage.missingGatewayLabel(address) };
  },

  // Reads the assignments from rfd, when the page is opened and e.g. after a request without an answer, and
  // shows them. Always with the device list, which ignores an answer that is older than one already shown.
  reloadAssignments: function()
  {
    var that = this;
    DeviceList.refreshBidCosGateways(function(devices) {
      // the rows of the page as it is now, it may have been opened again meanwhile
      for (var i = 0, len = that.m_devices.length; i < len; i++) {
        that.m_devices[i].setGatewayFromDeviceList(devices);
      }
      that.onAssignmentsChanged();
    });
  },

  // Devices whose gateway rfd does not know, grouped by that serial number
  getUnresolvedGroups: function()
  {
    var groups = [];
    var bySerial = {};
    for (var i = 0, len = this.m_devices.length; i < len; i++) {
      var device = this.m_devices[i];
      if (device.getAssignmentState() !== "missing") { continue; }
      var address = device.getGatewayAddress();
      if (!bySerial[address]) {
        bySerial[address] = { address: address, devices: [] };
        groups.push(bySerial[address]);
      }
      bySerial[address].devices.push(device);
    }
    groups.sort(function(a, b) { return a.address < b.address ? -1 : (a.address > b.address ? 1 : 0); });
    return groups;
  },

  // Interfaces rfd uses now, which devices can be assigned to without a restart
  getAssignmentTargets: function()
  {
    var targets = [];
    var known = this.m_knownInterfaces || [];
    var defaultGateway = this.getDefaultGateway();
    var defaultAddress = defaultGateway ? defaultGateway.getAddress() : null;
    if (defaultAddress && known.indexOf(defaultAddress) !== -1) {
      targets.push({
        address: defaultAddress,
        name: translateKey("dialogSettingsBidcosRFIFaceAssignmentLblStandard"),
        displayName: "BidCos-RF"
      });
    }
    var gateways = this.getGateways();
    for (var i = 0; i < known.length; i++) {
      var address = known[i];
      if (address === defaultAddress) { continue; }
      var name = "";
      for (var j = 0; j < gateways.length; j++) {
        if (gateways[j].getGatewayClass() === globalGWClasses.RF && gateways[j].m_savedAddress === address) {
          name = gateways[j].getUserName();
          break;
        }
      }
      targets.push({ address: address, name: name || address, displayName: name || address });
    }
    return targets;
  },

  updateUnresolvedHint: function()
  {
    if (!this.m_unresolvedHint) { return; }
    var count = 0;
    var groups = this.getUnresolvedGroups();
    for (var i = 0; i < groups.length; i++) { count += groups[i].devices.length; }
    // while a correction is running a second one could assign the same device
    if (count === 0 || this.m_correction) {
      this.m_unresolvedHint.style.display = "none";
      return;
    }
    this.m_unresolvedHintText.textContent = translateKey("bidcosUnresolvedAssignmentsHint") + " " + count;
    this.m_unresolvedHint.style.display = "";
  },

  onCorrectAssignments: function()
  {
    if (this.m_correction) { return; }
    var groups = this.getUnresolvedGroups();
    var targets = this.getAssignmentTargets();
    if (groups.length === 0 || targets.length === 0) { return; }
    var that = this;
    new BidcosRfPage.UnresolvedAssignmentDialog(groups, targets, function(choices) {
      that.correctAssignments(choices);
    });
  },

  // Assigns the devices of each chosen group to its target, one request after the other.
  // It ends when the page is left: the hint shows the remaining devices the next time.
  correctAssignments: function(choices)
  {
    var queue = [];
    for (var i = 0; i < choices.length; i++) {
      for (var j = 0; j < choices[i].group.devices.length; j++) {
        queue.push({ device: choices[i].group.devices[j], source: choices[i].group.address, target: choices[i].target });
      }
    }
    var failed = [];
    var that = this;
    var correction = {};
    var next = function() {
      if (queue.length === 0) {
        that.m_correction = null;
        that.onAssignmentsChanged();
        if (failed.length > 0) {
          // rfd may have saved an assignment although its answer was lost
          that.reloadAssignments();
          MessageBox.show(translateKey("dialogInfo"), translateKey("bidcosUnresolvedAssignmentsFailed") + " " + failed.join(", "));
        }
        return;
      }
      var job = queue.shift();
      // the device was assigned otherwise meanwhile, e.g. with its own editor
      if (job.device.getGatewayAddress() !== job.source) { next(); return; }
      var roaming = (job.device.getRoaming() === true);
      homematic("Interface.setBidcosInterface", {
        "interface": "BidCos-RF",
        "deviceId": job.device.getAddress(),
        "interfaceId": job.target.address,
        "roaming": roaming
      }, function(result) {
        if (that.m_correction !== correction) {
          // the page was left, the device may have got a newer assignment since: ask rfd for it. Also after
          // an error, rfd may have saved the assignment nevertheless
          that.reloadAssignments();
          return;
        }
        if (result === true) {
          if (job.device.getGatewayAddress() === job.source && (job.device.getRoaming() === true) === roaming) {
            job.device.setGateway(job.target.address);
            DeviceList.updateInterfaceDisplayName(job.device.getAddress(), job.target.displayName, job.target.address, roaming);
          } else {
            // its own editor saved another assignment while this request was running: only rfd knows the last one
            that.reloadAssignments();
          }
        } else {
          failed.push(String(job.device.getName()).escapeHTML());
        }
        next();
      });
    };
    this.m_correction = correction;
    this.updateUnresolvedHint();
    next();
  },

  getGateways: function()
  {
    return this.m_gateways;
  },
  
  getDefaultGateway: function()
  {
    return this.m_defaultGateway;
  }
};

/**
 * @fn normalizeGatewaySerial
 * @brief Entfernt Leerzeichen, Zeilenumbrueche und Bindestriche (z.B. beim Kopieren vom Etikett)
 *        aus der Seriennummer eines LAN Gateways und wandelt sie in Grossbuchstaben um
 * @param serial Seriennummer aus dem Dialog
 * @return die bereinigte Seriennummer
 **/
BidcosRfPage.normalizeGatewaySerial = function(serial)
{
  return ((typeof serial == "string") ? serial : "").replace(/[\s-]/g, "").toUpperCase();
};

/**
 * @fn checkGatewaySerial
 * @brief Prueft die Seriennummer eines LAN Gateways und zeigt bei ungueltiger Eingabe einen Hinweis an
 * @param serial Seriennummer aus dem Dialog
 * @return true, wenn die Seriennummer gueltig ist
 **/
BidcosRfPage.checkGatewaySerial = function(serial)
{
  var value = BidcosRfPage.normalizeGatewaySerial(serial);
  if (globalLGWSerialPattern.test(value)) { return true; }

  var errorKey = "dialogSettingsBidCosRFSerialErrorLength";
  if (globalHmIPSerialPattern.test(value)) {
    errorKey = "dialogSettingsBidCosRFSerialErrorHmIP";
  }
  MessageBox.show(translateKey("dialogSettingsBidCosRFSerialErrorTitle"), translateKey(errorKey), null, 400, 120);
  return false;
};

BidcosRfPage.Gateway = function()
{
  this.create();
};

BidcosRfPage.Gateway.prototype =
{
  m_element: null,
  m_type: null,
  m_address: null,
  m_key: null,
  m_ip: null,
  m_userNameLabel: null,
  m_addressLabel: null,
  m_keyLabel: null,
  m_ipLabel: null,
  m_stateLabel: null,
  m_stateDCLabel: null,
  m_stateFWLabel: null,
  m_actionCell: null,
  m_deleteButton: null,
  m_onDeleteHandler: null,
  m_editButton: null,
  m_onEditHandler: null,
  m_changeKeyButton : null,
  m_onChangeKeyHandler : null,
  
  create: function()
  {
    /* Event-Handler */
    var that = this;
    this.m_onDeleteHandler = function() { that.onDelete(); };
    this.m_onEditHandler = function() { that.onEdit(); };
    this.m_onChangeKeyHandler = function() { that.onChangeKey(); };
    
    /* Tabellenzeile */
    this.m_element = document.createElement("tr");
    
    /** Gateway-Klasse (RF oder Wired)*/
    this.m_gatewayClass = "";
    
    /** Gateway-Typ (Lan Interface / HMWLGW) */
    this.m_type = "";

    /* userName */
    this.m_userName = "";
    this.m_userNameLabel = document.createElement("td");
    this.m_userNameLabel.className = "bidcosrf_tablecell";
    this.m_element.appendChild(this.m_userNameLabel);

    /* Seriennummer */
    this.m_address = "";
    this.m_addressLabel = document.createElement("td");
    this.m_addressLabel.className = "bidcosrf_tablecell";
    this.m_element.appendChild(this.m_addressLabel);
    
    /* Zugriffscode */
    this.m_keyLabel = document.createElement("td");
    this.m_keyLabel.className = "bidcosrf_tablecell";
    this.m_element.appendChild(this.m_keyLabel);
    
    /* IP-Addresse */
    this.m_ipLabel = document.createElement("td");
    this.m_ipLabel.className = "bidcosrf_tablecell";
    this.m_element.appendChild(this.m_ipLabel);
    
    /* Status */
    this.m_stateLabel = document.createElement("td");
    this.m_stateLabel.className = "bidcosrf_tablecell";
    this.m_element.appendChild(this.m_stateLabel);
    
    /* DutyCycle Status */
    this.m_stateDCLabel = document.createElement("td");
    this.m_stateDCLabel.className = "bidcosrf_tablecell";
    this.m_element.appendChild(this.m_stateDCLabel);
    
    /* Firmware Status */
    this.m_stateFWLabel = document.createElement("td");
    this.m_stateFWLabel.className = "bidcosrf_tablecell";
    this.m_element.appendChild(this.m_stateFWLabel);

    /* Aktion */
    this.m_actionCell = document.createElement("td");
    this.m_actionCell.className = "bidcosrf_actioncell";
    this.m_element.appendChild(this.m_actionCell);
    
    /* Löschen-Button */
    this.m_deleteButton = document.createElement("div");
    this.m_deleteButton.className = "StdButton";//"bidcosrf_button";
    //this.m_deleteButton.appendChild(document.createTextNode("Löschen"));
    this.m_deleteButton.appendChild(document.createTextNode(translateKey("btnRemove")));
    Event.observe($(this.m_deleteButton), "click", this.m_onDeleteHandler);
      Element.setStyle(this.m_deleteButton, {
      margin : "1px"
    });
    this.m_actionCell.appendChild(this.m_deleteButton);
    
    /* Edit-Button */
    this.m_editButton = document.createElement("div");
    this.m_editButton.className = "StdButton";//"bidcosrf_button";
    Element.setStyle(this.m_editButton, {
      margin : "1px"
    });
    this.m_editButton.appendChild(document.createTextNode(translateKey("dialogSettingsBidCosRFConfBtnSet")));
	Event.observe($(this.m_editButton), "click", this.m_onEditHandler);
    this.m_actionCell.appendChild(this.m_editButton);
    
    
    /* change key button */
    this.m_changeKeyButton = document.createElement("div");
    this.m_changeKeyButton.className = "StdButton";
    this.m_changeKeyButton.id = "changeKeyButtonId";
    Element.setStyle(this.m_changeKeyButton, {
      margin : "1px"
    });
    this.m_changeKeyButton.appendChild(document.createTextNode(translateKey("dialogSettingsBidcosRFChangeAccessCodeTitle")));
    Event.observe($(this.m_changeKeyButton), "click", this.m_onChangeKeyHandler);
    this.m_actionCell.appendChild(this.m_changeKeyButton);
  },
  
  destroy: function()
  {
    Event.stopObserving($(this.m_deleteButton), "click", this.m_onDeleteHandler);
    Event.stopObserving($(this.m_editButton), "click", this.m_onEditHandler);
    Event.stopObserving($(this.m_changeKeyButton), "click", this.m_onChangeKeyHandler);
    $(this.m_element).remove();
  },
  
  getGatewayClass : function()
  {
  	return this.m_gatewayClass;
  },
  
  setGatewayClass: function(gwClass)
  {
    this.m_gatewayClass = gwClass;
    return this;
  },

  setType: function(type)
  {
    this.m_type = type;
    if( (this.m_type !== globalLGWTypes.HMLGW2) && (this.m_type !==  globalLGWTypes.HMWLGW) )
    {
      this.m_changeKeyButton.hide();
    }
    return this;
  },
  
  getType: function()
  {
    return this.m_type;
  },

  setUserName: function(name)
  {
    if(name != undefined) {
      this.m_userName = name;
      this.m_userNameLabel.innerHTML = "";
      this.m_userNameLabel.appendChild(document.createTextNode(name));
    }
    return this;
  },

  getUserName: function()
  {
    return this.m_userName;
  },

  setAddress: function(address)
  {
    this.m_address = address;
    this.m_addressLabel.innerHTML = this.m_address+"<br/>"+globalLGWTypeMap[this.m_type];
    return this;
  },
  
  getAddress: function()
  {
    return this.m_address;
  },
  
  setKey: function(key)
  {
    this.m_key = key;
    
    this.m_keyLabel.innerHTML = "";
    this.m_keyLabel.appendChild(document.createTextNode(key));
    
    return this;
  },
  
  getKey: function()
  {
    return this.m_key;
  },
  
  setIP: function(ip)
  {
    this.m_ip = ip;
    
    this.m_ipLabel.innerHTML = "";
    this.m_ipLabel.appendChild(document.createTextNode(ip));
    
    return this;
  },
  
  getIP: function()
  {
    return this.m_ip;
  },
  
  setState: function(state)
  {

    this.m_stateLabel.innerHTML = "";
    this.m_stateLabel.appendChild(document.createTextNode(state));

    return this;
  },
  
  setDCState: function(state)
  {
    this.m_stateDCLabel.innerHTML = "";
    this.m_stateDCLabel.appendChild(document.createTextNode(state));
  },
  
  setFWState: function(state)
  {
    this.m_stateFWLabel.innerHTML = "";
    this.m_stateFWLabel.appendChild(document.createTextNode(state));
  },

  getElement: function()
  {
    return this.m_element;
  },
  
  determineState: function(status)
  {
    for (i = 0, len = status.length; i < len; i++)
    {
      if (this.m_address == status[i].address)
      {
        return status[i];
      }
    }
    
    return null;
  },
  
  onDelete: function()
  {
    var that = this;
    //new YesNoDialog("Sicherheitsabfrage", "Möchten Sie den HomeMatic Konfigurations-Adapter wirklich löschen?", function(result) {
    new YesNoDialog(translateKey("dialogSafetyCheck"), translateKey("dialogQuestionRemoveCFG"), function(result) {
      
      if (result == YesNoDialog.RESULT_YES)
      {
        BidcosRfPage.removeGateway(that);
      }
    });
  },
  
  onEdit : function()
  {
  	var that = this;
  	new BidcosRfPage.EditGatewayDialog(that).setAction(this.onGatewayEdited, this);
  },

  onGatewayEdited : function(dialog) {
    this.setUserName(dialog.getUserName());
    this.setAddress(dialog.getSerial());
    this.setKey(dialog.getKey());
    this.setIP(dialog.getIPAddress());
    BidcosRfPage.m_configGeneration++;
  },
  
  onChangeKey : function()
  {
  	var that = this;
  	new BidcosRfPage.ChangeKeyDialog(that).setAction(this.onKeyChanged, this);
  },
  
  keyContainsNoForbiddenCharacter : function(key) {
    if(key.indexOf("<") != -1) { return false; }
    else if(key.indexOf(">") != -1) { return false; }
    else if(key.indexOf("\'") != -1) { return false; }    
    else if(key.indexOf("\"") != -1) { return false; }
    else if(key.indexOf("&") != -1) { return false; }
    else if(key.indexOf("$") != -1) { return false; }
    else if(key.indexOf("?") != -1) { return false; }    
    else if(key.indexOf("[") != -1) { return false; }
    else if(key.indexOf("]") != -1) { return false; }
    else if(key.indexOf("{") != -1) { return false; }
    else if(key.indexOf("}") != -1) { return false; }
    else if(key.indexOf("#") != -1) { return false; }
    else if(key.indexOf("\\") != -1) { return false; }
    else { return true; }
    return false;
  },
  
  onKeyChanged : function(dialog)
  {
    var key = dialog.getKey();
    var key2 = dialog.getKeyRepetition();
    if(key === "") { 
    	MessageBox.show(translateKey("dialogSettingsBidcosRFChangeAccessCodeDialogErrorTitle"), translateKey("dialogSettingsBidcosRFChangeAccessCodeDialogErrorTooShort"));
    }
  	else if(key === key2) { 
  	  if(this.keyContainsNoForbiddenCharacter(key)) {//check if key contains a forbidden character
		  if( homematic("BidCoS.changeLanGatewayKey", {
		    "lgwclass" : this.getGatewayClass(), //RF or Wired
		    "lgwserial": this.getAddress(),
		    "lgwip" : this.getIP(),
		    "newkey" : key,
		    "curkey" : this.getKey()
		  }) ) {
		  	MessageBox.show(translateKey("dialogInfo"), translateKey("dialogSettingsBidcosRFSaveConfigSucceed"));
		  }
		  else {
		  	MessageBox.show(translateKey("dialogSettingsBidcosRFChangeAccessCodeDialogErrorTitle"), translateKey("dialogSettingsBidcosRFChangeAccessCodeDialogErrorGeneral"));
		  }
		}
		else { //!keyContainsNoForbiddenCharacter
			MessageBox.show(translateKey("dialogSettingsBidcosRFChangeAccessCodeDialogErrorTitle"), translateKey("msgForbiddenCharacter"));
		}
	}
  	else {
  	  MessageBox.show(translateKey("dialogSettingsBidcosRFChangeAccessCodeDialogErrorTitle"), translateKey("dialogSettingsBidcosRFChangeAccessCodeDialogErrorDontMatch"));
  	}
  }
  
 
};


BidcosRfPage.Device = function()
{
  this.create();
};
  
BidcosRfPage.Device.prototype =
{
  m_element: null,
  m_name: null,
  m_nameLabel: null,
  m_image: null,
  m_address: null,
  m_addressLabel: null,
  m_gatewayAddress: null,
  m_gatewayLabel: null,
  m_roaming: null,
  m_action: null,
  m_configButton: null,
  m_onConfigHandler: null,

  create: function()
  {
    /* Event-Handler */
    var that = this;
    this.m_onConfigHandler = function() { that.onConfig(); };
    
    /* Tabellenzeile */
    this.m_element = document.createElement("tr");
      
    /* Name */
    this.m_nameLabel = document.createElement("td");
    this.m_nameLabel.className = "bidcosrf_tablecell";
    this.m_element.appendChild(this.m_nameLabel);
      
    /* Bild */
    this.m_image = document.createElement("td");
    this.m_image.className = "bidcosrf_imagecell bidcosrf_imagesize";
    this.m_image.innerHTML = "&nbsp;";
    this.m_element.appendChild(this.m_image);

    /* Seriennummer */
    this.m_addressLabel = document.createElement("td");
    this.m_addressLabel.className = "bidcosrf_tablecell";
    this.m_element.appendChild(this.m_addressLabel);

    /* Gateway */
    this.m_gatewayLabel = document.createElement("td");
    this.m_gatewayLabel.className = "bidcosrf_tablecell";
    this.m_element.appendChild(this.m_gatewayLabel);
      
    /* Aktion */
    this.m_action = document.createElement("td");
    this.m_action.className = "bidcosrf_actioncell";
    this.m_element.appendChild(this.m_action);
    
    /* Button zur Konfiguration */
    this.m_configButton = document.createElement("div");
    this.m_configButton.className = "StdButton";//"bidcosrf_button";
    //this.m_configButton.appendChild(document.createTextNode("Einstellen"));
    this.m_configButton.appendChild(document.createTextNode(translateKey("dialogSettingsBidCosRFConfBtnSet")));
    Event.observe($(this.m_configButton), "click", this.m_onConfigHandler);
    this.m_action.appendChild(this.m_configButton);
  },


  destroy: function()
  {
    Event.stopObserving($(this.m_configButton), "click", this.m_onConfigHandler);
    $(this.m_element).remove();
  },
    
  setName: function(name)
  {
    this.m_name = name;
    
    this.m_nameLabel.innerHtml = "";
    this.m_nameLabel.appendChild(document.createTextNode(name));
    
    return this;
  },
  
  getName: function()
  {
    return this.m_name;
  },
    
  setImageHtml: function(imageHtml)
  {
    var div = document.createElement("div");
    div.innerHTML = imageHtml;
    div.className = "thumbnail";
    
    this.m_image.innerHTML = "";
    this.m_image.appendChild(div);
    
    return this;
  },
    
  setAddress: function(address)
  {
    this.m_address = address;
    
    this.m_addressLabel.innerHtml = "";
    this.m_addressLabel.appendChild(document.createTextNode(address));
    
    return this;
  },
  
  getAddress: function()
  {
    return this.m_address;
  },
   
  setGateway: function(address)
  {
    this.m_gatewayAddress = address;
    var assignment = BidcosRfPage.resolveAssignment(address);
    this.m_assignmentState = assignment.state;
    this.m_gatewayLabel.textContent = assignment.label;
    var className = "bidcosrf_tablecell";
    if (assignment.state === "missing") { className += " bidcosrf_assignment_missing"; }
    if (assignment.state === "pending") { className += " bidcosrf_assignment_pending"; }
    this.m_gatewayLabel.className = className;
    return this;
  },

  getGatewayAddress: function()
  {
    return this.m_gatewayAddress;
  },

  // The gateway as shown, empty until the assignments were read
  getGatewayLabel: function()
  {
    return this.m_gatewayLabel.textContent;
  },

  getAssignmentState: function()
  {
    return this.m_assignmentState;
  },

  setRoaming: function(roaming)
  {
    this.m_roaming = roaming;
    
    return this;
  },
  
  getRoaming: function()
  {
    return this.m_roaming;
  },
  
  getElement: function()
  {
    return this.m_element;
  },
  
  setGatewayFromDeviceList: function(deviceList)
  {
    for (var i = 0, len = deviceList.length; i < len; i++)
    {
      var device = deviceList[i];
      if (device.address == this.m_address)
      {
        this.setGateway(device["interface"]);
        this.setRoaming(device["roaming"]);
      }
    }
    return this;
  },
  
  onConfig: function()
  {
    new BidcosRfPage.EditAssignmentDialog()
      .setDevice(this)
      .setAction(this.saveConfig, this);
  },
  
  saveConfig: function(dialog)
  {
    var gateway = dialog.getGateway();
    var roaming = dialog.getRoaming();
    
    if (gateway)
    {
      var result = homematic("Interface.setBidcosInterface", {
        "interface": "BidCos-RF",
        "deviceId": this.m_address,
        "interfaceId": gateway.getAddress(),
        "roaming": roaming
      });
      if (result !== true) {
        // e.g. rfd could not write the device file, or its answer was lost after it saved the assignment
        BidcosRfPage.reloadAssignments();
        MessageBox.show(translateKey("dialogInfo"), translateKey("bidcosAssignmentSaveError"));
        return false;
      }
      //jQuery("."+gateway.getAddress()).attr("class","bidcosrf_tablecell " + gateway.getAddress().replace(/\s+/g,""));
      this.setGateway(gateway.getAddress());
      this.setRoaming(roaming);
      var gatewayName = gateway.getUserName();
      if (gatewayName.length === 0) {
        gatewayName = (gateway === BidcosRfPage.getDefaultGateway()) ? 'BidCos-RF' : gateway.getAddress();
      }
      DeviceList.updateInterfaceDisplayName(this.m_address, gatewayName, gateway.getAddress(), roaming);
      BidcosRfPage.onAssignmentsChanged();
    }
  }
};

/*-------------------------------------------------------------------------------------------------------------------*/

/**
* @class BidcosRfPage.EditGatewayDialog
* @brief Dialog zum Bearbeiten von Lan Gateway Einstellungen
**/
BidcosRfPage.EditGatewayDialog = Class.create({


  /** Constructor
  * Fuehrt die Grundinitialisierung durch und zeigt das Dialogfenster an.
  **/	
  initialize: function(gateway)
  {
    var screenWidth  = WebUI.getWidth();
    var screenHeight = WebUI.getHeight();
    var frameWidth   = 500;
    var frameHeight  = 200;
    var frameX       = parseInt((screenWidth  - frameWidth)  / 2);
    var frameY       = parseInt((screenHeight - frameHeight) / 2);
	var m_gateway = gateway;
  
  	this.m_action = null;//Callback function
  
    this.m_layer = document.createElement("div");
    this.m_layer.className = "DialogLayer"; 


    //Create content ui-elements
    //Type
    this.m_typeText = new UI.Text()
      .setPosition(180, 10)
      .setWidth(frameWidth - 190)
      .setText(globalLGWTypeMap[m_gateway.getType()]);

    //Name
    this.m_nameTextEdit = new UI.TextEdit()
      .setPosition(180,40)
      .setWidth(frameWidth - 190)
      .setText(m_gateway.getUserName());

    //Serial  
    this.m_serialTextEdit = new UI.TextEdit()
      .setPosition(180, 70)
      .setWidth(frameWidth - 190)
      .setText(m_gateway.getAddress());
	
	//Key    
    this.m_keyTextEdit = new UI.TextEdit()
      .setPosition(180, 100)
      .setWidth(frameWidth - 190)
      .setText(m_gateway.getKey());
    
    //IP Address
    this.m_ipTextEdit = new UI.TextEdit()
      .setPosition(180, 130)
      .setWidth(frameWidth - 190)
      .setText(m_gateway.getIP());

	this.m_keyLabel = new UI.Text();

	//Create and assemble frame
    this.m_frame = new UI.Frame()
      .setTitle(translateKey("dialogSettingsBidcosRFEditGatewayTitle"))
      .setContentSize(frameWidth, frameHeight)
      .setPosition(frameX, frameY)
      /* Add Cancel Button */
      .add(new UI.Button()
        .setPosition(10, frameHeight - 30)
        //.setText("Abbrechen")
        .setText(translateKey("btnCancel"))
        .setAction(this.cancel, this)
      )
      /* Add OK Button */
      .add(new UI.Button()
        .setPosition(frameWidth - 160, frameHeight - 30)
        //.setText("OK")
        .setText(translateKey("btnOk"))
        .setAction(this.ok, this)
      )
      
      //Content:
      //Type label
      .add(new UI.Text().setPosition(10,10).setText(translateKey("dialogSettingsBidCosRFLblType")))
      .add(this.m_typeText) 

      //Name
      .add(new UI.Text()
        .setPosition(10,40)
        .setText(translateKey("dialogSettingsBidCosRFLblName"))
      )
      .add(this.m_nameTextEdit)

      //Serial
      .add(new UI.Text()
        .setPosition(10, 70)
        //.setText("Seriennummer:")
        .setText(translateKey("dialogSettingsBidCosRFLblSN"))
      )
      .add(this.m_serialTextEdit)
      //Accesscode / passphrase
      .add(this.m_keyLabel
        .setPosition(10,100)
        .setText( 
          (m_gateway.getType() == "Lan Interface" ?  translateKey("dialogSettingsBidCosRFLblAccessCode") : translateKey("dialogSettingsBidCosRFLblPassphrase"))
        ) 
      )
      .add(this.m_keyTextEdit)
      //IP label
      .add(this.m_ipTextEdit)
      .add(new UI.Text()
        .setPosition(10,130)
        //.setText("IP-Adresse (optional):")
        .setText(translateKey("dialogSettingsBidCosRFLblIPAddress"))
      );

  
    /* Add frame to layer and layer to Layer */
    this.m_layer.appendChild(this.m_frame.getElement()); 
    Layer.add(this.m_layer);
  },
  
  /**
   * @fn close
   * @brief Schließt das Dialogfenster
   **/
  close: function()
  {
    Layer.remove(this.m_layer);
  },
  
  /** @fn ok
   *  @brief Führt die Callbackfuntion aus nachdem auf "OK" geklickt wurde
   *        und schließt anschließend das Dialogfenster
   **/
  ok: function()
  {
    // keep the dialog open if the serial number is not a LAN gateway serial number
    if (!BidcosRfPage.checkGatewaySerial(this.getSerial())) { return; }
    if (this.m_action) { this.m_action(this); }
    this.close();
  },
  
  /** @fn cancel
   * @brief Schließt das Dialogfenster, nachdem auf "Abbrechen" geklickt wurde 
   **/
  cancel: function()
  {
    this.close();
  },
  
   /**
   * @fn setAction
   * @brief Setzt die Callbackfuntion, die aufgerufen wird, wenn OK-gedrückt wurde
   * @param action  Callbackfuntion "onOK"
   * @param context Optional. Kontext, an die action gebunden wird
   **/
  setAction: function(action, context)
  {
    if (context) { this.m_action = action.bind(context); }
    else         { this.m_action = action; }
    
    return this;
  },

  getUserName: function()
  {
    return this.m_nameTextEdit.getText();
  },

  getSerial: function()
  {
    return BidcosRfPage.normalizeGatewaySerial(this.m_serialTextEdit.getText());
  },
  
  getKey: function()
  {
    return this.m_keyTextEdit.getText();
  },
  
  getIPAddress : function()
  {
    return this.m_ipTextEdit.getText();
  }
  
});

/*-------------------------------------------------------------------------------------------------------------------*/

BidcosRfPage.ChangeKeyDialog = Class.create({
	
  initialize : function(gateway) {
    
    var screenWidth  = WebUI.getWidth();
    var screenHeight = WebUI.getHeight();
    var frameWidth   = 500;
    var frameHeight  = 175;
    var frameX       = parseInt((screenWidth  - frameWidth)  / 2);
    var frameY       = parseInt((screenHeight - frameHeight) / 2);
	var m_gateway = gateway;
  
  	this.m_action = null;//Callback function
  
    this.m_layer = document.createElement("div");
    this.m_layer.className = "DialogLayer"; 
    
    this.m_newKeyTextEdit = new UI.TextEdit() 
      .setPosition(180, 40)
      .setWidth(frameWidth - 190);	

    this.m_newKeyTextRepetition = new UI.TextEdit() 
      .setPosition(180, 70)
      .setWidth(frameWidth - 190);
      
    this.m_newKeyRepetitionLabel = new UI.Text();
    this.m_newKeyRepetitionLabel.setPosition(10, 70);
    this.m_newKeyRepetitionLabel.setHtml(translateKey("dialogSettingsBidcosRFChangeAccessCodeNewKeyRepetition"));
	
    
    //Create new frame and add stuff
    this.m_frame = new UI.Frame()
      .setTitle(translateKey("dialogSettingsBidcosRFChangeAccessCodeTitle")) 
      .setContentSize(frameWidth, frameHeight)
      .setPosition(frameX, frameY)
      /* Add Cancel Button */
      .add(new UI.Button()
        .setPosition(10, frameHeight - 30)
        //.setText("Abbrechen")
        .setText(translateKey("btnCancel"))
        .setAction(this.cancel, this)
      )
      /* Add OK Button */
      .add(new UI.Button()
        .setPosition(frameWidth - 160, frameHeight - 30)
        //.setText("OK")
        .setText(translateKey("btnOk"))
        .setAction(this.ok, this)
        
      )
      //New key
      .add(new UI.Text()
        .setPosition(10, 40)
        .setText(translateKey("dialogSettingsBidcosRFChangeAccessCodeNewKey"))
      )
      .add(this.m_newKeyTextEdit)
      //Repetition of new key
	  .add(this.m_newKeyRepetitionLabel)
	  .add(this.m_newKeyTextRepetition);
    
    /* Add frame to layer and layer to Layer */
    this.m_layer.appendChild(this.m_frame.getElement()); 
    Layer.add(this.m_layer);
  },
  
  getKey : function() 
  {
    return this.m_newKeyTextEdit.getText();
  },
  
  getKeyRepetition : function()
  {
    return this.m_newKeyTextRepetition.getText();
  },
	
  /**
  * @fn setAction
  * @brief Setzt die Callbackfuntion, die aufgerufen wird, wenn OK-gedrückt wurde
  * @param action  Callbackfuntion "onOK"
  * @param context Optional. Kontext, an die action gebunden wird
  **/
  setAction : function(action, context)
  {
    if (context) { this.m_action = action.bind(context); }
    else         { this.m_action = action; }
    
    return this;
  },
  
    /**
   * @fn close
   * @brief Schließt das Dialogfenster
   **/
  close: function()
  {
    Layer.remove(this.m_layer);
  },
  
  /** @fn ok
   *  @brief Führt die Callbackfuntion aus nachdem auf "OK" geklickt wurde
   *        und schließt anschließend das Dialogfenster
   **/
  ok: function()
  {
    if (this.m_action) { this.m_action(this); }
    this.close();
  },
  
  /** @fn cancel
   * @brief Schließt das Dialogfenster, nachdem auf "Abbrechen" geklickt wurde 
   **/
  cancel: function()
  {
    this.close();
  }

});

/*-------------------------------------------------------------------------------------------------------------------*/


/**
 * @class BidcosRfPage.AddGatewayDialog
 * @brief Dialog zum Hinzufuegen von HM-CFG-LAN-Einstellungen.
 **/
BidcosRfPage.AddGatewayDialog = Class.create({

  /**
   * @constructor
   * Führt eine Grundinitialisierung durch und zeigt das Dialogfenster an.
   **/
  initialize: function(wiredGWExists, gateway)
  {
    var that = this;
    var imageHeight = 48;
    BidcosRfPage.AddGatewayDialog.CONTENT_HEIGHT += imageHeight;

    var screenWidth  = WebUI.getWidth();
    var screenHeight = WebUI.getHeight();
    var frameWidth   = BidcosRfPage.AddGatewayDialog.CONTENT_WIDTH;
    var frameHeight  = BidcosRfPage.AddGatewayDialog.CONTENT_HEIGHT;
    var frameX       = parseInt((screenWidth  - frameWidth)  / 2);
    var frameY       = parseInt((screenHeight - frameHeight) / 2);

    var previewHMLGW2 = "/ise/img/icons_lan_gateways/48/HMLGW2.png",
      previewLANIF = "/ise/img/icons_lan_gateways/48/CFG_LAN.png",
      previewHMWLGW = "/ise/img/icons_lan_gateways/48/HMWLGW.png";

    this.m_layer = document.createElement("div");
    this.m_layer.className = "DialogLayer";
    
    this.m_action = null;
    this.m_id     = null;


    this.m_gatewayImg = new UI.Image()
      .setPosition(180 + (BidcosRfPage.AddGatewayDialog.CONTENT_WIDTH / 2) ,10)
      .setPath(previewHMLGW2); // As default preselected

    this.m_typeListBox = new UI.ListBox()
      .setPosition(180,10 + imageHeight)
      .setWidth(BidcosRfPage.AddGatewayDialog.CONTENT_WIDTH - 190)
      .add({id:globalLGWTypes.HMLGW2, name: "RF: "+globalLGWTypeMap[globalLGWTypes.HMLGW2]})
      .add({id:globalLGWTypes.LANIF, name: "RF: "+globalLGWTypeMap[globalLGWTypes.LANIF]})
      .setOnChangeCallback(function() {
        var gateWay = this.getSelectedItem(),
          gateWayID = gateWay.id,
          jElem = "#bidcosAccessCode";
        var offsetPreviewPic = 180;

        switch (gateWayID) {
          case globalLGWTypes.HMLGW2:
            jQuery(jElem).text(translateKey("dialogSettingsBidCosRFLblPassphrase"));
            that.m_gatewayImg.setPath(previewHMLGW2);
            break;
          case globalLGWTypes.LANIF:
            jQuery(jElem).text(translateKey("dialogSettingsBidCosRFLblAccessCode"));
             that.m_gatewayImg.setPath(previewLANIF);
            break;
          case globalLGWTypes.HMWLGW:
            jQuery(jElem).text(translateKey("dialogSettingsBidCosRFLblPassphrase"));
            that.m_gatewayImg.setPath(previewHMWLGW);
            break;
        }
        that.m_gatewayImg.setPosition(offsetPreviewPic + (BidcosRfPage.AddGatewayDialog.CONTENT_WIDTH / 2),10);
      });
    
    /*Add Wired LGW only if there is no one*/
    if(!wiredGWExists) {
    	this.m_typeListBox.add({id:globalLGWTypes.HMWLGW, name: "Wired: "+globalLGWTypeMap[globalLGWTypes.HMWLGW]});
    }

    this.m_nameTextEdit = new UI.TextEdit()
      .setPosition(180, 40 + imageHeight)
      .setWidth(BidcosRfPage.AddGatewayDialog.CONTENT_WIDTH - 190);
    
    this.m_serialTextEdit = new UI.TextEdit()
      .setPosition(180, 70 + imageHeight)
      .setWidth(BidcosRfPage.AddGatewayDialog.CONTENT_WIDTH - 190);
    
    this.m_keyTextEdit = new UI.TextEdit()
      .setPosition(180, 70 + imageHeight)
      .setWidth(BidcosRfPage.AddGatewayDialog.CONTENT_WIDTH - 190);
    
    this.m_keyTextEdit = new UI.TextEdit()
      .setPosition(180, 100 + imageHeight)
      .setWidth(BidcosRfPage.AddGatewayDialog.CONTENT_WIDTH - 190);
      
    this.m_ipTextEdit = new UI.TextEdit()
      .setPosition(180, 130 + imageHeight)
      .setWidth(BidcosRfPage.AddGatewayDialog.CONTENT_WIDTH - 190);
    
    this.m_frame = new UI.Frame()
      //.setTitle("HomeMatic Konfigurations-Adapter hinzufügen")
      .setTitle(translateKey("dialogSettingsBidCosRFAddCFGTitle"))
      .setContentSize(frameWidth, frameHeight)
      .setPosition(frameX, frameY)

      .add(this.m_gatewayImg)

      .add(new UI.Text().setPosition(10,10 + imageHeight).setText(translateKey("dialogSettingsBidCosRFLblType")))

      .add(this.m_typeListBox)

      .add(new UI.Text()
        .setPosition(10,40 + imageHeight)
        .setText(translateKey("dialogSettingsBidCosRFLblName"))
      )
      .add(this.m_nameTextEdit)
      .add(new UI.Text()
        .setPosition(10, 70 + imageHeight)
        //.setText("Seriennummer:")
        .setText(translateKey("dialogSettingsBidCosRFLblSN"))
      )
      .add(this.m_serialTextEdit)
      .add(new UI.Text()
        .setPosition(10, 100 + imageHeight)
        //.setText("Zugriffscode:")
        .setText(translateKey("dialogSettingsBidCosRFLblAccessCode"))
        .setID("bidcosAccessCode")
      )
      .add(this.m_keyTextEdit)
      .add(new UI.Text()
        .setPosition(10,130 + imageHeight)
        //.setText("IP-Adresse (optional):")
        .setText(translateKey("dialogSettingsBidCosRFLblIPAddress"))
      )
      .add(this.m_ipTextEdit)
      .add(new UI.Button()
        .setPosition(10, BidcosRfPage.AddGatewayDialog.CONTENT_HEIGHT - 30)
        //.setText("Abbrechen")
        .setText(translateKey("btnCancel"))
        .setAction(this.cancel, this)
      )
      .add(new UI.Button()
        .setPosition(340, BidcosRfPage.AddGatewayDialog.CONTENT_HEIGHT - 30)
        //.setText("OK")
        .setText(translateKey("btnOk"))
        .setAction(this.ok, this)
      );

    this.m_layer.appendChild(this.m_frame.getElement());
    Layer.add(this.m_layer);
    BidcosRfPage.AddGatewayDialog.CONTENT_HEIGHT -= imageHeight;
  },

  /**
   * @fn setGateway
   * @brief Setzt die Felder Seriennummer, Zugriffscode und IP-Adresse
   **/
  setGateway: function(gateway)
  {
    this.m_nameTextEdit.setText(gateway.userName);
    this.m_serialTextEdit.setText(gateway.serial);
    this.m_keyTextEdit.setText(gateway.key);
    this.m_ipTextEdit.setText(gateway.ip);
    this.m_id = gateway.id;
    
    return this;
  },
  
  /**
   * @fn setAction
   * @brief Setzt die Callbackfuntion, die aufgerufen wird, wenn OK-gedrückt 
   *        wurde
   *
   * @param action  Callbackfuntion "onOK"
   * @param context Optional. Kontext, an die action gebunden wird
   **/
  setAction: function(action, context)
  {
    if (context) { this.m_action = action.bind(context); }
    else         { this.m_action = action; }
    
    return this;
  },

  getUserName: function()
  {
    return this.m_nameTextEdit.getText();
  },

  /**
   * @fn getSerial
   * @brief Liefert den Inhalt des Feldes Seriennummer
   **/
  getSerial: function()
  {
    return BidcosRfPage.normalizeGatewaySerial(this.m_serialTextEdit.getText());
  },
  
  /**
   * @fn getKey
   * @brief Liefert den Inhalt des Feldes Zugriffcode
   **/
  getKey: function()
  {
	if((this.getType() == globalLGWTypes.HMWLGW) || (this.getType() == globalLGWTypes.HMLGW2)) {
	    return this.m_keyTextEdit.getText();//Passphrases should not be upper case
	}
	else {
		return this.m_keyTextEdit.getText().toUpperCase();
	}
  },
  
  /**
   * @fn getType
   * @brief Liefert den Inhalt des Feldes Zugriffcode
   **/
  getType: function()
  {
    return this.m_typeListBox.getSelectedItem().id;
  },  
  
  /**
   * @fn getType
   * @brief Liefert den Inhalt des Feldes Zugriffcode
   **/
  getGatewayClass: function()
  {
    var gwClass = globalGWClasses.RF;
    if (this.m_typeListBox.getSelectedItem().id == globalLGWTypes.HMWLGW) {
   		gwClass = globalGWClasses.Wired;
    }
    return gwClass;
  }, 
  
  /**
   * @fn getIp
   * @brief Liefert den Inhalt des Feldes IP-Addresse
   **/
  getIp: function()
  {
    return this.m_ipTextEdit.getText();
  },
  
  /**
   * @fn getId
   * @brief Liefert die Id des momentan bearbeiten Gateways.
   **/
  getId: function()
  {
    return this.m_id;
  },
  
  /**
   * @fn close
   * @brief Schließt das Dialogfenster
   **/
  close: function()
  {
    Layer.remove(this.m_layer);
  },
  
  /**
   * @fn ok
   * @brief Führt die Callbackfuntion aus nachdem auf "OK" geklickt wurde
   *        und schließt anschließend das Dialogfenster
   **/
  ok: function()
  {
    // keep the dialog open if the serial number is not a LAN gateway serial number
    if (!BidcosRfPage.checkGatewaySerial(this.getSerial())) { return; }
    if (this.m_action) { this.m_action(this); }
    this.close();
  },
  
  /**
   * @fn cancel
   * @brief Schließt das Dialogfenster, nachdem auf "Abbrechen" geklickt wurde 
   **/
  cancel: function()
  {
    this.close();
  }

});

BidcosRfPage.AddGatewayDialog.CONTENT_WIDTH  = 500;    //< Breite des Dialogfensters
BidcosRfPage.AddGatewayDialog.CONTENT_HEIGHT = 200; //< Höhe des Dialogfensters


// rfd sends to a device whose gateway it does not know through its default interface
BidcosRfPage.missingGatewayLabel = function(address)
{
  var label = translateKey("dialogSettingsBidcosRFIFaceAssignmentLblMissing") + ": " + address;
  if (BidcosRfPage.getDefaultGateway()) {
    label = translateKey("dialogSettingsBidcosRFIFaceAssignmentLblStandard") + " - " + label;
  }
  return label;
};

BidcosRfPage.GatewayMigrationDialog = Class.create({
  initialize: function(changes, save) {
    var width = 660;
    var height = 220;
    var layer = document.createElement("div");
    layer.className = "DialogLayer";
    var frame = new UI.Frame()
      .setTitle(translateKey("bidcosGatewayMigrationTitle"))
      .setContentSize(width, height)
      .setPosition(Math.max(0, (WebUI.getWidth() - width) / 2), Math.max(0, (WebUI.getHeight() - height) / 2));

    frame.add(new UI.Text().setPosition(14, 14).setText(translateKey("bidcosGatewayMigrationPrompt")));
    var list = document.createElement("ul");
    list.style.cssText = "position:absolute;top:44px;left:14px;right:14px;height:112px;overflow:auto;margin:0;padding-left:22px;";
    for (var i = 0; i < changes.length; i++) {
      var change = changes[i];
      var item = document.createElement("li");
      var label = change.gateway.getUserName();
      item.textContent = (label ? label + ": " : "") + change.previous + " -> " +
        change.gateway.getAddress() + " (" + change.count + " " + translateKey("bidcosGatewayMigrationDevices") + ")";
      list.appendChild(item);
    }
    frame.m_content.appendChild(list);

    frame.add(new UI.Button().setPosition(14, 180).setWidth(215)
      .setText(translateKey("bidcosGatewayMigrationYes")).setAction(function() { Layer.remove(layer); save(true); }));
    frame.add(new UI.Button().setPosition(239, 180).setWidth(215)
      .setText(translateKey("bidcosGatewayMigrationNo")).setAction(function() { Layer.remove(layer); save(false); }));
    frame.add(new UI.Button().setPosition(464, 180).setWidth(180)
      .setText(translateKey("btnCancel")).setAction(function() { Layer.remove(layer); }));
    layer.appendChild(frame.getElement());
    Layer.add(layer);
  }
});

/**
 * Dialog to assign the devices of each gateway serial number that no longer exists to one
 * of the interfaces rfd uses. save() gets the chosen [{group, target}].
 **/
BidcosRfPage.UnresolvedAssignmentDialog = Class.create({
  initialize: function(groups, targets, save) {
    var width = 560;
    var rowsHeight = Math.min(groups.length, 6) * 30;
    var height = 150 + rowsHeight;
    var layer = document.createElement("div");
    layer.className = "DialogLayer";
    var frame = new UI.Frame()
      .setTitle(translateKey("bidcosUnresolvedAssignmentsTitle"))
      .setContentSize(width, height)
      .setPosition(Math.max(0, (WebUI.getWidth() - width) / 2), Math.max(0, (WebUI.getHeight() - height) / 2));

    var prompt = document.createElement("div");
    prompt.style.cssText = "position:absolute;top:14px;left:14px;right:14px;";
    prompt.textContent = translateKey("bidcosUnresolvedAssignmentsPrompt");
    frame.m_content.appendChild(prompt);

    var list = document.createElement("div");
    list.style.cssText = "position:absolute;top:70px;left:14px;right:14px;height:" + rowsHeight + "px;overflow:auto;";
    var selects = [];
    for (var i = 0; i < groups.length; i++) {
      var row = document.createElement("div");
      row.style.cssText = "height:30px;";
      var label = document.createElement("span");
      label.style.cssText = "display:inline-block;width:260px;";
      label.textContent = groups[i].address + " (" + groups[i].devices.length + " " + translateKey("bidcosGatewayMigrationDevices") + ")";
      row.appendChild(label);
      var select = document.createElement("select");
      select.style.cssText = "width:240px;";
      var keep = document.createElement("option");
      keep.value = "";
      keep.text = translateKey("bidcosUnresolvedAssignmentsKeep");
      select.appendChild(keep);
      for (var j = 0; j < targets.length; j++) {
        var option = document.createElement("option");
        option.value = String(j);
        option.text = targets[j].name;
        select.appendChild(option);
      }
      row.appendChild(select);
      list.appendChild(row);
      selects.push(select);
    }
    frame.m_content.appendChild(list);

    var buttonTop = height - 40;
    frame.add(new UI.Button().setPosition(14, buttonTop).setWidth(200)
      .setText(translateKey("btnOk")).setAction(function() {
        var choices = [];
        for (var k = 0; k < selects.length; k++) {
          if (selects[k].value !== "") {
            choices.push({ group: groups[k], target: targets[parseInt(selects[k].value, 10)] });
          }
        }
        Layer.remove(layer);
        if (choices.length > 0) { save(choices); }
      }));
    frame.add(new UI.Button().setPosition(width - 214, buttonTop).setWidth(200)
      .setText(translateKey("btnCancel")).setAction(function() { Layer.remove(layer); }));
    layer.appendChild(frame.getElement());
    Layer.add(layer);
  }
});

BidcosRfPage.EditAssignmentDialog = Class.create({

  m_gateways: null,
  m_device: null,
  m_action: null,
  m_frame: null,
  m_defaultGateway : null,

  initialize: function()
  {
    var screenWidth  = WebUI.getWidth();
    var screenHeight = WebUI.getHeight();
    var frameWidth   = BidcosRfPage.EditAssignmentDialog.CONTENT_WIDTH;
    var frameHeight  = BidcosRfPage.EditAssignmentDialog.CONTENT_HEIGHT;
    var frameX       = parseInt((screenWidth  - frameWidth)  / 2);
    var frameY       = parseInt((screenHeight - frameHeight) / 2);
    var gateways     = BidcosRfPage.getGateways();
  
    this.m_layer = document.createElement("div");
    this.m_layer.className = "DialogLayer";

    this.m_gatewaysListbox = new UI.ListBox()
      .setPosition(100,10)
      .setWidth(BidcosRfPage.EditAssignmentDialog.CONTENT_WIDTH - 110);
      
    this.m_gateways = [];
    
    var defaultGateway = BidcosRfPage.getDefaultGateway();
    if (defaultGateway) {
      this.m_gateways.push({
        name: translateKey("dialogSettingsBidcosRFIFaceAssignmentLblStandard"),
        value: defaultGateway
      });
      this.m_gatewaysListbox.add(this.m_gateways[0]);
    }
    
    for (var i = 0, len = gateways.length; i < len; i++)
    {
      var gateway = gateways[i];
      if(gateway.getGatewayClass() == "RF") {
        //this.m_gateways.push({name: gateway.getAddress(), value: gateway});
        var name = (gateway.getUserName().length > 0) ? gateway.getUserName(): gateway.getAddress();

        var item = {name: name, value: gateway};
        this.m_gateways.push(item);
        this.m_gatewaysListbox.add(item);
      }
    }
      
    this.m_roamingCheckbox = new UI.Checkbox()
      //.setText("feste Zuordnung aufheben")
      .setText(translateKey("dialogSettingsBidcosRFIFaceAssignmentLblNullify"))
      .setPosition(100,40)
      .setWidth(BidcosRfPage.EditAssignmentDialog.CONTENT_WIDTH - 110)
      .setIsChecked(true);
      
    
    this.m_frame = new UI.Frame()
      //.setTitle("Interface-Zuordnung: ")
      .setTitle(translateKey("dialogSettingsBidcosRFIFaceAssignmentTitle"))
      .setContentSize(frameWidth, frameHeight)
      .setPosition(frameX, frameY)
      .add(new UI.Text()
        .setPosition(10, 10)
        //.setText("Gateway:")
        .setText(translateKey("dialogSettingsBidcosRFIFaceAssignmentLblGateway"))
        
      )
      .add(this.m_gatewaysListbox)
      .add(this.m_roamingCheckbox)
      .add(new UI.Button()
        .setPosition(10, BidcosRfPage.EditAssignmentDialog.CONTENT_HEIGHT - 30)
        //.setText("Abbrechen")
        .setText(translateKey("btnCancel"))
        .setAction(this.cancel, this)
      )
      .add(new UI.Button()
        .setPosition(240, BidcosRfPage.EditAssignmentDialog.CONTENT_HEIGHT - 30)
        //.setText("OK")
        .setText(translateKey("btnOk"))
        .setAction(this.ok, this)
      );
    
    this.m_layer.appendChild(this.m_frame.getElement());
    Layer.add(this.m_layer);
  },
  
  setDevice: function(device)
  {
    this.m_device = device;
    
    this.m_frame.setTitle(translateKey("dialogSettingsBidcosRFIFaceAssignmentTitle") + device.getName());
    this.m_roamingCheckbox.setIsChecked(device.getRoaming());
    var address = device.getGatewayAddress();
    for (var i = 0, len = this.m_gateways.length; i < len; i++)
    {
      var gateway = this.m_gateways[i];
      if (address === gateway.value.getAddress())
      {
        this.m_gatewaysListbox.selectItem(gateway);
        return this;
      }
    }

    // An interface rfd uses which is not in the gateway list stays selectable
    var known = BidcosRfPage.m_knownInterfaces;
    if (address && known && known.indexOf(address) !== -1) {
      var current = {
        name: address,
        value: { getAddress: function() { return address; }, getUserName: function() { return ""; } }
      };
      this.m_gatewaysListbox.add(current).selectItem(current);
      return this;
    }

    // Do not silently replace an unavailable assignment with Standard.
    var unresolved = {
      name: address ? BidcosRfPage.missingGatewayLabel(address) : translateKey("dialogSettingsBidcosRFIFaceAssignmentLblSelect"),
      value: null
    };
    this.m_gatewaysListbox.add(unresolved).selectItem(unresolved);
 
    return this;
  },
  
  setAction: function(action, context)
  {
    if (context) { this.m_action = action.bind(context); }
    else         { this.m_action = action; }
    
    return this;
  },

  getGateway: function()
  {
    var selected = this.m_gatewaysListbox.getSelectedItem();
    return selected ? selected.value : null;
  },
  
  getRoaming: function()
  {
    return this.m_roamingCheckbox.isChecked();
  },
  
  /**
   * @fn close
   * @brief Schließt das Dialogfenster
   **/
  close: function()
  {
    Layer.remove(this.m_layer);
  },
  
  /**
   * @fn ok
   * @brief Führt die Callbackfuntion aus nachdem auf "OK" geklickt wurde
   *        und schließt anschließend das Dialogfenster
   **/
  ok: function()
  {
    // Require a valid gateway selection and keep the dialog open on failure.
    if (!this.getGateway()) { return; }
    if (this.m_action && this.m_action(this) === false) { return; }
    this.close();
  },
  
  /**
   * @fn cancel
   * @brief Schließt das Dialogfenster, nachdem auf "Abbrechen" geklickt wurde 
   **/
  cancel: function()
  {
    this.close();
  }
  
});

BidcosRfPage.EditAssignmentDialog.CONTENT_WIDTH  = 400; 
BidcosRfPage.EditAssignmentDialog.CONTENT_HEIGHT = 150;

BidcosRfPage.OptionsDialog = Class.create({
  m_passwordEdit: null,
  m_frame: null,

  initialize: function()
  {
    var screenWidth  = WebUI.getWidth();
    var screenHeight = WebUI.getHeight();
    var frameWidth   = BidcosRfPage.OptionsDialog.CONTENT_WIDTH;
    var frameHeight  = BidcosRfPage.OptionsDialog.CONTENT_HEIGHT;
    var frameX       = parseInt((screenWidth  - frameWidth)  / 2);
    var frameY       = parseInt((screenHeight - frameHeight) / 2);
  
    this.m_layer = document.createElement("div");
    this.m_layer.className = "DialogLayer";
    
    this.m_passwordEdit = new UI.PasswordEdit()
      .setPosition(90, 50)
      .setWidth(BidcosRfPage.OptionsDialog.CONTENT_WIDTH - 100);
    
    this.m_frame = new UI.Frame()
      //.setTitle("Sicherheitsschlüssel: ")
      .setTitle(translateKey("dialogSettingsBidcosRFEnterSecKeyTitle"))
      .setContentSize(frameWidth, frameHeight)
      .setPosition(frameX, frameY)
      .add(new UI.Text()
        .setPosition(10, 10)
        //.setText("Bitte geben Sie den System-Sicherheitsschlüssel ein:")
        .setText(translateKey("dialogSettingsBidcosRFEnterSecKeyContent"))
      )
      .add(this.m_passwordEdit)
      .add(new UI.Button()
        .setPosition(90, BidcosRfPage.OptionsDialog.CONTENT_HEIGHT - 30)
        .setText("OK")
        .setAction(this.ok, this)
      );
    
    this.m_layer.appendChild(this.m_frame.getElement());
    Layer.add(this.m_layer);
  },
    
  /**
   * @fn close
   * @brief Schließt das Dialogfenster
   **/
  close: function()
  {
    Layer.remove(this.m_layer);
  },
  
  /**
   * @fn ok
   * @brief Führt die Callbackfuntion aus nachdem auf "OK" geklickt wurde
   *        und schließt anschließend das Dialogfenster
   **/
  ok: function()
  {
    var key = this.m_passwordEdit.getText();
    
    homematic("BidCoS_RF.createKeyFile", { "key": key });
    
    if (homematic("BidCoS_RF.validateKey", {"key": key}))
    {
      //MessageBox.show("Info", "Die Konfiguration wurde an die HomeMatic Zentrale übertragen.\nDie Änderungen werden mit dem nächsten Start der HomeMatic Zentrale wirksam.");
      MessageBox.show(translateKey("dialogInfo"), translateKey("dialogSettingsBidcosRFSaveConfigSucceed"));
    }
    else
    {
      //MessageBox.show("Hinweis", "Der eingegebene Schlüssel entspricht nicht dem aktuellen System-Sicherheitsschlüssel.\nDie Konfiguration wurde an die HomeMatic Zentrale übertragen.\nDie Änderungen werden mit dem nächsten Start der HomeMatic Zentrale wirksam.\nFalls Probleme auftreten, wiederholen Sie ggf. die Eingabe.", null, 320, 120);
      MessageBox.show(translateKey("dialogHint"), translateKey("dialogSettingsBidcosRFSaveConfigFailure"), null, 320, 120);
    }
    
    this.close();
  }
  
  
});

BidcosRfPage.OptionsDialog.CONTENT_WIDTH  = 250; 
BidcosRfPage.OptionsDialog.CONTENT_HEIGHT = 130;
