##
# CCU.setHttpsRedirectEnabled
#
# Sets automatic redirect from http to https enabled/disabled.
# Parameters: enabled:
#               Possible values:
#                       1: Redirect enabled 
#                       0: Redirect disabled 
#
# Return value:	True on success, null or false on error.
##

set enabled $args(enabled)
set file "/etc/config/httpsRedirectEnabled"

# "exec touch" and "exec rm" return an empty string, which is no boolean:
# the result is whether the file could be created or removed and is there
# or gone afterwards
if { $enabled == "true" } {
	set failed [catch { close [open $file a] }]
	if { !$failed && [file exists $file] } { jsonrpc_response true } else { jsonrpc_response false }
} elseif { $enabled == "false" } {
	set failed [catch { file delete -- $file }]
	if { !$failed && ![file exists $file] } { jsonrpc_response true } else { jsonrpc_response false }
} else {
	jsonrpc_response false
}
