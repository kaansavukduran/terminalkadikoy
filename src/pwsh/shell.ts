// The PowerShell engine: evaluation, parameter binding, errors and the console view.
import type { VFS } from '../shell/vfs';
import { unsimLine, unsimulated } from '../shell/unsim';
import { FsError } from '../shell/vfs';
import type { Host, ExecRecord } from '../shell/shell';
import { IncompleteInput } from '../shell/parser';
import { parsePs, PsParseError, Stmt, Expr, El, Arg } from './parse';
import { PSObj, Hashtable, ScriptBlock, FileItem, ProcessItem, FormatText, PsFlavor, getProp, str, formatAll, typeNameOf, netDate, numStr, propNames, EnumVal, enumValue, itemStr } from './values';
import { toInternal, toWin, DriveError, childCI, isHidden, isReadOnlyFolder, wild, hasWild } from './paths';
import { CMDLETS, ALIASES, CmdletDef, PDef, Bound, EXTERNALS } from './cmdlets';

export const PS_VERSION = { '7': '7.6.10', '5': '5.1.26100.33822' } as const;

export class PsError extends Error {
  constructor(
    msg: string,
    public category = 'NotSpecified',
    public target = '',
    public exception = 'RuntimeException',
    public fqid = 'RuntimeException',
    public terminating = false,
  ) {
    super(msg);
  }
  /** the part of the line the 5.1 marker (~~~) points at; default: the whole command */
  extent?: [number, number];
  /** the type in CategoryInfo (target:Type); default String */
  targetType?: string;
  /** 5.1 names binding errors after the cmdlet, not the alias that was typed */
  canonical?: boolean;
}
class FlowSig {
  constructor(
    public kind: 'return' | 'break' | 'continue' | 'exit',
    public value: unknown[] = [],
    public code = 0,
  ) {}
}
export class PsExit {
  constructor(public code: number) {}
}
class Interrupted {}

interface Scope {
  vars: Map<string, { name: string; value: unknown }>;
}

export interface PsFunc {
  name: string;
  params: string[];
  body: Stmt[];
}

export interface RunCtx {
  /** text of the whole line (for error positions) */
  src: string;
  el?: El;
}

const RED7 = '\x1b[31;1m';

/** the console host breaks long error text at word boundaries (checked against Windows PowerShell 5.1) */
/** a parameter-binding error points at one token and names the cmdlet itself */
export function at(e: PsError, where?: [number, number]) {
  e.extent = where;
  e.canonical = true;
  return e;
}

function wrapWords(text: string, width: number): string[] {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const w of para.split(' ')) {
      if (line && (line + ' ' + w).length > width) {
        out.push(line);
        line = w;
      } else line = line ? line + ' ' + w : w;
    }
    out.push(line);
  }
  return out;
}

function version(v: string) {
  const [Major, Minor, Build, Revision] = v.split('.').map(Number);
  return new PSObj('System.Version', { Major, Minor, Build: Build ?? -1, Revision: Revision ?? -1, __str: v });
}
const RESET = '\x1b[0m';

export class PwshShell {
  readonly name = 'pwsh';
  opt: { name: string; flavor: string; user: string; host: string; home: string };
  ps: PsFlavor;
  fs: VFS;
  cwd: string;
  history: string[] = [];
  aliases = new Map<string, string>();
  funcs = new Map<string, PsFunc>();
  env = new Map<string, string>();
  scopes: Scope[] = [{ vars: new Map() }];
  write: (s: string) => void = () => {};
  host: Host;
  onExec: ((r: ExecRecord) => void)[] = [];
  onStart: ((line: string) => void)[] = [];
  lastCode = 0;
  ok = true;
  interrupted = false;
  locStack: string[] = [];
  policy: { CurrentUser: string; LocalMachine: string };
  processes: ProcessItem[];
  nextPid = 9000;
  width = 120;
  demo = false;
  /** parity tests: a home folder without the read-only special folders (like a CI runner) */
  plainHome = false;
  startTime = Date.now();

  constructor(fs: VFS, o: { user: string; host: string; home: string; ps: PsFlavor }, host: Host) {
    this.fs = fs;
    this.ps = o.ps;
    this.host = host;
    this.opt = { name: 'pwsh', flavor: 'win', user: o.user, host: o.host, home: o.home };
    this.cwd = o.home;
    for (const [k, v] of Object.entries(ALIASES)) if (!(o.ps === '7' && ['sc', 'curl', 'wget', 'diff', 'sort'].includes(k) && k !== 'sort')) this.aliases.set(k, v);
    if (o.ps === '7') this.aliases.delete('sc');
    const winHome = toWin(o.home);
    const env: Record<string, string> = {
      ALLUSERSPROFILE: 'C:\\ProgramData',
      APPDATA: `${winHome}\\AppData\\Roaming`,
      COMPUTERNAME: o.host,
      ComSpec: 'C:\\WINDOWS\\system32\\cmd.exe',
      HOMEDRIVE: 'C:',
      HOMEPATH: winHome.slice(2),
      LOCALAPPDATA: `${winHome}\\AppData\\Local`,
      NUMBER_OF_PROCESSORS: '8',
      OS: 'Windows_NT',
      Path: [
        ...(o.ps === '7' ? ['C:\\Program Files\\PowerShell\\7'] : []),
        'C:\\WINDOWS\\system32',
        'C:\\WINDOWS',
        'C:\\WINDOWS\\System32\\Wbem',
        'C:\\WINDOWS\\System32\\WindowsPowerShell\\v1.0\\',
        `${winHome}\\AppData\\Local\\Microsoft\\WindowsApps`,
      ].join(';'),
      PATHEXT: '.COM;.EXE;.BAT;.CMD;.VBS;.VBE;.JS;.JSE;.WSF;.WSH;.MSC;.CPL',
      PROCESSOR_ARCHITECTURE: 'AMD64',
      ProgramData: 'C:\\ProgramData',
      ProgramFiles: 'C:\\Program Files',
      'ProgramFiles(x86)': 'C:\\Program Files (x86)',
      PSModulePath: o.ps === '7' ? `${winHome}\\Documents\\PowerShell\\Modules;C:\\Program Files\\PowerShell\\Modules;c:\\program files\\powershell\\7\\Modules` : `${winHome}\\Documents\\WindowsPowerShell\\Modules;C:\\Program Files\\WindowsPowerShell\\Modules;C:\\WINDOWS\\system32\\WindowsPowerShell\\v1.0\\Modules`,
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
    this.policy = { CurrentUser: 'Undefined', LocalMachine: o.ps === '7' ? 'RemoteSigned' : 'Restricted' };
    const p = (id: number, n: string, cpu: number, ws: number, pm: number, npm: number, si = 1) => new ProcessItem(id, n, cpu, ws, pm, npm, si);
    this.processes = [
      p(4, 'System', 812.4, 0.14, 0.05, 0, 0),
      p(0, 'Idle', 0, 0.01, 0.06, 0, 0),
      p(1012, 'svchost', 4.2, 18.6, 9.8, 14, 0),
      p(1388, 'svchost', 12.7, 31.2, 22.1, 19, 0),
      p(712, 'lsass', 6.1, 22.4, 8.7, 28, 0),
      p(6120, 'explorer', 98.53, 182.35, 96.11, 112),
      p(7344, 'msedge', 214.08, 312.77, 188.4, 71),
      p(7380, 'msedge', 12.3, 96.21, 44.03, 23),
      p(8012, 'WindowsTerminal', 7.81, 88.14, 41.92, 49),
      p(8120, 'OpenConsole', 0.42, 12.6, 6.35, 10),
      p(8164, o.ps === '7' ? 'pwsh' : 'powershell', 1.94, 104.29, 64.71, 44),
      p(5236, 'Spotify', 61.02, 240.55, 152.3, 58),
      p(4520, 'SearchHost', 3.11, 66.02, 40.8, 37),
    ];
  }

  // ---------------------------------------------------------------- paths
  abs(p: string) {
    return toInternal(this.fs, p, this.cwd, this.opt.home);
  }
  tildify(p: string) {
    return toWin(p);
  }
  get winCwd() {
    return toWin(this.cwd);
  }
  getVar(name: string) {
    return name === 'PATH' ? this.env.get('Path') : this.env.get(name);
  }
  item(internal: string): FileItem | null {
    const n = this.fs.lookup(internal);
    if (!n) return null;
    return new FileItem(n, internal, toWin(internal), n.type === 'dir' && !this.plainHome && isReadOnlyFolder(internal, this.opt.home), isHidden(n.name));
  }
  /** paths matching p; wildcards expand in the last part */
  resolveItems(p: string): FileItem[] {
    const internal = this.abs(p);
    if (!hasWild(p)) {
      const it = this.item(internal);
      return it ? [it] : [];
    }
    const dir = internal.slice(0, internal.lastIndexOf('/')) || '/';
    const pat = wild(internal.slice(internal.lastIndexOf('/') + 1));
    const node = this.fs.lookup(dir);
    if (!node || node.type !== 'dir') return [];
    return [...node.children!.values()]
      .filter((c) => pat.test(c.name))
      .sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()))
      .map((c) => this.item((dir === '/' ? '' : dir) + '/' + c.name)!)
      .filter(Boolean);
  }

  // ---------------------------------------------------------------- variables
  findVar(name: string) {
    const l = name.toLowerCase();
    for (let i = this.scopes.length - 1; i >= 0; i--) {
      const v = this.scopes[i].vars.get(l);
      if (v) return v;
    }
    return undefined;
  }
  getVariable(raw: string): unknown {
    let name = raw;
    const scope = /^(global|script|local|private):(.+)$/i.exec(name);
    if (scope) name = scope[2];
    const envm = /^env:(.+)$/i.exec(name);
    if (envm) {
      for (const [k, v] of this.env) if (k.toLowerCase() === envm[1].toLowerCase()) return v;
      return null;
    }
    const l = name.toLowerCase();
    switch (l) {
      case 'true':
        return true;
      case 'false':
        return false;
      case 'null':
        return null;
      case 'home':
        return toWin(this.opt.home);
      case 'pwd':
        return new PSObj('System.Management.Automation.PathInfo', { Path: this.winCwd, __str: this.winCwd });
      case '?':
        return this.ok;
      case 'lastexitcode':
        return this.findVar('lastexitcode')?.value ?? null;
      case 'pid':
        return 8164;
      case 'iswindows':
        return this.ps === '7' ? true : null;
      case 'islinux':
      case 'ismacos':
        return this.ps === '7' ? false : null;
      case 'pshome':
        return this.ps === '7' ? 'C:\\Program Files\\PowerShell\\7' : 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0';
      case 'profile':
        return `${toWin(this.opt.home)}\\Documents\\${this.ps === '7' ? 'PowerShell' : 'WindowsPowerShell'}\\Microsoft.PowerShell_profile.ps1`;
      case 'psversiontable':
        return this.versionTable();
      case 'host':
        return new PSObj('System.Management.Automation.Internal.Host.InternalHost', { Name: 'ConsoleHost', Version: PS_VERSION[this.ps], InstanceId: '6f3c2a1e-0b7d-4f5e-9a41-2c8d7e3b1f90', CurrentCulture: 'en-US', CurrentUICulture: 'en-US' });
    }
    const v = this.findVar(name);
    return v ? v.value : null;
  }
  setVariable(raw: string, value: unknown, local = false) {
    let name = raw;
    const scope = /^(global|script|local|private):(.+)$/i.exec(name);
    if (scope) name = scope[2];
    const envm = /^env:(.+)$/i.exec(name);
    if (envm) {
      const key = [...this.env.keys()].find((k) => k.toLowerCase() === envm[1].toLowerCase()) ?? envm[1];
      if (value === null || value === '') this.env.delete(key);
      else this.env.set(key, str(value));
      return;
    }
    if (['true', 'false', 'null', 'home', 'pid', 'host', 'psversiontable', 'pshome'].includes(name.toLowerCase())) {
      throw new PsError(`Cannot overwrite variable ${name} because it is read-only or constant.`, 'WriteError', name, 'SessionStateUnauthorizedAccessException', 'VariableNotWritable');
    }
    const l = name.toLowerCase();
    const existing = local ? undefined : this.findVar(name);
    if (existing) existing.value = value;
    else this.scopes[this.scopes.length - 1].vars.set(l, { name, value });
  }
  versionTable() {
    const h = new Hashtable();
    if (this.ps === '7') {
      h.set('PSVersion', version('7.6.10'));
      h.set('PSEdition', 'Core');
      h.set('GitCommitId', '7.6.10');
      h.set('OS', 'Microsoft Windows 10.0.26100');
      h.set('Platform', 'Win32NT');
      h.set('PSCompatibleVersions', '{1.0, 2.0, 3.0, 4.0…}');
      h.set('PSRemotingProtocolVersion', '2.4');
      h.set('SerializationVersion', '1.1.0.1');
      h.set('WSManStackVersion', '3.0');
    } else {
      h.set('PSVersion', version('5.1.26100.33822'));
      h.set('PSEdition', 'Desktop');
      h.set('PSCompatibleVersions', '{1.0, 2.0, 3.0, 4.0...}');
      h.set('BuildVersion', '10.0.26100.33822');
      h.set('CLRVersion', '4.0.30319.42000');
      h.set('WSManStackVersion', '3.0');
      h.set('PSRemotingProtocolVersion', '2.3');
      h.set('SerializationVersion', '1.1.0.1');
    }
    return h;
  }

  // ---------------------------------------------------------------- errors
  /**
   * The two "+" lines of a Windows PowerShell 5.1 error: the source line and the ~ marks.
   * A line longer than 69 characters is shortened around the error, with "... " before and " ..." after
   * (the rule of PositionUtilities.VerboseMessage; checked against real 5.1 output).
   */
  positionLines(line: string, start: number, errorLength: number): [string, string] {
    const MAX = 69;
    let src = line.trimEnd();
    let before = start;
    let len = errorLength;
    let dotsBefore = false;
    let dotsAfter = false;
    if (src.length > MAX) {
      const totalPrefix = before;
      let prefix = Math.min(totalPrefix, 12);
      const totalSuffix = Math.max(0, src.length - len - before);
      let suffix = Math.min(totalSuffix, 8);
      let cand = prefix + len + suffix;
      if (cand >= MAX) {
        if (prefix + len >= MAX) len = MAX - prefix;
        dotsAfter = true;
      } else {
        const free = totalPrefix - prefix;
        if (free > 0) {
          prefix += Math.min(free, MAX - cand);
          cand = prefix + len + suffix;
        }
        if (cand < MAX && totalSuffix > 0) suffix += Math.min(totalSuffix, MAX - cand);
        dotsAfter = suffix < totalSuffix;
      }
      dotsBefore = prefix < totalPrefix;
      src = src.substr(Math.max(before - prefix, 0), MAX);
      before = Math.min(before, prefix);
      len = Math.min(len, MAX - before);
    }
    return [`+ ${dotsBefore ? '... ' : ''}${src}${dotsAfter ? ' ...' : ''}`, `+ ${' '.repeat(before + (dotsBefore ? 4 : 0))}${'~'.repeat(Math.max(1, len))}`];
  }

  formatError(e: PsError, cmdName: string, ctx: RunCtx, typed?: string): string {
    const text = e.message;
    if (this.ps === '7') {
      const head = cmdName ? `${cmdName}: ` : '';
      return text.split('\n').map((l, i) => `${RED7}${i === 0 ? head : ''}${l}${RESET}`).join('\n') + '\n';
    }
    const el = ctx.el;
    const start = e.extent ? e.extent[0] : el ? el.start : 0;
    const end = e.extent ? e.extent[1] : el ? el.end : ctx.src.length;
    if (e.canonical) typed = undefined;
    const line = ctx.src.split('\n')[0];
    const extent = line.slice(start, end).trimEnd();
    const cols = this.host.cols?.() ?? this.width;
    // real 5.1 (120 columns): an indented line breaks after 118 characters and goes on after 3 spaces
    const hard = (l: string): string[] => {
      const out = [l.slice(0, cols - 2)];
      for (let i = cols - 2; i < l.length; i += cols - 5) out.push('   ' + l.slice(i, i + cols - 5));
      return out;
    };
    const lines = [
      ...wrapWords(`${cmdName ? (typed ?? cmdName) + ' : ' : ''}${text}`, cols - 1),
      `At line:1 char:${start + 1}`,
      ...this.positionLines(line, start, extent.length),
      ...hard(`    + CategoryInfo          : ${e.category}: (${e.target}:${e.targetType ?? (e.target ? 'String' : '')}) [${cmdName && e.fqid.includes(',') ? cmdName : ''}], ${e.exception}`),
      ...hard(`    + FullyQualifiedErrorId : ${e.fqid}`),
      ' ',
    ];
    return lines.map((l) => `\x1b[91;40m${l}\x1b[0m`).join('\n') + '\n';
  }

  emitError(e: PsError, cmdName: string, ctx: RunCtx, typed?: string) {
    this.ok = false;
    this.write(this.formatError(e, cmdName, ctx, typed));
  }

  parseErrorText(e: PsParseError, src: string): string {
    const line = src.split('\n')[0];
    const pos = Math.min(e.pos, line.length);
    if (this.ps === '7') {
      return (
        [
          `${RED7}ParserError: ${RESET}`,
          `\x1b[36;1mLine |${RESET}`,
          `\x1b[36;1m   1 | ${RESET} ${line}`,
          `\x1b[36;1m     | ${RED7} ${' '.repeat(pos)}~${RESET}`,
          `\x1b[36;1m     | ${RED7}${e.message}${RESET}`,
        ].join('\n') + '\n'
      );
    }
    return (
      [`At line:1 char:${pos + 1}`, ...this.positionLines(line, pos, 1), e.message, '    + CategoryInfo          : ParserError: (:) [], ParentContainsErrorRecordException', `    + FullyQualifiedErrorId : ${e.id}`, ' ']
        .map((l) => `\x1b[91;40m${l}\x1b[0m`)
        .join('\n') + '\n'
    );
  }

  // ---------------------------------------------------------------- top level
  check(src: string) {
    try {
      parsePs(src);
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

  async run(src: string, opts: { history?: boolean } = {}): Promise<number> {
    if (opts.history !== false && src.trim()) {
      if (this.history[this.history.length - 1] !== src) this.history.push(src);
    }
    for (const f of this.onStart) f(src);
    const outChunks: string[] = [];
    const errChunks: string[] = [];
    const origWrite = this.write;
    this.write = (s) => {
      (s.includes('\x1b[31;1m') || s.includes('\x1b[91;40m') ? errChunks : outChunks).push(s);
      origWrite(s);
    };
    this.interrupted = false;
    this.ok = true;
    const ctx: RunCtx = { src };
    try {
      let prog: Stmt[];
      try {
        prog = parsePs(src);
      } catch (e) {
        if (e instanceof PsParseError) {
          this.write(this.parseErrorText(e, src));
          this.ok = false;
          return (this.lastCode = 1);
        }
        throw e;
      }
      for (const st of prog) {
        this.checkInterrupt();
        const out = await this.execStmt(st, ctx, true);
        if (out.length) this.write(this.render(out));
      }
    } catch (e) {
      if (e instanceof Interrupted) {
        // PowerShell stops the pipeline quietly
      } else if (e instanceof PsExit) {
        throw e;
      } else if (e instanceof FlowSig) {
        if (e.kind === 'exit') throw new PsExit(e.code);
        if (e.value.length) this.write(this.render(e.value));
      } else if (e instanceof PsError) {
        this.emitError(e, '', ctx);
      } else {
        this.write(`${RED7}InvalidOperation: ${(e as Error).message}${RESET}\n`);
        this.ok = false;
      }
    } finally {
      this.write = origWrite;
      this.lastCode = this.ok ? 0 : 1;
      const rec = { line: src, code: this.lastCode, out: outChunks.join(''), err: errChunks.join('') };
      for (const f of this.onExec) f(rec);
    }
    return this.lastCode;
  }

  render(values: unknown[]) {
    return formatAll(values, this.ps, this.host.cols?.() ?? this.width);
  }

  // ---------------------------------------------------------------- statements
  async execBlock(body: Stmt[], ctx: RunCtx): Promise<unknown[]> {
    const out: unknown[] = [];
    for (const st of body) {
      this.checkInterrupt();
      out.push(...(await this.execStmt(st, ctx, false)));
    }
    return out;
  }

  async execStmt(st: Stmt, ctx: RunCtx, top: boolean): Promise<unknown[]> {
    switch (st.t) {
      case 'pipe':
        return this.execPipe(st, ctx, top);
      case 'assign': {
        const vals = await this.execStmt(st.value, ctx, false);
        let v: unknown = vals.length === 1 ? vals[0] : vals.length === 0 ? null : vals;
        if (st.value.t === 'pipe' && st.value.els.length === 1 && st.value.els[0].t === 'expr') {
          // keep arrays from a single expression as arrays
          const e = st.value.els[0].e;
          if (e.t === 'arr' || e.t === 'arrsub') v = vals;
        }
        await this.assign(st.target, st.op, v, ctx);
        return [];
      }
      case 'if': {
        for (const [c, body] of st.clauses) {
          if (truthy(await this.execStmt(c, ctx, false))) return this.execBlock(body, ctx);
        }
        return st.else ? this.execBlock(st.else, ctx) : [];
      }
      case 'foreach': {
        const coll = await this.execStmt(st.coll, ctx, false);
        const out: unknown[] = [];
        for (const item of coll) {
          this.checkInterrupt();
          this.setVariable(st.v, item);
          try {
            out.push(...(await this.execBlock(st.body, ctx)));
          } catch (e) {
            if (e instanceof FlowSig && e.kind === 'break') break;
            if (e instanceof FlowSig && e.kind === 'continue') continue;
            throw e;
          }
        }
        return out;
      }
      case 'while': {
        const out: unknown[] = [];
        let guard = 0;
        let first = !!st.doFirst;
        for (;;) {
          this.checkInterrupt();
          if (!first) {
            const c = truthy(await this.execStmt(st.cond, ctx, false));
            if (st.until ? c : !c) break;
          }
          first = false;
          try {
            out.push(...(await this.execBlock(st.body, ctx)));
          } catch (e) {
            if (e instanceof FlowSig && e.kind === 'break') break;
            if (!(e instanceof FlowSig && e.kind === 'continue')) throw e;
          }
          if (++guard % 200 === 0) await new Promise((r) => setTimeout(r, 0));
          if (st.doFirst) {
            const c = truthy(await this.execStmt(st.cond, ctx, false));
            if (st.until ? c : !c) break;
            first = true;
          }
        }
        return out;
      }
      case 'for': {
        const out: unknown[] = [];
        if (st.init) await this.execStmt(st.init, ctx, false);
        let guard = 0;
        for (;;) {
          this.checkInterrupt();
          if (st.cond && !truthy(await this.execStmt(st.cond, ctx, false))) break;
          try {
            out.push(...(await this.execBlock(st.body, ctx)));
          } catch (e) {
            if (e instanceof FlowSig && e.kind === 'break') break;
            if (!(e instanceof FlowSig && e.kind === 'continue')) throw e;
          }
          if (st.step) await this.execStmt(st.step, ctx, false);
          if (++guard % 200 === 0) await new Promise((r) => setTimeout(r, 0));
        }
        return out;
      }
      case 'func':
        this.funcs.set(st.name.toLowerCase(), { name: st.name, params: st.params, body: st.body });
        return [];
      case 'flow': {
        const v = st.value ? await this.execStmt(st.value, ctx, false) : [];
        if (st.kind === 'throw') throw new PsError(v.length ? str(v[0]) : 'ScriptHalted', 'OperationStopped', v.length ? str(v[0]) : '', 'RuntimeException', v.length ? str(v[0]) : 'ScriptHalted', true);
        if (st.kind === 'exit') throw new FlowSig('exit', [], v.length ? Number(v[0]) || 0 : 0);
        throw new FlowSig(st.kind, v);
      }
    }
  }

  async assign(target: Expr, op: string, v: unknown, ctx: RunCtx) {
    const cur = async () => this.eval(target, ctx);
    if (op !== '=') {
      const o = op[0];
      v = this.binary(o, await cur(), v);
    }
    if (target.t === 'cast') {
      v = this.cast(target.type, v);
      target = target.e;
    }
    if (target.t === 'var') return this.setVariable(target.name, v);
    if (target.t === 'member') {
      const o = await this.eval(target.o, ctx);
      const name = str(await this.eval(target.name, ctx));
      if (o instanceof PSObj) o.set(name, v);
      else if (o instanceof Hashtable) o.set(name, v);
      else throw new PsError(`The property '${name}' cannot be found on this object. Verify that the property exists and can be set.`, 'InvalidOperation', '', 'RuntimeException', 'PropertyAssignmentException');
      return;
    }
    if (target.t === 'index') {
      const o = await this.eval(target.o, ctx);
      const i = await this.eval(target.i, ctx);
      if (Array.isArray(o)) {
        const n = Number(i);
        const idx = n < 0 ? o.length + n : n;
        if (idx < 0 || idx >= o.length) throw new PsError('Index was outside the bounds of the array.', 'InvalidOperation', '', 'RuntimeException', 'IndexOutOfRange');
        o[idx] = v;
      } else if (o instanceof Hashtable) o.set(str(i), v);
      return;
    }
    throw new PsError('The assignment expression is not valid. The input to an assignment operator must be an object that is able to accept assignments, such as a variable or a property.', 'ParserError', '', 'ParentContainsErrorRecordException', 'InvalidLeftHandSide');
  }

  async execPipe(st: Extract<Stmt, { t: 'pipe' }>, ctx: RunCtx, top: boolean): Promise<unknown[]> {
    let data: unknown[] | null = null;
    for (let i = 0; i < st.els.length; i++) {
      this.checkInterrupt();
      const el = st.els[i];
      const c: RunCtx = { src: ctx.src, el };
      if (el.t === 'expr') {
        if (i > 0) throw new PsError('Expressions are only allowed as the first element of a pipeline.', 'ParserError', '', 'ParentContainsErrorRecordException', 'ExpressionsMustBeFirstInPipeline');
        const v = await this.eval(el.e, c);
        data = el.e.t === 'paren' || el.e.t === 'sub' || el.e.t === 'arrsub' || el.e.t === 'arr' || Array.isArray(v) ? (Array.isArray(v) ? v : v === null && el.e.t !== 'var' ? [] : [v]) : [v];
        if (el.e.t === 'var' && v === null) data = [null];
        continue;
      }
      data = await this.invoke(el, data, c);
    }
    let out = data ?? [];
    if (st.redirs.length) {
      for (const r of st.redirs) {
        const target = str(await this.eval(r.target, ctx));
        if (r.fd === 2) continue;
        if (target.toLowerCase() === '$null') {
          out = [];
          continue;
        }
        const text = out.length ? stripAnsi(this.render(out).replace(/^\n+/, '')) : '';
        this.writeFile(target, text, r.append, ctx);
        out = [];
      }
    }
    if (!top) return out.filter((x) => x !== undefined);
    return out;
  }

  writeFile(path: string, text: string, append: boolean, ctx: RunCtx, cmd = 'Out-File') {
    try {
      const p = this.abs(path);
      const node = this.fs.lookup(p);
      if (node?.type === 'dir') throw new PsError(`Access to the path '${toWin(p)}' is denied.`, 'OpenError', '', 'UnauthorizedAccessException', `FileOpenFailure,Microsoft.PowerShell.Commands.${cmd.replace('-', '')}Command`);
      const parent = this.fs.lookup(p.slice(0, p.lastIndexOf('/')) || '/');
      if (!parent) throw new PsError(`Could not find a part of the path '${toWin(p)}'.`, 'OpenError', '', 'DirectoryNotFoundException', `FileOpenFailure,Microsoft.PowerShell.Commands.${cmd.replace('-', '')}Command`);
      this.fs.writeFile(p, text, append);
    } catch (e) {
      if (e instanceof FsError) throw new PsError(`Access to the path '${toWin(this.abs(path))}' is denied.`, 'OpenError', '', 'UnauthorizedAccessException', 'FileOpenFailure');
      if (e instanceof DriveError) throw new PsError(e.message, 'ObjectNotFound', e.drive, 'DriveNotFoundException', 'DriveNotFound');
      throw e;
    }
    void ctx;
  }

  // ---------------------------------------------------------------- commands
  resolveCommand(name: string): { kind: 'alias' | 'function' | 'cmdlet' | 'external' | 'script'; def?: CmdletDef; func?: PsFunc; target?: string; path?: string } | null {
    const l = name.toLowerCase();
    if (this.aliases.has(l)) {
      const target = this.aliases.get(l)!;
      const r = this.resolveCommand(target);
      return r ? { ...r, target } : null;
    }
    if (this.funcs.has(l)) return { kind: 'function', func: this.funcs.get(l) };
    const def = CMDLETS.get(l);
    if (def && (!def.only || def.only === this.ps)) return { kind: 'cmdlet', def };
    if (/[\\/]/.test(name)) {
      const it = this.item(this.abs(name));
      if (it && !it.isDir) return { kind: 'script', path: it.path };
      const withExt = this.item(this.abs(name + '.ps1'));
      if (withExt) return { kind: 'script', path: withExt.path };
      return null;
    }
    const base = l.replace(/\.(exe|com)$/, '');
    if (EXTERNALS.has(base)) return { kind: 'external', def: EXTERNALS.get(base)!, path: EXTERNALS.get(base)!.path };
    return null;
  }

  notRecognized(name: string, ctx: RunCtx): PsError {
    const here = this.item(this.abs(name)) ?? this.item(this.abs(name + '.ps1'));
    let msg =
      this.ps === '7'
        ? `The term '${name}' is not recognized as a name of a cmdlet, function, script file, or executable program.\nCheck the spelling of the name, or if a path was included, verify that the path is correct and try again.`
        : `The term '${name}' is not recognized as the name of a cmdlet, function, script file, or operable program.${here && !here.isDir ? '\n' : ' '}Check the spelling of the name, or if a path was included, verify that the path is correct and try again.`;
    void ctx;
    const e = new PsError(msg, 'ObjectNotFound', name, 'CommandNotFoundException', 'CommandNotFoundException');
    if (here && !here.isDir) {
      msg = `${this.ps === '7' ? 'The command' : 'The command'} "${name}" was not found, but does exist in the current location. ${this.ps === '7' ? 'PowerShell' : 'Windows PowerShell'} does not load commands from the current location by default (see 'Get-Help about_Command_Precedence').\n\nIf you trust this command, run the following command instead:`;
      (e as any).suggestion = `\nSuggestion [3,General]: ${msg}\n.\\${name}\n`;
    }
    return e;
  }

  async invoke(el: Extract<El, { t: 'cmd' }>, input: unknown[] | null, ctx: RunCtx): Promise<unknown[]> {
    const nameVal = await this.eval(el.name, ctx);
    if (nameVal instanceof ScriptBlock) return this.callBlock(nameVal, [], input ?? [], ctx);
    const name = str(nameVal);
    const r = this.resolveCommand(name);
    if (!r && unsimulated('windows', name)) {
      this.emitError(new PsError(unsimLine(name).trim(), 'NotImplemented', name, 'NotSupportedException', 'NotSimulated'), name, ctx);
      return [];
    }
    if (!r) {
      const e = this.notRecognized(name, ctx);
      this.emitError(e, name, ctx);
      if ((e as any).suggestion) this.write((e as any).suggestion);
      return [];
    }
    // evaluate arguments
    const args = await this.evalArgs(el.args, ctx);
    if (r.kind === 'function') {
      return this.callFunc(r.func!, args, input, ctx);
    }
    if (r.kind === 'script') return this.runScriptFile(r.path!, name, args, ctx);
    const def = r.def!;
    const display = def.name;
    let bound: Bound;
    try {
      bound = bind(def, args, this.ps);
    } catch (e) {
      if (e instanceof PsError) {
        this.emitError(e, display, ctx, name);
        return [];
      }
      throw e;
    }
    const silent = /^(silentlycontinue|ignore)$/i.test(str(bound.common.erroraction ?? ''));
    const call = {
      sh: this,
      input,
      ctx,
      name: display,
      typed: name,
      error: (e: PsError) => {
        if (!silent) this.emitError(e, display, ctx, name);
        else this.ok = false;
      },
    };
    try {
      return (await def.run(bound, call)) ?? [];
    } catch (e) {
      if (e instanceof PsError) {
        if (!silent) this.emitError(e, display, ctx, name);
        else this.ok = false;
        if (e.terminating) throw e;
        return [];
      }
      if (e instanceof DriveError) {
        this.emitError(new PsError(e.message, 'ObjectNotFound', e.drive, 'DriveNotFoundException', `DriveNotFound,Microsoft.PowerShell.Commands.${display.replace('-', '')}Command`), display, ctx);
        return [];
      }
      throw e;
    }
  }

  async evalArgs(args: Arg[], ctx: RunCtx): Promise<ArgVal[]> {
    const out: ArgVal[] = [];
    for (const a of args) {
      if (a.t === 'param') out.push({ param: a.name, value: a.value ? await this.eval(a.value, ctx) : undefined, hasValue: !!a.value, src: a.src, at: a.at });
      else out.push({ value: await this.eval(a.e, ctx), bare: a.e.t === 'str' && !!a.e.bare, at: a.at });
    }
    return out;
  }

  async callFunc(f: PsFunc, args: ArgVal[], input: unknown[] | null, ctx: RunCtx): Promise<unknown[]> {
    this.scopes.push({ vars: new Map() });
    try {
      const positional: unknown[] = [];
      const named = new Map<string, unknown>();
      for (let i = 0; i < args.length; i++) {
        const a = args[i];
        if (a.param !== undefined) {
          const p = f.params.find((x) => x.toLowerCase().startsWith(a.param!.toLowerCase()));
          if (p) {
            if (a.hasValue) named.set(p, a.value);
            else if (i + 1 < args.length && args[i + 1].param === undefined) named.set(p, args[++i].value);
            else named.set(p, true);
          } else positional.push('-' + a.param);
        } else positional.push(a.value);
      }
      const rest = [...positional];
      for (const p of f.params) this.setVariable(p, named.has(p) ? named.get(p) : rest.length ? rest.shift() : null, true);
      this.setVariable('args', rest, true);
      this.setVariable('input', input ?? [], true);
      if (input && input.length) this.setVariable('_', input[input.length - 1], true);
      try {
        return await this.execBlock(f.body, ctx);
      } catch (e) {
        if (e instanceof FlowSig && e.kind === 'return') return e.value;
        throw e;
      }
    } finally {
      this.scopes.pop();
    }
  }

  async runScriptFile(path: string, typed: string, args: ArgVal[], ctx: RunCtx): Promise<unknown[]> {
    const pol = this.effectivePolicy();
    const win = toWin(path);
    if (!/\.ps1$/i.test(path)) {
      // other files open with their app
      return [];
    }
    if (pol === 'Restricted' || pol === 'AllSigned') {
      const e = new PsError(
        `File ${win} cannot be loaded because running scripts is disabled on this system. For more information, see about_Execution_Policies at https:/go.microsoft.com/fwlink/?LinkID=135170.`,
        'SecurityError',
        '',
        'PSSecurityException',
        'UnauthorizedAccess',
      );
      this.emitError(e, typed, ctx);
      return [];
    }
    let src: string;
    try {
      src = this.fs.readFile(path);
    } catch {
      return [];
    }
    let body: Stmt[];
    try {
      body = parsePs(src);
    } catch (e) {
      if (e instanceof PsParseError || e instanceof IncompleteInput) {
        this.emitError(new PsError(e instanceof PsParseError ? e.message : 'Missing closing \'}\' in statement block or type definition.', 'ParserError', '', 'ParentContainsErrorRecordException', 'ParseError'), '', ctx);
        return [];
      }
      throw e;
    }
    const f: PsFunc = { name: typed, params: [], body };
    const params = (body[0] as any)?.param ? (body.shift() as any).els[0].e.items.map((x: any) => x.v) : [];
    f.params = params;
    try {
      return await this.callFunc(f, args, null, ctx);
    } catch (e) {
      if (e instanceof FlowSig && e.kind === 'exit') {
        this.setVariable('LASTEXITCODE', e.code);
        return [];
      }
      throw e;
    }
  }

  effectivePolicy() {
    return this.policy.CurrentUser !== 'Undefined' ? this.policy.CurrentUser : this.policy.LocalMachine;
  }

  /** run a script block with $_ = item */
  async callBlock(sb: ScriptBlock, args: unknown[], input: unknown[], ctx: RunCtx, dollarUnder?: unknown): Promise<unknown[]> {
    this.scopes.push({ vars: new Map() });
    try {
      if (dollarUnder !== undefined) this.setVariable('_', dollarUnder, true);
      this.setVariable('args', args, true);
      this.setVariable('input', input, true);
      sb.params.forEach((p, i) => this.setVariable(p, args[i] ?? null, true));
      try {
        return await this.execBlock(sb.body, ctx);
      } catch (e) {
        if (e instanceof FlowSig && e.kind === 'return') return e.value;
        throw e;
      }
    } finally {
      this.scopes.pop();
    }
  }

  // ---------------------------------------------------------------- expressions
  async eval(e: Expr, ctx: RunCtx): Promise<unknown> {
    switch (e.t) {
      case 'num':
        return e.v;
      case 'str':
        return e.v;
      case 'xstr': {
        let s = '';
        for (const p of e.parts) {
          if (typeof p === 'string') s += p;
          else {
            const v = await this.eval(p, ctx);
            s += Array.isArray(v) ? (v.length === 1 ? str(v[0]) : v.map(itemStr).join(' ')) : str(v);
          }
        }
        return s;
      }
      case 'var':
        return this.getVariable(e.name);
      case 'arr': {
        const out: unknown[] = [];
        for (const x of e.items) out.push(await this.eval(x, ctx));
        return out;
      }
      case 'hash': {
        const h = new Hashtable();
        for (const [k, v] of e.entries) {
          const vals = await this.execStmt(v, ctx, false);
          h.set(str(await this.eval(k, ctx)), vals.length === 1 ? vals[0] : vals);
        }
        return h;
      }
      case 'sb':
        return new ScriptBlock(e.body, e.src, e.params);
      case 'sub': {
        const r = await this.execBlock(e.body, ctx);
        return r.length === 1 ? r[0] : r.length === 0 ? null : r;
      }
      case 'arrsub':
        return await this.execBlock(e.body, ctx);
      case 'paren': {
        const r = await this.execStmt(e.s, ctx, false);
        if (e.s.t === 'pipe' && e.s.els.length === 1 && e.s.els[0].t === 'expr') {
          const inner = e.s.els[0].e;
          if (inner.t === 'arr' || inner.t === 'arrsub') return r;
        }
        return r.length === 1 ? r[0] : r.length === 0 ? null : r;
      }
      case 'bin': {
        if (e.op === 'and') return truthy(await this.eval(e.l, ctx)) && truthy(await this.eval(e.r, ctx));
        if (e.op === 'or') return truthy(await this.eval(e.l, ctx)) || truthy(await this.eval(e.r, ctx));
        return this.binary(e.op, await this.eval(e.l, ctx), await this.eval(e.r, ctx));
      }
      case 'un': {
        const v = await this.eval(e.e, ctx);
        if (e.op === 'not') return !truthy([v]);
        if (e.op === 'neg') return -toNum(v);
        if (e.op === 'split') return str(v).trim().split(/\s+/);
        if (e.op === 'join') return (Array.isArray(v) ? v : [v]).map(itemStr).join('');
        if (e.op === 'bnot') return ~toNum(v);
        return v;
      }
      case 'incr': {
        const cur = toNum(await this.eval(e.target, ctx));
        await this.assign(e.target, '=', e.op === '++' ? cur + 1 : cur - 1, ctx);
        return undefined;
      }
      case 'member': {
        if (e.stat) {
          const type = (e.o as any).name as string;
          return staticMember(type, str(await this.eval(e.name, ctx)), this);
        }
        const o = await this.eval(e.o, ctx);
        const name = str(await this.eval(e.name, ctx));
        const v = getProp(o, name, this.ps);
        return v === undefined ? null : v;
      }
      case 'call': {
        const args: unknown[] = [];
        for (const a of e.args) args.push(await this.eval(a, ctx));
        if (e.stat) return staticCall((e.o as any).name, e.name, args, this);
        const o = await this.eval(e.o, ctx);
        return callMethod(o, e.name, args, this, ctx);
      }
      case 'index': {
        const o = await this.eval(e.o, ctx);
        const i = await this.eval(e.i, ctx);
        if (o instanceof Hashtable) return o.get(str(i)) ?? null;
        const seq: unknown[] | string | null = Array.isArray(o) ? o : typeof o === 'string' ? o : o === null ? null : [o];
        if (seq === null) throw new PsError('Cannot index into a null array.', 'InvalidOperation', '', 'RuntimeException', 'NullArray');
        const one = (n: number) => {
          const idx = n < 0 ? seq.length + n : n;
          return idx >= 0 && idx < seq.length ? seq[idx] : null;
        };
        if (Array.isArray(i)) return i.map((x) => one(toNum(x)));
        return one(toNum(i));
      }
      case 'type':
        return new PSObj('System.RuntimeType', { Name: e.name, FullName: e.name, __str: e.name, __type: e.name });
      case 'cast':
        return this.cast(e.type, await this.eval(e.e, ctx));
    }
  }

  cast(type: string, v: unknown): unknown {
    const t = type.toLowerCase().replace(/^system\./, '');
    switch (t) {
      case 'int':
      case 'int32':
      case 'int64':
      case 'long':
        return Math.round(toNum(v, type));
      case 'double':
      case 'float':
      case 'decimal':
      case 'single':
        return toNum(v, type);
      case 'string':
        return str(v);
      case 'bool':
      case 'boolean':
        return truthy([v]);
      case 'char':
        return typeof v === 'number' ? String.fromCharCode(v) : str(v)[0];
      case 'array':
      case 'object[]':
        return Array.isArray(v) ? v : [v];
      case 'datetime': {
        const d = v instanceof Date ? v : new Date(str(v));
        if (isNaN(d.getTime())) throw new PsError(`Cannot convert value "${str(v)}" to type "System.DateTime". Error: "String '${str(v)}' was not recognized as a valid DateTime."`, 'InvalidArgument', '', 'RuntimeException', 'InvalidCastParseTargetInvocationWithFormatProvider');
        return d;
      }
      case 'pscustomobject':
      case 'psobject':
        if (v instanceof Hashtable) {
          const o = new PSObj();
          for (const [k, x] of v.map) o.set(k, x);
          return o;
        }
        return v;
      case 'ordered':
      case 'hashtable':
        return v;
      default:
        return v;
    }
  }

  binary(op: string, l: unknown, r: unknown): unknown {
    const cs = op.startsWith('c') && op !== 'contains';
    const o = cs ? op.slice(1) : op;
    switch (o) {
      case '+':
        if (Array.isArray(l)) return [...l, ...(Array.isArray(r) ? r : [r])];
        if (typeof l === 'string') return l + str(r);
        if (l instanceof Hashtable && r instanceof Hashtable) {
          const h = new Hashtable();
          for (const [k, v] of l.map) h.set(k, v);
          for (const [k, v] of r.map) h.set(k, v);
          return h;
        }
        if (l instanceof Date) return new Date(l.getTime() + toNum(r));
        if (l === null) return r;
        return toNum(l) + toNum(r);
      case '-':
        if (l instanceof Date && r instanceof Date) return new PSObj('System.TimeSpan', { Days: Math.floor((l.getTime() - r.getTime()) / 864e5), TotalDays: (l.getTime() - r.getTime()) / 864e5 });
        return toNum(l) - toNum(r);
      case '*':
        if (typeof l === 'string') return l.repeat(Math.max(0, toNum(r)));
        if (Array.isArray(l)) return Array.from({ length: toNum(r) }, () => l).flat();
        return toNum(l) * toNum(r);
      case '/': {
        const d = toNum(r);
        if (d === 0) throw new PsError('Attempted to divide by zero.', 'NotSpecified', '', 'RuntimeException', 'RuntimeException');
        return toNum(l) / d;
      }
      case '%':
        return toNum(l) % toNum(r);
      case '..': {
        const a = Math.trunc(toNum(l));
        const b = Math.trunc(toNum(r));
        const out: number[] = [];
        if (Math.abs(b - a) > 100000) throw new PsError('The range is too big.', 'InvalidOperation');
        for (let i = a; a <= b ? i <= b : i >= b; a <= b ? i++ : i--) out.push(i);
        return out;
      }
      case 'f':
        return formatOp(str(l), Array.isArray(r) ? r : [r]);
      case 'xor':
        return truthy([l]) !== truthy([r]);
      case 'join':
        return (Array.isArray(l) ? l : [l]).map(itemStr).join(str(r));
      case 'split':
        return str(l).split(new RegExp(str(r), cs ? '' : 'i'));
      case 'replace': {
        const [pat, rep] = Array.isArray(r) ? [str(r[0]), str(r[1] ?? '')] : [str(r), ''];
        const re = new RegExp(pat, cs ? 'g' : 'gi');
        if (Array.isArray(l)) return l.map((x) => str(x).replace(re, rep));
        return str(l).replace(re, rep);
      }
      case 'is':
      case 'isnot': {
        const tn = r instanceof PSObj ? str(r.get('__type')) : str(r);
        const actual = typeNameOf(l).toLowerCase();
        const want = tn.toLowerCase().replace(/^system\./, '');
        const alias: Record<string, string[]> = { int: ['system.int32'], string: ['system.string'], double: ['system.double', 'system.int32'], bool: ['system.boolean'], array: ['system.object[]'], hashtable: ['system.collections.hashtable'], datetime: ['system.datetime'], 'system.io.fileinfo': ['system.io.fileinfo'], 'io.fileinfo': ['system.io.fileinfo'], 'io.directoryinfo': ['system.io.directoryinfo'] };
        const hit = (alias[want] ?? ['system.' + want, want]).includes(actual);
        return o === 'is' ? hit : !hit;
      }
      case 'as':
        try {
          return this.cast(r instanceof PSObj ? str(r.get('__type')) : str(r), l);
        } catch {
          return null;
        }
      case 'contains':
      case 'notcontains': {
        const arr = Array.isArray(l) ? l : [l];
        const hit = arr.some((x) => cmp(x, r, cs) === 0);
        return o === 'contains' ? hit : !hit;
      }
      case 'in':
      case 'notin': {
        const arr = Array.isArray(r) ? r : [r];
        const hit = arr.some((x) => cmp(x, l, cs) === 0);
        return o === 'in' ? hit : !hit;
      }
    }
    // comparison operators; an array on the left filters
    if (Array.isArray(l)) return l.filter((x) => this.compare(o, x, r, cs));
    return this.compare(o, l, r, cs);
  }

  compare(o: string, l: unknown, r: unknown, cs: boolean): boolean {
    switch (o) {
      case 'eq':
        return cmp(l, r, cs) === 0;
      case 'ne':
        return cmp(l, r, cs) !== 0;
      case 'gt':
        return cmp(l, r, cs) > 0;
      case 'ge':
        return cmp(l, r, cs) >= 0;
      case 'lt':
        return cmp(l, r, cs) < 0;
      case 'le':
        return cmp(l, r, cs) <= 0;
      case 'like':
      case 'notlike': {
        const re = wild(str(r));
        const m = cs ? new RegExp(re.source, 's').test(str(l)) : re.test(str(l));
        return o === 'like' ? m : !m;
      }
      case 'match':
      case 'notmatch': {
        const m = new RegExp(str(r), cs ? '' : 'i').exec(str(l));
        if (m && o === 'match') {
          const h = new Hashtable();
          m.forEach((g, i) => g !== undefined && h.set(String(i), g));
          if (m.groups) for (const [k, g] of Object.entries(m.groups)) if (g !== undefined) h.set(k, g);
          this.setVariable('Matches', h);
        }
        return o === 'match' ? !!m : !m;
      }
    }
    throw new PsError(`You must provide a value expression following the '-${o}' operator.`, 'ParserError', '', 'ParentContainsErrorRecordException', 'ExpectedValueExpression');
  }

  // ---------------------------------------------------------------- PSReadLine look
  /** syntax colours of PSReadLine (Command yellow, Parameter grey, String cyan, Variable green) */
  highlight(line: string): string {
    const C = { cmd: '\x1b[93m', param: '\x1b[90m', str: '\x1b[36m', var: '\x1b[92m', num: '\x1b[97m', op: '\x1b[90m', kw: '\x1b[92m', cmt: '\x1b[32m', def: '\x1b[39m' };
    let out = '';
    let i = 0;
    let cmdPos = true;
    while (i < line.length) {
      const rest = line.slice(i);
      let m: RegExpExecArray | null;
      if ((m = /^\s+/.exec(rest))) {
        out += m[0];
      } else if ((m = /^#.*/.exec(rest))) {
        out += C.cmt + m[0] + C.def;
      } else if ((m = /^("([^"`]|`.)*"?|'([^']|'')*'?)/.exec(rest))) {
        out += C.str + m[0] + C.def;
        cmdPos = false;
      } else if ((m = /^\$(\{[^}]*\}?|[\w:?^]*)/.exec(rest))) {
        out += C.var + m[0] + C.def;
        cmdPos = false;
      } else if ((m = /^(\||;|\(|\)|\{|\}|=|,|\[|\]|>>?|&)/.exec(rest))) {
        out += C.op + m[0] + C.def;
        cmdPos = /[|;({=&]/.test(m[0]);
      } else if ((m = /^-[\p{L}_][\p{L}\d_-]*/u.exec(rest))) {
        out += C.param + m[0] + C.def;
      } else if ((m = /^\d+(\.\d+)?(kb|mb|gb)?(?![\w])/i.exec(rest))) {
        out += C.num + m[0] + C.def;
        cmdPos = false;
      } else if ((m = /^[^\s|;(){}=,"'$]+/.exec(rest))) {
        const w = m[0];
        if (cmdPos && /^(if|else|elseif|foreach|for|while|do|until|function|return|break|continue|exit|param|in|switch)$/i.test(w)) out += C.kw + w + C.def;
        else if (cmdPos) {
          out += C.cmd + w + C.def;
          cmdPos = false;
        } else out += w;
      } else {
        m = [rest[0]] as unknown as RegExpExecArray;
        out += rest[0];
      }
      i += m[0].length;
    }
    return out;
  }

  /** PowerShell tab completion: returns the replaced range and the choices */
  complete(line: string, cur: number): { start: number; end: number; items: string[] } {
    const before = line.slice(0, cur);
    let ws = before.length;
    let inQuote = false;
    for (let i = 0; i < before.length; i++) if (before[i] === "'") inQuote = !inQuote;
    while (ws > 0 && (inQuote ? before[ws - 1] !== "'" : !/[\s|;(]/.test(before[ws - 1]))) ws--;
    if (inQuote) ws--;
    const word = before.slice(ws).replace(/^'/, '').replace(/'$/, '');
    const head = before.slice(0, ws).trimEnd();
    const cmdPos = !head || /[|;({]$/.test(head);
    let items: string[] = [];
    if (word.startsWith('-') && !cmdPos) {
      // parameter names of the current command
      const cmdName = head.split(/[|;(]/).pop()!.trim().split(/\s+/)[0];
      const r = cmdName ? this.resolveCommand(cmdName) : null;
      const ps = r?.def?.params ?? [];
      const all = [...ps.map((p) => p.name), 'ErrorAction', 'Verbose', 'WhatIf', 'Confirm'];
      items = all.filter((p) => p.toLowerCase().startsWith(word.slice(1).toLowerCase())).map((p) => '-' + p);
    } else if (word.startsWith('$')) {
      const names = new Set<string>(['true', 'false', 'null', 'HOME', 'PWD', 'PROFILE', 'PSVersionTable', 'env:']);
      for (const s of this.scopes) for (const v of s.vars.values()) names.add(v.name);
      if (/^\$env:/i.test(word)) items = [...this.env.keys()].filter((k) => k.toLowerCase().startsWith(word.slice(5).toLowerCase())).sort().map((k) => '$env:' + k);
      else items = [...names].filter((n) => n.toLowerCase().startsWith(word.slice(1).toLowerCase())).sort().map((n) => '$' + n);
    } else if (cmdPos && !/[\\/.]/.test(word) && word) {
      const names = new Set<string>();
      for (const d of CMDLETS.values()) if (!d.only || d.only === this.ps) names.add(d.name);
      for (const f of this.funcs.values()) names.add(f.name);
      for (const a of this.aliases.keys()) names.add(a);
      for (const [k, d] of EXTERNALS) names.add(k);
      items = [...names].filter((n) => n.toLowerCase().startsWith(word.toLowerCase())).sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
    }
    if (!items.length && !word.startsWith('-') && !word.startsWith('$')) {
      // paths
      const sepAt = Math.max(word.lastIndexOf('\\'), word.lastIndexOf('/'));
      const dirPart = sepAt >= 0 ? word.slice(0, sepAt + 1) : '';
      const base = word.slice(dirPart.length);
      let dir: string;
      try {
        dir = this.abs(dirPart || '.');
      } catch {
        dir = '';
      }
      const node = dir ? this.fs.lookup(dir) : null;
      if (node?.type === 'dir') {
        const kids = [...node.children!.values()].filter((c) => c.name.toLowerCase().startsWith(base.toLowerCase()) && !isHidden(c.name));
        kids.sort((a, b) => (a.type === 'dir' ? 0 : 1) - (b.type === 'dir' ? 0 : 1) || a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
        items = kids.map((c) => {
          const prefix = dirPart || '.\\';
          let p = prefix.replace(/\//g, '\\') + c.name + (c.type === 'dir' ? '\\' : '');
          if (/[\s()&,;'$]/.test(p)) p = `'${p.replace(/'/g, "''")}'`;
          return p;
        });
      }
    }
    return { start: ws, end: cur, items };
  }
}

export interface ArgVal {
  at?: [number, number];
  param?: string;
  value: unknown;
  hasValue?: boolean;
  bare?: boolean;
  src?: string;
}

// ------------------------------------------------------------------ helpers
export function stripAnsi(s: string) {
  return s.replace(/\x1b\[[0-9;]*m/g, '');
}

export function truthy(v: unknown[] | unknown): boolean {
  const arr = Array.isArray(v) ? v : [v];
  if (arr.length === 0) return false;
  if (arr.length > 1) return true;
  const x = arr[0];
  if (Array.isArray(x)) return x.length > 0 && (x.length > 1 || truthy(x));
  if (x === null || x === undefined) return false;
  if (typeof x === 'boolean') return x;
  if (typeof x === 'number') return x !== 0;
  if (typeof x === 'string') return x.length > 0;
  return true;
}

export function toNum(v: unknown, type = 'System.Int32'): number {
  if (typeof v === 'number') return v;
  if (v instanceof EnumVal) return v.value;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (v === null || v === undefined) return 0;
  if (Array.isArray(v) && v.length === 1) return toNum(v[0], type);
  const s = str(v).trim();
  if (s === '') return 0;
  const m = /^(0x[\da-f]+|[+-]?\d*\.?\d+(e[+-]?\d+)?)(kb|mb|gb|tb)?$/i.exec(s);
  if (m) {
    const base = /^0x/i.test(m[1]) ? parseInt(m[1], 16) : Number(m[1]);
    const mul = { kb: 1024, mb: 1024 ** 2, gb: 1024 ** 3, tb: 1024 ** 4 }[(m[3] ?? '').toLowerCase() as 'kb'] ?? 1;
    return base * mul;
  }
  throw new PsError(`Cannot convert value "${s}" to type "${type.startsWith('System.') ? type : 'System.' + type[0].toUpperCase() + type.slice(1)}". Error: "The input string '${s}' was not in a correct format."`, 'InvalidArgument', '', 'RuntimeException', 'InvalidCastFromStringToInteger');
}

/** compare like PowerShell: the right side converts to the type of the left side */
export function cmp(l: unknown, r: unknown, cs = false): number {
  if (l === null || l === undefined) return r === null || r === undefined ? 0 : -1;
  // an enum compares by number; a name on the right converts to the enum (Status -eq 'Running')
  if (l instanceof EnumVal) {
    const b = r instanceof EnumVal ? r.value : typeof r === 'number' ? r : enumValue(l.type, str(r));
    if (b === undefined) return str(l).localeCompare(str(r));
    return l.value === b ? 0 : l.value < b ? -1 : 1;
  }
  if (typeof l === 'number' || l instanceof Date) {
    const a = l instanceof Date ? l.getTime() : l;
    let b: number;
    try {
      b = r instanceof Date ? r.getTime() : l instanceof Date ? new Date(str(r)).getTime() : toNum(r);
    } catch {
      return str(l).localeCompare(str(r));
    }
    return a === b ? 0 : a < b ? -1 : 1;
  }
  if (typeof l === 'boolean') return l === truthy([r]) ? 0 : l ? 1 : -1;
  const a = str(l);
  const b = str(r);
  if (cs) return a === b ? 0 : a < b ? -1 : 1;
  return a.localeCompare(b, 'en', { sensitivity: 'accent' });
}

function formatOp(fmt: string, args: unknown[]): string {
  return fmt.replace(/\{(\d+)(?:,(-?\d+))?(?::([^}]+))?\}|\{\{|\}\}/g, (m, idx, align, spec) => {
    if (m === '{{') return '{';
    if (m === '}}') return '}';
    const v = args[Number(idx)];
    let s: string;
    if (spec && typeof v === 'number') s = numFormat(v, spec);
    else if (spec && v instanceof Date) s = netDate(v, spec);
    else s = str(v);
    if (align) {
      const w = Number(align);
      s = w < 0 ? s.padEnd(-w) : s.padStart(w);
    }
    return s;
  });
}

export function numFormat(v: number, spec: string): string {
  const m = /^([A-Za-z])(\d*)$/.exec(spec);
  if (!m) {
    // custom: 0.00, #,##0
    const dec = (spec.split('.')[1] ?? '').replace(/[^0#]/g, '').length;
    const s = v.toFixed(dec);
    return spec.includes(',') ? Number(s).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec }) : s;
  }
  const p = m[2] === '' ? undefined : Number(m[2]);
  switch (m[1].toUpperCase()) {
    case 'N':
      return v.toLocaleString('en-US', { minimumFractionDigits: p ?? 2, maximumFractionDigits: p ?? 2 });
    case 'F':
      return v.toFixed(p ?? 2);
    case 'D':
      return String(Math.trunc(v)).padStart(p ?? 0, '0');
    case 'P':
      return (v * 100).toLocaleString('en-US', { minimumFractionDigits: p ?? 2, maximumFractionDigits: p ?? 2 }) + ' %';
    case 'X':
      return Math.trunc(v).toString(16).toUpperCase().padStart(p ?? 0, '0');
    case 'C':
      return '$' + v.toLocaleString('en-US', { minimumFractionDigits: p ?? 2, maximumFractionDigits: p ?? 2 });
    default:
      return numStr(v);
  }
}

function staticMember(type: string, name: string, sh: PwshShell): unknown {
  const t = type.toLowerCase().replace(/^system\./, '');
  const n = name.toLowerCase();
  if (t === 'math') return ({ pi: Math.PI, e: Math.E } as Record<string, number>)[n] ?? null;
  if (t === 'datetime') return n === 'now' ? new Date() : n === 'today' ? new Date(new Date().toDateString()) : null;
  if (t === 'environment') {
    const map: Record<string, unknown> = { username: sh.opt.user, machinename: sh.opt.host, osversion: 'Microsoft Windows NT 10.0.26100.0', newline: '\r\n', processorcount: 8, currentdirectory: sh.winCwd, userdomainname: sh.opt.host, is64bitoperatingsystem: true };
    return map[n] ?? null;
  }
  if (t === 'int' || t === 'int32') return n === 'maxvalue' ? 2147483647 : n === 'minvalue' ? -2147483648 : null;
  if (t === 'string' && n === 'empty') return '';
  return null;
}

function staticCall(type: string, name: string, args: unknown[], sh: PwshShell): unknown {
  const t = type.toLowerCase().replace(/^system\./, '');
  const n = name.toLowerCase();
  const a = args.map((x) => x);
  if (t === 'math') {
    const nums = a.map((x) => toNum(x));
    switch (n) {
      case 'round': {
        const d = nums[1] ?? 0;
        // .NET rounds half to even
        const f = 10 ** d;
        const x = nums[0] * f;
        const r = Math.round(x);
        return (Math.abs(x % 1) === 0.5 && r % 2 !== 0 ? r - 1 : r) / f;
      }
      case 'floor':
        return Math.floor(nums[0]);
      case 'ceiling':
        return Math.ceil(nums[0]);
      case 'sqrt':
        return Math.sqrt(nums[0]);
      case 'pow':
        return nums[0] ** nums[1];
      case 'abs':
        return Math.abs(nums[0]);
      case 'max':
        return Math.max(nums[0], nums[1]);
      case 'min':
        return Math.min(nums[0], nums[1]);
      case 'truncate':
        return Math.trunc(nums[0]);
    }
  }
  if (t === 'string') {
    if (n === 'isnullorempty') return a[0] === null || str(a[0]) === '';
    if (n === 'isnullorwhitespace') return a[0] === null || str(a[0]).trim() === '';
    if (n === 'join') return (Array.isArray(a[1]) ? a[1] : a.slice(1)).map(str).join(str(a[0]));
  }
  if ((t === 'io.path' || t === 'path') && n === 'combine') return a.map(str).join('\\').replace(/\\+/g, '\\');
  if ((t === 'io.file' || t === 'file') && n === 'exists') return !!sh.item(sh.abs(str(a[0])));
  if ((t === 'io.file' || t === 'file') && n === 'readalltext') return sh.fs.readFile(sh.abs(str(a[0])));
  if (t === 'datetime' && n === 'parse') return new Date(str(a[0]));
  if (t === 'guid' && n === 'newguid') return crypto.randomUUID?.() ?? '6f3c2a1e-0b7d-4f5e-9a41-2c8d7e3b1f90';
  throw new PsError(`Method invocation failed because [${type}] does not contain a method named '${name}'.`, 'InvalidOperation', '', 'RuntimeException', 'MethodNotFound');
}

async function callMethod(o: unknown, name: string, args: unknown[], sh: PwshShell, ctx: RunCtx): Promise<unknown> {
  const n = name.toLowerCase();
  const a = args;
  if (n === 'tostring') {
    if (o instanceof Date && a.length) return netDate(o, str(a[0]));
    if (typeof o === 'number' && a.length) return numFormat(o, str(a[0]));
    return str(o);
  }
  if (n === 'gettype') {
    const t = new PSObj('System.RuntimeType', { IsPublic: true, IsSerial: true, Name: typeNameOf(o).split('.').pop(), BaseType: typeof o === 'string' ? 'System.Object' : Array.isArray(o) ? 'System.Array' : o instanceof EnumVal ? 'System.Enum' : 'System.ValueType', __table: true });
    t.hidden = new Map<string, unknown>([['FullName', typeNameOf(o)], ['Namespace', typeNameOf(o).split('.').slice(0, -1).join('.')]]);
    return t;
  }
  if (typeof o === 'string') {
    switch (n) {
      case 'toupper':
      case 'toupperinvariant':
        return o.toUpperCase();
      case 'tolower':
      case 'tolowerinvariant':
        return o.toLowerCase();
      case 'trim':
        return a.length ? o.replace(new RegExp(`^[${esc(str(a[0]))}]+|[${esc(str(a[0]))}]+$`, 'g'), '') : o.trim();
      case 'trimstart':
        return o.replace(/^\s+/, '');
      case 'trimend':
        return a.length ? o.replace(new RegExp(`[${esc(str(a[0]))}]+$`), '') : o.replace(/\s+$/, '');
      case 'replace':
        return o.split(str(a[0])).join(str(a[1]));
      case 'split':
        return a.length ? o.split(new RegExp(`[${esc(a.map(str).join(''))}]`)) : o.split(/\s/);
      case 'substring':
        return a.length > 1 ? o.substr(toNum(a[0]), toNum(a[1])) : o.slice(toNum(a[0]));
      case 'contains':
        return o.includes(str(a[0]));
      case 'startswith':
        return o.startsWith(str(a[0]));
      case 'endswith':
        return o.endsWith(str(a[0]));
      case 'indexof':
        return o.indexOf(str(a[0]));
      case 'padleft':
        return o.padStart(toNum(a[0]), a[1] ? str(a[1]) : ' ');
      case 'padright':
        return o.padEnd(toNum(a[0]), a[1] ? str(a[1]) : ' ');
      case 'insert':
        return o.slice(0, toNum(a[0])) + str(a[1]) + o.slice(toNum(a[0]));
      case 'remove':
        return a.length > 1 ? o.slice(0, toNum(a[0])) + o.slice(toNum(a[0]) + toNum(a[1])) : o.slice(0, toNum(a[0]));
      case 'tochararray':
        return [...o];
      case 'equals':
        return o === str(a[0]);
    }
  }
  if (Array.isArray(o)) {
    switch (n) {
      case 'contains':
        return o.some((x) => cmp(x, a[0], true) === 0);
      case 'indexof':
        return o.findIndex((x) => cmp(x, a[0], true) === 0);
      case 'where': {
        const sb = a[0] as ScriptBlock;
        const out: unknown[] = [];
        for (const x of o) if (truthy(await sh.callBlock(sb, [], [], ctx, x))) out.push(x);
        return out;
      }
      case 'foreach': {
        const sb = a[0] as ScriptBlock;
        const out: unknown[] = [];
        for (const x of o) out.push(...(await sh.callBlock(sb, [], [], ctx, x)));
        return out;
      }
    }
  }
  if (o instanceof Date) {
    const add = (ms: number) => new Date(o.getTime() + ms);
    switch (n) {
      case 'adddays':
        return add(toNum(a[0]) * 864e5);
      case 'addhours':
        return add(toNum(a[0]) * 36e5);
      case 'addminutes':
        return add(toNum(a[0]) * 6e4);
      case 'addseconds':
        return add(toNum(a[0]) * 1e3);
      case 'addmonths': {
        const d = new Date(o);
        d.setMonth(d.getMonth() + toNum(a[0]));
        return d;
      }
      case 'addyears': {
        const d = new Date(o);
        d.setFullYear(d.getFullYear() + toNum(a[0]));
        return d;
      }
      case 'toshortdatestring':
        return netDate(o, 'd');
      case 'tolongdatestring':
        return netDate(o, 'D');
      case 'toshorttimestring':
        return netDate(o, 't');
    }
  }
  if (o instanceof Hashtable) {
    switch (n) {
      case 'add':
        if (o.map.has(o.keyOf(str(a[0])))) throw new PsError(`Exception calling "Add" with "2" argument(s): "Item has already been added. Key in dictionary: '${str(a[0])}'  Key being added: '${str(a[0])}'"`, 'NotSpecified', '', 'MethodInvocationException', 'ArgumentException');
        o.set(str(a[0]), a[1]);
        return undefined;
      case 'remove':
        o.map.delete(o.keyOf(str(a[0])));
        return undefined;
      case 'containskey':
        return o.map.has(o.keyOf(str(a[0])));
    }
  }
  if (o instanceof ScriptBlock && n === 'invoke') return sh.callBlock(o, a, [], ctx);
  if (o === null) throw new PsError('You cannot call a method on a null-valued expression.', 'InvalidOperation', '', 'RuntimeException', 'InvokeMethodOnNull');
  throw new PsError(`Method invocation failed because [${typeNameOf(o)}] does not contain a method named '${name}'.`, 'InvalidOperation', '', 'RuntimeException', 'MethodNotFound');
}

const esc = (s: string) => s.replace(/[\]\\^-]/g, '\\$&');

// ------------------------------------------------------------------ parameter binding
export function bind(def: CmdletDef, args: ArgVal[], flavor: PsFlavor): Bound {
  const named = new Map<string, unknown>();
  const ats = new Map<string, [number, number] | undefined>();
  const common: Record<string, unknown> = {};
  const positional: unknown[] = [];
  const COMMON = ['ErrorAction', 'WarningAction', 'Verbose', 'Debug', 'WhatIf', 'Confirm', 'OutVariable', 'ErrorVariable'];
  if (def.kind === 'Application') {
    // native programs get every argument as text, parameters included
    const raw = args.map((a) => (a.param !== undefined ? a.src ?? '-' + a.param : a.value));
    return { get: () => undefined, has: () => false, sw: () => false, rest: raw, common };
  }
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a.param === undefined) {
      positional.push(a.value);
      continue;
    }
    const want = a.param.toLowerCase();
    // a parameter may exist in one PowerShell version only (ConvertTo-Csv -UseQuotes: 7)
    const params = def.params.filter((p) => !p.ps || p.ps === flavor);
    const cands = params.filter((p) => p.name.toLowerCase() === want || p.aliases?.some((x) => x.toLowerCase() === want));
    let p: PDef | undefined = cands[0];
    if (!p) {
      const pre = params.filter((x) => x.name.toLowerCase().startsWith(want));
      if (pre.length > 1) {
        throw at(new PsError(`Parameter cannot be processed because the parameter name '${a.param}' is ambiguous. Possible matches include: ${pre.map((x) => '-' + x.name).join(' ')}.`, 'InvalidArgument', '', 'ParameterBindingException', `AmbiguousParameter,Microsoft.PowerShell.Commands.${def.name.replace('-', '')}Command`), a.at);
      }
      p = pre[0];
    }
    if (!p) {
      const c = COMMON.find((x) => x.toLowerCase().startsWith(want) || (want === 'ea' && x === 'ErrorAction'));
      if (c) {
        if (c === 'ErrorAction' || c === 'OutVariable' || c === 'ErrorVariable' || c === 'WarningAction') common[c.toLowerCase()] = a.hasValue ? a.value : args[++i]?.value;
        else common[c.toLowerCase()] = a.hasValue ? a.value : true;
        continue;
      }
      throw at(new PsError(`A parameter cannot be found that matches parameter name '${a.param}'.`, 'InvalidArgument', '', 'ParameterBindingException', `NamedParameterNotFound,Microsoft.PowerShell.Commands.${def.name.replace('-', '')}Command`), a.at);
    }
    if (p.sw) named.set(p.name, a.hasValue ? truthy([a.value]) : true);
    else if (a.hasValue) {
      named.set(p.name, a.value);
      ats.set(p.name, a.at);
    } else {
      const next = args[i + 1];
      if (!next || next.param !== undefined) {
        throw at(new PsError(`Missing an argument for parameter '${p.name}'. Specify a parameter of type '${p.type ?? (/^(Literal)?Path$/.test(p.name) ? 'System.String[]' : 'System.String')}' and try again.`, 'InvalidArgument', '', 'ParameterBindingException', `MissingArgument,Microsoft.PowerShell.Commands.${def.name.replace('-', '')}Command`), a.at);
      }
      named.set(p.name, next.value);
      ats.set(p.name, next.at);
      i++;
    }
  }
  const posParams = def.params.filter((p) => p.pos !== undefined && !named.has(p.name)).sort((a, b) => a.pos! - b.pos!);
  const rest: unknown[] = [];
  for (const v of positional) {
    const p = posParams.shift();
    if (p) {
      if (p.rest) {
        // "a, b" is one argument that is an array: its items are the values
        named.set(p.name, Array.isArray(v) ? [...v] : [v]);
        posParams.unshift(p);
        (p as any)._collect = true;
        continue;
      }
      named.set(p.name, v);
    } else {
      const collector = def.params.find((x) => x.rest && named.has(x.name));
      if (collector) (named.get(collector.name) as unknown[]).push(...(Array.isArray(v) ? v : [v]));
      else rest.push(v);
    }
  }
  for (const p of def.params) delete (p as any)._collect;
  if (rest.length && !def.acceptsRest) {
    throw new PsError(`A positional parameter cannot be found that accepts argument '${str(rest[0])}'.`, 'InvalidArgument', '', 'ParameterBindingException', `PositionalParameterNotFound,Microsoft.PowerShell.Commands.${def.name.replace('-', '')}Command`);
  }
  void flavor;
  return {
    get: (n: string) => named.get(n),
    at: (n: string) => ats.get(n),
    has: (n: string) => named.has(n),
    sw: (n: string) => truthy([named.get(n) ?? false]),
    rest,
    common,
  };
}

export { propNames, FormatText, FileItem, PSObj, Hashtable, ScriptBlock, ProcessItem, toWin, childCI, str };
