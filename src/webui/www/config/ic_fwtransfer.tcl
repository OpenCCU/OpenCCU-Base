#!/bin/tclsh
# Progress of the transfer of firmware to HmIP devices.
#
# The XML-RPC interface only knows that a transfer runs (FIRMWARE_UPDATE_STATE),
# but not how far it is. The HmIP server writes that into its log, if the
# loggers of its update handlers are enabled in log4j2.xml. Lines that are not
# known are ignored: if the log has other texts, nothing but the state is shown.

set FWTRANSFER_LOG "/var/log/hmserver.log"

# selects the lines fwtransfer_parse needs
set FWTRANSFER_LINES {Handler .* for device\(s\)|(acknowledged|missed) .* Expected|is unreachable|duty cycle exceeds}

# an HmIP address in XML-RPC is the end of the SGTIN used in the log
set FWTRANSFER_ADDRESS_LENGTH 14

# Returns the lines of the log that belong to firmware transfers, oldest first.
# A transfer takes hours or days, so the rotated logs are read as well.
proc fwtransfer_readLog {} {
  global FWTRANSFER_LOG FWTRANSFER_LINES

  set files [lsort -dictionary -decreasing [glob -nocomplain "$FWTRANSFER_LOG.*"]]
  lappend files $FWTRANSFER_LOG

  set lines {}
  foreach file $files {
    # exec also fails if there is no such line in the file
    if {[string match "*.gz" $file]} {
      set failed [catch {exec zcat $file | grep -E $FWTRANSFER_LINES} text]
    } else {
      set failed [catch {exec grep -E $FWTRANSFER_LINES $file} text]
    }
    if {!$failed} {
      set lines [concat $lines [split $text "\n"]]
    }
  }
  return $lines
}

# Returns the address of the device with this SGTIN, "" if it is none.
proc fwtransfer_address {sgtin} {
  global FWTRANSFER_ADDRESS_LENGTH

  set sgtin [string trim $sgtin]
  if {![regexp {^[0-9A-Za-z]+$} $sgtin]} {
    return ""
  }
  return [string range $sgtin end-[expr {$FWTRANSFER_ADDRESS_LENGTH - 1}] end]
}

# Evaluates the lines of the log and sets in the array p_transfer for the
# address of each device:
#   <address>,state      running, paused or interrupted
#   <address>,reason     dutyCycle (paused), unreachable (interrupted) or ""
#   <address>,since      time of the last change of the state
#   <address>,bytes      position the device expects next, so a repeated part
#                        does not count twice
#   <address>,size       size of the firmware in bytes
#   <address>,confirmed  time of the last confirmation of the device
# bytes, size and confirmed are only set once the device has confirmed data.
proc fwtransfer_parse {lines p_transfer} {
  upvar $p_transfer transfer
  array set unreachable {}
  array set dutyCycle {}

  foreach line $lines {
    if {![regexp {^(\d{4})-(\d\d)-(\d\d) (\d\d:\d\d):\S+ \S+\.otau\.\S+ .*?AP ([^\s:]+): (.*)$} $line dummy year month day clock ap message]} {
      continue
    }
    set time "$day.$month.$year $clock"

    if {[regexp {Handler \S+ (started|continues|suspended|aborted) for device\(s\) \[([^\]]*)\]} $message dummy event devices]} {
      foreach sgtin [split $devices ","] {
        set address [fwtransfer_address $sgtin]
        if {$address == ""} { continue }

        set reason ""
        switch $event {
          "suspended" {
            set state "paused"
            if {[info exists dutyCycle($ap)]} { set reason "dutyCycle" }
          }
          "aborted" {
            set state "interrupted"
            if {[info exists unreachable($address)]} { set reason "unreachable" }
          }
          default {
            set state "running"
            catch {unset unreachable($address)}
            # the transfer of another firmware after a complete one
            if {$event == "started" && [fwtransfer_isComplete transfer $address]} {
              unset transfer($address,bytes) transfer($address,size) transfer($address,confirmed)
            }
          }
        }
        set transfer($address,state) $state
        set transfer($address,reason) $reason
        set transfer($address,since) $time
      }
      if {$event == "continues"} {
        catch {unset dutyCycle($ap)}
      }
    } elseif {[regexp {Device (\S+) (?:acknowledged|missed) .*Expected (\d+)(?: of image size (\d+))?} $message dummy sgtin bytes size]} {
      set address [fwtransfer_address $sgtin]
      if {$address == ""} { continue }

      # the size is not part of every line
      if {$size == ""} {
        if {![info exists transfer($address,size)]} { continue }
        set size $transfer($address,size)
      }
      # no octal numbers, no division by 0
      if {[scan $bytes %d bytes] != 1 || [scan $size %d size] != 1 || $size <= 0} { continue }

      if {![info exists transfer($address,state)]} {
        # the start is not part of the log any more
        set transfer($address,state) "running"
        set transfer($address,reason) ""
        set transfer($address,since) $time
      }
      set transfer($address,bytes) $bytes
      set transfer($address,size) $size
      set transfer($address,confirmed) $time
      catch {unset unreachable($address)}
    } elseif {[regexp {Device (\S+) is unreachable} $message dummy sgtin]} {
      set unreachable([fwtransfer_address $sgtin]) 1
    } elseif {[string first "duty cycle exceeds" $message] != -1} {
      set dutyCycle($ap) 1
    }
  }
}

# Whether the device has confirmed the whole firmware.
proc fwtransfer_isComplete {p_transfer address} {
  upvar $p_transfer transfer
  return [expr {[info exists transfer($address,bytes)] && $transfer($address,bytes) >= $transfer($address,size)}]
}

# Returns the HTML code with the progress of the transfer to a device, "" if it
# is not known. The log is read once per page.
proc fwtransfer_getHTML {address} {
  global fwtransfer

  if {![info exists fwtransfer(read)]} {
    set fwtransfer(read) 1
    fwtransfer_parse [fwtransfer_readLog] fwtransfer
  }

  # a complete transfer belongs to an earlier firmware: once this one is
  # complete, the state of the device is no longer that of a transfer
  if {![info exists fwtransfer($address,state)] || [fwtransfer_isComplete fwtransfer $address]} {
    return ""
  }

  set html ""
  if {[info exists fwtransfer($address,bytes)]} {
    set bytes $fwtransfer($address,bytes)
    set size $fwtransfer($address,size)
    append html "<div>[expr {wide($bytes) * 100 / $size}] % ($bytes / $size Bytes)</div>"
  }

  switch "$fwtransfer($address,state),$fwtransfer($address,reason)" {
    "paused,dutyCycle"        { set label "lblDeviceFwTransferPausedDutyCycle" }
    "paused,"                 { set label "lblDeviceFwTransferPaused" }
    "interrupted,unreachable" { set label "lblDeviceFwTransferUnreachable" }
    "interrupted,"            { set label "lblDeviceFwTransferInterrupted" }
    default                   { set label "" }
  }
  if {$label != ""} {
    append html "<div>\${$label} $fwtransfer($address,since)</div>"
  }

  if {[info exists fwtransfer($address,confirmed)]} {
    append html "<div>\${lblDeviceFwTransferConfirmed} $fwtransfer($address,confirmed)</div>"
  }
  if {$html != ""} {
    # the column is narrow and grows with its content
    set html "<div style=\"white-space:nowrap;\">$html</div>"
  }
  return $html
}
