// Usif Text Flow 2.0 (After Effects) - panel logic.
// Animate: In / Out / Hold animations per letter, word or line, an editor for each animation, simple timing.
// Captions: SRT/VTT -> caption layers with font, size, colours, X / Y, looks; restyle captions already in the comp.
// Looks: save a styled text layer (text style + effects + your own animators) and use it again anywhere.
(function () {
    'use strict';
    var T = window.TF, A = window.TFA, CEP = window.CEP, AR = window.AR, F = window.TFF, LK = window.LK;
    function $(id) { return document.getElementById(id); }
    function qa(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
    function store(k, v) {
        try { if (v === undefined) { var s = localStorage.getItem('tf.' + k); return s ? JSON.parse(s) : null; } localStorage.setItem('tf.' + k, JSON.stringify(v)); }
        catch (e) { return null; }
    }
    function fmt(n, d) { return Number(n).toFixed(d == null ? 2 : d); }
    function clamp(x, a, b) { return x < a ? a : (x > b ? b : x); }
    function debounce(fn, ms) { var t = 0; return function () { clearTimeout(t); t = setTimeout(fn, ms); }; }
    function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
    function esc(s) { return T.esc(s); }
    function fill(el) { var mn = +el.min || 0, mx = +el.max || 100, p = (clamp(+el.value, mn, mx) - mn) / (mx - mn || 1) * 100; el.style.setProperty('--p', p + '%'); }
    function rgb01(hex) { return T.hexToRGB255(hex).map(function (v) { return Math.round(v / 255 * 1000) / 1000; }); }
    function hexOf(a) { return a && a.length >= 3 ? T.rgbToHex(a[0] * 255, a[1] * 255, a[2] * 255) : '#ffffff'; }
    function uniq(list) { var o = [], s = {}; list.forEach(function (x) { if (!s[x]) { s[x] = 1; o.push(x); } }); return o; }
    var IG_URL = 'https://www.instagram.com/1.31yo/';

    // ------------------------------------------------------------ settings
    var DEF = {
        a: { inId: 'fadeUp', outId: 'fade', holdId: '', speed: 'normal', flow: 'natural', holdK: 'normal', exact: null, mirror: true, lib: 'in', cat: 'All' },
        c: { inId: 'popWords', outId: 'fadeWords', holdId: '', speed: 'normal', flow: 'natural', holdK: 'normal', exact: null },
        edits: {}, mine: { in: [], out: [] },
        st: { ps: '', size: 72, fill: '#ffffff', stroke: '#000000', strokeW: 0, x: null, y: null, maxW: 80, upper: false, shadow: true, shDist: 6, shSoft: 12,
              box: false, boxColor: '#000000', boxOp: 60, boxPad: 18, boxRound: 14, lookId: '' },
        offset: 0, markers: true, extend: true, noOverlap: true, target: 'caps', auto: false, safe: false, snap: true, fontAr: false
    };
    var cfg = (function () {
        var s = store('cfg2') || {}, o = {}, k, j;
        for (k in DEF) if (DEF.hasOwnProperty(k)) {
            if (DEF[k] && typeof DEF[k] === 'object' && !(DEF[k] instanceof Array)) { o[k] = {}; for (j in DEF[k]) o[k][j] = DEF[k][j]; if (s[k] && typeof s[k] === 'object') for (j in s[k]) o[k][j] = s[k][j]; }
            else o[k] = s.hasOwnProperty(k) ? s[k] : DEF[k];
        }
        if (!o.mine.in) o.mine.in = []; if (!o.mine.out) o.mine.out = [];
        return o;
    })();
    A.MINE = cfg.mine;
    ['a', 'c'].forEach(function (w) { if (!A.get('in', cfg[w].inId)) cfg[w].inId = ''; if (!A.get('out', cfg[w].outId)) cfg[w].outId = ''; if (!A.get('hold', cfg[w].holdId)) cfg[w].holdId = ''; });
    var save = debounce(function () { store('cfg2', cfg); }, 250);

    // ------------------------------------------------------------ status
    var statusEl = $('status'), statusT = $('statusText'), statusTimer = 0;
    function status(msg, kind) {
        statusEl.className = kind || ''; statusT.textContent = msg; statusT.title = msg; clearTimeout(statusTimer);
        if (kind !== 'busy') statusTimer = setTimeout(function () { statusEl.className = ''; statusT.textContent = 'Ready'; statusT.title = ''; }, kind === 'err' ? 14000 : 6000);
    }
    $('igLink').addEventListener('click', function (ev) { ev.preventDefault(); CEP.openURL(IG_URL); });
    function confirmClick(btn, label, action) {
        var armed = false, timer = 0, orig = btn.textContent;
        btn.addEventListener('click', function () {
            if (!armed) { armed = true; btn.textContent = label; btn.classList.add('confirm'); timer = setTimeout(reset, 3500); return; }
            reset(); action();
        });
        function reset() { armed = false; clearTimeout(timer); btn.textContent = orig; btn.classList.remove('confirm'); }
    }
    function showLog(lines) { var l = $('plog'); if (!lines || !lines.length) { l.hidden = true; l.textContent = ''; return; } l.hidden = false; l.textContent = lines.join('\n'); }
    function copyText(t) {
        var ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select();
        var ok = false; try { ok = document.execCommand('copy'); } catch (e) {} document.body.removeChild(ta); return ok;
    }
    function segBind(id, get, set) {
        qa('#' + id + ' button').forEach(function (b) { b.onclick = function () { set(b.getAttribute('data-v')); segSync(id, get()); }; });
        segSync(id, get());
    }
    function segSync(id, v) { qa('#' + id + ' button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-v') === v); }); }

    // ------------------------------------------------------------ tabs
    qa('.tabs button').forEach(function (b) {
        b.addEventListener('click', function () {
            qa('.tabs button').forEach(function (x) { x.classList.toggle('on', x === b); });
            qa('.tab').forEach(function (t) { t.classList.toggle('on', t.id === 'tab-' + b.getAttribute('data-tab')); });
            var tab = b.getAttribute('data-tab');
            if (tab === 'captions') { stageC.layout(); C.cur = -2; renderCap(); }
            else if (tab === 'animate') { stageA.layout(); playA(); }
            else renderLooks();
        });
    });

    // ------------------------------------------------------------ the open comp
    var ctx = null;
    function compW() { return ctx && ctx.comp ? ctx.comp.w : 1920; }
    function compH() { return ctx && ctx.comp ? ctx.comp.h : 1080; }
    function refreshCtx() {
        return CEP.host('ctx', {}).then(function (r) {
            ctx = (r && r.ok) ? r : null;
            stageC.setFrame(compW(), compH()); syncPosUI(); updateCapsCount();
            return ctx;
        });
    }
    function updateCapsCount() {
        var n = ctx && ctx.comp ? ctx.caps : 0, b = $('cUpdate');
        b.textContent = cfg.target === 'sel' ? 'Update the selected layers' : (n ? 'Update ' + n + ' caption layer' + (n === 1 ? '' : 's') : 'Update CAP layers');
    }

    // ================================================================= ANIMATION MODEL
    function ekey(lib, id) { return lib + '.' + id; }
    function eff(lib, id) {                                  // preset with the user's edits
        if (!id) return null;
        var p = A.get(lib, id); if (!p) return null;
        return lib === 'hold' ? p : A.applyEdits(p, cfg.edits[ekey(lib, id)], lib);
    }
    function setFor(t, text, only) {
        var inP = only === 'out' ? null : eff('in', t.inId), outP = only === 'in' ? null : eff('out', t.outId), holdP = only ? null : A.get('hold', t.holdId);
        if (inP && !inP.ch.length) inP = null;
        if (outP && !outP.ch.length) outP = null;
        var tm = { speed: t.speed, flow: t.flow, exact: t.exact };
        return { inP: inP, outP: outP, holdP: holdP, inT: A.timing(inP, 'in', tm), outT: A.timing(outP, 'out', tm), holdK: A.HOLDK[t.holdK] || 1, rtl: T.isRTL(text || ''), mirror: cfg.a.mirror };
    }
    function nameOf(lib, id) { var p = A.get(lib, id); return p ? p.name : 'None'; }

    // ================================================================= ANIMATE
    var stageA = new T.Stage($('stageA'), { gold: true });
    var LIB = ['in', 'out', 'hold'];
    function summary() {
        var a = cfg.a, parts = [];
        parts.push(a.inId ? nameOf('in', a.inId) : 'no in'); if (a.holdId) parts.push(nameOf('hold', a.holdId)); parts.push(a.outId ? nameOf('out', a.outId) : 'no out');
        $('aSummary').textContent = parts.join(', then ');
        $('nmIn').textContent = nameOf('in', a.inId); $('nmOut').textContent = nameOf('out', a.outId); $('nmHold').textContent = nameOf('hold', a.holdId);
        lookState('aLooks', a);
    }
    // ---- one-click looks
    function buildLooks(hostId, target) {
        var h = $(hostId); h.innerHTML = '';
        A.LOOKS.forEach(function (l) {
            var b = document.createElement('button'); b.className = 'look'; b.textContent = l.name; b.setAttribute('data-id', l.id);
            b.title = nameOf('in', l.inId) + ' / ' + nameOf('out', l.outId) + (l.holdId ? ' / ' + nameOf('hold', l.holdId) : '');
            b.onclick = function () {
                target.inId = l.inId; target.outId = l.outId; target.holdId = l.holdId; target.exact = null; save();
                if (target === cfg.a) { syncA(); buildGrid(); playA(); } else { syncCapAnim(); capChanged(); }
                status('"' + l.name + '" set');
            };
            h.appendChild(b);
        });
    }
    function lookState(hostId, t) {
        qa('#' + hostId + ' .look').forEach(function (b) {
            var l = A.lookById(b.getAttribute('data-id'));
            b.classList.toggle('on', !!l && l.inId === t.inId && l.outId === t.outId && (l.holdId || '') === (t.holdId || ''));
        });
    }
    // ---- library tabs + grid
    segBind('libSeg', function () { return cfg.a.lib; }, function (v) { cfg.a.lib = v; save(); buildChips(); buildGrid(); syncEditor(); });
    function buildChips() {
        var h = $('chips'), list = A.list(cfg.a.lib), have = {}; h.innerHTML = '';
        h.style.display = cfg.a.lib === 'hold' ? 'none' : '';
        list.forEach(function (p) { have[p.cat] = 1; });
        if (cfg.a.cat !== 'All' && !have[cfg.a.cat]) cfg.a.cat = 'All';
        A.CATS.forEach(function (c) {
            if (c !== 'All' && !have[c]) return;
            var b = document.createElement('button'); b.textContent = c === 'Mine' ? 'My animations' : c; if (c === cfg.a.cat) b.className = 'on';
            b.onclick = function () { cfg.a.cat = c; save(); qa('button', h).forEach(function (x) { x.classList.toggle('on', x === b); }); buildGrid(); };
            h.appendChild(b);
        });
    }
    function buildGrid() {
        var g = $('grid'), lib = cfg.a.lib, q = $('search').value.toLowerCase().replace(/^\s+|\s+$/g, ''), cur = cfg.a[lib + 'Id'] || '';
        g.innerHTML = '';
        [{ id: '', name: 'None', cat: '' }].concat(A.list(lib)).forEach(function (p) {
            if (p.id && lib !== 'hold' && cfg.a.cat !== 'All' && p.cat !== cfg.a.cat) return;
            if (p.id && q && (p.name + ' ' + p.cat).toLowerCase().indexOf(q) < 0) return;
            var d = document.createElement('div'); d.className = 'pc' + (p.id === cur ? ' on' : '') + (p.id ? '' : ' none'); d.setAttribute('data-id', p.id);
            d.title = p.id ? p.name : 'No ' + lib + ' animation';
            d.innerHTML = '<div class="ms"><span class="mw"></span></div><div class="nm">' + esc(p.id ? p.name : 'No ' + lib) + '</div>' + (p.cat === 'Mine' ? '<i class="mine">mine</i>' : '') + (cfg.edits[ekey(lib, p.id)] ? '<i class="mine">edited</i>' : '');
            var mw = d.querySelector('.mw'), raf = 0, t0 = 0, units = [], P = null, set = null, len = 1;
            if (!p.id) mw.textContent = 'None';
            else units = T.buildUnits(mw, 'Flow', lib === 'hold' ? 'w' : p.unit);
            function frame(ts) {
                if (!t0) t0 = ts;
                var tl = (ts - t0) / 1000; if (tl > len + 0.45) { t0 = ts; tl = 0; }
                var t = Math.min(tl, len);
                if (lib === 'hold') { var h = A.holdState(p, 3, t, len, false), tr = 'translate(' + h.X.toFixed(3) + 'em,' + h.Y.toFixed(3) + 'em) rotate(' + h.R.toFixed(2) + 'deg) scale(' + h.S.toFixed(3) + ')'; mw.style.transform = mw.style.webkitTransform = tr; }
                else units.forEach(function (u, i) { T.styleUnit(u, A.unitState(set, i, units.length, t, len)); });
                raf = requestAnimationFrame(frame);
            }
            if (p.id) {
                d.onmouseenter = function () {
                    P = eff(lib, p.id); var n = units.length, tm;
                    if (lib === 'in') { tm = { dur: Math.min(P.dur, 0.9) || 0.001, stag: Math.min(P.stag * 2, 0.15) }; set = { inP: P, inT: tm }; len = tm.dur + tm.stag * (n - 1) + 0.6; }
                    else if (lib === 'out') { tm = { dur: Math.min(P.dur, 0.9) || 0.001, stag: Math.min(P.stag * 2, 0.15) }; set = { outP: P, outT: tm }; len = 0.5 + tm.dur + tm.stag * (n - 1); }
                    else len = 2.6;
                    t0 = 0; cancelAnimationFrame(raf); raf = requestAnimationFrame(frame);
                };
                d.onmouseleave = function () { cancelAnimationFrame(raf); units.forEach(T.resetUnit); mw.style.transform = mw.style.webkitTransform = ''; };
            }
            d.onclick = function () { cfg.a[lib + 'Id'] = p.id; save(); qa('.pc', g).forEach(function (x) { x.classList.toggle('on', x === d); }); syncA(); syncEditor(); playA(); };
            g.appendChild(d);
        });
    }
    $('search').addEventListener('input', buildGrid);

    // ---- editor: Position / Scale / Opacity / Blur / Rotation + Letters/Words/Lines + order
    $('edOrder').innerHTML = A.ORDERS.map(function (o) { return '<option value="' + o.v + '">' + o.name + '</option>'; }).join('');
    (function () {
        var h = '';
        A.EDIT.forEach(function (e) { h += '<div class="row sl"><span data-k="' + e.k + '">' + e.name + '</span><input data-k="' + e.k + '" type="range" min="' + e.min + '" max="' + e.max + '" step="' + e.step + '"><output data-k="' + e.k + '"></output></div>'; });
        $('edSliders').innerHTML = h;
    })();
    function edCtx() { var lib = cfg.a.lib, id = cfg.a[lib + 'Id']; return { lib: lib, id: id, base: id ? A.get(lib, id) : null }; }
    function syncEditor() {
        var c = edCtx(), hold = c.lib === 'hold', has = !!c.base;
        $('edTitle').textContent = has ? 'Edit: ' + c.base.name + (hold ? ' (hold)' : (c.lib === 'in' ? ' (in)' : ' (out)')) : 'Edit animation';
        $('edUnitRow').hidden = $('edOrderRow').hidden = $('edSliders').hidden = !has || hold;
        $('edHoldRow').hidden = !has || !hold;
        $('edReset').parentNode.hidden = !has || hold;
        $('edNote').textContent = !has ? 'Pick an animation above, then change how it moves here.' :
            (hold ? 'Hold moves the whole layer while it is on screen.' : (c.lib === 'in' ? 'Where the text starts. It always ends exactly where you placed it.' : 'Where the text goes. It always starts exactly where you placed it.'));
        if (!has || hold) { segSync('holdSeg', cfg.a.holdK); return; }
        var P = eff(c.lib, c.id), v = A.editVals(P), b = A.editVals(c.base);
        A.EDIT.forEach(function (e) {
            var r = qa('#edSliders input[data-k="' + e.k + '"]')[0], o = qa('#edSliders output[data-k="' + e.k + '"]')[0], lab = qa('#edSliders span[data-k="' + e.k + '"]')[0];
            r.value = Math.round(v[e.k] * e.mul); fill(r); o.textContent = Math.round(v[e.k] * e.mul) + e.unit;
            lab.className = Math.abs(v[e.k] - b[e.k]) > 1e-6 ? 'ed-dirty' : '';
        });
        segSync('edUnit', P.unit); $('edOrder').value = P.order;
        var mine = c.base.cat === 'Mine';
        $('edSave').textContent = mine ? 'Delete my animation' : 'Save as my animation';
        $('edSave').className = mine ? 'plain grow danger' : 'tinted grow';
    }
    function setEdit(k, v) {
        var c = edCtx(); if (!c.base || c.lib === 'hold') return;
        var key = ekey(c.lib, c.id), e = cfg.edits[key] || (cfg.edits[key] = {});
        e[k] = v; save(); syncEditor(); playA(); markGrid();
    }
    function markGrid() { var c = edCtx(), d = qa('#grid .pc.on')[0]; if (d && !d.querySelector('.mine') && cfg.edits[ekey(c.lib, c.id)]) d.insertAdjacentHTML('beforeend', '<i class="mine">edited</i>'); }
    qa('#edSliders input[type=range]').forEach(function (r) {
        r.addEventListener('input', function () { var e = A.EDIT.filter(function (x) { return x.k === r.getAttribute('data-k'); })[0]; setEdit(e.k, +r.value / e.mul); });
    });
    segBind('edUnit', function () { var c = edCtx(); return c.base && c.lib !== 'hold' ? eff(c.lib, c.id).unit : 'c'; }, function (v) { setEdit('unit', v); });
    $('edOrder').onchange = function () { setEdit('order', this.value); };
    segBind('holdSeg', function () { return cfg.a.holdK; }, function (v) { cfg.a.holdK = v; save(); playA(); });
    $('edReset').onclick = function () { var c = edCtx(); delete cfg.edits[ekey(c.lib, c.id)]; save(); syncEditor(); buildGrid(); playA(); status('Back to the original ' + (c.base ? c.base.name : '')); };
    $('edSave').onclick = function () {
        var c = edCtx(); if (!c.base) return;
        if (c.base.cat === 'Mine') {
            cfg.mine[c.lib] = cfg.mine[c.lib].filter(function (x) { return x.id !== c.id; }); delete cfg.edits[ekey(c.lib, c.id)];
            if (cfg.a[c.lib + 'Id'] === c.id) cfg.a[c.lib + 'Id'] = ''; if (cfg.c[c.lib + 'Id'] === c.id) cfg.c[c.lib + 'Id'] = '';
            save(); buildChips(); buildGrid(); syncA(); syncEditor(); fillCapSelects(); playA(); status('Deleted'); return;
        }
        $('edSaveRow').hidden = false; $('edName').value = 'My ' + c.base.name; $('edName').focus(); $('edName').select();
    };
    $('edSaveNo').onclick = function () { $('edSaveRow').hidden = true; };
    $('edSaveOk').onclick = function () {
        var c = edCtx(), P = eff(c.lib, c.id), nm = $('edName').value.replace(/^\s+|\s+$/g, '') || ('My ' + c.base.name);
        var tm = A.timing(P, c.lib, cfg.a);
        var m = JSON.parse(JSON.stringify(P)); m.id = 'm' + Date.now(); m.cat = 'Mine'; m.name = nm; m.dur = tm.dur; m.stag = tm.stag; delete m.edited;
        cfg.mine[c.lib].push(m); delete cfg.edits[ekey(c.lib, c.id)]; cfg.a[c.lib + 'Id'] = m.id; cfg.a.cat = 'Mine'; cfg.a.exact = null;
        $('edSaveRow').hidden = true; save(); buildChips(); buildGrid(); syncA(); syncEditor(); fillCapSelects(); playA(); status('Saved "' + nm + '" in My animations');
    };
    $('edName').addEventListener('keydown', function (ev) { if (ev.key === 'Enter') $('edSaveOk').click(); });

    // ---- timing
    segBind('speedSeg', function () { return cfg.a.exact ? '' : cfg.a.speed; }, function (v) { cfg.a.speed = v; cfg.a.exact = null; save(); syncA(); playA(); });
    segBind('flowSeg', function () { return cfg.a.exact ? '' : cfg.a.flow; }, function (v) { cfg.a.flow = v; cfg.a.exact = null; save(); syncA(); playA(); });
    function curTiming() { var s = setFor(cfg.a, ''); return { inDur: s.inT.dur || 0.5, outDur: s.outT.dur || 0.5, stag: s.inP ? s.inT.stag : s.outT.stag }; }
    function syncExact() {
        var t = curTiming();
        $('xInDur').value = t.inDur; $('xOutDur').value = t.outDur; $('xStag').value = t.stag;
        $('xInDurO').textContent = fmt(t.inDur) + 's'; $('xOutDurO').textContent = fmt(t.outDur) + 's'; $('xStagO').textContent = fmt(t.stag, 3) + 's';
        ['xInDur', 'xOutDur', 'xStag'].forEach(function (id) { fill($(id)); });
        $('xInDur').disabled = !cfg.a.inId; $('xOutDur').disabled = !cfg.a.outId;
        $('exactT').textContent = cfg.a.exact ? 'custom' : (cfg.a.speed + ', ' + cfg.a.flow);
    }
    ['xInDur', 'xOutDur', 'xStag'].forEach(function (id) {
        $(id).addEventListener('input', function () {
            var t = curTiming(), ex = { inDur: t.inDur, outDur: t.outDur, inStag: t.stag, outStag: t.stag };
            if (id === 'xInDur') ex.inDur = +this.value; else if (id === 'xOutDur') ex.outDur = +this.value; else ex.inStag = ex.outStag = +this.value;
            cfg.a.exact = ex; save(); syncA(); playA();
        });
    });
    $('xReset').onclick = function () { cfg.a.exact = null; save(); syncA(); playA(); };
    $('aMirror').checked = cfg.a.mirror; $('aMirror').onchange = function () { cfg.a.mirror = this.checked; save(); playA(); };
    function syncA() { segSync('speedSeg', cfg.a.exact ? '' : cfg.a.speed); segSync('flowSeg', cfg.a.exact ? '' : cfg.a.flow); syncExact(); summary(); }

    // ---- preview loop (same maths as the expressions)
    var aRaf = 0, aRun = 0;
    function playA() {
        var text = $('aText').value || 'Text', my = ++aRun, t0 = 0, S = setFor(cfg.a, text);
        var unitIn = S.inP ? S.inP.unit : (S.outP ? S.outP.unit : 'c'), unitOut = S.outP ? S.outP.unit : unitIn;
        var ratio = compH() / compW();
        stageA.setFrame(1000, 1000 * ratio); stageA.setStyle({ size: 110, w: 700 }); stageA.setText(text, unitIn);
        var tw = stageA.tx.offsetWidth, sw = stageA.host.clientWidth || 340, need = tw / (0.8 * sw);
        if (need > 1) stageA.setFrame(1000 * need, 1000 * need * ratio);
        stageA.setPos(stageA.w / 2, stageA.h / 2);
        var nIn = T.buildUnits(document.createElement('span'), text, unitIn).length, nOut = T.buildUnits(document.createElement('span'), text, unitOut).length;
        var inTot = S.inP ? S.inT.dur + S.inT.stag * (nIn - 1) : 0, outTot = S.outP ? S.outT.dur + S.outT.stag * (nOut - 1) : 0;
        var len = inTot + outTot + (S.holdP ? 2.2 : 1.1);
        // the delay between letters is capped at 30% of the layer (like in AE): make the preview layer long enough to show it fully
        len = Math.max(len, (S.inT.stag * (nIn - 1)) / 0.3, (S.outT.stag * (nOut - 1)) / 0.3);
        var mid = inTot + (len - inTot - outTot) / 2, split = unitIn !== unitOut;
        cancelAnimationFrame(aRaf);
        function loop(ts) {
            if (my !== aRun) return;
            if (!t0) t0 = ts;
            var tl = (ts - t0) / 1000; if (tl > len + 0.6) { t0 = ts; tl = 0; }
            var t = Math.min(tl, len), first = t < mid;
            stageA.setText(text, split ? (first ? unitIn : unitOut) : unitIn);
            var ph = { inP: S.inP, outP: S.outP, inT: S.inT, outT: S.outT, rtl: S.rtl, mirror: S.mirror, skipIn: split && !first, skipOut: split && first };
            stageA.render(function (i, n) { return A.unitState(ph, i, n, t, len); }, S.holdP ? A.holdState(S.holdP, S.holdK, t, len, S.rtl && S.mirror) : null);
            aRaf = requestAnimationFrame(loop);
        }
        aRaf = requestAnimationFrame(loop);
    }
    $('aText').addEventListener('input', debounce(playA, 120));
    $('aReplay').onclick = playA;
    $('aFromSel').onclick = function () {
        CEP.host('selText', {}).then(function (r) {
            if (r.ok && r.text) { $('aText').value = r.text.replace(/\n/g, ' '); playA(); status('Text taken from the selected layer'); }
            else status(r.msg || 'Select a text layer first', 'err');
        });
    };
    // ---- apply
    var busy = false;
    function lock(on) { busy = on; ['aApply', 'aRemove', 'cCreate', 'cUpdate', 'lkSave'].forEach(function (id) { $(id).disabled = on; }); }
    function verifyLater(caps) {
        return sleep(700).then(function () { return CEP.host('verify', { caps: !!caps }, { timeout: 15000 }); }).then(function (v) {
            if (v && v.ok && v.errors && v.errors.length) status('Expression problem: ' + v.errors[0] + '  (the text stays visible)', 'err');
            return v;
        });
    }
    $('aApply').onclick = async function () {
        if (busy) return;
        var S = setFor(cfg.a, '');
        if (!S.inP && !S.outP && !S.holdP) return status('Pick an In, Out or Hold animation first', 'err');
        lock(true); status('Applying...', 'busy');
        try {
            var r = await CEP.host('apply', A.payload(S), { timeout: 180000 });
            if (!r.ok) return status(r.msg, 'err');
            var base = 'Applied to ' + r.done + ' layer' + (r.done === 1 ? '' : 's');
            status(r.warnings && r.warnings.length ? base + '  ⚠ ' + r.warnings[0] : base, r.warnings && r.warnings.length ? 'err' : '');
            await verifyLater(false);
        } catch (e) { status('Error: ' + e.message, 'err'); }
        finally { lock(false); }
    };
    $('aRemove').onclick = function () { CEP.host('remove', {}).then(function (r) { status(r.ok ? 'Removed from ' + r.done + ' layer' + (r.done === 1 ? '' : 's') : r.msg, r.ok ? '' : 'err'); }); };
    $('aPreviewAE').onclick = function () { CEP.host('previewAE', {}).then(function (r) { status(r.msg, r.ok ? '' : 'err'); }); };

    // ================================================================= CAPTIONS
    var stageC = new T.Stage($('stageC'), { drag: true });
    var SAMPLE = [
        { s: 0.3, e: 3.0, t: 'Your captions appear here' },
        { s: 3.2, e: 6.2, t: 'مرحباً بكم في القناة' },
        { s: 6.4, e: 9.4, t: 'Drag me to move every caption' }
    ];
    var C = { caps: [], t: 0, playing: false, last: 0, cur: -2, sel: -1 };
    function capList() { return C.caps.length ? C.caps : SAMPLE; }
    function capEnd() { var l = capList(), m = 0; l.forEach(function (c) { if (c.e > m) m = c.e; }); return m || 10; }
    function capText(c) { return cfg.st.upper ? c.t.toUpperCase() : c.t; }
    function capX() { return cfg.st.x != null ? cfg.st.x : Math.round(compW() / 2); }
    function capY() { return cfg.st.y != null ? cfg.st.y : Math.round(compH() * 0.82); }
    var LOOKS = [];
    function curLook() { if (!cfg.st.lookId) return null; for (var i = 0; i < LOOKS.length; i++) if (LOOKS[i].id === cfg.st.lookId) return LOOKS[i]; return null; }
    function lookFx(rec) { return rec && rec.look && rec.look.fxNames ? rec.look.fxNames : []; }
    function styleOut() {
        var st = cfg.st, rec = curLook();
        return { font: st.ps || '', size: st.size, fill: rgb01(st.fill), stroke: rgb01(st.stroke), strokeW: +st.strokeW || 0, x: capX(), y: capY(),
            boxW: Math.round(compW() * st.maxW / 100), label: 9, shadow: { on: st.shadow, op: 70, dist: +st.shDist || 0, soft: +st.shSoft || 0 },
            bg: { on: st.box, color: rgb01(st.boxColor), op: +st.boxOp, pad: +st.boxPad || 0, round: +st.boxRound || 0 },
            look: rec ? rec.look : null, lookOpts: { fx: true, an: true }, lookOn: true };
    }
    function stageStyle() {
        var st = cfg.st, f = st.ps ? F.byPS(FONTS.faces, st.ps) : null, fx = lookFx(curLook());
        return { fam: f ? f.fam : (st.ps ? st.ps.split('-')[0] : ''), w: f ? f.w : 700, it: f ? f.it : false, file: f ? f.file : '', ix: f ? f.ix : 0, size: st.size, color: st.fill,
            stroke: st.stroke, strokeW: st.strokeW, shadow: { on: st.shadow || fx.indexOf('Drop Shadow') >= 0, dist: st.shDist || 6, soft: st.shSoft || 10 },
            glow: fx.some(function (n) { return /glow/i.test(n); }) ? 18 : 0, glowColor: st.fill,
            box: { on: st.box, color: st.boxColor, op: st.boxOp, pad: st.boxPad, round: st.boxRound }, maxW: st.maxW / 100 };
    }
    function applyCapStyle() { stageC.setStyle(stageStyle()); stageC.setPos(capX(), capY()); C.cur = -2; renderCap(); }
    function renderCap() {
        var l = capList(), t = C.t, idx = -1, i;
        for (i = 0; i < l.length; i++) if (t >= l[i].s && t < l[i].e) { idx = i; break; }
        var show = idx, rest = false;
        if (idx < 0 && !C.playing) { show = C.sel >= 0 && C.sel < l.length ? C.sel : 0; rest = true; }
        var c = l[show];
        stageC.visible(show >= 0 && !!c);
        if (!c) return;
        var txt = capText(c), S = setFor(cfg.c, txt), len = c.e - c.s, lt = t - c.s, first = lt < len / 2;
        var uIn = S.inP ? S.inP.unit : (S.outP ? S.outP.unit : 'w'), uOut = S.outP ? S.outP.unit : uIn, split = uIn !== uOut;
        stageC.setText(txt, split ? (first ? uIn : uOut) : uIn);
        if (show !== C.cur) { C.cur = show; qa('.cr').forEach(function (r) { r.classList.toggle('cur', +r.getAttribute('data-i') === show && C.caps.length > 0); }); }
        if (rest) stageC.render(null, null, 1);
        else {
            var ph = { inP: S.inP, outP: S.outP, inT: S.inT, outT: S.outT, rtl: S.rtl, mirror: S.mirror, skipIn: split && !first, skipOut: split && first };
            var fd = Math.min(0.15, len / 3), bo = clamp(Math.min(lt / fd, (len - lt) / fd), 0, 1);
            stageC.render(function (i, n) { return A.unitState(ph, i, n, lt, len); }, S.holdP ? A.holdState(S.holdP, S.holdK, lt, len, S.rtl && S.mirror) : null, bo);
        }
        $('cScrub').value = t; fill($('cScrub'));
        var m = Math.floor(t / 60), s = t - m * 60; $('cTime').textContent = m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
    }
    function refreshPreview() { C.cur = -2; $('cScrub').max = capEnd(); renderCap(); }
    function tick(ts) {
        if (!C.playing) return;
        if (!C.last) C.last = ts;
        C.t += (ts - C.last) / 1000; C.last = ts;
        if (C.t >= capEnd() + 0.3) C.t = 0;
        renderCap(); requestAnimationFrame(tick);
    }
    var PLAY = '<svg width="12" height="12" viewBox="0 0 12 12"><path d="M3 1.8v8.4L10 6z" fill="currentColor"/></svg>', PAUSE = '<svg width="12" height="12" viewBox="0 0 12 12"><path d="M2.5 1.8h2.4v8.4H2.5zM7.1 1.8h2.4v8.4H7.1z" fill="currentColor"/></svg>';
    function setPlaying(on) { C.playing = on; $('cPlay').innerHTML = on ? PAUSE : PLAY; C.last = 0; if (on) requestAnimationFrame(tick); else { C.cur = -2; renderCap(); } }
    $('cPlay').onclick = function () { setPlaying(!C.playing); };
    $('cScrub').addEventListener('input', function () { C.t = +this.value; renderCap(); });
    $('cSafe').checked = cfg.safe; stageC.showSafe(cfg.safe);
    $('cSafe').onchange = function () { cfg.safe = this.checked; save(); stageC.showSafe(this.checked); };
    $('cSnap').checked = cfg.snap; stageC.snap = cfg.snap; $('cSnap').onchange = function () { cfg.snap = this.checked; stageC.snap = this.checked; save(); };
    stageC.onMove = function (x, y, done) { cfg.st.x = x; cfg.st.y = y; save(); syncPosUI(true); if (done) styleChanged(); };
    $('cFrame').onclick = function () {
        status('Grabbing the comp frame...', 'busy');
        CEP.host('grabFrame', {}).then(function (r) {
            if (!r.ok) return status(r.msg, 'err');
            stageC.setImage('file:///' + r.path.replace(/\\/g, '/').replace(/^\//, '') + '?' + Date.now()); status('Preview background = current comp frame');
        });
    };

    // ---- subtitles list
    function setCaps(list, msg) { C.caps = list; C.sel = -1; C.t = list.length ? list[0].s + 0.01 : 0; renderList(); refreshPreview(); if (msg) status(msg); }
    function renderList() {
        var h = $('cList'), has = C.caps.length > 0; h.innerHTML = '';
        $('drop').hidden = has; $('listBar').hidden = !has; h.hidden = !has;
        C.caps.forEach(function (c, i) {
            var r = document.createElement('div'); r.className = 'cr'; r.setAttribute('data-i', i);
            r.innerHTML = '<div class="no">' + (i + 1) + '</div><div class="body"><div class="tm"><input class="ts" type="text" spellcheck="false"><span class="dash">–</span><input class="te" type="text" spellcheck="false"><span class="len"></span></div><textarea spellcheck="false"></textarea></div>' +
                '<div class="acts"><button class="sp" title="Split at the middle word">✂</button><button class="mg" title="Merge with the next caption">↓</button><button class="x" title="Delete">✕</button></div>';
            var ts = r.querySelector('.ts'), te = r.querySelector('.te'), ta = r.querySelector('textarea'), len = r.querySelector('.len');
            function upd() { var d = c.e - c.s; len.textContent = fmt(d, 1) + 's'; len.className = 'len' + (d < 0.6 ? ' short' : ''); }
            ts.value = T.fmtTime(c.s); te.value = T.fmtTime(c.e); ta.value = c.t; ta.dir = 'auto'; upd();
            ts.onchange = function () { var v = T.parseTimeStr(ts.value); if (v == null || v >= c.e) { ts.value = T.fmtTime(c.s); status('Start must be before the end, e.g. 00:00:03,250', 'err'); } else { c.s = v; ts.value = T.fmtTime(v); upd(); refreshPreview(); } };
            te.onchange = function () { var v = T.parseTimeStr(te.value); if (v == null || v <= c.s) { te.value = T.fmtTime(c.e); status('End must be after the start', 'err'); } else { c.e = v; te.value = T.fmtTime(v); upd(); refreshPreview(); } };
            ta.oninput = function () { c.t = ta.value; C.cur = -2; renderCap(); };
            r.querySelector('.x').onclick = function (ev) { ev.stopPropagation(); C.caps.splice(i, 1); renderList(); refreshPreview(); };
            r.querySelector('.sp').onclick = function (ev) { ev.stopPropagation(); var p = T.splitOne(c); if (!p) return status('This caption has only one word', 'err'); C.caps.splice(i, 1, p[0], p[1]); renderList(); refreshPreview(); };
            r.querySelector('.mg').onclick = function (ev) { ev.stopPropagation(); var n = C.caps[i + 1]; if (!n) return status('This is the last caption', 'err'); C.caps.splice(i, 2, { s: c.s, e: Math.max(c.e, n.e), t: c.t + ' ' + n.t }); renderList(); refreshPreview(); };
            r.addEventListener('click', function (ev) { if (/TEXTAREA|INPUT|BUTTON/.test(ev.target.tagName)) return; C.sel = i; C.t = c.s + Math.min(0.5, (c.e - c.s) / 2); setPlaying(false); });
            ta.addEventListener('focus', function () { C.sel = i; if (!C.playing) { C.t = c.s + Math.min(0.5, (c.e - c.s) / 2); C.cur = -2; renderCap(); } });
            h.appendChild(r);
        });
        $('cCount').textContent = C.caps.length + ' caption' + (C.caps.length === 1 ? '' : 's');
    }
    function loadText(txt, name) {
        var l = T.parseSubs(txt);
        if (!l.length) return status('No captions found in ' + (name || 'the text') + '. Is it an SRT or VTT file?', 'err');
        setCaps(l, l.length + ' captions loaded' + (name ? ' from ' + name : ''));
    }
    function readFile(f) { var fr = new FileReader(); fr.onload = function () { loadText(String(fr.result).replace(/^﻿/, ''), f.name); }; fr.onerror = function () { status('Could not read ' + f.name, 'err'); }; fr.readAsText(f, 'utf-8'); }
    $('cImport').onclick = $('cReplace').onclick = function () { $('cFile').click(); };
    $('cFile').onchange = function () { if (this.files[0]) readFile(this.files[0]); this.value = ''; };
    var dz = $('drop');
    ['dragenter', 'dragover'].forEach(function (e) { dz.addEventListener(e, function (ev) { ev.preventDefault(); dz.classList.add('over'); }); });
    ['dragleave', 'drop'].forEach(function (e) { dz.addEventListener(e, function (ev) { ev.preventDefault(); dz.classList.remove('over'); }); });
    dz.addEventListener('drop', function (ev) { var f = ev.dataTransfer.files[0]; if (f) readFile(f); });
    document.addEventListener('dragover', function (ev) { ev.preventDefault(); }); document.addEventListener('drop', function (ev) { ev.preventDefault(); });
    $('cPaste').onclick = function () { $('pasteWrap').hidden = false; $('cPasteBox').focus(); };
    $('cPasteCancel').onclick = function () { $('pasteWrap').hidden = true; };
    $('cPasteLoad').onclick = function () { loadText($('cPasteBox').value, 'the pasted text'); if (C.caps.length) { $('pasteWrap').hidden = true; $('cPasteBox').value = ''; } };
    confirmClick($('cClear'), 'Clear all?', function () { setCaps([], 'Captions cleared'); });
    $('cAdd').onclick = function () {
        var i = C.sel >= 0 && C.sel < C.caps.length ? C.sel : C.caps.length - 1, prev = C.caps[i], s = prev ? prev.e : 0, next = C.caps[i + 1];
        var e = next ? Math.max(s + 0.3, Math.min(s + 2, next.s)) : s + 2;
        C.caps.splice(i + 1, 0, { s: s, e: e, t: 'New caption' }); C.sel = i + 1; renderList(); refreshPreview();
        var ta = qa('.cr textarea')[i + 1]; if (ta) { ta.focus(); ta.select(); }
    };
    $('cExport').onclick = function () { if (!C.caps.length) return status('Nothing to export', 'err'); var p = CEP.saveFile('Export SRT', 'captions.srt', T.toSRT(C.caps)); status(p ? 'Saved ' + p : 'Export cancelled'); };
    function need() { if (!C.caps.length) { status('Load captions first', 'err'); return false; } return true; }
    $('tTidy').onclick = function () { if (!need()) return; T.tidyCaps(C.caps, { minDur: +$('tMin').value, gap: 0.08 }); renderList(); refreshPreview(); status('Timing tidied'); };
    $('tShiftBtn').onclick = function () { if (!need()) return; var d = +$('tShift').value || 0; C.caps.forEach(function (c) { c.s = Math.max(0, c.s + d); c.e = Math.max(c.s + 0.05, c.e + d); }); renderList(); refreshPreview(); status('Shifted by ' + d + ' s'); };
    $('tWordsBtn').onclick = function () { if (!need()) return; var n = C.caps.length, w = parseInt($('tWords').value, 10) || 2, list = T.regroupCaps(C.caps, w, {}); if (!list.length) return status('Nothing to regroup', 'err'); setCaps(list, n + ' captions became ' + list.length + ' (up to ' + w + ' word' + (w > 1 ? 's' : '') + ' each)'); };
    $('tSplitBtn').onclick = function () { if (!need()) return; var n = C.caps.length, mx = +$('tSplit').value || 42, out = T.splitCaps(C.caps, mx); setCaps(out, n + ' captions became ' + out.length + ' (split at ' + mx + ' characters)'); };
    $('tArabic').onclick = function () { if (!need()) return; var n = 0; C.caps.forEach(function (c) { var t = AR.clean(c.t, { tashkeel: true, digits: 'west' }); if (t !== c.t) { c.t = t; n++; } }); renderList(); refreshPreview(); status(n ? n + ' captions cleaned' : 'Nothing to clean'); };
    $('tReplBtn').onclick = function () {
        if (!need()) return; var f = $('tFind').value, r = $('tRepl').value, n = 0;
        if (!f) return status('Type the text to find', 'err');
        C.caps.forEach(function (c) { var parts = c.t.split(f); if (parts.length > 1) { n += parts.length - 1; c.t = parts.join(r); } });
        renderList(); refreshPreview(); status(n ? n + ' replaced' : '"' + f + '" not found', n ? '' : 'err');
    };

    // ---- fonts (installed fonts read from disk; After Effects' own list as fallback)
    var FONTS = { faces: [], fams: [], state: 'idle' }, fontCache = null;
    function setFaces(faces) { FONTS.faces = faces; FONTS.fams = F.group(faces); FONTS.state = 'ready'; renderFontList(); syncFontUI(); applyCapStyle(); renderLooks(); }
    function loadFonts(force) {
        var fs = CEP.node('fs'), pth = CEP.node('path'), os = CEP.node('os'), proc = window.process || CEP.node('process'), bufMod = CEP.node('buffer');
        if (FONTS.state === 'scanning') return;
        if (!fs || !pth || !proc) {                         // no Node.js: ask After Effects (AE 24+)
            FONTS.state = 'scanning'; renderFontList();
            CEP.host('fonts', {}, { timeout: 30000 }).then(function (r) {
                if (r.ok && r.fonts.length) setFaces(r.fonts.map(function (f) { return { ps: f.ps, fam: f.fam, sty: f.sty, w: /bold|black|heavy/i.test(f.sty) ? 700 : 400, it: /italic/i.test(f.sty), ar: false, file: '' }; }));
                else { FONTS.state = 'nonode'; renderFontList(); }
            });
            return;
        }
        FONTS.state = 'scanning'; renderFontList();
        if (!fontCache && !force) fontCache = store('fontcache');
        try {
            F.scan({ fs: fs, path: pth, os: os, process: proc, Buffer: (bufMod && bufMod.Buffer) || window.Buffer, cache: force ? null : fontCache,
                onProgress: function (d, n) { $('fontInfo').textContent = 'Reading fonts... ' + d + ' / ' + n; },
                onDone: function (faces, cache) { fontCache = cache; store('fontcache', cache); setFaces(faces); } });
        } catch (e) { FONTS.state = 'error'; $('fontInfo').textContent = 'Fonts could not be read: ' + e.message; }
    }
    function famOf(ps) { var f = F.byPS(FONTS.faces, ps); if (!f) return null; for (var i = 0; i < FONTS.fams.length; i++) if (FONTS.fams[i].fam === f.fam) return FONTS.fams[i]; return null; }
    function syncFontUI() {
        var ps = cfg.st.ps, f = ps ? F.byPS(FONTS.faces, ps) : null, fam = ps ? famOf(ps) : null;
        $('fontName').textContent = ps ? (f ? f.fam : ps) : 'After Effects default';
        $('fontName').style.fontFamily = f ? T.cssFamily(f) : '';
        var sel = $('fontFace');
        if (fam) { sel.innerHTML = fam.faces.map(function (x) { return '<option value="' + esc(x.ps) + '">' + esc(x.sty) + '</option>'; }).join(''); sel.value = ps; $('faceRow').hidden = false; }
        else { $('faceRow').hidden = true; sel.innerHTML = ''; }
    }
    $('fontFace').onchange = function () { cfg.st.ps = this.value; save(); syncFontUI(); applyCapStyle(); styleChanged(); };
    function pickFont(ps) { cfg.st.ps = ps; save(); syncFontUI(); applyCapStyle(); renderFontList(); styleChanged(); arabicWarn(); }
    function arabicWarn() {
        var f = cfg.st.ps ? F.byPS(FONTS.faces, cfg.st.ps) : null, ar = C.caps.some(function (c) { return T.isRTL(c.t); });
        if (f && ar && !f.ar && FONTS.state === 'ready' && f.file) status('⚠ ' + f.fam + ' has no Arabic letters: After Effects will show Arabic in another font.', 'err');
    }
    $('fontBtn').onclick = function () { var pop = $('fontPop'); pop.hidden = !pop.hidden; if (!pop.hidden) { if (FONTS.state === 'idle') loadFonts(false); renderFontList(); $('fontSearch').focus(); } };
    $('fontSearch').addEventListener('input', debounce(renderFontList, 80));
    $('fontArabic').checked = cfg.fontAr; $('fontArabic').onchange = function () { cfg.fontAr = this.checked; save(); renderFontList(); };
    $('fontRescan').onclick = function () { FONTS.state = 'idle'; loadFonts(true); };
    function renderFontList() {
        var h = $('fontList'), q = $('fontSearch').value.replace(/^\s+|\s+$/g, ''), ql = q.toLowerCase(), html = [], n = 0, arN = 0, cur = cfg.st.ps, curFam = famOf(cur);
        html.push('<button class="fi' + (!cur ? ' on' : '') + '" data-ps=""><span class="fn">After Effects default</span></button>');
        FONTS.fams.forEach(function (fm) {
            if (fm.ar) arN++;
            if (cfg.fontAr && !fm.ar) return;
            if (ql && fm.fam.toLowerCase().indexOf(ql) < 0 && !fm.faces.some(function (x) { return x.ps.toLowerCase().indexOf(ql) >= 0; })) return;
            n++; if (n > 400) return;
            var r = F.regular(fm);
            html.push('<button class="fi' + (curFam === fm ? ' on' : '') + '" data-ps="' + esc(r.ps) + '"><span class="fn" style="font-family:' + esc(T.cssFamily({ fam: fm.fam })) + '">' + esc(fm.fam) + '</span><small' + (fm.ar ? ' class="ar"' : '') + '>' + (fm.ar ? 'عربي ' : '') + fm.faces.length + '</small></button>');
        });
        if (q && /^[\x21-\x7e]+$/.test(q) && !F.byPS(FONTS.faces, q)) html.push('<button class="fi" data-ps="' + esc(q) + '"><span class="fn">Use “' + esc(q) + '” as PostScript name</span></button>');
        h.innerHTML = html.join('');
        qa('.fi', h).forEach(function (b) { b.onclick = function () { pickFont(b.getAttribute('data-ps')); }; });
        var info = $('fontInfo');
        if (FONTS.state === 'nonode') info.textContent = 'The font list is not available here. Type the font’s PostScript name above, e.g. Cairo-Bold.';
        else if (FONTS.state === 'scanning') info.textContent = info.textContent || 'Reading fonts...';
        else if (FONTS.state === 'ready') info.textContent = FONTS.fams.length + ' font families, ' + arN + ' with Arabic letters' + (n > 400 ? '. Showing 400, type to narrow down.' : '');
    }

    // ---- style controls
    function bindStyle(id, key, kind) {
        var el = $(id), ev = (kind === 'chk' || el.tagName === 'SELECT') ? 'change' : 'input';
        if (kind === 'chk') el.checked = !!cfg.st[key]; else el.value = cfg.st[key];
        el.addEventListener(ev, function () {
            cfg.st[key] = kind === 'chk' ? el.checked : (kind === 'num' ? (+el.value || 0) : el.value);
            save(); syncStyleUI(); applyCapStyle(); styleChangedSoon();
        });
    }
    bindStyle('sFill', 'fill'); bindStyle('sStroke', 'stroke'); bindStyle('sStrokeW', 'strokeW', 'num'); bindStyle('sMaxW', 'maxW', 'num'); bindStyle('sUpper', 'upper', 'chk');
    bindStyle('sShadow', 'shadow', 'chk'); bindStyle('sShDist', 'shDist', 'num'); bindStyle('sShSoft', 'shSoft', 'num');
    bindStyle('sBox', 'box', 'chk'); bindStyle('sBoxColor', 'boxColor'); bindStyle('sBoxOp', 'boxOp', 'num'); bindStyle('sBoxPad', 'boxPad', 'num'); bindStyle('sBoxRound', 'boxRound', 'num');
    function syncStyleUI() {
        var st = cfg.st, v = Math.round(st.size);
        $('sSize').value = clamp(v, 12, 300); $('sSizeN').value = v; fill($('sSize'));
        $('sMaxW').value = st.maxW; $('sMaxWO').textContent = st.maxW + '%'; fill($('sMaxW'));
        $('sFill').value = st.fill; $('sStroke').value = st.stroke; $('sStrokeW').value = st.strokeW; $('sUpper').checked = !!st.upper;
        $('sShadow').checked = !!st.shadow; $('sShDist').value = st.shDist; $('sShSoft').value = st.shSoft;
        $('sBox').checked = !!st.box; $('sBoxColor').value = st.boxColor; $('sBoxOp').value = st.boxOp; $('sBoxPad').value = st.boxPad; $('sBoxRound').value = st.boxRound;
    }
    $('sSize').addEventListener('input', function () { cfg.st.size = +this.value; $('sSizeN').value = this.value; fill(this); save(); applyCapStyle(); styleChangedSoon(); });
    $('sSizeN').addEventListener('change', function () { cfg.st.size = clamp(+this.value || 72, 4, 1000); save(); syncStyleUI(); applyCapStyle(); styleChanged(); });
    function fillLookSelect() {
        var h = '<option value="">Panel style (no saved look)</option>';
        LOOKS.forEach(function (r) { h += '<option value="' + esc(r.id) + '">' + esc(r.name) + '</option>'; });
        $('sLook').innerHTML = h;
        if (cfg.st.lookId && !curLook()) cfg.st.lookId = '';
        $('sLook').value = cfg.st.lookId;
    }
    function useLook(rec) {
        cfg.st.lookId = rec ? rec.id : '';
        if (rec) {
            var t = rec.look.text || {};
            if (t.font) cfg.st.ps = t.font;
            if (t.fontSize) cfg.st.size = Math.round(t.fontSize);
            if (t.fillColor) cfg.st.fill = hexOf(t.fillColor);
            if (t.applyStroke && t.strokeWidth) { cfg.st.stroke = hexOf(t.strokeColor); cfg.st.strokeW = t.strokeWidth; } else cfg.st.strokeW = 0;
        }
        save(); fillLookSelect(); syncStyleUI(); syncFontUI(); applyCapStyle(); styleChanged();
    }
    $('sLook').onchange = function () { var id = this.value, rec = null; LOOKS.forEach(function (r) { if (r.id === id) rec = r; }); useLook(rec); };

    // ---- position
    function syncPosUI(fromDrag) {
        var w = compW(), h = compH(), x = capX(), y = capY();
        $('sX').max = w; $('sY').max = h; $('sX').value = x; $('sY').value = y; $('sXN').value = x; $('sYN').value = y; fill($('sX')); fill($('sY'));
        var col = Math.abs(x - w * 0.15) < 2 ? 0 : (Math.abs(x - w / 2) < 2 ? 1 : (Math.abs(x - w * 0.85) < 2 ? 2 : -1));
        var row = Math.abs(y - h * 0.12) < 2 ? 0 : (Math.abs(y - h / 2) < 2 ? 1 : (Math.abs(y - h * 0.82) < 2 ? 2 : -1));
        qa('#posPad button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-p') === col + ',' + row); });
        if (!fromDrag) stageC.setPos(x, y);
    }
    qa('#posPad button').forEach(function (b) {
        b.onclick = function () { var p = b.getAttribute('data-p').split(','), w = compW(), h = compH(); cfg.st.x = Math.round([0.15, 0.5, 0.85][+p[0]] * w); cfg.st.y = Math.round([0.12, 0.5, 0.82][+p[1]] * h); save(); syncPosUI(); styleChanged(); };
    });
    function bindPos(rangeId, numId, key) {
        $(rangeId).addEventListener('input', function () { cfg.st[key] = Math.round(+this.value); save(); syncPosUI(); styleChangedSoon(); });
        $(numId).addEventListener('change', function () { var v = Math.round(+this.value); if (!isFinite(v)) return syncPosUI(); cfg.st[key] = v; save(); syncPosUI(); styleChanged(); });
    }
    bindPos('sX', 'sXN', 'x'); bindPos('sY', 'sYN', 'y');

    // ---- caption animation (simple: In, Out, Hold, Speed, Flow)
    function animOptions(lib) {
        var h = '<option value="">None</option>', cat = '';
        A.list(lib).forEach(function (p) {
            if (p.cat !== cat) { if (cat) h += '</optgroup>'; cat = p.cat; h += '<optgroup label="' + esc(cat === 'Mine' ? 'My animations' : cat) + '">'; }
            h += '<option value="' + esc(p.id) + '">' + esc(p.name) + (cfg.edits[ekey(lib, p.id)] ? ' (edited)' : '') + '</option>';
        });
        return h + (cat ? '</optgroup>' : '');
    }
    function fillCapSelects() { $('cIn').innerHTML = animOptions('in'); $('cOut').innerHTML = animOptions('out'); $('cHoldA').innerHTML = animOptions('hold'); syncCapAnim(); }
    function syncCapAnim() {
        var c = cfg.c;
        if (!A.get('in', c.inId)) c.inId = ''; if (!A.get('out', c.outId)) c.outId = ''; if (!A.get('hold', c.holdId)) c.holdId = '';
        $('cIn').value = c.inId; $('cOut').value = c.outId; $('cHoldA').value = c.holdId;
        segSync('cSpeedSeg', c.exact ? '' : c.speed); segSync('cFlowSeg', c.exact ? '' : c.flow);
        lookState('cLooks', c);
    }
    $('cIn').onchange = function () { cfg.c.inId = this.value; save(); syncCapAnim(); capChanged(); };
    $('cOut').onchange = function () { cfg.c.outId = this.value; save(); syncCapAnim(); capChanged(); };
    $('cHoldA').onchange = function () { cfg.c.holdId = this.value; save(); syncCapAnim(); capChanged(); };
    segBind('cSpeedSeg', function () { return cfg.c.exact ? '' : cfg.c.speed; }, function (v) { cfg.c.speed = v; cfg.c.exact = null; save(); syncCapAnim(); capChanged(); });
    segBind('cFlowSeg', function () { return cfg.c.exact ? '' : cfg.c.flow; }, function (v) { cfg.c.flow = v; cfg.c.exact = null; save(); syncCapAnim(); capChanged(); });
    $('cCopyAnim').onclick = function () {
        var a = cfg.a; ['inId', 'outId', 'holdId', 'speed', 'flow', 'holdK'].forEach(function (k) { cfg.c[k] = a[k]; }); cfg.c.exact = a.exact ? JSON.parse(JSON.stringify(a.exact)) : null;
        save(); syncCapAnim(); capChanged(); status('Animation copied from the Animate tab');
    };
    function capChanged() { C.cur = -2; if (!C.playing) setPlaying(true); renderCap(); styleChanged(); }

    // ---- composition options
    function bindOpt(id, key) { var el = $(id); if (el.type === 'checkbox') { el.checked = !!cfg[key]; el.onchange = function () { cfg[key] = el.checked; save(); }; } else { el.value = cfg[key]; el.onchange = function () { cfg[key] = +el.value || 0; save(); }; } }
    bindOpt('cOffset', 'offset'); bindOpt('cMarkers', 'markers'); bindOpt('cExtend', 'extend'); bindOpt('cNoOverlap', 'noOverlap');

    // ---- create
    function bar(p) { var b = $('cBar'); if (p === null) { setTimeout(function () { b.hidden = true; }, 900); return; } b.hidden = false; b.firstChild.style.width = clamp(p, 0, 100) + '%'; }
    $('cCreate').onclick = async function () {
        if (busy) return;
        if (!C.caps.length) return status('Import an SRT or VTT file first', 'err');
        lock(true); showLog(null); status('Reading the composition...', 'busy');
        try {
            await refreshCtx();
            if (!ctx || !ctx.comp) return status('Open a composition in After Effects first', 'err');
            var off = +cfg.offset || 0, src = cfg.noOverlap ? T.noOverlap(C.caps) : C.caps.slice();
            var list = src.map(function (c, i) { return { n: i + 1, s: c.s, e: c.e, t: capText(c) }; });
            var needDur = 0; if (cfg.extend) list.forEach(function (c) { needDur = Math.max(needDur, c.e + off + 0.5); });
            var S = setFor(cfg.c, ''), anim = (S.inP || S.outP || S.holdP) ? A.payload(S) : null, st = styleOut();
            var BATCH = 10, made = 0, skipped = 0, failed = 0, warns = [], i, r;
            bar(0);
            for (i = 0; i < list.length; i += BATCH) {
                status('Creating captions... ' + Math.min(i + BATCH, list.length) + ' / ' + list.length, 'busy');
                r = await CEP.host('createCaptions', { caps: list.slice(i, i + BATCH), offset: off, markers: cfg.markers, needDur: needDur, style: st, anim: anim }, { timeout: 300000 });
                if (!r.ok) { warns.push(r.msg); break; }
                made += r.created; skipped += r.skipped; failed += (r.failed || 0); warns = warns.concat(r.warnings || []);
                bar((i + BATCH) / list.length * 100);
            }
            warns = uniq(warns); showLog(warns.length ? ['Notes (' + warns.length + '):'].concat(warns.slice(0, 30)) : null);
            if (made) {
                await CEP.host('finish', {}); await refreshCtx();
                var msg = 'Created ' + made + ' caption layer' + (made === 1 ? '' : 's') + (src.trimmed ? ' (' + src.trimmed + ' overlapping ends trimmed)' : '');
                status(warns.length ? msg + '  ⚠ ' + warns[0] : msg, warns.length ? 'err' : '');
                await verifyLater(true);
            } else if (skipped && !failed) status('Nothing was created: all ' + skipped + ' captions are outside the comp. Switch on "Make the comp longer" or change the time offset.', 'err');
            else status('Nothing created' + (warns.length ? ': ' + warns[0] : ''), 'err');
        } catch (e) { status('Error: ' + e.message, 'err'); }
        finally { lock(false); bar(null); }
    };

    // ---- update captions already in the comp
    segBind('targetSeg', function () { return cfg.target; }, function (v) { cfg.target = v; save(); updateCapsCount(); });
    $('cAuto').checked = cfg.auto; $('cAuto').onchange = function () { cfg.auto = this.checked; save(); if (this.checked) styleChanged(); };
    var upd = { running: false, again: false, timer: 0 };
    function styleChanged() { if (!cfg.auto) return; clearTimeout(upd.timer); upd.timer = setTimeout(function () { runUpdate(true); }, 700); }
    var styleChangedSoon = debounce(styleChanged, 450);
    async function runUpdate(auto) {
        if (upd.running || busy) { upd.again = true; return; }
        upd.running = true; if (!auto) lock(true); showLog(null);
        try {
            await refreshCtx();
            if (!ctx || !ctx.comp) { if (!auto) status('Open a composition first', 'err'); return; }
            var l = await CEP.host('listCaps', { mode: cfg.target });
            if (!l.ok) return status(l.msg, 'err');
            if (!l.layers.length) { if (!auto) status(cfg.target === 'sel' ? 'Select the caption layers first' : 'No CAP layers in this comp yet. Press Create first.', 'err'); return; }
            var S = setFor(cfg.c, ''), anim = (S.inP || S.outP || S.holdP) ? A.payload(S) : null, st = styleOut(), BATCH = 12, done = 0, warns = [], i, r;
            if (!auto) bar(0);
            for (i = 0; i < l.layers.length; i += BATCH) {
                status('Updating captions... ' + Math.min(i + BATCH, l.layers.length) + ' / ' + l.layers.length, 'busy');
                r = await CEP.host('restyle', { mode: cfg.target, from: i, names: l.layers.slice(i, i + BATCH).map(function (x) { return x.name; }), style: st, anim: anim }, { timeout: 300000 });
                if (!r.ok) { warns.push(r.msg); break; }
                done += r.done; warns = warns.concat(r.warnings || []);
                if (!auto) bar((i + BATCH) / l.layers.length * 100);
            }
            warns = uniq(warns); showLog(warns.length ? ['Notes (' + warns.length + '):'].concat(warns.slice(0, 30)) : null);
            status('Updated ' + done + ' layer' + (done === 1 ? '' : 's') + (warns.length ? '  ⚠ ' + warns[0] : ''), warns.length ? 'err' : '');
        } catch (e) { status('Error: ' + e.message, 'err'); }
        finally {
            upd.running = false; if (!auto) { lock(false); bar(null); }
            if (upd.again) { upd.again = false; setTimeout(function () { runUpdate(true); }, 100); }
        }
    }
    $('cUpdate').onclick = function () { runUpdate(false); };
    $('cSelect').onclick = function () { CEP.host('selectCaptions', {}).then(function (r) { status(r.ok ? 'Selected ' + r.done + ' caption layers' : r.msg, r.ok ? '' : 'err'); }); };
    confirmClick($('cDelete'), 'Click again to delete', function () { CEP.host('deleteCaptions', {}).then(function (r) { status(r.ok ? 'Deleted ' + r.done + ' layers' : r.msg, r.ok ? '' : 'err'); refreshCtx(); }); });

    // ================================================================= LOOKS
    function loadLooks() { try { LOOKS = LK.list(); } catch (e) { LOOKS = []; } fillLookSelect(); }
    function previewCss(look) {
        var t = look.text || {}, f = t.font ? F.byPS(FONTS.faces, t.font) : null, fx = look.fxNames || [], sh = [], i, a, w;
        var css = 'font-family:' + T.cssFamily(f || { fam: t.font ? t.font.split('-')[0] : '' }) + ';font-weight:' + (f ? Math.round(f.w / 100) * 100 : 700) + ';color:' + hexOf(t.fillColor || [1, 1, 1]) + ';';
        if (t.applyStroke && t.strokeWidth) { w = Math.max(0.6, t.strokeWidth / 4); for (i = 0; i < 12; i++) { a = i / 12 * Math.PI * 2; sh.push((Math.cos(a) * w).toFixed(2) + 'px ' + (Math.sin(a) * w).toFixed(2) + 'px 0 ' + hexOf(t.strokeColor)); } }
        if (fx.some(function (n) { return /glow/i.test(n); })) sh.push('0 0 14px ' + hexOf(t.fillColor || [1, 1, 1]));
        if (fx.indexOf('Drop Shadow') >= 0) sh.push('3px 3px 6px rgba(0,0,0,.8)');
        if (sh.length) css += 'text-shadow:' + sh.join(',') + ';';
        if (t.tracking) css += 'letter-spacing:' + (t.tracking / 1000).toFixed(3) + 'em;';
        if (t.allCaps) css += 'text-transform:uppercase;';
        return css;
    }
    function renderLooks() {
        loadLooks();
        var h = $('lkList'); h.innerHTML = '';
        $('lkCount').textContent = LOOKS.length ? 'My looks (' + LOOKS.length + ')' : 'My looks';
        LOOKS.forEach(function (rec) {
            var d = document.createElement('div'), fx = lookFx(rec), an = rec.look.an && rec.look.an.c ? rec.look.an.c.length : 0;
            d.className = 'lk';
            d.innerHTML = '<div class="lk-prev"><span style="' + esc(previewCss(rec.look)) + '">' + esc(rec.look.sample || rec.name) + '</span></div>' +
                '<div class="lk-meta"><input class="lk-name" type="text" spellcheck="false" value="' + esc(rec.name) + '" title="Click to rename"></div>' +
                '<div class="lk-fx">' + esc((rec.look.text && rec.look.text.font ? rec.look.text.font + ', ' + Math.round(rec.look.text.fontSize || 0) + ' px' : 'Text style') + (fx.length ? ' + ' + fx.join(', ') : '') + (an ? ' + ' + an + ' animator' + (an > 1 ? 's' : '') : '')) + '</div>' +
                '<div class="lk-acts"><button class="tinted grow" data-a="apply" title="Apply to the selected text layers">Apply</button><button class="plain" data-a="cap">Use for captions</button><button class="plain" data-a="exp" title="Save as a file to share">Export</button><button class="plain danger" data-a="del">Delete</button></div>';
            d.querySelector('.lk-name').addEventListener('change', function () { var n = this.value; var r = LK.rename(rec, n); if (cfg.st.lookId === rec.id) cfg.st.lookId = r.id; save(); renderLooks(); status('Renamed'); });
            d.querySelector('[data-a="apply"]').onclick = function () {
                status('Applying "' + rec.name + '"...', 'busy');
                CEP.host('applyLook', { look: rec.look, text: true, fx: true, an: true }, { timeout: 120000 }).then(function (r) {
                    if (!r.ok) return status(r.msg, 'err');
                    status('"' + rec.name + '" applied to ' + r.done + ' layer' + (r.done === 1 ? '' : 's') + (r.warnings.length ? '  ⚠ ' + r.warnings[0] : ''), r.warnings.length ? 'err' : '');
                });
            };
            d.querySelector('[data-a="cap"]').onclick = function () { useLook(rec); status('Captions now use "' + rec.name + '"'); };
            d.querySelector('[data-a="exp"]').onclick = function () { var p = CEP.saveFile('Export look', rec.name + '.tflook', LK.text(rec)); status(p ? 'Saved ' + p : 'Export cancelled'); };
            confirmClick(d.querySelector('[data-a="del"]'), 'Sure?', function () { LK.remove(rec.id); if (cfg.st.lookId === rec.id) { cfg.st.lookId = ''; save(); } renderLooks(); status('Deleted "' + rec.name + '"'); });
            h.appendChild(d);
        });
        var dir = LK.folder(); $('lkFolder').textContent = dir ? dir : 'Looks are saved inside the panel'; $('lkOpen').hidden = !dir;
    }
    $('lkFx').checked = true;
    $('lkSave').onclick = async function () {
        if (busy) return; lock(true); status('Reading the selected layer...', 'busy');
        try {
            var r = await CEP.host('captureLook', { fx: $('lkFx').checked, an: $('lkAn').checked }, { timeout: 60000 });
            if (!r.ok) return status(r.msg, 'err');
            var rec = LK.save($('lkName').value || r.layer, r.look); $('lkName').value = '';
            renderLooks();
            var fx = r.look.fxNames || [];
            status('Saved "' + rec.name + '"' + (fx.length ? ' with ' + fx.length + ' effect' + (fx.length > 1 ? 's' : '') : '') + (r.look.layerStyles ? '  ⚠ Layer Styles are not saved (use effects instead)' : ''), r.look.layerStyles ? 'err' : '');
        } catch (e) { status('Error: ' + e.message, 'err'); }
        finally { lock(false); }
    };
    $('lkImport').onclick = function () { $('lkFile').click(); };
    $('lkFile').onchange = function () {
        var f = this.files[0]; this.value = ''; if (!f) return;
        var fr = new FileReader();
        fr.onload = function () { try { var o = LK.parse(String(fr.result)); LK.save(o.name || f.name.replace(/\.\w+$/, ''), o.look); renderLooks(); status('Imported "' + (o.name || f.name) + '"'); } catch (e) { status(e.message, 'err'); } };
        fr.readAsText(f, 'utf-8');
    };
    $('lkOpen').onclick = function () {
        var cp = CEP.node('child_process'), dir = LK.folder(); if (!cp || !dir) return;
        try { cp.exec((window.process && window.process.platform === 'win32' ? 'explorer "' : 'open "') + dir + '"'); } catch (e) { status('Folder: ' + dir); }
    };
    $('diagBtn').onclick = function () {
        CEP.host('dump', {}).then(function (r) {
            var txt = ['Usif Text Flow 2.0 panel'].concat(r.ok ? r.lines : [r.msg]).join('\n');
            status(copyText(txt) ? 'Diagnostics copied - paste them in your message' : txt);
        });
    };

    // ------------------------------------------------------------ start
    buildLooks('aLooks', cfg.a); buildLooks('cLooks', cfg.c);
    buildChips(); buildGrid(); syncA(); syncEditor(); fillCapSelects();
    loadLooks(); syncStyleUI(); syncFontUI(); renderList(); syncPosUI(); applyCapStyle(); refreshPreview();
    qa('input[type=range]').forEach(fill);
    playA();
    refreshCtx().then(function () { playA(); applyCapStyle(); });
    setTimeout(function () { if (FONTS.state === 'idle') loadFonts(false); }, 600);
    window.addEventListener('focus', function () { if (!busy && !upd.running) refreshCtx(); });
    window.addEventListener('resize', debounce(function () { if ($('tab-animate').classList.contains('on')) playA(); }, 200));
})();
