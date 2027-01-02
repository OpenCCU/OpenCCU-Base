##
# json.tcl
# JSON-Parser.
#
# Der Text einer Anfrage bleibt beim Parsen unverändert, die Prozeduren rücken
# nur die Position des nächsten Zeichens weiter. Den gelesenen Teil jeweils
# abzuschneiden, kopiert den ganzen Rest. Enthält er ein Zeichen außerhalb von
# ASCII, dauert das bei langen Anfragen viele Sekunden (OpenCCU/OpenCCU#5015).
##

##
# Liefert das erste Zeichen ab der Position, liest es jedoch nicht
##
proc json_preview { p_text p_pos {mode 0} } {
  upvar $p_text text $p_pos pos
  
  set c [string index $text $pos]
  if { ("-nospace" == $mode) && [string is space $c] } then {
    if { [regexp -start $pos -indices -- {\S} $text range] } then {
      set pos [lindex $range 0]
      set c   [string index $text $pos]
    } else {
      set c ""
    }
  }
  if { "" == $c } then { return -code error "unexpected end of text" }
  
  return $c
}

##
# Liest das erste Zeichen ab der Position
##
proc json_getc { p_text p_pos {mode 0} } {
  upvar $p_text text $p_pos pos
  
  set c [json_preview text pos $mode]
  incr pos
  
  return $c
}

##
# Parst ein JSON-Object in ein assoziatives Array
##
proc json_parse { text } {
  set pos 0
  return [json_parseObject text pos]
}

##
# Parst ein JSON-Object in ein assoziatives Array
##
proc json_parseObject { p_text p_pos } {
  upvar $p_text text $p_pos pos
  set object ""
  set c      ","
  
  if { "\{" != [json_getc text pos -nospace] } then {
    return -code error "\"\{\" expected"
  }
  
  if { "\}" != [json_preview text pos -nospace] } then {
    while { "," == $c } {
      set name  [json_parseString text pos]
      set c     [json_getc text pos -nospace]
      set value ""    
    
      if { ":" == $c } then {
        set value [json_parseValue text pos]
        set c     [json_getc text pos -nospace]
      }
      lappend object $name $value
    }
  } else {
    set c [json_getc text pos -nospace]
  }
  
  if { "\}" != $c } then {
    return -code error "\"\}\" expected"
  }
  
  return $object
}

##
# Parst ein JSON-Array in eine Liste
##
proc json_parseArray { p_text p_pos } {
  upvar $p_text text $p_pos pos
  set values ""
  set c      ","
  
  if { "\[" != [json_getc text pos -nospace] } then {
    return -code error "\"\[\" expected"
  }
    
  if { "\]" != [json_preview text pos -nospace] } then {
    while { "," == $c } {
      lappend values [json_parseValue text pos]
      set c [json_getc text pos -nospace]
    }
  } else {
    set c [json_getc text pos -nospace]
  }
  
  if { "\]" != $c } then {
    return -code error "\"\]\" expected, but \"$c\" found"
  }
  
  return $values  
}

##
# Parst einen JSON-Wert
# ACHTUNG: Rekursion
##
proc json_parseValue { p_text p_pos } {
  upvar $p_text text $p_pos pos
  set value ""
  
  switch -exact -- [json_preview text pos -nospace] {
    "\""    { set value [json_parseString text pos] }
    "\{"    { set value [json_parseObject text pos] }
    "\["    { set value [json_parseArray  text pos] }
    "n"     { set value [json_parseConstant text pos null] }
    "t"     { set value [json_parseConstant text pos true] }
    "f"     { set value [json_parseConstant text pos false] }
    default { set value [json_parseNumber text pos] }
  }
  
  return $value
}

##
# Parst eine Zeichenkette
#
# Alles bis zum nächsten Anführungszeichen oder Backslash wird in einem Stück
# übernommen.
##
proc json_parseString { p_text p_pos } {
  upvar $p_text text $p_pos pos
  set str ""
  
  if { "\"" != [json_getc text pos -nospace]} then {
    return -code error "\" expected"
  }
  
  while { [regexp -start $pos -indices -- {["\\]} $text range] } {
    set end [lindex $range 0]
    append str [string range $text $pos [expr {$end - 1}]]
    set pos [expr {$end + 1}]
    if { "\"" == [string index $text $end] } then { return $str }
    
    switch -exact -- [set c [json_getc text pos]] {
      "\"" { append str "\"" }
      "\\" { append str "\\" }
      "/"  { append str "/"  }
      "b"  { append str "\b" }
      "f"  { append str "\f" }
      "n"  { append str "\n" }
      "r"  { append str "\r" }
      "t"  { append str "\t" }
      "u"  { append str [json_parseUnicodeChar text pos] }
      default { return -code error "invalid escape code (\"\\$c\")" }
    }
  }
  
  return -code error "unexpected end of text"
}

##
# Parst einen JSON-Zahlenwert
##
proc json_parseNumber { p_text p_pos } {
  upvar $p_text text $p_pos pos
  
  set template {^-?(0|[1-9][0-9]*)(\.[0-9]+)?([eE][+-][0-9]+)?}
  
  # die Zeichen ab der Position, aus denen eine Zahl bestehen kann
  regexp -start $pos -- {[-+.0-9eE]*} $text chars
  if { ![regexp -- $template $chars number] } then {
    return -code error "number expected"
  }

  incr pos [string length $number]
  return $number  
}

##
# Parst eine Konstante
##
proc json_parseConstant { p_text p_pos const } {
  upvar $p_text text $p_pos pos
  
  set end [expr {$pos + [string length $const]}]
  if { $const != [string range $text $pos [expr {$end - 1}]] } then {
    return -code error "\"$const\" expected"
  }
  set pos $end
  return $const
}

##
# Parst ein Unicode-Zeichen, welches über \uXXXX angegeben wurde
##
proc json_parseUnicodeChar { p_text p_pos } {
  upvar $p_text text $p_pos pos
  
  set code [string range $text $pos [expr {$pos + 3}]]
  if { ![regexp -- {^[0-9a-fA-F]{4}$} $code] } then {
    return -code error "invalid escape code (\"\\u$code\")"
  }
  incr pos 4
  
  return [format %c [scan $code %x]]
}

##
# Codiert eine JSON-Zeichenkette
#
# JSON does not allow raw control characters (U+0000 to U+001F) in strings:
# besides the short escapes, they are written as \u00XX. The escape table is
# built once per request.
##
proc json_toString { str } {
  if { ![info exists ::json_string_map] } then {
    set map [list "\"" "\\\"" "\\" "\\\\" "/" "\\/"]
    for { set i 0 } { $i < 32 } { incr i } {
      switch -- $i {
        8       { set escape "\\b" }
        9       { set escape "\\t" }
        10      { set escape "\\n" }
        12      { set escape "\\f" }
        13      { set escape "\\r" }
        default { set escape [format "\\u%04x" $i] }
      }
      lappend map [format %c $i] $escape
    }
    set ::json_string_map $map
  }
  return "\"[string map $::json_string_map $str]\""
}
