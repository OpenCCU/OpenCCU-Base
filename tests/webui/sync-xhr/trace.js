#!/usr/bin/env node
// Records the synchronous XMLHttpRequests a browser sends while it logs in to
// a running WebUI and walks through its pages, with the caller of each.
// scan.js counts the places in the sources; this shows which of them a page
// really runs through, and how long each blocked the page.
//
// Needs Playwright with Chromium (npm install playwright), which is not a
// dependency of this repository, and a CCU, or a ReGaHss with the www tree
// behind a web server.
//
// Usage:
//   node tests/webui/sync-xhr/trace.js <url> [user] [password] [--json] [--insecure] [page ...]
//   node tests/webui/sync-xhr/trace.js http://ccu.local Admin secret
//   node tests/webui/sync-xhr/trace.js http://ccu.local Admin secret DeviceListPage
// --insecure accepts the certificate of an https URL without checking it.
// Without pages, the pages of the main menu are entered one after the other.
// The exit code is 0 also when synchronous requests were found.
'use strict';

const PAGES = [
  'ControlDevicesPage', 'ControlRoomsPage', 'ControlFunctionsPage', 'ControlFavoritesPage',
  'ControlProgramsPage', 'ControlVariablesPage', 'ControlProtocolPage', 'DeviceListPage',
  'NewDeviceListPage', 'RoomListPage', 'FunctionListPage', 'ProgramListPage',
  'VariableListPage', 'LinkListPage', 'FavoriteListPage', 'SystemConfigPage',
  'SystemControlPage', 'UserAdminPageAdmin', 'DiagramListPage', 'CreateGroupPage',
  'HelpPage', 'StartPage',
];

// Runs in the page before its scripts: wraps XMLHttpRequest.
function record() {
  window.__syncXHR = [];
  const open = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url, async) {
    if (async === false) {
      const stack = (new Error().stack || '').split('\n').slice(2, 8)
        .map((line) => line.trim().replace(/^at /, '').replace(/https?:\/\/[^/]+/, ''));
      const xhr = this;
      const send = xhr.send;
      xhr.send = function (body) {
        let rpc = '';
        try { rpc = JSON.parse(body).method || ''; } catch (ex) { rpc = ''; }
        const started = performance.now();
        try { return send.apply(xhr, arguments); }
        finally {
          window.__syncXHR.push({
            url: String(url).split('?')[0], rpc, ms: Math.round(performance.now() - started), stack,
          });
        }
      };
    }
    return open.apply(this, arguments);
  };
}

async function main() {
  const args = process.argv.slice(2).filter((arg) => arg !== '--json' && arg !== '--insecure');
  const json = process.argv.includes('--json');
  // the password is sent to the server: its certificate is only accepted
  // unchecked when asked for, e.g. for the self-signed one of a CCU
  const insecure = process.argv.includes('--insecure');
  const [url, user = 'Admin', password = ''] = args;
  const pages = args.slice(3).length > 0 ? args.slice(3) : PAGES;
  if (!url) {
    console.error('usage: trace.js <url> [user] [password] [--json] [--insecure] [page ...]');
    process.exit(2);
  }

  const { chromium } = require('playwright');
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 }, ignoreHTTPSErrors: insecure });
  await context.addInitScript(record);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));

  const steps = [];
  const collect = async (step) => {
    const requests = await page.evaluate(() => {
      const found = window.__syncXHR || [];
      window.__syncXHR = [];
      return found;
    }).catch(() => []);
    steps.push({ step, requests });
  };

  await page.goto(new URL('/login.htm', url).href);
  await page.waitForTimeout(1500);
  await collect('login.htm');

  await page.fill('#UserNameShow', user);
  await page.evaluate((name) => { document.getElementById('UserName').value = name; }, user);
  await page.fill('#Password', password);
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'load' }),
    page.evaluate(() => FormSubmit()),
  ]);
  await page.waitForFunction(() => window.WebUI && window.jQuery && jQuery('#menubar').children().length > 0,
    null, { timeout: 30000 }).catch(() => errors.push('the main menu did not appear'));
  await page.waitForTimeout(3000);
  await collect('start');

  for (const name of pages) {
    await page.evaluate((pageName) => WebUI.enter(window[pageName]), name)
      .catch((error) => errors.push(name + ': ' + error));
    await page.waitForTimeout(3000);
    await collect(name);
  }
  // logout() saves the object model and ends the session, then opens logout.htm
  await Promise.all([
    page.waitForURL(/\/logout\.htm/, { timeout: 60000 }),
    page.evaluate(() => logout()),
  ]).catch((error) => errors.push('logout: ' + error));
  await browser.close();

  if (json) {
    console.log(JSON.stringify({ steps, errors }, null, 1));
    return;
  }
  let total = 0;
  for (const { step, requests } of steps) {
    total += requests.length;
    const blocked = requests.reduce((sum, request) => sum + request.ms, 0);
    console.log(`${step}: ${requests.length} synchronous requests, ${blocked} ms`);
    for (const request of requests) {
      console.log(`  ${request.url}${request.rpc ? ' [' + request.rpc + ']' : ''} ${request.ms} ms`);
      console.log('    ' + request.stack.slice(0, 4).join('\n    '));
    }
  }
  console.log(`total: ${total} synchronous requests`);
  if (errors.length > 0) { console.log('errors of the page:\n  ' + [...new Set(errors)].join('\n  ')); }
}

main().catch((error) => { console.error(error); process.exit(1); });
