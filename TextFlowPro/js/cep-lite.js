// Usif Text Flow 2.0 - bridge to After Effects. Talks to the raw CEP object (window.__adobe_cep__)
// so the panel works without Adobe's CSInterface.js. Outside AE (plain browser) it degrades gracefully.
//
// IMPORTANT: every call to AE goes through ONE queue (one evalScript at a time, with a timeout).
// Overlapping evalScript calls are what produced "Cannot run a script while a modal dialog is waiting".
(function (root) {
    var cep = root.__adobe_cep__ || null;
    var CEP = { inAE: !!cep };

    // Turn any string into a safe JS string literal for evalScript (escapes all non-ASCII)
    function lit(s) {
        return JSON.stringify(s).replace(/[\u007f-\uffff]/g, function (c) {
            return '\\u' + ('0000' + c.charCodeAt(0).toString(16)).slice(-4);
        });
    }

    // ---------------------------------------------------------------- serialized evalScript queue
    var queue = [], running = null;
    function pump() {
        if (running || !queue.length) return;
        var job = queue.shift(), done = false;
        running = job;
        function finish(r) {
            if (done) return;
            done = true; clearTimeout(timer); running = null;
            job.resolve(r);
            pump();
        }
        var timer = setTimeout(function () { finish('EvalScript timeout'); }, job.timeout);
        try { cep.evalScript(job.script, function (r) { finish(r); }); }
        catch (e) { finish('EvalScript error.'); }
    }
    CEP.evalRaw = function (script, timeout) {
        return new Promise(function (resolve) {
            if (!cep) { resolve('{"ok":false,"msg":"Not running inside After Effects."}'); return; }
            queue.push({ script: script, resolve: resolve, timeout: timeout || 60000 });
            pump();
        });
    };
    CEP.busy = function () { return !!running || queue.length > 0; };

    CEP.extensionPath = function () {
        if (!cep) return '';
        var p = String(cep.getSystemPath('extension') || '');
        p = p.replace(/^file:\/\//, '');
        try { p = decodeURIComponent(p); } catch (e) {}
        if (/^\/[A-Za-z]:/.test(p)) p = p.slice(1);
        return p;
    };
    CEP.reloadHost = function () {
        var p = CEP.extensionPath();
        if (!p) return Promise.resolve('no path');
        return CEP.evalRaw('$.evalFile(' + lit(p + '/jsx/host.jsx') + ')', 20000);
    };

    // call tf_<fn>(jsonString) in host.jsx. If the host script was not auto-loaded, load it by hand once and retry.
    var hostTried = false;
    function badReply(r) {
        return r === undefined || r === null || r === '' || r === 'undefined' || String(r).indexOf('EvalScript') === 0;
    }
    // opts: { timeout: ms }
    CEP.host = function (fn, obj, opts) {
        var timeout = (opts && opts.timeout) || 60000;
        var script = 'tf_' + fn + '(' + lit(JSON.stringify(obj || {})) + ')';
        function run() { return CEP.evalRaw(script, timeout); }
        return run().then(function (r) {
            if (badReply(r) && !hostTried && String(r).indexOf('timeout') < 0) { hostTried = true; return CEP.reloadHost().then(run); }
            return r;
        }).then(function (r) {
            if (String(r).indexOf('timeout') >= 0) return { ok: false, bad: true, msg: 'After Effects did not answer (busy or a dialog is open). Close any dialog in AE and try again.' };
            if (badReply(r)) return { ok: false, bad: true, msg: 'After Effects refused the call (a dialog may be open in AE, or host.jsx is not loaded). Reply: [' + r + ']' };
            try { return JSON.parse(r); } catch (e) { return { ok: false, msg: 'Bad host reply: ' + String(r).slice(0, 200) }; }
        });
    };

    CEP.skin = function () {
        if (!cep) return null;
        try { return JSON.parse(cep.getHostEnvironment()).appSkinInfo; } catch (e) { return null; }
    };
    CEP.onTheme = function (cb) {
        if (cep && cep.addEventListener) cep.addEventListener('com.adobe.csxs.events.ThemeColorChanged', cb);
    };

    // open a link in the user's real browser (a normal <a href> would navigate the panel itself)
    CEP.openURL = function (url) {
        try { if (root.cep && root.cep.util && root.cep.util.openURLInDefaultBrowser) { root.cep.util.openURLInDefaultBrowser(url); return true; } } catch (e) {}
        try { if (cep && cep.openURLInDefaultBrowser) { cep.openURLInDefaultBrowser(url); return true; } } catch (e2) {}
        try { root.open(url, '_blank'); return true; } catch (e3) {}
        return false;
    };

    // --- files (CEP fs API; falls back to browser download for dev outside AE)
    CEP.fs = (root.cep && root.cep.fs) ? root.cep.fs : null;
    CEP.fileMTime = function (p) { var fs = CEP.node('fs'); if (!fs || !p) return 0; try { return +fs.statSync(p).mtime; } catch (e) { return 0; } };
    CEP.pickFile = function (title, exts) {
        if (!CEP.fs) return null;
        var r = CEP.fs.showOpenDialogEx ? CEP.fs.showOpenDialogEx(false, false, title || 'Select', '', exts || []) : CEP.fs.showOpenDialog(false, false, title || 'Select', '', exts || []);
        return (r && r.data && r.data.length) ? r.data[0] : null;
    };
    CEP.saveFile = function (title, name, text) {
        if (CEP.fs && CEP.fs.showSaveDialogEx) {
            var ext = String(name).split('.').pop();
            var r = CEP.fs.showSaveDialogEx(title, '', [ext], name, '');
            if (r && r.data) { var w = CEP.fs.writeFile(r.data, (ext === 'srt' ? '\uFEFF' : '') + text); return w.err === 0 ? r.data : null; }
            return null;
        }
        var a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
        a.download = name; document.body.appendChild(a); a.click(); document.body.removeChild(a);
        return name;
    };

    // --- Node.js (needs --enable-nodejs, set in manifest)
    CEP.node = function (mod) {
        var rq = root.require || (root.cep_node && root.cep_node.require);
        if (!rq) return null;
        try { return rq(mod); } catch (e) { return null; }
    };

    root.CEP = CEP;
})(window);
