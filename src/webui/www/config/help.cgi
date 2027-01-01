#!/bin/tclsh
source cgi.tcl
source common.tcl
load tclrega.so

set PRODUCT_NAME "OpenCCU"
set PRODUCT_ID "CCU"
# set HOMEMATIC_URL "http://www.homematic.com"
set HOMEMATIC_URL "http://www.eq-3.de"
set HOMEMATIC_IP_URL "https://www.homematic-ip.com"


set HM_INFO_URL "$HOMEMATIC_URL/produkte/homematic.html"
set IP_INFO_URL "$HOMEMATIC_IP_URL/start.html"

set HM_HELP_URL "$HOMEMATIC_URL/service.html"
set IP_HELP_URL "$HOMEMATIC_IP_URL/service.html"

# time spent at each CPU frequency since boot (frequency in kHz, time)
set CPUFREQ_STATS "/sys/devices/system/cpu/cpu0/cpufreq/stats/time_in_state"

set LANGUAGE "de"
set CUR_YEAR [clock format [clock seconds] -format %Y]

# keys: the keys the page shows; a key missing from the file reads "n/a"
proc loadVarsFromShellFile {filename arrayName {keys {}}} {
    upvar 1 $arrayName array
    foreach key $keys {
        set array($key) "n/a"
    }
    if {[catch {set f [open $filename r]} err]} {
        return
    }
    while {[gets $f line] >= 0} {
        if {[regexp {^\s*(\w+)=([""'']?)(.*)\2\s*$} $line -> key quote value]} {
            if {$value == ""} {
              set array($key) "n/a"
            } else {
              set array($key) $value
            }
        }
    }
    close $f
}

proc execCmd {varName cmd} {
  upvar 1 $varName variable
  set rc [catch {eval $cmd} resVar]
  if {$rc == 0} {
    set variable [string trim $resVar]
  } else {
    set variable "n/a"
  }
}

proc html_escape {s} {
  return [string map {& &amp; < &lt; > &gt; \" &quot; ' &#39;} $s]
}

# unit: HTML appended to a known value (e.g. "&nbsp;&deg;C")
proc putsVar {name value {unit ""}} {
  set ename  [html_escape $name]
  set evalue [html_escape $value]
  if {$value != "n/a"} {
    append evalue $unit
  }
  puts "<div style='display: table-row;'><div style='display:table-cell; width: 50%; text-align: right;'>$ename:</div><div style='display:table-cell; width: 50%; text-align: left;'>$evalue</div></div>"
}

proc action_put_page {} {
  global PRODUCT_NAME PRODUCT_ID HOMEMATIC_URL HOMEMATIC_IP_URL HM_HELP_URL IP_HELP_URL HM_INFO_URL IP_INFO_URL LANGUAGE CUR_YEAR CPUFREQ_STATS env

  # get all variables from /var/hm_mode into $hm array
  loadVarsFromShellFile /var/hm_mode hm {
    HM_HOST HM_RTC
    HM_HMIP_DEV HM_HMIP_VERSION HM_HMIP_DEVNODE HM_HMIP_DEVTYPE HM_HMIP_ADDRESS
    HM_HMIP_ADDRESS_ACTIVE HM_HMIP_SGTIN HM_HMIP_SERIAL
    HM_HMRF_DEV HM_HMRF_VERSION HM_HMRF_DEVNODE HM_HMRF_DEVTYPE HM_HMRF_ADDRESS
    HM_HMRF_ADDRESS_ACTIVE HM_HMRF_SERIAL
  }

  # get all variables from /VERSION into ver array
  loadVarsFromShellFile /VERSION ver {VERSION PLATFORM PRODUCT}

  # get all variables from /etc/config/netconfig into net array
  loadVarsFromShellFile /etc/config/netconfig net {
    MODE CURRENT_IP CURRENT_NETMASK CURRENT_GATEWAY CURRENT_NAMESERVER1
    CURRENT_NAMESERVER2
  }

  set SERIAL $hm(HM_HMIP_SERIAL)
  if {$SERIAL == "" || $SERIAL == "n/a"} {
    if {[file exists /var/board_sgtin]} {
      set SERIAL [string trim [exec cat /var/board_sgtin]]
    } elseif {[file exists /var/board_serial]} {
      set SERIAL [string trim [exec cat /var/board_serial]]
    } elseif {[file exists /sys/module/plat_eq3ccu2/parameters/board_serial]} {
      set SERIAL [string trim [exec cat /sys/module/plat_eq3ccu2/parameters/board_serial]]
    } else {
      set SERIAL "n/a"
    }
  }

  set HWMODEL "n/a"
  if {[file exists /proc/device-tree/model]} {
    execCmd HWMODEL {exec cat /proc/device-tree/model}
  } elseif {[file exists /sys/devices/virtual/dmi/id/board_vendor]} {
    execCmd VENDOR {exec cat /sys/devices/virtual/dmi/id/board_vendor}
    set NAME ""
    if {[file exists /sys/devices/virtual/dmi/id/board_name]} {
      execCmd NAME {exec cat /sys/devices/virtual/dmi/id/board_name}
    }
    set HWMODEL "$VENDOR $NAME"
  } elseif {[file exists /sys/devices/virtual/dmi/id/sys_vendor]} {
    execCmd VENDOR {exec cat /sys/devices/virtual/dmi/id/sys_vendor}
    set NAME ""
    if {[file exists /sys/devices/virtual/dmi/id/product_name]} {
      execCmd NAME {exec cat /sys/devices/virtual/dmi/id/product_name}
    }
    set HWMODEL "$VENDOR $NAME"
  } else {
    execCmd MODEL {exec grep ^Model /proc/cpuinfo | cut -d: -f2 | xargs}
    if {$MODEL != ""} {
      set HWMODEL $MODEL
    }
  }

  execCmd CPUMODEL {exec /usr/bin/lscpu --all --parse=MODELNAME | grep -m1 -ve "^#"}
  execCmd CPUMHZ {exec /usr/bin/lscpu --all --parse=MHZ | grep -m1 -ve "^#" | xargs printf "%.0f"}
  execCmd CPUSCALMHZ {exec /usr/bin/lscpu --all --parse=SCALMHZ% | grep -m1 -ve "^#"}
  # average CPU speed since boot, in percent of the highest frequency; the
  # current speed is mostly at its maximum while this page is built
  execCmd CPUAVGMHZ "exec awk {{s+=\$1*\$2; t+=\$2; if(\$1>m) m=\$1} END {if(t>0 && m>0) printf \"%.0f MHz (%.0f%%)\", s/t/1000, s/t/m*100}} $CPUFREQ_STATS"
  execCmd NUMCPU {exec nproc}
  execCmd LOADAVG {exec awk {{ printf $1 " " $2 " " $3 }} /proc/loadavg}
  execCmd MEM {exec free -h | grep Mem: | awk {{ print $2 }}}
  execCmd MEMUSE {exec egrep "Mem(Total|Available)" /proc/meminfo | tr -d "\n" | awk {{ printf("%.1f %", 100-$4/$2*100) }}}
  execCmd SWAPUSE {exec egrep "Swap(Total|Free)" /proc/meminfo | tr -d "\n" | awk {{ printf("%.1f %", 100-$4/$2*100) }}}
  execCmd UPTIME {exec awk {{s=int($1);d=int(s/86400);h=int(s % 86400/3600);m=int(s % 3600 / 60); printf "%d d, %d h %d min", d, h, m}} /proc/uptime}
  execCmd NTPOFFSET {exec /usr/bin/chronyc -n tracking | grep "Last offset" | awk {{ printf("%.3f ms", $4*1000) }}}
  execCmd NTPSERVER {exec /usr/bin/chronyc -n tracking | grep "Reference ID" | awk -F "\[\(\)\]" {{ print $2 }}}
  execCmd MAINETH {exec /sbin/ip -4 route get 1 | head -1 | awk {{ print $5 }}}
  execCmd MAINHOSTNAME {exec /bin/hostname}
  set OSTYPE "n/a"
  catch {set OSTYPE [string trim [read_var /etc/os-release PRETTY_NAME] '"']}
  execCmd OSKERNEL {exec uname -s -r -m}
  set TCLVER [info patchlevel]
  execCmd JAVAVER {exec 2>@stdout /opt/java/bin/java -version | head -1 | cut -d\" -f2}
  execCmd NODEVER {exec /usr/bin/node -v}
  execCmd TEMP {exec awk {{ printf("%.1f", $1/1000) }} /sys/class/thermal/thermal_zone0/temp}

  set STATUS ""
  foreach {label path} {
    IP       /var/status/hasIP
    Internet /var/status/hasInternet
    Link     /var/status/hasLink
    NTP      /var/status/hasNTP
    SD       /var/status/hasSD
  } {
    if {[file exists $path]} {
      set STATUS "${label}(1) $STATUS"
    } else {
      set STATUS "${label}(0) $STATUS"
    }
  }
  execCmd ROOTFSFREE {exec monit status rootfs 2>/dev/null | grep -m1 "space free for non superuser" | awk {{ print substr($0,index($0,$6)) }}}
  execCmd ROOTFSTOTAL {exec monit status rootfs 2>/dev/null | grep -m1 "space total" | awk {{ print $3 " " $4 }}}
  execCmd USERFSFREE {exec monit status userfs 2>/dev/null | grep -m1 "space free for non superuser" | awk {{ print substr($0,index($0,$6)) }}}
  execCmd USERFSTOTAL {exec monit status userfs 2>/dev/null | grep -m1 "space total" | awk {{ print $3 " " $4 }}}
  execCmd USBDEVFREE {exec monit status usb1 2>/dev/null | grep -m1 "space free for non superuser" | awk {{ print substr($0,index($0,$6)) }}}
  execCmd USBDEVTOTAL {exec monit status usb1 2>/dev/null | grep -m1 "space total" | awk {{ print $3 " " $4 }}}
  execCmd STORAGEDEV {exec mountpoint -n /usr/local | awk {{ print $1 }} | xargs lsblk -l -n -o PKNAME -p}
  execCmd STORAGE "exec lsblk -l -n -o SIZE,MODEL,KNAME -d -p $STORAGEDEV"
  set HMRF_DUTYCYCLE "n/a"
  catch { set HMRF_DUTYCYCLE [exec /usr/bin/jq -r ".\[\] | select(.address == \"$hm(HM_HMRF_SERIAL)\") | .dutyCycle" /tmp/dutycycle.json] }
  set HMRF_CARRIERSENSE "n/a"
  catch { set HMRF_CARRIERSENSE [exec /usr/bin/jq -r ".\[\] | select(.address == \"$hm(HM_HMRF_SERIAL)\") | .carrierSense" /tmp/dutycycle.json] }
  set HMIP_DUTYCYCLE "n/a"
  catch { set HMIP_DUTYCYCLE [exec /usr/bin/jq -r ".\[\] | select(.address == \"$hm(HM_HMIP_SERIAL)\") | .dutyCycle" /tmp/dutycycle.json] }
  set HMIP_CARRIERSENSE "n/a"
  catch { set HMIP_CARRIERSENSE [exec /usr/bin/jq -r ".\[\] | select(.address == \"$hm(HM_HMIP_SERIAL)\") | .carrierSense" /tmp/dutycycle.json] }
  # crypttool -g -t 1 prints the index of the current user key stored in
  # /etc/config/crypttool.cfg: 0 while the default key is active, >0 once a
  # user key is set; anything else -> n/a
  set HMRF_SECKEY "n/a"
  execCmd HMRF_SECKEYINDEX {exec crypttool -g -t 1}
  if {[string is integer -strict $HMRF_SECKEYINDEX]} {
    if {$HMRF_SECKEYINDEX > 0} {
      set HMRF_SECKEY "set (index $HMRF_SECKEYINDEX)"
    } else {
      set HMRF_SECKEY "not set (default key)"
    }
  }
  # rfd keeps its own copy of the key index in /etc/config/keys; show it if
  # it differs from crypttool.cfg (e.g. after a restore without crypttool.cfg)
  set RFD_SECKEYINDEX ""
  catch {
    set fd [open /etc/config/keys r]
    set keyfile [read $fd]
    close $fd
    regexp -line {^\s*Current Index\s*=\s*([0-9]+)\s*$} $keyfile -> RFD_SECKEYINDEX
  }
  if {$RFD_SECKEYINDEX != "" && $RFD_SECKEYINDEX != $HMRF_SECKEYINDEX} {
    append HMRF_SECKEY ", rfd: index $RFD_SECKEYINDEX"
  }

  set sid ""
  catch {import sid}
  set from ""
  catch {import from}

  #<%
  #  system.SetSessionVar("sessionTAB", "help");
  #%>

  if { "$from" == "internal" } {
    puts {
      <script type="text/javascript">
        setPath(translateKey('dialogHelpPath'));
      </script>
    }
  }

  puts "<table id='overviewHelpPage' class='CLASS21300' style='display:none'>"
    puts "<colgroup>"
    puts "<col style='width:50%;'/>"
    puts "<col style='width:50%;'/>"
    puts "</colgroup>"
    puts "<tr>"

      puts "<td id='tdInfo' class='CLASS21305a' >"
        puts "<img src='/ise/img/occu-logo_small.png'/><br/>"
        puts "\${dialogHelpInfoLblVersion} $ver(VERSION) ($ver(PLATFORM))<br/>"
        puts "<br/>\${dialogHelpInfoLblCopyright} &copy; 2016 - $CUR_YEAR<br/>"
        puts "OpenCCU Contributors (<a target='_blank' href='https://github.com/openccu/openccu/graphs/contributors'>see here</a>)<br/>"
        puts "Licensed under Apache 2.0 OpenSource license<br/>"
        puts "<a target='_blank' href=\"https://github.com/openccu\">https://github.com/openccu</a><br/>"
        puts "<a target='_blank' href=\"https://openccu.de/\">https://openccu.de/</a><br/>"
        puts "<br/>Based on <a target='_blank' href=\"https://github.com/eq-3/occu\">OCCU-SDK</a>:<br/>"
        puts "\${dialogHelpInfoLblCopyright} &copy; 2007 - $CUR_YEAR<br/>"
        puts "eQ-3 AG, 26789 Leer, Germany<br/>"
        puts "<a target='_blank' href=\"$HM_INFO_URL\">\${homepage} \${LabelHomeMatic}</a><br/>"
        puts "<a target='_blank' href=\"$IP_INFO_URL\">\${homepage} \${dialogHelpLinkOnlineHelpB}</a><br/>"
        puts "<br/>Icons and HB device images made by <a target='_blank' href=\"https://icons8.com/license/\">icons8.com</a>, by <a target='_blank' href=\"https://www.flaticon.com/authors/popcic/others?author_id=6817\">popcic</a> from <a target='_blank' href=\"https://www.flaticon.com/\">flaticon.com</a> and from the <a target='_blank' href=\"https://github.com/OpenAutomationProject/knx-uf-iconset\">KNX-UF iconset</a> (<a target='_blank' href=\"https://creativecommons.org/licenses/by-sa/3.0/de/\">CC BY-SA 3.0 DE</a>)<br/>"
        puts "<br/>\${dialogSettingsCMHintSoftwareUpdateOpenCCU}<br/><br/>"
        puts "<h1 class='helpTitle'><u>\${genericBtnTxtHelp}</u></h1>"
        puts "<a target='_blank' href='https://github.com/openccu/openccu/wiki'>OpenCCU Documentation</a><br/>"
        puts "<a target='_blank' href=\'$HM_HELP_URL\'>\${dialogHelpLinkOnlineHelpA}</a><br/>"
        puts "<a target='_blank' href=\'$IP_HELP_URL\'>\${dialogHelpLinkOnlineHelpB}</a><br/>"
        puts "<a target='_blank' href='/licenseinfo.htm'>\${lblLicenseInformation}</a><br/>"
      puts "</td>"

      puts "<td id='tdOnline' class='CLASS21301a'  style='text-align:center;'>"
        puts "<div class='CLASS21307'>"
        # copy icon in the corner, for a moment a check mark after copying; its
        # tooltip is set by the script at the end of the page
        puts {<button type='button' id='btnCopySystemInfo' onclick='HelpSystemInfo.copy(this);'>
          <svg viewBox='0 0 16 16' aria-hidden='true'>
            <g class='iconCopy'><rect x='5.5' y='5.5' width='8.5' height='9' rx='1.5'/><path d='M3.5 10.5h-.5a1.5 1.5 0 0 1-1.5-1.5v-6a1.5 1.5 0 0 1 1.5-1.5h5.5a1.5 1.5 0 0 1 1.5 1.5v.5'/></g>
            <path class='iconDone' d='M2.5 8.5l3.5 3.5l7.5-8'/>
          </svg>
        </button>}
        puts "<span id='copySystemInfoDone' role='status'></span>"
        puts "<div id='helpSystemInfoBlocks'>"
        puts "<h1 class='helpTitle'><u>CCU Hardware Info</u></h1>"
        puts "<div style='display: table; width: 100%;'>"
          putsVar "Hardware Model" "$HWMODEL ($hm(HM_HOST))"
          putsVar "CPU (Cores), Memory" "$CPUMODEL ($NUMCPU), $MEM"
          putsVar "Storage" "$STORAGE"
          putsVar "Real-Time-Clock" $hm(HM_RTC)
          putsVar "Serial Number" $SERIAL
        puts "</div>"
        puts "<h1 class='helpTitle'><u>CCU Software Info</u></h1>"
        puts "<div style='display: table; width: 100%;'>"
          putsVar "Product" "$ver(PRODUCT) ($ver(VERSION))"
          putsVar "ReGaHss" [rega dom.BuildLabel()]
          putsVar "Engines" "Tcl ($TCLVER), Java ($JAVAVER), NodeJS ($NODEVER)"
          putsVar "Status" $STATUS
        puts "</div>"
        puts "<h1 class='helpTitle'><u>Operating System Info</u></h1>"
        puts "<div style='display: table; width: 100%;'>"
          putsVar "OS Type (Kernel)" "$OSTYPE ($OSKERNEL)"
          putsVar "Uptime" $UPTIME
          if {$CPUAVGMHZ != "" && $CPUAVGMHZ != "n/a"} {
            putsVar "Load Average @ avg. CPU Speed" "$LOADAVG @ $CPUAVGMHZ"
          } elseif {$CPUMHZ != "0" && $CPUMHZ != "n/a" && $CPUSCALMHZ != "" && $CPUSCALMHZ != "n/a"} {
            putsVar "Load Average @ CPU Speed" "$LOADAVG @ $CPUMHZ MHz ($CPUSCALMHZ)"
          } elseif {$CPUMHZ != "0" && $CPUMHZ != "n/a"} {
            putsVar "Load Average @ CPU Speed" "$LOADAVG @ $CPUMHZ MHz"
          } else {
            putsVar "Load Average" "$LOADAVG"
          }
          putsVar "System Temperature" $TEMP "&nbsp;&deg;C"
          putsVar "Memory, Swap Utilization" "$MEMUSE, $SWAPUSE"
          putsVar "NTP Offset (Server)" "$NTPOFFSET ($NTPSERVER)"
          putsVar "rootfs Free Space" "$ROOTFSFREE / $ROOTFSTOTAL"
          putsVar "userfs Free Space" "$USERFSFREE / $USERFSTOTAL"
          putsVar "USB Free Space" "$USBDEVFREE / $USBDEVTOTAL"
          putsVar "IP address" "$net(CURRENT_IP) ($MAINETH, $net(MODE))"
          putsVar "Gateway (Netmask)" "$net(CURRENT_GATEWAY) ($net(CURRENT_NETMASK))"
          putsVar "Nameservers" "$net(CURRENT_NAMESERVER1), $net(CURRENT_NAMESERVER2)"
          putsVar "Hostname" "$MAINHOSTNAME"
        puts "</div>"
        puts "<h1 class='helpTitle'><u>homematicIP-RF (HmIP) Info</u></h1>"
        puts "<div style='display: table; width: 100%;'>"
          putsVar "RF-Module (Firmware)" "$hm(HM_HMIP_DEV) ($hm(HM_HMIP_VERSION))"
          putsVar "Device-Node" "$hm(HM_HMIP_DEVNODE) ($hm(HM_HMIP_DEVTYPE))"
          putsVar "Address" "$hm(HM_HMIP_ADDRESS) ($hm(HM_HMIP_ADDRESS_ACTIVE))"
          putsVar "SGTIN" $hm(HM_HMIP_SGTIN)
          putsVar "Serial" $hm(HM_HMIP_SERIAL)
          putsVar "DutyCycle, CarrierSense" "$HMIP_DUTYCYCLE %, $HMIP_CARRIERSENSE %"
        puts "</div>"
        puts "<h1 class='helpTitle'><u>HomeMatic-RF (HmRF) Info</u></h1>"
        puts "<div style='display: table; width: 100%;'>"
          putsVar "RF-Module (Firmware)" "$hm(HM_HMRF_DEV) ($hm(HM_HMRF_VERSION))"
          putsVar "Device-Node" "$hm(HM_HMRF_DEVNODE) ($hm(HM_HMRF_DEVTYPE))"
          putsVar "Address" "$hm(HM_HMRF_ADDRESS) ($hm(HM_HMRF_ADDRESS_ACTIVE))"
          putsVar "Serial" $hm(HM_HMRF_SERIAL)
          putsVar "DutyCycle, CarrierSense" "$HMRF_DUTYCYCLE %, $HMRF_CARRIERSENSE %"
          putsVar "Security Key" $HMRF_SECKEY
        puts "</div>"
        puts "</div>"
        puts "</div>"
      puts "</td>"

  puts "</table>"

  # copies the system info as plain text and as a table (both formats at
  # once, the target picks one); navigator.clipboard needs HTTPS, the CCU
  # mostly runs on HTTP, hence execCommand
  puts {
    <script type="text/javascript">
      HelpSystemInfo = {
        // how long the confirmation is shown, in ms
        FEEDBACK_MS: 2000,
        m_timer: null,

        // [[title, [[label, value], ...]], ...] as shown on the page
        collect: function() {
          var clean = function(s) {
            return s.replace(/\s+/g, " ").replace(/^ | $/g, "");
          };
          var blocks = [];
          var titles = document.getElementById("helpSystemInfoBlocks").querySelectorAll("h1.helpTitle");
          for (var i = 0; i < titles.length; i++) {
            var rows = [];
            var list = titles[i].nextElementSibling;
            var lines = list ? list.children : [];
            for (var j = 0; j < lines.length; j++) {
              var cells = lines[j].children;
              if (cells.length >= 2) {
                rows.push([clean(cells[0].textContent).replace(/:$/, ""), clean(cells[1].textContent)]);
              }
            }
            blocks.push([clean(titles[i].textContent), rows]);
          }
          return blocks;
        },

        toText: function(blocks) {
          var out = [];
          for (var i = 0; i < blocks.length; i++) {
            if (i > 0) {
              out.push("");
            }
            out.push(blocks[i][0]);
            for (var j = 0; j < blocks[i][1].length; j++) {
              out.push(blocks[i][1][j][0] + ": " + blocks[i][1][j][1]);
            }
          }
          return out.join("\n");
        },

        // GitHub turns a pasted table into Markdown only if something
        // precedes it. An empty line is needed anyway: Firefox wraps the
        // table in <html><body><!--StartFragment-->, which GitHub keeps,
        // and without the empty line Markdown takes the table for HTML.
        toHTML: function(blocks) {
          var html = "\n\n<table>";
          for (var i = 0; i < blocks.length; i++) {
            var title = blocks[i][0].escapeHTML();
            if (i == 0) {
              html += "<tr><th>" + title + "</th><th></th></tr>";
            } else {
              html += "<tr><td><b>" + title + "</b></td><td></td></tr>";
            }
            for (var j = 0; j < blocks[i][1].length; j++) {
              html += "<tr><td>" + blocks[i][1][j][0].escapeHTML() + "</td><td>" + blocks[i][1][j][1].escapeHTML() + "</td></tr>";
            }
          }
          return html + "</table>";
        },

        copy: function(button) {
          var blocks = this.collect();
          var text = this.toText(blocks);
          var html = this.toHTML(blocks);
          var onCopy = function(e) {
            e.clipboardData.setData("text/plain", text);
            e.clipboardData.setData("text/html", html);
            e.preventDefault();
          };
          var area = document.createElement("textarea");
          area.value = text;
          area.setAttribute("readonly", "readonly");
          area.style.position = "fixed";
          area.style.top = "0";
          area.style.opacity = "0";
          document.body.appendChild(area);
          area.select();
          var ok = false;
          document.addEventListener("copy", onCopy);
          try {
            ok = document.execCommand("copy");
          } catch (err) {
            ok = false;
          }
          document.removeEventListener("copy", onCopy);
          document.body.removeChild(area);
          // selecting the text area took the focus from the button
          button.focus();
          if (ok) {
            this.showDone(button);
          } else {
            // let the user copy by hand
            this.selectBlocks();
          }
        },

        showDone: function(button) {
          var self = this;
          var done = document.getElementById("copySystemInfoDone");
          window.clearTimeout(this.m_timer);
          button.className = "done";
          done.textContent = translateKey("dialogHelpCopySystemInfoDone");
          this.m_timer = window.setTimeout(function() {
            button.className = "";
            done.textContent = "";
            self.m_timer = null;
          }, this.FEEDBACK_MS);
        },

        selectBlocks: function() {
          var range = document.createRange();
          var selection = window.getSelection();
          range.selectNodeContents(document.getElementById("helpSystemInfoBlocks"));
          selection.removeAllRanges();
          selection.addRange(range);
        }
      };
    </script>
  }

  cgi_javascript {
    if { "$from" == "internal" } {
      set href ""
      puts "setFooter('');"
    } else {
      if { "$from" != "login" } {
        set href "/pages/index.htm?NoAutoLogin=true"
      } else {
        set href "/"
        set queryparams ""
        set queryparams [cgi_unquote_input $env(QUERY_STRING)]
        set querysid ""
        if { [regexp "sid=(@\[A-Za-z0-9\]*@)" $queryparams dummy querysid] } then {
          set href "login.htm?sid=$querysid"
        }
      }

      puts "var s = \"\";"
      puts "s += \"<table cellspacing='8' >\";"
      puts "s += \"<tbody>\";"
      puts "s += \"<tr>\";"
      puts "s += \"<td style='vertical-align:middle;'>\";"
      puts "s += \"<div class='FooterButton' onclick='goStart()'  style='text-align:center;'>Zur&uuml;ck\";"
      puts "s += \"</div>\";"
      puts "s += \"</td>\";"
      puts "s += \"</tr>\";"
      puts "s += \"</tbody>\";"
      puts "s += \"</table>\";"
      puts "jQuery(\"#footer\").html(s);"
    }

    puts "goStart = function() \{"
    puts "window.location.href=\"$href\";"
    puts "\}"

    puts "loadExtHelp = function()\{"
    puts "  wndHelp = window.open(\"$HM_HELP_URL?lang=$LANGUAGE&vers=$ver(VERSION)&serial=$SERIAL\", \"Hilfe\", \"toolbar=yes,menubar=yes,location=yes,scrollbars=yes,resizable=yes,width=800,height=600\");"
    puts "\}"

    puts "translatePage('#overviewHelpPage');"
    puts "translateAttribute('#btnCopySystemInfo', 'title', 'dialogHelpBtnCopySystemInfo');"
    puts "translateAttribute('#btnCopySystemInfo', 'aria-label', 'dialogHelpBtnCopySystemInfo');"
    puts "jQuery('#overviewHelpPage').css('display', 'table');"
  }
}


cgi_eval {
#cgi_debug -on
cgi_input
catch {
    import debug
    cgi_debug -on
}

set action "put_page"

http_head

catch { import action }
action_$action
}
