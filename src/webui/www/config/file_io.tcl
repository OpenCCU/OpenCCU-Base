#!/bin/tclsh

#*******************************************************************************
# file_io.tcl
# Einfache Datei-Operationen.
#
# Autor      : F. Werner
# Erstellt am: 15.04.2008
#
# Script History:
# 15.04.2008, F. Werner: Initial Release
#*******************************************************************************

################################################################################
# Funktionen und Prozeduren                                                    #
################################################################################

#*******************************************************************************
# saveToFile
# Speichert den Inhalt einer Variablen in eine Datei.
#
# Parameter:
#   file_name: Pfad und Name der Datei
#   content  : Name der Variablen, deren Inhalt gespeichert wird
#******************************************************************************* 
proc saveToFile { file_name content } {
  upvar $content file_content
  
  if { ![catch { open $file_name w } fd] } then {
    puts $fd $file_content
    close $fd
  }
}

#*******************************************************************************
# loadFromFile
# Gibt den Inhalt einer Variablen zurück.
#
# Falls die Datei nicht existiert oder aus anderen Gründen nicht geöffnet 
# werden kann, wird die leere Zeichenkette ("") zurückgegeben.
#
# Parameter:
#   file_name: Pfad und Name der Datei
#
# Rückgabewert:
#   Inhalt der Datei oder "", falls die Datei nicht geöffnet werden konnte.
#*******************************************************************************
proc loadFromFile { file_name } {
  set content ""
  set fd -1

  catch { set fd [open $file_name r] }
  if { 0 <= $fd } then {
    set content [read $fd]
    close $fd
  }
  return $content
}

#*******************************************************************************
# setVarInFile
# Setzt in einer Datei mit Zeilen der Form "Name=Wert" (z.B.
# /etc/config/rega.conf) nur die angegebenen Einträge. Alle anderen Zeilen,
# auch Kommentare, bleiben erhalten. Bei leerem Wert wird der Eintrag entfernt.
# Die Datei wird über eine temporäre Datei ersetzt: Schlägt das Schreiben fehl,
# bleibt sie unverändert.
#
# Parameter:
#   file_name: Pfad und Name der Datei
#   args     : Paare aus Name und neuem Wert ("", um den Eintrag zu entfernen)
#
# Rückgabewert:
#   "" oder eine Fehlermeldung
#*******************************************************************************
proc setVarInFile { file_name args } {
  set lines {}
  if { [file exists $file_name] } {
    set fd -1
    catch { set fd [open $file_name r] }
    if { $fd < 0 } { return "$file_name read error\n" }
    # binary: Umlaute in Kommentaren unverändert lassen
    fconfigure $fd -translation binary
    set failed [catch { set content [string trimright [read $fd] "\n"] }]
    catch { close $fd }
    if { $failed } { return "$file_name read error\n" }
    if { $content != "" } { set lines [split $content "\n"] }
  }
  foreach { varname value } $args {
    set kept {}
    foreach line $lines {
      if { ![regexp "^\[ \t\]*$varname\[ \t\]*=" $line] } { lappend kept $line }
    }
    if { $value != "" } { lappend kept "$varname=$value" }
    set lines $kept
  }
  if { [llength $lines] == 0 } {
    if { [catch { file delete $file_name }] } { return "$file_name delete error\n" }
    return ""
  }

  set tmp_name "$file_name.[pid].tmp"
  set fd -1
  if { [catch {
    set fd [open $tmp_name w]
    fconfigure $fd -translation binary
    puts $fd [join $lines "\n"]
    close $fd
    if { [file exists $file_name] } {
      file attributes $tmp_name -permissions [file attributes $file_name -permissions]
    }
    file rename -force -- $tmp_name $file_name
  }] } {
    catch { close $fd }
    catch { file delete -- $tmp_name }
    return "$file_name write error\n"
  }
  return ""
}

#*******************************************************************************
# testFile
# Ermittelt, ob eine Datei existiert.
#
# Parameter:
#   file_name: Pfad und Name der Datei
#
# Rückgabewert:
#   1, falls die Datei existiert
#   0, falls die Datei nicht geöffnet werden konnte
#*******************************************************************************
proc testFile { file_name } {
  set fd -1
  
  catch { set fd [open $file_name r] }
  if { 0 <= $fd } then {
    close $fd
    return 1
  } else {
    return 0
  }
}

#*******************************************************************************
# putFile
# Gibt den Inhalt einer Datei auf STDOUT aus.
#
# Die Datei wird Stückweise gelesen, um bei großen Dateien den 
# Speicherplatzbedarf zu minimieren.
#
# Parameter:
#   file_name: Pfad und Name der Datei
#*******************************************************************************
proc putFile { file_name } {
  set BUFSIZE 1024
  
  set fd -1
  catch { set fd [open $file_name r] }
  if { 0 <= $fd } {
    while { ![eof $fd] } {
      puts -nonewline [read $fd $BUFSIZE] 
    }
   close $fd
  }
}
