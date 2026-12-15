// Nushell: a shell whose pipelines carry structured values (lists, records, tables).
// The evaluator follows the Nushell book; error texts come from the Nushell sources
// (crates/nu-protocol/src/errors), drawn the way miette draws them.
import { Shell, Host, ShellOptions, IO, ExitSignal } from '../shell/shell';
import { simOsOf, unsimLine, unsimulated } from '../shell/unsim';
import { IncompleteInput } from '../shell/parser';
import { VFS } from '../shell/vfs';
import { parseNu, NuParseError, Block, Stmt, Elem, Expr, PathSeg, Span, Param, Arg, literal } from './parse';
import { NuVal, NOTHING, int, float, str, bool, list, rec, display, toText, toJs, typeName, items, equal, compare, isTable, rangeItems, fsize } from './value';
import { NU_COMMANDS, NuCtx, bindError } from './commands';

export const NU_VERSION = '0.117.0';

export class NuError extends Error {
  constructor(
    public code: string,
    message: string,
    public labels: { span: Span; text: string }[] = [],
    public help?: string,
    public status = 1,
  ) {
    super(message);
  }
}

bindError(NuError);

class BreakSig {}
class ContinueSig {}
class ReturnSig {
  constructor(public v: NuVal) {}
}

interface VarSlot {
  v: NuVal;
  mut: boolean;
}

export interface NuDef {
  params: Param[];
  body: Block;
  src: string;
}

let closureId = 1000;

export class NuShell extends Shell {
  scopes: Map<string, VarSlot>[] = [new Map()];
  env = new Map<string, NuVal>();
  defs = new Map<string, NuDef>();
  nuAliases = new Map<string, string>();
  /** REPL entry number (repl_entry #N in error messages) */
  entry = 0;
  src = '';
  lastExit = 0;
  /** a parse error leaves the line for editing */
  keepLine: string | null = null;
  width = 80;

  constructor(fs: VFS, opt: ShellOptions, host: Host) {
    super(fs, { ...opt, name: 'nu' as any }, host);
    this.vars.set('SHELL', '/usr/bin/nu');
    for (const [k, v] of this.vars) this.env.set(k, k === 'PATH' ? list(v.split(':').map(str)) : str(v));
    this.env.set('NU_VERSION', str(NU_VERSION));
    this.env.set('LAST_EXIT_CODE', int(0));
  }

  // ---------------------------------------------------------------- environment
  setEnv(k: string, v: NuVal) {
    this.env.set(k, v);
    const text = v.t === 'list' ? v.v.map(toText).join(':') : toText(v);
    this.vars.set(k, text);
    this.exported.add(k);
    if (k === 'PWD' && v.t === 'string') this.cwd = v.v;
  }

  getVarSlot(name: string): VarSlot | undefined {
    for (let i = this.scopes.length - 1; i >= 0; i--) {
      const s = this.scopes[i].get(name);
      if (s) return s;
    }
    return undefined;
  }

  /** a variable's value as plain JS data (lesson checks) */
  varJs(name: string): unknown {
    const v = this.getVarSlot(name)?.v;
    return v === undefined ? undefined : toJs(v);
  }

  // ---------------------------------------------------------------- run a line
  override check(src: string): void {
    try {
      parseNu(src);
    } catch (e) {
      if (e instanceof IncompleteInput) throw e;
    }
  }

  override async run(src: string, opts: { history?: boolean; tty?: boolean } = {}): Promise<number> {
    const tty = opts.tty !== false;
    for (const f of this.onStart) f(src);
    const outChunks: string[] = [];
    const errChunks: string[] = [];
    const origWrite = this.write;
    this.write = (s) => {
      outChunks.push(s);
      origWrite(s);
    };
    const err = (s: string) => {
      errChunks.push(s);
      this.write(s);
    };
    this.interrupted = false;
    this.keepLine = null;
    this.entry++;
    this.src = src;
    let code = 0;
    try {
      if (opts.history !== false && src.trim()) this.history.push(src);
      let block: Block;
      try {
        block = parseNu(src);
      } catch (e) {
        if (e instanceof IncompleteInput) {
          throw new NuError('nu::parser::unexpected_eof', 'Unexpected end of code.', [{ span: { s: src.length, e: src.length + 1 }, text: `expected closing ${e.expecting ?? ''}`.trim() }]);
        }
        throw e;
      }
      this.checkVars(block, new Set(this.allVarNames()));
      const io: IO = { stdin: '', out: this.write, err, isTTY: tty, inTTY: tty };
      const v = await this.evalBlock(block, NOTHING, io, true);
      const text = display(v, { width: this.width, color: tty });
      if (text) this.write(text);
      code = this.lastExit;
      this.lastExit = 0;
    } catch (e) {
      if (e instanceof ExitSignal) throw e;
      if (e instanceof NuError || e instanceof NuParseError) {
        err(this.renderError(e, tty));
        code = (e as any).status ?? 1;
      } else if (e instanceof BreakSig || e instanceof ContinueSig) code = 0;
      else if (e instanceof ReturnSig) {
        const text = display(e.v, { width: this.width, color: tty });
        if (text) this.write(text);
      } else if (e && (e as any).constructor?.name === 'Interrupt') code = 130;
      else {
        err(`Error: nu::shell::internal\n\n  × ${(e as Error).message}\n`);
        code = 1;
      }
    } finally {
      this.write = origWrite;
      this.lastCode = code;
      this.env.set('LAST_EXIT_CODE', int(code));
      const rec_ = { line: src, code, out: outChunks.join(''), err: errChunks.join('') };
      for (const f of this.onExec) f(rec_);
    }
    return code;
  }

  /** nu -c 'text' (tests): output as text, no colors */
  async runC(src: string, write: (s: string) => void): Promise<number> {
    const w = this.write;
    this.write = write;
    try {
      return await this.run(src, { history: false, tty: false });
    } finally {
      this.write = w;
    }
  }

  allVarNames(): string[] {
    const out = ['env', 'in', 'it', 'nu', 'true', 'false', 'null'];
    for (const s of this.scopes) out.push(...s.keys());
    return out;
  }

  /** variables are checked when the line is parsed, before anything runs */
  checkVars(b: Block, known: Set<string>) {
    const visitE = (e: Expr | null | undefined, k: Set<string>) => {
      if (!e) return;
      switch (e.k) {
        case 'var':
          if (!k.has(e.name)) throw new NuParseError('nu::parser::variable_not_found', 'Variable not found.', [{ span: { s: e.span.s, e: e.span.s + 1 + e.name.length }, text: 'variable not found.' }]);
          return;
        case 'interp':
          for (const p of e.parts) if (typeof p !== 'string') visitB(p, k);
          return;
        case 'list':
          e.items.forEach((x) => visitE(x, k));
          return;
        case 'table':
          e.cols.forEach((x) => visitE(x, k));
          e.rows.forEach((r) => r.forEach((x) => visitE(x, k)));
          return;
        case 'record':
          e.fields.forEach(([a, b]) => (visitE(a, k), visitE(b, k)));
          return;
        case 'closure':
          visitB(e.body, new Set([...k, ...e.params]));
          return;
        case 'sub':
        case 'block':
          visitB(e.body, k);
          return;
        case 'bin':
          visitE(e.l, k);
          visitE(e.r, k);
          return;
        case 'not':
        case 'neg':
          visitE(e.e, k);
          return;
        case 'range':
          visitE(e.from, k);
          visitE(e.to, k);
          return;
        case 'if':
          visitE(e.cond, k);
          visitB(e.then, k);
          if (Array.isArray(e.else)) visitB(e.else, k);
          else visitE(e.else as Expr | null, k);
          return;
      }
    };
    const visitElems = (els: Elem[], k: Set<string>) => {
      for (const el of els) {
        if (el.k === 'expr') visitE(el.e, k);
        else for (const a of el.args) visitE(a.k === 'pos' ? a.e : a.value, k);
      }
    };
    const visitB = (blk: Block, k: Set<string>) => {
      const local = new Set(k);
      for (const s of blk) {
        switch (s.k) {
          case 'let':
            visitElems(s.value, local);
            local.add(s.name);
            break;
          case 'assign':
            if (!local.has(s.name)) throw new NuParseError('nu::parser::variable_not_found', 'Variable not found.', [{ span: { s: s.nameSpan.s, e: s.nameSpan.s + 1 + s.name.length }, text: 'variable not found.' }]);
            visitElems(s.value, local);
            break;
          case 'def':
            visitB(s.body, new Set([...local, ...s.params.map((p) => p.name)]));
            break;
          case 'for':
            visitE(s.iter, local);
            visitB(s.body, new Set([...local, s.v]));
            break;
          case 'while':
            visitE(s.cond, local);
            visitB(s.body, local);
            break;
          case 'loop':
            visitB(s.body, local);
            break;
          case 'return':
            visitE(s.value, local);
            break;
          case 'pipe':
            visitElems(s.elems, local);
            break;
        }
      }
    };
    visitB(b, known);
    // assignment to a `let` variable is a parse error too
    const mutCheck = (blk: Block, muts: Map<string, boolean>) => {
      const m = new Map(muts);
      for (const s of blk) {
        if (s.k === 'let') m.set(s.name, s.mut);
        else if (s.k === 'assign' && m.get(s.name) === false) {
          throw new NuParseError('nu::parser::assignment_requires_mutable_variable', 'Assignment to an immutable variable.', [{ span: s.nameSpan, text: 'needs to be a mutable variable' }], 'declare the variable with `mut`, or shadow it again with `let`');
        } else if (s.k === 'for' || s.k === 'while' || s.k === 'loop') mutCheck(s.body, m);
      }
    };
    const outer = new Map<string, boolean>();
    for (const sc of this.scopes) for (const [k, v] of sc) outer.set(k, v.mut);
    mutCheck(b, outer);
  }

  // ---------------------------------------------------------------- errors
  renderError(e: NuError | NuParseError, color: boolean): string {
    const red = color ? '\x1b[31m' : '';
    const bold = color ? '\x1b[1m' : '';
    const mag = color ? '\x1b[35;1m' : '';
    const cyan = color ? '\x1b[36m' : '';
    const rs = color ? '\x1b[0m' : '';
    let out = `Error: ${red}${e.code}${rs}\n\n  ${red}×${rs} ${e.message}\n`;
    const labels = e.labels.filter((l) => l.span.s <= this.src.length);
    if (labels.length) {
      const src = this.src;
      const lineOf = (pos: number) => src.slice(0, pos).split('\n').length;
      const first = labels.reduce((a, b) => (a.span.s < b.span.s ? a : b));
      const ln = lineOf(first.span.s);
      const lineStart = src.lastIndexOf('\n', first.span.s - 1) + 1;
      const col = first.span.s - lineStart + 1;
      const lines = src.split('\n');
      const gw = String(Math.min(lines.length, ln + 1)).length;
      const gut = ' '.repeat(gw + 2);
      out += `${gut}╭─[${cyan}${bold}repl_entry #${this.entry}:${ln}:${col}${rs}]\n`;
      if (ln > 1) out += ` ${String(ln - 1).padStart(gw)} │ ${lines[ln - 2]}\n`;
      out += ` ${String(ln).padStart(gw)} │ ${lines[ln - 1]}\n`;
      // labels on this line, left to right
      const ls = labels
        .filter((l) => lineOf(l.span.s) === ln)
        .map((l) => {
          const s = l.span.s - lineStart;
          const len = Math.max(1, Math.min(l.span.e, lineStart + lines[ln - 1].length + 1) - l.span.s);
          return { s, len, mid: s + Math.floor(len / 2), text: l.text };
        })
        .sort((a, b) => a.s - b.s);
      let under = '';
      for (const l of ls) {
        under = under.padEnd(l.s, ' ');
        under += l.len === 1 ? '┬' : '─'.repeat(Math.floor(l.len / 2)) + '┬' + '─'.repeat(l.len - Math.floor(l.len / 2) - 1);
      }
      out += `${gut}· ${mag}${under}${rs}\n`;
      for (let i = ls.length - 1; i >= 0; i--) {
        let row = '';
        for (let j = 0; j < i; j++) row = row.padEnd(ls[j].mid, ' ') + '│';
        row = row.padEnd(ls[i].mid, ' ') + '╰── ' + ls[i].text;
        out += `${gut}· ${mag}${row}${rs}\n`;
      }
      if (ln < lines.length && lines[ln] !== undefined && labels.length) out += ` ${String(ln + 1).padStart(gw)} │ ${lines[ln]}\n`;
      out += `${gut}╰────\n`;
    }
    if (e.help) out += `${cyan}  help:${rs} ${wrapHelp(e.help)}\n`;
    return out;
  }

  // ---------------------------------------------------------------- evaluation
  async evalBlock(b: Block, input: NuVal, io: IO, top = false): Promise<NuVal> {
    let last: NuVal = NOTHING;
    for (let i = 0; i < b.length; i++) {
      const s = b[i];
      last = await this.evalStmt(s, i === 0 ? input : NOTHING, io, top && i === b.length - 1);
      if (i < b.length - 1 && top && last.t !== 'nothing' && s.k === 'pipe' && false) this.write(display(last, { width: this.width, color: io.isTTY }));
    }
    return last;
  }

  async evalStmt(s: Stmt, input: NuVal, io: IO, toTerm: boolean): Promise<NuVal> {
    if (this.interrupted) throw new (class Interrupt extends Error {})();
    switch (s.k) {
      case 'let': {
        const v = await this.evalPipeline(s.value, input, io, false);
        this.scopes[this.scopes.length - 1].set(s.name, { v, mut: s.mut });
        return NOTHING;
      }
      case 'assign': {
        const rhs = await this.evalPipeline(s.value, NOTHING, io, false);
        if (s.name === 'env' && s.path.length) {
          // $env.NAME = value (and $env.NAME.field = value)
          const k = String(s.path[0].key);
          const old = this.env.get(k);
          let nv = rhs;
          if (s.op !== '=') nv = this.binop(s.op.slice(0, -1), old ?? NOTHING, rhs, s.span, s.span, s.span);
          if (s.path.length > 1) nv = setPath(old ?? rec({}), s.path.slice(1).map((p) => p.key), nv);
          this.setEnv(k, nv);
          return NOTHING;
        }
        const slot = this.getVarSlot(s.name)!;
        let nv = rhs;
        if (s.op !== '=') nv = this.binop(s.op.slice(0, -1), slot.v, rhs, s.span, s.span, s.span);
        if (s.path.length) slot.v = setPath(slot.v, s.path.map((p) => p.key), nv);
        else slot.v = nv;
        return NOTHING;
      }
      case 'def':
        this.defs.set(s.name, { params: s.params, body: s.body, src: s.src });
        return NOTHING;
      case 'alias':
        this.nuAliases.set(s.name, s.value);
        return NOTHING;
      case 'for': {
        const it = await this.evalExpr(s.iter, io);
        const arr = items(it) ?? [it];
        for (const x of arr) {
          this.scopes.push(new Map([[s.v, { v: x, mut: false }]]));
          try {
            await this.evalBlock(s.body, NOTHING, io);
          } catch (e) {
            if (e instanceof BreakSig) break;
            if (!(e instanceof ContinueSig)) throw e;
          } finally {
            this.scopes.pop();
          }
        }
        return NOTHING;
      }
      case 'while':
      case 'loop': {
        let guard = 0;
        while (s.k === 'loop' || truthy(await this.evalExpr(s.cond, io))) {
          if (++guard > 100000 || this.interrupted) break;
          this.scopes.push(new Map());
          try {
            await this.evalBlock(s.body, NOTHING, io);
          } catch (e) {
            if (e instanceof BreakSig) break;
            if (!(e instanceof ContinueSig)) throw e;
          } finally {
            this.scopes.pop();
          }
        }
        return NOTHING;
      }
      case 'break':
        throw new BreakSig();
      case 'continue':
        throw new ContinueSig();
      case 'return':
        throw new ReturnSig(s.value ? await this.evalExpr(s.value, io) : NOTHING);
      case 'pipe':
        return this.evalPipeline(s.elems, input, io, toTerm);
    }
  }

  async evalPipeline(elems: Elem[], input: NuVal, io: IO, toTerm: boolean): Promise<NuVal> {
    let v = input;
    for (let i = 0; i < elems.length; i++) {
      const el = elems[i];
      const last = i === elems.length - 1;
      if (el.k === 'expr') {
        this.scopes.push(new Map([['in', { v, mut: false }]]));
        try {
          v = await this.evalExpr(el.e, io);
        } finally {
          this.scopes.pop();
        }
      } else v = await this.callCmd(el, v, io, toTerm && last);
    }
    return v;
  }

  async evalArgs(el: Extract<Elem, { k: 'cmd' }>, io: IO) {
    const pos: NuVal[] = [];
    const posSpans: Span[] = [];
    const flags = new Map<string, NuVal | true>();
    const flagSpans = new Map<string, Span>();
    for (const a of el.args) {
      if (a.k === 'flag') {
        flags.set(a.name, a.value ? await this.evalExpr(a.value, io) : true);
        flagSpans.set(a.name, a.span);
      } else {
        // `where` runs its condition once for each row (see commands.ts)
        pos.push(el.name === 'where' && a.e.k !== 'closure' ? NOTHING : await this.evalExpr(a.e, io));
        posSpans.push(a.span);
      }
    }
    return { pos, posSpans, flags, flagSpans };
  }

  async callCmd(el: Extract<Elem, { k: 'cmd' }>, input: NuVal, io: IO, toTerm: boolean): Promise<NuVal> {
    const name = el.name;
    if (!el.external) {
      const alias = this.nuAliases.get(name);
      if (alias) {
        const extra = this.src.slice(el.nameSpan.e, el.span.e);
        const blk = parseNu(alias + extra);
        return this.evalBlock(blk, input, io);
      }
      const def = this.defs.get(name);
      if (def) return this.callNuDef(name, def, el, input, io);
      const cmd = NU_COMMANDS[name];
      if (cmd) {
        const { pos, posSpans, flags, flagSpans } = await this.evalArgs(el, io);
        if (flags.has('help') || flags.has('h')) {
          const h = NU_COMMANDS.help;
          return h(this.ctx(el, input, io, [str(name)], [el.nameSpan], new Map(), new Map(), toTerm));
        }
        return cmd(this.ctx(el, input, io, pos, posSpans, flags, flagSpans, toTerm));
      }
    }
    return this.external(el, input, io, toTerm);
  }

  ctx(el: Extract<Elem, { k: 'cmd' }>, input: NuVal, io: IO, pos: NuVal[], posSpans: Span[], flags: Map<string, NuVal | true>, flagSpans: Map<string, Span>, toTerm: boolean): NuCtx {
    return {
      sh: this,
      input,
      pos,
      posSpans,
      flags,
      flagSpans,
      span: el.nameSpan,
      callSpan: el.span,
      io,
      toTerm,
      el,
    };
  }

  async callNuDef(name: string, def: NuDef, el: Extract<Elem, { k: 'cmd' }>, input: NuVal, io: IO): Promise<NuVal> {
    const { pos, flags } = await this.evalArgs(el, io);
    const scope = new Map<string, VarSlot>();
    let k = 0;
    for (const p of def.params) {
      if (p.flag) {
        const f = flags.get(p.flag);
        scope.set(p.name.replace(/-/g, '_'), { v: f === undefined ? (p.def ? await this.evalExpr(p.def, io) : bool(false)) : f === true ? bool(true) : f, mut: false });
        continue;
      }
      if (p.rest) {
        scope.set(p.name, { v: list(pos.slice(k)), mut: false });
        k = pos.length;
        continue;
      }
      if (k < pos.length) scope.set(p.name, { v: pos[k++], mut: false });
      else if (p.optional) scope.set(p.name, { v: p.def ? await this.evalExpr(p.def, io) : NOTHING, mut: false });
      else
        throw new NuError('nu::parser::missing_positional', 'Missing required positional argument.', [{ span: { s: el.span.e, e: el.span.e + 1 }, text: `missing ${p.name}` }], `Usage: ${name} <${p.name}>`);
    }
    if (k < pos.length) {
      const a = el.args.filter((x) => x.k === 'pos')[k];
      throw new NuParseError('nu::parser::extra_positional', 'Extra positional argument.', [{ span: a.span, text: 'extra positional argument' }], `Usage: ${name} ${def.params.map((p) => `<${p.name}>`).join(' ')}`);
    }
    scope.set('in', { v: input, mut: false });
    this.scopes.push(scope);
    try {
      return await this.evalBlock(def.body, input, io);
    } catch (e) {
      if (e instanceof ReturnSig) return e.v;
      throw e;
    } finally {
      this.scopes.pop();
    }
  }

  /** a program from PATH: values become text on its stdin, its stdout becomes a string */
  async external(el: Extract<Elem, { k: 'cmd' }>, input: NuVal, io: IO, toTerm: boolean): Promise<NuVal> {
    const name = el.name;
    const r = this.resolveCommand(name);
    const isProgram = r && (r.kind === 'script' || (r.kind === 'def' && !r.def.builtin));
    if (!isProgram && unsimulated(simOsOf(this.opt), name)) {
      throw new NuError('nu::shell::external_command', 'External command failed', [{ span: el.nameSpan, text: `\`${name}\` is a real program` }], unsimLine(name).trim());
    }
    if (!isProgram) {
      const help = `\`${name}\` is neither a Nushell built-in or a known external command`;
      throw new NuError('nu::shell::external_command', 'External command failed', [{ span: el.nameSpan, text: `Command \`${name}\` not found` }], help);
    }
    const args: string[] = [];
    for (const a of el.args) {
      if (a.k === 'flag') args.push(this.src.slice(a.span.s, a.span.e));
      else {
        const v = await this.evalExpr(a.e, io);
        const it = items(v);
        if (it) args.push(...it.map(toText));
        else args.push(toText(v).replace(/^~(?=\/|$)/, this.opt.home));
      }
    }
    // globs in bare words
    const expanded: string[] = [];
    for (const a of args) {
      if (/[*?]/.test(a)) {
        const m = this.globNames(a);
        expanded.push(...(m.length ? m : [a]));
      } else expanded.push(a);
    }
    const stdin = input.t === 'nothing' ? '' : input.t === 'string' ? input.v : isTable(input) || input.t === 'list' || input.t === 'record' ? display(input, { width: this.width, color: false }) : toText(input) + '\n';
    let out = '';
    const sub: IO = {
      stdin,
      out: toTerm ? io.out : (s) => (out += s),
      err: io.err,
      isTTY: toTerm && io.isTTY,
      inTTY: input.t === 'nothing' && io.inTTY,
    };
    const code = await super.invoke([name, ...expanded], sub);
    this.lastExit = code;
    if (toTerm) return NOTHING;
    return str(out);
  }

  globNames(pattern: string): string[] {
    const dir = pattern.includes('/') ? pattern.slice(0, pattern.lastIndexOf('/') + 1) : '';
    const base = pattern.slice(dir.length);
    const node = this.fs.lookup(this.abs(dir || '.'));
    if (node?.type !== 'dir') return [];
    const rx = new RegExp('^' + base.replace(/[.+^${}()|\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$');
    return [...node.children!.keys()].filter((n) => rx.test(n) && (!n.startsWith('.') || base.startsWith('.'))).sort().map((n) => dir + n);
  }

  async evalExpr(e: Expr, io: IO, rowCond = false): Promise<NuVal> {
    switch (e.k) {
      case 'lit':
        return e.v;
      case 'interp': {
        let s = '';
        for (const p of e.parts) s += typeof p === 'string' ? p : toText(await this.evalBlock(p, NOTHING, io));
        return str(s);
      }
      case 'var': {
        let v: NuVal;
        if (e.name === 'env') v = rec([...this.env]);
        else if (e.name === 'nu') v = rec({ 'home-path': str(this.opt.home), 'config-path': str(`${this.opt.home}/.config/nushell/config.nu`), 'current-exe': str('/usr/bin/nu'), pid: int(this.pid), os_info: rec({ name: str('linux'), arch: str('x86_64'), family: str('unix') }) });
        else {
          const slot = this.getVarSlot(e.name);
          if (!slot) throw new NuError('nu::shell::variable_not_found', 'Variable not found', [{ span: e.span, text: 'variable not found' }]);
          v = slot.v;
        }
        return this.follow(v, e.path, e.span);
      }
      case 'col': {
        const it = this.getVarSlot('it')?.v ?? NOTHING;
        return this.follow(it, [{ key: e.name, optional: false, span: e.span }, ...e.path], e.span);
      }
      case 'list': {
        const out: NuVal[] = [];
        for (const x of e.items) out.push(await this.evalExpr(x, io));
        return list(out);
      }
      case 'table': {
        const cols = await Promise.all(e.cols.map((c) => this.evalExpr(c, io)));
        const rows: NuVal[] = [];
        for (const r of e.rows) {
          const vals: NuVal[] = [];
          for (const x of r) vals.push(await this.evalExpr(x, io));
          rows.push(rec(cols.map((c, i) => [toText(c), vals[i] ?? NOTHING] as [string, NuVal])));
        }
        return list(rows);
      }
      case 'record': {
        const m: [string, NuVal][] = [];
        for (const [k, v] of e.fields) m.push([toText(await this.evalExpr(k, io)), await this.evalExpr(v, io)]);
        return rec(m);
      }
      case 'closure':
        return { t: 'closure', params: e.params, body: { block: e.body, scopes: [...this.scopes] }, src: e.src, id: closureId++ };
      case 'sub': {
        this.scopes.push(new Map());
        let v: NuVal;
        try {
          v = await this.evalBlock(e.body, this.getVarSlot('in')?.v ?? NOTHING, io);
        } finally {
          this.scopes.pop();
        }
        return this.follow(v, e.path, e.span);
      }
      case 'block':
        return this.evalBlock(e.body, NOTHING, io);
      case 'not': {
        const v = await this.evalExpr(e.e, io, rowCond);
        if (v.t !== 'bool') throw new NuError('nu::shell::type_mismatch', 'Type mismatch.', [{ span: e.e.span, text: `expected bool, found ${typeName(v)}` }]);
        return bool(!v.v);
      }
      case 'neg': {
        const v = await this.evalExpr(e.e, io);
        return v.t === 'float' ? float(-v.v) : int(-(v as any).v);
      }
      case 'range': {
        const a = e.from ? await this.evalExpr(e.from, io) : int(0);
        const b = e.to ? await this.evalExpr(e.to, io) : int(Infinity);
        const from = (a as any).v as number;
        let to = (b as any).v as number;
        if (!e.incl) to += from <= to ? -1 : 1;
        return { t: 'range', from, to, step: from <= to ? 1 : -1 };
      }
      case 'if': {
        const c = await this.evalExpr(e.cond, io);
        if (c.t !== 'bool') throw new NuError('nu::shell::type_mismatch', 'Type mismatch.', [{ span: e.cond.span, text: `expected bool, found ${typeName(c)}` }]);
        if (c.v) return this.scoped(() => this.evalBlock(e.then, NOTHING, io));
        if (!e.else) return NOTHING;
        if (Array.isArray(e.else)) return this.scoped(() => this.evalBlock(e.else as Block, NOTHING, io));
        return this.evalExpr(e.else as Expr, io);
      }
      case 'bin': {
        if (e.op === 'and' || e.op === 'or') {
          const l = await this.evalExpr(e.l, io, rowCond);
          if (l.t !== 'bool') throw this.typeErr(e, l, l);
          if (e.op === 'and' && !l.v) return bool(false);
          if (e.op === 'or' && l.v) return bool(true);
          const r = await this.evalExpr(e.r, io, rowCond);
          if (r.t !== 'bool') throw this.typeErr(e, l, r);
          return r;
        }
        const l = await this.evalExpr(e.l, io, rowCond);
        const r = await this.evalExpr(e.r, io, rowCond);
        return this.binop(e.op, l, r, e.opSpan, e.l.span, e.r.span);
      }
    }
  }

  async scoped<T>(f: () => Promise<T>): Promise<T> {
    this.scopes.push(new Map());
    try {
      return await f();
    } finally {
      this.scopes.pop();
    }
  }

  typeErr(e: Extract<Expr, { k: 'bin' }>, l: NuVal, r: NuVal) {
    return new NuError(
      'nu::shell::operator_incompatible_types',
      `Types '${typeName(l)}' and '${typeName(r)}' are not compatible for the '${e.op}' operator.`,
      [
        { span: e.l.span, text: typeName(l) },
        { span: e.opSpan, text: `does not operate between '${typeName(l)}' and '${typeName(r)}'` },
        { span: e.r.span, text: typeName(r) },
      ],
    );
  }

  binop(op: string, l: NuVal, r: NuVal, opSpan: Span, ls: Span, rs: Span): NuVal {
    const num = (x: NuVal) => x.t === 'int' || x.t === 'float';
    const incompatible = () =>
      new NuError(
        'nu::shell::operator_incompatible_types',
        `Types '${typeName(l)}' and '${typeName(r)}' are not compatible for the '${op}' operator.`,
        [
          { span: ls, text: typeName(l) },
          { span: opSpan, text: `does not operate between '${typeName(l)}' and '${typeName(r)}'` },
          { span: rs, text: typeName(r) },
        ],
      );
    const numRes = (v: number, isFloat: boolean) => (isFloat ? float(v) : int(v));
    switch (op) {
      case '+':
      case '-':
      case '*': {
        if (num(l) && num(r)) {
          const a = (l as any).v;
          const b = (r as any).v;
          const v = op === '+' ? a + b : op === '-' ? a - b : a * b;
          return numRes(v, l.t === 'float' || r.t === 'float');
        }
        if (op === '+' && l.t === 'string' && r.t === 'string') return str(l.v + r.v);
        if (l.t === 'filesize' && r.t === 'filesize' && op !== '*') return fsize(op === '+' ? l.v + r.v : l.v - r.v);
        if (op === '*' && l.t === 'filesize' && num(r)) return fsize(l.v * (r as any).v);
        if (l.t === 'duration' && r.t === 'duration' && op !== '*') return { t: 'duration', v: op === '+' ? l.v + r.v : l.v - r.v };
        if (l.t === 'date' && r.t === 'duration') return { t: 'date', v: l.v + (op === '-' ? -1 : 1) * (r.v / 1e6) };
        if (op === '*' && l.t === 'string' && r.t === 'int') return str(l.v.repeat(Math.max(0, r.v)));
        throw incompatible();
      }
      case '/':
      case '//':
      case 'mod': {
        if (num(l) && num(r)) {
          const a = (l as any).v;
          const b = (r as any).v;
          if (b === 0) throw new NuError('nu::shell::division_by_zero', 'Division by zero.', [{ span: rs, text: 'division by zero' }]);
          if (op === '/') return l.t === 'int' && r.t === 'int' && a % b === 0 ? int(a / b) : float(a / b);
          if (op === '//') return numRes(Math.floor(a / b), l.t === 'float' || r.t === 'float');
          return numRes(((a % b) + b) % b, l.t === 'float' || r.t === 'float');
        }
        if (l.t === 'filesize' && num(r) && op === '/') return fsize(l.v / (r as any).v);
        if (l.t === 'filesize' && r.t === 'filesize' && op === '/') return float(l.v / r.v);
        throw incompatible();
      }
      case '**':
        if (num(l) && num(r)) return numRes(Math.pow((l as any).v, (r as any).v), l.t === 'float' || r.t === 'float' || (r as any).v < 0);
        throw incompatible();
      case '++': {
        const a = items(l);
        const b = items(r);
        if (a && b) return list([...a, ...b]);
        if (l.t === 'string' && r.t === 'string') return str(l.v + r.v);
        if (a) return list([...a, r]);
        if (b) return list([l, ...b]);
        throw incompatible();
      }
      case '==':
        return bool(equal(l, r));
      case '!=':
        return bool(!equal(l, r));
      case '<':
      case '>':
      case '<=':
      case '>=': {
        const comparable = (num(l) && num(r)) || l.t === r.t;
        if (!comparable) throw incompatible();
        const c = compare(l, r);
        return bool(op === '<' ? c < 0 : op === '>' ? c > 0 : op === '<=' ? c <= 0 : c >= 0);
      }
      case '=~':
      case '!~':
      case 'like':
      case 'not-like': {
        if (l.t !== 'string' || r.t !== 'string') throw incompatible();
        let m: boolean;
        try {
          m = new RegExp(r.v).test(l.v);
        } catch {
          throw new NuError('nu::shell::incorrect_value', 'Incorrect value.', [{ span: rs, text: 'invalid regex' }]);
        }
        return bool(op === '=~' || op === 'like' ? m : !m);
      }
      case 'in':
      case 'not-in': {
        let m: boolean;
        const b = items(r);
        if (b) m = b.some((x) => equal(x, l));
        else if (r.t === 'string' && l.t === 'string') m = r.v.includes(l.v);
        else if (r.t === 'record' && l.t === 'string') m = r.v.has(l.v);
        else throw incompatible();
        return bool(op === 'in' ? m : !m);
      }
      case 'starts-with':
      case 'ends-with':
        if (l.t !== 'string' || r.t !== 'string') throw incompatible();
        return bool(op === 'starts-with' ? l.v.startsWith(r.v) : l.v.endsWith(r.v));
      case 'xor':
        if (l.t !== 'bool' || r.t !== 'bool') throw incompatible();
        return bool(l.v !== r.v);
      case 'bit-and':
      case 'bit-or':
      case 'bit-xor':
        if (l.t !== 'int' || r.t !== 'int') throw incompatible();
        return int(op === 'bit-and' ? l.v & r.v : op === 'bit-or' ? l.v | r.v : l.v ^ r.v);
    }
    throw incompatible();
  }

  /** a cell path: .name or .0 */
  follow(v: NuVal, path: PathSeg[], src: Span): NuVal {
    for (const seg of path) {
      v = this.getPath(v, seg, src);
    }
    return v;
  }

  getPath(v: NuVal, seg: PathSeg, src: Span): NuVal {
    const k = seg.key;
    const arr = items(v);
    if (typeof k === 'number') {
      if (arr) {
        if (k >= arr.length) {
          if (seg.optional) return NOTHING;
          throw new NuError('nu::shell::access_beyond_end', `Row number too large (max: ${arr.length - 1}).`, [{ span: seg.span, text: `index too large (max: ${arr.length - 1})` }]);
        }
        return arr[k];
      }
      if (v.t === 'record' && v.v.has(String(k))) return v.v.get(String(k))!;
      if (seg.optional) return NOTHING;
      throw new NuError('nu::shell::incompatible_path_access', 'Data cannot be accessed with a cell path', [{ span: seg.span, text: `${typeName(v, false)} doesn't support cell paths` }]);
    }
    if (v.t === 'record') {
      if (v.v.has(k)) return v.v.get(k)!;
      if (seg.optional) return NOTHING;
      throw new NuError('nu::shell::column_not_found', `Cannot find column '${k}'`, [{ span: seg.span, text: `column '${k}' is missing in one or more values` }, ...(src.s !== seg.span.s ? [{ span: src, text: 'value originates here' }] : [])], `If some rows have this column, try using '${k}?' for optional access, or pre-fill using the \`default\` command`);
    }
    if (arr) {
      if (arr.length && arr.every((x) => x.t === 'record' && x.v.has(k))) return list(arr.map((x) => (x as any).v.get(k)));
      if (seg.optional) return list(arr.map((x) => (x.t === 'record' ? x.v.get(k) ?? NOTHING : NOTHING)));
      throw new NuError('nu::shell::column_not_found', `Cannot find column '${k}'`, [{ span: seg.span, text: `column '${k}' is missing in one or more values` }], `If some rows have this column, try using '${k}?' for optional access, or pre-fill using the \`default\` command`);
    }
    if (seg.optional) return NOTHING;
    throw new NuError('nu::shell::incompatible_path_access', 'Data cannot be accessed with a cell path', [{ span: seg.span, text: `${typeName(v, false)} doesn't support cell paths` }]);
  }

  /** run a closure with arguments; $in is the input */
  async callClosure(c: NuVal, args: NuVal[], input: NuVal, io: IO): Promise<NuVal> {
    if (c.t !== 'closure') throw new NuError('nu::shell::type_mismatch', 'Type mismatch.', [], 'expected closure');
    const body = c.body as { block: Block; scopes: Map<string, VarSlot>[] };
    const saved = this.scopes;
    const scope = new Map<string, VarSlot>([['in', { v: input, mut: false }], ['it', { v: input, mut: false }]]);
    c.params.forEach((p, i) => scope.set(p.replace(/^\$/, ''), { v: args[i] ?? NOTHING, mut: false }));
    this.scopes = [...body.scopes, scope];
    try {
      return await this.evalBlock(body.block, input, io);
    } catch (e) {
      if (e instanceof ReturnSig) return e.v;
      throw e;
    } finally {
      this.scopes = saved;
    }
  }

  // ---------------------------------------------------------------- prompt
  promptText(): string {
    const p = this.tildify(this.cwd);
    return `\x1b[1;${this.root ? '31' : '32'}m${p}\x1b[0m> `;
  }

  /** the right prompt: the exit code (if not 0) and the date, as in the default config */
  rightPrompt(now = new Date()): string {
    const pad = (n: number) => String(n).padStart(2, '0');
    const d = `${pad(now.getMonth() + 1)}/${pad(now.getDate())}/${pad(now.getFullYear() % 100)} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
    const colored = '\x1b[35m' + d.replace(/([/:])/g, '\x1b[32m$1\x1b[35m') + '\x1b[0m';
    const code = this.lastCode ? `\x1b[1;31m${this.lastCode}\x1b[0m ` : '';
    return code + colored;
  }

  titleText(): string {
    return this.tildify(this.cwd);
  }

  /** the welcome banner (std banner, default config) */
  banner(): string {
    const g = '\x1b[32m';
    const p = '\x1b[35m';
    const b = '\x1b[1m';
    const r = '\x1b[0m';
    const first = Date.UTC(2019, 4, 10, 16, 59, 12);
    const ms = Date.now() - first;
    const yrs = Math.floor(ms / (365.25 * 864e5));
    const rest = ms - yrs * 365.25 * 864e5;
    const months = Math.floor(rest / (30.44 * 864e5));
    const days = Math.floor((rest - months * 30.44 * 864e5) / 864e5);
    return (
      `${g}     __  ,${r}\n` +
      `${g} .--()°'.' ${r}Welcome to ${g}Nushell${r},\n` +
      `${g}'|, . ,'   ${r}based on the ${g}nu${r} language,\n` +
      `${g} !_-(_\\    ${r}where all data is structured!\n\n` +
      `Version: ${g}${NU_VERSION} (x86_64-unknown-linux-gnu)${r}\n` +
      `Please join our ${p}Discord${r} community at ${p}https://discord.gg/NtAbbGn${r}\n` +
      `Our ${g}${b}GitHub${r} repository is at ${g}${b}https://github.com/nushell/nushell${r}\n` +
      `Our ${p}Documentation${r} is located at ${p}https://nushell.sh${r}\n` +
      `And the ${g}Latest Nushell News${r} at ${g}https://nushell.sh/blog/${r}\n` +
      `Learn how to remove this at: ${p}https://nushell.sh/book/configuration.html#remove-welcome-message${r}\n\n` +
      `It's been this long since ${g}Nushell${r}'s first commit:\n` +
      `${yrs}yrs ${months}months ${days}days\n\n` +
      `${g}${b}Startup Time: ${r}38ms\n`
    );
  }
}

export function truthy(v: NuVal): boolean {
  return v.t === 'bool' ? v.v : false;
}

function setPath(v: NuVal, keys: (string | number)[], nv: NuVal): NuVal {
  if (!keys.length) return nv;
  const [k, ...rest] = keys;
  if (v.t === 'record') {
    const m = new Map(v.v);
    m.set(String(k), setPath(m.get(String(k)) ?? NOTHING, rest, nv));
    return { t: 'record', v: m };
  }
  if (v.t === 'list' && typeof k === 'number') {
    const a = [...v.v];
    a[k] = setPath(a[k] ?? NOTHING, rest, nv);
    return list(a);
  }
  return v;
}

function wrapHelp(s: string): string {
  // miette wraps help text near 80 columns, the next lines start under the text
  const words = s.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > 72 && cur) {
      lines.push(cur);
      cur = w;
    } else cur = (cur + ' ' + w).trim();
  }
  if (cur) lines.push(cur);
  return lines.join('\n        ');
}

export { literal, rangeItems, isTable };
export type { Arg };
