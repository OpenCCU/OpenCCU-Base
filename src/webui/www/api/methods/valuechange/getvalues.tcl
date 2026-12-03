##
# ValueChange.getValues
# Returns the current values of the objects of a client, e.g. to read all
# values after subscribing or after lost changes.
#
# Parameters:
#   _session_id_: [string] session ID which registered the client
#   client:       [string] ID of the client (ValueChange.subscribe)
#   ids:          [string|array] optional: IDs of subscribed objects, separated
#                 by commas, or "sysvars" (default: "sysvars")
#
# Result: [object] like ValueChange.poll (without time, lost is 0)
#
# Errors: 404 for an unknown client, 406 for an invalid argument
##

source [file join [file dirname [info script]] common.tcl]

set client [valuechange_client args]
set ids "sysvars"
if { [info exists args(ids)] && $args(ids) != "" } then {
  set ids [valuechange_ids $args(ids)]
}
set script "Write(dom.ClientGetSubscribedValues($client, \"$ids\"));"

jsonrpc_response [valuechange_result [hmscript_run script] $client]
