##
# ValueChange.unsubscribe
# Unregisters a client of ValueChange.subscribe.
#
# Parameters:
#   _session_id_: [string] session ID which registered the client
#   client:       [string] ID of the client
#
# Result: [bool] true if the client was unregistered
#
# Errors: 404 for an unknown client
##

source [file join [file dirname [info script]] common.tcl]

set client [valuechange_client args]
set script "Write(dom.ClientUnregisterPolling($client));"
set result [string trim [hmscript_run script]]
valuechange_removeOwner $client

if { $result == "true" } then {
  jsonrpc_response true
} else {
  jsonrpc_response false
}
