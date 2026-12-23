// Writes engine/proc/exp2tab.h: the 2^(i/4096) table of src/parts.js, as V8's Math.pow makes it.
// V8 and the C library round about 400 of these entries differently, so the plugin reads this table
// instead of calling std::pow, and sounds the same on every system. Run: node vst/tools/make_exp2tab.js
const fs = require('fs'), path = require('path');
const b = Buffer.alloc(8), rows = [];
for (let i = 0; i < 4097; i++) { b.writeDoubleLE(Math.pow(2, i / 4096)); rows.push('0x' + b.readBigUInt64LE().toString(16).padStart(16, '0') + 'ull'); }
let s = '// Made by vst/tools/make_exp2tab.js: Math.pow(2, i / 4096) for i = 0..4096, as bit patterns.\n#pragma once\n#include <cstdint>\nstatic const uint64_t kExp2Tab[4097] = {\n';
for (let i = 0; i < rows.length; i += 4) s += '  ' + rows.slice(i, i + 4).join(', ') + ',\n';
fs.writeFileSync(path.join(__dirname, '../engine/proc/exp2tab.h'), s + '};\n');
