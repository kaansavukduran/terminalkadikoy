// POSIX-style shell lexer and parser (bash / zsh / sh subset).

export class IncompleteInput extends Error {
  /** the keyword the parser waits for (dash: expecting "fi") */
  constructor(public expecting?: string) {
    super('incomplete input');
  }
}
export class ShellSyntaxError extends Error {
  /** 0-based line of the bad token inside the parsed text */
  line = 0;
  constructor(public token: string) {
    super(`syntax error near unexpected token \`${token}'`);
  }
}

/** l: 0-based line where the token starts */
export type Tok = ({ t: 'w'; v: string } | { t: 'op'; v: string; fd?: number } | { t: 'nl' }) & { l?: number };

const OPS = ['&&', '||', '<<<', '>>', '&>', '>&', ';;', '|', '&', ';', '<', '>', '(', ')'];

export function lex(src: string): Tok[] {
  const raw: Tok[] = [];
  const nls: number[] = [];
  for (let k = 0; k < src.length; k++) if (src[k] === '\n') nls.push(k);
  const lineOf = (pos: number) => {
    let lo = 0;
    let hi = nls.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (nls[mid] < pos) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };
  const out = { push: (t: Tok) => raw.push({ ...t, l: lineOf(start) }) };
  let start = 0;
  let i = 0;
  const n = src.length;
  while (i < n) {
    start = i;
    const c = src[i];
    if (c === ' ' || c === '\t') {
      i++;
      continue;
    }
    if (c === '\\' && src[i + 1] === '\n') {
      i += 2;
      continue;
    }
    if (c === '\n') {
      out.push({ t: 'nl' });
      i++;
      continue;
    }
    if (c === '#') {
      while (i < n && src[i] !== '\n') i++;
      continue;
    }
    // fd redirection like 2> or 2>>
    const fdm = /^(\d)(>>|>&|>|<)/.exec(src.slice(i));
    if (fdm) {
      out.push({ t: 'op', v: fdm[2], fd: Number(fdm[1]) });
      i += fdm[0].length;
      continue;
    }
    const op = OPS.find((o) => src.startsWith(o, i));
    if (op) {
      out.push({ t: 'op', v: op });
      i += op.length;
      continue;
    }
    // word
    let w = '';
    while (i < n) {
      const ch = src[i];
      if (ch === ' ' || ch === '\t' || ch === '\n') break;
      if (OPS.some((o) => src.startsWith(o, i))) break;
      if (ch === '\\') {
        if (i + 1 >= n) throw new IncompleteInput();
        if (src[i + 1] === '\n') {
          i += 2;
          continue;
        }
        w += ch + src[i + 1];
        i += 2;
        continue;
      }
      if (ch === "'") {
        const end = src.indexOf("'", i + 1);
        if (end < 0) throw new IncompleteInput();
        w += src.slice(i, end + 1);
        i = end + 1;
        continue;
      }
      if (ch === '"') {
        let j = i + 1;
        while (j < n && src[j] !== '"') {
          if (src[j] === '\\') j++;
          else if (src[j] === '$' && src[j + 1] === '(') j = skipParen(src, j + 1) - 1;
          j++;
        }
        if (j >= n) throw new IncompleteInput();
        w += src.slice(i, j + 1);
        i = j + 1;
        continue;
      }
      if (ch === '$' && src[i + 1] === '(') {
        const end = skipParen(src, i + 1);
        w += src.slice(i, end);
        i = end;
        continue;
      }
      if (ch === '$' && src[i + 1] === '{') {
        const end = src.indexOf('}', i);
        if (end < 0) throw new IncompleteInput();
        w += src.slice(i, end + 1);
        i = end + 1;
        continue;
      }
      if (ch === '`') {
        const end = src.indexOf('`', i + 1);
        if (end < 0) throw new IncompleteInput();
        w += src.slice(i, end + 1);
        i = end + 1;
        continue;
      }
      w += ch;
      i++;
    }
    out.push({ t: 'w', v: w });
  }
  return raw;
}

/** i points at '('. Returns index after the matching ')'. */
function skipParen(src: string, i: number): number {
  let depth = 0;
  for (let j = i; j < src.length; j++) {
    const c = src[j];
    if (c === '\\') {
      j++;
      continue;
    }
    if (c === "'") {
      const e = src.indexOf("'", j + 1);
      if (e < 0) throw new IncompleteInput();
      j = e;
      continue;
    }
    if (c === '(') depth++;
    if (c === ')') {
      depth--;
      if (depth === 0) return j + 1;
    }
  }
  throw new IncompleteInput();
}

// ---------------- AST ----------------
export interface Redir {
  fd: number;
  op: '>' | '>>' | '<' | '>&' | '&>' | '<<<';
  target: string;
}
export type Node =
  | { t: 'simple'; assigns: [string, string][]; words: string[]; redirs: Redir[]; ln?: number }
  | { t: 'pipe'; cmds: Node[]; neg: boolean }
  | { t: 'andor'; first: Node; rest: ['&&' | '||', Node][] }
  | { t: 'list'; items: { node: Node; bg: boolean }[] }
  | { t: 'if'; clauses: [Node, Node][]; else?: Node }
  | { t: 'for'; v: string; words: string[] | null; body: Node }
  | { t: 'while'; cond: Node; body: Node; until: boolean }
  | { t: 'func'; name: string; body: Node }
  | { t: 'group'; body: Node; subshell: boolean }
  /** a compound command with redirections after it: { ...; } 2>&1, done > file */
  | { t: 'redir'; body: Node; redirs: Redir[] }
  | { t: 'case'; word: string; items: { pats: string[]; body: Node }[] };

const RESERVED = new Set(['then', 'elif', 'else', 'fi', 'do', 'done', '}', 'in', 'esac']);

export function parse(src: string): Node {
  const toks = lex(src);
  try {
    return parseToks(toks);
  } catch (e) {
    if (e instanceof ShellSyntaxError) e.line = toks[Math.min(errAt, toks.length - 1)]?.l ?? 0;
    throw e;
  }
}

let errAt = 0;

function parseToks(toks: Tok[]): Node {
  let p = 0;
  const peek = () => {
    errAt = p;
    return toks[p];
  };
  const isW = (v?: string) => peek()?.t === 'w' && (v === undefined || (peek() as any).v === v);
  const isOp = (v: string) => peek()?.t === 'op' && (peek() as any).v === v;
  const skipNl = () => {
    while (peek() && (peek().t === 'nl' || isOp(';'))) p++;
  };
  const tokText = (t?: Tok) => (!t ? 'newline' : t.t === 'nl' ? 'newline' : t.v);

  function expectW(v: string) {
    skipNl();
    if (!peek()) throw new IncompleteInput(v);
    if (!isW(v)) throw new ShellSyntaxError(tokText(peek()));
    p++;
  }

  // list until one of the terminator words (or EOF)
  function list(terms: string[]): Node {
    const items: { node: Node; bg: boolean }[] = [];
    while (true) {
      while (peek() && peek().t === 'nl') p++;
      if (!peek()) break;
      if (peek().t === 'w' && terms.includes((peek() as any).v)) break;
      if (isOp(')') && terms.includes(')')) break;
      if (isOp(';;') && terms.includes(';;')) break;
      if (peek().t === 'op' && [';', '&', '&&', '||', '|', ')', ';;'].includes((peek() as any).v)) {
        throw new ShellSyntaxError(tokText(peek()));
      }
      const node = andOr(terms);
      let bg = false;
      if (isOp('&')) {
        bg = true;
        p++;
      } else if (isOp(';')) p++;
      else if (peek() && peek().t === 'op' && !(isOp(')') && terms.includes(')')) && !['>', '>>', '<', '<<<', '>&', '&>', ';;'].includes((peek() as any).v)) throw new ShellSyntaxError(tokText(peek()));
      items.push({ node, bg });
    }
    if (terms.length && !peek()) throw new IncompleteInput(terms[terms.length - 1]);
    return items.length === 1 && !items[0].bg ? items[0].node : { t: 'list', items };
  }

  function andOr(terms: string[]): Node {
    const first = pipeline(terms);
    const rest: ['&&' | '||', Node][] = [];
    while (isOp('&&') || isOp('||')) {
      const op = (peek() as any).v;
      p++;
      while (peek()?.t === 'nl') p++;
      if (!peek()) throw new IncompleteInput();
      rest.push([op, pipeline(terms)]);
    }
    return rest.length ? { t: 'andor', first, rest } : first;
  }

  function pipeline(terms: string[]): Node {
    let neg = false;
    if (isW('!')) {
      neg = true;
      p++;
    }
    const cmds = [command(terms)];
    while (isOp('|')) {
      p++;
      while (peek()?.t === 'nl') p++;
      if (!peek()) throw new IncompleteInput();
      cmds.push(command(terms));
    }
    return cmds.length === 1 && !neg ? cmds[0] : { t: 'pipe', cmds, neg };
  }

  function command(terms: string[]): Node {
    const n = command0(terms);
    if (n.t === 'simple' || n.t === 'func') return n;
    const redirs: Redir[] = [];
    for (;;) {
      const t = peek();
      if (!(t && t.t === 'op' && ['>', '>>', '<', '<<<', '>&', '&>'].includes(t.v))) break;
      p++;
      const tgt = peek();
      if (!tgt) throw new ShellSyntaxError('newline');
      if (tgt.t !== 'w') throw new ShellSyntaxError(tokText(tgt));
      p++;
      redirs.push({ fd: t.fd ?? (t.v === '<' || t.v === '<<<' ? 0 : 1), op: t.v as Redir['op'], target: tgt.v });
    }
    return redirs.length ? { t: 'redir', body: n, redirs } : n;
  }

  function command0(terms: string[]): Node {
    const t = peek();
    if (!t) throw new IncompleteInput();
    if (t.t === 'op' && t.v === '(') {
      p++;
      const body = list([')']);
      if (!isOp(')')) throw new IncompleteInput();
      p++;
      return { t: 'group', body, subshell: true };
    }
    if (t.t === 'w') {
      switch (t.v) {
        case 'if': {
          p++;
          const clauses: [Node, Node][] = [];
          let cond = list(['then']);
          expectW('then');
          let body = list(['elif', 'else', 'fi']);
          clauses.push([cond, body]);
          let els: Node | undefined;
          while (true) {
            if (isW('elif')) {
              p++;
              cond = list(['then']);
              expectW('then');
              body = list(['elif', 'else', 'fi']);
              clauses.push([cond, body]);
              continue;
            }
            if (isW('else')) {
              p++;
              els = list(['fi']);
            }
            expectW('fi');
            break;
          }
          return { t: 'if', clauses, else: els };
        }
        case 'for': {
          p++;
          if (!isW()) throw new ShellSyntaxError(tokText(peek()));
          const v = (peek() as any).v;
          p++;
          let words: string[] | null = null;
          while (peek()?.t === 'nl') p++;
          if (isW('in')) {
            p++;
            words = [];
            while (isW()) {
              words.push((peek() as any).v);
              p++;
            }
          }
          expectW('do');
          const body = list(['done']);
          expectW('done');
          return { t: 'for', v, words, body };
        }
        case 'while':
        case 'until': {
          p++;
          const cond = list(['do']);
          expectW('do');
          const body = list(['done']);
          expectW('done');
          return { t: 'while', cond, body, until: t.v === 'until' };
        }
        case 'case': {
          p++;
          if (!isW()) throw peek() ? new ShellSyntaxError(tokText(peek())) : new IncompleteInput('in');
          const word = (peek() as any).v;
          p++;
          while (peek()?.t === 'nl') p++;
          expectW('in');
          const items: { pats: string[]; body: Node }[] = [];
          while (true) {
            while (peek() && (peek().t === 'nl')) p++;
            if (!peek()) throw new IncompleteInput('esac');
            if (isW('esac')) {
              p++;
              break;
            }
            if (isOp('(')) p++;
            const pats: string[] = [];
            if (!isW()) throw new ShellSyntaxError(tokText(peek()));
            pats.push((peek() as any).v);
            p++;
            while (isOp('|')) {
              p++;
              if (!isW()) throw peek() ? new ShellSyntaxError(tokText(peek())) : new IncompleteInput('esac');
              pats.push((peek() as any).v);
              p++;
            }
            if (!peek()) throw new IncompleteInput('esac');
            if (!isOp(')')) throw new ShellSyntaxError(tokText(peek()));
            p++;
            const body = list(['esac', ';;']);
            items.push({ pats, body });
            if (isOp(';;')) {
              p++;
              continue;
            }
            expectW('esac');
            break;
          }
          return { t: 'case', word, items };
        }
        case '{': {
          p++;
          const body = list(['}']);
          expectW('}');
          return { t: 'group', body, subshell: false };
        }
      }
      if (RESERVED.has(t.v) && !terms.includes(t.v)) throw new ShellSyntaxError(t.v);
      // function definition: name ( ) body
      if (toks[p + 1]?.t === 'op' && (toks[p + 1] as any).v === '(' && toks[p + 2]?.t === 'op' && (toks[p + 2] as any).v === ')') {
        const name = t.v;
        p += 3;
        while (peek()?.t === 'nl') p++;
        const body = command(terms);
        return { t: 'func', name, body };
      }
    }
    return simple();
  }

  function simple(): Node {
    const ln = peek()?.l ?? 0;
    const assigns: [string, string][] = [];
    const words: string[] = [];
    const redirs: Redir[] = [];
    while (peek()) {
      const t = peek();
      if (t.t === 'w') {
        if (!words.length) {
          const m = /^([A-Za-z_][A-Za-z0-9_]*)=([\s\S]*)$/.exec(t.v);
          if (m) {
            assigns.push([m[1], m[2]]);
            p++;
            continue;
          }
        }
        words.push(t.v);
        p++;
        continue;
      }
      if (t.t === 'op' && ['>', '>>', '<', '<<<', '>&', '&>'].includes(t.v)) {
        p++;
        const tgt = peek();
        if (!tgt) throw new ShellSyntaxError('newline');
        if (tgt.t !== 'w') throw new ShellSyntaxError(tokText(tgt));
        p++;
        const fd = t.fd ?? (t.v === '<' || t.v === '<<<' ? 0 : 1);
        redirs.push({ fd, op: t.v as Redir['op'], target: tgt.v });
        continue;
      }
      break;
    }
    if (!words.length && !assigns.length && !redirs.length) throw new ShellSyntaxError(tokText(peek()));
    return { t: 'simple', assigns, words, redirs, ln };
  }

  const tree = list([]);
  if (p < toks.length) throw new ShellSyntaxError(tokText(peek()));
  return tree;
}
