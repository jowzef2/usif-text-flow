// Usif Text Flow 2.0 (After Effects) - preview stage.
// Splits the text into letters / words / lines like After Effects does, plays every unit with the same maths as the
// expressions (TFA.unitState), places the caption at X / Y in comp pixels and lets you drag it.
(function (root) {
    var T = root.TF;
    var faceN = 0, faceCache = {};
    function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
    // exact font file for the preview when we know it; family name as fallback
    function cssFamily(st) {
        var fam = st.fam ? '"' + String(st.fam).replace(/"/g, '') + '",' : '';
        if (st.file && root.document && !st.ix) {
            var key = st.file;
            if (!faceCache[key]) {
                faceCache[key] = 'tfpf' + (++faceN);
                var url = 'file:///' + String(st.file).replace(/\\/g, '/').replace(/^\/+/, '').split('/').map(encodeURIComponent).join('/').replace(/^([A-Za-z])%3A/, '$1:');
                var el = document.createElement('style');
                el.textContent = '@font-face{font-family:"' + faceCache[key] + '";src:url("' + url + '")}';
                document.head.appendChild(el);
            }
            return '"' + faceCache[key] + '",' + fam + '"Segoe UI",Tahoma,Arial,sans-serif';
        }
        return fam + '-apple-system,"SF Pro Display","Segoe UI",Tahoma,Arial,sans-serif';
    }
    T.cssFamily = cssFamily;

    // build unit spans. unit: 'c' letters, 'w' words, 'l' lines. Right-to-left text never splits letters (keeps Arabic joined).
    T.buildUnits = function (el, text, unit) {
        var rtl = T.isRTL(text), lines = String(text).split('\n'), html = '', li, wi, ci, words;
        if (rtl && unit === 'c') unit = 'w';
        for (li = 0; li < lines.length; li++) {
            if (unit === 'l') { html += '<span class="ln"><span class="u">' + esc(lines[li] || ' ') + '</span></span>'; continue; }
            words = lines[li].split(' ');
            html += '<span class="ln">';
            for (wi = 0; wi < words.length; wi++) {
                if (unit === 'w') html += '<span class="u">' + esc(words[wi]) + '</span>';
                else { html += '<span class="wd">'; for (ci = 0; ci < words[wi].length; ci++) html += '<span class="u">' + esc(words[wi].charAt(ci)) + '</span>'; html += '</span>'; }
                if (wi < words.length - 1) html += unit === 'c' ? '<span class="u"> </span>' : ' ';
            }
            html += '</span>';
        }
        el.innerHTML = html;
        el.style.direction = rtl ? 'rtl' : 'ltr';
        return Array.prototype.slice.call(el.querySelectorAll('.u'));
    };
    var SHIFT = { a: [97, 26], A: [65, 26], d: [48, 10] };
    function offsetChar(ch, off) {
        if (!off || ch.length !== 1) return ch;
        var c = ch.charCodeAt(0), k = null;
        if (c >= 97 && c <= 122) k = SHIFT.a; else if (c >= 65 && c <= 90) k = SHIFT.A; else if (c >= 48 && c <= 57) k = SHIFT.d;
        if (!k) return ch;
        var n = ((c - k[0] + Math.round(off)) % k[1] + k[1]) % k[1];
        return String.fromCharCode(k[0] + n);
    }
    // style one unit from a TFA.unitState
    T.styleUnit = function (u, s) {
        var tr = 'translate(' + s.x.toFixed(3) + 'em,' + s.y.toFixed(3) + 'em) rotateX(' + s.rx.toFixed(2) + 'deg) rotateY(' + s.ry.toFixed(2) + 'deg) rotate(' + s.r.toFixed(2) + 'deg) skewX(' + (-s.skew).toFixed(2) + 'deg) scale(' + Math.max(0, s.sx).toFixed(4) + ',' + Math.max(0, s.sy).toFixed(4) + ')';
        u.style.transform = tr; u.style.webkitTransform = tr;
        u.style.opacity = s.o;
        u.style.filter = s.blur > 0.002 ? 'blur(' + s.blur.toFixed(3) + 'em)' : '';
        u.style.letterSpacing = s.track ? (s.track / 1000).toFixed(4) + 'em' : '';
        if (u._t === undefined) u._t = u.textContent;
        if (s.off || u._o) { u.textContent = offsetChar(u._t, s.off); u._o = !!s.off; }
    };
    T.resetUnit = function (u) { u.style.cssText = ''; if (u._o) { u.textContent = u._t; u._o = false; } };

    function Stage(host, opts) {
        opts = opts || {};
        this.host = host; host.className = 'stage' + (opts.drag ? ' drag' : '');
        host.innerHTML = '<div class="pad-h"></div><div class="st-img"></div><div class="layer safe"></div><div class="guide v"></div><div class="guide h"></div>' +
            '<div class="cap-anchor"><div class="cap-box"><div class="bgbox"></div><span class="cap-anim"><span class="tx"></span></span></div></div>';
        this.padH = host.querySelector('.pad-h'); this.img = host.querySelector('.st-img'); this.anchor = host.querySelector('.cap-anchor'); this.box = host.querySelector('.cap-box');
        this.anim = host.querySelector('.cap-anim'); this.tx = host.querySelector('.tx'); this.bg = host.querySelector('.bgbox');
        this.gv = host.querySelector('.guide.v'); this.gh = host.querySelector('.guide.h');
        this.w = 1920; this.h = 1080; this.x = 960; this.y = 540; this.st = { size: 80 }; this.units = []; this.unit = 'c'; this.text = '';
        this.gold = !!opts.gold; this.snap = true; this.onMove = null;
        this.setFrame(1920, 1080);
        if (opts.drag) this.bindDrag();
        var self = this;
        if (root.addEventListener) root.addEventListener('resize', function () { self.layout(); });
    }
    Stage.prototype.k = function () { return (this.host.clientWidth || 340) / this.w; };
    Stage.prototype.setFrame = function (w, h) {
        this.w = w > 0 ? w : 1920; this.h = h > 0 ? h : 1080;
        var r = this.h / this.w; if (r > 1.25) r = 1.25;
        this.padH.style.paddingTop = (r * 100) + '%'; this.vr = r;
        this.layout();
    };
    Stage.prototype.setImage = function (url) { this.img.style.backgroundImage = url ? 'url("' + url + '")' : 'none'; this.img.style.opacity = url ? 1 : 0; };
    Stage.prototype.setText = function (text, unit) {
        if (text === this.text && unit === this.unit && this.units.length) return this.units;
        this.text = String(text || ''); this.unit = unit || 'c';
        this.units = T.buildUnits(this.tx, this.text, this.unit);
        this.rtl = T.isRTL(this.text);
        return this.units;
    };
    // st = {fam,w,it,file,ix,size,color,stroke,strokeW,shadow:{on,dist,soft},box:{on,color,op,pad,round},maxW (0..1)}
    Stage.prototype.setStyle = function (st) {
        this.st = st || { size: 80 };
        var s = this.tx.style;
        s.fontFamily = cssFamily(this.st);
        s.fontWeight = this.st.w ? String(Math.round(this.st.w / 100) * 100) : '700';
        s.fontStyle = this.st.it ? 'italic' : 'normal';
        this.tx.className = 'tx' + (this.gold ? ' gold' : '') + (this.st.maxW ? ' wrap' : '');
        s.color = this.gold ? '' : (this.st.color || '#fff');
        this.layout();
    };
    Stage.prototype.setPos = function (x, y) { this.x = x; this.y = y; this.layout(); };
    Stage.prototype.layout = function () {
        var k = this.k(), st = this.st, visH = this.vr * this.w, oy = (this.h - visH) / 2, sh = [], i, a, w;
        this.tx.style.fontSize = Math.max(1, (st.size || 80) * k) + 'px';
        this.box.style.width = st.maxW ? Math.round(st.maxW * this.w * k) + 'px' : '';
        this.box.style.whiteSpace = st.maxW ? 'normal' : 'nowrap';
        if (!this.gold) {
            if (st.strokeW > 0) { w = Math.max(0.6, st.strokeW * k); for (i = 0; i < 12; i++) { a = i / 12 * Math.PI * 2; sh.push((Math.cos(a) * w).toFixed(2) + 'px ' + (Math.sin(a) * w).toFixed(2) + 'px 0 ' + (st.stroke || '#000')); } }
            if (st.shadow && st.shadow.on) sh.push((st.shadow.dist * k * 0.7).toFixed(2) + 'px ' + (st.shadow.dist * k * 0.7).toFixed(2) + 'px ' + (st.shadow.soft * k).toFixed(2) + 'px rgba(0,0,0,.7)');
            if (st.glow) sh.push('0 0 ' + (st.glow * k).toFixed(1) + 'px ' + (st.glowColor || 'rgba(255,255,255,.8)'));
            this.tx.style.textShadow = sh.join(',');
            var b = st.box;
            if (b && b.on) {
                var c = T.hexToRGB255(b.color);
                this.bg.style.background = 'rgba(' + c.join(',') + ',' + (b.op / 100).toFixed(2) + ')';
                this.bg.style.borderRadius = (b.round * k) + 'px';
                this.bg.style.left = this.bg.style.right = -(b.pad * k) + 'px'; this.bg.style.top = this.bg.style.bottom = -(b.pad * k) + 'px';
            } else this.bg.style.background = 'none';
        }
        this.anchor.style.left = (this.x / this.w * 100) + '%';
        this.anchor.style.top = ((this.y - oy) / visH * 100) + '%';
    };
    Stage.prototype.showSafe = function (on) { this.host.className = this.host.className.replace(/\s*safe-on/g, '') + (on ? ' safe-on' : ''); };
    // fn(i, n) -> unit state (or null = at rest); hold = {X, Y (em), S, R} for the whole layer
    Stage.prototype.render = function (fn, hold, boxOp) {
        var n = this.units.length, i, a = this.anim.style;
        for (i = 0; i < n; i++) { var s = fn ? fn(i, n) : null; if (s) T.styleUnit(this.units[i], s); else T.resetUnit(this.units[i]); }
        if (hold) { var tr = 'translate(' + hold.X.toFixed(3) + 'em,' + hold.Y.toFixed(3) + 'em) rotate(' + hold.R.toFixed(2) + 'deg) scale(' + hold.S.toFixed(4) + ')'; a.transform = a.webkitTransform = tr; a.fontSize = this.tx.style.fontSize; }
        else a.transform = a.webkitTransform = 'none';
        this.bg.style.opacity = boxOp == null ? 1 : boxOp;
    };
    Stage.prototype.visible = function (on) { this.box.style.visibility = on ? 'visible' : 'hidden'; };
    Stage.prototype.bindDrag = function () {
        var self = this, drag = null;
        function pt(ev) { var r = self.host.getBoundingClientRect(); return { x: ev.clientX - r.left, y: ev.clientY - r.top, w: r.width, h: r.height }; }
        function toFrame(p) { var visH = self.vr * self.w, oy = (self.h - visH) / 2; return { x: p.x / p.w * self.w, y: oy + p.y / p.h * visH }; }
        function down(ev) {
            if (ev.button !== 0) return;
            var f = toFrame(pt(ev)); drag = { dx: self.x - f.x, dy: self.y - f.y };
            self.host.className += ' dragging'; self.box.className = 'cap-box sel'; ev.preventDefault();
            document.addEventListener('mousemove', move); document.addEventListener('mouseup', up);
        }
        function move(ev) {
            if (!drag) return;
            var f = toFrame(pt(ev)), x = f.x + drag.dx, y = f.y + drag.dy, sx = false, sy = false, tol = 10 / self.k();
            x = Math.max(0, Math.min(self.w, x)); y = Math.max(0, Math.min(self.h, y));
            if (self.snap && !ev.altKey) {
                if (Math.abs(x - self.w / 2) < tol) { x = self.w / 2; sx = true; }
                if (Math.abs(y - self.h / 2) < tol) { y = self.h / 2; sy = true; }
            }
            self.gv.className = 'guide v' + (sx ? ' show' : ''); self.gh.className = 'guide h' + (sy ? ' show' : '');
            self.setPos(Math.round(x), Math.round(y));
            if (self.onMove) self.onMove(self.x, self.y, false);
        }
        function up() {
            if (!drag) return; drag = null;
            self.host.className = self.host.className.replace(/\s*dragging/g, ''); self.box.className = 'cap-box';
            self.gv.className = 'guide v'; self.gh.className = 'guide h';
            document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up);
            if (self.onMove) self.onMove(self.x, self.y, true);
        }
        this.box.addEventListener('mousedown', down);
    };
    T.Stage = Stage;
})(typeof window !== 'undefined' ? window : globalThis);
