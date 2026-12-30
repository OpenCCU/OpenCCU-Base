/**
 * devicelist.js
 * Geräteliste.
 **/

/**
 * Geräteliste.
 **/
DeviceList = Singleton.create({

  /**
   * Konstruktor
   **/
  initialize: function()
  {
    this.m_addRoomHandler = this.m_onAddRoom.bind(this);
    this.m_removeRoomHandler = this.m_onRemoveRoom.bind(this);
    this.m_addChannelToRoomHandler      = this.m_onAddChannelToRoom.bind(this);
    this.m_removeChannelFromRoomHandler = this.m_onRemoveChannelFromRoom.bind(this);
    
    this.m_addSubsectionHandler = this.m_onAddSubsection.bind(this);
    this.m_removeSubsectionHandler = this.m_onRemoveSubsection.bind(this);
    this.m_addChannelToSubsectionHandler      = this.m_onAddChannelToSubsection.bind(this);
    this.m_removeChannelFromSubsectionHandler = this.m_onRemoveChannelFromSubsection.bind(this);

    this.addEvent    = new eQ3.Event();
    this.removeEvent = new eQ3.Event();
    
    this.devices  = {};
    this.channels = {};
    this.groups   = {};
  },
  
  /**
   * Aktualisiert ein Gerät
   **/
  updateDevice: function(data, callback)
  {
    var device;
    
    if (data !== null)
    {
      var id = data["id"];
      device = this.devices[id];
      var interfaceNames = this.loadIfNames(data);
      data["interface_displayname"] = interfaceNames.displayName;
      data["interface_filtername"] = interfaceNames.filterName;

      if (typeof(device) != "undefined") 
      {
        device.update(data); 
      }
      else
      {
        device =  new Device(data); 
        this.devices[id] = device;
        this.addEvent.fire(this, {device: device});
      }
    }
    
    if (callback) { callback(); }
    return device;
  },
  
  /**
   * Aktualisiert einen Kanal
   **/
  updateChannel: function(device, data)
  {
    var channel;
    
    if (data !== null)
    {
      var id  = data["id"];
      channel = this.channels[id];
      
      if (typeof(channel) != "undefined") 
      { 
        channel.update(device, data); 
      }
      else
      { 
        channel = new Channel(device, data); 
        this.channels[id] = channel; 
      }
    }
    
    return channel;
  },
  
  /**
   * Aktualisiert eine Kanalgruppe
   **/
  updateChannelGroup: function(device, channel)
  {
    var id = channel.groupId;
    var group  = this.groups[id];
      
    if (typeof(group) != "undefined") 
    {
      group.update(device, channel); 
    }
    else
    {
      group = new ChannelGroup(device, channel);
      this.groups[id] = group;
    }
    
    return group;
  },
  
  /**
   * Entfernt ein Gerät aus dem Datenmodell
   **/
  removeDevice: function(device)
  {
    // alert("removeDevice: " + device.id);
  
    delete this.devices[device.id];
    device.groups.each(function(group) { delete this.groups[group.id]; }, this);
    device.channels.each(function(channel) { delete this.channels[channel.id]; }, this);
    
    this.removeEvent.fire(this, {device: device});
  },

  /**
   * Liefert die Liste aller Geräte.
   **/
  listDevices: function()
  {
    return Object.values(this.devices);
  },
  
  /**
   * Liefert die Liste aller Kanalgruppen.
   **/
  listChannelGroups: function()
  {
    return Object.values(this.groups);
  },
  
  /**
   * Liefert die Liste aller Kanäle.
   **/
  listChannels: function()
  {
    return Object.values(this.channels);
  },
  
  /**
   * Liefert die Liste aller Kanäle ohne Gruppen-Partner.
   **/
  listSingleChannels: function()
  {
    var singles = new Array();
    for (var id in m_devices) { singles = singles.concat(m_devices[id].SingleChannels()); }
    return singles;
  },
  
  // returns false and keeps the previously loaded gateways if a request fails
  loadBidCosGateways: function()
  {
    var load = this.startBidCosLoad();
    var allBidCosDevsList = homematic("Interface.listDevices", {"interface": "BidCos-RF"});
    var rfGateways = homematic("BidCoS_RF.getConfigurationRF");
    var loaded = !!(allBidCosDevsList && rfGateways && rfGateways.interfaces);
    // also without the gateways, which only an administrator may read, see getBidCosRssiData()
    if (allBidCosDevsList) { this.setBidCosDevices(allBidCosDevsList, load); }
    if (loaded) {
      this.setBidCosGateways(rfGateways);
    } else {
      if (typeof this.BidCosGateways === 'undefined') { this.BidCosGateways = []; }
      if (typeof this.BidCosGatewayFilters === 'undefined') { this.BidCosGatewayFilters = []; }
    }
    if (allBidCosDevsList) { this.loadBidCosInterfaces(); }
    return loaded;
  },
  // number of a new load, the answer to an earlier one must not replace what a later one read
  startBidCosLoad: function()
  {
    this.bidCosLoads = (this.bidCosLoads || 0) + 1;
    return this.bidCosLoads;
  },
  setBidCosDevices: function(devices, load)
  {
    this.bidCosLoadApplied = load;
    this.allBidCosDevsList = devices;
    this.bidCosDevsByAddress = Object.create(null);
    this.bidCosAssignedGateways = null;
    for (var i = 0; i < devices.length; i++) { this.bidCosDevsByAddress[devices[i].address] = devices[i]; }
    // read again by loadBidCosInterfaces()
    this.clearBidCosInterfaces();
    this.refreshBidCosRssi();
    // also those of earlier refreshes, whose own answer is ignored from now on
    var refreshes = this.bidCosRefreshes || [];
    this.bidCosRefreshes = refreshes.filter(function(refresh) { return refresh.load > load; });
    refreshes.forEach(function(refresh) { if (refresh.load <= load) { refresh.callback(devices); } });
  },
  // the interfaces rfd uses show which device assignments refer to a gateway that no longer exists
  loadBidCosInterfaces: function()
  {
    var that = this;
    this.clearBidCosInterfaces();
    var read = this.bidCosInterfacesRead;
    homematic("Interface.listBidcosInterfaces", {"interface": "BidCos-RF"}, function(interfaces) {
      if (!Array.isArray(interfaces) || that.bidCosInterfacesRead !== read) { return; }
      that.BidCosInterfaceSerials = interfaces.map(function(entry) { return entry.address; });
      that.updateBidCosInterfaceNames();
      // a status that arrived earlier may show a gateway that no longer exists
      that.refreshBidCosRssi();
    });
  },
  // the interfaces may lack a gateway of a new assignment, also those of a request not answered yet
  clearBidCosInterfaces: function()
  {
    this.BidCosInterfaceSerials = null;
    this.bidCosInterfacesRead = (this.bidCosInterfacesRead || 0) + 1;
  },
  // the gateways at least one device is assigned to
  getBidCosAssignedGateways: function()
  {
    if (!this.bidCosAssignedGateways) {
      this.bidCosAssignedGateways = Object.create(null);
      for (var address in this.bidCosDevsByAddress) {
        var serial = this.bidCosDevsByAddress[address]["interface"];
        if (serial) { this.bidCosAssignedGateways[serial] = true; }
      }
    }
    return this.bidCosAssignedGateways;
  },
  setBidCosGateways: function(rfGateways)
  {
    // remove the gateway entries of a previous load from the interface filter
    if (this.BidCosGatewayFilters) {
      for (var j = 0; j < this.BidCosGatewayFilters.length; j++) {
        var idx = DeviceListPage.INTERFACES.indexOf(this.BidCosGatewayFilters[j]);
        if (idx > -1) { DeviceListPage.INTERFACES.splice(idx, 1); }
      }
    }
    this.BidCosGatewayFilters = [];
    this.BidCosGateways = [];
    for (var i = 0, len = rfGateways.interfaces.length; i < len; i++) {
      var gateway = rfGateways.interfaces[i];
      if (gateway.type === globalLGWTypes.HMLGW2) {
        this.BidCosGateways.push(
         new BidcosRfPage.Gateway()
          .setGatewayClass("RF")
          .setType(gateway.type)
          .setUserName((gateway.userName.length > 0) ? gateway.userName : gateway.serialNumber)
          .setAddress(gateway.serialNumber)
          .setKey(gateway.encryptionKey)
          .setIP(gateway.ipAddress)
        );
      }
    }
    this.BidCosGateways.sort((a, b) => a.m_userName.localeCompare(b.m_userName, undefined, { numeric: true, sensitivity: 'base' }));
    for (var i = 0, len = this.BidCosGateways.length; i < len; i++) {
      // the id is used in HTML attributes, the name as HTML text of the interface filter
      var filterEntry = {
        id: "INTERFACE_BIDCOS_GW_" + String(this.BidCosGateways[i].m_address).replace(/[^A-Za-z0-9_-]/g, "_"),
        name: String(this.BidCosGateways[i].m_userName).escapeHTML()
      };
      this.BidCosGatewayFilters.push(filterEntry);
      DeviceListPage.INTERFACES.push(filterEntry);
    }
  },
  
  loadIfDisplayName: function(data) 
  {
    return this.loadIfNames(data).displayName;
  },
  /**
   * Name of the interface of a device in the device list (displayName) and the entry of the
   * interface filter it belongs to (filterName). A BidCos-RF device assigned to a gateway that
   * rfd does not know is shown with that serial number and stays under BidCos-RF in the filter,
   * as rfd reaches it through its default interface.
   **/
  loadIfNames: function(data)
  {
    if (typeof this.BidCosGateways === 'undefined') { this.loadBidCosGateways(); }
    var dispname = data["interface"];
    var filtername = dispname;
    if ( this.allBidCosDevsList && data["interface"] === "BidCos-RF") {
      var idx = this.allBidCosDevsList.findIndex(({ address }) => address === data["address"]);
      if (idx > -1) {
        var _device= this.allBidCosDevsList[idx];
        var gwIdx = this.BidCosGateways.findIndex(({ m_address }) => m_address === _device["interface"]);
        if ( gwIdx > -1 ) {
          dispname = (this.BidCosGateways[gwIdx].m_userName.length > 0) ?  this.BidCosGateways[gwIdx].m_userName : _device["interface"]; 
          filtername = dispname;
        } else if (this.BidCosInterfaceSerials && _device["interface"] &&
                   this.BidCosInterfaceSerials.indexOf(_device["interface"]) === -1) {
          dispname = data["interface"] + " (" + translateKey("dialogSettingsBidcosRFIFaceAssignmentLblMissing") + ": " + _device["interface"] + ")";
        }
      }
    }
    return { displayName: dispname, filterName: filtername };
  },
  /**
   * Returns the RSSI values [received by the device, received by the gateway] of a BidCos-RF
   * device to show in the device list, 65536 stands for an unknown value. partners are its radio
   * partners from Interface.rssiInfo, in no particular order: all gateways which received the
   * device, but also devices linked to it. The values are those of the gateway the device is
   * assigned to. If the device may change the gateway (roaming) or there is no value for the
   * assigned one, they are those of the gateway with the best reception.
   **/
  getBidCosRssiData: function(address, partners)
  {
    var NO_VALUE = 65536;
    var serials = this.BidCosInterfaceSerials;
    var assigned = this.getBidCosAssignedGateways();
    var reception = function(partner) {
      return (partner.rssiData[1] !== NO_VALUE) ? partner.rssiData[1] : partner.rssiData[0];
    };
    var device = (this.bidCosDevsByAddress || Object.create(null))[address];
    var best = null;
    for (var i = 0; i < partners.length; i++)
    {
      var partner = partners[i];
      // the list of the gateways is loaded later and not available to guests: only those with a device then,
      // a partner that is not in the list of the devices may be one taught-in after that was read
      var isGateway = serials ? (serials.indexOf(partner.name) !== -1) : (assigned[partner.name] === true);
      if (!isGateway || reception(partner) === NO_VALUE) { continue; }
      if (device && !device.roaming && partner.name === device["interface"]) { return partner.rssiData; }
      if (best === null || reception(partner) > reception(best)) { best = partner; }
    }
    return best ? best.rssiData : [NO_VALUE, NO_VALUE];
  },
  // select the RSSI values of all BidCos-RF devices anew, see getBidCosRssiData()
  refreshBidCosRssi: function()
  {
    for (var id in this.devices) {
      if (this.devices[id].rssiPartners) { this.devices[id].refreshBidCosRssi(); }
    }
  },
  // update the interface names of all devices from the loaded gateways and interfaces
  updateBidCosInterfaceNames: function()
  {
    for (var id in this.devices) {
      var device = this.devices[id];
      var names = this.loadIfNames({"interface": device.interfaceName, "address": device.address});
      if (names.displayName !== device.interfaceDisplayName || names.filterName !== device.interfaceFilterName) {
        device.updateInterfaceDisplayName(names.displayName, names.filterName);
      }
    }
  },
  // Reads the assignments of the devices and the gateways again, e.g. after the configuration was saved or a
  // request to assign a device failed, and updates the devices. The callback gets the devices rfd returned, those
  // of a later load if they could not be read or that one was faster.
  refreshBidCosGateways: function(callback)
  {
    var that = this;
    var load = this.startBidCosLoad();
    var changes = this.bidCosAssignmentChanges;
    if (callback) { this.bidCosRefreshes = (this.bidCosRefreshes || []).concat({load: load, callback: callback}); }
    homematic("Interface.listDevices", {"interface": "BidCos-RF"}, function(devices) {
      if (!Array.isArray(devices) || load < that.bidCosLoadApplied) { return; }
      // a device was assigned meanwhile, the answer may still contain its previous gateway
      if (changes !== that.bidCosAssignmentChanges) {
        if (load === that.bidCosLoads) { that.refreshBidCosGateways(); }
        return;
      }
      that.setBidCosDevices(devices, load);
      that.updateBidCosInterfaceNames();
      that.loadBidCosInterfaces();
      homematic("BidCoS_RF.getConfigurationRF", null, function(rfGateways) {
        if (!rfGateways || !rfGateways.interfaces || that.bidCosLoadApplied !== load) { return; }
        that.setBidCosGateways(rfGateways);
        that.updateBidCosInterfaceNames();
      });
    });
  },
  // read the assignments again if a refresh is not answered yet, e.g. as they could not be read
  retryBidCosRefreshes: function()
  {
    if ((this.bidCosRefreshes || []).length > 0) { this.refreshBidCosGateways(); }
  },
  // serial: the gateway the device was assigned to, keeps later updates of the device on it
  // roaming: whether the device may change the gateway, see getBidCosRssiData()
  updateInterfaceDisplayName:function(addr,gwName,serial,roaming) {
    var _this_ = this;
    if (serial) { this.bidCosAssignmentChanges = (this.bidCosAssignmentChanges || 0) + 1; }
    // the devices could not be read before, or the gateway was configured in another session after that:
    // rfd already returns the new assignment
    var unknownGateway = !!serial && (this.BidCosInterfaceSerials || []).indexOf(serial) === -1;
    if (unknownGateway) {
      this.clearBidCosInterfaces();
      this.refreshBidCosGateways();
    }
    if (serial) {
      if (!this.bidCosDevsByAddress) { this.bidCosDevsByAddress = Object.create(null); }
      var entry = this.bidCosDevsByAddress[addr];
      if (!entry) {
        // a device added after the list was read, or the list could not be read yet
        entry = {"address": addr};
        this.bidCosDevsByAddress[addr] = entry;
        if (this.allBidCosDevsList) { this.allBidCosDevsList.push(entry); }
      }
      entry["interface"] = serial;
      entry.roaming = (roaming === true);
      this.bidCosAssignedGateways = null;
    }
    for (var id in _this_.devices) {
      var device = _this_.devices[id];
      if (device.address === addr) {
        if (serial && this.allBidCosDevsList) {
          // the same names and filter entry as a reload of the gateways gives
          var names = this.loadIfNames({"interface": device.interfaceName, "address": device.address});
          device.updateInterfaceDisplayName(names.displayName, names.filterName);
        } else {
          device.updateInterfaceDisplayName(gwName);
        }
        if (serial && device.rssiPartners) { device.refreshBidCosRssi(); }
      }
    }
    // the other devices may use the new gateway as well, also if the gateways cannot be read now
    if (unknownGateway) { this.refreshBidCosRssi(); }
  },
  /**
   * Lädt die Geräteliste erneut
   **/
  reload: function(loader)
  {
    eQ3.HomeMatic.Event.subscribe("delete", function(type, data) {
      var address = data;
      var device = DeviceList.getDeviceByAddress(address);
      
      if (device) { DeviceList.removeDevice(device); }
    });
    RoomList.addEvent.add(this.m_addRoomHandler);
    RoomList.removeEvent.add(this.m_removeRoomHandler);
    SubsectionList.addEvent.add(this.m_addSubsectionHandler);
    SubsectionList.removeEvent.add(this.m_removeSubsectionHandler);
  
    var _loader_ = loader;
    var _this_   = this;
    var _ids_    = [];
    var current = 0;

    var typeCCU1 = "HM-CCU-1";
    
    var loadNext = function()
    {
      if (current < _ids_.length)
      {
        _this_.beginUpdateDevice(_ids_[current], loadNext);
        current++;
        _loader_.reportLoadingState(current / _ids_.length);
      }
      else
      {
        _loader_.ready();
      }
    };
    
    this.devices  = {};
    this.channels = {};
    this.groups   = {};
    // refresh the gateways and their assignments, they may have changed since the last load
    if (typeof this.BidCosGateways !== 'undefined') {
      this.loadBidCosGateways();
    }

    var self=this;
    homematic("Device.listAllDetail", null, function(deviceList) {
      // alert("after listAllDetail devices: " + deviceList);
      jQuery.each(deviceList, function (index, data) {
      // console.dir (data);
        if (data !== null && (data["type"] != typeCCU1))
        {
          var id = data["id"];
          var device = self.devices[id];
          var interfaceNames = self.loadIfNames(data);
          data["interface_displayname"] = interfaceNames.displayName;
          data["interface_filtername"] = interfaceNames.filterName;

          if (typeof(device) != "undefined")
          {
            device.update(data);
          }
          else
          {
            device =  new Device(data);
            self.devices[id] = device;
            self.addEvent.fire(this, {device: device});
          }
        }
      });
      loader.ready();
    });
/**
    homematic("Device.listAll", null, function(ids) {
      if (ids !== null)
      {
        _ids_ = ids;
        loadNext();
      }
      else
      {
        loader.ready();
      }
    });
  */
  },
  
  /**
   * Startet die Aktualisierung des Status aller Geräte.
   **/
  updateDeviceStatus:function()
  {
    var _this_ = this;

    // the devices or the gateways could not be read before, see getBidCosRssiData()
    if (typeof this.BidCosGateways !== 'undefined') {
      if (!this.allBidCosDevsList) { this.refreshBidCosGateways(); }
      else {
        if (!this.BidCosInterfaceSerials) { this.loadBidCosInterfaces(); }
        this.retryBidCosRefreshes();
      }
    }

    // channels and devices without a status since the start of the CCU: one request for all
    new Ajax.Request("/esp/system.htm?sid=" + SessionId, {
      postBody: ReGa.encode("string action = 'getPendingChannels';"),
      onComplete: function(t) {
        var response = (t && typeof(t.responseText) === 'string') ? t.responseText : '';
        // nothing but IDs, otherwise (e.g. an error page) nothing is marked
        if (!/^[0-9\s]*$/.test(response)) { response = ''; }
        var pendingIds = {};
        response.split(/\s+/).each(function(pendingId) {
          if (pendingId !== '') { pendingIds[pendingId] = true; }
        });
        for (var id in _this_.devices)
        {
          var device = _this_.devices[id];
          if (device !== null && typeof(device) !== 'undefined')
            device.updatePending(pendingIds);
        }
      }
    });

    homematic("Interface.rssiInfo", {"interface": "BidCos-RF"}, function(rssiInfo) {
      for (var id in _this_.devices)
      {
        var device = _this_.devices[id];
        if (device !== null && typeof(device) !== 'undefined' && device.interfaceName !== 'VirtualDevices')
        {
          homematic("Device.listStatus", {"id": device.id, "address": device.address, "interface": device.interfaceName}, function(data) {
            if (data !== null && typeof(data) !== 'undefined')
            {
              var id = data["ID"];
              if (id !== null && typeof(id) !== 'undefined')
              {
                var device = _this_.devices[id];
                if (device !== null && typeof(device) !== 'undefined')
                  device.updateStatus(data, rssiInfo);
              }
            }
          });
        }
      }
    });
  },

  /**
   * Startet die Akualisierung eines Geräts.
   **/
  beginUpdateDevice:function(id, callback)
  {
    var _this_ = this;
    var _callback_ = callback;
    
    homematic("Device.get", {"id": id}, function(data) { _this_.updateDevice(data, _callback_); });
  },
  
  /**
   * Liefert ein Gerät anhand seiner Id.
   **/
  getDevice: function(id)
  {
    return this.devices[id];
  },
  
  /**
   * Liefert ein Gerät anhand seiner Seriennummer.
   **/
  getDeviceByAddress: function(address)
  {
    for (var id in this.devices)
    {
      var device = this.devices[id];
      if (device.address == address)
      {
        return device;
      }
    }
    
    return undefined;
  },

  // Returns an array of devices matching typeName - typeName is something like 'HmIP-WGS-A"
  getDevicesByTypeName: function(typeName) {
    var arDevices = [];
    for (var id in this.devices)
    {
      var device = this.devices[id];
      if (device.typeName == typeName)
      {
        arDevices.push(device);
      }
    }
    return arDevices;
  },


  /**
   * Liefert eine Kanalgruppe anhand ihrer Id
   **/
  getChannelGroup: function(id)
  {
    return this.groups[id];
  },
  
  /**
   * Liefert einen Kanal anhand seiner Id.
   **/
  getChannel: function(id)
  {
    return this.channels[id];
  },
  
  /**
   * Liefert einen Kanal anhand seiner Seriennummer.
   **/
  getChannelByAddress: function(address)
  {
    for (var id in this.channels)
    {
      var channel = this.channels[id];
      if (channel.address == address)
      {
        return channel;
      }
    }
    
    return undefined;  
  },
  
  /**
   * Event-Handler. 
   * Wird aufgerufen, sobald ein Raum hinzugefügt wurde.
   **/
  m_onAddRoom: function(roomList, eventArgs)
  {
    var room = eventArgs.room;
    room.addChannelEvent.add(this.m_addChannelToRoomHandler);
    room.removeChannelEvent.add(this.m_removeChannelFromRoomHandler);
    
    room.channelIds.each(function(id) {
      var channel = DeviceList.getChannel(id);
      if (channel) { channel.addToRoom(room); }
    });
  },
  
  /**
   * Event-Handler.
   * Wird aufgerufen, sobald ein Raum gelöscht wurde.
   **/
  m_onRemoveRoom: function(roomList, eventArgs)
  {
    var room = eventArgs.room;
    room.addChannelEvent.add(this.m_addChannelToRoomHandler);
    room.removeChannelEvent.add(this.m_removeChannelFromRoomHandler);
    
    room.channelIds.each(function(id) {
      var channel = DeviceList.getChannel(id);
      if (channel) { channel.removeFromRoom(room); }
    });
  },
  
  /**
   * Event-Handler.
   * Wird aufgerufen, sobald ein Kanal einem Raum hinzugefügr wurde.
   **/
  m_onAddChannelToRoom: function(room, eventArgs)
  {
    var channel = this.channels[eventArgs.channelId];
    if (channel) { channel.addToRoom(room); } 
  },
  
  /**
   * Event-Handler.
   * Wird aufgerufen, sobald ein Kanal aus einem Raum entfernt wurde.
   **/
  m_onRemoveChannelFromRoom: function(room, eventArgs)
  {
    var channel = this.channels[eventArgs.channelId];
    if (channel) { channel.removeFromRoom(room); }
  },
  
  /**
   * Event-Handler.
   * Wird aufgerufen, sobald ein neues Gewerk hinzugefügt wurde.
   **/
  m_onAddSubsection: function(subsectionList, eventArgs)
  {
    var subsection = eventArgs.subsection;
    subsection.addChannelEvent.add(this.m_addChannelToSubsectionHandler);
    subsection.removeChannelEvent.add(this.m_removeChannelFromSubsectionHandler);
    
    subsection.channelIds.each(function(id) {
      var channel = DeviceList.getChannel(id);
      if (channel) { channel.addToSubsection(subsection); }
    });
  },
  
  /**
   * Event-Handler.
   * Wird aufgerufen, sobald ein Gewerk gelöscht wurde.
   **/
  m_onRemoveSubsection: function(subsectionList, eventArgs)
  {
    var subsection = eventArgs.subsection;
    subsection.addChannelEvent.add(this.m_addChannelToSubsectionHandler);
    subsection.removeChannelEvent.add(this.m_removeChannelFromSubsectionHandler);
    
    subsection.channelIds.each(function(id) {
      var channel = DeviceList.getChannel(id);
      if (channel) { channel.removeFromSubsection(subsection); }
    });  
  },
  
  /**
   * Event-Handler.
   * Wird aufgerufen, sobald ein Kanal einem Gewerk hinzugefügt wurde.
   **/
  m_onAddChannelToSubsection: function(subsection, eventArgs)
  {
    var channel = this.channels[eventArgs.channelId];
    if (channel) { channel.addToSubsection(subsection); } 
  },
  
  /**
   * Event-Handler.
   * Wird aufgerufen, sobald ein Kanal aus einem Gewerk entfernt wurde.
   **/
  m_onRemoveChannelFromSubsection: function(subsection, eventArgs)
  {
    var channel = this.channels[eventArgs.channelId];
    if (channel) { channel.removeFromSubsection(subsection); }
  }

});
