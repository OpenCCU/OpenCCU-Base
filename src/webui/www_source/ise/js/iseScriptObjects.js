/**
 * iseScriptObjects.js
 * Names of the system variables, devices, channels and data points of the
 * CCU for the script dialogs: suggestions of the script editor while typing
 * (option objectNames of CCUCodeMirror6.fromTextArea) and the search of the
 * live log (iseScriptLiveLog). All names are read by one request, when they
 * are needed first, and kept until forget() or for MAX_AGE; the data points
 * of a channel by one more.
 **/

iseScriptObjects = {

  /**
   * How long the names are kept (ms), and the time until they are requested
   * again after a failed request.
   **/
  MAX_AGE: 300000,
  RETRY_PAUSE: 30000,

  VARIABLE: "V",
  CHANNEL:  "C",
  DEVICE:   "D",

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
    '}\n',

  /* kind of the objects of a list that has names to suggest */
  KIND_OF_LIST: {ID_SYSTEM_VARIABLES: "V", ID_CHANNELS: "C", ID_DEVICES: "D"},

  m_objects: null,     // see load()
  m_time: 0,           // when they were read, or their request failed
  m_hasFailed: false,
  m_callbacks: null,   // of the request that is on its way
  m_generation: 0,     // increased by forget()
  m_datapoints: {},    // ID of a channel: its data points

  /* discards the names, e.g. after a script which may have changed them */
  forget: function()
  {
    this.m_generation++;
    this.m_objects = null;
    this.m_hasFailed = false;
    this.m_datapoints = {};
  },

  /**
   * Calls callback with all objects sorted by name, [{kind, id, name,
   * address}], address is "" for a system variable, or with null if they
   * could not be read.
   **/
  load: function(callback)
  {
    var _this_ = this;
    var age = new Date().getTime() - this.m_time;
    if (this.m_objects && (age < this.MAX_AGE)) { callback(this.m_objects); return; }
    if (this.m_hasFailed && (age < this.RETRY_PAUSE)) { callback(null); return; }
    // one request at a time; after forget() the names may be older than wanted
    if (this.m_callbacks && (this.m_callbacks.generation === this.m_generation)) { this.m_callbacks.push(callback); return; }

    var generation = this.m_generation;
    var callbacks = [callback];
    callbacks.generation = generation;
    this.m_callbacks = callbacks;
    this.m_request(this.SCRIPT, function(lines) {
      var objects = lines && lines.filter(function(fields) { return fields.length >= 3; }).map(function(fields) {
        return {kind: fields[0], id: fields[1], name: unescape(fields[2]), address: unescape(fields[3] || "")};
      });
      if (objects) {
        var key = function(object) { return object.name.toLowerCase(); };
        objects.sort(function(a, b) { return key(a) < key(b) ? -1 : (key(a) > key(b) ? 1 : 0); });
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
    var _this_ = this;
    var generation = this.m_generation;
    if (this.m_datapoints[id]) { callback(this.m_datapoints[id]); return; }
    this.m_request(
      'string id;\n' +
      'object c = dom.GetObject(' + parseInt(id, 10) + ');\n' +
      'if (c) {\n' +
      '  foreach (id, c.DPs().EnumIDs()) {\n' +
      '    object o = dom.GetObject(id);\n' +
      '    if (o) { WriteLine(id # "\\t" # o.Name().StrValueByIndex(".", 2).UriEncode()); }\n' +
      '  }\n' +
      '}\n',
      function(lines) {
        var datapoints = lines && lines.filter(function(fields) { return fields[1]; }).map(function(fields) {
          return {id: fields[0], name: unescape(fields[1])};
        });
        if (datapoints && (generation === _this_.m_generation)) { _this_.m_datapoints[id] = datapoints; }
        callback(datapoints);
      });
  },

  /* executes a script and calls callback with its lines, split at the tabs, or with null */
  m_request: function(script, callback)
  {
    homematic("ReGa.runScript", {script: script}, function(response, error) {
      callback(error !== null ? null : iseScriptObjects.getLines(response));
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
   **/
  loadNames: function(list, callback)
  {
    var kind = this.KIND_OF_LIST[list];
    if (list && !kind) { callback(null); return; }
    this.load(function(objects) {
      if (!objects) { callback(null); return; }
      var counts = {};
      objects.forEach(function(object) { counts["$" + object.name] = (counts["$" + object.name] || 0) + 1; });
      callback(objects.filter(function(object) { return object.name && (!list || (object.kind === kind)); }).map(function(object) {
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

  /* icon of a suggestion */
  TYPE_OF_KIND: {V: "variable", C: "property", D: "class"},

  /* e.g. "Kanal ABC1234567:1" */
  getDetail: function(object)
  {
    var key = {V: "lblSystemVariable", C: "thChannel", D: "dialogScriptDevice"}[object.kind];
    return translateKey(key) + (object.address ? " " + object.address : "");
  }

};
