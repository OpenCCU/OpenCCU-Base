##
# Save configured BidCoS-RF interfaces and approved serial replacements
# together. rfd reads the replacements after it loads the new interfaces.
##

set configPath /etc/config/rfd.conf
set temporaryPath "$configPath.[pid].[clock clicks].new"
set result false
set input {}
set output {}
set temporaryCreated 0
if {![catch {
  set input [open $configPath r]
  set header {}
  set section 0
  set oldSerial {}
  set oldSources {}
  array set previous {}
  while {[gets $input line] >= 0} {
    # rfd and the getter also accept a comment behind the section name
    if {[regexp {^\s*\[Interface ([1-9][0-9]*)\]} $line dummy index]} {
      if {$oldSerial ne {}} { set previous($oldSerial) $oldSources }
      set section $index
      set oldSerial {}
      set oldSources {}
    } elseif {[regexp {^\s*#\s*\[Interface [1-9][0-9]*\]} $line]} {
      # A commented out interface section (e.g. a disabled HM-CFG-USB) ends the
      # header as before; its lines are not written back.
      if {$oldSerial ne {}} { set previous($oldSerial) $oldSources }
      set section -1
      set oldSerial {}
      set oldSources {}
    }
    if {!$section} {
      append header $line "\n"
    } elseif {[regexp {^\s*Serial Number\s*=\s*(\S+)} $line dummy value]} {
      set oldSerial $value
    } elseif {[regexp {^\s*Migrate From\s*=\s*(.*)$} $line dummy value]} {
      set oldSources [regexp -all -inline {[A-Za-z0-9]+} $value]
    }
  }
  if {$oldSerial ne {}} { set previous($oldSerial) $oldSources }
  close $input
  set input {}

  array set configured {}
  foreach entry $args(interfaces) {
    array set interface $entry
    foreach field {type userName serialNumber encryptionKey ipAddress} {
      if {[regexp {[\r\n\x00]} [array_getValue interface $field]]} { error {invalid interface field} }
    }
    set serial [array_getValue interface serialNumber]
    if {$serial ne {} && [info exists configured($serial)]} { error {duplicate gateway serial number} }
    set configured($serial) 1
    array_clear interface
  }

  set output [open $temporaryPath {WRONLY CREAT EXCL} 0600]
  set temporaryCreated 1
  puts $output $header
  set index 0
  foreach entry $args(interfaces) {
    array set interface $entry
    set serial [array_getValue interface serialNumber]
    set source [array_getValue interface migrateFrom]
    set sources {}
    if {$source ne {}} {
      if {![regexp {^[A-Za-z0-9]{10}$} $source] ||
          ![regexp {^[A-Za-z0-9]{10}$} $serial] ||
          ![info exists previous($source)] || [info exists configured($source)] ||
          [info exists previous($serial)]} {
        error {invalid gateway replacement}
      }
      set sources [linsert $previous($source) 0 $source]
    } elseif {[info exists previous($serial)]} {
      set sources $previous($serial)
    }

    puts $output "\[Interface [incr index]\]"
    puts $output "Type = [array_getValue interface type]"
    puts $output "Name = [array_getValue interface userName]"
    puts $output "Serial Number = $serial"
    puts $output "Encryption Key = [array_getValue interface encryptionKey]"
    set ip [array_getValue interface ipAddress]
    if {$ip ne {}} { puts $output "IP Address = $ip" }

    set eligible {}
    foreach old $sources {
      if {[regexp {^[A-Za-z0-9]{10}$} $old] && ![info exists configured($old)] &&
          [lsearch -exact $eligible $old] < 0} {
        lappend eligible $old
      }
    }
    if {[llength $eligible]} { puts $output "Migrate From = [join $eligible { }]" }
    puts $output {}
    array_clear interface
  }
  close $output
  set output {}
  file rename -force -- $temporaryPath $configPath
  set result true
}]} {
  set result true
}
if {$input ne {}} { catch {close $input} }
if {$output ne {}} { catch {close $output} }
if {$temporaryCreated && !$result} { catch {file delete -- $temporaryPath} }
jsonrpc_response $result
