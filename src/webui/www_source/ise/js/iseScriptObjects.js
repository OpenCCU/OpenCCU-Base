/**
 * iseScriptObjects.js
 * Names of the system variables, devices, channels, data points, programs,
 * rooms and functions of the CCU for the script dialogs: suggestions of the
 * script editor while typing (option objectNames of
 * CCUCodeMirror6.fromTextArea) and the search of the live log
 * (iseScriptLiveLog). All names are read by one request, when they
 * are needed first, and kept until forget() or for MAX_AGE; the data points
 * of a channel and the full names of all data points by one more each.
 **/

iseScriptObjects = {

  /**
   * How long the names are kept (ms), and the time until they are requested
   * again after a failed request.
   **/
  MAX_AGE: 300000,
  RETRY_PAUSE: 30000,

  /**
   * A request that is not answered for this time (ms) has failed.
   **/
  REQUEST_TIMEOUT: 40000,

  VARIABLE: "V",
  CHANNEL:  "C",
  DEVICE:   "D",
  PROGRAM:  "P",
  ROOM:     "R",
  FUNCTION: "F",

  /**
   * Writes a line per object: its kind, ID and name, and the address of a
   * channel or device. The names are user texts: UriEncode() leaves neither
   * a tab nor a line break in them.
   **/
  SCRIPT:
    'string id;\n' +
    'foreach (id, dom.GetObject(ID_SYSTEM_VARIABLES).EnumIDs()) {\n' +
    '  object o = dom.GetObject(id);\n' +
    '  if (o) { WriteLine("V\\t" # id # "\\t" # o.Name().UriEncode()); }\n' +
    '}\n' +
    'foreach (id, dom.GetObject(ID_CHANNELS).EnumIDs()) {\n' +
    '  object o = dom.GetObject(id);\n' +
    '  if (o) { WriteLine("C\\t" # id # "\\t" # o.Name().UriEncode() # "\\t" # o.Address().UriEncode()); }\n' +
    '}\n' +
    'foreach (id, dom.GetObject(ID_DEVICES).EnumIDs()) {\n' +
    '  object o = dom.GetObject(id);\n' +
    '  if (o) { WriteLine("D\\t" # id # "\\t" # o.Name().UriEncode() # "\\t" # o.Address().UriEncode()); }\n' +
    '}\n' +
    // (without the system internal ones, like the program list)
    'foreach (id, dom.GetObject(ID_PROGRAMS).EnumEnabledIDs()) {\n' +
    '  object o = dom.GetObject(id);\n' +
    '  if (o) { WriteLine("P\\t" # id # "\\t" # o.Name().UriEncode()); }\n' +
    '}\n' +
    'foreach (id, dom.GetObject(ID_ROOMS).EnumIDs()) {\n' +
    '  object o = dom.GetObject(id);\n' +
    '  if (o) { WriteLine("R\\t" # id # "\\t" # o.Name().UriEncode()); }\n' +
    '}\n' +
    'foreach (id, dom.GetObject(ID_FUNCTIONS).EnumIDs()) {\n' +
    '  object o = dom.GetObject(id);\n' +
    '  if (o) { WriteLine("F\\t" # id # "\\t" # o.Name().UriEncode()); }\n' +
    '}\n',

  /* writes the names of all data points in one line, e.g. "BidCos-RF.ABC1234567:1.STATE", separated by tabs */
  DATAPOINTS_SCRIPT: 'WriteLine(dom.GetObject(ID_DATAPOINTS).EnumUsedNames().UriEncode());',

  /* interface, address of the channel and parameter of a data point; other objects of the list have no such name */
  DATAPOINT_PATTERN: /^[^.]+\.(.+:\d+)\.[^.]+$/,

  /* kind of the objects of a list that has names to suggest */
  KIND_OF_LIST: {ID_SYSTEM_VARIABLES: "V", ID_CHANNELS: "C", ID_DEVICES: "D",
                 ID_PROGRAMS: "P", ID_ROOMS: "R", ID_FUNCTIONS: "F"},

  /* kinds after all others for dom.GetObject("name"): the preset names of rooms and functions start with "$" and would fill the visible part of the list */
  LAST_KINDS: ["P", "R", "F"],

  /* types of the objects in scripts/codemirror6/rega-language.json */
  LANGUAGE_TYPES: {V: "variable", C: "channel", D: "device", P: "program", R: "room", F: "function"},
  DATAPOINT_LANGUAGE_TYPE: "datapoint",

  // false: nothing is requested, e.g. while the window of the editor is locked
  isEnabled: true,

  m_objects: null,     // see load()
  m_time: 0,           // when they were read, or their request failed
  m_hasFailed: false,
  m_callbacks: null,   // of the request that is on its way
  m_generation: 0,     // increased by forget()
  m_datapoints: {},    // ID of a channel: its data points, ID_DATAPOINTS: the names of all
  m_waiting: {},       // the same keys: callbacks of a request that is on its way

  /* discards the names, e.g. after a script which may have changed them */
  forget: function()
  {
    this.m_generation++;
    this.m_objects = null;
    this.m_hasFailed = false;
    this.m_datapoints = {};
    this.m_waiting = {};
  },

  /**
   * Calls callback with all objects sorted by name, [{kind, id, name,
   * address}], address is "" for all but channels and devices, or with null
   * if they could not be read.
   **/
  load: function(callback)
  {
    var _this_ = this;
    var age = new Date().getTime() - this.m_time;
    if (this.m_objects && (age < this.MAX_AGE)) { callback(this.m_objects); return; }
    if (this.m_hasFailed && (age < this.RETRY_PAUSE)) { callback(null); return; }
    // one request at a time; after forget() the names may be older than wanted
    if (this.m_callbacks && (this.m_callbacks.generation === this.m_generation)) { this.m_callbacks.push(callback); return; }

    this.m_datapoints = {}; // as old as the names
    var generation = this.m_generation;
    var callbacks = [callback];
    callbacks.generation = generation;
    this.m_callbacks = callbacks;
    this.m_request(this.SCRIPT, function(lines) {
      var objects = lines && lines.filter(function(fields) { return fields.length >= 3; }).map(function(fields) {
        return {kind: fields[0], id: fields[1], name: unescape(fields[2]), address: unescape(fields[3] || "")};
      });
      if (objects) {
        // "Kanal:2" before "Kanal:10", without regard to case
        var collator = new Intl.Collator(undefined, {numeric: true, sensitivity: "base"});
        objects.sort(function(a, b) { return collator.compare(a.name, b.name); });
      }
      if (generation === _this_.m_generation) {
        _this_.m_objects = objects;
        _this_.m_hasFailed = (objects === null);
        _this_.m_time = new Date().getTime();
      }
      if (_this_.m_callbacks === callbacks) { _this_.m_callbacks = null; }
      callbacks.forEach(function(callback) { callback(objects); });
    });
  },

  /**
   * Calls callback with the data points of the channel with an ID,
   * [{id, name}], name is the parameter (e.g. "STATE"), or with null.
   **/
  loadChannel: function(id, callback)
  {
    this.m_loadOnce(id,
      'string id;\n' +
      'object c = dom.GetObject(' + parseInt(id, 10) + ');\n' +
      'if (c) {\n' +
      '  foreach (id, c.DPs().EnumIDs()) {\n' +
      '    object o = dom.GetObject(id);\n' +
      '    if (o) { WriteLine(id # "\\t" # o.Name().StrValueByIndex(".", 2).UriEncode()); }\n' +
      '  }\n' +
      '}\n',
      function(lines) {
        return lines.filter(function(fields) { return fields[1]; }).map(function(fields) {
          return {id: fields[0], name: unescape(fields[1])};
        });
      }, callback);
  },

  /**
   * Calls callback with the names of all data points, [{name, address}],
   * address is the one of the channel, or with null.
   **/
  loadAllDatapoints: function(callback)
  {
    var _this_ = this;
    this.m_loadOnce("ID_DATAPOINTS", this.DATAPOINTS_SCRIPT, function(lines) {
      var datapoints = [];
      unescape(lines.length > 0 ? lines[0][0] : "").split("\t").forEach(function(name) {
        var match = _this_.DATAPOINT_PATTERN.exec(name);
        if (match) { datapoints.push({name: name, address: match[1]}); }
      });
      return datapoints;
    }, callback);
  },

  /* calls callback with what parse(lines) makes of a script, kept in m_datapoints, or with null */
  m_loadOnce: function(key, script, parse, callback)
  {
    var _this_ = this;
    var generation = this.m_generation;
    var waiting = this.m_waiting;
    if (this.m_datapoints[key]) { callback(this.m_datapoints[key]); return; }
    if (waiting[key]) { waiting[key].push(callback); return; }
    var callbacks = waiting[key] = [callback];
    this.m_request(script, function(lines) {
      var result = lines && parse(lines);
      delete waiting[key];
      if (result && (generation === _this_.m_generation)) { _this_.m_datapoints[key] = result; }
      callbacks.forEach(function(callback) { callback(result); });
    });
  },

  /* executes a script and calls callback once with its lines, split at the tabs, or with null */
  m_request: function(script, callback)
  {
    if (!this.isEnabled) { callback(null); return; }
    var isDone = false;
    var done = function(lines) {
      if (isDone) { return; } // answered after REQUEST_TIMEOUT
      isDone = true;
      window.clearTimeout(timeout);
      callback(iseScriptObjects.isEnabled ? lines : null); // disabled meanwhile
    };
    var timeout = window.setTimeout(function() { done(null); }, this.REQUEST_TIMEOUT);
    homematic("ReGa.runScript", {script: script}, function(response, error) {
      done(error !== null ? null : iseScriptObjects.getLines(response));
    });
  },

  getLines: function(response)
  {
    return String(response).split(/\r?\n/).filter(function(line) { return line !== ""; }).map(function(line) {
      return line.split("\t");
    });
  },

  /*##########################################################################
    Suggestions of the script editor, see objectCompletion() in
    scripts/codemirror6/entry.js
    ##########################################################################*/

  /**
   * Calls callback with the names for dom.GetObject("name"), or for
   * dom.GetObject(list).Get("name"). A name that several objects have gives
   * only one of them, so dom.GetObject() gets the ID of the chosen one.
   * Without list, those of LAST_KINDS come last.
   **/
  loadNames: function(list, callback)
  {
    if (list === "ID_DATAPOINTS") { this.m_loadDatapointNames(callback); return; }
    var kind = this.KIND_OF_LIST[list];
    if (list && !kind) { callback(null); return; }
    this.load(function(objects) {
      if (!objects) { callback(null); return; }
      var counts = {};
      objects.forEach(function(object) { counts["$" + object.name] = (counts["$" + object.name] || 0) + 1; });
      var isLast = function(object) { return iseScriptObjects.LAST_KINDS.indexOf(object.kind) >= 0; };
      var named = objects.filter(function(object) { return object.name && (!list || (object.kind === kind)); });
      var sorted = named.filter(function(object) { return !isLast(object); }).concat(named.filter(isLast));
      callback(sorted.map(function(object) {
        var isAmbiguous = !list && (counts["$" + object.name] > 1);
        return {
          name: object.name,
          detail: iseScriptObjects.getDetail(object) + (isAmbiguous ? ", ID " + object.id : ""),
          type: iseScriptObjects.TYPE_OF_KIND[object.kind],
          insert: isAmbiguous ? object.id : null
        };
      }));
    });
  },

  /* loadNames() for the list of data points, with the name of the channel of each */
  m_loadDatapointNames: function(callback)
  {
    var _this_ = this;
    this.load(function(objects) {
      var channels = {};
      (objects || []).forEach(function(object) {
        if (object.kind === iseScriptObjects.CHANNEL) { channels["$" + object.address] = object.name; }
      });
      _this_.loadAllDatapoints(function(datapoints) {
        callback(datapoints && datapoints.map(function(datapoint) {
          return {name: datapoint.name, detail: channels["$" + datapoint.address] || "", type: "property", insert: null};
        }));
      });
    });
  },

  /* calls callback with the parameters for DPByHssDP("name") of a channel ({list, name}, see loadNames) */
  loadDatapoints: function(channel, callback)
  {
    this.load(function(objects) {
      var found = (objects || []).find(function(object) {
        return (object.kind === iseScriptObjects.CHANNEL) &&
          ((object.name === channel.name) || (!channel.list && (object.id === channel.name)));
      });
      if (!found) { callback(null); return; }
      iseScriptObjects.loadChannel(found.id, function(datapoints) {
        callback(datapoints && datapoints.map(function(datapoint) {
          return {name: datapoint.name, detail: "", type: "property", insert: null};
        }));
      });
    });
  },

  /* calls callback with the language type of the object with a name or ID, or with null if it is not known or ambiguous */
  loadKind: function(name, callback)
  {
    if (this.DATAPOINT_PATTERN.test(name)) { callback(this.DATAPOINT_LANGUAGE_TYPE); return; }
    this.load(function(objects) {
      var kinds = {};
      (objects || []).forEach(function(object) {
        if ((object.name === name) || (object.id === name)) { kinds[object.kind] = true; }
      });
      var found = Object.keys(kinds);
      callback(found.length === 1 ? iseScriptObjects.LANGUAGE_TYPES[found[0]] : null);
    });
  },

  /* icon of a suggestion */
  TYPE_OF_KIND: {V: "variable", C: "property", D: "class", P: "function", R: "namespace", F: "namespace"},

  /* the key of a preset name, e.g. of the room "${roomKitchen}" */
  NAME_KEY_PATTERN: /^\$\{(\w+)\}$/,

  /* e.g. "Kanal ABC1234567:1", or "Raum K\u00FCche" for the preset name "${roomKitchen}" */
  getDetail: function(object)
  {
    var key = {V: "lblSystemVariable", C: "thChannel", D: "dialogScriptDevice",
               P: "lblProgram", R: "thRoom", F: "thFunc"}[object.kind];
    var presetName = this.NAME_KEY_PATTERN.exec(object.name);
    var hint = presetName ? translateKey(presetName[1]) : object.address;
    return translateKey(key) + (hint ? " " + hint : "");
  }

};
