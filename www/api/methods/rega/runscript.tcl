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

set script $args(script)

# The placeholders of the script of a program, replaced like ReGaHss does when
# a program executes its script (IseDestination): each occurrence of $val$,
# $this$ and $src$, one after the other in this order. Like
# system.SyntaxCheck(), only the given values which are not empty, e.g. the
# test values of the script editor of a program (OpenCCU/OpenCCU#764).
foreach {name placeholder} {val {$val$} this {$this$} src {$src$}} {
  if { [info exists args($name)] && $args($name) != "" } then {
    set script [string map [list $placeholder $args($name)] $script]
  }
}

jsonrpc_response [json_toString [hmscript_run script]]
