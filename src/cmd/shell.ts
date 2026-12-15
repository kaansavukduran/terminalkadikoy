// cmd.exe: the Windows Command Prompt.
// Parsing follows cmd's own order: %VAR% expansion on the whole line first,
// then & && || | ( ) and redirections. Texts are checked against real Windows
// output in tests/win-parity/golden.json.
import type { Host, ExecRecord } from '../shell/shell';
import { unsimLine, unsimulated } from '../shell/unsim';
import type { VFS, VNode } from '../shell/vfs';
import { IncompleteInput } from '../shell/parser';
import { PsExit } from '../pwsh/shell';
import { toWin, toInternal, DriveError, isHidden, childCI } from '../pwsh/paths';
import { COMMANDS, type Io } from './commands';
import { WIN_VERSION, pad2, dateText, isReadOnly, cmdWild, splitArgs } from './util';
export { WIN_VERSION, dateText, isReadOnly, cmdWild, splitArgs };

export class Interrupted {}
/** `exit /b` and the end of a batch file */
class BatchEnd {
  constructor(public code: number) {}
}
/** `goto label` anywhere in a batch line (also after `if` or `&&`) */
export class BatchGoto {
  constructor(public label: string) {}
}

type Redir = { fd: 0 | 1 | 2; append: boolean; target: string; dup?: 1 | 2 };
export type Node =
  | { t: 'seq'; items: { op: '&' | '&&' | '||'; n: Node }[] }
  | { t: 'pipe'; cmds: Node[] }
  | { t: 'simple'; text: string; redirs: Redir[]; quiet: boolean }
  | { t: 'group'; body: Node; redirs: Redir[] }
  | { t: 'if'; ci: boolean; not: boolean; cond: Cond; then: Node; else?: Node }
  | { t: 'for'; mode: string; root: string; opts: string; v: string; set: string; body: string };
type Cond =
  | { k: 'exist'; path: string }
  | { k: 'defined'; name: string }
  | { k: 'errorlevel'; n: number }
  | { k: 'cmp'; a: string; op: string; b: string };

export class CmdSyntax extends Error {}

// ------------------------------------------------------------------ parser
class Parser {
  i = 0;
  depth = 0;
  constructor(public s: string) {}
  eof() {
    return this.i >= this.s.length;
  }
  ws() {
    while (!this.eof() && (this.s[this.i] === ' ' || this.s[this.i] === '\t')) this.i++;
  }
  seq(): Node {
    const items: { op: '&' | '&&' | '||'; n: Node }[] = [];
    let op: '&' | '&&' | '||' = '&';
    for (;;) {
      this.ws();
      if (this.eof()) break;
      const c = this.s[this.i];
      if (c === ')' && this.depth > 0) break;
      if (c === '\n' || c === '\r') {
        this.i++;
        op = '&';
        continue;
      }
      if (c === '&' || c === '|') {
        // an operator with no command before it
        if (!items.length || items[items.length - 1].op === op) throw new CmdSyntax(this.s.slice(this.i, this.s[this.i + 1] === c ? this.i + 2 : this.i + 1));
      }
      items.push({ op, n: this.pipe() });
      this.ws();
      if (this.eof()) break;
      if (this.s.startsWith('&&', this.i)) {
        op = '&&';
        this.i += 2;
      } else if (this.s.startsWith('||', this.i)) {
        op = '||';
        this.i += 2;
      } else if (this.s[this.i] === '&') {
        op = '&';
        this.i++;
      } else if (this.s[this.i] === '\n' || this.s[this.i] === '\r') {
        op = '&';
      } else break;
      this.ws();
      if (this.eof() || (this.s[this.i] === ')' && this.depth > 0)) {
        if (op !== '&') throw new CmdSyntax(op);
      }
    }
    return { t: 'seq', items };
  }
  pipe(): Node {
    const cmds = [this.cmd()];
    for (;;) {
      this.ws();
      if (this.s[this.i] === '|' && this.s[this.i + 1] !== '|') {
        this.i++;
        this.ws();
        if (this.eof() || '&|)'.includes(this.s[this.i])) throw new CmdSyntax('|');
        cmds.push(this.cmd());
      } else break;
    }
    return cmds.length === 1 ? cmds[0] : { t: 'pipe', cmds };
  }
  word(): string {
    // one argument for if/for: a quoted string or text up to a space
    this.ws();
    const st = this.i;
    if (this.s[this.i] === '"') {
      const e = this.s.indexOf('"', this.i + 1);
      this.i = e < 0 ? this.s.length : e + 1;
      return this.s.slice(st, this.i);
    }
    while (!this.eof() && !/[\s&|()]/.test(this.s[this.i]) && !this.s.startsWith('==', this.i)) this.i++;
    return this.s.slice(st, this.i);
  }
  kw(name: string): boolean {
    const re = new RegExp(`^${name}(?=[\\s(]|$)`, 'i');
    if (re.test(this.s.slice(this.i))) {
      this.i += name.length;
      return true;
    }
    return false;
  }
  cmd(): Node {
    this.ws();
    let quiet = false;
    while (this.s[this.i] === '@') {
      quiet = true;
      this.i++;
      this.ws();
    }
    if (this.s[this.i] === '(') {
      this.i++;
      this.depth++;
      const body = this.seq();
      this.depth--;
      if (this.s[this.i] !== ')') throw new IncompleteInput();
      this.i++;
      // only redirections may follow a block; `else` is read by if
      const redirs: Redir[] = [];
      for (;;) {
        const save = this.i;
        this.ws();
        if (!/^[012]?(>>|>|<)/.test(this.s.slice(this.i))) {
          this.i = save;
          break;
        }
        this.simpleRedir(redirs);
      }
      return { t: 'group', body, redirs };
    }
    const help = /^(if|for)\s+\/\?/i.test(this.s.slice(this.i));
    if (!help && this.kw('if')) return this.ifCmd();
    if (!help && this.kw('for')) return this.forCmd();
    const redirs: Redir[] = [];
    const text = this.simpleText(redirs);
    return { t: 'simple', text, redirs, quiet };
  }
  ifCmd(): Node {
    let ci = false;
    let not = false;
    this.ws();
    if (/^\/i\s/i.test(this.s.slice(this.i))) {
      ci = true;
      this.i += 2;
      this.ws();
    }
    if (this.kw('not')) {
      not = true;
      this.ws();
    }
    let cond: Cond;
    if (this.kw('exist')) cond = { k: 'exist', path: this.word() };
    else if (this.kw('defined')) cond = { k: 'defined', name: this.word() };
    else if (this.kw('errorlevel')) cond = { k: 'errorlevel', n: Number(this.word()) };
    else {
      const a = this.word();
      this.ws();
      let op: string;
      if (this.s.startsWith('==', this.i)) {
        op = '==';
        this.i += 2;
      } else {
        const m = /^(EQU|NEQ|LSS|LEQ|GTR|GEQ)(?=\s)/i.exec(this.s.slice(this.i));
        if (!m || !a) throw new CmdSyntax(this.word() || 'if');
        op = m[1].toUpperCase();
        this.i += m[1].length;
      }
      const b = this.word();
      if (!b) throw new CmdSyntax('if');
      cond = { k: 'cmp', a, op, b };
    }
    this.ws();
    if (this.eof()) throw new CmdSyntax('if');
    let then: Node;
    let els: Node | undefined;
    if (this.s[this.i] === '(') {
      then = this.cmd();
      this.ws();
      if (this.kw('else')) {
        this.ws();
        els = this.s[this.i] === '(' ? this.cmd() : this.seq();
      }
    } else then = this.seq();
    return { t: 'if', ci, not, cond, then, else: els };
  }
  forCmd(): Node {
    this.ws();
    let mode = '';
    let root = '';
    let opts = '';
    const sw = /^\/([dlrf])(?=\s)/i.exec(this.s.slice(this.i));
    if (sw) {
      mode = sw[1].toLowerCase();
      this.i += 2;
      this.ws();
      if (mode === 'f' && this.s[this.i] === '"') opts = this.word().slice(1, -1);
      if (mode === 'r' && this.s[this.i] !== '%') root = this.word();
      this.ws();
    }
    const v = /^%%?([A-Za-z])/.exec(this.s.slice(this.i));
    if (!v) throw new CmdSyntax(this.word() || 'for');
    this.i += v[0].length;
    this.ws();
    if (!this.kw('in')) throw new CmdSyntax(this.word());
    this.ws();
    if (this.s[this.i] !== '(') throw new CmdSyntax(this.word());
    const close = matchParen(this.s, this.i);
    if (close < 0) throw new IncompleteInput();
    const set = this.s.slice(this.i + 1, close);
    this.i = close + 1;
    this.ws();
    if (!this.kw('do')) throw new CmdSyntax(this.word() || 'do');
    this.ws();
    if (this.eof()) throw new CmdSyntax('do');
    const st = this.i;
    // parse once to find where the body ends; it is parsed again for each item
    this.seq();
    return { t: 'for', mode, root, opts, v: v[1], set, body: this.s.slice(st, this.i) };
  }
  /** one redirection at the current place */
  simpleRedir(redirs: Redir[]) {
    const r = /^([012])?(>>|>|<)(&[12])?/.exec(this.s.slice(this.i))!;
    this.i += r[0].length;
    const fd = (r[1] ? Number(r[1]) : r[2] === '<' ? 0 : 1) as 0 | 1 | 2;
    if (r[3]) {
      redirs.push({ fd, append: false, target: '', dup: Number(r[3][1]) as 1 | 2 });
      return;
    }
    const t = this.word();
    if (!t) throw new CmdSyntax('newline');
    redirs.push({ fd, append: r[2] === '>>', target: t.replace(/"/g, '') });
  }
  /** text of a simple command; redirections are taken out, the spaces around them stay */
  simpleText(redirs: Redir[]): string {
    let out = '';
    let q = false;
    while (!this.eof()) {
      const c = this.s[this.i];
      if (!q) {
        if (c === '&' || c === '|' || c === '\n' || c === '\r') break;
        if (c === ')' && this.depth > 0) break;
        if (c === '^') {
          if (this.i + 1 < this.s.length) out += this.s[this.i + 1];
          this.i += 2;
          continue;
        }
        const r = /^([012])?(>>|>|<)(&[12])?/.exec(this.s.slice(this.i));
        const fdOk = !r?.[1] || !out || /\s$/.test(out);
        if (r && fdOk) {
          this.i += r[0].length;
          const op = r[2];
          const fd = (r[1] ? Number(r[1]) : op === '<' ? 0 : 1) as 0 | 1 | 2;
          if (r[3]) {
            redirs.push({ fd, append: false, target: '', dup: Number(r[3][1]) as 1 | 2 });
            continue;
          }
          this.ws();
          const t = this.word();
          if (!t) throw new CmdSyntax('newline');
          redirs.push({ fd, append: op === '>>', target: t.replace(/"/g, '') });
          continue;
        }
      }
      if (c === '"') q = !q;
      out += c;
      this.i++;
    }
    return out;
  }
}

function matchParen(s: string, open: number): number {
  let d = 0;
  let q = false;
  for (let i = open; i < s.length; i++) {
    const c = s[i];
    if (c === '"') q = !q;
    else if (q) continue;
    else if (c === '^') i++;
    else if (c === '(') d++;
    else if (c === ')' && --d === 0) return i;
  }
  return -1;
}

export function parseCmd(src: string): Node {
  const p = new Parser(src);
  const n = p.seq();
  p.ws();
  if (!p.eof()) {
    if (p.s[p.i] === ')') throw new CmdSyntax(')');
    throw new CmdSyntax(p.s.slice(p.i).split(/\s/)[0]);
  }
  return n;
}

// ------------------------------------------------------------------ the shell
export interface CmdProcess {
  name: string;
  pid: number;
  session: string;
  mem: number;
}

export class CmdShell {
  readonly name = 'cmd';
  opt: { name: string; flavor: string; user: string; host: string; home: string };
  fs: VFS;
  cwd: string;
  history: string[] = [];
  aliases = new Map<string, string>();
  funcs = new Map<string, unknown>();
  env = new Map<string, string>();
  write: (s: string) => void = () => {};
  host: Host;
  onExec: ((r: ExecRecord) => void)[] = [];
  onStart: ((line: string) => void)[] = [];
  lastCode = 0;
  errorlevel = 0;
  echoOn = true;
  interrupted = false;
  /** cls was the last command: no blank line before the prompt */
  cleared = false;
  title = 'Command Prompt';
  dirStack: string[] = [];
  processes: CmdProcess[];
  nextPid = 9100;
  demo = false;
  plainHome = false;
  batch: { args: string[] } | null = null;
  /** set by `call` for the batch file it starts */
  inCall = false;
  /** `color 0a` style console colors; null = the profile's own */
  color: string | null = null;
  envStack: Map<string, string>[] = [];
  /** cmd started inside cmd: exit closes only that one */
  nested = 0;

  constructor(fs: VFS, o: { user: string; host: string; home: string }, host: Host) {
    this.fs = fs;
    this.host = host;
    this.opt = { name: 'cmd', flavor: 'win', user: o.user, host: o.host, home: o.home };
    this.cwd = o.home;
    const winHome = toWin(o.home);
    const env: Record<string, string> = {
      ALLUSERSPROFILE: 'C:\\ProgramData',
      APPDATA: `${winHome}\\AppData\\Roaming`,
      CommonProgramFiles: 'C:\\Program Files\\Common Files',
      COMPUTERNAME: o.host,
      ComSpec: 'C:\\WINDOWS\\system32\\cmd.exe',
      HOMEDRIVE: 'C:',
      HOMEPATH: winHome.slice(2),
      LOCALAPPDATA: `${winHome}\\AppData\\Local`,
      LOGONSERVER: '\\\\' + o.host,
      NUMBER_OF_PROCESSORS: '8',
      OS: 'Windows_NT',
      Path: ['C:\\WINDOWS\\system32', 'C:\\WINDOWS', 'C:\\WINDOWS\\System32\\Wbem', 'C:\\WINDOWS\\System32\\WindowsPowerShell\\v1.0\\', 'C:\\WINDOWS\\System32\\OpenSSH\\', `${winHome}\\AppData\\Local\\Microsoft\\WindowsApps`].join(';') + ';',
      PATHEXT: '.COM;.EXE;.BAT;.CMD;.VBS;.VBE;.JS;.JSE;.WSF;.WSH;.MSC;.CPL',
      PROCESSOR_ARCHITECTURE: 'AMD64',
      ProgramData: 'C:\\ProgramData',
      ProgramFiles: 'C:\\Program Files',
      'ProgramFiles(x86)': 'C:\\Program Files (x86)',
      PROMPT: '$P$G',
      PUBLIC: 'C:\\Users\\Public',
      SystemDrive: 'C:',
      SystemRoot: 'C:\\WINDOWS',
      TEMP: `${winHome}\\AppData\\Local\\Temp`,
      TMP: `${winHome}\\AppData\\Local\\Temp`,
      USERDOMAIN: o.host,
      USERNAME: o.user,
      USERPROFILE: winHome,
      windir: 'C:\\WINDOWS',
    };
    for (const [k, v] of Object.entries(env)) this.env.set(k, v);
    const p = (name: string, pid: number, session: string, mem: number): CmdProcess => ({ name, pid, session, mem });
    this.processes = [
      p('System Idle Process', 0, 'Services', 8),
      p('System', 4, 'Services', 144),
      p('svchost.exe', 1012, 'Services', 19044),
      p('lsass.exe', 712, 'Services', 22940),
      p('explorer.exe', 6120, 'Console', 186724),
      p('msedge.exe', 7344, 'Console', 320276),
      p('Spotify.exe', 5236, 'Console', 246324),
      p('conhost.exe', 8120, 'Console', 12904),
      p('cmd.exe', 8164, 'Console', 5368),
    ];
  }

  // ---------------------------------------------------------------- paths and variables
  abs(p: string) {
    return toInternal(this.fs, p, this.cwd, this.opt.home);
  }
  tildify(p: string) {
    return toWin(p);
  }
  get winCwd() {
    return toWin(this.cwd);
  }
  getVar(name: string): string | undefined {
    const l = name.toLowerCase();
    if (l === 'path') return this.env.get('Path');
    for (const [k, v] of this.env) if (k.toLowerCase() === l) return v;
    return undefined;
  }
  setVar(name: string, value: string | null) {
    const l = name.toLowerCase();
    for (const k of [...this.env.keys()]) if (k.toLowerCase() === l) this.env.delete(k);
    if (value !== null && value !== '') this.env.set(l === 'path' ? 'Path' : name, value);
  }
  /** dynamic variables first, then the environment (like cmd) */
  lookupVar(name: string): string | undefined {
    const v = this.getVar(name);
    if (v !== undefined) return v;
    const now = new Date();
    switch (name.toUpperCase()) {
      case 'CD':
        return this.winCwd;
      case 'ERRORLEVEL':
        return String(this.errorlevel);
      case 'DATE':
        return dateText(now);
      case 'TIME':
        return `${String(now.getHours()).padStart(2)}:${pad2(now.getMinutes())}:${pad2(now.getSeconds())}.${pad2(Math.floor(now.getMilliseconds() / 10))}`;
      case 'RANDOM':
        return String(Math.floor(Math.random() * 32768));
      case 'CMDCMDLINE':
        return '"C:\\WINDOWS\\system32\\cmd.exe" ';
      case 'CMDEXTVERSION':
        return '2';
    }
    return undefined;
  }

  /** %VAR% expansion. Interactive: unknown names stay as they are. Batch: they become empty. */
  expand(src: string, batch = false): string {
    let out = '';
    for (let i = 0; i < src.length; i++) {
      const c = src[i];
      if (c !== '%') {
        out += c;
        continue;
      }
      if (batch) {
        if (src[i + 1] === '%') {
          out += '%';
          i++;
          continue;
        }
        const a = /^%(~[a-z]*)?([0-9*])/i.exec(src.slice(i));
        if (a && this.batch) {
          const args = this.batch.args;
          if (a[2] === '*') out += args.slice(1).join(' ');
          else {
            const v = args[Number(a[2])] ?? '';
            out += a[1] ? modify(v.replace(/^"|"$/g, ''), a[1].slice(1), this) : v;
          }
          i += a[0].length - 1;
          continue;
        }
      }
      const e = src.indexOf('%', i + 1);
      if (e < 0) {
        out += batch ? '' : '%';
        continue;
      }
      const body = src.slice(i + 1, e);
      const m = /^([^:]+)(?::(.*))?$/.exec(body);
      const val = m ? this.lookupVar(m[1]) : undefined;
      if (val !== undefined && m) {
        out += m[2] !== undefined ? edit(val, m[2]) : val;
        i = e;
      } else if (batch) {
        i = e;
      } else out += '%';
    }
    return out;
  }

  // ---------------------------------------------------------------- lifecycle used by the session
  check(src: string) {
    try {
      parseCmd(src);
    } catch (e) {
      if (e instanceof IncompleteInput) throw e;
    }
  }
  interrupt() {
    this.interrupted = true;
  }
  checkInterrupt() {
    if (this.interrupted) throw new Interrupted();
  }
  async sleep(ms: number) {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      this.checkInterrupt();
      await new Promise((r) => setTimeout(r, Math.min(50, end - Date.now())));
    }
    this.checkInterrupt();
  }
  promptText(): string {
    if (!this.echoOn) return '';
    return (this.getVar('PROMPT') ?? '$P$G')
      .replace(/\$(.)/gi, (_m, c: string) => {
        switch (c.toUpperCase()) {
          case 'P':
            return this.winCwd;
          case 'G':
            return '>';
          case 'L':
            return '<';
          case 'N':
            return 'C';
          case 'D':
            return dateText(new Date());
          case 'T':
            return new Date().toTimeString().slice(0, 8) + '.00';
          case 'V':
            return `Microsoft Windows [Version ${WIN_VERSION}]`;
          case '_':
            return '\n';
          case '$':
            return '$';
          case 'S':
            return ' ';
          default:
            return '';
        }
      });
  }

  async run(src: string, opts: { history?: boolean } = {}): Promise<number> {
    if (opts.history !== false && src.trim()) {
      if (this.history[this.history.length - 1] !== src) this.history.push(src);
    }
    for (const f of this.onStart) f(src);
    const outChunks: string[] = [];
    const errChunks: string[] = [];
    const io: Io = {
      out: (s) => {
        outChunks.push(s);
        this.write(s);
      },
      err: (s) => {
        errChunks.push(s);
        this.write(s);
      },
      input: null,
    };
    this.interrupted = false;
    this.cleared = false;
    let code = 0;
    try {
      code = await this.runLine(src, io, false);
    } catch (e) {
      if (e instanceof Interrupted) code = this.errorlevel = 1;
      else if (e instanceof BatchEnd) code = e.code;
      else throw e;
    } finally {
      this.lastCode = code;
      const rec = { line: src, code, out: outChunks.join(''), err: errChunks.join('') };
      for (const f of this.onExec) f(rec);
    }
    return code;
  }

  /** one line: expand, parse, run */
  async runLine(src: string, io: Io, batch: boolean): Promise<number> {
    const line = this.expand(src, batch);
    let node: Node;
    try {
      node = parseCmd(line);
    } catch (e) {
      if (e instanceof CmdSyntax) {
        io.err(`${e.message} was unexpected at this time.\n`);
        return (this.errorlevel = 255);
      }
      if (e instanceof IncompleteInput) {
        io.err('More? \n');
        return 1;
      }
      throw e;
    }
    return this.exec(node, io);
  }

  async exec(n: Node, io: Io): Promise<number> {
    this.checkInterrupt();
    switch (n.t) {
      case 'seq': {
        let code = 0;
        for (const it of n.items) {
          if (it.op === '&&' && code !== 0) continue;
          if (it.op === '||' && code === 0) continue;
          code = await this.exec(it.n, io);
        }
        return code;
      }
      case 'pipe': {
        let input = io.input;
        let code = 0;
        for (let k = 0; k < n.cmds.length; k++) {
          const last = k === n.cmds.length - 1;
          let buf = '';
          const sub: Io = { out: last ? io.out : (s) => (buf += s), err: io.err, input };
          code = await this.exec(n.cmds[k], sub);
          input = buf;
        }
        return code;
      }
      case 'group':
        return this.withRedirs(n.redirs, io, (sub) => this.exec(n.body, sub));
      case 'simple':
        return this.withRedirs(n.redirs, io, (sub) => this.simple(n.text, sub, n.quiet));
      case 'if': {
        let ok: boolean;
        const c = n.cond;
        if (c.k === 'exist') ok = this.exists(c.path.replace(/"/g, ''));
        else if (c.k === 'defined') ok = this.lookupVar(c.name) !== undefined;
        else if (c.k === 'errorlevel') ok = this.errorlevel >= c.n;
        else ok = compare(c.a, c.op, c.b, n.ci);
        if (n.not) ok = !ok;
        if (ok) return this.exec(n.then, io);
        if (n.else) return this.exec(n.else, io);
        return 0;
      }
      case 'for':
        return this.forLoop(n, io);
    }
  }

  exists(p: string): boolean {
    try {
      if (/[*?]/.test(p)) return this.glob(p).length > 0;
      return this.fs.lookup(this.abs(p)) !== null;
    } catch {
      return false;
    }
  }

  async withRedirs(redirs: Redir[], io: Io, run: (io: Io) => Promise<number>): Promise<number> {
    if (!redirs.length) return run(io);
    const sub: Io = { ...io };
    const files: { path: string; append: boolean; buf: string[] }[] = [];
    for (const r of redirs) {
      if (r.fd === 0) {
        const path = this.safeAbs(r.target);
        const node = path ? this.fs.lookup(path) : null;
        if (!node || node.type !== 'file') {
          io.err('The system cannot find the file specified.\n');
          return (this.errorlevel = 1);
        }
        sub.input = node.content ?? '';
        continue;
      }
      if (r.dup) {
        const to = r.dup === 1 ? sub.out : sub.err;
        if (r.fd === 1) sub.out = to;
        else sub.err = to;
        continue;
      }
      let sink: (s: string) => void;
      if (/^nul$/i.test(r.target)) sink = () => {};
      else {
        const path = this.safeAbs(r.target);
        const node = path ? this.fs.lookup(path) : null;
        if (!path || (node && node.type === 'dir') || !this.fs.lookup(path.slice(0, path.lastIndexOf('/')) || '/')) {
          io.err(node && node.type === 'dir' ? 'Access is denied.\n' : 'The system cannot find the path specified.\n');
          return (this.errorlevel = 1);
        }
        if (node && isReadOnly(node)) {
          io.err('Access is denied.\n');
          return (this.errorlevel = 1);
        }
        const f = { path, append: r.append, buf: [] as string[] };
        files.push(f);
        if (!r.append || !node) this.fs.writeFile(path, '');
        sink = (s) => f.buf.push(s);
      }
      if (r.fd === 1) sub.out = sink;
      else sub.err = sink;
    }
    try {
      return await run(sub);
    } finally {
      for (const f of files) if (f.buf.length) this.fs.writeFile(f.path, f.buf.join('').replace(/\r?\n/g, '\r\n'), true);
    }
  }

  safeAbs(p: string): string | null {
    try {
      return this.abs(p);
    } catch (e) {
      if (e instanceof DriveError) return null;
      throw e;
    }
  }

  async simple(text: string, io: Io, quiet: boolean): Promise<number> {
    void quiet;
    const t = text.replace(/^[\s]+/, '');
    if (!t.trim()) return 0;
    if (t.startsWith(':')) return 0; // a label or a :: comment
    // the name ends at a space, or before . / \ ( + = for built-in commands (echo. cd.. dir/w)
    const first = /^("[^"]*"|[^\s]+)/.exec(t)![1];
    let name = first;
    let rest = t.slice(first.length);
    const builtin = /^([a-z]+)(?=[./\\(+=:;,[\]])/i.exec(first);
    if (!COMMANDS.has(first.toLowerCase()) && builtin && COMMANDS.get(builtin[1].toLowerCase())?.internal) {
      name = builtin[1];
      rest = t.slice(name.length);
    }
    const def = COMMANDS.get(name.toLowerCase().replace(/\.(exe|com)$/, ''));
    if (def && (def.internal || !/[\\/]/.test(name))) {
      const args = splitArgs(rest);
      if (args.includes('/?') && def.help) {
        io.out(def.help);
        // cmd sets ERRORLEVEL 1 after showing help
        return (this.errorlevel = 1);
      }
      const code = await def.run({ sh: this, io, args, raw: rest, name });
      if (code !== 0 || !def.internal) this.errorlevel = code;
      return code;
    }
    // a batch file
    const bare = name.replace(/"/g, '');
    const script = this.findScript(bare);
    if (script) {
      // without `call`, a batch file that starts another one does not come back to it
      const called = this.inCall;
      this.inCall = false;
      const code = await this.runBatch(script, [bare, ...splitArgs(rest)], io);
      if (this.batch && !called) throw new BatchEnd(code);
      return code;
    }
    if (unsimulated('cmd', bare)) {
      io.err(unsimLine(bare));
      return (this.errorlevel = 9009);
    }
    io.err(`'${bare}' is not recognized as an internal or external command,\noperable program or batch file.\n`);
    return (this.errorlevel = 9009);
  }

  findScript(name: string): string | null {
    const cands = /\.(bat|cmd)$/i.test(name) ? [name] : [name + '.bat', name + '.cmd'];
    for (const c of cands) {
      const p = this.safeAbs(c);
      const n = p ? this.fs.lookup(p) : null;
      if (p && n && n.type === 'file') return p;
    }
    return null;
  }

  async runBatch(path: string, args: string[], io: Io): Promise<number> {
    const text = (this.fs.lookup(path)!.content ?? '').replace(/\r\n/g, '\n');
    const lines = text.split('\n');
    const saved = { batch: this.batch, echo: this.echoOn };
    this.batch = { args };
    let code = 0;
    try {
      for (let i = 0; i < lines.length; i++) {
        this.checkInterrupt();
        let line = lines[i];
        // a block in ( ) can go over several lines
        while (unbalanced(line) && i + 1 < lines.length) line += '\n' + lines[++i];
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith(':')) continue;
        if (this.echoOn && !trimmed.startsWith('@')) io.out(`\n${this.promptText()}${this.expand(trimmed, true)}\n`);
        try {
          code = await this.runLine(line, io, true);
        } catch (e) {
          if (!(e instanceof BatchGoto)) throw e;
          if (e.label.toLowerCase() === 'eof') break;
          const at = lines.findIndex((l) => l.trim().toLowerCase().replace(/\s.*$/, '') === ':' + e.label.toLowerCase());
          if (at < 0) {
            io.err('The system cannot find the batch label specified - ' + e.label + '\n');
            code = 1;
            break;
          }
          i = at;
        }
      }
    } catch (e) {
      if (e instanceof BatchEnd) code = e.code;
      else throw e;
    } finally {
      this.batch = saved.batch;
      // the interactive prompt comes back after a batch file
      if (!saved.batch) this.echoOn = saved.echo;
    }
    return (this.errorlevel = code);
  }

  exitBatch(code: number): never {
    throw new BatchEnd(code);
  }
  exitShell(code: number): never {
    throw new PsExit(code);
  }

  async forLoop(n: Extract<Node, { t: 'for' }>, io: Io): Promise<number> {
    const items: string[] = [];
    const words = splitKeep(n.set);
    if (n.mode === 'l') {
      const [a, s, e] = words.map(Number);
      if (s > 0) for (let x = a; x <= e; x += s) items.push(String(x));
      else if (s < 0) for (let x = a; x >= e; x += s) items.push(String(x));
    } else if (n.mode === 'f') {
      items.push(...(await this.forFItems(n, io)));
    } else {
      for (const w of words) {
        if (/[*?]/.test(w)) {
          for (const g of this.glob(w.replace(/"/g, ''), n.mode === 'd' ? 'dir' : 'file')) items.push(g.shown);
        } else items.push(w);
      }
    }
    let code = 0;
    for (const it of items) {
      this.checkInterrupt();
      const body = n.body.replace(new RegExp(`%(~[a-z]*)?${n.v}`, 'g'), (_m, mod?: string) => (mod ? modify(it.replace(/^"|"$/g, ''), mod.slice(1), this) : it));
      // in the console cmd shows each command it runs (unless it starts with @)
      if (this.echoOn && !body.trimStart().startsWith('@')) io.out(`\n${this.promptText()}${body.trim()}\n`);
      code = await this.runLine(body, io, false);
    }
    return code;
  }

  async forFItems(n: Extract<Node, { t: 'for' }>, io: Io): Promise<string[]> {
    const o = { tokens: [1] as (number | '*')[], delims: ' \t', skip: 0, eol: ';' };
    for (const m of n.opts.matchAll(/(tokens|delims|skip|eol)=((?:[^ ]| (?=$))*|$)/gi)) {
      const k = m[1].toLowerCase();
      if (k === 'delims') o.delims = m[2];
      else if (k === 'skip') o.skip = Number(m[2]);
      else if (k === 'eol') o.eol = m[2][0] ?? '';
      else
        o.tokens = m[2].split(',').flatMap((x): (number | '*')[] => {
          if (x === '*') return ['*' as const];
          const r = /^(\d+)-(\d+)$/.exec(x);
          if (r) return Array.from({ length: Number(r[2]) - Number(r[1]) + 1 }, (_v, j) => Number(r[1]) + j);
          return [Number(x)];
        });
    }
    const set = n.set.trim();
    let text = '';
    if (set.startsWith("'")) {
      let buf = '';
      await this.runLine(set.slice(1, -1), { out: (s) => (buf += s), err: io.err, input: null }, false);
      text = buf;
    } else if (set.startsWith('"')) text = set.slice(1, -1);
    else
      for (const f of splitArgs(set)) {
        const p = this.safeAbs(f);
        const node = p ? this.fs.lookup(p) : null;
        if (!node || node.type !== 'file') {
          io.err(`The system cannot find the file ${f}.\n`);
          return [];
        }
        text += node.content ?? '';
      }
    const out: string[] = [];
    const lines = text.replace(/\r\n/g, '\n').split('\n').slice(o.skip);
    for (const l of lines) {
      if (!l || (o.eol && l.startsWith(o.eol))) continue;
      const parts = o.delims ? l.split(new RegExp(`[${o.delims.replace(/[\\\]^-]/g, '\\$&')}]+`)).filter((x, i) => x || i > 0) : [l];
      const t = o.tokens[0];
      out.push(t === '*' ? l : parts[t - 1] ?? '');
    }
    return out.filter((x) => x !== '');
  }

  // ---------------------------------------------------------------- files
  /** items for a path with * and ? in the last part */
  glob(p: string, kind?: 'file' | 'dir'): { path: string; node: VNode; shown: string }[] {
    const i = Math.max(p.lastIndexOf('\\'), p.lastIndexOf('/'));
    const dirPart = i >= 0 ? p.slice(0, i + 1) : '';
    const pat = p.slice(i + 1);
    const dir = this.safeAbs(dirPart || '.');
    const node = dir ? this.fs.lookup(dir) : null;
    if (!dir || !node || node.type !== 'dir') return [];
    const re = cmdWild(pat);
    return [...node.children!.values()]
      .filter((c) => re.test(c.name) && !isHidden(c.name) && (!kind || (kind === 'dir') === (c.type === 'dir')))
      .sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()))
      .map((c) => ({ path: (dir === '/' ? '' : dir) + '/' + c.name, node: c, shown: dirPart + c.name }));
  }

  /** a child of a folder, found without case */
  child(dir: string, name: string): VNode | undefined {
    const n = this.fs.lookup(dir);
    return n ? childCI(n, name) : undefined;
  }

  // ---------------------------------------------------------------- Tab completion (file names)
  complete(text: string, cur: number): { items: string[]; start: number; end: number } {
    // the word under the cursor: from the last space outside quotes
    let start = 0;
    let q = false;
    for (let i = 0; i < cur; i++) {
      if (text[i] === '"') q = !q;
      else if (!q && /[\s&|<>]/.test(text[i])) start = i + 1;
    }
    const word = text.slice(start, cur).replace(/"/g, '');
    const i = Math.max(word.lastIndexOf('\\'), word.lastIndexOf('/'));
    const dirPart = word.slice(0, i + 1);
    let items: string[] = [];
    try {
      const firstWord = !text.slice(0, start).trim();
      const isCd = /^\s*(cd|chdir|pushd|rd|rmdir|md|mkdir)\s/i.test(text.slice(0, start));
      items = this.glob(word.replace(/[*?]/g, '') + '*', isCd ? 'dir' : undefined).map((g) => {
        const full = dirPart + g.node.name;
        return /[\s&()^=;,]/.test(full) ? `"${full}"` : full;
      });
      void firstWord;
    } catch {
      items = [];
    }
    return { items, start, end: cur };
  }
}

// ------------------------------------------------------------------ helpers
function unbalanced(line: string): boolean {
  let d = 0;
  let q = false;
  for (const c of line) {
    if (c === '"') q = !q;
    else if (!q && c === '(') d++;
    else if (!q && c === ')') d--;
  }
  return d > 0;
}

function splitKeep(s: string): string[] {
  const out: string[] = [];
  for (const m of s.matchAll(/"[^"]*"|[^\s,;=]+/g)) out.push(m[0]);
  return out;
}

/** %VAR:~start,len% and %VAR:old=new% */
function edit(v: string, spec: string): string {
  if (spec.startsWith('~')) {
    const [a, b] = spec.slice(1).split(',');
    let s = Number(a) || 0;
    if (s < 0) s = Math.max(0, v.length + s);
    let out = v.slice(s);
    if (b !== undefined) {
      const n = Number(b);
      out = n >= 0 ? out.slice(0, n) : out.slice(0, Math.max(0, out.length + n));
    }
    return out;
  }
  const eq = spec.indexOf('=');
  if (eq < 0) return v;
  const from = spec.slice(0, eq);
  const to = spec.slice(eq + 1);
  if (!from) return v;
  if (from.startsWith('*')) {
    const i = v.toLowerCase().indexOf(from.slice(1).toLowerCase());
    return i < 0 ? v : to + v.slice(i + from.length - 1);
  }
  return v.replace(new RegExp(from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), to);
}

/** %~nxi style modifiers: f (full path) d (drive) p (path) n (name) x (extension) */
function modify(v: string, mods: string, sh: CmdShell): string {
  if (!mods) return v;
  let full: string;
  try {
    full = toWin(sh.abs(v));
  } catch {
    full = v;
  }
  if (mods.includes('f')) return full;
  const dir = full.slice(0, full.lastIndexOf('\\') + 1);
  const base = full.slice(full.lastIndexOf('\\') + 1);
  const dot = base.lastIndexOf('.');
  let out = '';
  if (mods.includes('d')) out += full.slice(0, 2);
  if (mods.includes('p')) out += dir.slice(2);
  if (mods.includes('n')) out += dot > 0 ? base.slice(0, dot) : base;
  if (mods.includes('x')) out += dot > 0 ? base.slice(dot) : '';
  return out;
}

function compare(a: string, op: string, b: string, ci: boolean): boolean {
  const na = Number(a);
  const nb = Number(b);
  const num = op !== '==' && a.trim() !== '' && b.trim() !== '' && !isNaN(na) && !isNaN(nb);
  const x = ci ? a.toLowerCase() : a;
  const y = ci ? b.toLowerCase() : b;
  const c = num ? Math.sign(na - nb) : x < y ? -1 : x > y ? 1 : 0;
  switch (op) {
    case '==':
    case 'EQU':
      return c === 0;
    case 'NEQ':
      return c !== 0;
    case 'LSS':
      return c < 0;
    case 'LEQ':
      return c <= 0;
    case 'GTR':
      return c > 0;
    default:
      return c >= 0;
  }
}
