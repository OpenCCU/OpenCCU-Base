/**
 * Sorting of the program logic in the program editor by drag and drop:
 * whole IF / ELSE IF branches, condition groups, conditions and activities.
 * Conditions can also be moved to another condition group and activities to
 * another THEN / ELSE area. The terminal ELSE branch keeps its position. Turning
 * an ELSE IF branch into the ELSE branch keeps the following branches. The CCU
 * changes the editor copy of the program (esp/programs.fn: DnDReorder,
 * DnDReorderBranches, DnDMove, ElseIfToElse).
 * The editor page (pages/tabs/admin/views/programs.htm) calls
 * iseProgramSort.open() when it is loaded, iseProgramSort.beforeSave() and
 * iseProgramSort.whenFieldsSaved() before it saves the program and
 * iseProgramSort.elseIfToElse() for the selection "Else..." of an ELSE IF
 * branch.
 **/
(function (win) {
  'use strict';
  var doc = win.document;
  // Never install the listeners twice. Add-ons that bring a program sorting of their own check this flag.
  if (win.iseProgramSortInstalled) { return; }
  win.iseProgramSortInstalled = true;
  var ruleSort = win.iseProgramSort = {};
  // After a click on OK or Save as new program the editor starts the save 500 ms later and leaves the page
  // when the request ends, so sorting stays locked until then. This is only the way out if no save starts.
  var SAVE_LOCK_MS = 30000;
  // Longest wait for the reload of the rules after a sorting.
  var RELOAD_TIMEOUT_MS = 15000;
  // List owner of an area that does not exist yet: DnDMove creates it (esp/programs.fn).
  var NEW_OWNER = '0';
  // Before a request the saving of an edited field (onchange after the focus left it) must be done:
  // longest wait and poll interval for the open requests of the editor.
  var IDLE_WAIT_MS = 5000;
  var IDLE_POLL_MS = 50;
  // A request of the WebUI that has not ended after this time no longer holds a sorting back.
  var OPEN_REQUEST_MAX_MS = 30000;
  // Longest wait for the answer to a sort request. The request is not sent again: ReGa may have done it.
  var REQUEST_TIMEOUT_MS = 30000;
  var scanPending = false;
  // Schedules a scan of the editor, its rules are loaded and replaced asynchronously.
  function schedule() {
    if (scanPending) { return; }
    scanPending = true;
    win.setTimeout(function () { scanPending = false; ruleSort.scan(); }, 50);
  }
  // Translated text.
  function tr(key) { return win.translateKey(key); }
  // Finds one element in the given scope.
  function $(sel, root) { return (root || doc).querySelector(sel); }
  // Collects all matching elements of the given scope.
  function $all(sel, root) { return Array.prototype.slice.call((root || doc).querySelectorAll(sel)); }
  // Creates a DOM element.
  function el(tag, cls, text) {
    var e = doc.createElement(tag);
    if (cls) { e.className = cls; }
    if (text !== undefined) { e.textContent = text; }
    return e;
  }
  // Reads an attribute.
  function attr(node, name) { return (node && node.getAttribute && node.getAttribute(name)) || ''; }

  var S = ruleSort.state = {
    copyId: '',
    copyEnded: false,
    container: null,
    observer: null,
    sortChanged: false,
    busy: false,
    poisoned: false,
    reloads: null,
    awaitingReload: false,
    saveLocked: false,
    saveTimer: null,
    reloadTimer: null,
    retry: null,
    generation: 0,
    noCondWarn: false,
    result: null,
    notice: null,
    reloadFailedFlag: false,
    reloadReadFailed: false,
    reloadAttempt: 0,
    inflight: 0,
    epoch: 0,
    model: null
  };

  // Watches the rules of the editor: they are loaded one after the other and replaced after every change.
  function watch(container) {
    if (S.observer) { S.observer.disconnect(); S.observer = null; }
    if (S.branchSizer) { S.branchSizer.disconnect(); S.branchSizer = null; }
    S.container = container;
    if (!container) { return; }
    if (win.MutationObserver) {
      S.observer = new win.MutationObserver(schedule);
      S.observer.observe(container, { childList: true, subtree: true });
    }
    if (win.ResizeObserver) { S.branchSizer = new win.ResizeObserver(schedule); S.branchSizer.observe(container); }
  }

  // Resets the state of the requests when the editor page is loaded. An unconfirmed sorting and the
  // notice about a sorting belong to the editor copy and are kept as long as the same copy is edited.
  // The ID alone does not tell: ReGaHss may give the ID of a deleted copy to the next one, so the
  // editor page reports when the copy is discarded (close()) or saved (beforeSave()).
  function resetState(copyId) {
    var same = (copyId !== '') && (copyId === S.copyId) && !S.copyEnded;
    S.generation++;
    S.copyId = copyId;
    S.copyEnded = false;
    // A request still open for the same copy keeps saving blocked until its answer is there (lateAnswer()).
    if (!same) { S.sortChanged = false; S.poisoned = false; S.inflight = 0; S.epoch++; S.notice = null; }
    S.busy = S.inflight > 0;
    S.reloads = null;
    S.awaitingReload = false;
    S.model = null;
    S.noCondWarn = false;
    S.result = null;
    S.reloadFailedFlag = false;
    S.reloadReadFailed = false;
    S.saveLocked = false;
    S.retry = null;
    if (S.saveTimer) { win.clearTimeout(S.saveTimer); S.saveTimer = null; }
    disarmReloadTimer();
    removeRetry();
    watch(null);
    // A drag in progress belongs to the rules shown before.
    if (ruleSort.drag && (ruleSort.drag.active || ruleSort.drag.pending)) { ruleSort.drag.cancel(); }
  }

  // The editor page was loaded for the editor copy copyId (also after a reload of the page).
  ruleSort.open = function (copyId) {
    resetState(String(copyId === undefined || copyId === null ? '' : copyId));
    schedule();
  };

  // The editor page discards the editor copy ("Back"): nothing of it is kept.
  ruleSort.close = function () {
    resetState('');
    S.copyEnded = true;
  };

  // A request changes the editor copy on the CCU. While its answer is open the copy counts as busy, also
  // when the editor page was loaded again meanwhile: begin() returns the function that takes the answer.
  // It calls onAnswer(kind, text) when the page is still the one that sent the request, and handles the
  // answer itself otherwise (lateAnswer()). Answers for a copy that is no longer edited are dropped.
  function begin(onAnswer) {
    var generation = S.generation, epoch = S.epoch;
    S.inflight++;
    return function (kind, text) {
      if (epoch !== S.epoch) { return; }
      S.inflight = Math.max(0, S.inflight - 1);
      if (generation === S.generation) { onAnswer(kind, text); return; }
      lateAnswer(kind);
    };
  }
  // The answer of a request that was sent before the editor page was loaded again. The page may show
  // the copy as it was before the change, so it is loaded once more after a change; an unconfirmed
  // change blocks saving as usual.
  function lateAnswer(kind) {
    if (!S.inflight) { S.busy = false; }
    if (kind === 'ERR') { setStatus(''); return; }
    if (kind === 'OK') {
      S.sortChanged = true;
      if (typeof win.reloadPage === 'function') { win.reloadPage(); }
      return;
    }
    S.poisoned = true;
    setStatus('');
  }

  // Reads the program structure rendered by the original editor.
  function readModel(container) {
    var m = { rules: [], containers: [] };
    var ruleEls = [];
    Array.prototype.forEach.call(container.children, function (c) {
      if (c.nodeType === 1 && /^rule\d+$/.test(c.id || '')) { ruleEls.push(c); }
    });
    ruleEls.forEach(function (re, ri) {
      var rid = re.id.replace('rule', '');
      var addCond = $('img[onclick*="AddCondition("]', re);
      var hasCond = !!addCond;
      var rule = { rid: rid, el: re, index: ri, conditional: hasCond, kind: '', condEl: addCond ? addCond.closest('.Rule') : null };
      if (hasCond) { rule.kind = ri === 0 ? 'if' : 'elseif'; }
      else if (ri > 0) { rule.kind = 'else'; }
      rule.groups = [];
      rule.did = '';
      rule.destEl = null;
      $all('img[onclick*="AddSingleCondition("]', re).forEach(function (img) {
        var mm = /AddSingleCondition\(\s*(\d+)\s*,\s*(\d+)\s*\)/.exec(attr(img, 'onclick'));
        if (!mm) { return; }
        var groupEl = img.parentNode && img.parentNode.parentNode;
        if (!groupEl || groupEl === re) { return; }
        var singles = [];
        $all('span[id^="sico"]', groupEl).forEach(function (sp) {
          if (!/^sico\d+$/.test(sp.id)) { return; }
          singles.push({ id: sp.id.replace('sico', ''), el: sp.parentNode });
        });
        rule.groups.push({ cid: mm[2], el: groupEl, singles: singles });
      });
      var acts = [];
      $all('img[onclick*="AddSingleDestination("]', re).forEach(function (img) {
        var mm = /AddSingleDestination\(\s*(\d+)\s*,\s*(\d+)\s*\)/.exec(attr(img, 'onclick'));
        if (mm && !rule.did) { rule.did = mm[2]; rule.destEl = img.closest('.Rule'); }
      });
      $all('span[id^="side"]', re).forEach(function (sp) {
        if (!/^side\d+$/.test(sp.id)) { return; }
        acts.push({ id: sp.id.replace('side', ''), el: sp.parentNode });
      });
      rule.acts = acts;
      // The restart flag of the rule ("stop all running delays"), as its checkbox shows it.
      var borBox = $('input[type="checkbox"][onclick*="SetBreakOnRestart(' + rid + ',"]', re);
      rule.bor = borBox ? !!borBox.checked : null;
      // An empty ELSE part may sit inside the last conditional branch. It is not part of the sortable area.
      var emptyMarker=$('img[onclick*="AddSubRuleDest("]',re);
      rule.emptyElse=emptyMarker&&emptyMarker.closest('.Rule');
      // After ReloadRule the rule sits in a second wrapper div with the same id.
      var tailParent=rule.emptyElse&&rule.emptyElse.parentNode;
      if(tailParent&&tailParent!==re&&!(tailParent.id===re.id&&re.contains(tailParent))){rule.emptyElse=null;}
      m.rules.push(rule);
    });

    var cond = m.rules.filter(function (r) { return r.conditional; });
    var elseRule = null;
    m.rules.forEach(function (r) { if (r.kind === 'else') { elseRule = r; } });
    if (cond.length >= 1) {
      m.containers.push({ type: 'branches', key: 'branches', label: tr('ruleSortLabelBranch'),
        items: cond.map(function (r) { return { id: r.rid, el: r.el }; }),
        rids: cond.map(function (r) { return r.rid; }),
        forbid: (elseRule ? [elseRule.el] : []).concat(m.rules.filter(function(r){return r.emptyElse;}).map(function(r){return r.emptyElse;})) });
    }
    m.rules.forEach(function (r) {
      if (r.groups.length >= 2) {
        m.containers.push({ type: 'groups', key: 'groups' + r.rid, label: tr('ruleSortLabelGroup'),
          rid: r.rid, items: r.groups.map(function (g) { return { id: g.cid, el: g.el }; }), forbid: [] });
      }
      r.groups.forEach(function (g) {
        if (g.singles.length >= 1) {
          m.containers.push({ type: 'conds', key: 'conds' + g.cid, label: tr('ruleSortLabelCond'),
            rid: r.rid, cid: g.cid, items: g.singles, forbid: [] });
        }
      });
      // Empty areas are containers too. An IF / ELSE IF branch without conditions gets a new condition
      // group and the missing ELSE branch is created when an entry is dropped there (owner "0").
      if (r.conditional && !r.groups.length && r.condEl) {
        m.containers.push({ type: 'conds', key: 'newgroup' + r.rid, label: tr('ruleSortLabelCond'),
          rid: r.rid, cid: NEW_OWNER, items: [], forbid: [], area: r.condEl });
      }
      if (r.did) {
        m.containers.push({ type: 'acts', key: 'acts' + r.did, label: tr('ruleSortLabelAct'),
          rid: r.rid, did: r.did, items: r.acts, forbid: [], area: r.destEl });
      }
      if (r.emptyElse) {
        m.containers.push({ type: 'acts', key: 'newelse' + r.rid, label: tr('ruleSortLabelAct'),
          rid: r.rid, did: NEW_OWNER, items: [], forbid: [], area: r.emptyElse });
      }
    });
    return m;
  }
  ruleSort.readModel = readModel;

  // Creates a drag handle.
  function makeHandle(title) {
    var h = el('span', 'RuleSortHandle');
    h.title = title;
    h.setAttribute('data-rulesort', 'handle');
    return h;
  }

  // Marks a sortable entry.
  function decorateItem(item, cont) {
    var node = item.el;
    if (!node) { return; }
    if (node.querySelector && node.querySelector(':scope > .RuleSortHandle')) { return; }
    var h = makeHandle(cont.label + tr('ruleSortMoveSuffix'));
    h.setAttribute('data-rulesort-key', cont.key);
    h.setAttribute('data-rulesort-id', item.id);
    if (cont.type === 'groups') {
      if (node.querySelector(':scope > .RuleSortGroupBar')) { return; }
      var groupbar=el('div','RuleSortGroupBar');
      h.classList.add('RuleSortGroupHandle'); h.textContent='\u2195 ' + tr('ruleSortLogicalGroup');
      groupbar.appendChild(h); node.insertBefore(groupbar,node.firstChild);
    } else { node.insertBefore(h, node.firstChild); }
    node.setAttribute('data-rulesort-item', cont.key);
    if(cont.type==='groups'){node.setAttribute('data-rulesort-group',item.id);}
  }

  function branchList(model) { return model.rules.filter(function (r) { return r.kind; }); }
  // An IF / ELSE IF branch without condition counts as true in ReGaHss: the following branches never run.
  function blockingBranch(model) {
    var rules = branchList(model);
    return rules.some(function (r, i) { return r.conditional && !r.groups.length && i < rules.length - 1; });
  }

  // Creates the vertical bar of a program branch. A single IF branch cannot be sorted and gets no handle.
  function buildBranchBar(rule, sortable) {
    var bar=el('div','RuleSortBranchBar'); bar.setAttribute('data-rulesort','branchbar');
    if(rule.conditional){
      if(sortable){
        var h=makeHandle(tr('ruleSortMoveBranch'));
        h.setAttribute('data-rulesort-key','branches'); h.setAttribute('data-rulesort-id',rule.rid);
        bar.appendChild(h);
      }
    } else if(rule.kind==='else'){
      bar.classList.add('RuleSortBranchBarElse');
      bar.title=tr('ruleSortElseBar');
      var locked=el('span','RuleSortHandle RuleSortLocked');
      locked.title=tr('ruleSortElseAtEnd');
      locked.setAttribute('aria-disabled','true'); if(rule.acts.length){bar.appendChild(locked);}
    }
    var label=el('span','RuleSortBranchLabel',tr({'if':'ruleSortIf','elseif':'ruleSortElseIf','else':'ruleSortElse'}[rule.kind]));
    label.title=label.textContent;
    bar.appendChild(label);
    rule.el.classList.add('RuleSortBranchRail');
    rule.el.insertBefore(bar,rule.el.firstChild);
    return bar;
  }
  // Adds the status bar above the program editor.
  function ensureToolbar(container) {
    var tb = doc.getElementById('RuleSortToolbar');
    if (tb) { return tb; }
    tb = el('div', 'RuleSortToolbar');
    tb.id = 'RuleSortToolbar';
    var st = el('span', 'RuleSortStatus', '');
    st.id = 'RuleSortStatus';
    tb.appendChild(st);
    container.parentNode.insertBefore(tb, container);
    return tb;
  }

  // Notice after a sorting that is not saved yet.
  function sortNotice() { return tr('ruleSortNotice'); }
  // Shows feedback about the sorting.
  function setStatus(msg, bad) {
    var st = doc.getElementById('RuleSortStatus');
    if (!st) { return; }
    // An unconfirmed sorting stays shown until the editing is discarded.
    if (!msg && S.poisoned) { msg = tr('ruleSortPostfailStatus'); bad = true; }
    if (!msg && S.inflight) { msg = tr('ruleSortSaving'); }
    msg = msg || (S.sortChanged ? sortNotice() : '');
    // The warning about a branch without condition replaces the notice, not an error or progress text.
    if (S.noCondWarn && (!msg || msg === sortNotice())) { msg = tr('ruleSortWarnNoCondition'); bad = true; }
    st.textContent = msg;
    st.title = msg || '';   
    st.className = 'RuleSortStatus' + (bad ? ' RuleSortBad' : '');
  }
  ruleSort.setStatus = setStatus;

  ruleSort.scan = function () {
    var container = doc.getElementById('prgrulecontent');
    if (!container) {
      if (S.container) { watch(null); }
      return;
    }
    if (S.container !== container) { watch(container); }
    ensureToolbar(container);
    if((S.sortChanged || S.poisoned || S.inflight) && (!S.busy || S.inflight) && !doc.getElementById('RuleSortStatus').textContent){setStatus('');}
    var m = S.model = readModel(container);
    var warn = blockingBranch(m);
    if (warn !== S.noCondWarn) {
      S.noCondWarn = warn;
      if (!S.busy) { setStatus(''); }
    }
    // What a request answered before the page was loaded again is shown on the new page and stays until
    // the next request: the rules are loaded one after the other and the warning about a branch without
    // condition may come and go meanwhile, it must not take the place of the reason of a refusal.
    if (S.notice && !S.busy && doc.getElementById('RuleSortStatus').textContent !== S.notice.msg) {
      setStatus(S.notice.msg, S.notice.bad);
    }
    if (S.awaitingReload) {
      // Native ReloadRule calls replace the DOM asynchronously. Wait until all responses finish; after a
      // failed read the retry stays offered and sorting and Save stay blocked.
      if (S.reloadFailedFlag || (S.reloads && Object.keys(S.reloads).length)) { return; }
      S.awaitingReload = false; S.busy = false; S.retry = null;
      disarmReloadTimer();
      removeRetry();
      // The result of the sorting stays visible: the notice for OK, the rejection or warning otherwise.
      if (S.result) { setStatus(S.result.msg, S.result.bad); } else { setStatus(sortNotice()); }
    }

    var sortableBranches = m.rules.filter(function (r) { return r.conditional; }).length > 1;
    branchList(m).forEach(function (r) {
      var bar=r.el.querySelector(':scope > .RuleSortBranchBar'),tailHeight=0;
      // A bar built while the branch was the only one has no handle: build it again when that changed.
      if (bar && r.conditional && (!!bar.querySelector(':scope > .RuleSortHandle')) !== sortableBranches) {
        bar.parentNode.removeChild(bar); bar = null;
      }
      if (!bar) { bar = buildBranchBar(r, sortableBranches); }
      if(r.emptyElse){
        r.emptyElse.classList.add('RuleSortEmptyElse');
        tailHeight=Math.max(0,r.el.getBoundingClientRect().bottom-r.emptyElse.getBoundingClientRect().top);
      }
      r.el.style.setProperty('--ruleSortTailHeight',tailHeight+'px');
      bar.style.bottom=(tailHeight+3)+'px';
    });

    m.containers.forEach(function (c) {
      if (c.type === 'branches') { return; }   
      c.items.forEach(function (it) { decorateItem(it, c); });
    });
  };

  ruleSort.movePerm = function (n, from, insertBefore) {
    var order = [], i;
    for (i = 0; i < n; i++) { order.push(i); }
    var item = order.splice(from, 1)[0];
    var to = insertBefore > from ? insertBefore - 1 : insertBefore;
    order.splice(to, 0, item);
    return order;
  };

  // Checks whether the order changes at all.
  function isIdentity(perm) {
    return perm.every(function (v, i) { return v === i; });
  }

  // Watches the reload of the rules after a sorting.
  function armReloadTimer() {
    disarmReloadTimer();
    S.reloadTimer = win.setTimeout(reloadFailed, RELOAD_TIMEOUT_MS);
  }
  function disarmReloadTimer() {
    if (S.reloadTimer) { win.clearTimeout(S.reloadTimer); S.reloadTimer = null; }
  }
  function removeRetry() {
    var r = doc.getElementById('RuleSortRetry');
    if (r && r.parentNode) { r.parentNode.removeChild(r); }
  }
  // The reload failed. The sorting is done on the CCU, so only the reading is offered again.
  function reloadFailed() {
    S.reloadFailedFlag = true;
    disarmReloadTimer();
    var tb = doc.getElementById('RuleSortToolbar');
    if (!tb || !S.retry) { return; }
    setStatus(tr('ruleSortReloadFailed'), true);
    removeRetry();
    var link = el('span', 'RuleSortRetry', tr('ruleSortReloadRetry'));
    link.id = 'RuleSortRetry';
    link.addEventListener('click', function () {
      var again = S.retry;
      removeRetry();
      setStatus(tr('ruleSortReloading'));
      if (again) { again(); }
    });
    tb.appendChild(link);
  }

  // Reloads the affected branches with ReloadRule() of the editor page, which reports the end of each read.
  // Every call is an attempt of its own: S.reloads counts its open reads per rule and S.reloadReadFailed
  // tells that one of them failed. Reads of an earlier attempt no longer count, so a read that never ends
  // or fails late does not hold back a retry. The attempt is done when all its reads ended well; that also
  // lifts a failure that was only the end of the wait (armReloadTimer()). A read that failed keeps the
  // attempt failed, whatever the other reads answer.
  function reloadRules(rids) {
    if(!rids.length){return;}
    var generation = S.generation;
    var attempt = ++S.reloadAttempt;
    S.reloads = {};
    S.reloadReadFailed = false;
    S.busy=true;S.awaitingReload=true;S.reloadFailedFlag=false;
    rids.forEach(function(rid){S.reloads[rid]=(S.reloads[rid]||0)+1;});
    S.retry = function () { reloadRules(rids); };
    armReloadTimer();
    rids.forEach(function (rid) {
      if (typeof win.ReloadRule !== 'function') { return; }
      win.ReloadRule(rid, function (t) {
        if (generation !== S.generation || !S.awaitingReload || attempt !== S.reloadAttempt) { return; }
        if (S.reloads[rid]) {
          S.reloads[rid]--;
          if (!S.reloads[rid]) { delete S.reloads[rid]; }
        }
        if (!t || t.status !== 200) {
          S.reloadReadFailed = true;
          reloadFailed();
          return;
        }
        if (!S.reloadReadFailed && !Object.keys(S.reloads).length) { S.reloadFailedFlag = false; }
        schedule();
      });
    });
  }

  // Sends the sort request to the CCU. cb(kind, text): kind is "OK", "ERR" (nothing changed),
  // "POSTFAIL" (written, not confirmed) or "UNKNOWN" (no usable answer, the state of the copy is unclear).
  var SAFE_VALUE = /^[0-9A-Za-z,]*$/;
  function api(action, vars, cb) {
    var pb = 'string action = "' + action + '";';
    var names = Object.keys(vars);
    for (var i = 0; i < names.length; i++) {
      if (!SAFE_VALUE.test(String(vars[names[i]]))) { cb('ERR', 'ERR|invalid'); return; }
      pb += 'string ' + names[i] + ' = "' + vars[names[i]] + '";';
    }
    // Without an answer in time the state of the copy is unclear; a late answer is ignored.
    var done = false;
    var timer = win.setTimeout(function () { done = true; cb('UNKNOWN', 'UNKNOWN|timeout'); }, REQUEST_TIMEOUT_MS);
    new win.Ajax.Request('/esp/programs.htm?sid=' + win.SessionId, {
      postBody: win.ReGa.encode(pb),
      onComplete: function (t) {
        if (done) { return; }
        done = true;
        win.clearTimeout(timer);
        var text = String(t.responseText || '').replace(/^\s+|\s+$/g, '');
        var kind = text.split('|')[0];
        if (t.status !== 200 || (kind !== 'OK' && kind !== 'ERR' && kind !== 'POSTFAIL')) { kind = 'UNKNOWN'; }
        cb(kind, text);
      }
    });
  }

  // Translates the code of an ERR answer.
  function errText(text) {
    var code = text.split('|').slice(1).join('|');
    var key = 'ruleSortErr_' + code;
    var t = tr(key);
    return t !== key ? t : code;
  }

  // Lets the CCU apply the new order to the editor copy.
  function request(cont, perm) {
    if (S.busy || S.poisoned || S.saveLocked) { return; }
    S.notice = null;
    var permText = perm.join(',');
    var expected = itemIds(cont);
    var affected, action, vars;
    if (cont.type === 'branches') {
      action = 'DnDReorderBranches';
      vars = { rids: cont.rids.join(','), perm: permText, shown: branchSnapshot(cont.rids) };
      affected = cont.rids.filter(function (r, i) { return perm[i] !== i; });
    } else {
      action = 'DnDReorder';
      vars = { kind: cont.type, rid: cont.rid, expected: expected, perm: permText };
      vars.owner = cont.type === 'groups' ? cont.rid : (cont.type === 'conds' ? cont.cid : cont.did);
      affected = [cont.rid];
    }

    S.busy = true;
    setStatus(tr('ruleSortSaving'));
    api(action, vars, begin(function (kind, text) {
      S.busy = false;
      if (kind === 'OK' && cont.type !== 'branches') {
        var previousItems = cont.items;
        cont.items = perm.map(function (index) { return previousItems[index]; });
      }
      finishRequest(kind, text, affected);
    }));
  }
  ruleSort.request = request;

  // Shows the answer of the CCU and reloads the affected branches with the original editor.
  // The result is kept in S.result, so that it is shown again when the reload of the branches is done.
  function finishRequest(kind, text, affected) {
    if (kind === 'OK') {
      S.sortChanged = true;
      S.result = { msg: sortNotice(), bad: false };
    } else if (kind === 'POSTFAIL') {
      S.poisoned = true;
      S.result = { msg: tr('ruleSortPostfailStatus'), bad: true };
    } else {
      if (kind === 'UNKNOWN') { S.poisoned = true; }
      S.result = { msg: kind === 'ERR' ? tr('ruleSortNotMoved') + errText(text) : tr('ruleSortErr_unknown'), bad: true };
    }
    // The CCU holds something else than the page shows, maybe other branches or entries than the ones
    // named in the request (e.g. after a change in a second view of the editor copy). Nothing was
    // changed; the whole page is loaded again for the same copy and says why on its status line.
    if (kind === 'ERR' && text === 'ERR|stale' && typeof win.reloadPage === 'function') {
      S.notice = S.result;
      win.reloadPage();
      return;
    }
    reloadRules(affected);
    if (kind === 'POSTFAIL') { win.alert(tr('ruleSortPostfailAlert')); }
    setStatus(S.result.msg, S.result.bad);
  }

  // The contents of the rules rids as the page shows them, per rule: "g", its condition groups separated
  // by commas, each the ID of the group followed by "c" and the ID for each of its conditions, "a", the
  // IDs of its activities, "b" and its restart flag (1 or 0). The rules of the branches keep their IDs
  // when their contents move, so the CCU compares this with what it holds (DnDBranchSnapshot() in
  // esp/programs.fn) and refuses a request made for another state, e.g. of a second view of the editor.
  // A rule the page does not show gives a text the CCU never builds, so such a request is refused.
  function branchSnapshot(rids) {
    var rules = (S.model && S.model.rules) || [];
    return rids.map(function (rid) {
      var rule = null;
      rules.forEach(function (r) { if (r.rid === String(rid)) { rule = r; } });
      if (!rule) { return 'gab'; }
      return 'g' + (rule.groups || []).map(function (g) {
        return g.cid + (g.singles || []).map(function (single) { return 'c' + single.id; }).join('');
      }).join(',') +
        'a' + (rule.acts || []).map(function (a) { return a.id; }).join(',') +
        'b' + (rule.bor === true ? '1' : (rule.bor === false ? '0' : ''));
    }).join('');
  }

  // Returns the IDs of the entries of a container as comma separated list.
  function itemIds(cont) { return cont.items.map(function (it) { return it.id; }).join(','); }
  // Returns the list owner of a container of conditions or activities: the condition group or the destination.
  function ownerOf(cont) { return cont.type === 'conds' ? cont.cid : cont.did; }

  // Lets the CCU move a condition or an activity of cont to position ins of the container target.
  function requestMove(cont, from, target, ins) {
    if (S.busy || S.poisoned || S.saveLocked) { return; }
    S.notice = null;
    var vars = { kind: cont.type, rid: cont.rid, owner: ownerOf(cont), trid: target.rid, towner: ownerOf(target),
      item: cont.items[from].id, pos: String(ins), expected: itemIds(cont), texpected: itemIds(target),
      shown: branchSnapshot([cont.rid]), tshown: branchSnapshot([target.rid]) };
    var affected = cont.rid === target.rid ? [cont.rid] : [cont.rid, target.rid];
    S.busy = true;
    setStatus(tr('ruleSortSaving'));
    api('DnDMove', vars, begin(function (kind, text) {
      S.busy = false;
      var fields = text.split('|');
      if (kind === 'OK' && text === 'OK|reload') {
        // A new ELSE branch was created: reload the program like the editor does after AddSubRuleDest().
        S.sortChanged = true;
        win.reloadPage();
        return;
      }
      if (kind === 'OK' && fields.length > 1) {
        // "OK|removed|rule|parent": the ELSE branch lost its last activity and was removed, as when that
        // activity is deleted. Like the editor, drop it from the page and reload its parent rule.
        if (fields.length === 4 && fields[1] === 'removed' && fields[2] === cont.rid && /^\d+$/.test(fields[3])) {
          var removed = doc.getElementById('rule' + fields[2]);
          if (removed && removed.parentNode) { removed.parentNode.removeChild(removed); }
          affected = affected.filter(function (rid) { return rid !== fields[2]; });
          if (affected.indexOf(fields[3]) < 0) { affected.push(fields[3]); }
        } else {
          kind = 'UNKNOWN';
        }
      }
      finishRequest(kind, text, affected);
    }));
  }
  ruleSort.requestMove = requestMove;

  var D = ruleSort.drag = { active: false, pending: null, ghost: null, cont: null, target: null, from: -1, insert: -1, valid: false };

  // Removes the marks of a previous drag.
  function clearMarks() {
    $all('.RuleSortDropBefore, .RuleSortDropAfter, .RuleSortDropInvalid').forEach(function (n) {
      n.classList.remove('RuleSortDropBefore'); n.classList.remove('RuleSortDropAfter'); n.classList.remove('RuleSortDropInvalid');
    });
  }

  // Finds the sortable area of a handle.
  function containerFor(handle) {
    if (!S.model) { return null; }
    var key = attr(handle, 'data-rulesort-key');
    for (var i = 0; i < S.model.containers.length; i++) {
      if (S.model.containers[i].key === key) { return S.model.containers[i]; }
    }
    return null;
  }

  // Returns the drop rectangle of an entry.
  function rectOf(n) {
    var r=n.getBoundingClientRect(),tail=n.querySelector('.RuleSortEmptyElse');
    if(!tail){return r;}
    var bottom=Math.min(r.bottom,tail.getBoundingClientRect().top);
    return {top:r.top,bottom:bottom,left:r.left,right:r.right,width:r.width,height:bottom-r.top};
  }

  D.start = function (handle, x, y) {
    if (S.busy || S.poisoned || S.saveLocked || handle.classList.contains('RuleSortLocked')) { return false; }
    var cont = containerFor(handle);
    // A single entry can only be dragged when it can go to another container of its kind.
    if (!cont || !cont.items.length) { return false; }
    if (cont.items.length < 2 && !(movable(cont) && S.model.containers.some(function (c) { return c.type === cont.type && c !== cont; }))) { return false; }
    var id = attr(handle, 'data-rulesort-id');
    var from = -1;
    cont.items.forEach(function (it, i) { if (it.id === id) { from = i; } });
    if (from < 0) { return false; }
    D.pending = { cont: cont, from: from, x: x, y: y, handle: handle };
    // The handle keeps the focus where it is (preventDefault). An edited field must lose it, so that the
    // editor saves its value (onchange) before the sorting reloads the branch.
    // That also holds for the name and the description of the program above the rules.
    var active = doc.activeElement;
    if (active && active !== doc.body && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName || '') &&
        typeof active.blur === 'function') { active.blur(); }
    return true;
  };

  D.move = function (x, y) {
    if (!D.pending && !D.active) { return; }
    if (!S.model) { D.cancel(); return; }
    if (!D.active) {
      if (Math.abs(x - D.pending.x) + Math.abs(y - D.pending.y) < 6) { return; }   
      D.active = true;
      D.cont = D.pending.cont;
      D.from = D.pending.from;
      D.ghost = el('div', 'RuleSortGhost', D.cont.label);
      doc.body.appendChild(D.ghost);
      D.cont.items[D.from].el.classList.add('RuleSortDragging');
      doc.body.classList.add('RuleSortDragMode');
    }
    D.ghost.style.left = (x + 12) + 'px';
    D.ghost.style.top = (y + 12) + 'px';
    clearMarks();
    D.valid = false;
    D.insert = -1;
    D.target = null;
    var cont = D.cont, items = cont.items, i, r;

    for (i = 0; i < cont.forbid.length; i++) {
      r = rectOf(cont.forbid[i]);
      if (y >= r.top && y <= r.bottom) {
        cont.forbid[i].classList.add('RuleSortDropInvalid');
        D.ghost.className = 'RuleSortGhost RuleSortGhostBad';
        D.ghost.textContent = tr('ruleSortElseAtEndShort');
        return;
      }
    }
    D.ghost.className = 'RuleSortGhost';
    D.ghost.textContent = cont.label;
    // A condition group stays in its branch. The condition area of every other IF / ELSE IF branch says
    // so, also the one of a branch with a single group or without any, which has no groups to sort.
    if (cont.type === 'groups') {
      var foreign = S.model.rules.filter(function (rule) { return rule.conditional && rule.condEl && rule.rid !== cont.rid; });
      for (i = 0; i < foreign.length; i++) {
        r = foreign[i].condEl.getBoundingClientRect();
        if (y >= r.top && y <= r.bottom && x >= r.left && x <= r.right) {
          foreign[i].condEl.classList.add('RuleSortDropInvalid');
          D.ghost.className = 'RuleSortGhost RuleSortGhostBad';
          D.ghost.textContent = tr('ruleSortStayGroup');
          return;
        }
      }
    }
    var sameKind = S.model.containers.filter(function (c) { return c.type === cont.type && c.key !== cont.key; });
    for (i = 0; i < sameKind.length; i++) {
      var span = spanOf(sameKind[i]);
      if (span && y >= span.top && y <= span.bottom && x >= span.left && x <= span.right) {
        if (!movable(cont)) {
          sameKind[i].items.forEach(function (it) { it.el.classList.add('RuleSortDropInvalid'); });
          D.ghost.className = 'RuleSortGhost RuleSortGhostBad';
          D.ghost.textContent = tr('ruleSortStayGroup');
          return;
        }
        // A condition or an activity goes to another condition group or THEN / ELSE area.
        D.target = sameKind[i];
        D.insert = insertIndex(sameKind[i].items, y);
        D.valid = true;
        markInsert(sameKind[i], D.insert);
        return;
      }
    }

    var ins = insertIndex(items, y);
    var firstR = rectOf(items[0].el), lastR = rectOf(items[items.length - 1].el);
    var margin = 40;
    if (y < firstR.top - margin || y > lastR.bottom + margin ||
        x < Math.min(firstR.left, lastR.left) - margin || x > Math.max(firstR.right, lastR.right) + margin) { return; }
    D.insert = ins;
    D.valid = !(ins === D.from || ins === D.from + 1);   
    // The positions right above and below the entry do not change anything.
    if (D.valid) { markInsert(cont, ins); }
  };

  // Conditions and activities can leave their container, condition groups and branches cannot.
  function movable(cont) { return cont.type === 'conds' || cont.type === 'acts'; }
  // Returns the area of a container: its entries, or the empty area of the branch.
  function spanOf(cont) {
    if (cont.items.length) {
      var first = rectOf(cont.items[0].el), last = rectOf(cont.items[cont.items.length - 1].el);
      return { top: first.top, bottom: last.bottom,
        left: Math.min(first.left, last.left), right: Math.max(first.right, last.right) };
    }
    return cont.area ? cont.area.getBoundingClientRect() : null;
  }
  // Returns the position in front of which an entry dropped at y is inserted.
  function insertIndex(items, y) {
    for (var i = 0; i < items.length; i++) {
      var r = rectOf(items[i].el);
      if (y < r.top + r.height / 2) { return i; }
    }
    return items.length;
  }
  // Marks the drop position ins in a container, in an empty one below its title line.
  function markInsert(cont, ins) {
    var items = cont.items;
    if (!items.length) {
      if (cont.area) { (cont.area.querySelector('.CLASS02300') || cont.area).classList.add('RuleSortDropAfter'); }
      return;
    }
    if (ins < items.length) { items[ins].el.classList.add('RuleSortDropBefore'); }
    else { items[items.length - 1].el.classList.add('RuleSortDropAfter'); }
  }

  D.cancel = function () {
    clearMarks();
    if (D.ghost && D.ghost.parentNode) { D.ghost.parentNode.removeChild(D.ghost); }
    if (D.cont && D.from >= 0 && D.cont.items[D.from]) { D.cont.items[D.from].el.classList.remove('RuleSortDragging'); }
    doc.body.classList.remove('RuleSortDragMode');
    D.active = false; D.pending = null; D.ghost = null; D.cont = null; D.target = null; D.from = -1; D.insert = -1; D.valid = false;
  };

  D.end = function () {
    var wasActive = D.active;
    var cont = D.cont, target = D.target, from = D.from, ins = D.insert, valid = D.valid;
    D.cancel();
    if (!wasActive || !valid || ins < 0) { return false; }
    if (target) {
      whenIdle(function () { requestMove(cont, from, target, ins); }, function () {});
      return true;
    }
    var perm = ruleSort.movePerm(cont.items.length, from, ins);
    if (isIdentity(perm)) { return false; }
    whenIdle(function () { request(cont, perm); }, function () {});
    return true;
  };

  // The open requests of the WebUI. Ajax.activeRequestCount is not used for this: it is not counted down
  // when the onComplete handler of a request throws, and would then report an open request for good.
  // Here such a request ends with its exception, and a request without any end is given up after a while.
  var openRequests = [];
  function requestEnded(request) {
    openRequests = openRequests.filter(function (entry) { return entry.request !== request; });
  }
  function hasOpenRequests() {
    var now = new Date().getTime();
    openRequests = openRequests.filter(function (entry) { return now - entry.since < OPEN_REQUEST_MAX_MS; });
    return openRequests.length > 0;
  }
  if (win.Ajax && win.Ajax.Responders) {
    win.Ajax.Responders.register({
      onCreate: function (request) { openRequests.push({ request: request, since: new Date().getTime() }); },
      onComplete: requestEnded,
      onException: requestEnded
    });
  }

  // Calls fn when the open requests of the editor are done. Sorting stays locked meanwhile. When they are
  // still open after IDLE_WAIT_MS (e.g. the saving of a field), nothing is sent: onCancel runs and the user
  // is asked to try again. Both are dropped when another program was opened.
  function whenIdle(fn, onCancel) {
    var generation = S.generation, waited = 0;
    // A new request: what the last one answered is no longer the current result.
    S.notice = null;
    S.busy = true;
    (function poll() {
      if (generation !== S.generation) { return; }
      var open = hasOpenRequests();
      if (open && waited < IDLE_WAIT_MS) { waited += IDLE_POLL_MS; win.setTimeout(poll, IDLE_POLL_MS); return; }
      S.busy = false;
      if (open) {
        onCancel();
        setStatus(tr('ruleSortFieldPending'), true);
        return;
      }
      fn();
    })();
  }

  doc.addEventListener('pointerdown', function (e) {
    if (e.button !== undefined && e.button !== 0) { return; }
    var h = e.target && e.target.closest && e.target.closest('.RuleSortHandle');
    if (!h) { return; }
    if (D.start(h, e.clientX, e.clientY)) { e.preventDefault(); }
  }, true);
  doc.addEventListener('pointermove', function (e) {
    if (D.pending || D.active) { D.move(e.clientX, e.clientY); if (D.active) { e.preventDefault(); } }
  }, true);
  doc.addEventListener('pointerup', function (e) {
    if (D.active) { D.end(); e.preventDefault(); }
    else { D.pending = null; }
  }, true);
  doc.addEventListener('pointercancel', function () { D.cancel(); }, true);
  doc.addEventListener('keydown', function (e) { if (e.key === 'Escape' && (D.active || D.pending)) { D.cancel(); } }, true);

  // Called by the editor page before it saves the program (OK, Save as new program). Answers false while a
  // sorting is running or unconfirmed: the page then does not save.
  ruleSort.beforeSave = function () {
    if (S.busy || S.poisoned || S.inflight) {
      setStatus(S.poisoned ? tr('ruleSortSaveBlockedUnconfirmed') : tr('ruleSortSaveBlockedBusy'), true);
      return false;
    }
    // The editor copy ends with the saving: the editor page loaded next belongs to another copy.
    S.copyEnded = true;
    // The editor saves 500 ms later, a sorting must not start in between.
    S.saveLocked = true;
    if (S.saveTimer) { win.clearTimeout(S.saveTimer); }
    S.saveTimer = win.setTimeout(function () { S.saveLocked = false; S.saveTimer = null; }, SAVE_LOCK_MS);
    return true;
  };

  // Called by the editor page after beforeSave(): calls save when the open requests of the editor are done, so
  // that no changed field is missing in the saved program. When one is still open after IDLE_WAIT_MS nothing
  // is saved, and the user is asked to try again.
  ruleSort.whenFieldsSaved = function (save) {
    whenIdle(save, ruleSort.saveAborted);
  };

  // Called by the editor page when the CCU refused the saving and the editor stays open (iseProgramEditLock.js):
  // the editor copy is still edited, sorting is possible again.
  ruleSort.saveAborted = function () {
    S.copyEnded = false;
    S.saveLocked = false;
    if (S.saveTimer) { win.clearTimeout(S.saveTimer); S.saveTimer = null; }
  };

  // Called by the editor page for the selection "Else..." of the ELSE IF branch behind the rule parentRid
  // (select: its selection box). The CCU turns the branch into the ELSE branch and keeps the following
  // branches (ElseIfToElse in esp/programs.fn). The conditions of the branch are lost, so the user is
  // asked first when it has any.
  ruleSort.elseIfToElse = function (parentRid, select) {
    function back() { if (select) { select.selectedIndex = 1; } }
    if (S.busy || S.poisoned || S.saveLocked) {
      back();
      setStatus(S.poisoned ? tr('ruleSortSaveBlockedUnconfirmed') : tr('ruleSortSaveBlockedBusy'), true);
      return;
    }
    var generation = S.generation;
    // The branch is read when the editor is idle: a condition added just before is shown by then.
    function branchOf() {
      var model = (S.container && S.container.children) ? (S.model = readModel(S.container)) : S.model;
      var branch = null;
      if (model) {
        model.rules.forEach(function (r, i) {
          if (i > 0 && model.rules[i - 1].rid === String(parentRid)) { branch = r; }
        });
      }
      return branch;
    }
    function convert(confirmed) {
      if (generation !== S.generation || S.busy || S.poisoned || S.saveLocked) { back(); return; }
      whenIdle(function () {
        var branch = branchOf();
        if (!confirmed && branch && branch.groups.length && typeof win.YesNoDialog === 'function') {
          new win.YesNoDialog(tr('dialogSafetyCheck'), tr('ruleSortConfirmElse'), function (result) {
            if (result == win.YesNoDialog.RESULT_YES) { convert(true); } else { back(); }
          });
          return;
        }
        S.busy = true;
        setStatus(tr('ruleSortSaving'));
        // The CCU converts the branch only when it holds what is shown (and was asked about) here.
        var vars = { rid: String(parentRid), shown: branch ? branchSnapshot([branch.rid]) : 'gab' };
        api('ElseIfToElse', vars, begin(function (kind, text) {
          S.busy = false;
          // The chain of branches changed: reload the program like the editor does after AddNewElseRule().
          if (kind === 'OK') { S.sortChanged = true; win.reloadPage(); return; }
          back();
          finishRequest(kind, text, []);
        }));
      }, back);
    }
    convert(false);
  };

})(window);
