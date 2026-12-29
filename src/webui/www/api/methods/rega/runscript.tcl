##
# ReGa.runScript
# Führt ein HomeMatic-Script aus.
#
# Privilegstufe: ADMIN
#
# Parameter:
#   script: [string] HomeMatic Script
#   val:    [string] optional: Wert für $val$
#   this:   [string] optional: Wert für $this$ (ID des Programms)
#   src:    [string] optional: Wert für $src$ (ID des Auslösers)
#
# Rückgabewert: [string]
#   Ausgabe des HomeMatic Scripts
##

set script [hmscript_replacePlaceholders $args(script) args]

jsonrpc_response [json_toString [hmscript_run script]]
