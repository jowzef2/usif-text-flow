// Usif Text Flow for Premiere 2.0 - shared logic (easing, subtitles, text helpers).
// Plain ES5 on purpose: older Premiere versions run an old Chromium inside the panel. Testable in Node.
(function (root) {
    var T = root.TF || (root.TF = {});

    // ------------------------------------------------------------ easing (t: 0..1 -> 0..1)
    T.EASE_CODE = {
        linear:      'return t;',
        outSine:     'return Math.sin(t*Math.PI/2);',
        outQuad:     'return 1-(1-t)*(1-t);',
        outCubic:    'var u=1-t;return 1-u*u*u;',
        outQuart:    'var u=1-t;return 1-u*u*u*u;',
        outQuint:    'var u=1-t;return 1-u*u*u*u*u;',
        outExpo:     'return t>=1?1:1-Math.pow(2,-10*t);',
        outCirc:     'return Math.sqrt(1-(t-1)*(t-1));',
        inSine:      'return 1-Math.cos(t*Math.PI/2);',
        inQuad:      'return t*t;',
        inCubic:     'return t*t*t;',
        inQuart:     'return t*t*t*t;',
        inExpo:      'return t<=0?0:Math.pow(2,10*t-10);',
        inOutSine:   'return -(Math.cos(Math.PI*t)-1)/2;',
        inOutCubic:  'return t<0.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;',
        inOutQuart:  'return t<0.5?8*t*t*t*t:1-Math.pow(-2*t+2,4)/2;',
        inOutExpo:   'if(t<=0)return 0;if(t>=1)return 1;return t<0.5?Math.pow(2,20*t-10)/2:(2-Math.pow(2,-20*t+10))/2;',
        smooth:      'return t*t*(3-2*t);',
        outBackSoft: 'var c1=0.9,c3=c1+1,u=t-1;return 1+c3*u*u*u+c1*u*u;',
        outBack:     'var c1=1.70158,c3=c1+1,u=t-1;return 1+c3*u*u*u+c1*u*u;',
        outBackBig:  'var c1=2.9,c3=c1+1,u=t-1;return 1+c3*u*u*u+c1*u*u;',
        inBack:      'var c1=1.70158,c3=c1+1;return c3*t*t*t-c1*t*t;',
        inBackSoft:  'var c1=0.9,c3=c1+1;return c3*t*t*t-c1*t*t;',
        inOutBack:   'var c1=1.70158,c2=c1*1.525;return t<0.5?(Math.pow(2*t,2)*((c2+1)*2*t-c2))/2:(Math.pow(2*t-2,2)*((c2+1)*(t*2-2)+c2)+2)/2;',
        outElastic:  'if(t<=0)return 0;if(t>=1)return 1;return Math.pow(2,-10*t)*Math.sin((t*10-0.75)*(2*Math.PI/3))+1;',
        outElasticSoft: 'if(t<=0)return 0;if(t>=1)return 1;return Math.pow(2,-9*t)*Math.sin((t*7-0.75)*(2*Math.PI/3))*0.7+1;',
        spring:      'if(t<=0)return 0;if(t>=1)return 1;return 1-Math.exp(-6*t)*Math.cos(t*14);',
        springSoft:  'if(t<=0)return 0;if(t>=1)return 1;return 1-Math.exp(-7*t)*Math.cos(t*9);',
        outBounce:   'var n1=7.5625,d1=2.75;if(t<1/d1)return n1*t*t;if(t<2/d1){t-=1.5/d1;return n1*t*t+0.75;}if(t<2.5/d1){t-=2.25/d1;return n1*t*t+0.9375;}t-=2.625/d1;return n1*t*t+0.984375;'
    };
    var easeCache = {};
    T.easeFn = function (id) {
        if (!easeCache[id]) easeCache[id] = new Function('t', T.EASE_CODE[id] || T.EASE_CODE.outCubic);
        return easeCache[id];
    };

    // ------------------------------------------------------------ text helpers
    T.isRTL = function (s) { return /[֐-׿؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/.test(s || ''); };
    T.esc = function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };

    // ------------------------------------------------------------ subtitles
    // Parses SRT and WebVTT. Returns [{s,e,t}] (seconds, text with \n line breaks)
    T.parseSubs = function (text) {
        text = String(text || '').replace(/^﻿/, '').replace(/\r\n?/g, '\n').replace(/^\s+|\s+$/g, '');
        var blocks = text.split(/\n[ \t]*\n+/), out = [];
        var re = /(?:(\d+):)?(\d{1,2}):(\d{2})[,.](\d{1,3})\s*-->\s*(?:(\d+):)?(\d{1,2}):(\d{2})[,.](\d{1,3})/;
        function sec(h, m, s, f) { return (+h || 0) * 3600 + (+m) * 60 + (+s) + parseFloat('0.' + f); }
        for (var b = 0; b < blocks.length; b++) {
            var lines = blocks[b].split('\n'), ti = -1, i;
            for (i = 0; i < lines.length; i++) if (re.test(lines[i])) { ti = i; break; }
            if (ti < 0) continue;
            var m = lines[ti].match(re);
            var body = lines.slice(ti + 1).join('\n')
                .replace(/<[^>]+>/g, '').replace(/\{\\[^}]*\}/g, '').replace(/&nbsp;/g, ' ')
                .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
                .replace(/[ \t]+\n/g, '\n').replace(/^\s+|\s+$/g, '');
            if (!body) continue;
            var s0 = sec(m[1], m[2], m[3], m[4]), e0 = sec(m[5], m[6], m[7], m[8]);
            if (!(e0 > s0)) e0 = s0 + 0.5;
            out.push({ s: s0, e: e0, t: body });
        }
        out.sort(function (a, b) { return a.s - b.s; });
        return out;
    };
    function p2(n, l) { n = String(n); while (n.length < l) n = '0' + n; return n; }
    T.fmtTime = function (sec, dot) {
        if (!(sec > 0)) sec = 0;
        var ms = Math.round(sec * 1000), h = Math.floor(ms / 3600000); ms -= h * 3600000;
        var m = Math.floor(ms / 60000); ms -= m * 60000;
        var s = Math.floor(ms / 1000); ms -= s * 1000;
        return p2(h, 2) + ':' + p2(m, 2) + ':' + p2(s, 2) + (dot ? '.' : ',') + p2(ms, 3);
    };
    T.fmtShort = function (sec) {               // 0:03.25 (for the list)
        if (!(sec > 0)) sec = 0;
        var m = Math.floor(sec / 60), s = sec - m * 60;
        return m + ':' + (s < 10 ? '0' : '') + s.toFixed(2);
    };
    T.parseTimeStr = function (str) {
        str = String(str).replace(/^\s+|\s+$/g, '');
        var m = str.match(/^(?:(\d+):)?(\d{1,2}):(\d{1,2})(?:[,.](\d{1,3}))?$/);
        if (m) return (+m[1] || 0) * 3600 + (+m[2]) * 60 + (+m[3]) + (m[4] ? parseFloat('0.' + m[4]) : 0);
        if (/^\d+(\.\d+)?$/.test(str)) return parseFloat(str);      // plain seconds
        return null;
    };
    T.toSRT = function (caps) {
        var o = [];
        for (var i = 0; i < caps.length; i++) o.push((i + 1) + '\n' + T.fmtTime(caps[i].s) + ' --> ' + T.fmtTime(caps[i].e) + '\n' + caps[i].t + '\n');
        return o.join('\n');
    };
    // tidy-up: minimum duration, close tiny gaps, remove overlaps
    T.tidyCaps = function (caps, o) {
        var minDur = o.minDur || 0.8, gap = o.gap || 0.08, i;
        for (i = 0; i < caps.length; i++) {
            if (caps[i].e - caps[i].s < minDur) caps[i].e = caps[i].s + minDur;
            if (i + 1 < caps.length) {
                if (caps[i].e > caps[i + 1].s) caps[i].e = Math.max(caps[i].s + 0.05, caps[i + 1].s);
                else if (caps[i + 1].s - caps[i].e < gap) caps[i].e = caps[i + 1].s;
            }
        }
        return caps;
    };
    // a caption ends where the next one starts (two captions are never on screen together). Returns a NEW array + .trimmed
    T.noOverlap = function (caps) {
        var a = caps.map(function (c) { return { s: c.s, e: c.e, t: c.t }; }).sort(function (x, y) { return x.s - y.s; }), i, trimmed = 0;
        for (i = 0; i + 1 < a.length; i++) {
            if (a[i].e > a[i + 1].s + 0.001) {
                a[i].e = (a[i + 1].s - a[i].s < 0.05) ? a[i].s + 0.05 : a[i + 1].s;
                trimmed++;
            }
        }
        a.trimmed = trimmed;
        return a;
    };
    // split long captions at word boundaries; time shared in proportion to text length. Returns a NEW array.
    T.splitCaps = function (caps, maxChars) {
        var out = [], i, j, c, words, cur, chunks, tot, acc, t0, dur, k;
        if (!maxChars || maxChars < 6) return caps.map(function (x) { return { s: x.s, e: x.e, t: x.t }; });
        for (i = 0; i < caps.length; i++) {
            c = caps[i];
            var flat = String(c.t).replace(/\s*\n\s*/g, ' ').replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
            if (flat.length <= maxChars) { out.push({ s: c.s, e: c.e, t: c.t }); continue; }
            words = flat.split(' '); chunks = []; cur = '';
            for (j = 0; j < words.length; j++) {
                if (cur && (cur + ' ' + words[j]).length > maxChars) { chunks.push(cur); cur = words[j]; }
                else cur = cur ? cur + ' ' + words[j] : words[j];
            }
            if (cur) chunks.push(cur);
            if (chunks.length > 1 && chunks[chunks.length - 1].length < maxChars * 0.3 &&
                (chunks[chunks.length - 2] + ' ' + chunks[chunks.length - 1]).length <= maxChars * 1.25) {
                chunks[chunks.length - 2] += ' ' + chunks.pop();
            }
            tot = 0; for (k = 0; k < chunks.length; k++) tot += chunks[k].length;
            dur = c.e - c.s; acc = 0;
            for (k = 0; k < chunks.length; k++) {
                t0 = c.s + dur * acc / tot; acc += chunks[k].length;
                out.push({ s: t0, e: c.s + dur * acc / tot, t: chunks[k] });
            }
        }
        return out;
    };
    // split one caption at the word nearest to its middle (list editor). Returns [a, b] or null.
    T.splitOne = function (c) {
        var w = String(c.t).replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '').split(' ');
        if (w.length < 2) return null;
        var half = Math.ceil(w.length / 2), a = w.slice(0, half).join(' '), b = w.slice(half).join(' ');
        var mid = c.s + (c.e - c.s) * a.length / (a.length + b.length);
        return [{ s: c.s, e: mid, t: a }, { s: mid, e: c.e, t: b }];
    };

    // ------------------------------------------------------------ words -> captions (Regroup)
    var SENT_END = /[.!?؟…۔]["”»)\]']*$/;
    T.groupWords = function (words, n, o) {
        o = o || {};
        var pause = (o.pause == null) ? 0.9 : o.pause, out = [], cur = [], i, w, prev;
        n = Math.max(1, Math.floor(n) || 1);
        function flush() {
            if (!cur.length) return;
            var txt = cur.map(function (x) { return x.t; }).join(' ');
            if (txt) out.push({ s: cur[0].s, e: cur[cur.length - 1].e, t: txt });
            cur = [];
        }
        for (i = 0; i < words.length; i++) {
            w = words[i];
            if (!w || !String(w.t).replace(/\s+/g, '')) continue;
            if (cur.length) { prev = cur[cur.length - 1]; if (w.s - prev.e > pause) flush(); }
            cur.push(w);
            if (cur.length >= n || SENT_END.test(w.t)) flush();
        }
        flush();
        for (i = 0; i < out.length; i++) {
            if (!(out[i].e > out[i].s)) out[i].e = out[i].s + 0.2;
            if (i + 1 < out.length) {
                if (out[i].e > out[i + 1].s) out[i].e = Math.max(out[i].s + 0.05, out[i + 1].s);
                else if (out[i + 1].s - out[i].e < 0.35) out[i].e = out[i + 1].s;
            }
        }
        return out;
    };
    T.capsToWords = function (caps) {
        var out = [], i, j, c, flat, ws, tot, acc, d;
        for (i = 0; i < caps.length; i++) {
            c = caps[i];
            flat = String(c.t).replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
            if (!flat) continue;
            ws = flat.split(' '); tot = 0; acc = 0; d = c.e - c.s;
            for (j = 0; j < ws.length; j++) tot += ws[j].length + 1;
            for (j = 0; j < ws.length; j++) {
                out.push({ s: c.s + d * acc / tot, e: c.s + d * (acc + ws[j].length) / tot, t: ws[j] });
                acc += ws[j].length + 1;
            }
        }
        return out;
    };
    T.regroupCaps = function (caps, n, o) { return T.groupWords(T.capsToWords(caps), n, o); };

    // ------------------------------------------------------------ colour helpers
    T.hexToRGB255 = function (h) {
        h = String(h || '').replace('#', '');
        if (h.length === 3) h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
        if (!/^[0-9a-fA-F]{6}$/.test(h)) return [255, 255, 255];
        return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)];
    };
    T.rgbToHex = function (r, g, b) {
        function x(v) { v = Math.max(0, Math.min(255, Math.round(+v || 0))).toString(16); return v.length < 2 ? '0' + v : v; }
        return '#' + x(r) + x(g) + x(b);
    };

    if (typeof module !== 'undefined' && module.exports) module.exports = T;
})(typeof window !== 'undefined' ? window : globalThis);
