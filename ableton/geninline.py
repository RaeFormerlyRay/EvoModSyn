"""Flatten GenExpr: inline every user function at build time.

Max's gen~ code generator fails with "gen2.dsp.Model:1455: assertion failed"
when user functions call other user functions, and when a local name first
created inside a block is used elsewhere. So rack.genexpr keeps its readable
functions, and this pass expands every call into straight-line code with
uniquely renamed locals. All locals are then declared once, at top level,
before any block. The output defines no functions at all.

Restrictions, checked with errors: a function returns once, as its last
statement; it never assigns to a parameter; and user calls never appear in
'else if' or 'for' headers.
"""
import re

IDENT = re.compile(r'[A-Za-z_]\w*')
NUMBER = re.compile(r'^-?\d+(\.\d+)?$')


def strip_comments(code):
    code = re.sub(r'/\*.*?\*/', ' ', code, flags=re.S)
    return re.sub(r'//[^\n]*', '', code)


def match_close(text, i, open_ch, close_ch):
    """i is at open_ch; return index of the matching close_ch."""
    depth = 0
    for j in range(i, len(text)):
        if text[j] == open_ch:
            depth += 1
        elif text[j] == close_ch:
            depth -= 1
            if depth == 0:
                return j
    raise ValueError('unbalanced %s at %d' % (open_ch, i))


def skip_ws(text, i):
    while i < len(text) and text[i].isspace():
        i += 1
    return i


def parse_block(text):
    """List of statements: ('simple', str) | ('return', expr) |
    ('if', [(cond, stmts), ...], else_stmts or None) | ('for', header, stmts)"""
    out = []
    i = skip_ws(text, 0)
    n = len(text)
    while i < n:
        m = IDENT.match(text, i)
        word = m.group(0) if m else ''
        if word == 'if':
            branches = []
            els = None
            j = skip_ws(text, m.end())
            k = match_close(text, j, '(', ')')
            cond = text[j + 1:k]
            j = skip_ws(text, k + 1)
            b = match_close(text, j, '{', '}')
            branches.append((cond.strip(), parse_block(text[j + 1:b])))
            i = skip_ws(text, b + 1)
            while text.startswith('else', i) and IDENT.match(text, i).group(0) == 'else':
                j = skip_ws(text, i + 4)
                if text.startswith('if', j) and IDENT.match(text, j).group(0) == 'if':
                    j = skip_ws(text, j + 2)
                    k = match_close(text, j, '(', ')')
                    cond = text[j + 1:k]
                    j = skip_ws(text, k + 1)
                    b = match_close(text, j, '{', '}')
                    branches.append((cond.strip(), parse_block(text[j + 1:b])))
                    i = skip_ws(text, b + 1)
                else:
                    b = match_close(text, j, '{', '}')
                    els = parse_block(text[j + 1:b])
                    i = skip_ws(text, b + 1)
                    break
            out.append(('if', branches, els))
        elif word == 'for':
            j = skip_ws(text, m.end())
            k = match_close(text, j, '(', ')')
            header = text[j + 1:k]
            j = skip_ws(text, k + 1)
            b = match_close(text, j, '{', '}')
            out.append(('for', header.strip(), parse_block(text[j + 1:b])))
            i = skip_ws(text, b + 1)
        elif word == 'return':
            k = text.index(';', i)
            out.append(('return', text[m.end():k].strip()))
            i = skip_ws(text, k + 1)
        else:
            depth = 0
            k = i
            while k < n:
                c = text[k]
                if c == '(':
                    depth += 1
                elif c == ')':
                    depth -= 1
                elif c == ';' and depth == 0:
                    break
                k += 1
            stmt = text[i:k].strip()
            if stmt:
                out.append(('simple', stmt))
            i = skip_ws(text, k + 1)
    return out


def split_top(code):
    """(decls, funcs{name: (params, stmts)}, main_stmts)"""
    decls, funcs = [], {}
    i = skip_ws(code, 0)
    main = ''
    while i < len(code):
        m = re.compile(r'(Buffer|Data|History|Param)\s+[^;]*;').match(code, i)
        if m:
            decls.append(m.group(0))
            i = skip_ws(code, m.end())
            continue
        m = re.compile(r'([A-Za-z_]\w*)\s*\(([^)]*)\)\s*\{').match(code, i)
        if m and m.group(1) not in ('if', 'for', 'while'):
            b = match_close(code, m.end() - 1, '{', '}')
            params = [p.strip() for p in m.group(2).split(',') if p.strip()]
            funcs[m.group(1)] = (params, parse_block(code[m.end():b]))
            i = skip_ws(code, b + 1)
            continue
        main = code[i:]
        break
    # declarations may also sit between functions and main
    stmts = parse_block(main)
    rest = []
    for s in stmts:
        if s[0] == 'simple' and re.match(r'(Buffer|Data|History|Param)\s', s[1]):
            decls.append(s[1] + ';')
        else:
            rest.append(s)
    return decls, funcs, rest


def rename(text, mapping):
    return IDENT.sub(lambda m: mapping.get(m.group(0), m.group(0)), text)


def assigned_names(stmts, acc):
    for s in stmts:
        if s[0] == 'simple':
            for m in re.finditer(r'(?:^|[^\w.])([A-Za-z_]\w*)\s*(?:\+=|-=|\*=|/=|=)(?!=)', s[1]):
                acc.add(m.group(1))
        elif s[0] == 'if':
            for _c, b in s[1]:
                assigned_names(b, acc)
            if s[2]:
                assigned_names(s[2], acc)
        elif s[0] == 'for':
            for m in re.finditer(r'(?:^|[^\w.])([A-Za-z_]\w*)\s*(?:\+=|-=|\*=|/=|=)(?!=)', s[1]):
                acc.add(m.group(1))
            assigned_names(s[2], acc)
    return acc


def rename_stmts(stmts, mp):
    out = []
    for s in stmts:
        if s[0] == 'simple':
            out.append(('simple', rename(s[1], mp)))
        elif s[0] == 'return':
            out.append(('return', rename(s[1], mp)))
        elif s[0] == 'if':
            out.append(('if', [(rename(c, mp), rename_stmts(b, mp)) for c, b in s[1]],
                        rename_stmts(s[2], mp) if s[2] else None))
        else:
            out.append(('for', rename(s[1], mp), rename_stmts(s[2], mp)))
    return out


class Inliner:
    def __init__(self, funcs):
        self.funcs = funcs
        self.n = 0
        self.call_re = re.compile(r'\b(' + '|'.join(sorted(funcs, key=len, reverse=True)) + r')\s*\(') if funcs else None

    def has_call(self, text):
        return bool(self.call_re and self.call_re.search(text))

    def split_args(self, s):
        args, depth, cur = [], 0, ''
        for c in s:
            if c == ',' and depth == 0:
                args.append(cur.strip())
                cur = ''
                continue
            if c == '(':
                depth += 1
            elif c == ')':
                depth -= 1
            cur += c
        if cur.strip():
            args.append(cur.strip())
        return args

    def expand_expr(self, text):
        """Return (prelude statements, text without user calls)."""
        pre = []
        while self.has_call(text):
            # innermost call: one whose arguments hold no user call
            for m in self.call_re.finditer(text):
                op = m.end() - 1
                cl = match_close(text, op, '(', ')')
                inner = text[op + 1:cl]
                if not self.has_call(inner):
                    break
            name = m.group(1)
            stmts, res = self.inline_call(name, self.split_args(inner))
            pre += stmts
            text = text[:m.start()] + res + text[cl + 1:]
        return pre, text

    def inline_call(self, name, args):
        params, body = self.funcs[name]
        if len(args) != len(params):
            raise ValueError('%s: %d args, expected %d' % (name, len(args), len(params)))
        self.n += 1
        tag = '_%s%d' % (name[:6], self.n)
        pre = []
        mp = {}
        # a function that is only 'return expr;' becomes that expression in place
        # (fewer lines and locals for gen~ to compile). A parameter used more than
        # once gets a temporary unless its argument is a plain name or number.
        if len(body) == 1 and body[0][0] == 'return' and not self.has_call(body[0][1]):
            expr = body[0][1]
            uses = {}
            for mm in IDENT.finditer(expr):
                uses[mm.group(0)] = uses.get(mm.group(0), 0) + 1
            for p, a in zip(params, args):
                if IDENT.fullmatch(a) or NUMBER.match(a):
                    mp[p] = a
                elif uses.get(p, 0) <= 1 and 'noise' not in a:
                    mp[p] = '(' + a + ')'
                else:
                    t = p + tag
                    pre.append(('simple', '%s = %s' % (t, a)))
                    mp[p] = t
            return pre, '(' + rename(expr, mp) + ')'
        for p, a in zip(params, args):
            if IDENT.fullmatch(a) or NUMBER.match(a):
                mp[p] = a
            else:
                t = p + tag
                pre.append(('simple', '%s = %s' % (t, a)))
                mp[p] = t
        local = assigned_names(body, set())
        for p in params:
            if p in local:
                raise ValueError('%s assigns to its parameter %s' % (name, p))
        for v in local:
            mp[v] = v + tag
        ret = 'r' + tag
        if not body or body[-1][0] != 'return':
            raise ValueError('%s must end with a return' % name)
        if any(s[0] == 'return' for s in body[:-1]) or self._nested_return(body[:-1]):
            raise ValueError('%s may only return at its end' % name)
        rb = rename_stmts(body[:-1], mp)
        pre += self.expand_stmts(rb)
        p2, e = self.expand_expr(rename(body[-1][1], mp))
        pre += p2
        pre.append(('simple', '%s = %s' % (ret, e)))
        return pre, ret

    def _nested_return(self, stmts):
        for s in stmts:
            if s[0] == 'return':
                return True
            if s[0] == 'if':
                if any(self._nested_return(b) for _c, b in s[1]) or (s[2] and self._nested_return(s[2])):
                    return True
            if s[0] == 'for' and self._nested_return(s[2]):
                return True
        return False

    def expand_stmts(self, stmts):
        out = []
        for s in stmts:
            if s[0] == 'simple':
                pre, t = self.expand_expr(s[1])
                out += pre
                out.append(('simple', t))
            elif s[0] == 'if':
                branches = []
                for bi, (c, b) in enumerate(s[1]):
                    pre, c2 = self.expand_expr(c)
                    if pre and bi > 0:
                        raise ValueError('user call in else-if condition: ' + c)
                    out += pre
                    branches.append((c2, self.expand_stmts(b)))
                out.append(('if', branches, self.expand_stmts(s[2]) if s[2] else None))
            elif s[0] == 'for':
                if self.has_call(s[1]):
                    raise ValueError('user call in for header: ' + s[1])
                out.append(('for', s[1], self.expand_stmts(s[2])))
            else:
                raise ValueError('return outside a function')
        return out


def emit(stmts, ind=0):
    t = '\t' * ind
    lines = []
    for s in stmts:
        if s[0] == 'simple':
            lines.append(t + s[1] + ';')
        elif s[0] == 'if':
            for bi, (c, b) in enumerate(s[1]):
                lines.append(t + ('if' if bi == 0 else '} else if') + ' (' + c + ') {')
                lines += emit(b, ind + 1)
            if s[2]:
                lines.append(t + '} else {')
                lines += emit(s[2], ind + 1)
            lines.append(t + '}')
        elif s[0] == 'for':
            lines.append(t + 'for (' + s[1] + ') {')
            lines += emit(s[2], ind + 1)
            lines.append(t + '}')
    return lines


def flatten(code):
    decls, funcs, main = split_top(strip_comments(code))
    inl = Inliner(funcs)
    body = inl.expand_stmts(main)
    globals_ = set()
    for d in decls:
        m = re.match(r'(?:Buffer|Data|History|Param)\s+(\w+)', d)
        globals_.add(m.group(1))
    names = sorted(n for n in assigned_names(body, set())
                   if n not in globals_ and not re.fullmatch(r'out\d+', n))
    head = ['// PatchMind Rack DSP, flattened by ableton/geninline.py from dsp/rack.genexpr.',
            '// Edit the source, not this file.']
    lines = head + decls + [''] + ['%s = 0;' % n for n in names] + [''] + emit(body)
    return '\n'.join(lines) + '\n'
