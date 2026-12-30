#!/usr/bin/env node
// Tests for the detection of the profile of a direct link:
// get_cur_profile2 of src/webui/www/config/ic_common.tcl compares the
// parameters of the link with those of the profiles of its easymode page
// (src/webui/www/config/easymodes/<receiver>/<sender>.tcl). A profile has to be
// found again with every value its page offers (OpenCCU/OpenCCU#4991), but not
// for combinations of the parameters of its subsets which the page can't show.
// The Tcl files are run with tclsh, the tests are skipped without one. Each
// test saves a link like base_put_profile and set_profiles do and opens it again.
// Run with: node --test tests/webui/test-easymode-profiles.js
'use strict';

const assert = require('node:assert/strict');
const childProcess = require('node:child_process');
const path = require('node:path');
const test = require('node:test');

const WWW = path.join(__dirname, '..', '..', 'src', 'webui', 'www');
const PAGE = 'SWITCH/SHUTTER_CONTACT';
const FREE_VALUE = '99999999'; // "enter value" of the time selections

const TCL = String.raw`
fconfigure stdin -encoding utf-8
fconfigure stdout -encoding utf-8
set env(DOCUMENT_ROOT) $www/

# an interpreter with a script of the WebUI, without the CCU
proc load_script {script} {
  set i [interp create]
  $i eval [list set env(DOCUMENT_ROOT) $::www/]
  $i eval {
    rename source tcl_source
    # (the scripts are Latin-1, which Tcl 9 does not read by default)
    proc source {file} { if {$file != "once.tcl"} { uplevel 1 [list tcl_source -encoding iso8859-1 $file] } }
    foreach name {loadOnce sourceOnce html cgi_eval read_assignment_file read_links cmd_link_paramset2} { proc $name args {} }
    proc cgi_quote_html {text} { return $text }
  }
  $i eval [list source $::www/config/$script]
  $i eval { proc read_links {} {}; proc cmd_link_paramset2 args {} }
  return $i
}

proc open_link {page link} {
  foreach {receiver sender} [split $page /] break
  set i [load_script ic_common.tcl]
  $i eval [list set dev_descr_sender(TYPE) $sender]
  $i eval [list set dev_descr_receiver(TYPE) $receiver]
  $i eval [list array set link $link]
  $i eval [list set page $::www/config/easymodes/$page.tcl]
  $i eval {
    set mapped_profile unset
    set sender_address A:1
    set receiver_address B:1
    source $page
    foreach name [info globals PROFILE_*] {
      foreach param [array names $name] { set descr($param) {MIN 0 MAX 111600} }
    }
    foreach param [array names link] { set descr($param) {MIN 0 MAX 111600} }
    rename puts tcl_puts
    proc puts args {}
  }
  foreach name [$i eval {info globals {[PS]*_[0-9]*}}] { emit $name [$i eval [list array get $name]] }
  emit CURRENT [$i eval {get_cur_profile2 link PROFILES_MAP PROFILE_TMP $dev_descr_sender(TYPE)}]
  $i eval {set_htmlParams BidCos-RF B:1 link descr receiver $dev_descr_sender(TYPE)}
  emit HTML [$i eval {array get HTML_PARAMS}]
  interp delete $i
}

# name and list as lines with hexadecimal elements
proc emit {name values} {
  set line $name
  foreach value $values { binary scan [encoding convertto utf-8 $value] H* hex; append line " x$hex" }
  puts $line
}
`;

function tcl(commands) {
  const result = childProcess.spawnSync('tclsh', [], {
    encoding: 'utf8',
    maxBuffer: 1 << 28,
    input: `set www {${WWW}}\n${TCL}\n${commands}\nexit 0\n`,
  });
  // (tclsh continues after an error of a script from stdin)
  assert.equal(result.stderr, '');
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

const SKIP = childProcess.spawnSync('tclsh', [], { input: 'exit 0\n' }).error ? 'tclsh is not installed' : false;
const options = { skip: SKIP };

// the selections of a profile: [{ name, values, selected }]
function selectsOf(html) {
  return [...html.matchAll(/<select ([^>]*)>(.*?)<\/select>/gs)].map(([, attributes, body]) => {
    const entries = [...body.matchAll(/<option value="([^"]*)"( selected="selected")?>/g)];
    return {
      name: attributes.match(/name="([^"]*)"/)[1],
      values: entries.map(([, value]) => value),
      selected: (entries.find(([, , selected]) => selected) ?? entries[0])[1],
    };
  });
}

// opens links (objects with the parameters), returns the page of each one
function open(links) {
  const quote = (link) => Object.entries(link).map(([name, value]) => `${name} {${value}}`).join(' ');
  const output = tcl(links.map((link) => `open_link ${PAGE} {${quote(link)}}\nputs END`).join('\n'));
  return output.split('END\n').slice(0, -1).map((text) => {
    const page = {};
    for (const line of text.trim().split('\n')) {
      const [name, ...values] = line.split(' ');
      const decoded = values.map((value) => Buffer.from(value.slice(1), 'hex').toString());
      page[name] = {};
      if (name === 'CURRENT') { page[name] = Number(decoded[0]); continue; }
      for (let i = 0; i < decoded.length; i += 2) { page[name][decoded[i]] = decoded[i + 1]; }
    }
    page.selects = (profile) => selectsOf(page.HTML[`separate_${profile}`]);
    return page;
  });
}

// the parameters written for a profile with the given selections
function save(page, profile, selection) {
  const link = {};
  for (const [name, value] of Object.entries(page[`PROFILE_${profile}`])) {
    if (!name.startsWith('UI_')) { link[name] = value.trim().split(' ')[0]; }
  }
  for (const [name, value] of Object.entries(selection)) {
    if (!name.startsWith('subset_')) { link[name] = value; continue; }
    const { NAME, SUBSET_OPTION_VALUE, ...params } = page[`SUBSET_${value}`];
    Object.assign(link, params);
  }
  return link;
}

const EMPTY = SKIP ? null : open([{}])[0];

const PROFILES = { 1: 'switch on/off', 2: 'change signal' };

for (const [profile, title] of Object.entries(PROFILES)) {
  test(`profile ${profile} (${title}) is found again with each value of its page`, options, () => {
    const selects = EMPTY.selects(profile);
    assert.deepEqual(selects.map(({ name }) => name), [`subset_${profile}_1`,
      'SHORT_ONDELAY_TIME', 'SHORT_ON_TIME', 'SHORT_OFFDELAY_TIME', 'SHORT_OFF_TIME']);
    const selections = [];
    for (const subset of selects[0].values) {
      const defaults = Object.fromEntries(selects.map(({ name, selected }) => [name, selected]));
      defaults[selects[0].name] = subset;
      selections.push(defaults);
      for (const { name, values } of selects.slice(1)) {
        for (const value of values) { selections.push({ ...defaults, [name]: value === FREE_VALUE ? '77.5' : value }); }
      }
    }
    const pages = open(selections.map((selection) => save(EMPTY, profile, selection)));
    pages.forEach((page, index) => {
      const message = JSON.stringify(selections[index]);
      assert.equal(page.CURRENT, Number(profile), message);
      const shown = page.selects(profile).map(({ name, selected }) => [name, Number(selected)]);
      const saved = Object.entries(selections[index]).map(([name, value]) => [name, Number(value)]);
      assert.deepEqual(shown, saved, message);
    });
  });
}

test('the defaults of a new link are unchanged', options, () => {
  for (const profile of Object.keys(PROFILES)) {
    const link = save(EMPTY, profile, {});
    assert.deepEqual([link.SHORT_ONDELAY_TIME, link.SHORT_ON_TIME, link.SHORT_OFFDELAY_TIME, link.SHORT_OFF_TIME],
      ['0', '111600', '0', '111600']);
  }
  assert.deepEqual(EMPTY.selects(1)[0].selected, '1');
  assert.deepEqual(EMPTY.selects(2)[0].selected, '3');
});

test('combinations the page does not offer are no standard profile', options, () => {
  const conditions = (off, offDelay, on, onDelay) => ({
    SHORT_CT_OFF: off, SHORT_CT_OFFDELAY: offDelay, SHORT_CT_ON: on, SHORT_CT_ONDELAY: onDelay,
  });
  const links = [
    // toggles whenever the contact opens or closes
    { ...save(EMPTY, 1, {}), ...conditions(0, 0, 0, 0) },
    { ...save(EMPTY, 1, {}), ...conditions(2, 2, 2, 2) },
    { ...save(EMPTY, 1, {}), ...conditions(0, 2, 2, 0) },
    { ...save(EMPTY, 2, {}), ...conditions(0, 0, 2, 2) },
    { ...save(EMPTY, 2, {}), ...conditions(5, 5, 0, 5) },
    // other values which are not on the page
    { ...save(EMPTY, 1, { subset_1_1: 1 }), SHORT_COND_VALUE_LO: 60 },
    { ...save(EMPTY, 1, { subset_1_1: 1 }), SHORT_JT_OFF: 0 },
    { ...save(EMPTY, 2, { subset_2_1: 3 }), LONG_ACTION_TYPE: 1 },
  ];
  assert.deepEqual(open(links).map(({ CURRENT }) => CURRENT), links.map(() => 0));
});

test('a profile template of the user can be saved and loaded', options, () => {
  const output = tcl(String.raw`
    set i [load_script ic_neweasymode.cgi]
    set file [file join [pwd] profile-test-[pid].tcl]
    $i eval [list source $www/config/easymodes/${PAGE}.tcl]
    $i eval [list set USERPROFILEFILE $file]
    $i eval { set USERPROFILESPATH ""; set actor ""; set PROFILES_MAP(1.1) template
      array set PROFILE_1.1 [array get PROFILE_1]; StoreFile PROFILES_MAP }
    set code [catch {
      set new [interp create]
      $new eval [list set env(DOCUMENT_ROOT) $www/]
      $new eval [list source $file]
      puts "[$new eval {set PROFILES_MAP(1.1)}] [$new eval {set PROFILE_1.1(SHORT_CT_ON)}] [$new eval {set PROFILE_1.1(SHORT_ON_TIME)}]"
    } message]
    file delete $file
    if {$code} { error $message }`);
  assert.equal(output, 'template 2 111600\n');
});
