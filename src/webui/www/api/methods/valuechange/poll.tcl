##
# ValueChange.poll
# Waits for the value changes of the objects of a client and returns all
# changes since the last poll, at once after the first change (see minWait of
# ValueChange.subscribe), else after maxWait without changes. A client which
# does not poll for twice maxWait is unregistered.
#
# Parameters:
#   _session_id_: [string] session ID which registered the client
#   client:       [string] ID of the client (ValueChange.subscribe)
#
# Result: [object]
#   changes: [array] the changes in their order, each with
#            id:    [string] ID of the object
#            time:  [string] local time of the change (YYYY-MM-DD hh:mm:ss)
#            value: [bool|number|string] the new value
#   lost:    [number] changes lost because the buffer of the client was full:
#            all values should be read again (e.g. ValueChange.getValues)
#
# Errors: 404 for an unknown client, e.g. unregistered after not polling or a
# restart of ReGaHss: the client has to subscribe again and read all values
##

source [file join [file dirname [info script]] common.tcl]

set client [valuechange_client args]
set script "Write(dom.ClientPollData($client));"

jsonrpc_response [valuechange_result [hmscript_run script] $client]
