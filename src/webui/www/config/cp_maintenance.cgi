#!/bin/tclsh
source once.tcl
sourceOnce cgi.tcl
sourceOnce session.tcl
sourceOnce common.tcl
sourceOnce file_io.tcl
sourceOnce backup.tcl
load tclrega.so
load tclrpc.so

array set LOGLEVELS {
  1 "\${dialogSettingsCMLogLevel0}"
  2 "\${dialogSettingsCMLogLevel1}"
  4 "\${dialogSettingsCMLogLevel2}"
  5 "\${dialogSettingsCMLogLevel3}"
}

array set HMIP_LOGLEVELS {
  "0TRACE" "\${dialogSettingsCMLogLevel5}"
  "1DEBUG" "\${dialogSettingsCMLogLevel0}"
  "2INFO" "\${dialogSettingsCMLogLevel1}"
  "3WARN" "\${dialogSettingsCMLogLevel2}"
  "4ERROR" "\${dialogSettingsCMLogLevel3}"
}

array set REGA_LOGLEVELS {
  0 "\${dialogSettingsCMLogLevel0}"
  1 "\${dialogSettingsCMLogLevel1}"
  2 "\${dialogSettingsCMLogLevel3}"
  3 "\${dialogSettingsCMLogLevel4}"
}

set portnumber 2001
catch { source "/etc/eq3services.ports.tcl" }
if { [info exists EQ3_SERVICE_RFD_PORT] } {
  set portnumber $EQ3_SERVICE_RFD_PORT
}

set RFD_URL "bin://127.0.0.1:$portnumber"

set portnumber 2000
catch { source "/etc/eq3services.ports.tcl" }
if { [info exists EQ3_SERVICE_HS485D_PORT] } {
  set portnumber $EQ3_SERVICE_HS485D_PORT
}
set HS485D_URL "bin://127.0.0.1:$portnumber"
# set PFMD_URL "bin://127.0.0.1:2002" - not necessary with the ccu2


if {[getProduct] < 3} {
  set REMOTE_FIRMWARE_SCRIPT "https://update.homematic.com/firmware/download"
} else {
  set REMOTE_FIRMWARE_SCRIPT "https://ccu3-update.homematic.com/firmware/download"
}

proc action_acceptEula {} {
  global env sid

  cgi_javascript {
    set action "firmware_update_confirm"
    puts "var url = \"$env(SCRIPT_NAME)?sid=$sid\";"
    puts "var lang = getLang();"

    puts "var req = jQuery.ajax({"
      puts " url : \"/EULA.\"+lang,"
      puts " dataType: \"html\","
      puts " cache: false"
    puts "});"

    puts "req.done(function(data) {"
      puts "conInfo(\"EULA found\");"
      puts "jQuery('#fwUpload').hide();"
      puts "var dlg = new EulaDialog(translateKey('dialogEulaTitle'), data, function(result) {"
        puts "var dlgPopup = parent.top.dlgPopup;"
        puts "if (dlgPopup === undefined) {"
          puts "dlgPopup = window.open('', 'ccu-main-window').dlgPopup;"
        puts "}"
        puts "if (result == 1) {"
          puts "dlgPopup.hide();"
          puts "dlgPopup.setWidth(450);"
          puts "dlgPopup.LoadFromFile(url, \"action=$action\");"
        puts "} else {"
          puts "jQuery('#fwUpload').hide();"
          puts "dlgPopup.hide();"
          puts "dlgPopup.setWidth(800);"
          puts "dlgPopup.LoadFromFile(url, \"action=firmware_update_cancel\");"
        puts "}"
      puts "}, 'html');"
      puts "dlg.centerDialog();"
    puts "}),"

    puts "req.fail(function(data) {"
      puts "conInfo(\"EULA not available\");"
      puts "var dlgPopup = parent.top.dlgPopup;"
      puts "if (dlgPopup === undefined) {"
        puts "dlgPopup = window.open('', 'ccu-main-window').dlgPopup;"
      puts "}"
      puts "dlgPopup.hide();"
      puts "dlgPopup.setWidth(450);"
      puts "dlgPopup.LoadFromFile(url, \"action=$action\");"
    puts "});"
  }
}

proc action_firmware_update_confirm {} {
  global env
  http_head
  division {class="popupTitle"} {
    #puts "Softwareupdate - Best&auml;tigung"
    puts "\${dialogSettingsCMDialogPerformSoftwareUpdateStartTitle}"
  }
  division {class="CLASS20900 j_translate"} {
    table {class="popupTable CLASS20901"} {border="1"} {
      table_row {
        table_data {
          table {class="CLASS20909"} {
            table_row {
              table_data {colspan="2"} {
                puts {
                  ${dialogSettingsCMDialogPerformSoftwareUpdateStart}
                }
              }
            }
            table_row {
              table_data {
                #puts "Schritt 4: Softwareupdate starten"
                puts "\${dialogSettingsCMDialogPerformSoftwareLblUpdateStart}"
              }
              table_data {
                division {class="popupControls CLASS20905"} {
                  table {
                    table_row {
                      table_data {
                        division {class="CLASS20906"} {id="updateGo"} {onClick="UpdateGo();"} {
                          #puts "Update starten"
                          puts "\${dialogSettingsCMDialogPerformSoftwareBtnUpdateStart}"
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  }
  division {class="popupControls"} {
    table {
      table_row {
        table_data {class="CLASS20907"} {
          division {class="CLASS20908"} {onClick="OnBack();"} {
            #puts "Zur&uuml;ck"
            puts "\${dialogBack}"
          }
        }
      }
    }
  }
  puts ""
  cgi_javascript {
    puts "jQuery('#fwUpload').hide();"

    puts "translatePage('#messagebox');"

    puts "var url = \"$env(SCRIPT_NAME)?sid=\" + SessionId;"
    puts {
      UpdateGo = function() {
        dlgPopup.hide();
        dlgPopup.setWidth(400);
        dlgPopup.LoadFromFile(url, "action=firmware_update_go");
      }
      OnBack = function() {
        dlgPopup.hide();
        dlgPopup.setWidth(800);
        dlgPopup.LoadFromFile(url, "action=firmware_update_cancel");
      }
    }
    puts "dlgPopup.readaptSize();"
  }
}

proc action_firmware_update_invalid {} {
  global env downloadOnly

  # set by action_firmware_upload if the file is valid but there is not
  # enough free space to prepare the update
  set requiredMB ""
  set availableMB ""
  catch { import requiredMB }
  catch { import availableMB }
  set nospace [expr {[string is integer -strict $requiredMB] && [string is integer -strict $availableMB]}]
   
  http_head
  division {class="popupTitle"} {
    puts "\${dialogSettingsCMErrorTitle}"
  }
  division {class="CLASS20900"} {
    table {class="popupTable CLASS20901"} {border="1"} {
      table_row {
        table_data {
          table {class="CLASS20913"} {
            table_row {
              table_data {
                if { $nospace } {
                  set requiredGB [format "%.2f" [expr {$requiredMB / 1024.0}]]
                  set availableGB [format "%.2f" [expr {$availableMB / 1024.0}]]
                  puts "\${dialogSettingsCMErrorSoftwareUpdateNoSpace}<br/><br/>"
                  puts "\${dialogSettingsCMLblFreeUserSpace} $availableGB GB (&gt;&nbsp;$requiredGB GB \${dialogSettingsCMLblFreeUserSpaceRequired})"
                } else {
                  puts {
                    ${dialogSettingsCMErrorSoftwareUpdate}
                  }
                }
              }
            }
          }
        }
      }
    }
  }
  division {class="popupControls"} {
    table {
      table_row {
        table_data {class="CLASS20907"} {
          division {class="CLASS20908"} {onClick="OnBack();"} {
            puts "\${dialogBack}"
          }
        }
      }
    }
  }
  puts ""
  cgi_javascript {
    puts "var url = \"$env(SCRIPT_NAME)?sid=\" + SessionId;"
      puts {
        OnBack = function() {
          dlgPopup.hide();
          if (dlgPopup.downloadOnly == 1) {
          showNewFirmwareDownload();
          } else {
          dlgPopup.setWidth(800);
          dlgPopup.LoadFromFile(url);
          }
        }
      }
    puts "translatePage('#messagebox');"
    puts "jQuery('#fwUpload').hide();"
    puts "dlgPopup.readaptSize();"
  }
}

proc action_firmware_update_go {} {
  global env

  if {[getProduct] < 3 } {
     cd /tmp/
  } else {
    cd /usr/local/tmp/
  }

  http_head

  put_message "\${dialogSettingsCMDialogPerformSoftwareUpdateTitle}" {
    <p class="CLASS20914">
    ${dialogSettingsCMDialogPerformSoftwareUpdateP1}
    </p>
  } "_empty_"  
  puts ""
  cgi_javascript {
    puts "var url = \"$env(SCRIPT_NAME)?sid=\" + SessionId;"
    puts "dlgPopup.readaptSize();"
    puts {
      if (typeof regaMonitor != "undefined") {
        regaMonitor.stop();
        InterfaceMonitor.stop();
      }
      var pb = "action=update_start";
      var opts = {
        postBody: pb,
        sendXML: false
      };
      new Ajax.Request(url, opts);
    }
  }
}

proc action_firmware_update_cancel {} {
  global env filename

  if {[getProduct] < 3} {
    catch {exec rm /var/new_firmware.tar.gz}
    catch { exec /bin/sh -c "rm /var/EULA.*"}
    cgi_javascript {
      puts {
        startHmIPServer();
      }
    }
  } else {
   catch { exec /bin/sh -c "rm -rf `readlink -f /usr/local/.firmwareUpdate` /usr/local/.firmwareUpdate" }
   catch { exec /bin/sh -c "rm -f /tmp/EULA.*"}
   catch { exec /bin/sh -c "rm -f /usr/local/tmp/firmwareUpdateFile"}
  }

  cgi_javascript {
    puts "var url = \"$env(SCRIPT_NAME)?sid=\" + SessionId;"
    puts {
      dlgPopup.setWidth(800);
      dlgPopup.LoadFromFile(url);
    }
  }
}

proc put_message {title msg args} {
  division {class="popupTitle"} {
    puts $title
  }
  division {class="CLASS20900"} {
    table {class="popupTable CLASS20916"} {border="1"} {
      table_row {class="CLASS20917"} {
        table_data {
          puts $msg
        }
      }
    }
  }
  division {class="popupControls"} {
    table {
      table_row {
        if { [llength $args] < 1 } { set args {{"Zur&uuml;ck" "PopupClose();"}}}
        # - - - wernerf - - -
        # Wenn die Liste leer ($args == "_empty_") ist, dann sollen keine Schalt-
        # fl�chen ausgegeben werden
        if {"_empty_" == $args} { set args "" }
        # - - - wernerf - - -
        foreach b $args {
          table_data {class="CLASS20907"} {
            division {class="CLASS20908"} "onClick=\"[lindex $b 1]\"" {
              puts [lindex $b 0]
            }
          }
        }
      }
    }
  }

  cgi_javascript {
    puts "translatePage('#messagebox');"
  }
}

proc checkIfFwOnly {} {
  global downloadOnly
  if {$downloadOnly == 1} {
  puts "<script type='text/javascript'>jQuery('.j_fwUpdateOnly').hide();</script>"
  }
}

proc execCmd {varName cmd} {
  upvar 1 $varName variable
  set rc [catch {eval $cmd} resVar]
  if {$rc == 0} {
    set variable $resVar
  } else {
    set variable ""
  }
}

# 1 if dd supports conv=sparse. The recovery system is built with the same
# BusyBox and then unpacks the disk image of an update as sparse file, which
# needs considerably less free space than its full size.
proc firmware_sparse_supported {} {
  if {[catch {exec dd if=/dev/null of=/dev/null conv=sparse status=none 2>/dev/null}]} {
    return 0
  }
  return 1
}

# free space of the userfs (/usr/local) in bytes, -1 if unknown
proc get_userfs_free_bytes {} {
  if {[catch {exec df -k /usr/local | tail -1 | awk {{ print $(NF-2) }}} kbytes]
      || ![string is wide -strict $kbytes] || $kbytes < 0} {
    return -1
  }
  return [expr {wide($kbytes) * 1024}]
}

# Free space in bytes the recovery system needs on the userfs to prepare the
# uploaded firmware file (fwprepare of fwinstall.sh), in addition to the
# file itself: the unpacked content of a zip or tar archive, where the disk
# image (*.img) of a zip archive is unpacked as sparse file if supported
# (estimated as three times the size of the zip file, at most its full
# size). Other files are only moved (0). -1 if it cannot be determined.
proc get_firmware_required_bytes {filename} {
  if {[catch {exec file -b $filename} type]} {
    return -1
  }

  if {[string match "*Zip archive data*" $type]} {
    if {[catch {exec /usr/bin/unzip -l $filename 2>/dev/null} listing]} {
      return -1
    }
    set total -1
    set img -1
    foreach line [split $listing "\n"] {
      if {[regexp {^\s*(\d+)\s+[0-9][0-9-]+\s+[0-9][0-9:]+\s+(.*\S)\s*$} $line -> size name]} {
        if {$img < 0 && [string match "*.img" $name]} {
          set img $size
        }
      } elseif {[regexp {^\s*(\d+)\s+\d+ files?\s*$} $line -> size]} {
        set total $size
      }
    }
    if {$total < 0} {
      return -1
    }
    if {$img < 0} {
      return $total
    }
    set sparse $img
    if {[firmware_sparse_supported]} {
      set sparse [expr {3 * wide([file size $filename])}]
      if {$sparse > $img} {
        set sparse $img
      }
    }
    return [expr {wide($total) - $img + $sparse}]
  }

  if {[regexp {gzip compressed|tar archive} $type]} {
    if {[catch {exec /bin/tar -tvf $filename 2>/dev/null | awk {{ s += $3 } END { print s + 0 }}} total]
        || ![string is wide -strict $total]} {
      return -1
    }
    return $total
  }

  return 0
}

proc action_put_page {} {
  global env sid REMOTE_FIRMWARE_SCRIPT LOGLEVELS HMIP_LOGLEVELS REGA_LOGLEVELS RFD_URL HS485D_URL downloadOnly
  http_head

  division {class="popupTitle j_translate"} {
    puts "\${dialogSettingsCMTitle}"
    #puts [isOldCCU]
  }

  if {[get_platform] != "oci" && [get_platform] != "lxc"} {
    execCmd USERFSFREE_MB {exec df -m /usr/local | tail -1 | awk {{ print $(NF-2) }}}
    # -1 marks free space that could not be determined
    if { ! [string is double -strict $USERFSFREE_MB] || $USERFSFREE_MB < 0 } {
      set USERFSFREE_MB -1
    }
    if { $USERFSFREE_MB >= 0 } {
      set USERFSFREE_GB "[format "%.2f" [expr {$USERFSFREE_MB / 1024.0}]] GB"
    } else {
      set USERFSFREE_GB "\${dialogSettingsCMLblFreeUserSpaceUnknown}"
    }
    # free space for an update with a release zip (~400 MB): the zip plus
    # its unpacked disk image (2.3 GB), which the recovery system unpacks
    # as sparse file (about three times the zip size) if supported
    if {[firmware_sparse_supported]} {
      set USERFSFREE_MB_REQ 1843.2
    } else {
      set USERFSFREE_MB_REQ 2867.2
    }
    set USERFSFREE_GB_REQ [format "%.1f" [expr {$USERFSFREE_MB_REQ / 1024.0}]]
  }
  
  division {class="CLASS20918"}  {

    set styleMaxWidth ""
    #set styleMaxWidth "style=max-width:70px;"

    division {class="DialogGrowArea"} {style="height:80vh;width:100%;overflow:auto;"} {
    table {class="popupTable CLASS20901 j_translate"} {border="1"} {height="100%"} {
      table_row {class="CLASS20902"} {
        table_data {class="CLASS20903"} $styleMaxWidth {
          #puts "Zentralen-<br>"
          #puts "Software"
          puts "\${dialogSettingsCMTDCCUSoftware}"
        }
        table_data {class="CLASS20904"} {width="400"} {
          table {class="CLASS20909"} {
            set cur_version [get_version]
            set serial [get_serial]
            table_row {
              table_data {align="left"} {colspan="2" id="actualSWVersion"} {
                puts "\${dialogSettingsCMLblActualSoftwareVersion}"
              }
              table_data {align="left"} {
                puts "$cur_version&nbsp;([get_platform])"
              }
            }
            table_row {
              table_data {align="left"} {colspan="2"} {
                puts "\${dialogSettingsCMLblAvailableSoftwareVersion}"
              }
              table_data {align="left"} {id="availableSWVersion"} {
                # This doesn�t work properly
                # puts [iframe "$REMOTE_FIRMWARE_SCRIPT?cmd=check_version&version=$cur_version&serial=$serial&lang=de&product=HM-CCU2" marginheight=0 marginwidth=0 frameborder=0 width=100 height=20 {scrolling="no"} ]
                # The available version will be set further down with "jQuery('#availableSWVersion').html(homematic.com.getLatestVersion());"
              }
            }
            if {[get_platform] != "oci" && [get_platform] != "lxc"} {
            table_row {
              table_data {align="left"} {colspan="3"} {
                #puts "[bold "Software-Update durchf�hren"]"
                puts "<br/><b>\${dialogSettingsCMLblPerformSoftwareUpdate}</b>"
              }
            }
            table_row {
              table_data {align="left"} {colspan="3"} {id="availableUserSpace"} {
                puts "<i>\${dialogSettingsCMLblFreeUserSpace} $USERFSFREE_GB (&gt;&nbsp;$USERFSFREE_GB_REQ GB \${dialogSettingsCMLblFreeUserSpaceRequired})</i>"
              }
            }
            table_row {
              table_data {align="left"} {colspan="3"} {
                  division {class="popupControls CLASS20905"} {
                  table {
                    table_row {
                      table_data {
                        division {class="CLASS20905" style="display: none"} {id="btnFwDirectDownload"} {} "onClick=\"performDirectDownload();\"" {}
                        division {class="CLASS20910"} {id="btnFwDirectDownload2"} "onClick=\"performDirectDownload();\"" {puts "\${btnDirectFwUpload}"}
                      }
                    }
                  }
                }
              }
            }
            table_row {
              table_data {align="left"} {colspan="3"} {
                #puts "[bold "i18n: Alternative Vorgehensweise:"]"
                puts "<b>\${dialogSettingsCMLblAlternateSoftwareUpdate}</b>"
              }
            }
            table_row {
              td {width="20"} {}
              table_data {align="left"} {colspan="2"} {
                puts "\${dialogSettingsCMLblPerformSoftwareUpdateStep1}"
              }
            }
            table_row {
              td {width="20"} {}
              table_data {align="left"} {colspan="2"} {
                division {class="popupControls CLASS20905"} {
                  division {class="CLASS20908" style="display: none;"} {id="btnFwDownload"} {} "onClick=\"window.location.href='$REMOTE_FIRMWARE_SCRIPT?cmd=download&version=$cur_version&serial=$serial&lang=de&product=HM-CCU[getProduct]';\"" {}
                  division {class="CLASS20908" style="width: 150px; margin-left: 20px;"} "onClick=\"window.open('https://github.com/openccu/openccu/releases/latest','_blank');\"" {puts "\${dialogSettingsCMBtnPerformSoftwareUpdateDownload}"}
                }
              }
            }
            table_row {
              td {width="20"} {}
              table_data {align="left"} {colspan="2"} {
                puts "\${dialogSettingsCMLblPerformSoftwareUpdateStep2}"
              }
            }
            table_row {
              td {width="20"} {}
              table_data {align="left"} {colspan="2"} {
                form "/config/fileupload.ccc?sid=$sid&action=firmware_upload&downloadOnly=$downloadOnly&url=$env(SCRIPT_NAME)" {target=firmware_upload_iframe} name=firmware_form enctype=multipart/form-data method=post {
                  file_button firmware_file size=30 maxlength=1000000 accept='.zip,.tgz,.tar,.img,.ext4,.vfat,application/zip,application/gzip,application/x-tar'
                }
                puts {<iframe name="firmware_upload_iframe" style="display: none;"></iframe>}
              }
            }
            table_row {
              td {width="20"} {}
              table_data {align="left"} {colspan="2"} {
                puts "\${dialogSettingsCMLblPerformSoftwareUpdateStep3}"
              }
            }
            table_row {
              td {width="20"} {}
              table_data {align="left"} {colspan="2"} {
                division {class="popupControls CLASS20905"} {
                  division {class="CLASS20919" style="width: 150px; margin-left: 20px;"} {onClick="stopHmIPServer();document.firmware_form.submit();showUserHint();"} {id="btnSoftwareUpdateUpload"} {
                    puts "\${dialogSettingsCMBtnPerformSoftwareUpdateUpload}"
                  }
                }
              }
            }
            table_row {
              td {width="20"} {}
              table_data {align="left"} {colspan="2"} {class="CLASS20920"} {
                puts "\${dialogSettingsCMLblPerformSoftwareUpdateStep4}"
              }
            }
            } else {
              table_row {
                table_data {align="left"} {colspan="3"} {
                  puts "<br/>\${dialogSettingsCMLblPerformSoftwareUpdateVirt}"
                }
              }
            }
          }
        }
        table_data {align="center"} {class="CLASS20921"} {
          puts "<img src='/ise/img/occu-logo_small_gray.png' alt='OpenCCU'><br/>"
          puts "\${dialogSettingsCMHintSoftwareUpdateOpenCCU}"
        }
      }
      table_row {class="CLASS20902 j_noForcedUpdate j_fwUpdateOnly"} {
        table_data {class="CLASS20903"} $styleMaxWidth {
          #puts "Zentralen-<br>"
          #puts "Neustart"
          puts "\${dialogSettingsCMTDCCURestart}"

        }
        table_data {class="CLASS20904"} {
          division {class="popupControls CLASS20905"} {
            division {class="CLASS20910"} {onClick="OnReboot();"} {
              puts "\${dialogSettingsCMBtnCCURestart}"
            }
          }
        }
        table_data {align="left"} {class="CLASS20904"} {
          puts "\${dialogSettingsCMHintRestart}"
        }
      }

      if {[getProduct] >= 3} {
        table_row {class="CLASS20902 j_noForcedUpdate j_fwUpdateOnly"} {
          table_data {class="CLASS20903"} $styleMaxWidth {
            puts "\${dialogSettingsCMTDCCUShutdown}"
          }
          table_data {class="CLASS20904"} {
            division {class="popupControls CLASS20905"} {
              division {class="CLASS20910"} {onClick="OnShutdown();"} {
                puts "\${dialogSettingsCMBtnCCUShutdown}"
              }
            }
          }
          table_data {align="left"} {class="CLASS20904"} {
            puts "\${dialogSettingsCMHintShutdown}"
          }
        }
      }

      # Abgesicherter Modus
      table_row {class="CLASS20902 j_noForcedUpdate j_fwUpdateOnly"} {
        table_data {class="CLASS20903"} $styleMaxWidth {
          #puts "Abgesicherter<br>"
          #puts "Modus"
          puts "\${dialogSettingsCMTDCCUSafeMode}"
        }
        table_data {class="CLASS20904"} {
          division {class="popupControls CLASS20905"} {
            division {class="CLASS20910 colorGradient50px"} {onClick="OnEnterSafeMode();"} {
              puts "\${dialogSettingsCMBtnCCURestartSafe}"
            }
          }
        }
        table_data {align="left"} {class="CLASS20904"} {
          puts "\${dialogSettingsCMHintRestartSafeMode}"
        }
      }

      # Recovery Modus
      if {[get_platform] != "oci" && [get_platform] != "lxc"} {
        table_row {class="CLASS20902 j_noForcedUpdate j_fwUpdateOnly"} {
            table_data {class="CLASS20903"} $styleMaxWidth {
                #puts "Recovery<br>"
                #puts "Modus"
                puts "\${dialogSettingsCMTDCCURecoveryMode}"
            }
            table_data {class="CLASS20904"} {
                division {class="popupControls CLASS20905"} {
                    division {class="CLASS20910 colorGradient50px"} {onClick="OnEnterRecoveryMode();"} {
                        puts "\${dialogSettingsCMBtnCCURestartRecovery}"
                    }
                }
            }
            table_data {align="left"} {class="CLASS20904"} {
                puts "\${dialogSettingsCMHintRestartRecoveryMode}"
            }
        }
      }

      table_row {class="CLASS20902 j_noForcedUpdate j_fwUpdateOnly"} {
        table_data {class="CLASS20903"} $styleMaxWidth  {
          #puts "Fehler-<br>"
          #puts "protokoll"
          puts "\${dialogSettingsCMTDErrorProtocol}"
        }
        table_data {class="CLASS20904"} {
          table {class="CLASS20909"} {
            table_row {
              table_data {
                table {class="CLASS20909"} {
                  table_row {
                    table_data {align="left"} {
                      puts "\${dialogSettingsCMLblLogHomematicIP}"
                    }
                    table_data {align="right"} {
                      if { [catch { set hmip_level [read_var /etc/config/syslog LOGLEVEL_HMIP] }] || $hmip_level == "" } {set hmip_level "ERROR"}
                      cgi_select log_hmip= {id="select_log_hmip"} {
                        foreach level [lsort [array names HMIP_LOGLEVELS]] {
                          set levelVal [string range $level 1 end]
                          set selected [expr { $levelVal == $hmip_level ? "selected" : "" }]
                          cgi_option $HMIP_LOGLEVELS($level) value=$levelVal $selected
                        }
                      }
                    }
                  }
                  table_row {
                    table_data {align="left"} {
                      puts "\${dialogSettingsCMLblLogBidCosRF}"
                    }
                    table_data {align="right"} {
                      set cur_level [get_log_level $RFD_URL LOGLEVEL_RFD]
                      cgi_select log_rfd= {id="select_log_rfd"} {
                        foreach level [lsort [array names LOGLEVELS]] {
                          set selected [expr { $level == $cur_level ? "selected":""}]
                          # process a country entry
                          cgi_option $LOGLEVELS($level) value=$level $selected
                        }
                      }
                    }
                  }
                  table_row {
                    table_data {align="left"} {
                      puts "\${dialogSettingsCMLblLogBidCosWired}"
                    }
                    table_data {align="right"} {
                      set cur_level [get_log_level $HS485D_URL LOGLEVEL_HS485D]
                      cgi_select log_hs485d= {id="select_log_hs485d"} {disabled} {
                        foreach level [lsort [array names LOGLEVELS]] {
                          set selected [expr { $level == $cur_level ? "selected":""}]
                          cgi_option $LOGLEVELS($level) value=$level $selected
                        }
                      }
                    }
                  }
                  set comment {
                    # This was the entry for the display of the ccu1
                    table_row {
                      table_data {align="left"} {
                        puts "\${dialogSettingsCMLblLogCentralControl}"
                      }
                      table_data {align="right"} {
                      if [catch { set cur_level [xmlrpc $PFMD_URL logLevel]  } ] {set cur_level 0}
                        cgi_select log_pfmd= {id="select_log_pfmd"} {
                          foreach level [lsort [array names LOGLEVELS]] {
                            set selected [expr { $level == $cur_level ? "selected":""}]
                            cgi_option $LOGLEVELS($level) value=$level $selected
                          }
                        }
                      }
                    }
                  }
                  table_row {
                    table_data {align="left"} {
                      puts "\${dialogSettingsCMLblLogLogic}"
                    }
                    table_data {align="right"} {
                    if [catch { set cur_level [rega system.LogLevel()]  } ] {set cur_level 2}
                      cgi_select log_rega= {id="select_log_rega"} {
                        foreach level [lsort [array names REGA_LOGLEVELS]] {
                          set selected [expr { $level == $cur_level ? "selected":""}]
                          cgi_option $REGA_LOGLEVELS($level) value=$level $selected
                        }
                      }
                    }
                  }
                  table_row {
                    table_data {align="left"} {
                      puts "\${dialogSettingsCMLblLogSysLogServerAddress}"
                    }
                    table_data {align="right"} {
                      catch {cgi_text log_server=[get_logserver] {size="25"} {id="text_log_server"}}
                    }
                  }
                  table_row {
                    table_data {
                    }
                    table_data {align="left"} {
                      division {class="popupControls CLASS20905"} {
                        division {class="CLASS20910"} {onClick="apply_logging();"} {
                          puts "\${dialogSettingsCMBtnLogSysLogServerAddress}"
                        }
                      }
                    }
                  }
                  table_row {
                    table_data {align="left"} {colspan="2"} {
                      division {class="popupControls CLASS20905"} {
                        division {class="CLASS20910"} "onClick=\"window.location.href='$env(SCRIPT_NAME)?sid=$sid&action=download_logfile';\"" {
                          puts "\${dialogSettingsCMBtnLogLoadLogFile}"
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
        table_data {align="left"} {class="CLASS20904"} {
          #puts "Hier stellen Sie die Anzahl der Logmeldungen ein, die die verschiedenen Softwareteile der Zentrale generieren.<br>"
          #puts "Sie k&ouml;nnen au&szlig;erdem einen Rechner angeben, dem die Zentrale ihre Logmeldungen per Syslog schickt."
          #puts "Auf diesem Rechner mu&szlig; entsprechende Software installiert sein, die die Meldungen entgegennimmt.<br>"
          #puts "Zu Diagnosezwecken k&ouml;nnen Sie sich die aktuellen Logmeldungen der Zentrale in einer Textdatei herunterladen."

          puts "\${dialogSettingsCMHintErrorLog}"
        }
      }
    }
    }
    checkIfFwOnly
  }
  division {class="popupControls"} {
    table {
      table_row {
        table_data {class="CLASS20907 j_translate"} {
          division {class="CLASS20908"} {onClick="PopupClose();"} {
            puts "\${dialogBack}"
          }
        }
      }
    }
  }
  
  puts ""
  cgi_javascript {
    puts "var url = \"$env(SCRIPT_NAME)?sid=\" + SessionId;"
    puts {
      // syslog server address: empty (no remote logging), an IPv4 address,
      // an IPv6 address (in brackets if a port follows) or a host name, each
      // optionally followed by :port. The same check is done by
      // is_valid_logserver on the server side.
      isSyslogIPv4 = function(host) {
        var parts = host.split(".");
        if (parts.length != 4) return false;
        for (var i = 0; i < 4; i++) {
          if (!/^(0|[1-9][0-9]{0,2})$/.test(parts[i]) || parseInt(parts[i], 10) > 255) return false;
        }
        return true;
      };

      isSyslogIPv6 = function(host) {
        if (!/^[0-9A-Fa-f:.]+$/.test(host) || host.indexOf(":") < 0) return false;
        var halves = host.split("::");
        if (halves.length > 2) return false;
        var groups = 0;
        for (var h = 0; h < halves.length; h++) {
          if (halves[h] == "") continue;
          var parts = halves[h].split(":");
          for (var i = 0; i < parts.length; i++) {
            if (h == halves.length - 1 && i == parts.length - 1 && parts[i].indexOf(".") >= 0) {
              if (!isSyslogIPv4(parts[i])) return false;
              groups += 2;
            } else if (/^[0-9A-Fa-f]{1,4}$/.test(parts[i])) {
              groups++;
            } else {
              return false;
            }
          }
        }
        return (halves.length == 2) ? (groups < 8) : (groups == 8);
      };

      isSyslogHostname = function(host) {
        // an absolute name may end with a dot
        if (host.length > 1 && host.charAt(host.length - 1) == ".") host = host.slice(0, -1);
        if (host.length > 253) return false;
        var labels = host.split(".");
        for (var i = 0; i < labels.length; i++) {
          if (!/^[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/.test(labels[i])) return false;
        }
        // a name of digits and dots only must be a valid IPv4 address
        return !/^[0-9]+$/.test(labels[labels.length - 1]);
      };

      isSyslogServerValid = function(value) {
        var host = value, port, m;
        if (value == "") return true;
        if ((m = value.match(/^\[([^\]]+)\](:([0-9]{1,5}))?$/)) != null) {
          if (!isSyslogIPv6(m[1])) return false;
          port = m[3];
        } else if (value.indexOf(":") != value.lastIndexOf(":")) {
          return isSyslogIPv6(value);
        } else {
          if ((m = value.match(/^([^:]+)(:([0-9]{1,5}))?$/)) == null) return false;
          host = m[1];
          port = m[3];
          if (/^[0-9.]+$/.test(host) ? !isSyslogIPv4(host) : !isSyslogHostname(host)) return false;
        }
        return (port === undefined) || (parseInt(port, 10) >= 1 && parseInt(port, 10) <= 65535);
      };

      apply_logging = function() {
        var logServerElm = document.getElementById("text_log_server");
        var logServer = logServerElm.value.replace(/^\s+|\s+$/g, "");
        if (!isSyslogServerValid(logServer)) {
          alert(translateKey("dialogSettingsCMHintLogSysLogServerInvalid"));
          logServerElm.focus();
          return;
        }
        logServerElm.value = logServer;

        var pb = "action=apply_logging";
        pb += "&level_hmip="+document.getElementById("select_log_hmip").value;
        pb += "&level_rfd="+document.getElementById("select_log_rfd").value;
        pb += "&level_hs485d="+document.getElementById("select_log_hs485d").value;
        //pb += "&level_pfmd="+document.getElementById("select_log_pfmd").value;
        pb += "&level_rega="+document.getElementById("select_log_rega").value;
        pb += "&log_server="+encodeURIComponent(logServer);

        var opts = {
          postBody: pb,
          sendXML: false,
          onSuccess: function(transport) {
            if (!transport.responseText.match(/^Success/g)){
              alert(translateKey("setLoggingFailure") + transport.responseText);
            } else if (transport.responseText.match(/^Success -confirm/g))
              alert(translateKey("setLoggingSuccess"));
          }
        };
        new Ajax.Request(url, opts);
      }
    }
    puts {
      OnReboot = function() {
        dlgPopup.hide();
        dlgPopup.setWidth(400);
        dlgPopup.LoadFromFile(url, "action=reboot_confirm");
      }
      
      OnShutdown = function() {
        dlgPopup.hide();
        dlgPopup.setWidth(400);
        dlgPopup.LoadFromFile(url, "action=shutdown_confirm");
      }
      
      OnEnterSafeMode = function() {
        new YesNoDialog(translateKey("dialogSafetyCheck"), translateKey("dialogQuestionRestartSafeMode"), function(result) {
        if (result == YesNoDialog.RESULT_YES)
        {
          MessageBox.show(translateKey("dialogRestartSafeModeTitle"), translateKey("dialogRestartSafeModeContent"), function() {
          window.location.href = "/";
          });
          homematic("SafeMode.enter");
        }
        });
      }

      OnEnterRecoveryMode = function() {
        new YesNoDialog(translateKey("dialogRecoveryCheck"), translateKey("dialogQuestionRestartRecoveryMode"), function(result) {
          if (result == YesNoDialog.RESULT_YES)
          {
            MessageBox.show(translateKey("dialogRestartRecoveryModeTitle"), translateKey("dialogRestartRecoveryModeContent"), function() {
              window.location.href = "/";
            });
            homematic("RecoveryMode.enter");
          }
        });
      }
    }


    puts {

      showUserHint = function() {
        var elem = jQuery('#fwUpload');
        if (elem.length == 0) {
          MessageBox.show(
          translateKey('dialogSettingsCMDialogHintPerformFirmwareUploadTitle'),
          translateKey('dialogSettingsCMDialogHintPerformFirmwareUploadContent')+
          ' <br/><br/><img id="msgBoxBarGraph" src="/ise/img/anim_bargraph.gif"><br/>',
          '','320','105','fwUpload', 'msgBoxBarGraph');
        } else {
          elem.show();
        }
      }

      
      hideUserHint = function() {
        var elem = jQuery('#fwUpload');
        if (elem.length == 0) {
        } else {
          elem.hide();
          elem.remove();
        }
      }

      stopHmIPServer = function() {
        if( getProduct() < 3 ) {
          InterfaceMonitor.stop();
          homematic('User.stopHmIPServer' , {} );
        }
      }

      startHmIPServer = function() {
        if( getProduct() < 3 ) {
          homematic('User.startHmIPServer',{});
          InterfaceMonitor.start();
        }
      }
    }

    puts {
      showCCULicense = function(directDownload) {
      ShowWaitAnim();
      HideWaitAnimAutomatically(60);
      if (showDummyLicense == "true") {
        homematic.com.showCCUDummyLicense(function (result) {
        HideWaitAnim();
        var dlg = new EulaDialog(translateKey('dialogEulaTitle'), result ,function(userAction) {
          if (userAction == 1) {
            if(directDownload) {
              jQuery("#btnFwDirectDownload").click();
            } else {
              jQuery("#btnFwDownload").click();
            }
          }
        }, "html");
        });
      } else {
        homematic.com.showCCULicense(function (result) {
        window.clearTimeout(timeoutBargraph);
        MessageBox.close();
        HideWaitAnim();
        jQuery("#homematic_license_script").remove();
        var dlg = new EulaDialog(translateKey('dialogEulaTitle'), result ,function(userAction) {
          if (userAction == 1) {
            if(directDownload) {
              jQuery("#btnFwDirectDownload").click();
            } else {
              jQuery("#btnFwDownload").click();
            }
          }
        }, "html");
        });
      }

      }
    }
  }

  cgi_javascript {

    puts "var url = \"$env(SCRIPT_NAME)?sid=\" + SessionId;"
    puts {
      performDirectDownload = function(result) {
        showUserHint();
        ShowWaitAnim();
        HideWaitAnimAutomatically(60);
        stopHmIPServer();
        homematic('CCU.downloadFirmware' , {}, function(result) {
          if(result === true) {
              dlgPopup.LoadFromFile(url, "action=firmware_upload&directDownload=true");
          } else {
              console.log(result);
              startHmIPServer();
          }
        });
      }
    }
  }
  
  if {[get_platform] != "oci" && [get_platform] != "lxc"} {
    cgi_javascript {
       puts "var userFreeMB = $USERFSFREE_MB;"
       puts "var userFreeMBRequired = $USERFSFREE_MB_REQ;"
       puts {
         // block only if the free space is known to be too low
         if (userFreeMB >= 0 && userFreeMB < userFreeMBRequired) {
           jQuery('#availableUserSpace').css({ 'color': 'red', 'font-weight': 'bold' });
           jQuery('#btnSoftwareUpdateUpload').removeAttr('onclick');
           jQuery('#btnSoftwareUpdateUpload').css({ 'color': 'gray', 'pointer-events': 'none', 'cursor': 'default', 'opacity': '0.5' });
           jQuery('#btnSoftwareUpdateUpload').attr('aria-disabled', 'true');
           jQuery('#btnFwDirectDownload2').removeAttr('onclick');
           jQuery('#btnFwDirectDownload2').css({ 'color': 'gray', 'pointer-events': 'none', 'cursor': 'default', 'opacity': '0.5' });
           jQuery('#btnFwDirectDownload2').attr('aria-disabled', 'true');
         }
       }
    }
  }

  cgi_javascript {
    puts "translatePage('#messagebox');"
    puts "jQuery('#messagebox').show();"
    puts "var latestVersion = translateKey('lblAvailableFirmwareVersionNotKnown');"
    puts "latestVersion = homematic.com.getLatestVersion();"
    puts "if (latestVersion == undefined || isNaN(parseInt(latestVersion.split('.')\[0\]))) {latestVersion = translateKey('lblAvailableFirmwareVersionNotKnown');}"
    puts "jQuery('#availableSWVersion').html(latestVersion);"

    # Hide all elements with class j_noForcedUpdate when an update is enforced
    puts "if (forceUpdate) {"
    puts "jQuery('.j_noForcedUpdate').hide();"
    puts "jQuery('.j_forcedUpdate').show();"
    puts "} else {jQuery('.j_forcedUpdate').hide();}"

    puts "dlgPopup.readaptSize();"

    #puts "var arrTransIDs = \['actualSWVersion', 'availableSWVersion'\];"
    #puts "jQuery.each(arrTransIDs, function(index, id) \{ jQuery('#'+id).text(translateKey(jQuery('#'+id).text())) ;\});"
  }

  cgi_javascript {
    puts {
    homematic("Interface.getLGWStatus", {"interface": "BidCos-Wired"}, function(lgwStatus) {
      var wiredLogSelector = jQuery("#select_log_hs485d");
      if (lgwStatus != null) {
      // Enable logging for the wired gateway
      wiredLogSelector.removeAttr('disabled');
      }
    });
    }
  }
}

proc get_serial { } {
  return [read_var /var/ids SerialNumber]
}

proc action_askCreateBackup {} {
  global env sid
  
  http_head
  division {class="popupTitle"} {
    puts "\${dialogSettingsSecurityMessageCreateSysBackupTitle}"
  }
  division {class="CLASS20900"} {
    table {class="popupTable CLASS20901"} {border="1"} {
      table_row {
        table_data {
          table {class="CLASS20913"} {
            table_row {
              table_data {
                  puts {
                    <div class="CLASS01805">
                      <label for="accept">
                        <input type="checkbox" id="accept" name="accept" value="yes" checked="true">${dialogAskCreateBakupCheckboxText}</label>
                    </div>
                    <div class="CLASS01805"><label>${dialogAskCreateBakupText}</label></div>
                    <div class="CLASS01805"/>
                  }
              }
            }
          }
        }
      }
    }
  }
  division {class="popupControls"} {
    table {
      table_row {
        table_data {class="CLASS20907"} {
          division {class="CLASS20908"} {onClick="OnOk();"} {
            puts "\${btnNext}"
          }
        }
      }
    }
  }
  puts ""
  cgi_javascript {
    puts "var url = \"$env(SCRIPT_NAME)?sid=\" + SessionId;"
      puts {
        OnOk = function() {
          const cb = document.getElementById('accept');
          const action = "acceptEula";
          if(cb.checked) {
            window.open(url+"&action=createBackup", "_blank");
          } 
          dlgPopup.hide();
          dlgPopup.setWidth(800);
          dlgPopup.LoadFromFile(url, "&action=acceptEula");
          
        }
      }
    puts "translatePage('#messagebox');"
    puts "jQuery('#fwUpload').hide();"
    puts "dlgPopup.readaptSize();"
  }

}

proc action_createBackup {} {
  [create_backup]
}

proc action_firmware_upload {} {

  global env sid downloadOnly filename

  if { [catch { import directDownload } error] } {
    set directDownload false
  }
  
  http_head
  
  if { $directDownload } {
    set filename "/usr/local/tmp/firmwareUpdateFile"
  }

  if {[getProduct] < 3} {
    cd /tmp/
    # check if the uploaded file looks like a firmware file
    set file_valid 0
    catch {
      exec tar zxvf $filename update_script EULA.en EULA.de -C /var/
    }
    set file_valid [file exists "/var/update_script"]

    if {$file_valid} {
      file rename -force -- $filename "/var/new_firmware.tar.gz"
      set action "askCreateBackup"
    } else {
      file delete -force -- $filename
      cgi_javascript {
        puts {
          startHmIPServer();
        }
      }
      set action "firmware_update_invalid"
    }
  } else {

    cd /usr/local/tmp/

    #
    # check if the uploaded file is a valid firmware update file
    #

    catch { exec rm -f /usr/local/.firmwareUpdate /tmp/EULA.* }
    set file_invalid 1

    # check for .tar.gz or .tar
    if {$file_invalid != 0} {
      set file_invalid [catch {exec file -b $filename | egrep -q "(gzip compressed|tar archive)"} result]
      if {$file_invalid == 0} {
        # the file seems to be a tar archive (perhaps with gzip compression)
        set file_invalid [catch {exec /bin/tar -C /tmp --warning=no-timestamp --no-same-owner --wildcards -xmf $filename "EULA.*"} result]
        if {$file_invalid == 0} {
          catch { exec ln -sfn $filename /usr/local/.firmwareUpdate }
        }
      }
    }

    # check for .zip
    if {$file_invalid != 0} {
      set file_invalid [catch {exec file -b $filename | grep -q "Zip archive data"} result]
      if {$file_invalid == 0} {
        # the file seems to be a zip archive containing data
        set file_invalid [catch {exec /usr/bin/unzip -q -o -d /tmp $filename EULA.en EULA.de 2>/dev/null} result]
        if {$file_invalid == 0} {
          catch { exec ln -sfn $filename /usr/local/.firmwareUpdate }
        }
      }
    }

    # check for .img
    if {$file_invalid != 0} {
      set file_invalid [catch {exec file -b $filename | egrep -q "DOS/MBR boot sector.*"} result]
      if {$file_invalid == 0} {
        # the file seems to be a full-fledged SD card image with MBR boot sector, etc. so lets
        # check if we have exactly 3 partitions
        set file_invalid [catch {exec /usr/sbin/parted -sm $filename print 2>/dev/null | tail -1 | egrep -q "3:.*:ext4:"} result]
        if {$file_invalid == 0} {
          catch { exec ln -sfn $filename /usr/local/.firmwareUpdate }
        }
      }
    }

    # check for ext4 rootfs filesystem
    if {$file_invalid != 0} {
      set file_invalid [catch {exec file -b $filename | egrep -q "ext4 filesystem.*rootfs"} result]
      if {$file_invalid == 0} {
        # the file seems to be an ext4 fs of the rootfs lets check if the ext4 is valid
        set file_invalid [catch {exec /sbin/e2fsck -nf $filename 2>/dev/null} result]
        if {$file_invalid == 0} {
          catch { exec ln -sfn $filename /usr/local/.firmwareUpdate }
        }
      }
    }

    # check for vfat bootfs filesystem
    if {$file_invalid != 0} {
      set file_invalid [catch {exec file -b $filename | egrep -q "DOS/MBR boot sector.*bootfs.*FAT"} result]
      if {$file_invalid == 0} {
        catch { exec ln -sfn $filename /usr/local/.firmwareUpdate }
      }
    }

    #
    # test if the above checks were successfull or not
    #
    if { $file_invalid == 0 && [file exists /usr/local/.firmwareUpdate] } {
      #set action "acceptEula"
      set action "askCreateBackup"

      # check that the recovery system will have enough free space to
      # prepare the update, otherwise it would only fail after the reboot
      set required [get_firmware_required_bytes $filename]
      set available [get_userfs_free_bytes]
      if { $required >= 0 && $available >= 0 && $required >= $available } {
        file delete -force -- $filename
        catch { exec rm -f /usr/local/.firmwareUpdate /tmp/EULA.* }
        set requiredMB [expr {($required + 1048575) / 1048576}]
        set availableMB [expr {$available / 1048576}]
        set action "firmware_update_invalid&requiredMB=$requiredMB&availableMB=$availableMB"
      }
    } else {
      file delete -force -- $filename
      catch { exec rm -f /usr/local/.firmwareUpdate /tmp/EULA.* }
      set action "firmware_update_invalid"
    }

  }

  if { $directDownload } {
    
    cgi_javascript {
      puts "hideUserHint();"
    }
  }

  cgi_javascript {
    puts "var url = \"$env(SCRIPT_NAME)?sid=$sid\";"
    puts "var dlgPopup = parent.top.dlgPopup;"
    puts "if (dlgPopup === undefined) {"
      puts "dlgPopup = window.open('', 'ccu-main-window').dlgPopup;"
    puts "}"
    puts "dlgPopup.hide();"
    puts "dlgPopup.setWidth(450);"
    puts "dlgPopup.downloadOnly = $downloadOnly;"
    puts "dlgPopup.LoadFromFile(url, \"action=$action\");"
  }
}

proc action_reboot_confirm {} {
  global env
   
  http_head
  division {class="popupTitle"} {
    puts "\${dialogSafetyCheck}"
  }
  division {class="CLASS20900"} {
    table {class="popupTable CLASS20901"} {border="1"} {
      table_row {
        table_data {
          table {class="CLASS20909"} {width="100%"} {
            table_row {
              table_data {colspan="3"} {
                puts "\${dialogQuestionRestart}"
              }
            }            
            table_row {
              table_data {align="right"} {class="CLASS20911"} {colspan="3"} {
                division {class="popupControls CLASS20905"} {
                  division {class="CLASS20910"} {onClick="OnNextStep()"} {
                    puts "\${dialogBtnPerformRestart}"
                  }
                }
              }
            }
          }
        }
      }
    }
  }
  division {class="popupControls"} {
    table {
      table_row {
        table_data {class="CLASS20907"} {
          division {class="CLASS20908"} {onClick="dlgPopup.hide();showMaintenanceCP();"} {
            puts "\${btnCancel}"
          }
        }
      }
    }
  }
  puts ""
  cgi_javascript {
    puts "var url = \"$env(SCRIPT_NAME)?sid=\" + SessionId;"
    puts {
      OnNextStep = function() {
        if (typeof regaMonitor != "undefined") {
          regaMonitor.stop();
          InterfaceMonitor.stop();
        }
        dlgPopup.hide();
        dlgPopup.setWidth(400);
        dlgPopup.LoadFromFile(url, "action=reboot_go");
      }
    }
    puts "dlgPopup.readaptSize();"
    puts "translatePage('#messagebox')"
  }
# Speichern wird beim Neustart durchgef�hrt, siehe action_reboot  
#  rega system.Save()
}

proc action_reboot_go {} {
  global env
  cd /tmp/
  
  http_head

  put_message "\${dialogPerformRebootTitle}" {
    ${dialogPerformRebootContent}
  } {"\${btnNewLogin}" "window.location.href='/';"}

  puts ""
  cgi_javascript {
    puts "var url = \"$env(SCRIPT_NAME)?sid=\" + SessionId;"
    puts {
      var pb = "action=reboot";
      var opts = {
        postBody: pb,
        sendXML: false
      };
      new Ajax.Request(url, opts);
    }
  }
}

proc action_shutdown_confirm {} {
   global env
   
  http_head
  division {class="popupTitle"} {
    puts "\${dialogSafetyCheck}"
  }
  division {class="CLASS20900"} {
    table {class="popupTable CLASS20901"} {border="1"} {
      table_row {
        table_data {
          table {class="CLASS20909"} {width="100%"} {
            table_row {
              table_data {colspan="3"} {
              puts "\${dialogQuestionShutdown}"
              }
            }            
            table_row {
              table_data {align="right"} {class="CLASS20911"} {colspan="3"} {
                division {class="popupControls CLASS20905"} {
                  division {class="CLASS20910"} {onClick="OnNextStep()"} {
                    puts "\${dialogBtnPerformShutdown}"
                  }
                }
              }
            }
          }
        }
      }
    }
  }
  division {class="popupControls"} {
    table {
      table_row {
        table_data {class="CLASS20907"} {
          division {class="CLASS20908"} {onClick="dlgPopup.hide();showMaintenanceCP();"} {
            puts "\${btnCancel}"
          }
        }
      }
    }
  }
  puts ""
  cgi_javascript {
    puts "var url = \"$env(SCRIPT_NAME)?sid=\" + SessionId;"
    puts {
      OnNextStep = function() {
        if (typeof regaMonitor != "undefined") {
          regaMonitor.stop();
          InterfaceMonitor.stop();
        }
        dlgPopup.hide();
        dlgPopup.setWidth(400);
        dlgPopup.LoadFromFile(url, "action=shutdown_go");
      }
    }
    puts "dlgPopup.readaptSize();"
    puts "translatePage('#messagebox')"
  }
}

proc action_shutdown_go {} {
  global env
  cd /tmp/
  
  http_head

  put_message "\${dialogPerformShutdownTitle}" {
    ${dialogPerformShutdownContent}
  } "_empty_"

  puts ""
  cgi_javascript {
    puts "var url = \"$env(SCRIPT_NAME)?sid=\" + SessionId;"
    puts {
      var pb = "action=shutdown";
      var opts = {
        postBody: pb,
        sendXML: false
      };
      new Ajax.Request(url, opts);
    }
  }
}

proc action_update_start {} {
  puts ""
  catch { exec killall hss_lcd }
  catch { exec lcdtool {Saving   Data...  } }
  rega system.Save()
  catch { exec lcdtool {Reboot...       } }

  if {[getProduct] < 3} {
    exec /bin/kill -SIGQUIT 1
  } else {
    exec touch /usr/local/.recoveryMode
    exec /sbin/reboot -d 2 2>/dev/null >/dev/null &
  }

}

proc action_reboot {} {
  puts ""
  catch { exec killall hss_lcd }
  catch { exec lcdtool {Saving   Data...  } }
  rega system.Save()
  catch { exec lcdtool {Reboot...       } }
  exec /sbin/reboot -d 2 2>/dev/null >/dev/null &
}
proc action_shutdown {} {
  puts ""
  catch { exec killall hss_lcd }
  catch { exec lcdtool {Saving   Data...  } }
  rega system.Save()
  catch { exec lcdtool {Shutdown...       } }
  catch { exec touch /tmp/shutdown }
  exec /sbin/poweroff -d 2 2>/dev/null >/dev/null &
}

proc get_logserver {} {
  return [read_var /etc/config/syslog LOGHOST]
}

# syslog server address check, the same as isSyslogServerValid() in the
# browser: empty, an IPv4 address, an IPv6 address (in brackets if a port
# follows) or a host name, each optionally followed by :port.
# /etc/config/syslog is sourced as shell script by the init scripts, so
# nothing else may be written to it.
proc is_valid_logserver_ipv4 {host} {
  set parts [split $host "."]
  if {[llength $parts] != 4} { return 0 }
  foreach part $parts {
    if {![regexp {^(0|[1-9][0-9]{0,2})$} $part] || $part > 255} { return 0 }
  }
  return 1
}

proc is_valid_logserver_ipv6 {host} {
  if {![regexp {^[0-9A-Fa-f:.]+$} $host] || [string first ":" $host] < 0} { return 0 }
  set halves [split [string map {"::" "\x01"} $host] "\x01"]
  if {[llength $halves] > 2} { return 0 }
  set groups 0
  set h 0
  foreach half $halves {
    incr h
    if {$half == ""} { continue }
    set parts [split $half ":"]
    set i 0
    foreach part $parts {
      incr i
      if {$h == [llength $halves] && $i == [llength $parts] && [string first "." $part] >= 0} {
        if {![is_valid_logserver_ipv4 $part]} { return 0 }
        incr groups 2
      } elseif {[regexp {^[0-9A-Fa-f]{1,4}$} $part]} {
        incr groups
      } else {
        return 0
      }
    }
  }
  if {[llength $halves] == 2} { return [expr {$groups < 8}] }
  return [expr {$groups == 8}]
}

proc is_valid_logserver_hostname {host} {
  # an absolute name may end with a dot
  if {[string length $host] > 1 && [string index $host end] == "."} {
    set host [string range $host 0 end-1]
  }
  if {[string length $host] > 253} { return 0 }
  set labels [split $host "."]
  foreach label $labels {
    if {![regexp {^[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?$} $label]} { return 0 }
  }
  # a name of digits and dots only must be a valid IPv4 address
  return [expr {![regexp {^[0-9]+$} [lindex $labels end]]}]
}

proc is_valid_logserver {value} {
  set port ""
  if {$value == ""} { return 1 }
  if {[regexp {^\[([^\]]+)\](:([0-9]{1,5}))?$} $value dummy host dummy2 port]} {
    if {![is_valid_logserver_ipv6 $host]} { return 0 }
  } elseif {[string first ":" $value] != [string last ":" $value]} {
    return [is_valid_logserver_ipv6 $value]
  } else {
    if {![regexp {^([^:]+)(:([0-9]{1,5}))?$} $value dummy host dummy2 port]} { return 0 }
    if {[regexp {^[0-9.]+$} $host]} {
      if {![is_valid_logserver_ipv4 $host]} { return 0 }
    } elseif {![is_valid_logserver_hostname $host]} {
      return 0
    }
  }
  if {$port != "" && ([scan $port %d] < 1 || [scan $port %d] > 65535)} { return 0 }
  return 1
}

# The log level of rfd or hs485d shown in the logging settings: the level
# of the running service, else (e.g. rfd without a radio module, hs485d
# without a wired gateway) the level stored in /etc/config/syslog, with
# which the init script starts it, else its default 5 (errors only).
# Without it, the settings showed "log everything" for a service which is
# not running and saved it (OpenCCU/OpenCCU#1133).
proc get_log_level {url varname} {
  if {![catch { set level [xmlrpc $url logLevel] }] && [string is integer -strict $level]} {
    return $level
  }
  if {![catch { set level [read_var /etc/config/syslog $varname] }] && [string is integer -strict $level]} {
    return $level
  }
  return 5
}

# proc set_log_config {loghost level_rfd level_hs485d level_pfmd level_rega}
proc set_log_config {loghost level_rfd level_hs485d level_rega level_hmip} {
  #global RFD_URL HS485D_URL PFMD_URL
  global RFD_URL HS485D_URL

  # read in old syslog values
  set LOGHOST [read_var /etc/config/syslog LOGHOST]
  set LOGLEVEL_RFD [read_var /etc/config/syslog LOGLEVEL_RFD]
  set LOGLEVEL_HS485D [read_var /etc/config/syslog LOGLEVEL_HS485D]
  set LOGLEVEL_REGA [read_var /etc/config/syslog LOGLEVEL_REGA]
  set LOGLEVEL_HMIP [read_var /etc/config/syslog LOGLEVEL_HMIP]

  # syslog may hold further settings (e.g. LOGLEVEL_MULTIMACD); an empty
  # LOGHOST removes its line
  foreach {varname value} [list \
    LOGLEVEL_RFD $level_rfd \
    LOGLEVEL_HS485D $level_hs485d \
    LOGLEVEL_REGA $level_rega \
    LOGLEVEL_HMIP $level_hmip \
    LOGHOST $loghost] {
    if { [setVarInFile /etc/config/syslog $varname $value] != "" } { return 0 }
  }

  if { "$LOGLEVEL_RFD" != "$level_rfd" } {
    catch { xmlrpc $RFD_URL logLevel [list int $level_rfd]}
  }

  if { "$LOGLEVEL_HS485D" != "$level_hs485d" } {
    catch { xmlrpc $HS485D_URL logLevel [list int $level_hs485d]}
  }

  if { "$LOGLEVEL_REGA" != "$level_rega" } {
    rega "system.LogLevel($level_rega)"
  }

  #if { "$LOGLEVEL_HMIP" != "$level_hmip" ||
  #     "$LOGHOST" != "$loghost" } {
  #  exec /usr/bin/monit restart HMIPServer >/dev/null &
  #}

  return 1
}

proc action_apply_logging {} {
  import log_server
  import level_rfd
  import level_hs485d
  # import level_pfmd
  import level_rega
  import level_hmip
  
  http_head

  # the values end up in /etc/config/syslog, which is sourced as shell script
  set log_server [string trim $log_server]
  if {![is_valid_logserver $log_server]} {
    puts "Failure: invalid syslog server address"
    return
  }
  foreach level [list $level_rfd $level_hs485d $level_rega] {
    if {![string is integer -strict $level]} {
      puts "Failure: invalid log level"
      return
    }
  }
  if {![regexp {^[A-Za-z]+$} $level_hmip]} {
    puts "Failure: invalid log level"
    return
  }

  # if {![set_log_config $log_server $level_rfd $level_hs485d $level_pfmd $level_rega]}
  if {![set_log_config $log_server $level_rfd $level_hs485d $level_rega $level_hmip]} {
    puts "Failure"
    return
  }
  exec /usr/bin/monit restart syslogd
  puts "Success -confirm"
}

proc action_download_logfile {} {
  set HOSTNAME [exec hostname]
  set iso8601_date [exec date -Iseconds]
  regexp {^(\d+)-(\d+)-(\d+)T(\d+):(\d+):(\d+)([+-].+)$} $iso8601_date dummy year month day hour minute second zone
  
  puts "Content-Type:application/x-download"
  puts "Content-Disposition:attachment;filename=[set HOSTNAME]-$year-$month-$day.log\n"
  
  foreach f [lsort [glob -nocomplain -directory /var/log * .*]] {
    catch {
      if {[file extension $f] != ".gz" && [file type $f] == "file"} {
        set fd [open $f r]
        puts -nonewline "\r\n***** $f *****\r\n"
        while { ! [eof $fd]} {
          puts -nonewline "[gets $fd]\r\n"
        }
        close $fd
      }
    }
  }
}

cgi_eval {
  #cgi_debug -on
  cgi_input
  #catch {
  #  import debug
  #  cgi_debug -on
  #}

  set action "put_page"
  set downloadOnly 0
  set filename ""
  catch {import action}
  catch {import downloadOnly}
  catch {import filename}
  # accept only a regular file that /config/fileupload.ccc has written
  if {![regexp {^/usr/local/tmp/tmp\.[A-Za-z0-9]+$} $filename] || [catch {file type $filename} fileType] || $fileType ne "file"} {
    set filename ""
  }

  if {[session_requestisvalid 8] > 0} then action_$action
}


