// Usif Text Flow 2.0 - saved looks (text style + effects + your own animators), kept as files you can back up and share:
//   Documents/Usif Text Flow/Looks/<name>.tflook   (falls back to the panel's own storage when Node.js is not available)
(function (root) {
    var LK = root.LK || (root.LK = {});
    var CEP = root.CEP, mem = null;
    function node(m) { return CEP && CEP.node ? CEP.node(m) : null; }
    LK.folder = function () {
        var os = node('os'), path = node('path');
        if (!os || !path) return '';
        return path.join(os.homedir(), 'Documents', 'Usif Text Flow', 'Looks');
    };
    function ensure() {
        var fs = node('fs'), dir = LK.folder(), path = node('path');
        if (!fs || !dir) return '';
        try {
            var parts = dir.split(path.sep), cur = parts[0] === '' ? path.sep : parts[0] + path.sep, i;   // 'C:' + '\\' (path.join('C:','x') would be drive-relative)
            for (i = 1; i < parts.length; i++) { cur = path.join(cur, parts[i]); if (!fs.existsSync(cur)) fs.mkdirSync(cur); }
            return dir;
        } catch (e) { return ''; }
    }
    function safeName(s) { return String(s || 'Look').replace(/[\\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '').slice(0, 60) || 'Look'; }
    function lsGet() { if (mem) return mem; try { mem = JSON.parse(localStorage.getItem('tf.looks') || '[]'); } catch (e) { mem = []; } return mem; }
    function lsSet(l) { mem = l; try { localStorage.setItem('tf.looks', JSON.stringify(l)); } catch (e) {} }

    // -> [{id, name, created, look}]
    LK.list = function () {
        var fs = node('fs'), path = node('path'), dir = ensure(), out = [];
        if (fs && dir) {
            try {
                fs.readdirSync(dir).forEach(function (f) {
                    if (!/\.tflook$/i.test(f)) return;
                    try { var o = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); if (o && o.look) { o.id = f; out.push(o); } } catch (e) {}
                });
            } catch (e2) {}
        } else out = lsGet().slice();
        out.sort(function (a, b) { return (b.created || 0) - (a.created || 0); });
        return out;
    };
    LK.save = function (name, look, id) {
        var fs = node('fs'), path = node('path'), dir = ensure(), rec = { v: 1, name: safeName(name), created: Date.now(), look: look }, f, n = 1;
        rec.look.name = rec.name;
        if (fs && dir) {
            if (id) { try { fs.unlinkSync(path.join(dir, id)); } catch (e0) {} }
            f = rec.name + '.tflook';
            while (fs.existsSync(path.join(dir, f))) { n++; f = rec.name + ' ' + n + '.tflook'; }
            fs.writeFileSync(path.join(dir, f), JSON.stringify(rec, null, 1), 'utf8');
            rec.id = f;
            return rec;
        }
        var l = lsGet().filter(function (x) { return x.id !== id; });
        rec.id = 'ls' + Date.now() + Math.floor(Math.random() * 1000);
        l.push(rec); lsSet(l);
        return rec;
    };
    LK.rename = function (rec, name) { return LK.save(name, rec.look, rec.id); };
    LK.remove = function (id) {
        var fs = node('fs'), path = node('path'), dir = ensure();
        if (fs && dir) { try { fs.unlinkSync(path.join(dir, id)); } catch (e) {} return; }
        lsSet(lsGet().filter(function (x) { return x.id !== id; }));
    };
    LK.text = function (rec) { return JSON.stringify({ v: 1, name: rec.name, created: rec.created, look: rec.look }, null, 1); };
    LK.parse = function (txt) { var o = JSON.parse(txt); if (!o || !o.look || !o.look.text) throw new Error('This is not a Text Flow look file.'); return o; };
})(typeof window !== 'undefined' ? window : globalThis);
