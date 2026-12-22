// Usif Text Flow for Premiere 2.0 - Arabic text clean-up for subtitle files (Persian look-alike letters, tatweel,
// diacritics, Arabic punctuation and spacing). Plain ES5.
(function (root) {
    var A = root.AR || (root.AR = {});

    // ------------------------------------------------------------ character-level helpers
    var AR_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
    A.hasArabic = function (s) { return AR_RE.test(s || ''); };
    // share of letters that are Arabic (0..1)
    A.arabicShare = function (s) {
        var all = String(s || '').match(/[A-Za-z\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/g) || [];
        if (!all.length) return 0;
        var ar = 0, i; for (i = 0; i < all.length; i++) if (AR_RE.test(all[i])) ar++;
        return ar / all.length;
    };
    var MAP = {
        '\u06A9': '\u0643', '\u06CC': '\u064A', '\u06C0': '\u0647', '\u06C1': '\u0647', '\u06BE': '\u0647', '\u06C3': '\u0629',
        '\u06D2': '\u064A', '\u06D3': '\u064A', '\u06C2': '\u0647', '\u0679': '\u062A'
    };
    var TASHKEEL = /[\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E4\u06E7\u06E8\u06EA-\u06ED]/g;
    var PUNCT_MAP = { ',': '\u060C', ';': '\u061B', '?': '\u061F' };
    // o = {tashkeel: remove diacritics (default true), digits: 'west' (default) | 'keep'}
    A.clean = function (s, o) {
        s = String(s == null ? '' : s);
        if (!A.hasArabic(s)) return s.replace(/[ \t]+/g, ' ').replace(/^\s+|\s+$/g, '');
        o = o || {};
        if (/[\uFB50-\uFDFF\uFE70-\uFEFF]/.test(s) && typeof s.normalize === 'function') s = s.normalize('NFKC');   // presentation forms -> letters
        s = s.replace(/[\u06A9\u06CC\u06C0\u06C1\u06BE\u06C3\u06D2\u06D3\u06C2\u0679]/g, function (c) { return MAP[c]; });   // Persian / Urdu look-alikes
        s = s.replace(/\u0640/g, '');                                                                                      // tatweel
        if (o.tashkeel !== false) s = s.replace(TASHKEEL, '');
        if (o.digits !== 'keep') {
            s = s.replace(/[\u0660-\u0669]/g, function (c) { return String(c.charCodeAt(0) - 0x0660); })
                 .replace(/[\u06F0-\u06F9]/g, function (c) { return String(c.charCodeAt(0) - 0x06F0); });
        }
        // Latin punctuation right after Arabic letters -> Arabic punctuation  (numbers like 3,5 are untouched)
        s = s.replace(/([\u0600-\u06FF\u0750-\u077F])\s*([,;?])/g, function (m, a, b) { return a + PUNCT_MAP[b]; });
        s = s.replace(/\s+([\u060C\u061B\u061F.!:])/g, '$1');            // no space before punctuation
        s = s.replace(/([\u060C\u061B\u061F])\1+/g, '$1');               // doubled marks
        s = s.replace(/([\u060C\u061B\u061F])(?=[\u0600-\u06FF\u0750-\u077F])/g, '$1 ');   // space after the mark when a word follows
        s = s.replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/^\s+|\s+$/g, '');
        return s;
    };

    if (typeof module !== 'undefined' && module.exports) module.exports = A;
    root.AR = A;
})(typeof window !== 'undefined' ? window : globalThis);
