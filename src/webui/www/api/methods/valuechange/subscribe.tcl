##
# ValueChange.subscribe
# Registers a client for the value changes of system variables (or other
# objects) as soon as they happen (long polling, see ValueChange.poll).
#
# Parameters:
#   _session_id_: [string] session ID (the client can only be used by it)
#   ids:          [string|array] optional: IDs of the objects, separated by
#                 commas, or "sysvars" for all system variables, also the ones
#                 created later (default: "sysvars")
#   maxWait:      [number] optional: maximum time a poll waits for changes in
#                 ms (default: 30000, at most 60000)
#   minWait:      [number] optional: minimum time a poll waits before it
#                 answers with the first change, to collect further ones, in ms
#                 (default: 0, at most maxWait)
#
# Result: [object]
#   client: [string] ID of the client for ValueChange.poll, .getValues and
#           .unsubscribe
#
# Errors: 409 if all clients of ReGaHss are in use, 406 for an invalid argument
##

source [file join [file dirname [info script]] common.tcl]

set ids "sysvars"
if { [info exists args(ids)] && $args(ids) != "" } then {
  set ids [valuechange_ids $args(ids)]
}
set maxWait [valuechange_int args maxWait $VALUECHANGE_MAX_WAIT_DEFAULT $VALUECHANGE_MAX_WAIT_LIMIT]
set minWait [valuechange_int args minWait 0 $maxWait]

set script "
integer c = dom.ClientRegisterPolling();
if (c > 0) {
  dom.ClientAddObjectIDs(c, \"$ids\");
  dom.ClientMaxResponseTime(c, $maxWait);
  dom.ClientMinResponseTime(c, $minWait);
}
Write(c);
"
set client [string trim [hmscript_run script]]

if { ![regexp {^[0-9]+$} $client] || $client == 0 } then {
  jsonrpc_error 409 "no free client"
}
valuechange_setOwner $client $args(_session_id_)

jsonrpc_response "\{\"client\":[json_toString $client]\}"
