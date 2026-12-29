##
# ReGa.runScriptWithVariables
# Führt ein HomeMatic-Script aus und liefert auch seine Variablen.
#
# Privilegstufe: ADMIN
#
# Parameter: wie ReGa.runScript
#   script: [string] HomeMatic Script
#   val:    [string] optional: Wert für $val$
#   this:   [string] optional: Wert für $this$ (ID des Programms)
#   src:    [string] optional: Wert für $src$ (ID des Auslösers)
#
# Rückgabewert: [object]
#   output:    [string] Ausgabe des HomeMatic Scripts
#   variables: [array]  Variablen des Scripts mit ihrem letzten Wert, in der
#                       Reihenfolge ihrer Deklaration:
#     name:  [string]
#     value: [string] als Text, von einem Objekt der Name; Leerraum am Anfang
#                     und Ende fehlt
##

set script [hmscript_replacePlaceholders $args(script) args]

foreach {output pairs} [hmscript_runWithVariables script] {}

set variables {}
foreach {name value} $pairs {
  lappend variables "{\"name\":[json_toString $name],\"value\":[json_toString $value]}"
}

jsonrpc_response "{\"output\":[json_toString $output],\"variables\":\[[join $variables ,]\]}"
