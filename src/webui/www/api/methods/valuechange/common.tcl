##
# common.tcl
# Common procedures of the ValueChange.* methods: long polling of the value
# changes of system variables (or other objects of ReGaHss) by clients, e.g.
# integrations of other systems (OpenCCU/OpenCCU#258). The methods use the
# client interface of ReGaHss (dom.ClientRegisterPolling(), ClientPollData(),
# ...) and return its answers as JSON.
##

# directory of the owners of the clients: a file per client ID containing the
# session ID which registered it, so that a session can only use its own
# clients (unless set before, e.g. by a test)
if { ![info exists VALUECHANGE_DIRECTORY] } then {
  set VALUECHANGE_DIRECTORY "/tmp/valuechange"
}

# default and maximum time a poll waits for changes [ms]
set VALUECHANGE_MAX_WAIT_DEFAULT 30000
set VALUECHANGE_MAX_WAIT_LIMIT   60000

##
# Returns the IDs of an argument (a string or a JSON array of IDs, or
# "sysvars" for all system variables) as a comma separated list for ReGaHss.
# Ends the method with an error for anything else, as the IDs are put into a
# ReGa script.
##
proc valuechange_ids { value } {
  set ids {}
  foreach id [split [join $value ","] ", \t\r\n"] {
    if { $id == "" } then { continue }
    if { ![regexp {^([0-9]+|sysvars)$} $id] } then {
      jsonrpc_error 406 "invalid argument (ids: $id)"
    }
    lappend ids $id
  }
  if { [llength $ids] == 0 } then {
    jsonrpc_error 406 "invalid argument (ids)"
  }
  return [join $ids ","]
}

##
# Returns an argument as a non-negative integer, the default if it is missing
# or empty, at most limit. Ends the method with an error for anything else.
##
proc valuechange_int { p_args name default limit } {
  upvar $p_args args
  if { ![info exists args($name)] || $args($name) == "" } then {
    return $default
  }
  set value $args($name)
  if { ![regexp {^[0-9]+$} $value] } then {
    jsonrpc_error 406 "invalid argument ($name: $value)"
  }
  set value [scan $value %d]
  if { $value > $limit } then { set value $limit }
  return $value
}

##
# Returns the file of the owner of a client.
##
proc valuechange_ownerFile { client } {
  global VALUECHANGE_DIRECTORY
  return [file join $VALUECHANGE_DIRECTORY $client]
}

##
# Records the session which registered a client, and removes the records of
# clients not used for an hour (ReGaHss removes a client which does not poll
# for twice its maximum response time).
##
proc valuechange_setOwner { client sid } {
  global VALUECHANGE_DIRECTORY
  file mkdir $VALUECHANGE_DIRECTORY
  set now [clock seconds]
  foreach f [glob -nocomplain -directory $VALUECHANGE_DIRECTORY *] {
    catch {
      if { [file mtime $f] < $now - 3600 } then { file delete -force -- $f }
    }
  }
  set fd [open [valuechange_ownerFile $client] w]
  puts -nonewline $fd $sid
  close $fd
}

##
# Returns the client of the argument "client" if it was registered by the
# session of the request (and marks it as used), else ends the method with
# the error "unknown client".
##
proc valuechange_client { p_args } {
  upvar $p_args args
  set client $args(client)
  if { ![regexp {^[0-9]+$} $client] } then {
    jsonrpc_error 404 "unknown client"
  }
  set owner ""
  catch {
    set fd [open [valuechange_ownerFile $client] r]
    set owner [read $fd]
    close $fd
  }
  if { $owner == "" || $owner != $args(_session_id_) } then {
    jsonrpc_error 404 "unknown client"
  }
  catch { file mtime [valuechange_ownerFile $client] [clock seconds] }
  return $client
}

##
# Removes the record of the owner of a client.
##
proc valuechange_removeOwner { client } {
  catch { file delete -force -- [valuechange_ownerFile $client] }
}

##
# Replaces the XML entities of a value of ReGaHss.
##
proc valuechange_unescape { value } {
  return [string map {&lt; < &gt; > &quot; \" &apos; ' &amp; &} $value]
}

##
# Returns a value of ReGaHss as JSON according to its value type: a logic
# value as true or false, a number as number and anything else as string.
##
proc valuechange_value { valtype value } {
  set value [valuechange_unescape $value]
  switch -- $valtype {
    2 {
      if { $value == "true" || $value == "1" } then { return true }
      return false
    }
    4 - 16 {
      if { [regexp {^-?[0-9]+(\.[0-9]+)?([eE][-+]?[0-9]+)?$} $value] } then {
        return $value
      }
    }
  }
  return [json_toString $value]
}

##
# Returns the answer of ClientPollData() or ClientGetSubscribedValues() of
# ReGaHss as JSON object {"changes": [{"id", "time", "value"}, ...], "lost": n}.
# An answer of an unknown client (e.g. unregistered after not polling for
# twice its maximum response time or after a restart of ReGaHss) ends the
# method with the error "unknown client".
##
proc valuechange_result { data client } {
  if { [regexp {<error>([^<]*)</error>} $data -> error] } then {
    if { $error == "unknown client" } then {
      valuechange_removeOwner $client
      jsonrpc_error 404 "unknown client"
    }
    jsonrpc_error 500 "ReGaHss: [valuechange_unescape $error]"
  }
  if { ![regexp {<polldata>} $data] } then {
    jsonrpc_error 500 "ReGaHss: invalid answer"
  }
  set lost 0
  regexp {<lost>([0-9]+)</lost>} $data -> lost
  set changes {}
  foreach {-> obj} [regexp -all -inline {<obj>(.*?)</obj>} $data] {
    set id ""
    set valtype ""
    set ts ""
    set value ""
    regexp {<dpid>([0-9]+)</dpid>} $obj -> id
    regexp {<valtype>([0-9]+)</valtype>} $obj -> valtype
    regexp {<ts>([^<]*)</ts>} $obj -> ts
    regexp {<value>([^<]*)</value>} $obj -> value
    set change "\{\"id\":[json_toString $id]"
    if { $ts != "" } then { append change ",\"time\":[json_toString $ts]" }
    append change ",\"value\":[valuechange_value $valtype $value]\}"
    lappend changes $change
  }
  return "\{\"changes\":\[[join $changes ","]\],\"lost\":$lost\}"
}
