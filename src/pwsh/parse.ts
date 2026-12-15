// A PowerShell parser for the subset this app teaches.
// Commands are parsed in "argument mode", expressions in "expression mode",
// as the PowerShell language specification describes.
import { IncompleteInput } from '../shell/parser';

export class PsParseError extends Error {
  constructor(
    msg: string,
    public pos: number,
    public id = 'ParseError',
  ) {
    super(msg);
  }
}

export type Expr =
  | { t: 'num'; v: number }
  | { t: 'str'; v: string; bare?: boolean }
  | { t: 'xstr'; parts: (string | Expr)[] }
  | { t: 'var'; name: string }
  | { t: 'arr'; items: Expr[] }
  | { t: 'hash'; entries: [Expr, Stmt][] }
  | { t: 'sb'; body: Stmt[]; src: string; params: string[] }
  | { t: 'sub'; body: Stmt[] }
  | { t: 'arrsub'; body: Stmt[] }
  | { t: 'paren'; s: Stmt }
  | { t: 'bin'; op: string; l: Expr; r: Expr }
  | { t: 'un'; op: string; e: Expr }
  | { t: 'member'; o: Expr; name: Expr; stat?: boolean }
  | { t: 'call'; o: Expr; name: string; args: Expr[]; stat?: boolean }
  | { t: 'index'; o: Expr; i: Expr }
  | { t: 'type'; name: string }
  | { t: 'cast'; type: string; e: Expr }
  | { t: 'incr'; op: '++' | '--'; target: Expr };

/** at: the token's place in the source line, for 5.1 error markers */
export type Arg = ({ t: 'param'; name: string; value?: Expr; src: string } | { t: 'val'; e: Expr }) & { at?: [number, number] };
export type Redir = { fd: 1 | 2; append: boolean; target: Expr };
export type El =
  | { t: 'cmd'; name: Expr; args: Arg[]; start: number; end: number; invoke?: '&' | '.' }
  | { t: 'expr'; e: Expr; start: number; end: number };

export type Stmt =
  | { t: 'pipe'; els: El[]; redirs: Redir[]; start: number; end: number }
  | { t: 'assign'; target: Expr; op: string; value: Stmt }
  | { t: 'if'; clauses: [Stmt, Stmt[]][]; else?: Stmt[] }
  | { t: 'foreach'; v: string; coll: Stmt; body: Stmt[] }
  | { t: 'while'; cond: Stmt; body: Stmt[]; doFirst?: boolean; until?: boolean }
  | { t: 'for'; init?: Stmt; cond?: Stmt; step?: Stmt; body: Stmt[] }
  | { t: 'func'; name: string; params: string[]; body: Stmt[] }
  | { t: 'flow'; kind: 'return' | 'break' | 'continue' | 'exit' | 'throw'; value?: Stmt };

const CMP = ['eq', 'ne', 'gt', 'ge', 'lt', 'le', 'like', 'notlike', 'match', 'notmatch', 'contains', 'notcontains', 'in', 'notin', 'replace', 'split', 'join', 'is', 'isnot', 'as'];
const KEYWORDS = new Set(['if', 'elseif', 'else', 'foreach', 'for', 'while', 'do', 'until', 'function', 'filter', 'return', 'break', 'continue', 'exit', 'throw', 'param', 'switch', 'try', 'catch', 'finally', 'begin', 'process', 'end', 'in']);

const isSpace = (c: string) => c === ' ' || c === '\t';
const isWordStart = (c: string) => /[\p{L}_]/u.test(c);
/** characters that end a bare word in argument mode */
const ARG_END = /[\s|;&(){},<>"']/;

export function parsePs(src: string): Stmt[] {
  return new Parser(src).program();
}

class Parser {
  i = 0;
  constructor(public s: string) {}

  ch(): string {
    return this.s[this.i] ?? '';
  }
  peek(n = 1) {
    return this.s[this.i + n] ?? '';
  }
  eof() {
    return this.i >= this.s.length;
  }
  fail(msg: string, id = 'ParseError'): never {
    throw new PsParseError(msg, this.i, id);
  }
  incomplete(): never {
    throw new IncompleteInput();
  }

  /** skip spaces, comments and line continuations; newlines too when nl=true */
  ws(nl = false) {
    for (;;) {
      const c = this.ch();
      if (isSpace(c)) this.i++;
      else if (c === '`' && (this.peek() === '\n' || this.peek() === '\r')) this.i += 2;
      else if (c === '#') {
        while (!this.eof() && this.ch() !== '\n') this.i++;
      } else if (c === '<' && this.peek() === '#') {
        const e = this.s.indexOf('#>', this.i + 2);
        if (e < 0) this.incomplete();
        this.i = e + 2;
      } else if (nl && (c === '\n' || c === '\r')) this.i++;
      else return;
    }
  }

  lit(word: string): boolean {
    if (this.s.slice(this.i, this.i + word.length).toLowerCase() === word.toLowerCase()) {
      const after = this.s[this.i + word.length] ?? '';
      if (/[\w-]/.test(word[word.length - 1]) && /[\w]/.test(after)) return false;
      this.i += word.length;
      return true;
    }
    return false;
  }

  program(): Stmt[] {
    const out = this.stmts(null);
    if (!this.eof()) this.fail(`Unexpected token '${this.ch()}' in expression or statement.`, 'UnexpectedToken');
    return out;
  }

  /** statements until `close` ('}' or ')') or end of input */
  stmts(close: string | null): Stmt[] {
    const out: Stmt[] = [];
    for (;;) {
      this.ws(true);
      while (this.ch() === ';') {
        this.i++;
        this.ws(true);
      }
      if (this.eof()) {
        if (close) this.incomplete();
        return out;
      }
      if (close && this.ch() === close) return out;
      if (!close && (this.ch() === '}' || this.ch() === ')')) this.fail(`Unexpected token '${this.ch()}' in expression or statement.`, 'UnexpectedToken');
      out.push(this.stmt());
      this.ws();
      if (this.ch() === ';' || this.ch() === '\n' || this.ch() === '\r') continue;
      if (this.eof()) continue;
      if (close && this.ch() === close) continue;
      this.fail(`Unexpected token '${this.tokenAt()}' in expression or statement.`, 'UnexpectedToken');
    }
  }

  tokenAt() {
    const m = /^[^\s;|]+/.exec(this.s.slice(this.i));
    return m ? m[0] : this.ch();
  }

  block(): Stmt[] {
    this.ws(true);
    if (this.eof()) this.incomplete();
    if (this.ch() !== '{') this.fail("Missing statement block.", 'MissingStatementBlock');
    this.i++;
    const b = this.stmts('}');
    this.i++;
    return b;
  }

  cond(): Stmt {
    this.ws(true);
    if (this.eof()) this.incomplete();
    if (this.ch() !== '(') this.fail("Missing '(' after 'if' in if statement.", 'MissingOpenParenthesisInIfStatement');
    this.i++;
    this.ws(true);
    const s = this.stmt();
    this.ws(true);
    if (this.eof()) this.incomplete();
    if (this.ch() !== ')') this.fail("Missing closing ')' after expression in 'if' statement.", 'MissingEndParenthesisAfterStatement');
    this.i++;
    return s;
  }

  stmt(): Stmt {
    const save = this.i;
    const kw = /^[A-Za-z]+/.exec(this.s.slice(this.i))?.[0]?.toLowerCase();
    if (kw && KEYWORDS.has(kw) && !/[\w-]/.test(this.s[this.i + kw.length] ?? '')) {
      this.i += kw.length;
      switch (kw) {
        case 'if': {
          const clauses: [Stmt, Stmt[]][] = [[this.cond(), this.block()]];
          let els: Stmt[] | undefined;
          for (;;) {
            const at = this.i;
            this.ws(true);
            if (this.lit('elseif')) clauses.push([this.cond(), this.block()]);
            else if (this.lit('else')) {
              els = this.block();
              break;
            } else {
              this.i = at;
              break;
            }
          }
          return { t: 'if', clauses, else: els };
        }
        case 'foreach': {
          this.ws();
          if (this.ch() !== '(') {
            this.i = save;
            break;
          }
          this.i++;
          this.ws();
          if (this.ch() !== '$') this.fail("Missing variable name after foreach.", 'MissingVariableNameAfterForeach');
          const v = this.varName();
          this.ws();
          if (!this.lit('in')) this.fail("Missing 'in' after variable in foreach loop.", 'MissingInInForeach');
          this.ws();
          const coll = this.stmt();
          this.ws(true);
          if (this.eof()) this.incomplete();
          if (this.ch() !== ')') this.fail("Missing closing ')' in expression.", 'MissingEndParenthesisInExpression');
          this.i++;
          return { t: 'foreach', v, coll, body: this.block() };
        }
        case 'while':
          return { t: 'while', cond: this.cond(), body: this.block() };
        case 'do': {
          const body = this.block();
          this.ws(true);
          const until = this.lit('until');
          if (!until && !this.lit('while')) this.fail("Missing while or until keyword in do loop.", 'MissingWhileOrUntilInDoWhile');
          return { t: 'while', cond: this.cond(), body, doFirst: true, until };
        }
        case 'for': {
          this.ws();
          if (this.ch() !== '(') this.fail("Missing opening '(' after keyword 'for'.");
          this.i++;
          const part = (end: string) => {
            this.ws(true);
            if (this.ch() === end) {
              this.i++;
              return undefined;
            }
            const s = this.stmt();
            this.ws(true);
            if (this.eof()) this.incomplete();
            if (this.ch() !== end) this.fail(`Missing '${end}' in for loop.`);
            this.i++;
            return s;
          };
          const init = part(';');
          const cond = part(';');
          const step = part(')');
          return { t: 'for', init, cond, step, body: this.block() };
        }
        case 'function':
        case 'filter': {
          this.ws();
          const m = /^[\w-]+/.exec(this.s.slice(this.i));
          if (!m) this.fail('Missing name after function keyword.', 'MissingNameAfterKeyword');
          this.i += m[0].length;
          this.ws();
          const params: string[] = [];
          if (this.ch() === '(') {
            this.i++;
            for (;;) {
              this.ws(true);
              if (this.ch() === ')') {
                this.i++;
                break;
              }
              if (this.eof()) this.incomplete();
              if (this.ch() === '$') params.push(this.varName());
              else if (this.ch() === ',') this.i++;
              else this.fail("Missing ')' in function parameter list.");
            }
          }
          const body = this.block();
          // param($a, $b) at the top of the body
          return { t: 'func', name: m[0], params: params.length ? params : this.paramBlock(body), body };
        }
        case 'return':
        case 'break':
        case 'continue':
        case 'exit':
        case 'throw': {
          this.ws();
          const end = this.eof() || /[;\n\r})]/.test(this.ch());
          return { t: 'flow', kind: kw as 'return', value: end ? undefined : this.stmt() };
        }
        case 'param':
          this.ws();
          if (this.ch() === '(') {
            this.i++;
            const names: string[] = [];
            for (;;) {
              this.ws(true);
              if (this.eof()) this.incomplete();
              if (this.ch() === ')') {
                this.i++;
                break;
              }
              if (this.ch() === '$') names.push(this.varName());
              else if (this.ch() === '[') {
                const e = this.s.indexOf(']', this.i);
                this.i = e < 0 ? this.s.length : e + 1;
              } else if (this.ch() === '=') {
                this.i++;
                this.ws();
                this.unary();
              } else this.i++;
            }
            return { t: 'pipe', els: [{ t: 'expr', e: { t: 'arr', items: names.map((n) => ({ t: 'str', v: n })) }, start: save, end: this.i }], redirs: [], start: save, end: this.i, param: true } as Stmt;
          }
          this.i = save;
          break;
        default:
          this.i = save;
      }
    }
    // assignment?
    if (this.ch() === '$' || this.ch() === '[') {
      const at = this.i;
      try {
        const target = this.postfix();
        this.ws();
        const m = /^(=(?!=)|\+=|-=|\*=|\/=)/.exec(this.s.slice(this.i));
        if (m && (target.t === 'var' || target.t === 'member' || target.t === 'index' || target.t === 'cast')) {
          this.i += m[1].length;
          this.ws(true);
          if (this.eof()) this.incomplete();
          return { t: 'assign', target, op: m[1], value: this.stmt() };
        }
      } catch (e) {
        if (e instanceof IncompleteInput) throw e;
      }
      this.i = at;
    }
    return this.pipeline();
  }

  paramBlock(body: Stmt[]): string[] {
    const first = body[0] as any;
    if (first?.param) {
      body.shift();
      return first.els[0].e.items.map((x: any) => x.v);
    }
    return [];
  }

  varName(): string {
    // at '$'
    this.i++;
    if (this.ch() === '{') {
      const e = this.s.indexOf('}', this.i);
      if (e < 0) this.incomplete();
      const n = this.s.slice(this.i + 1, e);
      this.i = e + 1;
      return n;
    }
    const m = /^(?:[A-Za-z]+:(?!:))?(?:[\p{L}\d_]+|[?^$_])/u.exec(this.s.slice(this.i));
    if (!m) return '';
    this.i += m[0].length;
    return m[0];
  }

  pipeline(): Stmt {
    const start = this.i;
    const els: El[] = [];
    const redirs: Redir[] = [];
    for (;;) {
      this.ws();
      if (this.eof()) {
        if (els.length) this.incomplete();
        this.fail('An empty pipe element is not allowed.', 'EmptyPipeElement');
      }
      els.push(this.element(redirs));
      this.ws();
      if (this.ch() === '|' && this.peek() !== '|') {
        this.i++;
        this.ws(true);
        if (this.eof()) this.incomplete();
        if (this.ch() === '|' || this.ch() === ';' || this.ch() === ')' || this.ch() === '}') this.fail('An empty pipe element is not allowed.', 'EmptyPipeElement');
        continue;
      }
      break;
    }
    return { t: 'pipe', els, redirs, start, end: this.i };
  }

  redirect(redirs: Redir[]): boolean {
    const m = /^(2>&1|\*>&1|2>>|2>|\*>>|\*>|1>>|1>|>>|>)/.exec(this.s.slice(this.i));
    if (!m) return false;
    this.i += m[1].length;
    if (m[1].endsWith('&1')) return true;
    this.ws();
    if (this.eof() || /[|;\n]/.test(this.ch())) this.fail('Missing file specification after redirection operator.', 'MissingFileSpecification');
    const target = this.argValue();
    redirs.push({ fd: m[1].startsWith('2') ? 2 : 1, append: m[1].includes('>>'), target });
    return true;
  }

  isCommandStart(): boolean {
    const c = this.ch();
    if (c === '&') return true;
    if (c === '.' && (this.peek() === ' ' || this.peek() === '\\' || this.peek() === '/' || this.peek() === '.')) return true;
    if (c === '$' || c === '(' || c === '@' || c === '"' || c === "'" || c === '[' || c === '{' || c === '!') return false;
    if (/\d/.test(c)) {
      // 7zip or 1.txt are commands, 12 or 1.5 or 2kb are numbers
      const m = /^[\d.]+(kb|mb|gb|tb|pb)?/i.exec(this.s.slice(this.i))![0];
      const after = this.s[this.i + m.length] ?? '';
      return !!after && !/[\s|;)},=+*/%.-]/.test(after) && !/^\d+$/.test(m) ? true : /[\p{L}_\\]/u.test(after);
    }
    if (c === '-') {
      // -not, -5 and -split are expressions
      return false;
    }
    if (c === '+' || c === '*' || c === '/' || c === '%' || c === ',') return false;
    return true;
  }

  element(redirs: Redir[]): El {
    const start = this.i;
    if (!this.isCommandStart()) {
      const e = this.expr();
      this.ws();
      while (this.redirect(redirs)) this.ws();
      return { t: 'expr', e, start, end: this.i };
    }
    let invoke: '&' | '.' | undefined;
    let name: Expr;
    if (this.ch() === '&' || (this.ch() === '.' && this.peek() === ' ')) {
      invoke = this.ch() as '&' | '.';
      this.i++;
      this.ws();
      name = this.argValue();
    } else {
      name = this.argValue();
    }
    const args: Arg[] = [];
    for (;;) {
      this.ws();
      if (this.eof() || this.ch() === '|' || this.ch() === ';' || this.ch() === '\n' || this.ch() === '\r' || this.ch() === ')' || this.ch() === '}') break;
      if (this.ch() === '&' && this.peek() === '&') break;
      if (this.redirect(redirs)) continue;
      if (this.ch() === '-' && /[\p{L}_?]/u.test(this.peek())) {
        const pstart = this.i;
        const m = /^-([\p{L}\d_?-]+)(:?)/u.exec(this.s.slice(this.i))!;
        this.i += m[0].length;
        let value: Expr | undefined;
        if (m[2]) {
          this.ws();
          value = this.argList();
        }
        args.push({ t: 'param', name: m[1], value, src: this.s.slice(pstart, this.i), at: [pstart, pstart + m[0].length] });
        continue;
      }
      if (this.ch() === '-' && this.peek() === '-' && /\s/.test(this.peek(2) || ' ')) {
        this.i += 2;
        continue;
      }
      const vstart = this.i;
      args.push({ t: 'val', e: this.argList(), at: [vstart, this.i] });
    }
    return { t: 'cmd', name, args, start, end: this.i, invoke };
  }

  /** one argument; a comma makes an array (Select-Object Name,Length) */
  argList(): Expr {
    const first = this.argValue();
    this.ws();
    if (this.ch() !== ',') return first;
    const items = [first];
    while (this.ch() === ',') {
      this.i++;
      this.ws(true);
      if (this.eof()) this.incomplete();
      items.push(this.argValue());
      this.ws();
    }
    return { t: 'arr', items };
  }

  /** a value in argument mode */
  argValue(): Expr {
    const c = this.ch();
    if (c === '"' || c === "'") return this.postfixFrom(this.string());
    if (c === '$' || c === '(' || c === '@' || c === '{' || (c === '[' && /^\[[\w.]+\]/.test(this.s.slice(this.i)))) {
      return this.postfix();
    }
    if (/\d/.test(c)) {
      const m = /^(0x[\da-f]+|\d+(\.\d+)?)(kb|mb|gb|tb|pb)?(?=$|[\s|;),}])/i.exec(this.s.slice(this.i));
      if (m) {
        this.i += m[0].length;
        return { t: 'num', v: numVal(m[0]) };
      }
    }
    // bare word, may contain $vars ("hi$name" style is rare; keep literal except leading $)
    const start = this.i;
    let out = '';
    while (!this.eof() && !ARG_END.test(this.ch())) {
      if (this.ch() === '`' && this.peek()) {
        out += this.peek();
        this.i += 2;
        continue;
      }
      if (this.ch() === ',' ) break;
      out += this.ch();
      this.i++;
    }
    if (this.i === start) {
      if (this.eof()) this.incomplete();
      this.fail(`Unexpected token '${this.ch()}' in expression or statement.`, 'UnexpectedToken');
    }
    return { t: 'str', v: out, bare: true };
  }

  // ------------------------------------------------------------- expressions
  expr(): Expr {
    return this.logical();
  }

  op(): string | null {
    // -eq, -ceq, -ieq ...
    const m = /^-(c|i)?([a-z]+)(?![\w])/i.exec(this.s.slice(this.i));
    if (!m) return null;
    return m[2].toLowerCase();
  }

  logical(): Expr {
    let l = this.comparison();
    for (;;) {
      this.ws();
      const m = /^-(and|or|xor)(?!\w)/i.exec(this.s.slice(this.i));
      if (!m) return l;
      this.i += m[0].length;
      this.ws(true);
      if (this.eof()) this.incomplete();
      l = { t: 'bin', op: m[1].toLowerCase(), l, r: this.comparison() };
    }
  }

  comparison(): Expr {
    let l = this.additive();
    for (;;) {
      this.ws();
      const m = /^-(c|i)?([a-z]+)(?!\w)/i.exec(this.s.slice(this.i));
      if (!m || !CMP.includes(m[2].toLowerCase())) return l;
      this.i += m[0].length;
      this.ws(true);
      if (this.eof()) this.incomplete();
      const op = (m[1]?.toLowerCase() === 'c' ? 'c' : '') + m[2].toLowerCase();
      l = { t: 'bin', op, l, r: this.additive() };
    }
  }

  additive(): Expr {
    let l = this.multiplicative();
    for (;;) {
      this.ws();
      const c = this.ch();
      if ((c === '+' || c === '-') && this.peek() !== '=' && !(c === '-' && /[a-z]/i.test(this.peek())) && !(c === this.peek())) {
        this.i++;
        this.ws(true);
        if (this.eof()) this.incomplete();
        l = { t: 'bin', op: c, l, r: this.multiplicative() };
      } else return l;
    }
  }

  multiplicative(): Expr {
    let l = this.format();
    for (;;) {
      this.ws();
      const c = this.ch();
      if ((c === '*' || c === '/' || c === '%') && this.peek() !== '=') {
        this.i++;
        this.ws(true);
        if (this.eof()) this.incomplete();
        l = { t: 'bin', op: c, l, r: this.format() };
      } else return l;
    }
  }

  format(): Expr {
    let l = this.range();
    for (;;) {
      this.ws();
      if (/^-f(?!\w)/i.test(this.s.slice(this.i))) {
        this.i += 2;
        this.ws(true);
        l = { t: 'bin', op: 'f', l, r: this.range() };
      } else return l;
    }
  }

  range(): Expr {
    const l = this.unary();
    this.ws();
    if (this.ch() === '.' && this.peek() === '.') {
      this.i += 2;
      this.ws();
      return { t: 'bin', op: '..', l, r: this.unary() };
    }
    return l;
  }

  unary(): Expr {
    this.ws();
    if (this.eof()) this.incomplete();
    const m = /^-(not|bnot|split|join)(?!\w)/i.exec(this.s.slice(this.i));
    if (m) {
      this.i += m[0].length;
      return { t: 'un', op: m[1].toLowerCase(), e: this.unary() };
    }
    if (this.ch() === '!') {
      this.i++;
      return { t: 'un', op: 'not', e: this.unary() };
    }
    if ((this.ch() === '+' || this.ch() === '-') && this.peek() === this.ch()) {
      const op = (this.ch() + this.ch()) as '++';
      this.i += 2;
      return { t: 'incr', op, target: this.unary() };
    }
    if (this.ch() === '-' || this.ch() === '+') {
      const op = this.ch();
      this.i++;
      const e = this.unary();
      return op === '-' ? { t: 'un', op: 'neg', e } : e;
    }
    return this.comma();
  }

  /** [type]value: a cast binds tighter than the comma, so `[int]'1','2'` casts only the first item */
  castItem(): Expr {
    if (this.ch() === '[' && /^\[[\w.\[\]]+\]\s*[^:\s.]/.test(this.s.slice(this.i)) && !/^\[[\w.]+\]::/.test(this.s.slice(this.i))) {
      const m = /^\[([\w.\[\]]+?)\]/.exec(this.s.slice(this.i))!;
      this.i += m[0].length;
      this.ws();
      // the operand may have its own sign or cast: [int]-1, [string][int]'5'
      if (/[-+!]/.test(this.ch() ?? '')) return { t: 'cast', type: m[1], e: this.unary() };
      return { t: 'cast', type: m[1], e: this.castItem() };
    }
    return this.postfix();
  }

  comma(): Expr {
    const first = this.castItem();
    this.ws();
    if (this.ch() !== ',') return first;
    const items = [first];
    while (this.ch() === ',') {
      this.i++;
      this.ws(true);
      if (this.eof()) this.incomplete();
      items.push(this.castItem());
      this.ws();
    }
    return { t: 'arr', items };
  }

  postfix(): Expr {
    return this.postfixFrom(this.primary());
  }

  postfixFrom(e: Expr): Expr {
    for (;;) {
      if ((this.ch() === '.' && this.peek() !== '.') || (this.ch() === ':' && this.peek() === ':')) {
        const stat = this.ch() === ':';
        this.i += stat ? 2 : 1;
        let name: Expr;
        if (this.ch() === '$' || this.ch() === '(') name = this.primary();
        else if (this.ch() === '"' || this.ch() === "'") name = this.string();
        else {
          const m = /^[\p{L}\d_]+/u.exec(this.s.slice(this.i));
          if (!m) {
            if (this.eof()) this.incomplete();
            this.fail('Missing property name after reference operator.', 'MissingPropertyName');
          }
          this.i += m[0].length;
          name = { t: 'str', v: m[0] };
        }
        if (this.ch() === '(' && name.t === 'str') {
          this.i++;
          const args: Expr[] = [];
          this.ws(true);
          while (this.ch() !== ')') {
            if (this.eof()) this.incomplete();
            args.push(this.logicalNoComma());
            this.ws(true);
            if (this.ch() === ',') {
              this.i++;
              this.ws(true);
            } else if (this.ch() !== ')') {
              if (this.eof()) this.incomplete();
              this.fail("Missing ')' in method call.", 'MissingEndParenthesisInMethodCall');
            }
          }
          this.i++;
          e = { t: 'call', o: e, name: name.v, args, stat };
        } else e = { t: 'member', o: e, name, stat };
        continue;
      }
      if (this.ch() === '[' && e.t !== 'num') {
        this.i++;
        this.ws(true);
        const i = this.expr();
        this.ws(true);
        if (this.eof()) this.incomplete();
        if (this.ch() !== ']') this.fail("Array index expression is missing or not valid.", 'MissingArrayIndexExpression');
        this.i++;
        e = { t: 'index', o: e, i };
        continue;
      }
      if ((this.ch() === '+' || this.ch() === '-') && this.peek() === this.ch() && e.t === 'var') {
        const op = (this.ch() + this.ch()) as '++';
        this.i += 2;
        return { t: 'incr', op, target: e };
      }
      return e;
    }
  }

  /** method arguments: a comma separates arguments, not array items */
  logicalNoComma(): Expr {
    const save = this.comma;
    this.comma = () => this.postfix();
    try {
      return this.logical();
    } finally {
      this.comma = save;
    }
  }

  primary(): Expr {
    this.ws();
    const c = this.ch();
    if (this.eof()) this.incomplete();
    if (c === '$') {
      if (this.peek() === '(') {
        this.i += 2;
        const body = this.stmts(')');
        this.i++;
        return { t: 'sub', body };
      }
      const name = this.varName();
      if (!name) this.fail("Variable reference is not valid. '$' was not followed by a valid variable name character.", 'InvalidVariableReference');
      return { t: 'var', name };
    }
    if (c === '@') {
      if (this.peek() === '(') {
        this.i += 2;
        const body = this.stmts(')');
        this.i++;
        return { t: 'arrsub', body };
      }
      if (this.peek() === '{') {
        this.i += 2;
        const entries: [Expr, Stmt][] = [];
        for (;;) {
          this.ws(true);
          while (this.ch() === ';') {
            this.i++;
            this.ws(true);
          }
          if (this.eof()) this.incomplete();
          if (this.ch() === '}') {
            this.i++;
            break;
          }
          let k: Expr;
          if (this.ch() === '"' || this.ch() === "'") k = this.string();
          else {
            const m = /^[\p{L}\d_-]+/u.exec(this.s.slice(this.i));
            if (!m) this.fail('Missing key before \'=\' in hash literal.', 'MissingEqualsInHashLiteral');
            this.i += m[0].length;
            k = { t: 'str', v: m[0] };
          }
          this.ws();
          if (this.ch() !== '=') this.fail("Missing '=' operator after key in hash literal.", 'MissingEqualsInHashLiteral');
          this.i++;
          this.ws(true);
          entries.push([k, this.stmt()]);
        }
        return { t: 'hash', entries };
      }
      if (this.peek() === '"' || this.peek() === "'") {
        // here-string
        const q = this.peek();
        const e = this.s.indexOf('\n' + q + '@', this.i);
        if (e < 0) this.incomplete();
        const body = this.s.slice(this.s.indexOf('\n', this.i) + 1, e);
        this.i = e + 3;
        return q === "'" ? { t: 'str', v: body } : expandable(body);
      }
    }
    if (c === '(') {
      this.i++;
      this.ws(true);
      if (this.ch() === ')') {
        this.i++;
        return { t: 'arr', items: [] };
      }
      const s = this.stmt();
      this.ws(true);
      if (this.eof()) this.incomplete();
      if (this.ch() !== ')') this.fail("Missing closing ')' in expression.", 'MissingEndParenthesisInExpression');
      this.i++;
      return { t: 'paren', s };
    }
    if (c === '{') {
      const start = this.i;
      this.i++;
      const body = this.stmts('}');
      this.i++;
      const params: string[] = [];
      const first = body[0] as any;
      if (first?.param) {
        body.shift();
        params.push(...first.els[0].e.items.map((x: any) => x.v));
      }
      return { t: 'sb', body, src: this.s.slice(start + 1, this.i - 1), params };
    }
    if (c === '"' || c === "'") return this.string();
    if (c === '[') {
      const m = /^\[([\w.]+(?:\[\])?)\]/.exec(this.s.slice(this.i));
      if (!m) {
        if (!this.s.slice(this.i).includes(']')) this.incomplete();
        this.fail('Missing type name after \'[\'.', 'MissingTypename');
      }
      this.i += m[0].length;
      return { t: 'type', name: m[1] };
    }
    const n = /^(0x[\da-f]+|\d+(\.\d+)?(e[+-]?\d+)?|\.\d+)(kb|mb|gb|tb|pb)?/i.exec(this.s.slice(this.i));
    if (n) {
      this.i += n[0].length;
      return { t: 'num', v: numVal(n[0]) };
    }
    if (isWordStart(c)) {
      // a bare word in expression position (method arguments, hash values)
      const m = /^[\p{L}\d_.-]+/u.exec(this.s.slice(this.i))!;
      this.i += m[0].length;
      return { t: 'str', v: m[0], bare: true };
    }
    this.fail(`Unexpected token '${this.tokenAt()}' in expression or statement.`, 'UnexpectedToken');
  }

  string(): Expr {
    const q = this.ch();
    const start = this.i;
    this.i++;
    if (q === "'") {
      let out = '';
      for (;;) {
        if (this.eof()) this.incomplete();
        if (this.ch() === "'") {
          if (this.peek() === "'") {
            out += "'";
            this.i += 2;
            continue;
          }
          this.i++;
          return { t: 'str', v: out };
        }
        out += this.ch();
        this.i++;
      }
    }
    // find the end of the double-quoted string, honouring `" "" and $( ... )
    let depth = 0;
    for (;;) {
      if (this.eof()) this.incomplete();
      const ch = this.ch();
      if (ch === '`') {
        this.i += 2;
        continue;
      }
      if (ch === '$' && this.peek() === '(') {
        depth++;
        this.i += 2;
        continue;
      }
      if (depth > 0 && ch === ')') {
        depth--;
        this.i++;
        continue;
      }
      if (depth === 0 && ch === '"') {
        if (this.peek() === '"') {
          this.i += 2;
          continue;
        }
        this.i++;
        break;
      }
      this.i++;
    }
    return expandable(this.s.slice(start + 1, this.i - 1).replace(/""/g, '"'));
  }
}

function numVal(s: string): number {
  const m = /^(.*?)(kb|mb|gb|tb|pb)?$/i.exec(s)!;
  const base = /^0x/i.test(m[1]) ? parseInt(m[1], 16) : Number(m[1]);
  const mul = { kb: 1024, mb: 1024 ** 2, gb: 1024 ** 3, tb: 1024 ** 4, pb: 1024 ** 5 }[(m[2] ?? '').toLowerCase() as 'kb'] ?? 1;
  return base * mul;
}

const ESC: Record<string, string> = { n: '\n', t: '\t', r: '\r', '0': '\0', a: '\x07', b: '\b', e: '\x1b', f: '\f', v: '\v' };

/** "text $var $(expr) `n" → parts */
export function expandable(body: string): Expr {
  const parts: (string | Expr)[] = [];
  let lit = '';
  let i = 0;
  while (i < body.length) {
    const ch = body[i];
    if (ch === '`' && i + 1 < body.length) {
      const n = body[i + 1];
      lit += ESC[n] ?? n;
      i += 2;
      continue;
    }
    if (ch === '$') {
      if (body[i + 1] === '(') {
        // matching paren
        let d = 0;
        let j = i + 1;
        for (; j < body.length; j++) {
          if (body[j] === '(') d++;
          else if (body[j] === ')' && --d === 0) break;
        }
        if (lit) parts.push(lit), (lit = '');
        parts.push({ t: 'sub', body: parsePs(body.slice(i + 2, j)) });
        i = j + 1;
        continue;
      }
      const m = /^\$(\{[^}]+\}|(?:[A-Za-z]+:(?!:))?[\p{L}\d_]+|[_?^$])/u.exec(body.slice(i));
      if (m) {
        if (lit) parts.push(lit), (lit = '');
        const name = m[1].startsWith('{') ? m[1].slice(1, -1) : m[1];
        parts.push({ t: 'var', name });
        i += m[0].length;
        continue;
      }
    }
    lit += ch;
    i++;
  }
  if (lit) parts.push(lit);
  if (parts.every((p) => typeof p === 'string')) return { t: 'str', v: parts.join('') };
  return { t: 'xstr', parts };
}
