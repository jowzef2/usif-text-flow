// Usif Text Flow 2.0 (After Effects) - text animation library + maths.
// Three separate lists: IN (text arrives), OUT (text leaves), HOLD (subtle motion of the whole layer while it is on screen).
// An IN / OUT preset animates per letter, word or line. It is made of "channels"; each channel = one AE text animator:
//   p    = values at full strength:  x, y (em), s, sx, sy (scale factors), r, rx, ry, skew (deg), o (opacity 0..1),
//          blur (em), track (1/1000 em), off (character offset)
//   e    = ease name (IN: amount 1 -> 0, OUT: amount 0 -> 1)  |  pts = [[p, amount, ease]]  |  code = JS body of C(p) returning the amount
//   span = [a, b] part of the unit's time this channel uses (e.g. a quick fade)      rand = random direction per letter
// The SAME code drives the panel preview (A.unitState) and the After Effects expression (A.expr), so preview = render.
(function (root) {
    var T = root.TF || (typeof require !== 'undefined' ? require('./core.js') : null);
    var A = root.TFA || (root.TFA = {});

    function cl(x, a, b) { return x < a ? a : (x > b ? b : x); }
    function copy(o) { return JSON.parse(JSON.stringify(o)); }
    A.BASED = { c: 1, c2: 2, w: 3, l: 4 };
    A.UNITS = [{ v: 'c', name: 'Letters' }, { v: 'w', name: 'Words' }, { v: 'l', name: 'Lines' }];
    A.ORDERS = [{ v: 'forward', name: 'Start to end' }, { v: 'reverse', name: 'End to start' }, { v: 'center', name: 'Centre out' }, { v: 'edges', name: 'Edges in' }, { v: 'random', name: 'Random' }];
    A.CATS = ['All', 'Essential', 'Pop', 'Slide', 'Bounce', 'Blur', 'Cinematic', 'Type', 'Energy', 'Spin', 'Mine'];

    // ---------------------------------------------------------------- builders
    // values + ease, opacity optionally on its own quicker channel (of = share of the time)
    function F(props, ease, of, isOut) {
        var main = { p: {}, e: ease }, ch = [main], k, hasO = props.o != null;
        for (k in props) if (props.hasOwnProperty(k) && k !== 'o') main.p[k] = props[k];
        if (hasO) {
            if (!of || of >= 1) main.p.o = props.o;
            else ch.push({ p: { o: props.o }, e: isOut ? 'inQuad' : 'outQuad', span: isOut ? [1 - of, 1] : [0, of] });
        }
        if (!Object.keys(main.p).length) ch.shift();
        return ch;
    }
    function fadeCh(isOut, part) { return { p: { o: 0 }, e: isOut ? 'inQuad' : 'outQuad', span: isOut ? [1 - part, 1] : [0, part] }; }
    A.IN = []; A.OUT = []; A.HOLD = [];
    function add(list, id, cat, name, unit, stag, dur, ch, order) { list.push({ id: id, cat: cat, name: name, unit: unit, stag: stag, dur: dur, ch: ch, order: order || 'forward' }); }
    function I(id, cat, name, unit, stag, dur, props, ease, of, order) { add(A.IN, id, cat, name, unit, stag, dur, F(props, ease, of, false), order); }
    function O(id, cat, name, unit, stag, dur, props, ease, of, order) { add(A.OUT, id, cat, name, unit, stag, dur, F(props, ease, of, true), order); }
    function IC(id, cat, name, unit, stag, dur, ch, order) { add(A.IN, id, cat, name, unit, stag, dur, ch, order); }
    function OC(id, cat, name, unit, stag, dur, ch, order) { add(A.OUT, id, cat, name, unit, stag, dur, ch, order); }

    // ================================================================= IN
    I('usifDrop',   'Essential', 'Usif Drop (Test)',  'c', 0.05, 0.8, { o: 0, y: -1.4, r: -30 }, 'outBounce', 0.3);
    I('fade',       'Essential', 'Fade',              'c', 0.03, 0.5, { o: 0 }, 'outCubic');
    I('fadeWords',  'Essential', 'Fade Words',        'w', 0.10, 0.5, { o: 0 }, 'outCubic');
    I('fadeLines',  'Essential', 'Fade Lines',        'l', 0.15, 0.6, { o: 0 }, 'outCubic');
    I('fadeUp',     'Essential', 'Fade Up',           'c', 0.03, 0.6, { o: 0, y: 0.5 }, 'outCubic');
    I('fadeUpW',    'Essential', 'Fade Up Words',     'w', 0.10, 0.7, { o: 0, y: 0.5 }, 'outQuart');
    I('fadeUpL',    'Essential', 'Fade Up Lines',     'l', 0.15, 0.8, { o: 0, y: 0.6 }, 'outExpo');
    I('fadeDown',   'Essential', 'Fade Down',         'c', 0.03, 0.6, { o: 0, y: -0.5 }, 'outCubic');
    I('fadeR',      'Essential', 'Fade From Right',   'c', 0.03, 0.6, { o: 0, x: 0.6 }, 'outCubic');
    I('fadeL',      'Essential', 'Fade From Left',    'c', 0.03, 0.6, { o: 0, x: -0.6 }, 'outCubic');
    I('softZoom',   'Essential', 'Soft Zoom',         'w', 0.08, 0.6, { o: 0, s: 0.85 }, 'outQuart');
    I('keynote',    'Essential', 'Keynote',           'l', 0.12, 0.7, { o: 0, y: 0.25, s: 0.96 }, 'outQuint');
    I('focusPull',  'Essential', 'Focus Pull',        'w', 0.08, 0.7, { o: 0, s: 1.15, blur: 0.15 }, 'outQuart');
    I('fadeCenter', 'Essential', 'Fade Centre Out',   'c', 0.04, 0.5, { o: 0 }, 'outCubic', 0, 'center');
    I('fadeEdges',  'Essential', 'Fade Edges In',     'c', 0.04, 0.5, { o: 0, y: 0.3 }, 'outCubic', 0, 'edges');

    I('pop',        'Pop', 'Pop',              'c', 0.035, 0.45, { s: 0, o: 0 }, 'outBack', 0.35);
    I('popWords',   'Pop', 'Pop Words',        'w', 0.10, 0.5, { s: 0, o: 0 }, 'outBack', 0.35);
    I('popLines',   'Pop', 'Pop Lines',        'l', 0.14, 0.55, { s: 0, o: 0 }, 'outBack', 0.35);
    I('popCenter',  'Pop', 'Pop Centre Out',   'c', 0.04, 0.5, { s: 0, o: 0 }, 'outBack', 0.35, 'center');
    I('popUp',      'Pop', 'Pop Up',           'c', 0.03, 0.5, { s: 0.3, y: 0.6, o: 0 }, 'outBack', 0.3);
    I('punch',      'Pop', 'Punch In',         'w', 0.06, 0.25, { s: 1.4, o: 0 }, 'outExpo', 0.3);
    I('snap',       'Pop', 'Snap Zoom',        'c', 0.02, 0.3, { s: 2, o: 0 }, 'outQuart', 0.35);
    IC('bubble',    'Pop', 'Bubble',           'w', 0.08, 0.5, [{ p: { s: 0 }, pts: [[0, 1], [0.55, -0.14, 'outCubic'], [0.8, 0.04, 'inOutSine'], [1, 0, 'inOutSine']] }, fadeCh(false, 0.3)]);
    IC('stamp',     'Pop', 'Stamp',            'w', 0.10, 0.4, [{ p: { s: 2.2 }, pts: [[0, 1], [0.55, -0.05, 'inCubic'], [0.8, 0.025, 'outQuad'], [1, 0, 'inOutSine']] }, { p: { r: -6 }, e: 'inCubic', span: [0, 0.55] }, fadeCh(false, 0.25)]);
    IC('heartbeat', 'Pop', 'Heartbeat',        'w', 0.08, 0.6, [{ p: { s: 0.5 }, pts: [[0, 1], [0.3, -0.24, 'outCubic'], [0.5, 0.08, 'inOutSine'], [0.7, -0.1, 'inOutSine'], [1, 0, 'inOutSine']] }, fadeCh(false, 0.2)]);
    IC('jelly',     'Pop', 'Jelly',            'c', 0.03, 0.6, [{ p: { s: 0 }, e: 'outCubic', span: [0, 0.35] }, { p: { sx: 1.25, sy: 0.8 }, pts: [[0, 0], [0.35, 1, 'outQuad'], [0.6, -0.5, 'inOutSine'], [0.8, 0.2, 'inOutSine'], [1, 0, 'inOutSine']] }, fadeCh(false, 0.2)]);
    IC('rubber',    'Pop', 'Rubber Band',      'w', 0.07, 0.65, [{ p: { s: 0.6 }, e: 'outCubic', span: [0, 0.3] }, { p: { sx: 1.25, sy: 0.78 }, pts: [[0, 0], [0.3, 1, 'outQuad'], [0.45, -0.9, 'inOutSine'], [0.6, 0.6, 'inOutSine'], [0.75, -0.25, 'inOutSine'], [1, 0, 'inOutSine']] }, fadeCh(false, 0.2)]);

    I('slideUp',    'Slide', 'Slide Up',          'c', 0.03, 0.7, { o: 0, y: 1.2 }, 'outExpo', 0.5);
    I('wordSlide',  'Slide', 'Word Slide Up',     'w', 0.08, 0.7, { o: 0, y: 0.9 }, 'outExpo', 0.5);
    I('lineRise',   'Slide', 'Line Rise',         'l', 0.12, 0.8, { o: 0, y: 1.1 }, 'outExpo', 0.5);
    I('slideDown',  'Slide', 'Slide Down',        'c', 0.03, 0.7, { o: 0, y: -1.2 }, 'outExpo', 0.5);
    I('wordDrop',   'Slide', 'Word Slide Down',   'w', 0.08, 0.7, { o: 0, y: -0.9 }, 'outExpo', 0.5);
    I('slideR',     'Slide', 'Slide From Right',  'c', 0.03, 0.7, { o: 0, x: 1.5 }, 'outExpo', 0.5);
    I('slideL',     'Slide', 'Slide From Left',   'c', 0.03, 0.7, { o: 0, x: -1.5 }, 'outExpo', 0.5);
    I('wordSideR',  'Slide', 'Words From Right',  'w', 0.08, 0.7, { o: 0, x: 0.9 }, 'outExpo', 0.5);
    I('lineSideL',  'Slide', 'Lines From Left',   'l', 0.12, 0.8, { o: 0, x: -1.2 }, 'outExpo', 0.5);
    I('cascade',    'Slide', 'Cascade',           'c', 0.035, 0.55, { o: 0, y: 0.8 }, 'outBackSoft', 0.5);
    I('whipUp',     'Slide', 'Whip Up',           'w', 0.05, 0.3, { y: 2.8, o: 0 }, 'outExpo', 0.25);
    I('whipR',      'Slide', 'Whip From Right',   'w', 0.05, 0.3, { x: 4, o: 0 }, 'outExpo', 0.25);
    I('riseBack',   'Slide', 'Rise Overshoot',    'c', 0.03, 0.55, { y: 0.9, o: 0 }, 'outBack', 0.4);
    I('tiltUp',     'Slide', 'Tilt Up',           'c', 0.035, 0.55, { y: 0.8, r: -12, o: 0 }, 'outBack', 0.4);
    I('diag',       'Slide', 'Diagonal',          'c', 0.03, 0.6, { x: 0.6, y: 0.6, o: 0 }, 'outCubic', 0.5);
    I('skewSlide',  'Slide', 'Skew Slide',        'w', 0.08, 0.7, { x: 0.8, skew: 30, o: 0 }, 'outExpo', 0.5);

    I('drop',       'Bounce', 'Drop Bounce',       'c', 0.05, 0.8, { y: -1.5, o: 0 }, 'outBounce', 0.2);
    I('dropWords',  'Bounce', 'Drop Bounce Words', 'w', 0.10, 0.8, { y: -1.5, o: 0 }, 'outBounce', 0.2);
    I('bounceUp',   'Bounce', 'Bounce Up',         'c', 0.05, 0.8, { y: 1, o: 0 }, 'outBounce', 0.2);
    I('bounceScale','Bounce', 'Bounce Scale',      'c', 0.04, 0.7, { s: 0, o: 0 }, 'outBounce', 0.2);
    I('ballDrop',   'Bounce', 'Ball Drop',         'c', 0.06, 1.1, { y: -3, o: 0 }, 'outBounce', 0.15);
    I('elastic',    'Bounce', 'Elastic Pop',       'c', 0.04, 0.9, { s: 0, o: 0 }, 'outElastic', 0.2);
    I('elasticW',   'Bounce', 'Elastic Words',     'w', 0.10, 1.0, { s: 0, o: 0 }, 'outElastic', 0.2);
    I('elasticUp',  'Bounce', 'Elastic Up',        'c', 0.04, 0.9, { y: 1, o: 0 }, 'outElastic', 0.2);
    I('spring',     'Bounce', 'Spring',            'c', 0.04, 0.9, { s: 0.3, o: 0 }, 'spring', 0.25);
    I('springWords','Bounce', 'Spring Words',      'w', 0.10, 0.9, { s: 0.4, y: 0.5, o: 0 }, 'springSoft', 0.25);
    IC('wobble',    'Bounce', 'Wobble',            'c', 0.04, 0.9, [{ p: { r: -14 }, pts: [[0, 1], [0.3, -0.64, 'outQuad'], [0.5, 0.36, 'inOutSine'], [0.7, -0.18, 'inOutSine'], [0.85, 0.07, 'inOutSine'], [1, 0, 'inOutSine']] }, { p: { s: 0.5 }, e: 'outBack', span: [0, 0.3] }, fadeCh(false, 0.2)]);

    I('blurIn',     'Blur', 'Blur In',            'c', 0.04, 0.7, { blur: 0.3, o: 0 }, 'outCubic');
    I('blurRise',   'Blur', 'Blur Rise',          'c', 0.04, 0.7, { blur: 0.25, o: 0, y: 0.4 }, 'outCubic');
    I('blurWords',  'Blur', 'Blur Words',         'w', 0.10, 0.8, { blur: 0.3, o: 0 }, 'outQuart');
    I('blurLines',  'Blur', 'Blur Lines',         'l', 0.15, 0.9, { blur: 0.35, o: 0, y: 0.3 }, 'outQuart');
    I('blurZoom',   'Blur', 'Blur Zoom',          'c', 0.04, 0.8, { blur: 0.3, s: 1.6, o: 0 }, 'outCubic');
    I('blurPop',    'Blur', 'Blur Pop',           'c', 0.04, 0.6, { blur: 0.3, s: 0, o: 0 }, 'outBack', 0.35);
    I('rackFocus',  'Blur', 'Rack Focus',         'w', 0.10, 1.0, { blur: 0.5, o: 0, s: 1.3 }, 'outExpo');
    I('blurSlideR', 'Blur', 'Blur Slide',         'c', 0.04, 0.8, { blur: 0.25, o: 0, x: 0.8 }, 'outExpo');

    I('cineReveal', 'Cinematic', 'Cine Reveal',    'c', 0.05, 1.4, { track: 150, blur: 0.15, o: 0 }, 'outQuart');
    I('slowRise',   'Cinematic', 'Slow Rise',      'w', 0.10, 1.2, { y: 0.25, o: 0 }, 'outCubic');
    I('trailer',    'Cinematic', 'Trailer Title',  'c', 0.06, 1.8, { track: 300, blur: 0.2, o: 0 }, 'outQuart');
    I('filmFade',   'Cinematic', 'Film Fade',      'l', 0.30, 1.5, { o: 0, y: 0.15 }, 'outCubic');
    I('dollyIn',    'Cinematic', 'Dolly In',       'l', 0.20, 1.4, { s: 1.2, blur: 0.2, o: 0 }, 'outQuart');
    I('wideTight',  'Cinematic', 'Wide To Tight',  'w', 0.12, 1.6, { track: 500, o: 0 }, 'outExpo');
    I('epicWords',  'Cinematic', 'Epic Words',     'w', 0.20, 1.3, { s: 1.4, blur: 0.25, o: 0, track: 100 }, 'outExpo');
    I('driftIn',    'Cinematic', 'Drift In',       'l', 0.25, 1.5, { x: 0.5, o: 0, blur: 0.15 }, 'outCubic');
    I('trackIn',    'Cinematic', 'Tracking In',    'c', 0.01, 1.0, { track: 400, o: 0 }, 'outExpo');
    I('expandIn',   'Cinematic', 'Expand In',      'c', 0.01, 1.2, { track: 700, o: 0 }, 'outExpo');

    I('typewriter', 'Type', 'Typewriter',         'c', 0.05, 0.001, { o: 0 }, 'linear');
    I('typeFast',   'Type', 'Fast Type',          'c', 0.025, 0.001, { o: 0 }, 'linear');
    I('wordType',   'Type', 'Word by Word',       'w', 0.15, 0.001, { o: 0 }, 'linear');
    I('lineType',   'Type', 'Line by Line',       'l', 0.40, 0.001, { o: 0 }, 'linear');
    IC('decode',    'Type', 'Decode',             'c', 0.04, 0.6, [{ p: { off: 24 }, e: 'outCubic', rand: true }, fadeCh(false, 0.1)]);
    IC('scramble',  'Type', 'Scramble',           'c', 0.02, 0.9, [{ p: { off: 40 }, e: 'linear', rand: true }]);
    I('randomFade', 'Type', 'Random Fade',        'c', 0.04, 0.4, { o: 0 }, 'outCubic', 0, 'random');
    I('randomPop',  'Type', 'Random Pop',         'c', 0.04, 0.45, { s: 0, o: 0 }, 'outBack', 0.35, 'random');
    I('randomRise', 'Type', 'Random Rise',        'c', 0.04, 0.6, { y: 0.6, o: 0 }, 'outCubic', 0.5, 'random');
    I('randomBlur', 'Type', 'Random Blur',        'c', 0.04, 0.6, { blur: 0.3, o: 0 }, 'outCubic', 0, 'random');

    IC('shake',     'Energy', 'Shake In',         'w', 0.06, 0.5, [{ p: { x: 0.25 }, code: 'return p>=1?0:Math.sin(p*Math.PI*8)*Math.pow(1-p,1.5);' }, fadeCh(false, 0.12)]);
    IC('glitch',    'Energy', 'Glitch',           'c', 0.02, 0.4, [{ p: { x: 0.5, y: 0.12 }, rand: true, code: 'if(p>=1)return 0;var s=Math.floor(p*8);return (s%2?1:-0.6)*(1-p);' },
                                                                    { p: { o: 0 }, code: 'if(p>=1)return 0;var s=Math.floor(p*8);return s===0?1:(s%2?0:0.6*(1-p));' }]);
    IC('flicker',   'Energy', 'Neon Flicker',     'c', 0.05, 0.5, [{ p: { o: 0 }, pts: [[0, 1], [0.1, 0], [0.18, 0.85], [0.3, 0], [0.38, 0.7], [0.5, 0], [0.6, 0.4], [0.7, 0], [1, 0]] }]);
    IC('zoomShake', 'Energy', 'Zoom Shake',       'w', 0.06, 0.45, [{ p: { s: 1.5 }, e: 'outExpo', span: [0, 0.4] }, { p: { x: 0.12 }, code: 'return p>=1?0:Math.sin(p*Math.PI*10)*(1-p);' }, fadeCh(false, 0.2)]);
    IC('jitter',    'Energy', 'Jitter In',        'c', 0.02, 0.5, [{ p: { y: 0.35 }, e: 'outBack', rand: true }, fadeCh(false, 0.3)]);

    I('spin',       'Spin', 'Spin In',            'c', 0.04, 0.6, { r: -180, s: 0, o: 0 }, 'outBack', 0.3);
    I('twist',      'Spin', 'Twist',              'w', 0.08, 0.5, { r: -25, s: 0.7, o: 0 }, 'outBack', 0.4);
    IC('swing',     'Spin', 'Swing',              'w', 0.10, 0.7, [{ p: { r: 22 }, pts: [[0, 1], [0.45, -0.27, 'outCubic'], [0.75, 0.09, 'inOutSine'], [1, 0, 'inOutSine']] }, { p: { y: 0.4 }, e: 'outCubic', span: [0, 0.45] }, fadeCh(false, 0.25)]);
    I('roll',       'Spin', 'Roll In',            'c', 0.04, 0.7, { x: -1.2, r: -180, o: 0 }, 'outCubic', 0.4);
    I('flipX',      'Spin', 'Flip X (3D)',        'c', 0.04, 0.6, { rx: 90, o: 0 }, 'outCubic', 0.4);
    I('flipY',      'Spin', 'Flip Y (3D)',        'c', 0.04, 0.6, { ry: 90, o: 0 }, 'outCubic', 0.4);
    I('flipUpW',    'Spin', 'Flip Up Words (3D)', 'w', 0.10, 0.6, { rx: -90, y: 0.3, o: 0 }, 'outExpo', 0.4);
    I('cardFlip',   'Spin', 'Card Flip',          'c', 0.04, 0.5, { sx: 0 }, 'outBack');

    // ================================================================= OUT  (amount 0 = rest at the start, 1 = gone at the end)
    O('fade',       'Essential', 'Fade',             'c', 0.03, 0.5, { o: 0 }, 'inQuad');
    O('fadeWords',  'Essential', 'Fade Words',       'w', 0.08, 0.5, { o: 0 }, 'inQuad');
    O('fadeLines',  'Essential', 'Fade Lines',       'l', 0.12, 0.5, { o: 0 }, 'inQuad');
    O('fadeUp',     'Essential', 'Fade Up',          'c', 0.03, 0.5, { o: 0, y: -0.5 }, 'inCubic');
    O('fadeDown',   'Essential', 'Fade Down',        'c', 0.03, 0.5, { o: 0, y: 0.5 }, 'inCubic');
    O('fadeL',      'Essential', 'Fade To Left',     'c', 0.03, 0.5, { o: 0, x: -0.6 }, 'inCubic');
    O('fadeR',      'Essential', 'Fade To Right',    'c', 0.03, 0.5, { o: 0, x: 0.6 }, 'inCubic');
    O('softZoom',   'Essential', 'Soft Zoom',        'w', 0.07, 0.5, { o: 0, s: 0.85 }, 'inCubic');
    O('keynote',    'Essential', 'Keynote',          'l', 0.10, 0.5, { o: 0, y: -0.2, s: 0.96 }, 'inOutSine');
    O('focusOut',   'Essential', 'Focus Out',        'w', 0.07, 0.5, { o: 0, s: 1.15, blur: 0.15 }, 'inCubic');

    O('shrink',     'Pop', 'Shrink',                 'c', 0.03, 0.45, { s: 0, o: 0 }, 'inBack', 0.4);
    O('popOutW',    'Pop', 'Pop Out Words',          'w', 0.07, 0.45, { s: 0, o: 0 }, 'inBack', 0.4);
    O('punch',      'Pop', 'Punch Out',              'w', 0.05, 0.25, { s: 1.4, o: 0 }, 'inQuad', 0.6);
    O('zoomAway',   'Pop', 'Zoom Away',              'w', 0.07, 0.4, { s: 2, o: 0 }, 'inQuart', 0.5);
    OC('bubble',    'Pop', 'Bubble Out',             'w', 0.07, 0.4, [{ p: { s: 0 }, pts: [[0, 0], [0.3, -0.1, 'outQuad'], [1, 1, 'inBack']] }, fadeCh(true, 0.25)]);
    OC('squash',    'Pop', 'Squash Out',             'c', 0.03, 0.45, [{ p: { sx: 1.2, sy: 0.8 }, e: 'outQuad', span: [0, 0.35] }, { p: { s: 0 }, e: 'inCubic', span: [0.35, 1] }, fadeCh(true, 0.3)]);

    O('slideUp',    'Slide', 'Slide Up',             'c', 0.03, 0.5, { y: -1.2, o: 0 }, 'inExpo', 0.5);
    O('wordsUp',    'Slide', 'Words Up',             'w', 0.07, 0.5, { y: -0.9, o: 0 }, 'inExpo', 0.5);
    O('linesUp',    'Slide', 'Lines Up',             'l', 0.10, 0.5, { y: -1, o: 0 }, 'inExpo', 0.5);
    O('slideDown',  'Slide', 'Slide Down',           'c', 0.03, 0.5, { y: 1.2, o: 0 }, 'inExpo', 0.5);
    O('slideL',     'Slide', 'Slide To Left',        'c', 0.03, 0.5, { x: -1.5, o: 0 }, 'inExpo', 0.5);
    O('slideR',     'Slide', 'Slide To Right',       'c', 0.03, 0.5, { x: 1.5, o: 0 }, 'inExpo', 0.5);
    O('whipUp',     'Slide', 'Whip Up',              'w', 0.05, 0.3, { y: -2.8, o: 0 }, 'inExpo', 0.3);
    O('whipL',      'Slide', 'Whip To Left',         'w', 0.05, 0.3, { x: -4, o: 0 }, 'inExpo', 0.3);
    O('sink',       'Slide', 'Sink',                 'w', 0.07, 0.5, { y: 0.5, s: 0.92, o: 0 }, 'inCubic');

    O('fall',       'Bounce', 'Fall',                'c', 0.03, 0.5, { y: 1.6, o: 0 }, 'inBack', 0.3);
    OC('anticip',   'Bounce', 'Anticipate Up',       'w', 0.06, 0.55, [{ p: { y: -2 }, pts: [[0, 0], [0.35, -0.075, 'outQuad'], [1, 1, 'inCubic']] }, fadeCh(true, 0.3)]);
    OC('elasticOut','Bounce', 'Elastic Shrink',      'c', 0.03, 0.5, [{ p: { s: 0 }, pts: [[0, 0], [0.3, -0.15, 'outQuad'], [1, 1, 'inBack']] }, fadeCh(true, 0.2)]);

    O('blurOut',    'Blur', 'Blur Out',              'c', 0.03, 0.6, { blur: 0.3, o: 0 }, 'inQuad');
    O('blurUp',     'Blur', 'Blur Up',               'c', 0.03, 0.6, { blur: 0.25, o: 0, y: -0.4 }, 'inQuad');
    O('blurWords',  'Blur', 'Blur Words',            'w', 0.08, 0.6, { blur: 0.3, o: 0 }, 'inQuad');
    O('rackOut',    'Blur', 'Rack Focus Out',        'w', 0.08, 0.8, { blur: 0.5, o: 0, s: 1.3 }, 'inCubic');

    O('slowFade',   'Cinematic', 'Slow Fade',        'l', 0.20, 0.8, { o: 0 }, 'inOutSine');
    O('cineOut',    'Cinematic', 'Cine Out',         'c', 0.04, 1.2, { track: 150, blur: 0.15, o: 0 }, 'inQuart');
    O('trackOut',   'Cinematic', 'Tracking Out',     'c', 0.01, 0.7, { track: 400, o: 0 }, 'inCubic');
    O('pushOut',    'Cinematic', 'Push Through',     'l', 0.10, 0.6, { s: 1.4, o: 0 }, 'inCubic');
    O('driftOut',   'Cinematic', 'Drift Out',        'l', 0.20, 0.9, { x: 0.6, o: 0 }, 'inSine');

    O('backspace',  'Type', 'Backspace',             'c', 0.03, 0.001, { o: 0 }, 'linear', 0, 'reverse');
    O('wordOff',    'Type', 'Word by Word Off',      'w', 0.12, 0.001, { o: 0 }, 'linear', 0, 'reverse');
    OC('decodeOut', 'Type', 'Decode Out',            'c', 0.03, 0.6, [{ p: { off: 24 }, e: 'inCubic', rand: true }, fadeCh(true, 0.15)]);
    O('randomOut',  'Type', 'Random Fade',           'c', 0.04, 0.4, { o: 0 }, 'inQuad', 0, 'random');

    OC('shakeOut',  'Energy', 'Shake Out',           'w', 0.05, 0.45, [{ p: { x: 0.22 }, code: 'return p<=0?0:Math.sin(p*Math.PI*8)*Math.pow(p,1.2);' }, fadeCh(true, 0.4)]);
    OC('glitchOut', 'Energy', 'Glitch Out',          'c', 0.02, 0.35, [{ p: { x: 0.5, y: 0.12 }, rand: true, code: 'if(p<=0)return 0;var s=Math.floor(p*8);return (s%2?1:-0.6)*p;' },
                                                                         { p: { o: 0 }, code: 'if(p<=0)return 0;if(p>=1)return 1;var s=Math.floor(p*8);return s%2?0.65+0.35*p:0.6*p;' }]);
    OC('flickerOut','Energy', 'Neon Flicker',        'c', 0.04, 0.45, [{ p: { o: 0 }, pts: [[0, 0], [0.3, 0], [0.4, 0.8], [0.5, 0], [0.6, 0.9], [0.7, 0.2], [0.8, 1], [1, 1]] }]);
    OC('tvOff',     'Energy', 'TV Off',              'l', 0, 0.45, [{ p: { sx: 1.25, sy: 0.04 }, e: 'inCubic', span: [0, 0.6] }, { p: { sx: 0 }, e: 'inQuart', span: [0.6, 1] }, fadeCh(true, 0.15)]);

    O('spinOut',    'Spin', 'Spin Out',              'c', 0.03, 0.5, { r: 180, s: 0, o: 0 }, 'inBack', 0.4);
    O('twistOut',   'Spin', 'Twist Out',             'w', 0.07, 0.45, { r: 25, s: 0.7, o: 0 }, 'inBack', 0.5);
    O('rollOut',    'Spin', 'Roll Out',              'c', 0.03, 0.6, { x: 1.2, r: 180, o: 0 }, 'inCubic', 0.5);
    O('flipOutX',   'Spin', 'Flip X Out (3D)',       'c', 0.03, 0.5, { rx: -90, o: 0 }, 'inCubic', 0.5);
    O('cardFlip',   'Spin', 'Card Flip',             'c', 0.03, 0.45, { sx: 0 }, 'inBack');

    // ================================================================= HOLD (whole layer, while it is on screen). Code shared with AE:
    //   in: u (0..1 over the layer), t (seconds from its start), k (strength)   out: X, Y (em), S (scale factor), R (deg)
    function H(id, name, code) { A.HOLD.push({ id: id, cat: 'Hold', name: name, code: code }); }
    H('push',     'Slow Push In',  'S=1+0.06*k*u;');
    H('pull',     'Slow Pull Out', 'S=1+0.06*k*(1-u);');
    H('driftUp',  'Drift Up',      'Y=0.08*k-0.16*k*u;');
    H('driftL',   'Drift Left',    'X=0.15*k-0.3*k*u;');
    H('float',    'Float',         'Y=0.05*k*Math.sin(6.2832*t/2.2);');
    H('breathe',  'Breathe',       'S=1+0.018*k*Math.sin(6.2832*t/1.6);');
    H('sway',     'Sway',          'R=1.4*k*Math.sin(6.2832*t/2.4);');
    H('handheld', 'Handheld',      'X=0.03*k*(Math.sin(t*7.3)+Math.sin(t*3.1));Y=0.03*k*(Math.sin(t*5.7+1)+Math.sin(t*2.3));');

    A.LOOKS = [
        { id: 'clean',   name: 'Clean',      inId: 'fadeUpW',   outId: 'fadeWords',  holdId: '' },
        { id: 'punchy',  name: 'Punchy',     inId: 'punch',     outId: 'fade',       holdId: '' },
        { id: 'bubbly',  name: 'Bubbly',     inId: 'bubble',    outId: 'popOutW',    holdId: 'breathe' },
        { id: 'keynote', name: 'Keynote',    inId: 'keynote',   outId: 'keynote',    holdId: 'push' },
        { id: 'cinema',  name: 'Cinema',     inId: 'cineReveal',outId: 'slowFade',   holdId: 'driftUp' },
        { id: 'neon',    name: 'Neon',       inId: 'flicker',   outId: 'flickerOut', holdId: '' },
        { id: 'glitch',  name: 'Glitch',     inId: 'glitch',    outId: 'glitchOut',  holdId: 'handheld' },
        { id: 'bounce',  name: 'Bouncy',     inId: 'drop',      outId: 'fall',       holdId: '' },
        { id: 'jelly',   name: 'Jelly',      inId: 'jelly',     outId: 'squash',     holdId: '' },
        { id: 'type',    name: 'Typewriter', inId: 'typewriter',outId: 'backspace',  holdId: '' },
        { id: 'decode',  name: 'Decode',     inId: 'decode',    outId: 'decodeOut',  holdId: '' },
        { id: 'blur',    name: 'Dreamy',     inId: 'blurRise',  outId: 'blurUp',     holdId: 'float' }
    ];

    // ---------------------------------------------------------------- lookup (user presets live in A.MINE.in / .out)
    A.MINE = { in: [], out: [] };
    A.list = function (lib) { return lib === 'hold' ? A.HOLD : (lib === 'in' ? A.IN : A.OUT).concat(A.MINE[lib] || []); };
    A.get = function (lib, id) { var l = A.list(lib), i; for (i = 0; i < l.length; i++) if (l[i].id === id) return l[i]; return null; };
    A.lookById = function (id) { for (var i = 0; i < A.LOOKS.length; i++) if (A.LOOKS[i].id === id) return A.LOOKS[i]; return null; };

    // ---------------------------------------------------------------- simple timing (Speed, Flow, Hold strength) + exact override
    A.SPEED = { fast: 0.6, normal: 1, slow: 1.6 };
    A.FLOW = { together: 0, natural: 1, flowing: 2 };
    A.HOLDK = { subtle: 0.5, normal: 1, strong: 1.8 };
    // tm = {speed, flow, exact:{inDur,outDur,inStag,outStag}|null}
    A.timing = function (p, which, tm) {
        if (!p) return { dur: 0, stag: 0 };
        tm = tm || {};
        var ex = tm.exact, sp = A.SPEED[tm.speed] || 1, fl = A.FLOW[tm.flow] != null ? A.FLOW[tm.flow] : 1;
        var dur = (ex && ex[which + 'Dur'] != null) ? ex[which + 'Dur'] : Math.max(0.001, p.dur === 0.001 ? 0.001 : p.dur * sp);
        var stag = (ex && ex[which + 'Stag'] != null) ? ex[which + 'Stag'] : p.stag * fl * sp;
        return { dur: Math.max(0.001, +dur), stag: Math.max(0, +stag) };
    };

    // ---------------------------------------------------------------- the editor: Position X/Y, Scale, Opacity, Blur, Rotation
    A.EDIT = [
        { k: 'x', name: 'Position X', unit: '%', min: -400, max: 400, step: 1, mul: 100, rest: 0 },
        { k: 'y', name: 'Position Y', unit: '%', min: -400, max: 400, step: 1, mul: 100, rest: 0 },
        { k: 's', name: 'Scale', unit: '%', min: 0, max: 400, step: 1, mul: 100, rest: 1 },
        { k: 'o', name: 'Opacity', unit: '%', min: 0, max: 100, step: 1, mul: 100, rest: 1 },
        { k: 'blur', name: 'Blur', unit: '%', min: 0, max: 150, step: 1, mul: 100, rest: 0 },
        { k: 'r', name: 'Rotation', unit: '°', min: -360, max: 360, step: 1, mul: 1, rest: 0 }
    ];
    function restOf(k) { return (k === 's' || k === 'o' || k === 'sx' || k === 'sy') ? 1 : 0; }
    // current editor values of a preset (start state for IN, end state for OUT)
    A.editVals = function (p) {
        var o = {}, i, j;
        for (i = 0; i < A.EDIT.length; i++) {
            var k = A.EDIT[i].k; o[k] = restOf(k);
            for (j = 0; j < p.ch.length; j++) if (p.ch[j].p[k] != null) { o[k] = p.ch[j].p[k]; break; }
        }
        o.unit = p.unit; o.order = p.order;
        return o;
    };
    // a copy of the preset with the edits applied. edits = {x, y, s, o, blur, r, unit, order}
    A.applyEdits = function (p, ed, mode) {
        if (!ed) return p;
        var q = copy(p), k, j, hit, v;
        q.f = p.f;
        for (k in ed) if (ed.hasOwnProperty(k)) {
            v = ed[k];
            if (k === 'unit') { if (A.BASED[v]) q.unit = v; continue; }
            if (k === 'order') { q.order = v; continue; }
            if (!isFinite(v)) continue;
            hit = false;
            for (j = 0; j < q.ch.length; j++) if (q.ch[j].p[k] != null) {
                hit = true;
                if (Math.abs(v - restOf(k)) < 1e-6) delete q.ch[j].p[k]; else q.ch[j].p[k] = v;
                break;
            }
            if (!hit && Math.abs(v - restOf(k)) > 1e-6) {
                if (!q.ch.length) q.ch.push({ p: {}, e: mode === 'out' ? 'inCubic' : 'outCubic' });
                q.ch[0].p[k] = v;
            }
        }
        q.ch = q.ch.filter(function (c) { return Object.keys(c.p).length > 0; });
        q.edited = true;
        return q;
    };

    // ---------------------------------------------------------------- maths shared by preview and expression
    function hash(v) { var x = Math.sin((v + 3.7) * 12.9898) * 43758.5453; return x - Math.floor(x); }
    A.hash = hash;
    var curveCache = {};
    function ptsFn(pts) {
        return function (q) {
            if (q <= pts[0][0]) return pts[0][1];
            for (var i = 1; i < pts.length; i++) if (q <= pts[i][0]) {
                var a = pts[i - 1], b = pts[i], f = (q - a[0]) / Math.max(1e-9, b[0] - a[0]);
                return a[1] + (b[1] - a[1]) * T.easeFn(b[2] || 'linear')(f);
            }
            return pts[pts.length - 1][1];
        };
    }
    // amount of one channel at the unit's progress p (0..1)
    A.chAmount = function (ch, mode, p) {
        var q = ch.span ? cl((p - ch.span[0]) / Math.max(1e-9, ch.span[1] - ch.span[0]), 0, 1) : cl(p, 0, 1);
        if (ch.pts) return ptsFn(ch.pts)(q);
        if (ch.code) { if (!curveCache[ch.code]) curveCache[ch.code] = new Function('p', ch.code); return curveCache[ch.code](q); }
        var E = T.easeFn(ch.e || 'linear');
        return mode === 'in' ? 1 - E(q) : E(q);
    };
    function orderPos(order, i, n) {
        if (order === 'reverse') return n - 1 - i;
        if (order === 'center') return Math.abs(i - (n - 1) / 2) * 2;
        if (order === 'edges') return (n - 1) - Math.abs(i - (n - 1) / 2) * 2;
        if (order === 'random') return hash(i + 11) * (n - 1);
        return i;
    }
    // progress of unit i (0..1). o = {mode, dur, stag, other (duration of the other animation or 0), order}
    A.progress = function (o, i, n, t, len) {
        var D = Math.max(o.dur, 0.001), Oth = Math.max(o.other || 0, 0), L = Math.max(len, 0.001), st = Math.max(o.stag, 0);
        n = Math.max(n, 1);
        if (D + Oth > 0.9 * L) D = D * 0.9 * L / (D + Oth);
        if (n > 1 && (n - 1) * st > L * 0.3) st = L * 0.3 / (n - 1);
        var pos = orderPos(o.order, i, n), p;
        if (o.mode === 'in') p = (t - st * pos) / D;
        else p = (t - (L - D - st * (n - 1)) - st * pos) / D;
        return cl(p, 0, 1);
    };
    function applyCh(st, ch, amt, mx) {
        var p = ch.p, S;
        if (p.x != null) st.x += p.x * amt * mx;
        if (p.y != null) st.y += p.y * amt;
        if (p.r != null) st.r += p.r * amt * mx;
        if (p.rx != null) st.rx += p.rx * amt;
        if (p.ry != null) st.ry += p.ry * amt * mx;
        if (p.skew != null) st.skew += p.skew * amt * mx;
        if (p.blur != null) st.blur += p.blur * amt;
        if (p.track != null) st.track += p.track * amt;
        if (p.off != null) st.off += p.off * amt;
        if (p.s != null || p.sx != null || p.sy != null) {
            S = p.s != null ? p.s : 1;
            st.sx *= 1 + (S * (p.sx != null ? p.sx : 1) - 1) * amt;
            st.sy *= 1 + (S * (p.sy != null ? p.sy : 1) - 1) * amt;
        }
        if (p.o != null) st.o *= 1 + (p.o - 1) * amt;
    }
    // full state of unit i at time t (seconds from the layer start) for an animation set
    // set = {inP, outP, inT:{dur,stag}, outT:{dur,stag}, rtl, mirror}
    A.unitState = function (set, i, n, t, len) {
        var st = { x: 0, y: 0, sx: 1, sy: 1, r: 0, rx: 0, ry: 0, skew: 0, o: 1, blur: 0, track: 0, off: 0 }, mx = (set.rtl && set.mirror !== false) ? -1 : 1;
        function run(P, mode, tm, other) {
            if (!P) return;
            var pr = A.progress({ mode: mode, dur: tm.dur, stag: tm.stag, other: other, order: P.order }, i, n, t, len), j, a;
            for (j = 0; j < P.ch.length; j++) {
                a = A.chAmount(P.ch[j], mode, pr);
                if (P.ch[j].rand) a *= hash(i) * 2 - 1;
                applyCh(st, P.ch[j], cl(a, -1, 1), mx);
            }
        }
        // skipIn / skipOut: the preview shows one phase when In and Out split the text differently (letters vs words)
        if (!set.skipIn) run(set.inP, 'in', set.inT, set.outP ? set.outT.dur : 0);
        if (!set.skipOut) run(set.outP, 'out', set.outT, set.inP ? set.inT.dur : 0);
        st.o = cl(st.o, 0, 1); st.blur = Math.max(0, st.blur);
        return st;
    };
    // whole-layer hold motion: {X, Y (em), S, R}
    var holdCache = {};
    A.holdState = function (h, k, t, len, rtl) {
        if (!h) return { X: 0, Y: 0, S: 1, R: 0 };
        if (!holdCache[h.code]) holdCache[h.code] = new Function('u', 't', 'k', 'var X=0,Y=0,S=1,R=0;' + h.code + 'return {X:X,Y:Y,S:S,R:R};');
        var r = holdCache[h.code](cl(t / Math.max(len, 0.001), 0, 1), t, k);
        if (rtl) r.X = -r.X;
        return r;
    };

    // ---------------------------------------------------------------- After Effects: expressions + animator properties
    function easeFnCode(name) { return 'function e_' + name + '(t){' + (T.EASE_CODE[name] || T.EASE_CODE.linear) + '}'; }
    function curveCode(ch, mode) {
        var lines = [], used = {}, i, a, b;
        if (ch.pts) {
            for (i = 1; i < ch.pts.length; i++) used[ch.pts[i][2] || 'linear'] = 1;
            for (var nm in used) if (used.hasOwnProperty(nm)) lines.push(easeFnCode(nm));
            var c = 'function C(q){if(q<=' + ch.pts[0][0] + ')return ' + ch.pts[0][1] + ';';
            for (i = 1; i < ch.pts.length; i++) {
                a = ch.pts[i - 1]; b = ch.pts[i];
                c += 'if(q<=' + b[0] + ')return ' + a[1] + '+(' + (b[1] - a[1]) + ')*e_' + (b[2] || 'linear') + '((q-' + a[0] + ')/' + Math.max(1e-9, b[0] - a[0]) + ');';
            }
            lines.push(c + 'return ' + ch.pts[ch.pts.length - 1][1] + ';}');
        } else if (ch.code) lines.push('function C(p){' + ch.code + '}');
        else { lines.push(easeFnCode(ch.e || 'linear')); lines.push('function C(q){return ' + (mode === 'in' ? '1-' : '') + 'e_' + (ch.e || 'linear') + '(q);}'); }
        return lines.join('\n');
    }
    // expression for the Amount of the Expression Selector of one channel (ES3: works in both expression engines)
    A.expr = function (ch, mode, order, hasOther, label) {
        var W = mode === 'in' ? 'In' : 'Out', OW = mode === 'in' ? 'Out' : 'In';
        var L = [
            '// Usif Text Flow: ' + String(label || '').replace(/[\r\n]/g, ' ') + '. Change speed with the TF sliders in Effect Controls.',
            'var D=Math.max(effect("TF ' + W + ' Duration")(1),0.001);',
            'var O=' + (hasOther ? 'Math.max(effect("TF ' + OW + ' Duration")(1),0)' : '0') + ';',
            'var st=Math.max(effect("TF ' + W + ' Stagger")(1),0);',
            'var L=Math.max(outPoint-inPoint,0.001), t=time-inPoint, n=Math.max(textTotal,1), i=textIndex-1;',
            'if(D+O>0.9*L)D=D*0.9*L/(D+O);',
            'if(n>1&&(n-1)*st>L*0.3)st=L*0.3/(n-1);',
            'function H(v){var x=Math.sin((v+3.7)*12.9898)*43758.5453;return x-Math.floor(x);}',
            'var pos=i;'
        ];
        if (order === 'reverse') L.push('pos=n-1-i;');
        else if (order === 'center') L.push('pos=Math.abs(i-(n-1)/2)*2;');
        else if (order === 'edges') L.push('pos=(n-1)-Math.abs(i-(n-1)/2)*2;');
        else if (order === 'random') L.push('pos=H(i+11)*(n-1);');
        L.push(mode === 'in' ? 'var p=(t-st*pos)/D;' : 'var p=(t-(L-D-st*(n-1))-st*pos)/D;');
        L.push('p=Math.min(Math.max(p,0),1);');
        if (ch.span) L.push('var q=Math.min(Math.max((p-' + ch.span[0] + ')/' + Math.max(1e-9, ch.span[1] - ch.span[0]) + ',0),1);');
        else L.push('var q=p;');
        L.push(curveCode(ch, mode));
        L.push('var a=C(q);');
        if (ch.rand) L.push('a=a*(H(i)*2-1);');
        L.push('var v=Math.max(-1,Math.min(1,a))*100;');
        L.push('[v,v,v];');
        return L.join('\n');
    };
    // channel values -> AE text animator properties (em values are multiplied by the font size in the host)
    A.hostProps = function (ch) {
        var p = ch.p, out = [], S;
        if (p.x != null || p.y != null) out.push({ m: 'ADBE Text Position 3D', v: [p.x || 0, p.y || 0, 0], em: true, mirror: true });
        if (p.s != null || p.sx != null || p.sy != null) { S = p.s != null ? p.s : 1; out.push({ m: 'ADBE Text Scale 3D', v: [100 * S * (p.sx != null ? p.sx : 1), 100 * S * (p.sy != null ? p.sy : 1), 100] }); }
        if (p.skew != null) out.push({ m: 'ADBE Text Skew', v: p.skew, flip: true });
        if (p.rx != null) out.push({ m: 'ADBE Text Rotation X', v: p.rx, d3: true });
        if (p.ry != null) out.push({ m: 'ADBE Text Rotation Y', v: p.ry, d3: true, flip: true });
        if (p.r != null) out.push({ m: 'ADBE Text Rotation', v: p.r, flip: true });
        if (p.o != null) out.push({ m: 'ADBE Text Opacity', v: p.o * 100 });
        if (p.blur != null) out.push({ m: 'ADBE Text Blur', v: [p.blur, p.blur], em: true });
        if (p.track != null) out.push({ m: 'ADBE Text Tracking Amount', v: p.track });
        if (p.off != null) out.push({ m: 'ADBE Text Character Offset', v: Math.round(p.off) });
        return out;
    };
    // whole-layer hold: transform expressions (position / scale / rotation), __FS__ = font size and __M__ = mirror sign, set by the host
    A.holdExpr = function (h) {
        if (!h) return null;
        var pre = '// TF Hold: ' + h.name + '\nvar k=effect("TF Hold")(1), L=Math.max(outPoint-inPoint,0.001), t=time-inPoint, u=Math.min(Math.max(t/L,0),1), X=0, Y=0, S=1, R=0, FS=__FS__, M=__M__;\n' + h.code + '\n';
        var o = {};
        if (/X=|Y=/.test(h.code)) o.pos = pre + 'var d=[X*FS*M,Y*FS];\nvalue.length>2?add(value,[d[0],d[1],0]):add(value,d);';
        if (/S=/.test(h.code)) o.scale = pre + 'mul(value,S);';
        if (/R=/.test(h.code)) o.rot = pre + 'value+R*M;';
        return o;
    };
    // what tf_apply / tf_createCaptions receive
    // set = {inP, outP, holdP, inT, outT, holdK, mirror}
    A.payload = function (set) {
        var anims = [], need3D = false;
        function one(P, mode, other) {
            if (!P) return;
            P.ch.forEach(function (ch, j) {
                var props = A.hostProps(ch);
                props.forEach(function (x) { if (x.d3) need3D = true; });
                anims.push({ name: 'TF ' + (mode === 'in' ? 'In' : 'Out') + ' ' + (j + 1) + ' ' + P.name, based: A.BASED[P.unit] || 1,
                    props: props, expr: A.expr(ch, mode, P.order, other, P.name + ' (' + mode + ')') });
            });
        }
        one(set.inP, 'in', !!set.outP); one(set.outP, 'out', !!set.inP);
        return {
            sliders: { inDur: set.inT ? set.inT.dur : 0.5, outDur: set.outT ? set.outT.dur : 0.5, inStag: set.inT ? set.inT.stag : 0, outStag: set.outT ? set.outT.stag : 0, hold: set.holdK != null ? set.holdK : 1 },
            anims: anims, hold: A.holdExpr(set.holdP), threeD: need3D, mirror: set.mirror !== false,
            label: [set.inP ? set.inP.name : '', set.outP ? set.outP.name : '', set.holdP ? set.holdP.name : ''].filter(Boolean).join(' + ')
        };
    };

    if (typeof module !== 'undefined' && module.exports) module.exports = A;
    root.TFA = A;
})(typeof window !== 'undefined' ? window : globalThis);
