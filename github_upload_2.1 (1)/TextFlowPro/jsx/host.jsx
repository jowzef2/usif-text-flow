// =====================================================================
//  Usif Text Flow 2.0  -  After Effects host  (ES3 only: no let/const/arrows/JSON/Array.indexOf)
//  Every public function is named tf_*, takes ONE string (JSON) and returns ONE string (JSON).
//  Nothing may throw to the top level: an uncaught error opens a dialog in AE, and while it is open
//  AE refuses every other script ("modal dialog is waiting").
// =====================================================================
var TF_VERSION = "2.0.0";
var TF_ARABIC = /[֐-׿؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/;
var TF_STEP = "";
var TF_CAP = /^CAP \d{3,}/;

// ---------------------------------------------------------------- JSON
function tfStr(s) {
    var o = '"', i, c, n, h;
    s = String(s);
    for (i = 0; i < s.length; i++) {
        c = s.charAt(i); n = s.charCodeAt(i);
        if (c === '"') o += '\\"';
        else if (c === "\\") o += "\\\\";
        else if (n < 32 || n > 126) { h = n.toString(16); while (h.length < 4) h = "0" + h; o += "\\u" + h; }
        else o += c;
    }
    return o + '"';
}
function tfJSON(v) {
    var t = typeof v, a, i, k;
    if (v === null || v === undefined) return "null";
    if (t === "number") return isFinite(v) ? String(v) : "null";
    if (t === "boolean") return v ? "true" : "false";
    if (t === "string") return tfStr(v);
    if (v instanceof Array || (t === "object" && typeof v.length === "number" && v.length >= 0 && v[0] !== undefined)) { a = []; for (i = 0; i < v.length; i++) a.push(tfJSON(v[i])); return "[" + a.join(",") + "]"; }
    a = [];
    for (k in v) if (v.hasOwnProperty(k) && typeof v[k] !== "function") a.push(tfStr(k) + ":" + tfJSON(v[k]));
    return "{" + a.join(",") + "}";
}
function tfParse(s) { return eval("(" + s + ")"); }     // input always comes from our own panel
function tfErr(e) {
    var msg = (e && e.toString) ? e.toString() : String(e);
    if (e && e.line) msg += "  (line " + e.line + ")";
    if (TF_STEP) msg += "  [step: " + TF_STEP + "]";
    return tfJSON({ ok: false, msg: msg });
}
function tfPad(n, l) { var s = String(n); while (s.length < l) s = "0" + s; return s; }
function tfSafeEnd() { try { app.endUndoGroup(); } catch (e) {} }
function tfHas(arr, v) { for (var i = 0; i < arr.length; i++) if (arr[i] === v) return true; return false; }
function tfUniq(list, max) { var o = [], s = {}, i; for (i = 0; i < list.length && o.length < (max || 12); i++) if (!s[list[i]]) { s[list[i]] = 1; o.push(list[i]); } return o; }

// ---------------------------------------------------------------- helpers
function tfComp() { var c = app.project.activeItem; return (c instanceof CompItem) ? c : null; }
function tfTextLayers(comp) {
    var out = [], sel = comp.selectedLayers, i;
    for (i = 0; i < sel.length; i++) if (sel[i] instanceof TextLayer) out.push(sel[i]);
    return out;
}
function tfCapLayers(comp) {
    var out = [], i, l;
    for (i = 1; i <= comp.numLayers; i++) { l = comp.layer(i); if (TF_CAP.test(l.name) && l instanceof TextLayer) out.push(l); }
    return out;
}
function tfTargets(comp, mode) { return mode === "sel" ? tfTextLayers(comp) : tfCapLayers(comp); }
function tfTextProp(layer) { return layer.property("ADBE Text Properties").property("ADBE Text Document"); }
function tfFind(group, matches, names) {
    var i, j, p;
    for (i = 0; i < matches.length; i++) { try { p = group.property(matches[i]); if (p) return p; } catch (e1) {} }
    for (i = 1; i <= group.numProperties; i++) {
        p = group.property(i);
        for (j = 0; j < names.length; j++) if (p.name === names[j]) return p;
    }
    return null;
}
function tfFx(layer) { return layer.property("ADBE Effect Parade"); }
function tfXf(layer, m) { return layer.property("ADBE Transform Group").property(m); }

// remove the panel's animation: TF animators, TF sliders, TF Hold expressions
function tfClear(layer) {
    var an = layer.property("ADBE Text Properties").property("ADBE Text Animators"), fx = tfFx(layer), i, p, list, k;
    for (i = an.numProperties; i >= 1; i--) { p = an.property(i); if (p.name.indexOf("TF ") === 0) p.remove(); }
    for (i = fx.numProperties; i >= 1; i--) { p = fx.property(i); if (p.name.indexOf("TF ") === 0) p.remove(); }
    list = ["ADBE Position", "ADBE Scale", "ADBE Rotate Z"];
    for (k = 0; k < list.length; k++) {
        try { p = tfXf(layer, list[k]); if (p && String(p.expression).indexOf("// TF Hold") === 0) p.expression = ""; } catch (e) {}
    }
}
function tfSlider(layer, name, val) {
    var e = tfFx(layer).addProperty("ADBE Slider Control");
    e.name = name;
    e.property(1).setValue(val);
}
function tfExprErrors(layers) {
    var out = [], seen = {}, i, j, an, p, ex, amt, m;
    for (i = 0; i < layers.length; i++) {
        try {
            an = layers[i].property("ADBE Text Properties").property("ADBE Text Animators");
            for (j = 1; j <= an.numProperties; j++) {
                p = an.property(j);
                if (p.name.indexOf("TF ") !== 0) continue;
                ex = p.property("ADBE Text Selectors").property("ADBE Text Expressible Selector");
                if (!ex) continue;
                amt = tfFind(ex, ["ADBE Text Expressible Amount"], ["Amount"]);
                m = ""; try { m = String(amt.expressionError || ""); } catch (eA) {}
                if (m.length) { m = layers[i].name + ": " + m; if (!seen[m]) { seen[m] = 1; out.push(m); } }
            }
        } catch (eL) {}
    }
    return out;
}

// ---------------------------------------------------------------- animation (In + Out + Hold)
// pay = {sliders:{inDur,outDur,inStag,outStag,hold}, anims:[{name, based, props:[{m,v,em,mirror,flip,d3}], expr}], hold:{pos,scale,rot}|null, threeD, mirror}
function tfApplyAnim(layer, pay, warnings) {
    var lname = layer.name, td, fs, rtl, i, j, a, p, pr, val, animators, anim, pgroup, sels, ex, amt, bo, err, based, okProps, sl, k, list, hp, code, mx;
    TF_STEP = "read text";
    td = tfTextProp(layer).value; fs = td.fontSize; if (!(fs > 0)) fs = 100;
    rtl = TF_ARABIC.test(td.text);
    mx = (rtl && pay.mirror !== false) ? -1 : 1;
    TF_STEP = "remove old animation";
    tfClear(layer);
    if ((!pay.anims || !pay.anims.length) && !pay.hold) return true;
    try {
        TF_STEP = "add slider controls";
        sl = pay.sliders;
        tfSlider(layer, "TF In Duration", sl.inDur); tfSlider(layer, "TF Out Duration", sl.outDur);
        tfSlider(layer, "TF In Stagger", sl.inStag); tfSlider(layer, "TF Out Stagger", sl.outStag);
        if (pay.hold) tfSlider(layer, "TF Hold", sl.hold);
        if (pay.threeD) { try { layer.threeDPerChar = true; } catch (e3d) { warnings.push(lname + ": per-character 3D could not be switched on."); } }
        for (a = 0; a < pay.anims.length; a++) {
            TF_STEP = "add animator " + (a + 1);
            animators = layer.property("ADBE Text Properties").property("ADBE Text Animators");
            anim = animators.addProperty("ADBE Text Animator");
            anim.name = pay.anims[a].name;
            pgroup = anim.property("ADBE Text Animator Properties");
            okProps = 0;
            for (i = 0; i < pay.anims[a].props.length; i++) {
                p = pay.anims[a].props[i];
                try {
                    pr = pgroup.addProperty(p.m);
                    if (p.v instanceof Array) {
                        val = [];
                        for (j = 0; j < p.v.length; j++) val.push(p.em ? p.v[j] * fs : p.v[j]);
                        if (p.mirror) val[0] = val[0] * mx;
                    } else val = (p.em ? p.v * fs : p.v) * (p.flip ? mx : 1);
                    pr.setValue(val);
                    okProps++;
                } catch (e2) { warnings.push(lname + ": could not set " + p.m + " (" + e2.toString() + ")"); }
            }
            if (!okProps) throw new Error("none of the animator properties could be created");
            based = pay.anims[a].based;
            if (rtl && (based === 1 || based === 2)) based = 3;            // per-letter animators break Arabic joining
            TF_STEP = "add expression selector";
            sels = anim.property("ADBE Text Selectors");
            sels.addProperty("ADBE Text Expressible Selector");
            for (i = sels.numProperties; i >= 1; i--) {
                if (sels.property(i).matchName !== "ADBE Text Expressible Selector") { try { sels.property(i).remove(); } catch (e3) {} }
            }
            ex = sels.property("ADBE Text Expressible Selector");
            if (!ex) throw new Error("Expression Selector disappeared");
            amt = tfFind(ex, ["ADBE Text Expressible Amount"], ["Amount"]);
            if (!amt) throw new Error("Expression Selector 'Amount' not found");
            try { amt.setValue([0, 0, 0]); } catch (e4) { try { amt.setValue(0); } catch (e4b) {} }   // if the expression is ever disabled, the text stays visible
            TF_STEP = "write expression";
            amt.expression = pay.anims[a].expr;
            try { amt.expressionEnabled = true; } catch (e5) {}
            err = ""; try { err = String(amt.expressionError || ""); } catch (e6) {}
            if (err.length) warnings.push(lname + ": expression error: " + err);
            bo = tfFind(ex, ["ADBE Text Range Type2", "ADBE Text Expressible Type", "ADBE Text Expressible Based On"], ["Based On"]);
            if (bo) { try { bo.setValue(based); } catch (e7) { warnings.push(lname + ": could not set Based On"); } }
        }
        if (pay.hold) {
            TF_STEP = "hold motion";
            list = [["pos", "ADBE Position"], ["scale", "ADBE Scale"], ["rot", "ADBE Rotate Z"]];
            for (k = 0; k < list.length; k++) {
                code = pay.hold[list[k][0]]; if (!code) continue;
                hp = tfXf(layer, list[k][1]);
                if (!hp) continue;
                if (hp.dimensionsSeparated) { warnings.push(lname + ": Position has separate dimensions, hold motion skipped."); continue; }
                if (hp.expression && String(hp.expression).indexOf("// TF Hold") !== 0) { warnings.push(lname + ": " + hp.name + " already has an expression, hold motion skipped there."); continue; }
                hp.expression = code.replace(/__FS__/g, String(fs)).replace(/__M__/g, String(mx));
            }
        }
    } catch (eAll) {
        try { tfClear(layer); } catch (eC) {}
        throw eAll;
    }
    TF_STEP = "";
    return true;
}

// in / out exactly (some AE versions move the out point when the in point is set later): set, read back, correct
function tfSetRange(layer, s, e) {
    var i, a, b;
    for (i = 0; i < 6; i++) {
        layer.inPoint = s; layer.outPoint = e;
        a = layer.inPoint; b = layer.outPoint;
        if (Math.abs(a - s) < 0.01 && Math.abs(b - e) < 0.01) return true;
        if (Math.abs(a - s) >= 0.01) { try { layer.inPoint = s + (s - a); } catch (e1) {} }
        b = layer.outPoint;
        if (Math.abs(b - e) >= 0.01) { try { layer.outPoint = e + (e - b); } catch (e2) {} }
    }
    return (Math.abs(layer.inPoint - s) < 0.05 && Math.abs(layer.outPoint - e) < 0.05);
}

// ---------------------------------------------------------------- fonts
function tfFontsByPS(ps) {
    try {
        if (typeof app.fonts === "undefined" || !app.fonts || typeof app.fonts.getFontsByPostScriptName !== "function") return null;
        return app.fonts.getFontsByPostScriptName(ps) || [];
    } catch (e) { return null; }
}
function tfHasFont(ps) { var r = tfFontsByPS(ps); return r === null ? null : r.length > 0; }

// ---------------------------------------------------------------- text style
var TF_TEXT_KEYS = ["font", "fontSize", "applyFill", "fillColor", "applyStroke", "strokeColor", "strokeWidth", "strokeOverFill", "tracking", "leading", "autoLeading",
    "fauxBold", "fauxItalic", "allCaps", "smallCaps", "baselineShift", "horizontalScale", "verticalScale", "tsume", "justification"];
// st = {look:{text}, font, size, fill:[r,g,b], stroke:[r,g,b], strokeW, justify}
// Sets the style, then READS IT BACK: if AE did not take the font, tries the newer fontObject API, then reports what AE really used.
function tfStyleText(layer, st, flags) {
    var tp = tfTextProp(layer), td = tp.value, k, lt = st.look && st.look.text, back, fo;
    if (lt) for (k = 0; k < TF_TEXT_KEYS.length; k++) if (lt[TF_TEXT_KEYS[k]] !== undefined && TF_TEXT_KEYS[k] !== "font") { try { td[TF_TEXT_KEYS[k]] = lt[TF_TEXT_KEYS[k]]; } catch (e0) {} }
    if (st.size > 0) td.fontSize = st.size;
    if (st.fill) { td.applyFill = true; td.fillColor = st.fill; }
    if (st.strokeW !== undefined) {
        if (st.strokeW > 0) { td.applyStroke = true; td.strokeColor = st.stroke; td.strokeWidth = st.strokeW; try { td.strokeOverFill = false; } catch (eS) {} }
        else td.applyStroke = false;
    }
    if (st.justify !== false) { try { td.justification = ParagraphJustification.CENTER_JUSTIFY; } catch (eJ) {} }
    var want = st.font || (lt && lt.font) || "";
    if (want) { try { td.font = want; } catch (eF) {} }
    tp.setValue(td);
    if (!want) return;
    back = String(tp.value.font);
    if (back !== want) {                                   // AE kept another font: try the font object (AE 24+)
        fo = tfFontsByPS(want);
        if (fo && fo.length) { try { td = tp.value; td.fontObject = fo[0]; tp.setValue(td); back = String(tp.value.font); } catch (eO) {} }
    }
    if (back !== want) { flags.fontFail = want; flags.fontGot = back; }
}

// anchor on the middle of the text, then place it at x / y (comp pixels)
function tfPlace(layer, x, y, warnings) {
    var r = null, t = layer.inPoint, pos = tfXf(layer, "ADBE Position");
    try { r = layer.sourceRectAtTime(t, false); } catch (e) {}
    if (r && r.width > 0) tfXf(layer, "ADBE Anchor Point").setValue([r.left + r.width / 2, r.top + r.height / 2]);
    else warnings.push("sourceRectAtTime not available: caption position is approximate.");
    if (pos.dimensionsSeparated) { try { pos.dimensionsSeparated = false; } catch (eD) {} }
    pos.setValue(layer.threeDLayer ? [x, y, 0] : [x, y]);
    return r;
}
function tfShadow(layer, sh) {
    var fx = tfFx(layer), i, e, po, mx = 100;
    for (i = fx.numProperties; i >= 1; i--) if (fx.property(i).name === "TFS Shadow") fx.property(i).remove();
    if (!sh || !sh.on) return;
    e = fx.addProperty("ADBE Drop Shadow"); e.name = "TFS Shadow";
    po = tfFind(e, ["ADBE Drop Shadow-0002"], ["Opacity"]);
    try { if (po.hasMax) mx = po.maxValue; } catch (eMx) {}
    tfFind(e, ["ADBE Drop Shadow-0001"], ["Shadow Color"]).setValue([0, 0, 0, 1]);
    po.setValue(sh.op / 100 * mx);
    tfFind(e, ["ADBE Drop Shadow-0003"], ["Direction"]).setValue(135);
    tfFind(e, ["ADBE Drop Shadow-0004"], ["Distance"]).setValue(sh.dist);
    tfFind(e, ["ADBE Drop Shadow-0005"], ["Softness"]).setValue(sh.soft);
}
// background box: a shape layer under the caption, sized to the text
function tfBox(comp, tl, num, r, x, y, bgs, label) {
    var i, bg, name = "CAP BG " + num;
    for (i = comp.numLayers; i >= 1; i--) if (comp.layer(i).name === name) { if (comp.layer(i).locked) comp.layer(i).locked = false; comp.layer(i).remove(); }
    if (!bgs || !bgs.on || !r || !(r.width > 0)) return null;
    bg = comp.layers.addShape(); bg.name = name;
    try { bg.startTime = 0; } catch (eS) {}
    try { bg.label = label; } catch (eL) {}
    var grp = bg.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group"), gc = grp.property("ADBE Vectors Group");
    var rc = gc.addProperty("ADBE Vector Shape - Rect");
    rc.property("ADBE Vector Rect Size").setValue([r.width + bgs.pad * 2, r.height + bgs.pad * 2]);
    rc.property("ADBE Vector Rect Roundness").setValue(bgs.round);
    var fl = gc.addProperty("ADBE Vector Graphic - Fill");
    fl.property("ADBE Vector Fill Color").setValue([bgs.color[0], bgs.color[1], bgs.color[2], 1]);
    fl.property("ADBE Vector Fill Opacity").setValue(bgs.op);
    tfXf(bg, "ADBE Position").setValue([x, y]);
    var s = tl.inPoint, e = tl.outPoint, fd = Math.min(0.15, (e - s) / 3), op = tfXf(bg, "ADBE Opacity");
    tfSetRange(bg, s, e);
    op.setValueAtTime(s, 0); op.setValueAtTime(s + fd, 100); op.setValueAtTime(e - fd, 100); op.setValueAtTime(e, 0);
    bg.moveAfter(tl);
    return bg;
}

// ---------------------------------------------------------------- saved looks (text style + effects + your own animators)
function tfSer(p, t0) {
    var o = { m: p.matchName, n: p.name }, i, c, vt, j, k, ei, eo, cnt = 0;
    if (p.propertyType === PropertyType.PROPERTY) {
        vt = p.propertyValueType;
        if (vt === PropertyValueType.NO_VALUE || vt === PropertyValueType.CUSTOM_VALUE || vt === PropertyValueType.MARKER || vt === PropertyValueType.SHAPE || vt === PropertyValueType.TEXT_DOCUMENT) return null;
        var hasX = false; try { hasX = !!(p.expression && p.expression.length); } catch (eX) {}
        try { if (p.isModified === false && !p.numKeys && !hasX) return null; } catch (eM) {}
        if (p.numKeys > 0) {
            o.k = [];
            for (j = 1; j <= p.numKeys; j++) {
                k = { t: p.keyTime(j) - t0, v: p.keyValue(j) };
                try { k.ii = p.keyInInterpolationType(j); k.oi = p.keyOutInterpolationType(j); } catch (eI) {}
                try {
                    ei = p.keyTemporalEaseIn(j); eo = p.keyTemporalEaseOut(j); k.ei = []; k.eo = [];
                    for (c = 0; c < ei.length; c++) k.ei.push([ei[c].speed, ei[c].influence]);
                    for (c = 0; c < eo.length; c++) k.eo.push([eo[c].speed, eo[c].influence]);
                } catch (eE) {}
                o.k.push(k);
            }
        } else { try { o.v = p.value; } catch (eV) { return null; } }
        if (hasX) { o.x = String(p.expression); try { o.xe = p.expressionEnabled; } catch (eXE) {} }
        return o;
    }
    o.g = (p.propertyType === PropertyType.INDEXED_GROUP) ? 2 : 1;
    try { if (p.enabled === false) o.en = false; } catch (eEn) {}
    o.c = [];
    for (i = 1; i <= p.numProperties; i++) { c = tfSer(p.property(i), t0); if (c) { o.c.push(c); cnt++; } }
    if (o.g === 1 && !cnt && p.parentProperty && p.parentProperty.propertyType === PropertyType.NAMED_GROUP) return null;
    return o;
}
function tfSetProp(p, s, t0, st) {
    var j, k, ki, ein, eout, c;
    try {
        if (s.k && s.k.length) {
            for (j = 0; j < s.k.length; j++) p.setValueAtTime(t0 + s.k[j].t, s.k[j].v);
            for (j = 0; j < s.k.length; j++) {
                k = s.k[j]; ki = p.nearestKeyIndex(t0 + k.t);
                if (k.ii !== undefined) { try { p.setInterpolationTypeAtKey(ki, k.ii, k.oi); } catch (eI) {} }
                if (k.ei && k.ei.length) {
                    try {
                        ein = []; eout = [];
                        for (c = 0; c < k.ei.length; c++) ein.push(new KeyframeEase(k.ei[c][0], k.ei[c][1]));
                        for (c = 0; c < k.eo.length; c++) eout.push(new KeyframeEase(k.eo[c][0], k.eo[c][1]));
                        p.setTemporalEaseAtKey(ki, ein, eout);
                    } catch (eE) {}
                }
            }
        } else if (s.v !== undefined) p.setValue(s.v);
        st.ok++;
    } catch (e) { st.fail++; }
    if (s.x !== undefined) { try { p.expression = s.x; if (s.xe === false) p.expressionEnabled = false; } catch (eX) { st.fail++; } }
}
// rebuild children of `group` from the saved spec. fresh = the group was just created (its default children get replaced)
function tfDeser(group, spec, t0, st, fresh) {
    var i, cs, tp, isIdx = (group.propertyType === PropertyType.INDEXED_GROUP);
    if (isIdx && fresh) { for (i = group.numProperties; i >= 1; i--) { try { group.property(i).remove(); } catch (eR) {} } }
    for (i = 0; i < spec.c.length; i++) {
        cs = spec.c[i]; tp = null;
        if (isIdx) {
            try { if (group.canAddProperty && !group.canAddProperty(cs.m)) { st.fail++; st.missing.push(cs.n || cs.m); continue; } } catch (eC) {}
            try { tp = group.addProperty(cs.m); } catch (eA) { st.fail++; st.missing.push(cs.n || cs.m); continue; }
            try { if (cs.n) tp.name = cs.n; } catch (eN) {}
            if (st.top) { st.added.push(tp.name); }
            if (cs.g) { var keepTop = st.top; st.top = false; tfDeser(tp, cs, t0, st, true); st.top = keepTop; }
            else tfSetProp(tp, cs, t0, st);
        } else {
            try { tp = group.property(cs.m); } catch (eP) { tp = null; }
            if (!tp) { st.fail++; continue; }
            if (cs.g) tfDeser(tp, cs, t0, st, fresh); else tfSetProp(tp, cs, t0, st);
        }
        if (tp && cs.en === false) { try { tp.enabled = false; } catch (eEn) {} }
    }
}
var TF_TAG = "UsifLook:";
function tfLookTag(layer) { var c = ""; try { c = String(layer.comment || ""); } catch (e) {} var i = c.indexOf(TF_TAG); if (i < 0) return null; try { return tfParse(c.substring(i + TF_TAG.length)); } catch (e2) { return null; } }
// take away what a look added earlier (listed in the layer comment)
function tfUnlook(layer) {
    var tag = tfLookTag(layer), fx, an, i, j;
    if (!tag) return;
    fx = tfFx(layer); an = layer.property("ADBE Text Properties").property("ADBE Text Animators");
    for (j = 0; j < (tag.fx || []).length; j++) for (i = fx.numProperties; i >= 1; i--) if (fx.property(i).name === tag.fx[j]) { fx.property(i).remove(); break; }
    for (j = 0; j < (tag.an || []).length; j++) for (i = an.numProperties; i >= 1; i--) if (an.property(i).name === tag.an[j]) { an.property(i).remove(); break; }
    try { var c = String(layer.comment); layer.comment = c.substring(0, c.indexOf(TF_TAG)).replace(/\s+$/, ""); } catch (eC) {}
}
// look = {name, text:{...}, fx:{c:[...]}, an:{c:[...]}};  opts = {fx, an}
function tfApplyLook(layer, look, opts, warnings) {
    var st, t0 = layer.inPoint, tag = { n: look.name || "", fx: [], an: [] };
    tfUnlook(layer);
    if (look.fx && look.fx.c && look.fx.c.length && opts.fx !== false) {
        st = { ok: 0, fail: 0, missing: [], added: [], top: true };
        tfDeser(tfFx(layer), look.fx, t0, st, false);
        tag.fx = st.added;
        if (st.missing.length) warnings.push("Effect not available in this AE: " + st.missing.join(", "));
    }
    if (look.an && look.an.c && look.an.c.length && opts.an !== false) {
        st = { ok: 0, fail: 0, missing: [], added: [], top: true };
        tfDeser(layer.property("ADBE Text Properties").property("ADBE Text Animators"), look.an, t0, st, false);
        tag.an = st.added;
    }
    if (tag.fx.length || tag.an.length) { try { layer.comment = (String(layer.comment || "") ? String(layer.comment) + " " : "") + TF_TAG + tfJSON(tag); } catch (eT) {} }
}

// ---------------------------------------------------------------- public API
function tf_ping(arg) {
    try {
        var f = false; try { f = (typeof app.fonts !== "undefined" && !!app.fonts); } catch (e0) {}
        return tfJSON({ ok: true, version: TF_VERSION, ae: app.version, fonts: f });
    } catch (e) { return tfErr(e); }
}
// light poll: counts only
function tf_ctx(arg) {
    try {
        TF_STEP = "ctx";
        var c = tfComp();
        if (!c) { TF_STEP = ""; return tfJSON({ ok: true, comp: null, ae: app.version }); }
        var sel = c.selectedLayers, i, nText = 0, caps = 0;
        for (i = 0; i < sel.length; i++) if (sel[i] instanceof TextLayer) nText++;
        for (i = 1; i <= c.numLayers; i++) if (TF_CAP.test(c.layer(i).name)) caps++;
        TF_STEP = "";
        return tfJSON({ ok: true, ae: app.version, comp: { name: c.name, w: c.width, h: c.height, fps: c.frameRate, dur: c.duration, time: c.time }, sel: { text: nText }, caps: caps });
    } catch (e) { return tfErr(e); }
}
function tf_selText(arg) {
    try {
        var c = tfComp(), l;
        if (!c) return tfJSON({ ok: false, msg: "Open a composition first." });
        l = tfTextLayers(c);
        if (!l.length) return tfJSON({ ok: false, msg: "Select a text layer first." });
        return tfJSON({ ok: true, text: String(tfTextProp(l[0]).value.text).replace(/\r/g, "\n") });
    } catch (e) { return tfErr(e); }
}
function tf_apply(arg) {
    var comp, a, layers, i, warnings = [], done = 0, failed = 0, first = "";
    TF_STEP = "";
    try {
        a = tfParse(arg); comp = tfComp();
        if (!comp) return tfJSON({ ok: false, msg: "Open a composition first." });
        layers = tfTextLayers(comp);
        if (!layers.length) return tfJSON({ ok: false, msg: "Select one or more TEXT layers." });
    } catch (e0) { return tfErr(e0); }
    app.beginUndoGroup("Usif Text Flow: " + (a.label || "animation"));
    try {
        for (i = 0; i < layers.length; i++) {
            if (layers[i].locked) { warnings.push(layers[i].name + ": layer is locked, skipped."); continue; }
            try { tfApplyAnim(layers[i], a, warnings); done++; }
            catch (eL) { failed++; if (!first) first = layers[i].name + ": " + eL.toString() + "  [step: " + TF_STEP + "]"; }
        }
    } catch (e) { tfSafeEnd(); return tfErr(e); }
    tfSafeEnd();
    if (!done && failed) return tfJSON({ ok: false, msg: "Animation failed - " + first });
    if (first) warnings.push("Failed on " + failed + " layer(s) (rolled back): " + first);
    return tfJSON({ ok: true, done: done, failed: failed, warnings: tfUniq(warnings) });
}
function tf_verify(arg) {
    try {
        var a = tfParse(arg || "{}"), comp = tfComp();
        if (!comp) return tfJSON({ ok: true, errors: [] });
        return tfJSON({ ok: true, errors: tfExprErrors(a.caps ? tfCapLayers(comp) : tfTextLayers(comp)) });
    } catch (e) { return tfErr(e); }
}
function tf_remove(arg) {
    var comp = tfComp(), layers, i, n = 0;
    if (!comp) return tfJSON({ ok: false, msg: "Open a composition first." });
    layers = tfTextLayers(comp);
    if (!layers.length) return tfJSON({ ok: false, msg: "Select one or more TEXT layers." });
    app.beginUndoGroup("Usif Text Flow: remove animation");
    try { for (i = 0; i < layers.length; i++) { tfClear(layers[i]); n++; } }
    catch (e) { tfSafeEnd(); return tfErr(e); }
    tfSafeEnd();
    return tfJSON({ ok: true, done: n });
}
function tf_previewAE(arg) {
    try {
        var comp = tfComp();
        if (!comp) return tfJSON({ ok: false, msg: "Open a composition first." });
        var sel = comp.selectedLayers;
        if (!sel.length) return tfJSON({ ok: false, msg: "Select a layer first." });
        var l = sel[0], s = Math.max(0, l.inPoint), e = Math.min(comp.duration, l.outPoint);
        comp.workAreaStart = s; comp.workAreaDuration = Math.max(comp.frameDuration, e - s); comp.time = s;
        return tfJSON({ ok: true, msg: "Work area set to the layer. Press 0 (numpad) or Space to preview." });
    } catch (e2) { return tfErr(e2); }
}
function tf_grabFrame(arg) {
    try {
        var comp = tfComp();
        if (!comp) return tfJSON({ ok: false, msg: "Open a composition first." });
        if (typeof comp.saveFrameToPng !== "function") return tfJSON({ ok: false, msg: "This AE version cannot export a frame from scripting." });
        var f = new File(Folder.temp.fsName + "/textflow_frame.png");
        comp.saveFrameToPng(comp.time, f);
        return tfJSON({ ok: true, path: f.fsName });
    } catch (e) { return tfErr(e); }
}
function tf_fonts(arg) {
    try {
        if (typeof app.fonts === "undefined" || !app.fonts || !app.fonts.allFonts) return tfJSON({ ok: false, msg: "This AE version cannot list fonts." });
        var all = app.fonts.allFonts, out = [], seen = {}, i, j, f, inner;
        function one(f) { var ps = "", fam = "", sty = ""; try { ps = f.postScriptName; fam = f.familyName; sty = f.styleName; } catch (e1) {} if (ps && !seen[ps]) { seen[ps] = 1; out.push({ ps: ps, fam: fam || ps, sty: sty || "" }); } }
        for (i = 0; i < all.length && out.length < 6000; i++) {
            inner = all[i];
            if (inner && inner.length !== undefined && typeof inner !== "string") { for (j = 0; j < inner.length; j++) one(inner[j]); }
            else one(inner);
        }
        return tfJSON({ ok: true, fonts: out });
    } catch (e) { return tfErr(e); }
}
function tf_selectCaptions(arg) {
    try {
        var comp = tfComp(), i, n = 0, l;
        if (!comp) return tfJSON({ ok: false, msg: "Open a composition first." });
        for (i = 1; i <= comp.numLayers; i++) { try { comp.layer(i).selected = false; } catch (e0) {} }
        l = tfCapLayers(comp);
        for (i = 0; i < l.length; i++) { l[i].selected = true; n++; }
        return tfJSON({ ok: true, done: n });
    } catch (e) { return tfErr(e); }
}
function tf_deleteCaptions(arg) {
    try {
        var comp = tfComp(), i, n = 0, re = /^CAP (BG )?\d{3,}/;
        if (!comp) return tfJSON({ ok: false, msg: "Open a composition first." });
        app.beginUndoGroup("Usif Text Flow: delete captions");
        for (i = comp.numLayers; i >= 1; i--) {
            if (re.test(comp.layer(i).name)) { if (comp.layer(i).locked) comp.layer(i).locked = false; comp.layer(i).remove(); n++; }
        }
        tfSafeEnd();
        return tfJSON({ ok: true, done: n });
    } catch (e) { tfSafeEnd(); return tfErr(e); }
}
function tfFlagWarn(flags, warnings) {
    if (flags.fontFail) warnings.unshift("After Effects did not take the font '" + flags.fontFail + "' (it used '" + flags.fontGot + "'). Is it installed / activated in Creative Cloud?");
}
// a = { caps:[{n,s,e,t}], offset, markers, needDur, style:{font,size,fill,stroke,strokeW,x,y,boxW,shadow,bg,label,look,lookOpts}, anim: payload|null }
function tf_createCaptions(arg) {
    var a, comp, st, k, c, s, e, name, tl, r, txt, flags = {}, created = 0, skipped = 0, failed = 0, warnings = [], fatal = null, hf;
    TF_STEP = "";
    try { a = tfParse(arg); comp = tfComp(); if (!comp) return tfJSON({ ok: false, msg: "Open a composition first." }); }
    catch (e0) { return tfErr(e0); }
    st = a.style;
    if (st.font) { hf = tfHasFont(st.font); if (hf === false) warnings.push("Font '" + st.font + "' is not installed or not activated - check Creative Cloud > Fonts."); }
    app.beginUndoGroup("Usif Text Flow: create captions");
    try {
        if (a.needDur && a.needDur > comp.duration) { TF_STEP = "extend comp duration"; try { comp.duration = Math.min(a.needDur, 10800); } catch (eD) { warnings.push("Could not extend the comp duration: " + eD.toString()); } }
        for (k = 0; k < a.caps.length; k++) {
            c = a.caps[k]; s = c.s + a.offset; e = c.e + a.offset;
            if (e <= 0 || s >= comp.duration) { skipped++; continue; }
            s = Math.max(0, s); e = Math.min(comp.duration, e);
            if (e - s < 0.04) { skipped++; continue; }
            tl = null;
            try {
                name = "CAP " + tfPad(c.n, 3);
                txt = String(c.t).replace(/\r?\n/g, "\r");
                TF_STEP = "add text layer";
                tl = comp.layers.addBoxText([st.boxW, Math.round(Math.max(st.size, 10) * 12)], txt);
                tl.name = name;
                try { tl.startTime = 0; } catch (eS0) {}
                try { tl.label = st.label; } catch (eL) {}
                TF_STEP = "timing"; tfSetRange(tl, s, e);
                TF_STEP = "text style"; tfStyleText(tl, st, flags);
                if (st.look) { TF_STEP = "look"; tfApplyLook(tl, st.look, st.lookOpts || {}, warnings); }
                TF_STEP = "placement"; r = tfPlace(tl, st.x, st.y, warnings);
                TF_STEP = "drop shadow"; try { tfShadow(tl, st.shadow); } catch (eSh) { warnings.push("Drop Shadow could not be set: " + eSh.toString()); }
                if (st.bg && st.bg.on) { TF_STEP = "background box"; try { tfBox(comp, tl, tfPad(c.n, 3), r, st.x, st.y, st.bg, st.label); } catch (eBg) { warnings.push("Background box failed: " + eBg.toString()); } }
                if (Math.abs(tl.inPoint - s) > 0.05 || Math.abs(tl.outPoint - e) > 0.05) warnings.push(name + ": timing could not be set exactly.");
                if (a.anim) { try { tfApplyAnim(tl, a.anim, warnings); } catch (eAn) { warnings.push(name + ": animation not applied - " + eAn.toString() + " [step: " + TF_STEP + "]"); } }
                if (a.markers) { try { comp.markerProperty.setValueAtTime(s, new MarkerValue(String(c.t).replace(/\r?\n/g, " "))); } catch (eM) {} }
                created++;
            } catch (eCap) {
                failed++;
                try { if (tl) tl.remove(); } catch (eX1) {}
                warnings.push("CAP " + tfPad(c.n, 3) + " failed: " + eCap.toString() + "  [step: " + TF_STEP + "]");
            }
        }
    } catch (eF) { fatal = eF; }
    tfSafeEnd();
    if (fatal) return tfJSON({ ok: false, msg: fatal.toString() + "  [step: " + TF_STEP + "]", created: created });
    tfFlagWarn(flags, warnings);
    TF_STEP = "";
    return tfJSON({ ok: true, created: created, skipped: skipped, failed: failed, compDur: comp.duration, warnings: tfUniq(warnings) });
}
// list of the layers 'Update' works on (same order every call)
function tf_listCaps(arg) {
    try {
        var a = tfParse(arg || "{}"), comp = tfComp(), l, i, o = [];
        if (!comp) return tfJSON({ ok: false, msg: "Open a composition first." });
        l = tfTargets(comp, a.mode);
        for (i = 0; i < l.length; i++) o.push({ name: l[i].name, idx: l[i].index });
        return tfJSON({ ok: true, layers: o });
    } catch (e) { return tfErr(e); }
}
// change style / position / look / animation of existing caption layers (text stays). a = {mode, from, names:[...], style, anim}
function tf_restyle(arg) {
    var a, comp, l, i, tl, st, flags = {}, warnings = [], done = 0, r, num;
    try { a = tfParse(arg); comp = tfComp(); if (!comp) return tfJSON({ ok: false, msg: "Open a composition first." }); }
    catch (e0) { return tfErr(e0); }
    st = a.style;
    l = tfTargets(comp, a.mode);
    app.beginUndoGroup("Usif Text Flow: update captions");
    try {
        for (i = 0; i < a.names.length; i++) {
            tl = l[a.from + i];
            if (!tl || tl.name !== a.names[i]) { tfSafeEnd(); return tfJSON({ ok: false, msg: "The layers changed while working. Press Update again.", done: done }); }
            if (tl.locked) { warnings.push(tl.name + ": layer is locked, skipped."); continue; }
            TF_STEP = "clear animation"; tfClear(tl);
            TF_STEP = "text style"; tfStyleText(tl, st, flags);
            if (st.lookOn) { TF_STEP = "look"; if (st.look) tfApplyLook(tl, st.look, st.lookOpts || {}, warnings); else tfUnlook(tl); }
            if (st.x !== null && st.x !== undefined) { TF_STEP = "placement"; r = tfPlace(tl, st.x, st.y, warnings); }
            TF_STEP = "drop shadow"; try { tfShadow(tl, st.shadow); } catch (eSh) {}
            num = (tl.name.match(/\d{3,}/) || [""])[0];
            if (num && TF_CAP.test(tl.name)) { TF_STEP = "background box"; try { tfBox(comp, tl, num, r, st.x, st.y, st.bg, st.label); } catch (eBg) { warnings.push("Background box failed: " + eBg.toString()); } }
            if (a.anim) { TF_STEP = "animation"; try { tfApplyAnim(tl, a.anim, warnings); } catch (eAn) { warnings.push(tl.name + ": animation not applied - " + eAn.toString()); } }
            done++;
        }
    } catch (e) { tfSafeEnd(); return tfErr(e); }
    tfSafeEnd();
    tfFlagWarn(flags, warnings);
    TF_STEP = "";
    return tfJSON({ ok: true, done: done, warnings: tfUniq(warnings) });
}
// save a look from the first selected text layer. a = {fx, an}
function tf_captureLook(arg) {
    try {
        var a = tfParse(arg || "{}"), comp = tfComp(), l, td, text = {}, k, fx, an, i, p, spec, out = {}, list = [];
        if (!comp) return tfJSON({ ok: false, msg: "Open a composition first." });
        l = tfTextLayers(comp);
        if (!l.length) return tfJSON({ ok: false, msg: "Select the text layer you styled." });
        l = l[0]; td = tfTextProp(l).value;
        for (k = 0; k < TF_TEXT_KEYS.length; k++) { try { if (td[TF_TEXT_KEYS[k]] !== undefined) text[TF_TEXT_KEYS[k]] = td[TF_TEXT_KEYS[k]]; } catch (eT) {} }
        if (!text.applyStroke) { delete text.strokeColor; delete text.strokeWidth; }
        out.text = text; out.sample = String(td.text).replace(/\r/g, " ").substring(0, 40);
        if (a.fx !== false) {
            fx = tfFx(l); spec = { c: [] };
            for (i = 1; i <= fx.numProperties; i++) { p = fx.property(i); if (p.name.indexOf("TF ") === 0) continue; var sp = tfSer(p, l.inPoint); if (sp) { spec.c.push(sp); list.push(p.name); } }
            out.fx = spec;
        }
        if (a.an) {
            an = l.property("ADBE Text Properties").property("ADBE Text Animators"); spec = { c: [] };
            for (i = 1; i <= an.numProperties; i++) { p = an.property(i); if (p.name.indexOf("TF ") === 0) continue; var sa = tfSer(p, l.inPoint); if (sa) spec.c.push(sa); }
            out.an = spec;
        }
        out.fxNames = list;
        var ls = 0; try { var lsg = l.property("ADBE Layer Styles"); if (lsg && lsg.enabled) ls = 1; } catch (eLS) {}
        out.layerStyles = ls;
        return tfJSON({ ok: true, look: out, layer: l.name });
    } catch (e) { return tfErr(e); }
}
// apply a look to the selected text layers. a = {look, text, fx, an}
function tf_applyLook(arg) {
    var a, comp, l, i, warnings = [], flags = {}, done = 0;
    try { a = tfParse(arg); comp = tfComp(); if (!comp) return tfJSON({ ok: false, msg: "Open a composition first." }); l = tfTextLayers(comp); if (!l.length) return tfJSON({ ok: false, msg: "Select one or more text layers." }); }
    catch (e0) { return tfErr(e0); }
    app.beginUndoGroup("Usif Text Flow: apply look " + (a.look.name || ""));
    try {
        for (i = 0; i < l.length; i++) {
            if (l[i].locked) { warnings.push(l[i].name + ": locked, skipped."); continue; }
            if (a.text !== false && a.look.text) { TF_STEP = "text style"; tfStyleText(l[i], { look: a.look, justify: false }, flags); }
            TF_STEP = "effects"; tfApplyLook(l[i], a.look, { fx: a.fx, an: a.an }, warnings);
            done++;
        }
    } catch (e) { tfSafeEnd(); return tfErr(e); }
    tfSafeEnd();
    tfFlagWarn(flags, warnings);
    TF_STEP = "";
    return tfJSON({ ok: true, done: done, warnings: tfUniq(warnings) });
}
function tf_finish(arg) {
    try {
        var comp = tfComp(), i, l, first = null;
        if (!comp) return tfJSON({ ok: false, msg: "Open a composition first." });
        for (i = 1; i <= comp.numLayers; i++) { try { comp.layer(i).selected = false; } catch (e0) {} }
        l = tfCapLayers(comp);
        for (i = 0; i < l.length; i++) if (!first || l[i].inPoint < first.inPoint) first = l[i];
        if (first) { first.selected = true; comp.time = Math.min(comp.duration - comp.frameDuration, first.inPoint + Math.min(0.5, (first.outPoint - first.inPoint) / 2)); }
        return tfJSON({ ok: true, first: first ? first.name : "", time: comp.time });
    } catch (e) { return tfErr(e); }
}
function tf_dump(arg) {
    try {
        var lines = [], comp = tfComp(), ls, q, ee;
        lines.push("Usif Text Flow host " + TF_VERSION + "  |  AE " + app.version + "  |  " + $.os);
        try { lines.push("Expression engine: " + app.project.expressionEngine); } catch (eE) {}
        try { lines.push("Fonts API: " + (typeof app.fonts !== "undefined" && !!app.fonts)); } catch (eF) {}
        if (!comp) { lines.push("(no active composition)"); return tfJSON({ ok: true, lines: lines }); }
        lines.push("Comp: " + comp.name + "  " + comp.width + "x" + comp.height + "  " + comp.frameRate + "fps  " + comp.duration.toFixed(2) + "s  CAP layers: " + tfCapLayers(comp).length);
        ls = tfTextLayers(comp);
        if (!ls.length) { lines.push("Select a text layer to list its animators and effects."); return tfJSON({ ok: true, lines: lines }); }
        lines.push("Layer: " + ls[0].name + "  font: " + tfTextProp(ls[0]).value.font);
        ee = tfExprErrors([ls[0]]);
        for (q = 0; q < ee.length; q++) lines.push("EXPRESSION ERROR: " + ee[q]);
        function walk(g, depth) {
            var i, p;
            if (lines.length > 400) return;
            for (i = 1; i <= g.numProperties; i++) {
                p = g.property(i);
                lines.push(new Array(depth + 1).join("  ") + p.matchName + "  |  " + p.name);
                if (p.numProperties && p.numProperties > 0 && depth < 5) walk(p, depth + 1);
            }
        }
        walk(ls[0].property("ADBE Text Properties").property("ADBE Text Animators"), 0);
        walk(tfFx(ls[0]), 0);
        return tfJSON({ ok: true, lines: lines });
    } catch (e) { return tfErr(e); }
}
