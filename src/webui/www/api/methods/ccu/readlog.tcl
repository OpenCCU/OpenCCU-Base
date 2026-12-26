##
# CCU.readLog
# Reads the log files of the CCU for the window "error log"
# (/webui/errorlog.htm): the end of each file at first, afterwards only what
# was added since the last call.
#
# Parameters:
#   _session_id_: [string] session ID
#   positions:    [object] name of a log file -> "<id>:<position>" as returned
#                 by the last call; empty for the first call. Names that are
#                 not offered and invalid positions are ignored.
#   before:       [object] optional: name of a log file -> its "start" of an
#                 earlier call, to read the lines before it
#
# Result: [object]
#   now:   [string] local time of the CCU (YYYY-MM-DD hh:mm:ss)
#   files: [array] the log files, each with
#          name:      [string] file name without its directory
#          position:  [string] "<id>:<position>" for the next call
#          start:     [string] "<id>:<position>" of the beginning of text
#          restarted: [bool] the text does not continue the last call (first
#                     call, or the file was rotated)
#          truncated: [bool] older lines in the file are left out
#          more:      [bool] the file holds more complete lines
#          text:      [string] complete lines; every character is one byte of
#                     the file, the encoding of the logs is not known
#   older: [array] the lines asked for with before, for each file name, start,
#          truncated and text as above; files that were rotated are left out
##

set LOG_DIR "/var/log"

# the log files offered (as in /etc/logrotate.d/syslogd.conf) ...
set LOG_PATTERNS [list messages *.log]

# ... except the requests to the web server: they contain session IDs, and
# each call of this method adds one
set LOG_EXCLUDED [list lighttpd-access.log]

# maximum number of bytes read from a file at once
set LOG_MAX_BYTES [expr 512 * 1024]

# maximum number of bytes of the first line used to recognize a file
set LOG_ID_BYTES 64

proc readlog_bool { value } {
  if { $value } then { return "true" }
  return "false"
}

##
# Splits "<id>:<position>" and returns whether it is valid.
##
proc readlog_parsePosition { value p_id p_position } {
  upvar $p_id id
  upvar $p_position position
  if { ![regexp {^([0-9]+-[0-9a-f]*):(0|[1-9][0-9]*)$} $value dummy id position] } then { return 0 }
  return [expr [string length $position] < 16]
}

##
# Opens a file and returns its channel. The ID consists of the inode and the
# begin of the first line, which has the time in a log: it also changes if the
# file is rotated by copytruncate and has grown again since.
##
proc readlog_open { path p_id p_size } {
  global LOG_ID_BYTES
  upvar $p_id id
  upvar $p_size size

  set fd [open $path r]
  fconfigure $fd -translation binary
  file stat $path info

  set line [read $fd $LOG_ID_BYTES]
  set lineEnd [string first "\n" $line]
  if { $lineEnd >= 0 } then {
    set line [string range $line 0 $lineEnd]
  } elseif { [string length $line] < $LOG_ID_BYTES } then {
    set line "" ;# still incomplete, nothing of the file was returned so far
  }
  binary scan $line H* hex
  set id "$info(ino)-$hex"

  seek $fd 0 end
  set size [tell $fd]
  return $fd
}

proc readlog_readBlock { fd start length } {
  seek $fd $start
  return [read $fd $length]
}

##
# Reads the lines before a position and returns their JSON object, "" if the
# file was rotated or has no older lines.
##
proc readlog_older { name fd id size before } {
  global LOG_MAX_BYTES

  if { ![readlog_parsePosition $before beforeId end] } then { return "" }
  if { ([string compare $beforeId $id] != 0) || ($end > $size) || ($end == 0) } then { return "" }

  set start [expr $end - $LOG_MAX_BYTES]
  if { $start < 0 } then { set start 0 }
  set text [readlog_readBlock $fd $start [expr $end - $start]]

  # The block starts within a line, unless a single line fills it.
  if { $start > 0 } then {
    set lineEnd [string first "\n" $text]
    if { $lineEnd < [expr [string length $text] - 1] } then {
      set text  [string range $text [expr $lineEnd + 1] end]
      set start [expr $start + $lineEnd + 1]
    }
  }

  set    result "\{\"name\":[json_toString $name]"
  append result ",\"start\":[json_toString "$id:$start"]"
  append result ",\"truncated\":[readlog_bool [expr $start > 0]]"
  append result ",\"text\":[json_toString $text]\}"
  return $result
}

##
# Reads the new lines of a file and returns its JSON object. p_restarted is set
# to whether they do not continue the last call.
##
proc readlog_file { name fd id size lastPosition p_restarted } {
  global LOG_MAX_BYTES
  upvar $p_restarted restarted

  set start     0
  set restarted 1
  set truncated 0

  # A file with another ID or shorter than before was rotated.
  if { [readlog_parsePosition $lastPosition lastId lastPos] } then {
    if { ([string compare $lastId $id] == 0) && ($lastPos <= $size) } then {
      set start     $lastPos
      set restarted 0
    }
  }
  if { $restarted && ($size > $LOG_MAX_BYTES) } then {
    set start     [expr $size - $LOG_MAX_BYTES]
    set truncated 1
  }

  set text ""
  if { $size > $start } then {
    set text [readlog_readBlock $fd $start $LOG_MAX_BYTES]
  }
  set isFull [expr [string length $text] == $LOG_MAX_BYTES]

  # The end of a file starts within a line.
  if { $truncated } then {
    set lineEnd [string first "\n" $text]
    set text    [string range $text [expr $lineEnd + 1] end]
    set start   [expr $start + $lineEnd + 1]
  }

  # An incomplete last line is left for the next call, unless it fills the
  # whole block.
  set lineEnd [string last "\n" $text]
  if { ($lineEnd >= 0) || !$isFull } then {
    set text [string range $text 0 $lineEnd]
  }
  set end [expr $start + [string length $text]]

  set    result "\{\"name\":[json_toString $name]"
  append result ",\"position\":[json_toString "$id:$end"]"
  append result ",\"start\":[json_toString "$id:$start"]"
  append result ",\"restarted\":[readlog_bool $restarted]"
  append result ",\"truncated\":[readlog_bool $truncated]"
  append result ",\"more\":[readlog_bool [expr $isFull && ($end < $size)]]"
  append result ",\"text\":[json_toString $text]\}"
  return $result
}

array set readlog_positions {}
catch { array set readlog_positions $args(positions) }
array set readlog_before {}
catch { array set readlog_before $args(before) }

set readlog_files {}
set readlog_olderFiles {}
foreach pattern $LOG_PATTERNS {
  foreach path [lsort [glob -nocomplain [file join $LOG_DIR $pattern]]] {
    set name [file tail $path]
    if { [lsearch -exact $LOG_EXCLUDED $name] >= 0 } then { continue }

    set position ""
    if { [info exists readlog_positions($name)] } then { set position $readlog_positions($name) }

    # regular files only (no links); a file may disappear meanwhile
    catch {
      if { [string compare [file type $path] "file"] == 0 } then {
        set fd [readlog_open $path id size]
        lappend readlog_files [readlog_file $name $fd $id $size $position restarted]
        if { !$restarted && [info exists readlog_before($name)] } then {
          set older [readlog_older $name $fd $id $size $readlog_before($name)]
          if { [string length $older] > 0 } then { lappend readlog_olderFiles $older }
        }
        close $fd
      }
    }
  }
}

set    readlog_result "\{\"now\":[json_toString [clock format [clock seconds] -format "%Y-%m-%d %H:%M:%S"]]"
append readlog_result ",\"files\":\[[join $readlog_files ,]\]"
append readlog_result ",\"older\":\[[join $readlog_olderFiles ,]\]\}"
jsonrpc_response $readlog_result
