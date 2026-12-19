// Tests for BidCoS_RF.setConfigurationRF/getConfigurationRF (src/webui/www/api/methods/bidcosrf):
// approved gateway serial replacements ("Migrate From") and the header of rfd.conf that is kept
// (OpenCCU/OpenCCU#4871). Needs tclsh.
// Run with: node --test tests/webui/test-bidcos-gateway-configuration.js
'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { spawnSync } = require('node:child_process');
const test = require('node:test');

const source = path.join(__dirname, '../../src/webui/www/api');

test('saving the gateway configuration keeps approved replacements with the new serial', () => {
  const script = String.raw`
source [file join [lindex $argv 0] eq3 common.tcl]
set base [file join [lindex $argv 0] methods bidcosrf]
set cfgPath [file join [lindex $argv 1] rfd.conf]
proc jsonrpc_response {value} { set ::result $value }
proc json_toString {value} { return "\"$value\"" }
proc expect {value message} { if {!$value} { error $message } }
proc readFile {path} {
  set in [open $path r]
  set text [read $in]
  close $in
  return $text
}
proc save {entries} {
  global cfgPath base
  set args(interfaces) $entries
  set script [readFile [file join $base setconfiguration-rf.tcl]]
  eval [string map [list /etc/config/rfd.conf [list $cfgPath]] $script]
  return $::result
}
set out [open $cfgPath w]
puts $out {Address = 0x123456
[Interface 0]
Type = CCU2
[Interface 1]
Type = HMLGW2
Name = Bureau
Serial Number = CCU2GWKELL
[Interface 10]
Type = HMLGW2
Name = Garage
Serial Number = CCU2GWGARA}
close $out
set before [readFile $cfgPath]
set garage {type HMLGW2 userName Garage serialNumber CCU2GWGARA}
set bureau {type HMLGW2 userName Bureau serialNumber CCU2GWBUER}
expect [expr {![save [list [concat $bureau {migrateFrom NOTFOUND1A}] $garage]]}] {unknown source accepted}
expect [expr {[readFile $cfgPath] eq $before}] {validation failure overwrote the file}
expect [expr {![save [list [concat $bureau {migrateFrom CCU2GWGARA}] $garage]]}] {still-configured source accepted}
expect [expr {[readFile $cfgPath] eq $before}] {invalid replacement overwrote the file}
set reused {type HMLGW2 userName Bureau serialNumber CCU2GWGARA}
expect [expr {![save [list [concat $reused {migrateFrom CCU2GWKELL}]]]}] {migration to a previously configured serial accepted}
expect [expr {[readFile $cfgPath] eq $before}] {migration to a reused serial overwrote the file}

expect [save [list [concat $bureau {migrateFrom CCU2GWKELL}] $garage]] {valid save failed}
set current [readFile $cfgPath]
expect [expr {[string first {Type = CCU2} $current] >= 0}] {local radio was lost}
expect [expr {[string first {Serial Number = CCU2GWGARA} $current] >= 0}] {garage was lost}
expect [expr {[string first {Migrate From = CCU2GWKELL} $current] >= 0}] {approved replacement was not saved}
set script [readFile [file join $base getconfiguration-rf.tcl]]
eval [string map [list /etc/config/rfd.conf $cfgPath] $script]
expect [expr {[string first {"migrationSources": "CCU2GWKELL"} $::result] >= 0}] {previous assignment not readable}

expect [save [list $bureau $garage]] {unrelated save failed}
expect [expr {[string first {Migrate From = CCU2GWKELL} [readFile $cfgPath]] >= 0}] {unrelated save discarded pending migration}
set new {type HMLGW2 userName Bureau serialNumber CCU2GWTEST}
expect [save [list $new $garage]] {save without migration failed}
expect [expr {[string first {Migrate From} [readFile $cfgPath]] < 0}] {unapproved migration was stored}
expect [save [list $reused]] {save with a reused serial and no migration failed}
expect [expr {[string first {Migrate From} [readFile $cfgPath]] < 0}] {migration was stored for a reused serial}
`;
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'bidcos-gw-test-'));
  try {
    const file = path.join(dir, 'test.tcl');
    fs.writeFileSync(file, script);
    const run = spawnSync('tclsh', [file, source, dir], { encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr || run.error?.message);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a commented out interface section ends the header and is not written back', () => {
  const script = String.raw`
source [file join [lindex $argv 0] eq3 common.tcl]
set base [file join [lindex $argv 0] methods bidcosrf]
set cfgPath [file join [lindex $argv 1] rfd.conf]
proc jsonrpc_response {value} { set ::result $value }
proc expect {value message} { if {!$value} { error $message } }
proc readFile {path} {
  set in [open $path r]
  set text [read $in]
  close $in
  return $text
}
set out [open $cfgPath w]
puts $out {Address = 0x123456
#[Interface 0]
#Type = CCU2

#[Interface 1]
#Type = USB Interface
#Name = HM-CFG-USB
#Serial Number = USBSERIAL1

[Interface 2]
Type = HMLGW2
Name = Bureau
Serial Number = CCU2GWKELL
Migrate From = CCU2GWOLD1}
close $out
set args(interfaces) [list {type HMLGW2 userName Bureau serialNumber CCU2GWKELL}]
set script [readFile [file join $base setconfiguration-rf.tcl]]
eval [string map [list /etc/config/rfd.conf [list $cfgPath]] $script]
expect $::result {save failed}
set current [readFile $cfgPath]
expect [expr {[string first {#[Interface 0]} $current] >= 0}] {commented local radio section was lost}
expect [expr {[string first {HM-CFG-USB} $current] < 0}] {commented interface section was written back}
expect [expr {[string first "\[Interface 1\]\nType = HMLGW2" $current] >= 0}] {gateway section was not renumbered}
expect [expr {[string first {Migrate From = CCU2GWOLD1} $current] >= 0}] {pending migration of the gateway was lost}
`;
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'bidcos-gw-test-'));
  try {
    const file = path.join(dir, 'test.tcl');
    fs.writeFileSync(file, script);
    const run = spawnSync('tclsh', [file, source, dir], { encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr || run.error?.message);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('an interface section with a comment behind its name is replaced, not kept in the header', () => {
  const script = String.raw`
source [file join [lindex $argv 0] eq3 common.tcl]
set base [file join [lindex $argv 0] methods bidcosrf]
set cfgPath [file join [lindex $argv 1] rfd.conf]
proc jsonrpc_response {value} { set ::result $value }
proc expect {value message} { if {!$value} { error $message } }
proc readFile {path} {
  set in [open $path r]
  set text [read $in]
  close $in
  return $text
}
set out [open $cfgPath w]
puts $out {Address = 0x123456
[Interface 1] # Buero
Type = HMLGW2
Name = Bureau
Serial Number = CCU2GWKELL}
close $out
set args(interfaces) [list {type HMLGW2 userName Bureau serialNumber CCU2GWBUER migrateFrom CCU2GWKELL}]
set script [readFile [file join $base setconfiguration-rf.tcl]]
eval [string map [list /etc/config/rfd.conf [list $cfgPath]] $script]
expect $::result {approved replacement of a commented section header was rejected}
set current [readFile $cfgPath]
expect [expr {[regexp -all {Serial Number} $current] == 1}] {the old section was kept besides the new one}
expect [expr {[string first {Migrate From = CCU2GWKELL} $current] >= 0}] {approved replacement was not saved}
`;
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'bidcos-gw-test-'));
  try {
    const file = path.join(dir, 'test.tcl');
    fs.writeFileSync(file, script);
    const run = spawnSync('tclsh', [file, source, dir], { encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr || run.error?.message);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
