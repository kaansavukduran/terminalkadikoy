// jq: a part of the jq 1.7 language (the filters that lessons and everyday work use).
// Output format, colors and error texts follow real jq 1.7.1 on Ubuntu 24.04.
// Here also: as bindings, reduce, foreach, path functions (path, paths, del, getpath, setpath, walk).
// Not here: functions defined with def, full regular expressions (test and splits use JavaScript
// regular expressions), modules, --args/--jsonargs, and number literals keep no extra digits (1.0 prints 1).
// macOS 15 and later ship /usr/bin/jq ("jq-1.7.1-apple"): that version text is from documentation.
import { simOsOf } from '../unsim';
import { def, type Ctx } from '../shell';
import { readInput } from '../util';

type J = null | boolean | number | string | J[] | { [k: string]: J };

export class JqError extends Error {}
class CompileError extends Error {
  /** where the bad token starts in the filter (jq puts that many spaces under the filter) */
  at = 0;
}

const typeOf = (v: J): string => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v === 'object' ? 'object' : typeof v === 'string' ? 'string' : typeof v === 'number' ? 'number' : 'boolean');
const desc = (v: J) => {
  let s = JSON.stringify(v);
  if (s.length > 11) s = s.slice(0, 10) + '...';
  return `${typeOf(v)} (${s})`;
};
const truthy = (v: J) => v !== null && v !== false;

/** jq's order: null < false < true < numbers < strings < arrays < objects */
function cmp(a: J, b: J): number {
  const rank = (v: J) => (v === null ? 0 : v === false ? 1 : v === true ? 2 : typeof v === 'number' ? 3 : typeof v === 'string' ? 4 : Array.isArray(v) ? 5 : 6);
  const ra = rank(a), rb = rank(b);
  if (ra !== rb) return ra - rb;
  if (typeof a === 'number') return a - (b as number);
  if (typeof a === 'string') return a < (b as string) ? -1 : a > (b as string) ? 1 : 0;
  if (Array.isArray(a)) {
    const bb = b as J[];
    for (let i = 0; i < Math.min(a.length, bb.length); i++) {
      const c = cmp(a[i], bb[i]);
      if (c) return c;
    }
    return a.length - bb.length;
  }
  if (a && typeof a === 'object') {
    const bo = b as Record<string, J>;
    const ka = Object.keys(a).sort(), kb = Object.keys(bo).sort();
    const c = cmp(ka, kb);
    if (c) return c;
    for (const k of ka) {
      const d = cmp((a as Record<string, J>)[k], bo[k]);
      if (d) return d;
    }
  }
  return 0;
}

// ---------------------------------------------------------------- lexer
type Tok = { at?: number } & ({ t: 'num'; v: number } | { t: 'str'; parts: (string | Node)[] } | { t: 'id'; v: string } | { t: 'var'; v: string } | { t: 'fmt'; v: string } | { t: 'op'; v: string });
const OPS = ['|=', '+=', '-=', '*=', '/=', '//', '==', '!=', '<=', '>=', '..', '|', ',', '+', '-', '*', '/', '%', '<', '>', '=', '.', '[', ']', '(', ')', '{', '}', ':', ';', '?'];

function lex(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const start = i;
    const c = src[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (c === '#') {
      while (i < src.length && src[i] !== '\n') i++;
      continue;
    }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1] ?? ''))) {
      const m = /^[0-9]*\.?[0-9]*(?:[eE][+-]?[0-9]+)?/.exec(src.slice(i))!;
      out.push({ at: start, t: 'num', v: Number(m[0]) });
      i += m[0].length;
      continue;
    }
    if (c === '"') {
      const parts: (string | Node)[] = [];
      let cur = '';
      i++;
      for (;;) {
        if (i >= src.length) throw new CompileError('unterminated string');
        const ch = src[i];
        if (ch === '"') {
          i++;
          break;
        }
        if (ch === '\\') {
          const n = src[i + 1];
          if (n === '(') {
            // \( ... ) : an expression inside the string
            let depth = 1, j = i + 2;
            while (j < src.length && depth) {
              if (src[j] === '(') depth++;
              else if (src[j] === ')') depth--;
              else if (src[j] === '"') {
                j++;
                while (j < src.length && src[j] !== '"') j += src[j] === '\\' ? 2 : 1;
              }
              j++;
            }
            if (cur) parts.push(cur);
            cur = '';
            parts.push(parse(src.slice(i + 2, j - 1)));
            i = j;
            continue;
          }
          const map: Record<string, string> = { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', '"': '"', '\\': '\\', '/': '/' };
          if (n === 'u') {
            cur += String.fromCharCode(parseInt(src.slice(i + 2, i + 6), 16));
            i += 6;
            continue;
          }
          cur += map[n] ?? n;
          i += 2;
          continue;
        }
        cur += ch;
        i++;
      }
      if (cur || !parts.length) parts.push(cur);
      out.push({ at: start, t: 'str', parts });
      continue;
    }
    if (c === '$' || c === '@' || /[A-Za-z_]/.test(c)) {
      const m = /^[$@]?[A-Za-z_][A-Za-z0-9_]*/.exec(src.slice(i));
      if (!m) throw new CompileError(`syntax error, unexpected INVALID_CHARACTER`);
      const w = m[0];
      out.push(w[0] === '$' ? { at: start, t: 'var', v: w.slice(1) } : w[0] === '@' ? { at: start, t: 'fmt', v: w.slice(1) } : { at: start, t: 'id', v: w });
      i += w.length;
      continue;
    }
    const op = OPS.find((o) => src.startsWith(o, i));
    if (!op) throw new CompileError('syntax error, unexpected INVALID_CHARACTER');
    out.push({ at: start, t: 'op', v: op });
    i += op.length;
  }
  return out;
}

// ---------------------------------------------------------------- parser
type Node =
  | { k: 'id' }
  | { k: 'rec' }
  | { k: 'lit'; v: J }
  | { k: 'str'; parts: (string | Node)[]; fmt?: string }
  | { k: 'field'; of: Node; name: Node; opt: boolean }
  | { k: 'index'; of: Node; idx: Node; opt: boolean }
  | { k: 'slice'; of: Node; from: Node | null; to: Node | null; opt: boolean }
  | { k: 'iter'; of: Node; opt: boolean }
  | { k: 'try'; body: Node }
  | { k: 'pipe'; a: Node; b: Node }
  | { k: 'comma'; a: Node; b: Node }
  | { k: 'bin'; op: string; a: Node; b: Node }
  | { k: 'neg'; a: Node }
  | { k: 'arr'; body: Node | null }
  | { k: 'obj'; fields: [Node, Node | null][] }
  | { k: 'call'; name: string; args: Node[] }
  | { k: 'var'; name: string }
  | { k: 'fmt'; name: string }
  | { k: 'if'; conds: [Node, Node][]; els: Node | null }
  | { k: 'upd'; op: string; path: Node; v: Node }
  | { k: 'as'; src: Node; name: string; body: Node }
  | { k: 'reduce'; src: Node; name: string; init: Node; upd: Node }
  | { k: 'foreach'; src: Node; name: string; init: Node; upd: Node; ext: Node | null };

function parse(src: string): Node {
  const toks = lex(src);
  let p = 0;
  const peek = () => toks[p];
  const isOp = (v: string) => toks[p]?.t === 'op' && (toks[p] as { v: string }).v === v;
  const isId = (v: string) => toks[p]?.t === 'id' && (toks[p] as { v: string }).v === v;
  const fail = (msg: string, at: number): never => {
    const e = new CompileError(msg);
    e.at = at;
    throw e;
  };
  const unexpected = (): never => {
    const t = toks[p];
    if (!t) return fail('syntax error, unexpected end of file', Math.max(0, src.length - 1));
    const show = t.t === 'op' ? `'${t.v}'` : t.t === 'id' ? `IDENT` : t.t === 'num' ? 'LITERAL' : 'QQSTRING_START';
    return fail(`syntax error, unexpected ${show}`, t.at ?? 0);
  };
  const expect = (v: string) => {
    if (!isOp(v)) unexpected();
    p++;
  };

  function bindName(): string {
    p++;
    const t = peek();
    if (t?.t !== 'var') unexpected();
    p++;
    return (t as { v: string }).v;
  }
  function pipe(): Node {
    const a = comma();
    if (isId('as')) {
      const name = bindName();
      expect('|');
      return { k: 'as', src: a, name, body: pipe() };
    }
    if (isOp('|')) {
      p++;
      return { k: 'pipe', a, b: pipe() };
    }
    return a;
  }
  function comma(): Node {
    let a = alt();
    while (isOp(',')) {
      p++;
      a = { k: 'comma', a, b: alt() };
    }
    return a;
  }
  function alt(): Node {
    const a = upd();
    if (isOp('//')) {
      p++;
      return { k: 'bin', op: '//', a, b: alt() };
    }
    return a;
  }
  function upd(): Node {
    const a = or();
    for (const op of ['|=', '+=', '-=', '*=', '/=', '=']) {
      if (isOp(op)) {
        p++;
        return { k: 'upd', op, path: a, v: or() };
      }
    }
    return a;
  }
  function or(): Node {
    let a = and();
    while (isId('or')) {
      p++;
      a = { k: 'bin', op: 'or', a, b: and() };
    }
    return a;
  }
  function and(): Node {
    let a = cmpx();
    while (isId('and')) {
      p++;
      a = { k: 'bin', op: 'and', a, b: cmpx() };
    }
    return a;
  }
  function cmpx(): Node {
    const a = add();
    for (const op of ['==', '!=', '<=', '>=', '<', '>']) {
      if (isOp(op)) {
        p++;
        return { k: 'bin', op, a, b: add() };
      }
    }
    return a;
  }
  function add(): Node {
    let a = mul();
    while (isOp('+') || isOp('-')) {
      const op = (toks[p++] as { v: string }).v;
      a = { k: 'bin', op, a, b: mul() };
    }
    return a;
  }
  function mul(): Node {
    let a = unary();
    while (isOp('*') || isOp('/') || isOp('%')) {
      const op = (toks[p++] as { v: string }).v;
      a = { k: 'bin', op, a, b: unary() };
    }
    return a;
  }
  // an object value: no ',' (it separates the fields); a | needs parentheses
  function objVal(): Node {
    return alt();
  }
  function unary(): Node {
    if (isOp('-')) {
      p++;
      return { k: 'neg', a: unary() };
    }
    return postfix(primary());
  }
  function postfix(n: Node): Node {
    for (;;) {
      if (isOp('.') && ((toks[p + 1]?.t === 'id' && toks[p + 1].at === (toks[p].at ?? 0) + 1) || toks[p + 1]?.t === 'str')) {
        p++;
        const t = toks[p++];
        const name: Node = t.t === 'id' ? { k: 'lit', v: t.v } : { k: 'str', parts: (t as { parts: (string | Node)[] }).parts };
        n = { k: 'field', of: n, name, opt: false };
      } else if (isOp('.') && toks[p + 1]?.t === 'op' && (toks[p + 1] as { v: string }).v === '[') {
        p++;
      } else if (isOp('[')) {
        p++;
        if (isOp(']')) {
          p++;
          n = { k: 'iter', of: n, opt: false };
        } else if (isOp(':')) {
          p++;
          const to = pipe();
          expect(']');
          n = { k: 'slice', of: n, from: null, to, opt: false };
        } else {
          const idx = pipe();
          if (isOp(':')) {
            p++;
            const to = isOp(']') ? null : pipe();
            expect(']');
            n = { k: 'slice', of: n, from: idx, to, opt: false };
          } else {
            expect(']');
            n = { k: 'index', of: n, idx, opt: false };
          }
        }
      } else if (isOp('?')) {
        p++;
        n = { k: 'try', body: n };
      } else return n;
    }
  }
  function primary(): Node {
    const t = peek();
    if (!t) return unexpected();
    if (t.t === 'num') {
      p++;
      return { k: 'lit', v: t.v };
    }
    if (t.t === 'str') {
      p++;
      return { k: 'str', parts: t.parts };
    }
    if (t.t === 'var') {
      p++;
      return { k: 'var', name: t.v };
    }
    if (t.t === 'fmt') {
      p++;
      if (peek()?.t === 'str') {
        const s = toks[p++] as { parts: (string | Node)[] };
        return { k: 'str', parts: s.parts, fmt: t.v };
      }
      return { k: 'fmt', name: t.v };
    }
    if (t.t === 'op') {
      if (t.v === '.') {
        p++;
        // ."key" and .key are fields of the input
        // .key is one token in jq: no space after the dot
        if (peek()?.t === 'id' && peek().at === (t.at ?? 0) + 1) {
          const name = (toks[p++] as { v: string }).v;
          return { k: 'field', of: { k: 'id' }, name: { k: 'lit', v: name }, opt: false };
        }
        if (peek()?.t === 'str') {
          const s = toks[p++] as { parts: (string | Node)[] };
          return { k: 'field', of: { k: 'id' }, name: { k: 'str', parts: s.parts }, opt: false };
        }
        return { k: 'id' };
      }
      if (t.v === '..') {
        p++;
        return { k: 'rec' };
      }
      if (t.v === '(') {
        p++;
        const e = pipe();
        expect(')');
        return e;
      }
      if (t.v === '[') {
        p++;
        if (isOp(']')) {
          p++;
          return { k: 'arr', body: null };
        }
        const e = pipe();
        expect(']');
        return { k: 'arr', body: e };
      }
      if (t.v === '{') {
        p++;
        const fields: [Node, Node | null][] = [];
        while (!isOp('}')) {
          const kt = peek();
          let key: Node;
          if (kt?.t === 'id') {
            p++;
            key = { k: 'lit', v: kt.v };
          } else if (kt?.t === 'str') {
            p++;
            key = { k: 'str', parts: kt.parts };
          } else if (kt?.t === 'var') {
            p++;
            fields.push([{ k: 'lit', v: kt.v }, { k: 'var', name: kt.v }]);
            if (isOp(',')) p++;
            continue;
          } else if (isOp('(')) {
            p++;
            key = pipe();
            expect(')');
          } else return unexpected();
          let val: Node | null = null;
          if (isOp(':')) {
            p++;
            val = objVal();
          }
          fields.push([key, val]);
          if (isOp(',')) p++;
          else if (!isOp('}')) unexpected();
        }
        p++;
        return { k: 'obj', fields };
      }
      return unexpected();
    }
    // identifiers: keywords and functions
    p++;
    if (t.v === 'true' || t.v === 'false') return { k: 'lit', v: t.v === 'true' };
    if (t.v === 'null') return { k: 'lit', v: null };
    if (t.v === 'reduce' || t.v === 'foreach') {
      const src = postfix(primary());
      if (!isId('as')) unexpected();
      const name = bindName();
      expect('(');
      const init = pipe();
      expect(';');
      const upd = pipe();
      let ext: Node | null = null;
      if (t.v === 'foreach' && isOp(';')) {
        p++;
        ext = pipe();
      }
      expect(')');
      return t.v === 'reduce' ? { k: 'reduce', src, name, init, upd } : { k: 'foreach', src, name, init, upd, ext };
    }
    if (t.v === 'if') {
      const conds: [Node, Node][] = [];
      const c = pipe();
      if (!isId('then')) unexpected();
      p++;
      conds.push([c, pipe()]);
      let els: Node | null = null;
      for (;;) {
        if (isId('elif')) {
          p++;
          const c2 = pipe();
          if (!isId('then')) unexpected();
          p++;
          conds.push([c2, pipe()]);
        } else if (isId('else')) {
          p++;
          els = pipe();
        } else break;
      }
      if (!isId('end')) unexpected();
      p++;
      return { k: 'if', conds, els };
    }
    const args: Node[] = [];
    if (isOp('(')) {
      p++;
      args.push(pipe());
      while (isOp(';')) {
        p++;
        args.push(pipe());
      }
      expect(')');
    }
    if (!(t.v in FNS) || !FNS[t.v].includes(args.length)) fail(`${t.v}/${args.length} is not defined`, t.at ?? 0);
    return { k: 'call', name: t.v, args };
  }

  const n = pipe();
  if (p < toks.length) {
    try {
      unexpected();
    } catch (e) {
      fail((e as Error).message + ', expecting end of file', (e as CompileError).at);
    }
  }
  return n;
}

/** the functions this jq knows, with their numbers of arguments */
const FNS: Record<string, number[]> = {
  empty: [0], not: [0], length: [0], keys: [0], keys_unsorted: [0], values: [0], has: [1], in: [1],
  map: [1], map_values: [1], select: [1], sort: [0], sort_by: [1], group_by: [1], unique: [0], unique_by: [1], min: [0], max: [0],
  min_by: [1], max_by: [1], add: [0], any: [0, 1], all: [0, 1], reverse: [0], tostring: [0], tonumber: [0], type: [0],
  to_entries: [0], from_entries: [0], with_entries: [1], join: [1], split: [1], ascii_downcase: [0], ascii_upcase: [0],
  startswith: [1], endswith: [1], ltrimstr: [1], rtrimstr: [1], first: [0, 1], last: [0, 1], range: [1, 2], floor: [0],
  ceil: [0], round: [0], sqrt: [0], abs: [0], tojson: [0], fromjson: [0], contains: [1], inside: [1], flatten: [0, 1],
  limit: [2], error: [0, 1], isempty: [1], indices: [1], index: [1], rindex: [1],
  test: [1], splits: [1], recurse: [0, 1], arrays: [0], objects: [0], strings: [0],
  numbers: [0], booleans: [0], nulls: [0], iterables: [0], scalars: [0], del: [1], paths: [0, 1],
  path: [1], getpath: [1], setpath: [2], delpaths: [1], walk: [1], tostream: [0],   trim: [0], ltrim: [0], rtrim: [0],
};

// ---------------------------------------------------------------- evaluator
type Env = Record<string, J>;

function index(v: J, k: J): J {
  if (v === null) {
    if (typeof k === 'string' || typeof k === 'number' || k === null) return null;
  }
  if (typeof k === 'string') {
    if (v && typeof v === 'object' && !Array.isArray(v)) return k in v ? v[k] : null;
    throw new JqError(`Cannot index ${typeOf(v)} with string ${JSON.stringify(k)}`);
  }
  if (typeof k === 'number') {
    if (Array.isArray(v)) {
      const i = Math.floor(k < 0 ? v.length + k : k);
      return i >= 0 && i < v.length ? v[i] : null;
    }
    throw new JqError(`Cannot index ${typeOf(v)} with number`);
  }
  throw new JqError(`Cannot index ${typeOf(v)} with ${typeOf(k)}`);
}

function addv(a: J, b: J): J {
  if (a === null) return b;
  if (b === null) return a;
  if (typeof a === 'number' && typeof b === 'number') return a + b;
  if (typeof a === 'string' && typeof b === 'string') return a + b;
  if (Array.isArray(a) && Array.isArray(b)) return [...a, ...b];
  if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) return { ...a, ...b };
  throw new JqError(`${desc(a)} and ${desc(b)} cannot be added`);
}

function arith(op: string, a: J, b: J): J {
  if (op === '+') return addv(a, b);
  if (op === '-') {
    if (typeof a === 'number' && typeof b === 'number') return a - b;
    if (Array.isArray(a) && Array.isArray(b)) return a.filter((x) => !b.some((y) => cmp(x, y) === 0));
    throw new JqError(`${desc(a)} and ${desc(b)} cannot be subtracted`);
  }
  if (op === '*') {
    if (typeof a === 'number' && typeof b === 'number') return a * b;
    if (typeof a === 'string' && typeof b === 'number') return b <= 0 ? null : a.repeat(Math.ceil(b));
    if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) return deepMerge(a, b);
    throw new JqError(`${desc(a)} and ${desc(b)} cannot be multiplied`);
  }
  if (op === '/') {
    if (typeof a === 'number' && typeof b === 'number') {
      if (b === 0) throw new JqError(`${desc(a)} and ${desc(b)} cannot be divided because the divisor is zero`);
      return a / b;
    }
    if (typeof a === 'string' && typeof b === 'string') return a.split(b);
    throw new JqError(`${desc(a)} and ${desc(b)} cannot be divided`);
  }
  if (typeof a === 'number' && typeof b === 'number') {
    if (Math.trunc(b) === 0) throw new JqError(`${desc(a)} and ${desc(b)} cannot be divided because the divisor is zero`);
    return Math.trunc(a) % Math.trunc(b);
  }
  throw new JqError(`${desc(a)} and ${desc(b)} cannot be divided`);
}

function deepMerge(a: Record<string, J>, b: Record<string, J>): Record<string, J> {
  const out: Record<string, J> = { ...a };
  for (const [k, v] of Object.entries(b)) {
    const o = out[k];
    out[k] = o && v && typeof o === 'object' && typeof v === 'object' && !Array.isArray(o) && !Array.isArray(v) ? deepMerge(o, v) : v;
  }
  return out;
}

function iterate(v: J): J[] {
  if (Array.isArray(v)) return v;
  if (v && typeof v === 'object') return Object.values(v);
  throw new JqError(`Cannot iterate over ${desc(v)}`);
}

function lengthOf(v: J): number {
  if (v === null) return 0;
  if (typeof v === 'boolean') throw new JqError(`${desc(v)} has no length`);
  if (typeof v === 'number') return Math.abs(v);
  if (typeof v === 'string') return [...v].length;
  return Array.isArray(v) ? v.length : Object.keys(v).length;
}

function keysOf(v: J, sorted = true): J[] {
  if (Array.isArray(v)) return v.map((_, i) => i);
  if (v && typeof v === 'object') return sorted ? Object.keys(v).sort() : Object.keys(v);
  throw new JqError(`${desc(v)} has no keys`);
}

function str(v: J): string {
  return typeof v === 'string' ? v : dump(v, false, 0, false);
}

function fmt(name: string, v: J): string {
  switch (name) {
    case 'text':
      return str(v);
    case 'json':
      return dump(v, false, 0, false);
    case 'csv':
    case 'tsv': {
      if (!Array.isArray(v)) throw new JqError(`${desc(v)} cannot be ${name}-formatted, only an array can be`);
      return v
        .map((x) => {
          if (typeof x === 'number') return String(x);
          if (typeof x === 'boolean') return String(x);
          if (x === null) return '';
          if (typeof x === 'string') return name === 'csv' ? `"${x.replace(/"/g, '""')}"` : x.replace(/\\/g, '\\\\').replace(/\t/g, '\\t').replace(/\n/g, '\\n').replace(/\r/g, '\\r');
          throw new JqError(`${desc(x)} is not valid in a csv row`);
        })
        .join(name === 'csv' ? ',' : '\t');
    }
    case 'html':
      return str(v).replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&#39;', '"': '&quot;' })[c]!);
    case 'uri':
      return [...new TextEncoder().encode(str(v))].map((b) => (/[A-Za-z0-9\-_.~]/.test(String.fromCharCode(b)) ? String.fromCharCode(b) : '%' + b.toString(16).toUpperCase().padStart(2, '0'))).join('');
    case 'sh':
      return (Array.isArray(v) ? v : [v]).map((x) => (typeof x === 'string' ? `'${x.replace(/'/g, "'\\''")}'` : str(x))).join(' ');
    case 'base64':
      return btoa(String.fromCharCode(...new TextEncoder().encode(str(v))));
    case 'base64d':
      return new TextDecoder().decode(Uint8Array.from(atob(str(v)), (c) => c.charCodeAt(0)));
  }
  throw new CompileError(`${name} is not a valid format`);
}

function run(n: Node, v: J, env: Env): J[] {
  switch (n.k) {
    case 'id':
      return [v];
    case 'rec': {
      const out: J[] = [];
      const walk = (x: J) => {
        out.push(x);
        if (x && typeof x === 'object') for (const c of iterate(x)) walk(c);
      };
      walk(v);
      return out;
    }
    case 'lit':
      return [n.v];
    case 'str': {
      let outs = [''];
      for (const part of n.parts) {
        if (typeof part === 'string') outs = outs.map((o) => o + part);
        else {
          const next: string[] = [];
          for (const o of outs) for (const r of run(part, v, env)) next.push(o + (n.fmt ? fmt(n.fmt, r) : str(r)));
          outs = next;
        }
      }
      return outs;
    }
    case 'fmt':
      return [fmt(n.name, v)];
    case 'var':
      if (!(n.name in env)) throw new CompileError(`$${n.name} is not defined`);
      return [env[n.name]];
    case 'field':
    case 'index': {
      const out: J[] = [];
      const keys = n.k === 'field' ? run(n.name, v, env) : run(n.idx, v, env);
      for (const o of run(n.of, v, env)) for (const k of keys) out.push(index(o, k));
      return out;
    }
    case 'slice': {
      const out: J[] = [];
      for (const o of run(n.of, v, env)) {
        if (o === null) {
          out.push(null);
          continue;
        }
        if (typeof o !== 'string' && !Array.isArray(o)) throw new JqError(`Cannot index ${typeOf(o)} with object`);
        const len = typeof o === 'string' ? [...o].length : o.length;
        const at = (x: J, d: number) => {
          if (x === null) return d;
          const i = Math.floor(x as number);
          return Math.max(0, Math.min(len, i < 0 ? len + i : i));
        };
        for (const a of n.from ? run(n.from, v, env) : [null])
          for (const b of n.to ? run(n.to, v, env) : [null]) {
            const s = at(a, 0), e = at(b, len);
            out.push(typeof o === 'string' ? [...o].slice(s, Math.max(s, e)).join('') : o.slice(s, Math.max(s, e)));
          }
      }
      return out;
    }
    case 'iter': {
      const out: J[] = [];
      for (const o of run(n.of, v, env)) out.push(...iterate(o));
      return out;
    }
    case 'try': {
      try {
        return run(n.body, v, env);
      } catch (e) {
        if (e instanceof JqError) return [];
        throw e;
      }
    }
    case 'pipe': {
      const out: J[] = [];
      for (const x of run(n.a, v, env)) out.push(...run(n.b, x, env));
      return out;
    }
    case 'comma':
      return [...run(n.a, v, env), ...run(n.b, v, env)];
    case 'neg':
      return run(n.a, v, env).map((x) => {
        if (typeof x !== 'number') throw new JqError(`${desc(x)} cannot be negated`);
        return -x;
      });
    case 'bin': {
      if (n.op === '//') {
        let left: J[] = [];
        try {
          left = run(n.a, v, env).filter(truthy);
        } catch (e) {
          if (!(e instanceof JqError)) throw e;
        }
        return left.length ? left : run(n.b, v, env);
      }
      if (n.op === 'and' || n.op === 'or') {
        const out: J[] = [];
        for (const a of run(n.a, v, env)) {
          if (n.op === 'and' && !truthy(a)) out.push(false);
          else if (n.op === 'or' && truthy(a)) out.push(true);
          else for (const b of run(n.b, v, env)) out.push(truthy(b));
        }
        return out;
      }
      const out: J[] = [];
      const bs = run(n.b, v, env);
      for (const b of bs)
        for (const a of run(n.a, v, env)) {
          if (n.op === '==') out.push(cmp(a, b) === 0);
          else if (n.op === '!=') out.push(cmp(a, b) !== 0);
          else if (n.op === '<') out.push(cmp(a, b) < 0);
          else if (n.op === '<=') out.push(cmp(a, b) <= 0);
          else if (n.op === '>') out.push(cmp(a, b) > 0);
          else if (n.op === '>=') out.push(cmp(a, b) >= 0);
          else out.push(arith(n.op, a, b));
        }
      return out;
    }
    case 'arr':
      return [n.body ? run(n.body, v, env) : []];
    case 'obj': {
      let outs: Record<string, J>[] = [{}];
      for (const [kn, vn] of n.fields) {
        const next: Record<string, J>[] = [];
        for (const o of outs)
          for (const k of run(kn, v, env)) {
            if (typeof k !== 'string') throw new JqError(`Object keys must be strings`);
            for (const val of vn ? run(vn, v, env) : [index(v, k)]) next.push({ ...o, [k]: val });
          }
        outs = next;
      }
      return outs;
    }
    case 'if': {
      const go = (i: number): J[] => {
        if (i >= n.conds.length) return n.els ? run(n.els, v, env) : [v];
        const out: J[] = [];
        for (const c of run(n.conds[i][0], v, env)) out.push(...(truthy(c) ? run(n.conds[i][1], v, env) : go(i + 1)));
        return out;
      };
      return go(0);
    }
    case 'upd':
      return update(n, v, env);
    case 'call':
      return call(n.name, n.args, v, env);
    case 'as': {
      const out: J[] = [];
      for (const x of run(n.src, v, env)) out.push(...run(n.body, v, { ...env, [n.name]: x }));
      return out;
    }
    case 'reduce': {
      const out: J[] = [];
      for (const init of run(n.init, v, env)) {
        let acc: J = init;
        for (const x of run(n.src, v, env)) {
          const r = run(n.upd, acc, { ...env, [n.name]: x });
          acc = r.length ? r[r.length - 1] : null;
        }
        out.push(acc);
      }
      return out;
    }
    case 'foreach': {
      const out: J[] = [];
      for (const init of run(n.init, v, env)) {
        let acc: J = init;
        for (const x of run(n.src, v, env)) {
          const e2 = { ...env, [n.name]: x };
          for (const r of run(n.upd, acc, e2)) {
            acc = r;
            out.push(...(n.ext ? run(n.ext, r, e2) : [r]));
          }
        }
      }
      return out;
    }
  }
}

/** every path in a value, parents before children (jq: paths, ..) */
function allPaths(v: J, pre: J[] = []): J[][] {
  const out: J[][] = [];
  if (v && typeof v === 'object')
    for (const k of keysOf(v, false)) {
      const c = Array.isArray(v) ? v[k as number] : (v as Record<string, J>)[k as string];
      out.push([...pre, k], ...allPaths(c, [...pre, k]));
    }
  return out;
}

function delPaths(v: J, ps: J[][]): J {
  // delete the longest paths first, and array indexes from the end, so the other paths stay valid
  const sorted = [...ps].sort((a, b) => cmp(b, a));
  let out = v;
  for (const p of sorted) out = delAt(out, p);
  return out;
}

function delAt(v: J, p: J[]): J {
  if (!p.length) return null;
  if (v === null) return null;
  const [k, ...rest] = p;
  if (Array.isArray(v)) {
    if (typeof k !== 'number') throw new JqError(`Cannot delete field at object index of array`);
    const i = k < 0 ? v.length + k : k;
    if (i < 0 || i >= v.length) return v;
    const a = [...v];
    if (rest.length) a[i] = delAt(a[i], rest);
    else a.splice(i, 1);
    return a;
  }
  if (typeof v === 'object') {
    if (typeof k !== 'string') throw new JqError(`Cannot delete field at index of object`);
    if (!(k in v)) return v;
    const o = { ...v };
    if (rest.length) o[k] = delAt(o[k], rest);
    else delete o[k];
    return o;
  }
  throw new JqError(`Cannot delete field at ${typeof k === 'string' ? 'object' : 'array'} index of ${typeOf(v)}`);
}

/** a path is a chain of .field, .[index] and .[] from the input */
function paths(n: Node, v: J, env: Env): J[][] {
  switch (n.k) {
    case 'id':
      return [[]];
    case 'field':
    case 'index': {
      const out: J[][] = [];
      const keys = n.k === 'field' ? run(n.name, v, env) : run(n.idx, v, env);
      for (const p of paths(n.of, v, env)) for (const k of keys) out.push([...p, k]);
      return out;
    }
    case 'iter': {
      const out: J[][] = [];
      for (const p of paths(n.of, v, env)) {
        const at = getAt(v, p);
        for (const k of keysOf(at === null ? [] : at, false)) out.push([...p, k]);
      }
      return out;
    }
    case 'pipe': {
      const out: J[][] = [];
      for (const p of paths(n.a, v, env)) for (const q of paths(n.b, getAt(v, p), env)) out.push([...p, ...q]);
      return out;
    }
    case 'rec':
      return [[], ...allPaths(v)];
    case 'comma':
      return [...paths(n.a, v, env), ...paths(n.b, v, env)];
    case 'try': {
      try {
        return paths(n.body, v, env);
      } catch (e) {
        if (e instanceof JqError) return [];
        throw e;
      }
    }
    case 'if': {
      const go = (i: number): J[][] => {
        if (i >= n.conds.length) return n.els ? paths(n.els, v, env) : [[]];
        const out: J[][] = [];
        for (const c of run(n.conds[i][0], v, env)) out.push(...(truthy(c) ? paths(n.conds[i][1], v, env) : go(i + 1)));
        return out;
      };
      return go(0);
    }
    case 'call':
      if (n.name === 'empty') return [];
      if (n.name === 'recurse' && !n.args.length) return [[], ...allPaths(v)];
      if (n.name === 'getpath') return run(n.args[0], v, env) as J[][];
      if (n.name === 'paths' && !n.args.length) return allPaths(v);
      if (n.name === 'select') {
        return run(n.args[0], v, env).some(truthy) ? [[]] : [];
      }
  }
  throw new JqError(`Invalid path expression with result ${desc(run(n, v, env)[0] ?? null)}`);
}

function getAt(v: J, p: J[]): J {
  return p.reduce<J>((o, k) => index(o, k), v);
}

function setAt(v: J, p: J[], x: J): J {
  if (!p.length) return x;
  const [k, ...rest] = p;
  if (typeof k === 'number') {
    const a = Array.isArray(v) ? [...v] : v === null ? [] : null;
    if (!a) throw new JqError(`Cannot index ${typeOf(v)} with number`);
    a[k] = setAt(a[k] ?? null, rest, x);
    for (let i = 0; i < a.length; i++) if (a[i] === undefined) a[i] = null;
    return a;
  }
  const o = v && typeof v === 'object' && !Array.isArray(v) ? { ...v } : v === null ? {} : null;
  if (!o) throw new JqError(`Cannot index ${typeOf(v)} with string ${JSON.stringify(k)}`);
  o[k as string] = setAt(o[k as string] ?? null, rest, x);
  return o;
}

function update(n: Extract<Node, { k: 'upd' }>, v: J, env: Env): J[] {
  const ps = paths(n.path, v, env);
  if (n.op === '|=') {
    let out = v;
    for (const p of ps) out = setAt(out, p, run(n.v, getAt(out, p), env)[0] ?? null);
    return [out];
  }
  const outs: J[] = [];
  for (const rhs of run(n.v, v, env)) {
    let out = v;
    for (const p of ps) out = setAt(out, p, n.op === '=' ? rhs : arith(n.op[0], getAt(out, p), rhs));
    outs.push(out);
  }
  return outs;
}

function one(n: Node, v: J, env: Env): J[] {
  return run(n, v, env);
}

function call(name: string, args: Node[], v: J, env: Env): J[] {
  const a0 = args[0];
  const sortedBy = (arr: J[], f: Node) => arr.map((x) => [run(f, x, env), x] as [J[], J]).sort((p, q) => cmp(p[0], q[0]));
  const arr = (): J[] => {
    if (!Array.isArray(v)) throw new JqError(`Cannot iterate over ${desc(v)}`);
    return v;
  };
  const string = (what: string): string => {
    if (typeof v !== 'string') throw new JqError(`${desc(v)} cannot be ${what}`);
    return v;
  };
  switch (name) {
    case 'empty':
      return [];
    case 'not':
      return [!truthy(v)];
    case 'length':
      return [lengthOf(v)];
    case 'keys':
    case 'keys_unsorted':
      return [keysOf(v, name === 'keys')];
    case 'values':
      return truthy(v) || v === false ? (v === null ? [] : [v]) : [];
    case 'has':
      return one(a0, v, env).map((k) => {
        if (Array.isArray(v) && typeof k === 'number') return k >= 0 && k < v.length;
        if (v && typeof v === 'object' && !Array.isArray(v) && typeof k === 'string') return k in v;
        throw new JqError(`Cannot check whether ${typeOf(v)} has a ${typeOf(k)} key`);
      });
    case 'in':
      return one(a0, v, env).map((o) => call('has', [{ k: 'lit', v }], o, env)[0]);
    case 'map':
      return [iterate(v).flatMap((x) => run(a0, x, env))];
    case 'map_values': {
      if (Array.isArray(v)) return [v.map((x) => run(a0, x, env)[0]).filter((x) => x !== undefined)];
      const o: Record<string, J> = {};
      for (const [k, x] of Object.entries(v as Record<string, J>)) {
        const r = run(a0, x, env);
        if (r.length) o[k] = r[0];
      }
      return [o];
    }
    case 'select':
      return run(a0, v, env).filter(truthy).map(() => v);
    case 'sort':
      return [[...arr()].sort(cmp)];
    case 'sort_by':
      return [sortedBy(arr(), a0).map((p) => p[1])];
    case 'group_by': {
      const groups: J[][] = [];
      let last: J[] | null = null;
      for (const [k, x] of sortedBy(arr(), a0)) {
        if (last && cmp(last, k) === 0) groups[groups.length - 1].push(x);
        else groups.push([x]);
        last = k;
      }
      return [groups];
    }
    case 'unique':
      return [[...arr()].sort(cmp).filter((x, i, s) => i === 0 || cmp(s[i - 1], x) !== 0)];
    case 'unique_by': {
      const out: J[] = [];
      let last: J[] | null = null;
      for (const [k, x] of sortedBy(arr(), a0)) {
        if (!last || cmp(last, k) !== 0) out.push(x);
        last = k;
      }
      return [out];
    }
    case 'min':
    case 'max': {
      const s = [...arr()].sort(cmp);
      return [s.length ? (name === 'min' ? s[0] : s[s.length - 1]) : null];
    }
    case 'min_by':
    case 'max_by': {
      const s = sortedBy(arr(), a0);
      return [s.length ? (name === 'min_by' ? s[0][1] : s[s.length - 1][1]) : null];
    }
    case 'add':
      return [iterate(v).reduce<J>((acc, x) => addv(acc, x), null)];
    case 'any':
    case 'all': {
      const items = iterate(v).map((x) => (a0 ? run(a0, x, env).some(truthy) : truthy(x)));
      return [name === 'any' ? items.some(Boolean) : items.every(Boolean)];
    }
    case 'reverse':
      return [v === null ? [] : typeof v === 'string' ? [...v].reverse().join('') : [...arr()].reverse()];
    case 'tostring':
      return [str(v)];
    case 'tonumber': {
      if (typeof v === 'number') return [v];
      const s = string('parsed as a number');
      if (!/^\s*-?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?\s*$/.test(s)) throw new JqError(`Cannot parse '${s}' as JSON`);
      return [Number(s)];
    }
    case 'type':
      return [typeOf(v)];
    case 'to_entries':
      return [Object.entries(v as Record<string, J>).map(([key, value]) => ({ key, value }))];
    case 'from_entries': {
      const o: Record<string, J> = {};
      for (const e of iterate(v)) {
        const r = e as Record<string, J>;
        const k = r.key ?? r.k ?? r.name ?? r.Name ?? r.Key ?? r.K;
        o[typeof k === 'string' ? k : str(k ?? null)] = 'value' in r ? r.value : 'v' in r ? r.v : (r.Value ?? null);
      }
      return [o];
    }
    case 'with_entries':
      return call('from_entries', [], call('map', [a0], call('to_entries', [], v, env)[0], env)[0], env);
    case 'join':
      return one(a0, v, env).map((sep) => iterate(v).map((x) => (x === null ? '' : typeof x === 'object' ? (() => { throw new JqError(`Cannot join with ${typeOf(x)}`); })() : str(x))).join(str(sep)));
    case 'split':
      return one(a0, v, env).map((sep) => string('split').split(str(sep)));
    case 'ascii_downcase':
      return [string('lowercased').replace(/[A-Z]/g, (c) => c.toLowerCase())];
    case 'ascii_upcase':
      return [string('uppercased').replace(/[a-z]/g, (c) => c.toUpperCase())];
    case 'startswith':
    case 'endswith':
      return one(a0, v, env).map((s) => {
        if (typeof v !== 'string' || typeof s !== 'string') throw new JqError(`${name}() requires string inputs`);
        return name === 'startswith' ? v.startsWith(s) : v.endsWith(s);
      });
    case 'ltrimstr':
    case 'rtrimstr':
      return one(a0, v, env).map((s) => (typeof v === 'string' && typeof s === 'string' ? (name === 'ltrimstr' ? (v.startsWith(s) ? v.slice(s.length) : v) : v.endsWith(s) && s ? v.slice(0, -s.length) : v) : v));
    case 'trim':
    case 'ltrim':
    case 'rtrim': {
      const s = string('trimmed');
      return [name === 'trim' ? s.trim() : name === 'ltrim' ? s.trimStart() : s.trimEnd()];
    }
    case 'first':
      return a0 ? run(a0, v, env).slice(0, 1) : [index(v, 0)];
    case 'last':
      return a0 ? run(a0, v, env).slice(-1) : [index(v, -1)];
    case 'range': {
      const out: J[] = [];
      const [from, to] = args.length === 1 ? [0, run(a0, v, env)[0] as number] : [run(a0, v, env)[0] as number, run(args[1], v, env)[0] as number];
      for (let i = from; i < to; i++) out.push(i);
      return out;
    }
    case 'floor':
    case 'ceil':
    case 'round':
    case 'sqrt':
    case 'abs': {
      if (typeof v !== 'number') throw new JqError(`${desc(v)} number required`);
      return [name === 'abs' ? Math.abs(v) : (Math as unknown as Record<string, (x: number) => number>)[name](v)];
    }
    case 'tojson':
      return [dump(v, false, 0, false)];
    case 'fromjson': {
      const r = parseJson(string('parsed'));
      if (r.error) throw new JqError(`${r.error} (while parsing '${v}')`);
      return r.values;
    }
    case 'contains':
      return one(a0, v, env).map((b) => contains(v, b));
    case 'inside':
      return one(a0, v, env).map((b) => contains(b, v));
    case 'flatten': {
      const depth = a0 ? (run(a0, v, env)[0] as number) : 1e9;
      const flat = (x: J[], d: number): J[] => x.flatMap((y) => (Array.isArray(y) && d > 0 ? flat(y, d - 1) : [y]));
      return [flat(arr(), depth)];
    }
    case 'limit': {
      const n = run(a0, v, env)[0] as number;
      return n > 0 ? run(args[1], v, env).slice(0, n) : [];
    }
    case 'isempty':
      return [run(a0, v, env).length === 0];
    case 'error':
      throw new JqError(a0 ? str(run(a0, v, env)[0] ?? null) : str(v));
    case 'indices':
    case 'index':
    case 'rindex':
      return one(a0, v, env).map((s) => {
        const all: number[] = [];
        if (typeof v === 'string' && typeof s === 'string' && s) for (let i = v.indexOf(s); i >= 0; i = v.indexOf(s, i + 1)) all.push(i);
        else if (Array.isArray(v)) v.forEach((x, i) => cmp(x, s) === 0 && all.push(i));
        return name === 'indices' ? all : all.length ? (name === 'index' ? all[0] : all[all.length - 1]) : null;
      });
    case 'test':
      return one(a0, v, env).map((re) => new RegExp(str(re)).test(string('matched, as it is not a string')));
    case 'splits':
      return one(a0, v, env).flatMap((re) => string('split').split(new RegExp(str(re))));
    case 'del':
      return [delPaths(v, paths(a0, v, env))];
    case 'delpaths':
      return one(a0, v, env).map((ps) => delPaths(v, ps as J[][]));
    case 'path':
      return paths(a0, v, env);
    case 'paths':
      return allPaths(v).filter((pp) => !a0 || run(a0, getAt(v, pp), env).some(truthy));
    case 'getpath':
      return one(a0, v, env).map((pp) => {
        try {
          return getAt(v, pp as J[]);
        } catch {
          return null;
        }
      });
    case 'setpath': {
      const out: J[] = [];
      for (const x of run(args[1], v, env)) for (const pp of one(a0, v, env)) out.push(setAt(v, pp as J[], x));
      return out;
    }
    case 'walk': {
      const w = (x: J): J[] => {
        let y: J = x;
        if (Array.isArray(x)) y = x.flatMap((e) => w(e).slice(0, 1));
        else if (x && typeof x === 'object') y = Object.fromEntries(Object.entries(x).map(([k, e]) => [k, w(e)[0] ?? null]));
        return run(a0, y, env);
      };
      return w(v);
    }
    case 'tostream': {
      const out: J[] = [];
      const go = (x: J, pre: J[]) => {
        const ks = x && typeof x === 'object' ? keysOf(x, false) : [];
        if (!ks.length) {
          out.push([pre, x]);
          return;
        }
        for (const k of ks) go(Array.isArray(x) ? x[k as number] : (x as Record<string, J>)[k as string], [...pre, k]);
        out.push([[...pre, ks[ks.length - 1]]]);
      };
      go(v, []);
      return out;
    }
    case 'recurse': {
      if (!a0) return run({ k: 'rec' }, v, env);
      const out: J[] = [];
      const walk = (x: J) => {
        out.push(x);
        for (const y of run(a0, x, env)) walk(y);
      };
      walk(v);
      return out;
    }
    case 'arrays':
    case 'objects':
    case 'strings':
    case 'numbers':
    case 'booleans':
    case 'nulls': {
      const want = { arrays: 'array', objects: 'object', strings: 'string', numbers: 'number', booleans: 'boolean', nulls: 'null' }[name];
      return typeOf(v) === want ? [v] : [];
    }
    case 'iterables':
      return v && typeof v === 'object' ? [v] : [];
    case 'scalars':
      return v && typeof v === 'object' ? [] : [v];
  }
  throw new CompileError(`${name}/${args.length} is not defined`);
}

function contains(a: J, b: J): boolean {
  if (typeof a === 'string' && typeof b === 'string') return a.includes(b);
  if (Array.isArray(a) && Array.isArray(b)) return b.every((y) => a.some((x) => contains(x, y)));
  if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) return Object.entries(b).every(([k, y]) => k in a && contains(a[k], y));
  if (typeOf(a) !== typeOf(b)) throw new JqError(`${desc(a)} and ${desc(b)} cannot have their containment checked`);
  return cmp(a, b) === 0;
}

// ---------------------------------------------------------------- JSON input
/** values of a JSON text (several values may follow each other); the end of each value
 *  is kept for jq's "(at <stdin>:N)" line number */
export function parseJson(text: string): { values: J[]; ends: number[]; error?: string } {
  const values: J[] = [];
  const ends: number[] = [];
  let i = 0;
  const pos = (at: number) => {
    const before = text.slice(0, at);
    const line = before.split('\n').length;
    return `at line ${line}, column ${at - (before.lastIndexOf('\n') + 1)}`;
  };
  class Bad extends Error {}
  const fail = (msg: string, at: number): never => {
    throw new Bad(`${msg} ${pos(at)}`);
  };
  const ws = () => {
    while (i < text.length && /\s/.test(text[i])) i++;
  };
  // a bare word ends at a delimiter; jq reads the delimiter before it reports the word
  const wordEnd = () => {
    let j = i;
    while (j < text.length && !/[\s,:[\]{}"]/.test(text[j])) j++;
    return Math.min(text.length, j + 1);
  };
  const value = (): J => {
    ws();
    if (i >= text.length) fail('Unfinished JSON term at EOF', text.length);
    const c = text[i];
    if (c === '{') {
      i++;
      const o: Record<string, J> = {};
      ws();
      if (text[i] === '}') {
        i++;
        return o;
      }
      for (;;) {
        ws();
        if (i >= text.length) fail('Unfinished JSON term at EOF', text.length);
        if (text[i] !== '"') fail('Object keys must be strings', wordEnd());
        const k = value() as string;
        ws();
        if (i >= text.length) fail('Unfinished JSON term at EOF', text.length);
        if (text[i] !== ':') fail('Objects must consist of key:value pairs', i + 1);
        i++;
        o[k] = value();
        ws();
        if (i >= text.length) fail('Unfinished JSON term at EOF', text.length);
        if (text[i] === ',') {
          i++;
          continue;
        }
        if (text[i] === '}') {
          i++;
          return o;
        }
        fail('Expected separator between values', i + 1);
      }
    }
    if (c === '[') {
      i++;
      const a: J[] = [];
      ws();
      if (text[i] === ']') {
        i++;
        return a;
      }
      for (;;) {
        a.push(value());
        ws();
        if (i >= text.length) fail('Unfinished JSON term at EOF', text.length);
        if (text[i] === ',') {
          i++;
          continue;
        }
        if (text[i] === ']') {
          i++;
          return a;
        }
        fail('Expected separator between values', i + 1);
      }
    }
    if (c === '"') {
      let j = i + 1, s = '';
      while (j < text.length && text[j] !== '"') {
        if (text[j] === '\\') {
          const n = text[j + 1];
          if (n === 'u') {
            s += String.fromCharCode(parseInt(text.slice(j + 2, j + 6), 16));
            j += 6;
            continue;
          }
          s += ({ n: '\n', t: '\t', r: '\r', b: '\b', f: '\f' } as Record<string, string>)[n] ?? n;
          j += 2;
          continue;
        }
        s += text[j++];
      }
      if (j >= text.length) fail('Unfinished JSON term at EOF', text.length);
      i = j + 1;
      return s;
    }
    const m = /^(-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null)(?=[\s,:[\]{}"]|$)/.exec(text.slice(i));
    if (!m) fail('Invalid numeric literal', wordEnd());
    i += m![0].length;
    return m![0] === 'true' ? true : m![0] === 'false' ? false : m![0] === 'null' ? null : Number(m![0]);
  };
  try {
    for (;;) {
      ws();
      if (i >= text.length) break;
      values.push(value());
      ends.push(i);
    }
  } catch (e) {
    if (e instanceof Bad) return { values, ends, error: e.message };
    throw e;
  }
  return { values, ends };
}

// ---------------------------------------------------------------- output
const COL = { null: '0;90', false: '0;39', true: '0;39', number: '0;39', string: '0;32', array: '1;39', object: '1;39', field: '34;1' };
const esc = (c: string) => `\x1b[${c}m`;
const RESET = esc('0');

/** JSON text the way jq prints it (2-space indent, or compact; colors on a terminal) */
export function dump(v: J, pretty: boolean, level: number, color: boolean, indent: number | string = 2): string {
  const unit = typeof indent === 'string' ? indent : ' '.repeat(indent);
  const nl = (l: number) => (pretty ? '\n' + unit.repeat(l) : '');
  const scalar = (s: string, c: string) => (color ? esc(c) + s + RESET : s);
  if (v === null) return scalar('null', COL.null);
  if (typeof v === 'boolean') return scalar(String(v), v ? COL.true : COL.false);
  if (typeof v === 'number') return scalar(numText(v), COL.number);
  if (typeof v === 'string') return scalar(JSON.stringify(v).replace(/\u007f/g, '\\u007f'), COL.string);
  const C = color ? esc(Array.isArray(v) ? COL.array : COL.object) : '';
  if (Array.isArray(v)) {
    if (!v.length) return color ? C + '[]' + RESET : '[]';
    let s = C + '[';
    v.forEach((x, i) => {
      s += nl(level + 1) + dump(x, pretty, level + 1, color, indent) + C + (i < v.length - 1 ? ',' : '');
    });
    return s + nl(level) + C + ']' + (color ? RESET : '');
  }
  const ks = Object.keys(v);
  if (!ks.length) return color ? C + '{}' + RESET : '{}';
  let s = C + '{';
  ks.forEach((k, i) => {
    s += nl(level + 1) + (color ? RESET + esc('1;34') : '') + JSON.stringify(k) + (color ? RESET + C : '') + ':' + (pretty ? ' ' : '') + (color ? RESET : '');
    s += dump(v[k], pretty, level + 1, color, indent) + C + (i < ks.length - 1 ? ',' : '');
  });
  return s + nl(level) + C + '}' + (color ? RESET : '');
}

function numText(n: number): string {
  if (!isFinite(n)) return n > 0 ? '1.7976931348623157e+308' : n < 0 ? '-1.7976931348623157e+308' : 'null';
  if (Number.isInteger(n) && Math.abs(n) < 1e17) return String(n);
  return String(n).replace('e+', 'e+');
}

// ---------------------------------------------------------------- the command
// texts copied from real jq on Ubuntu 24.04 (package 1.7.1-3ubuntu0.24.04.3 reports "jq-1.7")
const JQ_VERSION = 'jq-1.7';
const JQ_SHORT = "jq - commandline JSON processor [version 1.7]\n\nUsage:\tjq [options] <jq filter> [file...]\n\tjq [options] --args <jq filter> [strings...]\n\tjq [options] --jsonargs <jq filter> [JSON_TEXTS...]\n\njq is a tool for processing JSON inputs, applying the given filter to\nits JSON text inputs and producing the filter's results as JSON on\nstandard output.\n\nThe simplest filter is ., which copies jq's input to its output\nunmodified except for formatting. For more advanced filters see\nthe jq(1) manpage (\"man jq\") and/or https://jqlang.github.io/jq/.\n\nExample:\n\n\t$ echo '{\"foo\": 0}' | jq .\n\t{\n\t  \"foo\": 0\n\t}\n\nFor listing the command options, use jq --help.\n";
const JQ_HELP = "jq - commandline JSON processor [version 1.7]\n\nUsage:\tjq [options] <jq filter> [file...]\n\tjq [options] --args <jq filter> [strings...]\n\tjq [options] --jsonargs <jq filter> [JSON_TEXTS...]\n\njq is a tool for processing JSON inputs, applying the given filter to\nits JSON text inputs and producing the filter's results as JSON on\nstandard output.\n\nThe simplest filter is ., which copies jq's input to its output\nunmodified except for formatting. For more advanced filters see\nthe jq(1) manpage (\"man jq\") and/or https://jqlang.github.io/jq/.\n\nExample:\n\n\t$ echo '{\"foo\": 0}' | jq .\n\t{\n\t  \"foo\": 0\n\t}\n\nCommand options:\n  -n, --null-input          use `null` as the single input value;\n  -R, --raw-input           read each line as string instead of JSON;\n  -s, --slurp               read all inputs into an array and use it as\n                            the single input value;\n  -c, --compact-output      compact instead of pretty-printed output;\n  -r, --raw-output          output strings without escapes and quotes;\n      --raw-output0         implies -r and output NUL after each output;\n  -j, --join-output         implies -r and output without newline after\n                            each output;\n  -a, --ascii-output        output strings by only ASCII characters\n                            using escape sequences;\n  -S, --sort-keys           sort keys of each object on output;\n  -C, --color-output        colorize JSON output;\n  -M, --monochrome-output   disable colored output;\n      --tab                 use tabs for indentation;\n      --indent n            use n spaces for indentation (max 7 spaces);\n      --unbuffered          flush output stream after each output;\n      --stream              parse the input value in streaming fashion;\n      --stream-errors       implies --stream and report parse error as\n                            an array;\n      --seq                 parse input/output as application/json-seq;\n  -f, --from-file file      load filter from the file;\n  -L directory              search modules from the directory;\n      --arg name value      set $name to the string value;\n      --argjson name value  set $name to the JSON value;\n      --slurpfile name file set $name to an array of JSON values read\n                            from the file;\n      --rawfile name file   set $name to string contents of file;\n      --args                consume remaining arguments as positional\n                            string values;\n      --jsonargs            consume remaining arguments as positional\n                            JSON values;\n  -e, --exit-status         set exit status code based on the output;\n  -V, --version             show the version;\n  --build-configuration     show jq's build configuration;\n  -h, --help                show the help;\n  --                        terminates argument processing;\n\nNamed arguments are also available as $ARGS.named[], while\npositional arguments are available as $ARGS.positional[].\n";
const JQ_SEE = 'Use jq --help for help with command-line options,\nor see the jq manpage, or online docs  at https://jqlang.github.io/jq\n';
const sortKeys = (v: J): J => (Array.isArray(v) ? v.map(sortKeys) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys((v as Record<string, J>)[k])])) : v);
const asciiOnly = (t: string) => t.replace(/[^\x00-\x7e]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
export async function jqMain(ctx: Ctx): Promise<number> {
  const { sh } = ctx;
  let raw = false, compact = false, nullIn = false, slurp = false, join = false, exitStatus = false, rawIn = false, sort = false, ascii = false, nul = false;
  let color: boolean | null = null;
  let indent: number | string = 2;
  const env: Env = {};
  let filter: string | null = null;
  const files: string[] = [];
  const a = [...ctx.args];
  for (let i = 0; i < a.length; i++) {
    const w = a[i];
    if (w === '--arg' || w === '--argjson') {
      const name = a[++i], val = a[++i];
      if (val === undefined) {
        ctx.err(`jq: ${w} takes two parameters (e.g. ${w} varname value)\n${JQ_SEE}`);
        return 2;
      }
      env[name] = w === '--arg' ? val : (parseJson(val).values[0] ?? null);
      continue;
    }
    if (w === '--indent') {
      const n = a[++i];
      if (n === undefined) {
        ctx.err(`jq: --indent takes one parameter\n${JQ_SEE}`);
        return 2;
      }
      const k = Number(n);
      if (!(k >= -1 && k <= 7)) {
        ctx.err('jq: --indent takes a number between -1 and 7\n' + JQ_SEE);
        return 2;
      }
      // -1: a tab; 0: one line
      if (k === 0) compact = true;
      indent = k === -1 ? '\t' : Math.trunc(k);
      continue;
    }
    if (w === '--') {
      for (const r of a.slice(i + 1)) {
        if (filter === null) filter = r;
        else files.push(r);
      }
      break;
    }
    if (w === '-h' || w === '--help') {
      ctx.out(JQ_HELP);
      return 0;
    }
    if (w === '-V' || w === '--version') {
      ctx.out((simOsOf(sh.opt) === 'macos' ? 'jq-1.7.1-apple' : JQ_VERSION) + '\n');
      return 0;
    }
    if (w.startsWith('--')) {
      const long: Record<string, () => void> = { '--raw-output': () => (raw = true), '--compact-output': () => (compact = true), '--null-input': () => (nullIn = true), '--slurp': () => (slurp = true), '--join-output': () => ((raw = true), (join = true)), '--exit-status': () => (exitStatus = true), '--color-output': () => (color = true), '--monochrome-output': () => (color = false), '--raw-input': () => (rawIn = true), '--sort-keys': () => (sort = true), '--ascii-output': () => (ascii = true), '--tab': () => (indent = '\t'), '--raw-output0': () => ((raw = true), (nul = true)), '--unbuffered': () => {} };
      if (!long[w]) {
        ctx.err(`jq: Unknown option ${w}\n${JQ_SEE}`);
        return 2;
      }
      long[w]();
      continue;
    }
    if (w.startsWith('-') && w.length > 1) {
      for (const c of w.slice(1)) {
        if (c === 'r') raw = true;
        else if (c === 'c') compact = true;
        else if (c === 'n') nullIn = true;
        else if (c === 's') slurp = true;
        else if (c === 'j') (raw = true), (join = true);
        else if (c === 'e') exitStatus = true;
        else if (c === 'C') color = true;
        else if (c === 'M') color = false;
        else if (c === 'R') rawIn = true;
        else if (c === 'S') sort = true;
        else if (c === 'a') ascii = true;
        else if (c === 'h') {
          ctx.out(JQ_HELP);
          return 0;
        } else if (c === 'V') {
          ctx.out((simOsOf(sh.opt) === 'macos' ? 'jq-1.7.1-apple' : JQ_VERSION) + '\n');
          return 0;
        } else {
          ctx.err(`jq: Unknown option ${w}\n${JQ_SEE}`);
          return 2;
        }
      }
      continue;
    }
    if (filter === null) filter = w;
    else files.push(w);
  }
  if (filter === null) {
    // jq 1.7: without a filter, it uses . unless both stdin and stdout are a terminal
    if (ctx.isTTY && ctx.inTTY) {
      ctx.err(JQ_SHORT);
      return 2;
    }
    filter = '.';
  }
  let prog: Node;
  try {
    prog = parse(filter);
  } catch (e) {
    if (!(e instanceof CompileError)) throw e;
    // jq marks the place with a line of spaces after the program (its length - 1)
    const syntax = /^syntax error/.test(e.message);
    ctx.err(`jq: error: ${e.message}${syntax ? ' (Unix shell quoting issues?)' : ''} at <top-level>, line 1:\n${filter}${' '.repeat(e.at)}\njq: 1 compile error\n`);
    return 3;
  }
  const useColor = color ?? ctx.isTTY;
  // input
  let text = '';
  let name = '<stdin>';
  if (!nullIn || slurp) {
    if (files.length) {
      for (const f of files) {
        try {
          text += sh.fs.readFile(sh.abs(f));
          name = f;
        } catch {
          ctx.err(`jq: error: Could not open file ${f}: No such file or directory\n`);
          return 2;
        }
      }
    } else if (!nullIn) text = await readInput(ctx);
  }
  const parsed = nullIn && !slurp
    ? { values: [null] as J[], ends: [0] }
    : rawIn
      ? slurp
        ? { values: [text] as J[], ends: [text.length] }
        : (() => {
            const lines = text.split('\n');
            if (lines[lines.length - 1] === '') lines.pop();
            let at = 0;
            return { values: lines as J[], ends: lines.map((l) => (at += l.length + 1)) };
          })()
      : parseJson(text);
  let inputs: J[] = parsed.values;
  let ends = parsed.ends;
  if (slurp && !rawIn) {
    inputs = nullIn ? [null] : [parsed.values];
    ends = [text.length];
  }
  let code = 0;
  let last: J | undefined;
  for (let n = 0; n < inputs.length; n++) {
    try {
      for (const r of run(prog, inputs[n], env)) {
        last = r;
        const end = nul ? '\0' : join ? '' : '\n';
        if (raw && typeof r === 'string') ctx.out((ascii ? asciiOnly(r) : r) + end);
        else {
          const t = dump(sort ? sortKeys(r) : r, !compact, 0, useColor, indent);
          ctx.out((ascii ? asciiOnly(t) : t) + end);
        }
      }
    } catch (e) {
      if (e instanceof JqError) {
        const line = text.slice(0, ends[n]).split('\n').length - 1 + (/^\s*\n/.test(text.slice(ends[n])) ? 1 : 0);
        ctx.err(`jq: error (at ${nullIn ? '<unknown>' : `${name}:${Math.max(line, 1)}`}): ${e.message}\n`);
        code = 5;
        continue;
      }
      if (e instanceof CompileError) {
        ctx.err(`jq: error: ${e.message} at <top-level>, line 1:\n${filter}\njq: 1 compile error\n`);
        return 3;
      }
      throw e;
    }
  }
  if ('error' in parsed && parsed.error) {
    ctx.err(`jq: parse error: ${parsed.error}\n`);
    return 5;
  }
  if (exitStatus && !code) return last === undefined ? 4 : truthy(last) ? 0 : 1;
  return code;
}

def('jq', { dir: '/usr/bin', ownHelp: true, fn: jqMain });
