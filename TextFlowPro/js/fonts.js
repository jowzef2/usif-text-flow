// Usif Text Flow for Premiere 2.0 - installed font scanner.
// Premiere needs the font's PostScript name (e.g. "Cairo-Bold") to change the font of a template, and the panel
// has no font API, so we read the font files ourselves (Node.js inside CEP): name, OS/2 and cmap tables only,
// with small partial reads, so a scan of 1000+ fonts takes a few seconds and is cached afterwards.
// Also tells which fonts really contain Arabic letters. ES5 on purpose (old Chromium in older Premiere versions).
(function (root) {
    var F = root.TFF || (root.TFF = {});
    var EXT = /\.(ttf|otf|ttc|otc)$/i;

    // Buffer comes from Node (CEP mixed context); passed in by the panel to be safe
    var BUF = (typeof Buffer !== 'undefined') ? Buffer : null;
    F.useBuffer = function (B) { if (B) BUF = B; };
    function alloc(n) { return (typeof BUF.alloc === 'function') ? BUF.alloc(n) : new BUF(n); }
    function reader(fs, fd) {
        return function (pos, len) {
            var b = alloc(len), got = fs.readSync(fd, b, 0, len, pos);
            return got < len ? b.slice(0, got) : b;
        };
    }
    function u16(b, o) { return o + 2 <= b.length ? b.readUInt16BE(o) : 0; }
    function u32(b, o) { return o + 4 <= b.length ? b.readUInt32BE(o) : 0; }
    function tag(b, o) { return o + 4 <= b.length ? b.toString('binary', o, o + 4) : ''; }

    function utf16(b, o, len) { var s = '', i; for (i = 0; i + 1 < len; i += 2) s += String.fromCharCode(b.readUInt16BE(o + i)); return s; }
    function bytes(b, o, len) { var s = '', i; for (i = 0; i < len; i++) s += String.fromCharCode(b[o + i]); return s; }

    // ---- name table -> {1,2,4,6,16,17}
    function names(b, extra) {
        var count = u16(b, 2), so = u16(b, 4), best = {}, out = {}, i, r, pid, eid, lid, nid, len, off, sc, s;
        for (i = 0; i < count; i++) {
            r = 6 + i * 12; if (r + 12 > b.length) break;
            pid = u16(b, r); eid = u16(b, r + 2); lid = u16(b, r + 4); nid = u16(b, r + 6); len = u16(b, r + 8); off = so + u16(b, r + 10);
            if (!(nid === 1 || nid === 2 || nid === 4 || nid === 6 || nid === 16 || nid === 17 || nid === 25 || (extra && extra[nid]))) continue;
            if (off + len > b.length || !len) continue;
            sc = 0;
            if (pid === 3 && (eid === 1 || eid === 10)) sc = lid === 0x409 ? 5 : 3;
            else if (pid === 0) sc = 2;
            else if (pid === 1 && eid === 0) sc = lid === 0 ? 4 : 1;
            if (!sc || (best[nid] || 0) >= sc) continue;
            s = (pid === 1) ? bytes(b, off, len) : utf16(b, off, len);
            s = s.replace(/[\u0000-\u001f]/g, '').replace(/^\s+|\s+$/g, '');
            if (s) { best[nid] = sc; out[nid] = s; }
        }
        return out;
    }
    // ---- cmap: does the font map these code points to real glyphs?
    function covers(b, cps) {
        var n = u16(b, 2), i, r, pid, eid, off, fmt, pick = [], j;
        for (i = 0; i < n; i++) {
            r = 4 + i * 8; pid = u16(b, r); eid = u16(b, r + 2); off = u32(b, r + 4);
            fmt = u16(b, off);
            if ((pid === 3 && (eid === 1 || eid === 10)) || pid === 0) pick.push({ off: off, fmt: fmt, pr: fmt === 12 ? 2 : (fmt === 4 ? 1 : 0) });
        }
        pick.sort(function (a, c) { return c.pr - a.pr; });
        for (j = 0; j < pick.length; j++) {
            var res = look(b, pick[j].off, pick[j].fmt, cps);
            if (res !== null) return res;
        }
        return false;
    }
    function look(b, off, fmt, cps) {
        var i, k, cp, ok = 0;
        if (fmt === 12) {
            var ng = u32(b, off + 12);
            for (k = 0; k < cps.length; k++) {
                cp = cps[k];
                for (i = 0; i < ng; i++) {
                    var g = off + 16 + i * 12, st = u32(b, g), en = u32(b, g + 4);
                    if (cp >= st && cp <= en) { if (u32(b, g + 8) + (cp - st) > 0) ok++; break; }
                    if (st > cp) break;
                }
            }
            return ok === cps.length;
        }
        if (fmt === 4) {
            var segX2 = u16(b, off + 6), seg = segX2 / 2, ends = off + 14, starts = ends + segX2 + 2, deltas = starts + segX2, ranges = deltas + segX2;
            for (k = 0; k < cps.length; k++) {
                cp = cps[k];
                for (i = 0; i < seg; i++) {
                    var e = u16(b, ends + i * 2);
                    if (e < cp) continue;
                    var s = u16(b, starts + i * 2), glyph = 0;
                    if (s <= cp) {
                        var d = u16(b, deltas + i * 2), ro = u16(b, ranges + i * 2);
                        if (!ro) glyph = (cp + d) & 0xFFFF;
                        else { var ga = ranges + i * 2 + ro + (cp - s) * 2; glyph = u16(b, ga); if (glyph) glyph = (glyph + d) & 0xFFFF; }
                    }
                    if (glyph) ok++;
                    break;
                }
            }
            return ok === cps.length;
        }
        return null;
    }
    var ARABIC = [0x0627, 0x0628, 0x0644, 0x0645];       // alef, beh, lam, meem

    // one sfnt at offset `base` -> face or null
    function face(read, base, file, ix) {
        var h = read(base, 12), nt = u16(h, 4), sv = u32(h, 0);
        if (!(sv === 0x00010000 || sv === 0x4F54544F || sv === 0x74727565) || !nt || nt > 200) return null;   // 1.0, 'OTTO', 'true'
        var dir = read(base + 12, nt * 16), t = {}, i;
        for (i = 0; i < nt; i++) t[tag(dir, i * 16)] = { off: u32(dir, i * 16 + 8), len: u32(dir, i * 16 + 12) };
        if (!t.name || t.name.len > 2000000) return null;
        var nameBuf = read(t.name.off, t.name.len), nm = names(nameBuf), inst = [];
        // variable font: every named instance (Regular, Bold, Black...) is a font of its own for Premiere
        if (t.fvar && t.fvar.len < 200000) {
            try {
                var fv = read(t.fvar.off, t.fvar.len), ao = u16(fv, 4), ac = u16(fv, 8), as = u16(fv, 10), ic = u16(fv, 12), is = u16(fv, 14), wi = -1, want = {}, q, io;
                for (q = 0; q < ac; q++) if (tag(fv, ao + q * as) === 'wght') wi = q;
                for (q = 0; q < ic && q < 64; q++) {
                    io = ao + ac * as + q * is;
                    var ins = { sub: u16(fv, io), psid: is >= ac * 4 + 6 ? u16(fv, io + 4 + ac * 4) : 0xFFFF, w: wi >= 0 ? Math.round(fv.readInt32BE(io + 4 + wi * 4) / 65536) : 0 };
                    want[ins.sub] = 1; if (ins.psid !== 0xFFFF) want[ins.psid] = 1; inst.push(ins);
                }
                if (inst.length) { var nm2 = names(nameBuf, want); inst.forEach(function (x) { x.subName = nm2[x.sub]; x.psName = x.psid !== 0xFFFF ? nm2[x.psid] : ''; }); }
            } catch (eV) { inst = []; }
        }
        var ps = nm[6] || '', fam = nm[16] || nm[1] || '', sty = nm[17] || nm[2] || 'Regular';
        if (!ps || !fam || ps.charAt(0) === '.') return null;                     // hidden system fonts start with "."
        var w = 400, it = false, ar = false;
        if (t['OS/2'] && t['OS/2'].len >= 64) { var o2 = read(t['OS/2'].off, 64); w = u16(o2, 4) || 400; it = !!(u16(o2, 62) & 1); }
        else if (t.head) { var hd = read(t.head.off, 54); it = !!(u16(hd, 44) & 2); if (u16(hd, 44) & 1) w = 700; }
        if (/italic|oblique/i.test(sty)) it = true;
        if (t.cmap && t.cmap.len < 3000000) { try { ar = covers(read(t.cmap.off, t.cmap.len), ARABIC); } catch (e) { ar = false; } }
        var base = { ps: ps.replace(/\s+/g, ''), fam: fam, sty: sty, full: nm[4] || (fam + ' ' + sty), w: w, it: it, ar: ar, file: file, ix: ix };
        if (!inst.length) return [base];
        var out = [], pre = (nm[25] || fam).replace(/[^A-Za-z0-9]/g, '');
        inst.forEach(function (x) {
            if (!x.subName) return;
            var p2 = (x.psName || (pre + '-' + x.subName.replace(/[^A-Za-z0-9]/g, ''))).replace(/\s+/g, '');
            out.push({ ps: p2, fam: fam, sty: x.subName, full: fam + ' ' + x.subName, w: x.w || w, it: /italic|oblique/i.test(x.subName) || it, ar: ar, file: file, ix: ix, vf: 1 });
        });
        return out.length ? out : [base];
    }
    // all faces of one file (TTC = several)
    F.parseFile = function (fs, file) {
        var fd = -1, out = [], read, h, i, n, f;
        try {
            fd = fs.openSync(file, 'r'); read = reader(fs, fd);
            h = read(0, 12);
            if (tag(h, 0) === 'ttcf') {
                n = Math.min(u32(h, 8), 64);
                var offs = read(12, n * 4);
                for (i = 0; i < n; i++) { f = face(read, u32(offs, i * 4), file, i); if (f) out = out.concat(f); }
            } else { f = face(read, 0, file, 0); if (f) out = out.concat(f); }
        } catch (e) { /* unreadable / not a font: skip */ }
        if (fd >= 0) { try { fs.closeSync(fd); } catch (e2) {} }
        return out;
    };

    // font folders of this computer (+ Adobe Fonts activated through Creative Cloud)
    F.dirs = function (proc, pathMod, home) {
        var env = proc.env || {}, p = proc.platform, d = [];
        if (p === 'win32') {
            d.push((env.WINDIR || env.SystemRoot || 'C:\\Windows') + '\\Fonts');
            if (env.LOCALAPPDATA) d.push(env.LOCALAPPDATA + '\\Microsoft\\Windows\\Fonts');
            if (env.APPDATA) { d.push(env.APPDATA + '\\Adobe\\CoreSync\\plugins\\livetype\\r'); d.push(env.APPDATA + '\\Adobe\\CoreSync\\plugins\\livetype\\.r'); }
        } else if (p === 'darwin') {
            d.push('/System/Library/Fonts', '/Library/Fonts', home + '/Library/Fonts',
                home + '/Library/Application Support/Adobe/CoreSync/plugins/livetype/.r', home + '/Library/Application Support/Adobe/CoreSync/plugins/livetype/r');
        } else {
            d.push('/usr/share/fonts', '/usr/local/share/fonts', home + '/.fonts', home + '/.local/share/fonts');
        }
        return d;
    };
    function isLive(dir) { return /livetype/i.test(dir); }
    // list font files (recursive, max depth 4)
    F.listFiles = function (fs, pathMod, dirs) {
        var out = [], seen = {};
        function walk(dir, depth, live) {
            var names2; try { names2 = fs.readdirSync(dir); } catch (e) { return; }
            for (var i = 0; i < names2.length; i++) {
                var full = pathMod.join(dir, names2[i]), st;
                try { st = fs.statSync(full); } catch (e2) { continue; }
                if (st.isDirectory()) { if (depth < 4) walk(full, depth + 1, live); continue; }
                if (!(EXT.test(names2[i]) || (live && !/\.[a-z]{2,4}$/i.test(names2[i])))) continue;
                if (st.size < 1000 || st.size > 80000000) continue;
                var key = full.toLowerCase(); if (seen[key]) continue; seen[key] = 1;
                out.push({ file: full, m: +st.mtime, z: st.size });
            }
        }
        for (var j = 0; j < dirs.length; j++) walk(dirs[j], 0, isLive(dirs[j]));
        return out;
    };

    // async scan with cache: opts = {fs, path, os, process, cache, chunk, onProgress(done,total), onDone(faces, cache)}
    F.scan = function (o) {
        if (o.Buffer) BUF = o.Buffer;
        if (!BUF) throw new Error('Node.js Buffer is not available');
        var home = (o.os && o.os.homedir) ? o.os.homedir() : ((o.process.env || {}).HOME || '');
        var dirs = o.dirs || F.dirs(o.process, o.path, home), files = F.listFiles(o.fs, o.path, dirs);
        var old = (o.cache && o.cache.v === 2 && o.cache.files) ? o.cache.files : {}, cache = { v: 2, files: {} }, i = 0, chunk = o.chunk || 40;
        function step() {
            var stop = Math.min(files.length, i + chunk), f, c;
            for (; i < stop; i++) {
                f = files[i]; c = old[f.file];
                cache.files[f.file] = (c && c.m === f.m && c.z === f.z) ? c : { m: f.m, z: f.z, f: F.parseFile(o.fs, f.file) };
            }
            if (o.onProgress) o.onProgress(i, files.length);
            if (i < files.length) setTimeout(step, 0);
            else if (o.onDone) o.onDone(F.facesOf(cache), cache);
        }
        setTimeout(step, 0);
    };
    F.facesOf = function (cache) {
        var out = [], seen = {}, k, j, f;
        for (k in cache.files) if (cache.files.hasOwnProperty(k)) {
            for (j = 0; j < cache.files[k].f.length; j++) { f = cache.files[k].f[j]; if (!seen[f.ps]) { seen[f.ps] = 1; out.push(f); } }
        }
        return out;
    };
    // faces -> families sorted by name; faces inside by weight, upright first
    F.group = function (faces) {
        var map = {}, list = [], i, f, k;
        for (i = 0; i < faces.length; i++) {
            f = faces[i]; k = f.fam.toLowerCase();
            if (!map[k]) { map[k] = { fam: f.fam, faces: [], ar: false }; list.push(map[k]); }
            map[k].faces.push(f); if (f.ar) map[k].ar = true;
        }
        for (i = 0; i < list.length; i++) list[i].faces.sort(function (a, b) { return (a.it - b.it) || (a.w - b.w) || (a.sty < b.sty ? -1 : 1); });
        list.sort(function (a, b) { var x = a.fam.toLowerCase(), y = b.fam.toLowerCase(); return x < y ? -1 : (x > y ? 1 : 0); });
        return list;
    };
    // the face closest to "Regular" (used when a family is picked)
    F.regular = function (fam) {
        var best = fam.faces[0], i, f, sc, bs = 1e9;
        for (i = 0; i < fam.faces.length; i++) { f = fam.faces[i]; sc = Math.abs(f.w - 400) + (f.it ? 500 : 0) + (/regular|book|normal/i.test(f.sty) ? -1 : 0); if (sc < bs) { bs = sc; best = f; } }
        return best;
    };
    F.byPS = function (faces, ps) { for (var i = 0; i < faces.length; i++) if (faces[i].ps === ps) return faces[i]; return null; };

    if (typeof module !== 'undefined' && module.exports) module.exports = F;
    root.TFF = F;
})(typeof window !== 'undefined' ? window : globalThis);
