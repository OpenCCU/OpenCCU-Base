#!/usr/bin/env node
// Tests for the time range of the time module dialog
// (src/webui/rega/www/pages/tabs/admin/msg/timemodule.htm): its begin is a time,
// sunrise or sunset and its end a time, sunset, sunrise or a duration; the begin
// and the end from sunrise or sunset have an offset and limits (not before, not
// after, only between). The dialog keeps them as a time range of times or one
// from sunrise or sunset of ReGaHss with its limits (CalStartEarliest() etc.,
// CalEndAtSunrise()), shows the time range as sentence and its times on some days
// and checks the inputs (OpenCCU/OpenCCU#4828). The script of the page is run in
// a small stub of Prototype and the WebUI functions with the German translations;
// the part of its ReGa script loading a time module is run as JavaScript.
// Run with: node --test tests/webui/test-timemodule-range.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const WEBUI = path.join(__dirname, '..', '..', 'src', 'webui');
const PAGE = fs.readFileSync(path.join(WEBUI, 'rega', 'www', 'pages', 'tabs', 'admin', 'msg', 'timemodule.htm'), 'latin1')
  .replace(/\r\n/g, '\n');
const CHECKS = fs.readFileSync(path.join(WEBUI, 'www_source', 'ise', 'js', 'checkUserInput.js'), 'latin1');
const LANG = path.join(WEBUI, 'www', 'webui', 'js', 'lang');

// the translations of a language
function translations(lang) {
  const extend = (deep, target, source) => {
    for (const [key, value] of Object.entries(source)) { target[key] = Object.assign(target[key] || {}, value); }
    return target;
  };
  const context = { jQuery: { extend }, langJSON: {}, HMIdentifier: {} };
  vm.runInNewContext(fs.readFileSync(path.join(LANG, lang, 'translate.lang.js'), 'latin1'), context);
  return context.langJSON[lang];
}
const DE = translations('de');
const EN = translations('en');

// the script of the page without its ReGa script (an ID written into the
// script is 0: a new time module)
const SCRIPT = /<script type="text\/javascript">([\s\S]*?)<\/script>/.exec(PAGE)[1]
  .replace(/<%[\s\S]*?%>/g, (esp) => (esp.includes('\n') ? '' : '0'));

// the options of the selects of the page
const SELECTS = {};
for (const [, id, body] of PAGE.matchAll(/<select id="(\w+)"[^>]*>([\s\S]*?)<\/select>/g)) {
  SELECTS[id] = [...body.matchAll(/<option value="(\w+)"/g)].map((m) => m[1]);
}

// sunrise, sunset and sunrise of the next day of the preview (as written by the page)
const SUN = [
  { date: '04.12.', rise: '08:00:00', set: '15:54:00', rise2: '08:01:00' },
  { date: '21.06.', rise: '04:43:00', set: '21:31:00', rise2: '04:43:00' },
  { date: '21.12.', rise: '08:13:00', set: '15:55:00', rise2: '08:13:00' },
];

// Runs the script of the page and returns its context, the inputs, the alerts
// and the sent requests.
function load() {
  const inputs = {};
  const alerts = [];
  const requests = [];
  const element = (id) => {
    if (!inputs[id]) {
      const el = { id, value: '', checked: false, disabled: false, visible: true, html: '' };
      el.show = () => { el.visible = true; return el; };
      el.hide = () => { el.visible = false; return el; };
      el.update = (html) => { el.html = html; return el; };
      if (SELECTS[id]) {
        el.options = SELECTS[id].map((value) => ({ value, disabled: false }));
        el.value = SELECTS[id][0];
      }
      inputs[id] = el;
    }
    return inputs[id];
  };
  const context = {
    $: (id) => {
      if (id === 'patternStuff') {
        return {
          set innerHTML(html) {
            for (const [, attrs] of html.matchAll(/<input ([^>]*)\/>/g)) {
              const el = element(/id='([^']+)'/.exec(attrs)[1]);
              el.checked = /checked='checked'/.test(attrs);
            }
          },
        };
      }
      return element(id);
    },
    $F: (id) => element(id).value,
    alert: (text) => alerts.push(text),
    translateKey: (key) => unescape(DE[key] === undefined ? key : DE[key]),
    conInfo: () => undefined,
    addLeadingZero: (i) => (i < 10 ? '0' : '') + i,
    PopupClose: () => undefined,
    Ajax: { Updater: function (target, url, opts) { requests.push(opts.postBody); } },
    SessionId: '@test@',
    TM_ONCE: 8, TM_PERIODIC: 4, TM_DAILY: 9, TM_WEEKLY: 5, TM_MONTHLY: 6, TM_YEARLY: 7,
    TM_MON: 1, TM_TUE: 2, TM_WED: 4, TM_THU: 8, TM_FRI: 16, TM_SAT: 32, TM_SUN: 64, TM_WEEKEND: 96, TM_WORKDAYS: 31,
    TM_SUN_TIMES: undefined,
    JSON,
    Date,
  };
  vm.createContext(context);
  vm.runInContext(CHECKS, context);
  vm.runInContext(SCRIPT, context);
  context.TM_SUN = SUN;
  // (an input is created when used first)
  return { context, inputs: new Proxy(inputs, { get: (target, id) => element(id) }), alerts, requests };
}

const hm = (h, m = 0) => h * 3600 + m * 60;

// a time range with the given properties
const range = (r) => ({
  beginType: 'time', beginTime: null, beginOffset: 0, beginLimit: 'none', beginLimitA: null, beginLimitB: null,
  endType: 'time', endTime: null, endOffset: 0, duration: 0, endLimit: 'none', endLimitA: null, endLimitB: null, ...r,
});

// a time module of ReGaHss with the given properties
const timeModule = (m) => ({ sot: 'sotNone', time: 0, caldur: 0, endoffset: 0, startmin: -1, startmax: -1, endmin: -1, endmax: -1, endsunrise: false, ...m });

const CASES = {
  // from 15 min before sunrise, but not before 06:30, until sunset, but not after 22:00
  day: [range({ beginType: 'sunrise', beginOffset: -15, beginLimit: 'notBefore', beginLimitA: hm(6, 30), endType: 'sunset', endLimit: 'notAfter', endLimitA: hm(22) }),
    timeModule({ sot: 'sotBeforeSunrise', time: 900, startmin: hm(6, 30), endmax: hm(22) })],
  // from sunset, but not before 18:00, until 30 min after sunrise, but not after 07:00
  night: [range({ beginType: 'sunset', beginLimit: 'notBefore', beginLimitA: hm(18), endType: 'sunrise', endOffset: 30, endLimit: 'notAfter', endLimitA: hm(7) }),
    timeModule({ sot: 'sotAfterSunset', startmin: hm(18), endoffset: 1800, endmax: hm(7) })],
  // from 06:00 until 15 min after sunrise (of the same morning)
  morning: [range({ beginType: 'time', beginTime: hm(6), endType: 'sunrise', endOffset: 15 }),
    timeModule({ sot: 'sotAfterSunrise', startmin: hm(6), startmax: hm(6), endoffset: 900, endsunrise: true })],
  // from 20:00 until sunrise (of the next morning)
  evening: [range({ beginType: 'time', beginTime: hm(20), endType: 'sunrise' }),
    timeModule({ sot: 'sotAfterSunset', startmin: hm(20), startmax: hm(20) })],
  // from 30 min before sunset until 23:00
  sunsetUntil23: [range({ beginType: 'sunset', beginOffset: -30, endType: 'time', endTime: hm(23) }),
    timeModule({ sot: 'sotBeforeSunset', time: 1800, endmin: hm(23), endmax: hm(23) })],
  // from sunrise, but only between 06:00 and 07:00, until 10 min before sunset
  between: [range({ beginType: 'sunrise', beginLimit: 'between', beginLimitA: hm(6), beginLimitB: hm(7), endType: 'sunset', endOffset: -10 }),
    timeModule({ sot: 'sotAfterSunrise', startmin: hm(6), startmax: hm(7), endoffset: -600 })],
  // from 07:00 until sunset
  untilSunset: [range({ beginType: 'time', beginTime: hm(7), endType: 'sunset' }),
    timeModule({ sot: 'sotAfterSunrise', startmin: hm(7), startmax: hm(7) })],
  // from sunset for 2 hours
  duration: [range({ beginType: 'sunset', endType: 'duration', duration: 120 }),
    timeModule({ sot: 'sotAfterSunset', caldur: 7200 })],
};

test('a time range is kept as time module from sunrise or sunset with limits', () => {
  const { context } = load();
  for (const [name, [r, m]] of Object.entries(CASES)) {
    assert.deepEqual({ ...context.tmRangeToModule(r) }, m, name);
  }
});

test('a time range of times or with a duration is kept as before', () => {
  const { context } = load();
  assert.deepEqual({ ...context.tmRangeToModule(range({ beginTime: hm(7), endTime: hm(8, 30) })) }, timeModule({ time: hm(7), caldur: 5400 }));
  // (over midnight)
  assert.deepEqual({ ...context.tmRangeToModule(range({ beginTime: hm(22), endTime: hm(6) })) }, timeModule({ time: hm(22), caldur: hm(8) }));
  assert.deepEqual({ ...context.tmRangeToModule(range({ beginTime: hm(7), endType: 'duration', duration: 45 })) }, timeModule({ time: hm(7), caldur: 2700 }));
});

// the properties of a time module as the page loads them (see tmLoadRange())
const loaded = (m) => {
  const bDay = m.sot.includes('Sunrise');
  const iOffset = m.sot.startsWith('sotBefore') ? -m.time : m.time;
  return { sun: bDay ? 'sunrise' : 'sunset', offset: iOffset, duration: m.caldur, endOffset: m.endoffset,
    startMin: m.startmin, startMax: m.startmax, endMin: m.endmin, endMax: m.endmax, endAtSunrise: m.endsunrise };
};

test('a time module from sunrise or sunset is loaded as the time range it was saved from', () => {
  const { context } = load();
  for (const [name, [r, m]] of Object.entries(CASES)) {
    const back = { ...context.tmModuleToRange(loaded(m)) };
    for (const key of Object.keys(r)) {
      // (only the inputs of the begin and the end types matter)
      if (key === 'beginTime' && r.beginType !== 'time') { continue; }
      if (key === 'endTime' && r.endType !== 'time') { continue; }
      assert.deepEqual(back[key], r[key], `${name}: ${key}`);
    }
  }
});

test('a time module of an earlier version is loaded with its offsets', () => {
  const { context } = load();
  const r = context.tmModuleToRange({ sun: 'sunrise', offset: 600, duration: 0, endOffset: -900, startMin: -1, startMax: -1, endMin: -1, endMax: -1, endAtSunrise: false });
  assert.equal(r.beginType, 'sunrise');
  assert.equal(r.beginOffset, 10);
  assert.equal(r.beginLimit, 'none');
  assert.equal(r.endType, 'sunset');
  assert.equal(r.endOffset, -15);
  assert.equal(r.endLimit, 'none');
  const night = context.tmModuleToRange({ sun: 'sunset', offset: -1800, duration: 3600, endOffset: 0, startMin: -1, startMax: -1, endMin: -1, endMax: -1, endAtSunrise: false });
  assert.equal(night.beginType, 'sunset');
  assert.equal(night.beginOffset, -30);
  assert.equal(night.endType, 'duration');
  assert.equal(night.duration, 60);
});

test('a begin limited to one time is loaded as time only if the time range stays the same', () => {
  const { context } = load();
  const module = (m) => ({ sun: 'sunrise', offset: 0, duration: 0, endOffset: 0, startMin: -1, startMax: -1, endMin: -1, endMax: -1, endAtSunrise: false, ...m });
  const reopened = (m) => ({ ...context.tmRangeToModule(context.tmModuleToRange(m)) });
  // (from sunrise, only at 07:00 until 06:00 of the same day: no time range, not a
  // fixed time range of 23 hours)
  const r = context.tmModuleToRange(module({ offset: 600, startMin: hm(7), startMax: hm(7), endMin: hm(6), endMax: hm(6) }));
  assert.equal(r.beginType, 'sunrise');
  assert.equal(r.beginOffset, 10);
  assert.equal(r.beginLimit, 'between');
  assert.equal(r.beginLimitA, hm(7));
  assert.equal(r.beginLimitB, hm(7));
  assert.equal(r.endType, 'time');
  assert.equal(r.endTime, hm(6));
  assert.deepEqual(reopened(module({ offset: 600, startMin: hm(7), startMax: hm(7), endMin: hm(6), endMax: hm(6) })),
    timeModule({ sot: 'sotAfterSunrise', time: 600, startmin: hm(7), startmax: hm(7), endmin: hm(6), endmax: hm(6) }));
  // (only at 13:00 until sunrise of the same morning: not until the next morning)
  assert.deepEqual(reopened(module({ startMin: hm(13), startMax: hm(13), endAtSunrise: true })),
    timeModule({ sot: 'sotAfterSunrise', startmin: hm(13), startmax: hm(13), endsunrise: true }));
  // (from sunset: a begin limit before 12:00 is ignored)
  assert.deepEqual(reopened(module({ sun: 'sunset', startMin: hm(3), startMax: hm(3) })),
    timeModule({ sot: 'sotAfterSunset', startmin: hm(3), startmax: hm(3) }));
  // (a time range of times is still shown with times)
  const day = context.tmModuleToRange(module({ startMin: hm(7), startMax: hm(7), endMin: hm(9), endMax: hm(9) }));
  assert.equal(day.beginType, 'time');
  assert.equal(day.endType, 'time');
  const night = context.tmModuleToRange(module({ sun: 'sunset', startMin: hm(22), startMax: hm(22), endMin: hm(6), endMax: hm(6) }));
  assert.equal(night.beginType, 'time');
  assert.equal(night.endType, 'time');
});

// the times of a time range on a day of the preview as "HH:MM-HH:MM" or "none"
function times(context, r, day) {
  const sun = SUN[day];
  const t = context.tmRangeTimes(r, { rise: context.tmTimeSeconds(sun.rise), set: context.tmTimeSeconds(sun.set), rise2: context.tmTimeSeconds(sun.rise2) });
  return t.none ? 'none' : context.tmFormatSeconds(t.begin) + '-' + context.tmFormatSeconds(t.end);
}

test('the preview computes the times like ReGaHss', () => {
  const { context } = load();
  // (0: 04.12., 1: the longest, 2: the shortest day)
  assert.equal(times(context, CASES.day[0], 0), '07:45-15:54');
  assert.equal(times(context, CASES.day[0], 1), '06:30-21:31');
  assert.equal(times(context, CASES.night[0], 0), '18:00-07:00');
  assert.equal(times(context, CASES.night[0], 1), '21:31-05:13');
  assert.equal(times(context, CASES.morning[0], 0), '06:00-08:15');
  // (sunrise before 06:00: no time range)
  assert.equal(times(context, CASES.morning[0], 1), 'none');
  assert.equal(times(context, CASES.evening[0], 2), '20:00-08:13');
  assert.equal(times(context, CASES.sunsetUntil23[0], 1), '21:01-23:00');
  assert.equal(times(context, CASES.between[0], 0), '07:00-15:44');
  assert.equal(times(context, CASES.between[0], 1), '06:00-21:21');
  assert.equal(times(context, CASES.duration[0], 2), '15:55-17:55');
  // (a latest limit before an earliest one wins)
  assert.equal(times(context, range({ beginType: 'sunrise', beginLimit: 'between', beginLimitA: hm(9), beginLimitB: hm(7), endType: 'sunset' }), 1), '07:00-21:31');
});

test('the preview shows the time range as sentence and its times with the reasons', () => {
  const { context, inputs } = load();
  context.tmWriteRange(CASES.day[0]);
  inputs.tmRange.checked = true;
  context.tmUpdateControls();
  const html = inputs.tmPreview.html;
  assert.match(html, /Ab 15 min vor Sonnenaufgang, aber nicht vor 06:30 Uhr bis Sonnenuntergang, aber nicht nach 22:00 Uhr\./);
  assert.match(html, /Heute \(04\.12\.\):<\/td><td><b>07:45 &ndash; 15:54 Uhr/);
  assert.match(html, /L.ngster Tag \(21\.06\.\):<\/td><td><b>06:30 &ndash; 21:31 Uhr/);
  assert.match(html, /Sonnenaufgang 04:43 &minus; 15 min = 04:28 &rarr; nicht vor 06:30/);
  context.tmWriteRange(CASES.morning[0]);
  context.tmUpdateControls();
  assert.match(inputs.tmPreview.html, /Ab 06:00 Uhr bis 15 min nach Sonnenaufgang\./);
  assert.match(inputs.tmPreview.html, /keine Zeitspanne/);
  // (no preview of invalid inputs or without a time range)
  inputs.tmBeginLimitA.value = '';
  context.tmWriteRange({ ...CASES.day[0], beginLimitA: null });
  context.tmUpdateControls();
  assert.equal(inputs.tmPreview.visible, false);
  context.tmWriteRange(CASES.day[0]);
  inputs.tmRange.checked = false;
  inputs.tsDay.checked = true;
  context.tmUpdateControls();
  assert.equal(inputs.tmPreview.visible, false);
  assert.equal(inputs.tmRangeTable.visible, false);
});

test('the preview shows the day of times on different days of no time range', () => {
  const { context, inputs } = load();
  inputs.tmRange.checked = true;
  // (from 12 hours after sunset 15:54 (03:54 of the next day) until 23:00)
  context.tmWriteRange(range({ beginType: 'sunset', beginOffset: 720, endType: 'time', endTime: hm(23) }));
  context.tmUpdateControls();
  assert.match(inputs.tmPreview.html, /Ende 23:00 liegt nicht nach Beginn 03:54 \(Folgetag\)/);
  // (times on the same day)
  context.tmWriteRange(CASES.morning[0]);
  context.tmUpdateControls();
  assert.match(inputs.tmPreview.html, /Ende \d\d:\d\d liegt nicht nach Beginn 06:00(?! \()/);
});

test('the sentence of a time range', () => {
  const { context } = load();
  assert.equal(context.tmRangeSummary(CASES.night[0]), 'Ab Sonnenuntergang, aber nicht vor 18:00 Uhr bis 30 min nach Sonnenaufgang, aber nicht nach 07:00 Uhr.');
  assert.equal(context.tmRangeSummary(CASES.between[0]), 'Ab Sonnenaufgang, aber nur zwischen 06:00 und 07:00 Uhr bis 10 min vor Sonnenuntergang.');
  assert.equal(context.tmRangeSummary(CASES.duration[0]), 'Ab Sonnenuntergang für 120 min.');
  assert.equal(context.tmRangeSummary(CASES.sunsetUntil23[0]), 'Ab 30 min vor Sonnenuntergang bis 23:00 Uhr.');
});

test('only the inputs of the selected begin, end and limits are shown', () => {
  const { context, inputs } = load();
  inputs.tmRange.checked = true;
  context.tmWriteRange(CASES.day[0]);
  context.tmUpdateControls();
  const visible = (ids) => ids.filter((id) => inputs[id].visible);
  assert.deepEqual(visible(['tmBeginTimeBox', 'tmBeginOffsetBox', 'tmBeginLimitRow', 'tmBeginLimitABox', 'tmBeginLimitBBox']), ['tmBeginOffsetBox', 'tmBeginLimitRow', 'tmBeginLimitABox']);
  assert.deepEqual(visible(['tmEndTimeBox', 'tmEndOffsetBox', 'tmDurationBox', 'tmEndLimitRow', 'tmEndLimitABox', 'tmEndLimitBBox']), ['tmEndOffsetBox', 'tmEndLimitRow', 'tmEndLimitABox']);
  // (the end can not be the same sun time as the begin)
  assert.deepEqual(inputs.tmEndType.options.filter((o) => o.disabled).map((o) => o.value), ['sunrise']);
  context.tmWriteRange(CASES.morning[0]);
  context.tmUpdateControls();
  assert.deepEqual(inputs.tmEndType.options.filter((o) => o.disabled).map((o) => o.value), []);
  assert.equal(inputs.tmEndType.value, 'sunrise');
  assert.deepEqual(visible(['tmBeginTimeBox', 'tmBeginOffsetBox', 'tmBeginLimitRow']), ['tmBeginTimeBox']);
  // (a begin at sunset with an end at sunset is changed to sunrise)
  inputs.tmBeginType.value = 'sunset';
  inputs.tmEndType.value = 'sunset';
  context.tmUpdateControls();
  assert.equal(inputs.tmEndType.value, 'sunrise');
});

test('invalid inputs of a time range are rejected', () => {
  const { context } = load();
  const check = (r) => context.tmCheckRange(range(r));
  assert.equal(check({ beginTime: hm(7), endTime: hm(8) }), '');
  assert.equal(check({ beginTime: null, endTime: hm(8) }), 'timeModuleAlertRangeStart');
  assert.equal(check({ beginTime: hm(7), endTime: null }), 'timeModuleAlertRangeEnd');
  // (equal times would be a point of time, but a duration of 24 hours is a time range)
  assert.equal(check({ beginTime: hm(7), endTime: hm(7) }), 'timeModuleAlertRangeEqual');
  assert.equal(check({ beginTime: hm(7), endType: 'duration', duration: 1440 }), '');
  assert.equal(check({ beginType: 'sunrise', endType: 'time', endTime: hm(7) }), '');
  assert.equal(check({ beginType: 'sunrise', beginOffset: 721, endType: 'sunset' }), 'timeModuleAlertAstroOffset');
  assert.equal(check({ beginType: 'sunrise', beginOffset: NaN, endType: 'sunset' }), 'timeModuleAlertAstroOffset');
  assert.equal(check({ beginType: 'sunrise', endType: 'sunset', endOffset: -721 }), 'timeModuleAlertAstroOffset');
  assert.equal(check({ beginType: 'sunrise', beginLimit: 'notBefore', endType: 'sunset' }), 'timeModuleAlertTimeLimit');
  assert.equal(check({ beginType: 'sunrise', beginLimit: 'between', beginLimitA: hm(6), endType: 'sunset' }), 'timeModuleAlertTimeLimit');
  assert.equal(check({ beginType: 'sunrise', endType: 'sunset', endLimit: 'notAfter' }), 'timeModuleAlertTimeLimit');
  assert.equal(check({ beginType: 'sunrise', endType: 'duration', duration: 0 }), 'timeModuleAlertDuration');
  assert.equal(check({ beginType: 'sunrise', endType: 'duration', duration: 1441 }), 'timeModuleAlertDuration');
  // (a time range from sunset beginning only on the next day)
  assert.equal(check({ beginType: 'sunset', beginLimit: 'notBefore', beginLimitA: hm(1), endType: 'sunrise' }), 'timeModuleAlertNightStartLimit');
  assert.equal(check({ beginType: 'sunset', beginLimit: 'between', beginLimitA: hm(18), beginLimitB: hm(11, 59), endType: 'sunrise' }), 'timeModuleAlertNightStartLimit');
  assert.equal(check({ beginType: 'sunset', beginLimit: 'notAfter', beginLimitA: hm(12), endType: 'sunrise' }), '');
});

test('the dialog saves the limits of a time range', () => {
  const { context, inputs, requests } = load();
  inputs.tmRange.checked = true;
  inputs.tmPoint.checked = false;
  inputs.timebegin.value = '07:30:00';
  inputs.tmBegin.value = '01.06.2026';
  inputs.tmNoEnd.checked = true;
  context.tmWriteRange(CASES.night[0]);
  context.tmUpdateControls();
  context.OnOK();
  assert.equal(requests.length, 1);
  const pb = requests[0];
  assert.match(pb, /integer tmSot = sotAfterSunset;/);
  assert.match(pb, /integer tmEndOffset = 1800;/);
  assert.match(pb, /integer tmStartEarliest = 64800;/);
  assert.match(pb, /integer tmStartLatest = -1;/);
  assert.match(pb, /integer tmEndEarliest = -1;/);
  assert.match(pb, /integer tmEndLatest = 25200;/);
  assert.match(pb, /integer tmEndAtSunrise = 0;/);
});

test('the dialog saves a time range of times without limits', () => {
  const { context, inputs, requests } = load();
  inputs.tmRange.checked = true;
  inputs.timebegin.value = '07:30:00';
  inputs.tmBegin.value = '01.06.2026';
  inputs.tmNoEnd.checked = true;
  context.tmWriteRange(range({ beginTime: hm(22), endTime: hm(6, 30) }));
  context.tmUpdateControls();
  context.OnOK();
  const pb = requests[0];
  assert.match(pb, /string {2}tmTime = '2007-01-01 22:00:00';/);
  assert.match(pb, /integer tmCaldur = 30600;/);
  assert.match(pb, /integer tmSot = sotNone;/);
  assert.match(pb, /integer tmStartEarliest = -1;.*integer tmStartLatest = -1;.*integer tmEndEarliest = -1;.*integer tmEndLatest = -1;.*integer tmEndAtSunrise = 0;/);
});

// the part of the ReGa script of the page loading a time module from sunrise or sunset, as JavaScript
const LOAD_RANGE = (() => {
  const start = PAGE.indexOf('      if (tmObj.SunOffsetType() != sotNone) {\n        ! (a time range from sunrise or sunset');
  assert.notEqual(start, -1, 'loading of a time range not found');
  const end = PAGE.indexOf('\n      }\n', start);
  return PAGE.slice(start, end + 9)
    .replace(/^\s*!.*$/gm, '')
    .replace(/\b(string|integer|boolean) /g, 'var ')
    .replace(/#/g, '+');
})();

test('the dialog loads a time module from sunrise or sunset with its limits', () => {
  for (const [name, [r, m]] of Object.entries(CASES)) {
    const { context, inputs } = load();
    const l = loaded(m);
    const sot = m.sot;
    const tmObj = {
      SunOffsetType: () => sot, CalStartOffset: () => l.offset, CalDuration: () => l.duration, CalEndOffset: () => l.endOffset,
      CalStartEarliest: () => l.startMin, CalStartLatest: () => l.startMax, CalEndEarliest: () => l.endMin, CalEndLatest: () => l.endMax,
      CalEndAtSunrise: () => l.endAtSunrise,
    };
    let written = '';
    vm.runInNewContext(LOAD_RANGE, {
      tmObj, WriteLine: (s) => { written += s + '\n'; },
      sotNone: 'sotNone', sotSunrise: 'sotSunrise', sotBeforeSunrise: 'sotBeforeSunrise', sotAfterSunrise: 'sotAfterSunrise',
    });
    vm.runInContext(written, context);
    assert.equal(inputs.tmRange.checked, true, name);
    const back = context.tmReadRange();
    assert.equal(back.beginType, r.beginType, name);
    assert.equal(back.endType, r.endType, name);
    assert.deepEqual({ ...context.tmRangeToModule(back) }, m, name);
  }
});

test('the texts of the time range are translated', () => {
  const keys = new Set();
  for (const [, key] of PAGE.matchAll(/\$\{(timeModule\w+)\}/g)) { keys.add(key); }
  // (without the beginnings of keys, e.g. "timeModuleLblSelSerialPattern" + ...)
  for (const [, key] of PAGE.matchAll(/["']((?:timeModule(?:Sum|Preview|Opt|Lbl|Alert)|ruleConditionLblTime)\w+)["'](?!\s*\+)/g)) { keys.add(key); }
  const fn = fs.readFileSync(path.join(WEBUI, 'rega', 'www', 'esp', 'system.fn'), 'utf8');
  for (const [, key] of fn.matchAll(/\$\{(ruleConditionLblTime\w+)\}/g)) { keys.add(key); }
  assert.ok(keys.has('timeModuleSumFromUntil') && keys.has('ruleConditionLblTimeNotBefore'));
  for (const key of keys) {
    assert.ok(DE[key] !== undefined, `${key} (de)`);
    assert.ok(EN[key] !== undefined, `${key} (en)`);
  }
});

test('the times of the limits are exact to the second like the other times', () => {
  const { context, inputs } = load();
  inputs.tmRange.checked = true;
  context.tmWriteRange(CASES.day[0]);
  // (shown with the seconds like the begin and the end)
  assert.equal(inputs.tmBeginLimitA.value, '06:30:00');
  assert.equal(inputs.tmEndLimitA.value, '22:00:00');
  context.tmWriteRange(CASES.morning[0]);
  assert.equal(inputs.rangestart.value, '06:00:00');
  // (limits with seconds)
  const r = range({ beginType: 'sunrise', beginLimit: 'notBefore', beginLimitA: hm(6, 30) + 15, endType: 'sunset', endLimit: 'between', endLimitA: hm(20) + 5, endLimitB: hm(21) + 59 });
  context.tmWriteRange(r);
  assert.equal(inputs.tmBeginLimitA.value, '06:30:15');
  assert.equal(inputs.tmEndLimitB.value, '21:00:59');
  const back = context.tmReadRange();
  assert.equal(back.beginLimitA, hm(6, 30) + 15);
  assert.deepEqual({ ...context.tmRangeToModule(back) }, timeModule({ sot: 'sotAfterSunrise', startmin: hm(6, 30) + 15, endmin: hm(20) + 5, endmax: hm(21) + 59 }));
  assert.equal(times(context, back, 1), '06:30:15-21:00:59');
  assert.equal(context.tmRangeSummary(back), 'Ab Sonnenaufgang, aber nicht vor 06:30:15 Uhr bis Sonnenuntergang, aber nur zwischen 20:00:05 und 21:00:59 Uhr.');
  // (a time with or without seconds can be entered)
  inputs.tmBeginLimitA.value = '06:45';
  assert.equal(context.tmReadRange().beginLimitA, hm(6, 45));
});
