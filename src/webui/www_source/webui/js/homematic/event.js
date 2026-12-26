/**
 * eQ3.HomeMatic.Event.js
 **/
 
/**
 * @fileOverview Ereignisse von der HomeMatic Zentrale
 * @author F. Werner (eQ-3)
 **/
 
if (!eQ3) { eQ3 = {}; }
if (!eQ3.HomeMatic) { eQ3.HomeMatic = {}; }

eQ3.HomeMatic.Event = Singleton.create({
  
  INTERVALL: 5,
  
  // time in milliseconds whenSubscribed() waits for the subscription at most
  SUBSCRIBE_TIMEOUT: 10000,
  
  initialize: function()
  {
    this.m_listeners = { };
    this.m_poll = this.poll.bind(this);

    this.m_dispatch = this.dispatch.bind(this);
    
    // A window opened by the WebUI has the same session, e.g. the one for
    // testing scripts: it would take the events from the WebUI.
    if (typeof isStandaloneWindow != "undefined") { return; }

    // asynchronous: this runs while webui.js is executed and must not block the page
    var self = this;
    this.m_isSubscribed = false;
    this.m_onSubscribed = [ ];
    var subscribed = function() {
      var callbacks = self.m_onSubscribed;
      
      self.m_isSubscribed = true;
      self.m_onSubscribed = [ ];
      for (var i = 0, len = callbacks.length; i < len; i++) { callbacks[i](); }
    };
    homematic("Event.subscribe", null, subscribed);
    // a request that is never answered must not keep the WebUI from starting
    window.setTimeout(function() { if (!self.m_isSubscribed) { subscribed(); } }, this.SUBSCRIBE_TIMEOUT);

    if ((typeof preventInterfaceCheck == "undefined") || (! preventInterfaceCheck)) {
      this.m_pe = new PeriodicalExecuter(this.m_poll, this.INTERVALL);
    }
  },
  
  /**
   * Calls a function when the request that subscribes to the events is
   * answered. What is read from the CCU after that is kept up to date by
   * the events; what is read before may miss a change.
   **/
  whenSubscribed: function(callback)
  {
    if (this.m_isSubscribed) { callback(); }
    else { this.m_onSubscribed.push(callback); }
  },
  
  poll: function(pe)
  {
    homematic("Event.poll", null, this.m_dispatch);
  },
  
  dispatch: function(events, error)
  {
    if (!error)
    {
      for (var i = 0, len = events.length; i < len; i++)
      {
        this.fire(events[i]);
      }
    }
  },
  
  stop: function()
  {
    this.m_pe.stop();
    homematic.send("Event.unsubscribe", null);
  },
  
  subscribe: function(eventType, listener)
  {
    var listeners = this.m_listeners[eventType];
    if (!listeners)
    {
      listeners = [];
      this.m_listeners[eventType] = listeners;
    }
    
    listeners.push(listener); 
  },

  unsubscribe: function(eventType, listener)
  {
    var listeners = this.m_listeners[eventType];
    
    if (listeners)
    {
      this.m_listeners[eventType] = listeners.without(listener);
    }
  },
  
  fire: function(event)
  {
    var type = event.type;
    var data = event.data; 
    var listeners = this.m_listeners[type];
    
    if (listeners)
    {
      listeners.each(function(listener) { listener(type, data); });
    }
  }
  
});