// Self-update from a public GitHub repo. update.json (repo root) lists every panel file + SHA-256.
(function (root) {
    'use strict';
    var U = {};

    U.newer = function (a, b) {
        var x = String(a).split('.'), y = String(b).split('.'), i, d;
        for (i = 0; i < Math.max(x.length, y.length); i++) {
            d = (parseInt(x[i], 10) || 0) - (parseInt(y[i], 10) || 0);
            if (d) return d > 0;
        }
        return false;
    };
    U.safePath = function (p) {
        return typeof p === 'string' && /^[\w.\-\/]+$/.test(p) && p.charAt(0) !== '/' && p.split('/').indexOf('..') < 0;
    };

    // Download everything and verify it first; only then replace files. Any write error restores the old ones.
    U.install = function (dir, man, get, fs, path, crypto) {
        var files = (man && man.files) || [], got = [];
        if (!files.length) return Promise.reject(new Error('empty update'));
        var chain = Promise.resolve();
        files.forEach(function (f) {
            chain = chain.then(function () {
                if (!U.safePath(f.path)) throw new Error('bad path: ' + f.path);
                return get('TextFlowPro/' + f.path).then(function (buf) {
                    var h = crypto.createHash('sha256').update(buf).digest('hex');
                    if (h !== f.sha256) throw new Error('checksum mismatch: ' + f.path + ' (try again in 5 minutes)');
                    got.push({ to: path.join(dir, f.path), buf: buf });
                });
            });
        });
        return chain.then(function () {
            var done = [];
            try {
                got.forEach(function (g) {
                    var old = fs.existsSync(g.to) ? fs.readFileSync(g.to) : null;
                    var parts = path.dirname(g.to);
                    if (!fs.existsSync(parts)) fs.mkdirSync(parts, { recursive: true });
                    done.push({ to: g.to, old: old });
                    fs.writeFileSync(g.to, g.buf);
                });
            } catch (e) {
                done.forEach(function (d) { try { if (d.old === null) fs.unlinkSync(d.to); else fs.writeFileSync(d.to, d.old); } catch (e2) {} });
                throw e;
            }
        });
    };

    if (typeof module !== 'undefined' && module.exports && !root.document) { module.exports = U; return; }
    root.Updater = U;
    var CEP = root.CEP, doc = root.document;
    if (!CEP || !CEP.inAE) return;

    var fs = CEP.node('fs'), path = CEP.node('path'), https = CEP.node('https'), crypto = CEP.node('crypto');
    if (!fs || !path || !https || !crypto) return;
    var dir = CEP.extensionPath();
    function readJSON(n) { try { return JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8').replace(/^\uFEFF/, '')); } catch (e) { return {}; } }
    var version = readJSON('version.json').version || '0', repo = readJSON('repo.json').repo || '';
    try { repo = repo || root.localStorage.getItem('tf.repo') || ''; } catch (e) {}

    function get(file) {
        return new Promise(function (resolve, reject) {
            var req = https.get('https://raw.githubusercontent.com/' + repo + '/main/' + file + '?t=' + Date.now(), function (res) {
                if (res.statusCode !== 200) { res.resume(); reject(new Error('HTTP ' + res.statusCode)); return; }
                var parts = [];
                res.on('data', function (c) { parts.push(c); });
                res.on('end', function () { resolve(root.cep_node ? root.cep_node.Buffer.concat(parts) : root.Buffer.concat(parts)); });
                res.on('error', reject);
            });
            req.on('error', reject);
            req.setTimeout(20000, function () { req.abort(); reject(new Error('timeout')); });
        });
    }

    function el(tag, css, text) { var e = doc.createElement(tag); e.style.cssText = css || ''; if (text) e.textContent = text; return e; }
    var BTN = 'margin:4px;padding:6px 14px;border-radius:7px;border:1px solid #D4AF37;cursor:pointer;font:inherit;';

    var foot = el('div', 'text-align:center;padding:10px;font-size:11px;color:#888');
    var check = el('button', BTN + 'background:none;color:#D4AF37', 'تحقق من التحديثات');
    var status = el('div', '', 'v' + version);
    foot.appendChild(status); foot.appendChild(check);
    (doc.getElementById('app') || doc.body).appendChild(foot);

    var box = null;
    function banner(man) {
        if (box) box.parentNode.removeChild(box);
        box = el('div', 'position:fixed;left:8px;right:8px;bottom:8px;z-index:9999;background:#161616;color:#eee;border:1px solid #D4AF37;border-radius:10px;padding:12px;direction:rtl;text-align:right;max-height:60%;overflow:auto');
        var msg = el('div', 'font-weight:bold', 'اكو تحديث جديد: v' + man.version);
        var notes = el('div', 'white-space:pre-line;margin:6px 0;font-size:12px', [].concat(man.notes || []).join('\n'));
        var go = el('button', BTN + 'background:#D4AF37;color:#111', 'حدّث هسه');
        var later = el('button', BTN + 'background:none;color:#eee', 'بعدين');
        later.onclick = function () { box.style.display = 'none'; };
        go.onclick = function () {
            go.disabled = true; msg.textContent = 'دا ينزل التحديث...';
            U.install(dir, man, get, fs, path, crypto).then(function () {
                msg.textContent = 'تم التحديث. سد After Effects وافتحه من جديد.';
                go.style.display = 'none'; later.textContent = 'تمام';
            }).catch(function (e) { go.disabled = false; msg.textContent = 'فشل التحديث: ' + e.message; });
        };
        [msg, notes, go, later].forEach(function (n) { box.appendChild(n); });
        doc.body.appendChild(box);
    }

    // one-time link to the GitHub repo; kept in localStorage, so updates and reinstalls keep it
    var input = null;
    function link() {
        if (!input) {
            input = el('input', 'width:90%;margin:6px 0;padding:6px;direction:ltr;background:#111;color:#eee;border:1px solid #555;border-radius:6px');
            input.placeholder = 'https://github.com/NAME/usif-text-flow';
            foot.appendChild(input);
            status.textContent = 'الصق رابط المستودع هنا ودوس الزر مرة ثانية';
            return;
        }
        var m = /github\.com\/([\w.\-]+\/[\w.\-]+?)(\.git)?(\/|$)/.exec(String(input.value).trim());
        if (!m) { status.textContent = 'الرابط مو صحيح'; return; }
        repo = m[1];
        try { root.localStorage.setItem('tf.repo', repo); } catch (e) {}
        foot.removeChild(input); input = null;
        run(true);
    }

    function run(manual) {
        if (!repo) { if (manual) link(); return; }
        if (manual) status.textContent = 'دا أفحص...';
        get('update.json').then(function (b) {
            var man = JSON.parse(b.toString('utf8'));
            if (U.newer(man.version, version)) { status.textContent = 'v' + version; banner(man); }
            else if (manual) status.textContent = 'v' + version + ' - عندك آخر إصدار';
        }).catch(function (e) { if (manual) status.textContent = 'ما گدرت أفحص: ' + e.message; });
    }
    check.onclick = function () { run(true); };
    run(false);
    root.setInterval(function () { run(false); }, 30 * 60 * 1000);
})(typeof window !== 'undefined' ? window : this);
