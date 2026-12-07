"""Structural checks on the built .amxd files (no Max needed).
    python3 ableton/tests/test_amxd.py
"""
import json
import os
import struct
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
import build  # noqa: E402


def read_amxd(data):
    assert data[:4] == b'ampf', 'magic'
    kind = data[8:12]
    meta = struct.unpack_from('<I', data, 20)[0]
    assert data[24:28] == b'ptch'
    n = struct.unpack_from('<I', data, 28)[0]
    payload = data[32:32 + n]
    assert len(payload) == n
    files = {}
    if payload[:4] == b'mx@c':
        assert meta == 7
        foot = struct.unpack('>Q', payload[8:16])[0]
        assert payload[foot:foot + 4] == b'dlst'
        size = struct.unpack('>I', payload[foot + 4:foot + 8])[0]
        pos = foot + 8
        while pos < foot + size:
            assert payload[pos:pos + 4] == b'dire'
            esz = struct.unpack('>I', payload[pos + 4:pos + 8])[0]
            fields, fp, info = payload[pos + 8:pos + esz], 0, {}
            while fp < len(fields):
                tag = fields[fp:fp + 4].decode()
                fsz = struct.unpack('>I', fields[fp + 4:fp + 8])[0]
                info[tag] = fields[fp + 8:fp + fsz]
                fp += fsz
            name = info['fnam'].split(b'\x00')[0].decode()
            off = struct.unpack('>I', info['of32'])[0]
            sz = struct.unpack('>I', info['sz32'])[0]
            files[name] = payload[off:off + sz]
            pos += esz
        device = [v for k, v in files.items() if k.endswith('.amxd')][0]
    else:
        assert meta == 0
        device = payload
    assert device.endswith(b'\x00')
    return kind, json.loads(device[:-1].decode('utf-8')), files


def check_patcher(p, where):
    ids = {}
    for b in p['boxes']:
        box = b['box']
        assert box['id'] not in ids, where + ': duplicate id ' + box['id']
        ids[box['id']] = box
        if 'patcher' in box:
            check_patcher(box['patcher'], where + '/' + box.get('text', box['id']))
    for ln in p['lines']:
        s, d = ln['patchline']['source'], ln['patchline']['destination']
        assert s[0] in ids and d[0] in ids, where + ': dangling line %r' % ln
        assert s[1] < ids[s[0]]['numoutlets'], where + ': bad outlet %r' % ln
        assert d[1] < max(1, ids[d[0]]['numinlets']), where + ': bad inlet %r' % ln
    return ids


def main():
    build.main()
    dist = os.path.join(os.path.dirname(HERE), 'dist')
    kind, dev, files = read_amxd(open(os.path.join(dist, 'PatchMind Rack.amxd'), 'rb').read())
    assert kind == b'iiii'
    ids = check_patcher(dev['patcher'], 'rack')
    assert build.UI_JS in files and b'set_buffers' in files[build.UI_JS]
    gen = [b for b in ids.values() if b.get('text') == 'gen~'][0]
    code = [b['box']['code'] for b in gen['patcher']['boxes'] if b['box']['maxclass'] == 'codebox'][0]
    import re as _re
    assert '_m_voic' in code and not _re.search(r'@[A-Z]+@', code)
    # gen~ codegen breaks on user functions calling functions: the shipped code has none
    assert not _re.search(r'^(?!if\b|for\b)[A-Za-z_]\w*\s*\([^)]*\)\s*\{', code, _re.M), 'user function left in gen code'
    names = {b['box'].get('varname') for b in dev['patcher']['boxes']}
    for i in range(1, 9):
        assert 'macro%d' % i in names
    pnames = [b['saved_attribute_attributes']['valueof']['parameter_longname'] for b in ids.values()
              if 'saved_attribute_attributes' in b]
    assert len(pnames) == len(set(pnames)), 'duplicate parameter names'
    kind, dev2, _ = read_amxd(open(os.path.join(dist, 'PatchMind MIDI Send.amxd'), 'rb').read())
    assert kind == b'mmmm'
    check_patcher(dev2['patcher'], 'send')
    kind, dev3, _ = read_amxd(open(os.path.join(dist, 'PatchMind Audio Send.amxd'), 'rb').read())
    assert kind == b'aaaa'
    check_patcher(dev3['patcher'], 'audio send')
    # the jsui must stay ES5 for the classic jsui engine
    js = files[build.UI_JS].decode()
    import re
    for pat, why in [(r'(?<![\w$])let\s', 'let'), (r'(?<![\w$])const\s', 'const'), (r'=>', 'arrow'), (r'`', 'template')]:
        assert not re.search(pat, js), 'jsui uses ' + why
    for snip in ('mgraphics.init()', 'mgraphics.relative_coords = 0', 'mgraphics.autofill = 0', 'function paint()'):
        assert snip in js, snip
    print('amxd ok: rack %d boxes, %d params; send ok' % (len(ids), len(pnames)))


if __name__ == '__main__':
    main()
