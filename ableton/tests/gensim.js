// A small GenExpr-to-JavaScript translator, so the rack's gen~ code can be run
// and tested in Node without Max. It covers the subset rack.genexpr uses:
// Buffer / Data / History declarations, functions defined as name(args) { },
// if / else / for, peek / poke and the gen operators listed in BUILTINS.
'use strict';

const BUILTINS = `
var samplerate = __sr;

function fract(x) { return x - Math.floor(x); }
function clamp(x, lo, hi) { return x < lo ? lo : (x > hi ? hi : x); }
function tanh(x) { return Math.tanh(x); }
function isnan(x) { return Number.isNaN(x) ? 1 : 0; }
function tan(x) { return Math.tan(x); }
function sin(x) { return Math.sin(x); }
function cos(x) { return Math.cos(x); }
function exp(x) { return Math.exp(x); }
function log(x) { return Math.log(x); }
function log10(x) { return Math.log10(x); }
function pow(a, b) { return Math.pow(a, b); }
function sqrt(x) { return Math.sqrt(x); }
function abs(x) { return Math.abs(x); }
function floor(x) { return Math.floor(x); }
function min(a, b) { return Math.min(a, b); }
function max(a, b) { return Math.max(a, b); }
function mstosamps(ms) { return ms * samplerate / 1000; }
var __seed = 22222;
function noise() { __seed = (__seed * 1103515245 + 12345) % 2147483648; return __seed / 1073741824 - 1; }
function dim(d) { return d.n; }
function channels(d) { return d.ch.length; }
function peek(d, i, ch) {
  i = Math.floor(i); ch = ch | 0;
  if (!(i >= 0 && i < d.n) || ch >= d.ch.length) return 0;
  return d.ch[ch][i];
}
function poke(d, v, i, ch) {
  i = Math.floor(i); ch = ch | 0;
  if (!(i >= 0 && i < d.n) || ch >= d.ch.length) return 0;
  d.ch[ch][i] = +v;
  return 0;
}
`;

function stripComments(code) {
  return code.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, '');
}

function splitTop(code) {
  // returns {decls:[], funcs:[{name,args,body}], main:string}
  const decls = [], funcs = [];
  let main = '';
  let seenDecl = false;
  let i = 0;
  const n = code.length;
  while (i < n) {
    // skip whitespace
    const ws = /\s*/y; ws.lastIndex = i; ws.exec(code); i = ws.lastIndex;
    if (i >= n) break;
    const rest = code.slice(i);
    let m;
    if ((m = /^(Buffer|Data|History|Param)\s+[^;]*;/.exec(rest))) {
      decls.push(m[0]); i += m[0].length; seenDecl = true; continue;
    }
    if ((m = /^([A-Za-z_]\w*)\s*\(([^)]*)\)\s*\{/.exec(rest)) && !/^(if|for|while)$/.test(m[1])) {
      let depth = 1, j = i + m[0].length;
      while (j < n && depth > 0) { if (code[j] === '{') depth++; else if (code[j] === '}') depth--; j++; }
      // Max's gen compiler: "function definitions must precede all statements"
      if (seenDecl || main.trim()) throw new Error('gen~: function ' + m[1] + ' defined after a declaration or statement');
      funcs.push({ name: m[1], args: m[2].split(',').map(s => s.trim()).filter(Boolean), body: code.slice(i + m[0].length, j - 1) });
      i = j; continue;
    }
    // a top-level statement or block: read to ; at depth 0 or a closing } at depth 0
    let depth = 0, j = i;
    while (j < n) {
      const ch = code[j];
      if (ch === '{') depth++;
      else if (ch === '}') { depth--; if (depth === 0) { j++; break; } }
      else if (ch === ';' && depth === 0) { j++; break; }
      j++;
    }
    // swallow a following else-chain
    for (;;) {
      const em = /^\s*else\b/.exec(code.slice(j));
      if (!em) break;
      let k = j + em[0].length, d2 = 0;
      while (k < n) {
        const ch = code[k];
        if (ch === '{') d2++;
        else if (ch === '}') { d2--; if (d2 === 0) { k++; break; } }
        else if (ch === ';' && d2 === 0) { k++; break; }
        k++;
      }
      j = k;
    }
    main += code.slice(i, j) + '\n';
    i = j;
  }
  return { decls, funcs, main };
}

function assigned(body) {
  const out = new Set();
  const re = /(^|[^\w.])([A-Za-z_]\w*)\s*(\+=|-=|\*=|\/=|=)(?!=)/g;
  let m;
  while ((m = re.exec(body))) out.add(m[2]);
  return out;
}

function translate(code) {
  const src = stripComments(code);
  const { decls, funcs, main } = splitTop(src);
  const globals = new Set();
  let js = BUILTINS;
  const declInfo = [];
  for (const d of decls) {
    let m;
    if ((m = /^Buffer\s+(\w+)/.exec(d))) { globals.add(m[1]); declInfo.push({ kind: 'Buffer', name: m[1] }); js += `var ${m[1]} = __buffers[${JSON.stringify(m[1])}] || (__buffers[${JSON.stringify(m[1])}] = {n: 1, ch: [new Float64Array(1)]});\n`; }
    else if ((m = /^Data\s+(\w+)\s*\(\s*(\d+)\s*(?:,\s*(\d+))?\s*\)/.exec(d))) {
      globals.add(m[1]);
      const ch = m[3] ? +m[3] : 1;
      js += `var ${m[1]} = {n:${m[2]}, ch:[${Array.from({ length: ch }, () => `new Float64Array(${m[2]})`).join(',')}]};\n`;
    } else if ((m = /^History\s+(\w+)\s*\(([^)]*)\)/.exec(d))) { globals.add(m[1]); js += `var ${m[1]} = ${m[2] || 0};\n`; }
    else throw new Error('unsupported declaration: ' + d);
  }
  const names = new Set(funcs.map(f => f.name));
  for (const f of funcs) {
    const loc = [...assigned(f.body)].filter(v => !f.args.includes(v) && !globals.has(v) && !names.has(v));
    js += `function ${f.name}(${f.args.join(', ')}) {\n${loc.length ? 'var ' + loc.join(', ') + ';\n' : ''}${f.body}\n}\n`;
  }
  const mloc = [...assigned(main)].filter(v => !globals.has(v) && !/^out\d+$/.test(v));
  js += `function __main(in1, in2, in3, in4, in5, in6, in7, in8, in9) {\nvar out1 = 0, out2 = 0;\n${mloc.length ? 'var ' + mloc.join(', ') + ';\n' : ''}${main}\nreturn [out1, out2];\n}\n`;
  js += 'return { main: __main, data: { ' + [...globals].map(g => `${g}: ${g}`).join(', ') + ' } };\n';
  return js;
}

function compile(code, opts) {
  const sr = (opts && opts.sr) || 48000;
  const buffers = {};
  for (const [name, size] of Object.entries((opts && opts.buffers) || {})) {
    // a size, or {n, ch: [Float64Array, ...]} for a loaded file
    buffers[name] = typeof size === 'number' ? { n: size, ch: [new Float64Array(size)] } : size;
  }
  const js = translate(code);
  // eslint-disable-next-line no-new-func
  const f = new Function('__sr', '__buffers', js);
  const k = f(sr, buffers);
  k.buffers = buffers;
  k.sr = sr;
  k.js = js;
  return k;
}

module.exports = { compile, translate, splitTop };
