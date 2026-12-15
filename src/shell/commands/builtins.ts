import { def, Ctx, ExitSignal, registry, Suspend } from '../shell';
import { FsError } from '../vfs';
import { readInput } from '../util';

const B = (name: string, fn: (ctx: Ctx) => number | Promise<number>) => def(name, { fn, builtin: true });

B('cd', (ctx) => {
  const { sh, args } = ctx;
  const zsh = sh.name === 'zsh';
  const a = args.filter((x) => x !== '-L' && x !== '-P');
  if (sh.posix) {
    // dash: one message for every failure
    const target = a[0] ?? sh.getVar('HOME') ?? '/';
    const dest = target === '-' ? sh.oldpwd || sh.cwd : target;
    const node = sh.fs.lookup(sh.abs(dest));
    if (!node || node.type !== 'dir' || (!sh.fs.asRoot && !sh.root && !(node.owner === sh.opt.user ? node.mode & 0o100 : node.mode & 0o001))) {
      // FreeBSD sh: cd: x: No such file or directory
      const why = !node ? 'No such file or directory' : node.type !== 'dir' ? 'Not a directory' : 'Permission denied';
      if (sh.opt.env === 'openbsd') ctx.err(sh.builtinErr('cd', `${target} - ${why}`));
      else if (sh.opt.env === 'alpine') ctx.err(sh.builtinErr('cd', `can't cd to ${target}: ${why}`));
      else if (sh.opt.env === 'freebsd') ctx.err(sh.builtinErr('cd', `${target}: ${!node ? 'No such file or directory' : node.type !== 'dir' ? 'Not a directory' : 'Permission denied'}`));
      else ctx.err(sh.builtinErr('cd', `can't cd to ${target}`));
      return 2;
    }
    sh.oldpwd = sh.cwd;
    sh.cwd = sh.abs(dest);
    sh.setVar('PWD', sh.cwd);
    sh.setVar('OLDPWD', sh.oldpwd);
    if (target === '-') ctx.out(sh.cwd + '\n');
    return 0;
  }
  if (a.length > 1) {
    if (zsh) ctx.err(`cd: string not in pwd: ${a[0]}\n`);
    else ctx.err(sh.builtinErr('cd', 'too many arguments'));
    return 1;
  }
  let target = a[0] ?? sh.getVar('HOME') ?? '/';
  let print = false;
  if (target === '-') {
    if (!sh.oldpwd) {
      ctx.err(zsh ? `cd: no such file or directory: -\n` : sh.builtinErr('cd', 'OLDPWD not set'));
      return 1;
    }
    target = sh.oldpwd;
    print = true;
  }
  const abs = sh.abs(target);
  const node = sh.fs.lookup(abs);
  if (!node) {
    // a/b where a is a file -> Not a directory
    let code: 'ENOENT' | 'ENOTDIR' = 'ENOENT';
    try {
      sh.fs.stat(abs);
    } catch (e) {
      code = (e as FsError).code === 'ENOTDIR' ? 'ENOTDIR' : 'ENOENT';
    }
    ctx.err(zsh ? `cd: ${code === 'ENOENT' ? 'no such file or directory' : 'not a directory'}: ${target}\n` : sh.builtinErr('cd', `${target}: ${code === 'ENOENT' ? 'No such file or directory' : 'Not a directory'}`));
    return 1;
  }
  if (node.type !== 'dir') {
    ctx.err(zsh ? `cd: not a directory: ${target}\n` : sh.builtinErr('cd', `${target}: Not a directory`));
    return 1;
  }
  if (!sh.fs.asRoot && !sh.root && !(node.owner === sh.opt.user ? node.mode & 0o100 : node.mode & 0o001)) {
    ctx.err(zsh ? `cd: permission denied: ${target}\n` : sh.builtinErr('cd', `${target}: Permission denied`));
    return 1;
  }
  sh.oldpwd = sh.cwd;
  sh.cwd = abs;
  sh.setVar('PWD', abs);
  sh.setVar('OLDPWD', sh.oldpwd);
  if (print) ctx.out(zsh ? sh.tildify(abs) + '\n' : abs + '\n');
  return 0;
});

import { winPath } from './windows';

B('pwd', (ctx) => {
  // Git Bash: pwd -W prints the Windows path (C:/Users/...)
  if (ctx.sh.opt.env === 'gitbash' && ctx.args.includes('-W')) {
    ctx.out(winPath(ctx.sh.cwd, '/') + '\n');
    return 0;
  }
  ctx.out(ctx.sh.cwd + '\n');
  return 0;
});

function unescape(s: string): { text: string; stop: boolean } {
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c !== '\\') {
      out += c;
      continue;
    }
    const n = s[++i];
    switch (n) {
      case 'n': out += '\n'; break;
      case 't': out += '\t'; break;
      case 'a': out += '\x07'; break;
      case 'b': out += '\b'; break;
      case 'r': out += '\r'; break;
      case 'v': out += '\v'; break;
      case 'f': out += '\f'; break;
      case 'e': out += '\x1b'; break;
      case '\\': out += '\\'; break;
      case 'c': return { text: out, stop: true };
      case '0': {
        const m = /^[0-7]{0,3}/.exec(s.slice(i + 1))![0];
        out += String.fromCharCode(parseInt(m || '0', 8));
        i += m.length;
        break;
      }
      case undefined: out += '\\'; break;
      default: out += '\\' + n;
    }
  }
  return { text: out, stop: false };
}

B('echo', (ctx) => {
  let args = ctx.args;
  let nl = true;
  if (ctx.sh.posix) {
    // dash: only -n, and backslash escapes always work
    if (args[0] === '-n') {
      nl = false;
      args = args.slice(1);
    }
    const r = unescape(args.join(' '));
    ctx.out(r.text + (nl && !r.stop ? '\n' : ''));
    return 0;
  }
  let esc = ctx.sh.name === 'zsh';
  while (args.length && /^-[neE]+$/.test(args[0])) {
    for (const c of args[0].slice(1)) {
      if (c === 'n') nl = false;
      if (c === 'e') esc = true;
      if (c === 'E') esc = false;
    }
    args = args.slice(1);
  }
  let text = args.join(' ');
  if (esc) {
    const r = unescape(text);
    text = r.text;
    if (r.stop) nl = false;
  }
  ctx.out(text + (nl ? '\n' : ''));
  return 0;
});

B('printf', (ctx) => {
  const [fmt, ...vals] = ctx.args;
  if (fmt === undefined) {
    ctx.err(ctx.sh.name === 'zsh' ? 'printf: not enough arguments\n' : 'printf: usage: printf [-v var] format [arguments]\n');
    return ctx.sh.name === 'zsh' ? 1 : 2;
  }
  let out = '';
  let vi = 0;
  do {
    out += fmt.replace(/%([-+ 0#]*)(\d*)(?:\.(\d+))?([sdifbxXoc%])|\\(.)/g, (m, flags, width, prec, conv, esc) => {
      if (esc !== undefined) return unescape('\\' + esc).text;
      if (conv === '%') return '%';
      const v = vals[vi++] ?? '';
      let s: string;
      switch (conv) {
        case 'd':
        case 'i':
          s = String(Math.trunc(Number(v) || 0));
          break;
        case 'f':
          s = (Number(v) || 0).toFixed(prec ? Number(prec) : 6);
          break;
        case 'x':
          s = (Math.trunc(Number(v)) || 0).toString(16);
          break;
        case 'X':
          s = (Math.trunc(Number(v)) || 0).toString(16).toUpperCase();
          break;
        case 'o':
          s = (Math.trunc(Number(v)) || 0).toString(8);
          break;
        case 'c':
          s = v.charAt(0);
          break;
        case 'b':
          s = unescape(v).text;
          break;
        default:
          s = prec ? v.slice(0, Number(prec)) : v;
      }
      const w = Number(width || 0);
      if (s.length < w) s = flags.includes('-') ? s.padEnd(w) : s.padStart(w, flags.includes('0') && conv !== 's' ? '0' : ' ');
      return s;
    });
  } while (vi > 0 && vi < vals.length);
  ctx.out(out);
  return 0;
});

B('export', (ctx) => {
  const { sh } = ctx;
  const args = ctx.args.filter((a) => a !== '-p');
  if (!args.length) {
    for (const k of [...sh.exported].sort()) {
      const v = sh.vars.get(k);
      if (v === undefined) continue;
      ctx.out(sh.name === 'zsh' ? `${k}=${/[^\w/.:-]/.test(v) ? `'${v}'` : v}\n` : `declare -x ${k}="${v}"\n`);
    }
    return 0;
  }
  for (const a of args) {
    const m = /^([A-Za-z_]\w*)(?:=(.*))?$/s.exec(a);
    if (!m) {
      ctx.err(sh.name === 'zsh' ? `export: not an identifier: ${a}\n` : sh.builtinErr('export', `\`${a}': not a valid identifier`));
      return 1;
    }
    if (m[2] !== undefined) sh.setVar(m[1], m[2]);
    sh.exported.add(m[1]);
  }
  return 0;
});

B('unset', (ctx) => {
  for (const a of ctx.args) {
    if (a.startsWith('-')) continue;
    ctx.sh.vars.delete(a);
    ctx.sh.exported.delete(a);
    ctx.sh.funcs.delete(a);
  }
  return 0;
});

B('alias', (ctx) => {
  const { sh } = ctx;
  const zsh = sh.name === 'zsh';
  const show = (k: string, v: string) => (zsh ? `${k}=${/[^\w/.:-]/.test(v) ? `'${v}'` : v}\n` : `alias ${k}='${v}'\n`);
  if (!ctx.args.length) {
    for (const k of [...sh.aliases.keys()].sort()) ctx.out(show(k, sh.aliases.get(k)!));
    return 0;
  }
  let code = 0;
  for (const a of ctx.args) {
    const i = a.indexOf('=');
    if (i < 0) {
      const v = sh.aliases.get(a);
      if (v === undefined) {
        if (!zsh) ctx.err(sh.builtinErr('alias', `${a}: not found`));
        code = 1;
      } else ctx.out(show(a, v));
      continue;
    }
    sh.aliases.set(a.slice(0, i), a.slice(i + 1));
  }
  return code;
});

B('unalias', (ctx) => {
  for (const a of ctx.args) {
    if (a === '-a') {
      ctx.sh.aliases.clear();
      continue;
    }
    if (!ctx.sh.aliases.delete(a)) {
      ctx.err(ctx.sh.name === 'zsh' ? `unalias: no such hash table element: ${a}\n` : ctx.sh.builtinErr('unalias', `${a}: not found`));
      return 1;
    }
  }
  return 0;
});

B('history', (ctx) => {
  const { sh } = ctx;
  if (ctx.args[0] === '-c') {
    sh.history.length = 0;
    return 0;
  }
  let list = sh.history.map((l, i) => [i + 1, l] as const);
  const n = Number(ctx.args[0]);
  if (n > 0) list = list.slice(-n);
  else if (sh.name === 'zsh') list = list.slice(-17, -1).length ? list.slice(-17, -1) : list;
  for (const [i, l] of list) ctx.out(`${String(i).padStart(5)}  ${l}\n`);
  return 0;
});

B('type', (ctx) => {
  const { sh } = ctx;
  const zsh = sh.name === 'zsh';
  let code = 0;
  for (const n of ctx.args) {
    if (sh.aliases.has(n)) {
      ctx.out(zsh ? `${n} is an alias for ${sh.aliases.get(n)}\n` : `${n} is aliased to \`${sh.aliases.get(n)}'\n`);
      continue;
    }
    if (['if', 'then', 'else', 'elif', 'fi', 'for', 'while', 'do', 'done', 'until', 'in', 'case', 'esac', '{', '}', '!'].includes(n)) {
      ctx.out(zsh ? `${n} is a reserved word\n` : `${n} is a shell keyword\n`);
      continue;
    }
    if (sh.funcs.has(n)) {
      ctx.out(zsh ? `${n} is a shell function\n` : `${n} is a function\n`);
      continue;
    }
    const d = registry.get(n);
    if (d?.builtin) {
      ctx.out(`${n} is a shell builtin\n`);
      continue;
    }
    const p = sh.which(n);
    if (p) ctx.out(`${n} is ${p}\n`);
    else if (sh.posix) {
      ctx.out(`${n}: not found\n`);
      code = 127;
    } else {
      ctx.err(zsh ? `${n} not found\n` : sh.builtinErr('type', `${n}: not found`));
      code = 1;
    }
  }
  return code;
});

// command -v NAME: how the shell would run NAME (used in scripts to test for a program)
B('command', async (ctx) => {
  const { sh } = ctx;
  const a = ctx.args;
  if (a[0] === '-v' || a[0] === '-V') {
    let code = 0;
    for (const n of a.slice(1)) {
      if (a[0] === '-V') {
        const r = await sh.invoke(['type', n], { stdin: '', out: ctx.out, err: ctx.err, isTTY: ctx.isTTY, inTTY: ctx.inTTY });
        if (r) code = 1;
        continue;
      }
      if (sh.aliases.has(n)) ctx.out(`alias ${n}='${sh.aliases.get(n)}'\n`);
      else if (sh.funcs.has(n) || registry.get(n)?.builtin) ctx.out(n + '\n');
      else {
        const p = n.includes('/') ? (sh.fs.lookup(sh.abs(n)) ? n : null) : sh.which(n);
        if (p) ctx.out(p + '\n');
        else code = 1;
      }
    }
    return code;
  }
  if (!a.length) return 0;
  return sh.invoke(a, { stdin: ctx.stdin, out: ctx.out, err: ctx.err, isTTY: ctx.isTTY, inTTY: ctx.inTTY });
});

B('exit', (ctx) => {
  const code = ctx.args[0] !== undefined ? Number(ctx.args[0]) & 255 : ctx.sh.lastCode;
  throw new ExitSignal(code);
});
B('logout', (ctx) => {
  throw new ExitSignal(ctx.sh.lastCode);
});

B('true', () => 0);
B('false', () => 1);
B(':', () => 0);

const source = async (ctx: Ctx) => {
  const { sh } = ctx;
  const f = ctx.args[0];
  if (!f) {
    ctx.err(sh.name === 'zsh' ? `${ctx.name}: not enough arguments\n` : sh.builtinErr(ctx.name, 'filename argument required'));
    return 2;
  }
  try {
    const text = sh.fs.readFile(sh.abs(f));
    return await sh.source(text, { stdin: ctx.stdin, out: ctx.out, err: ctx.err, isTTY: ctx.isTTY, inTTY: ctx.inTTY });
  } catch (e) {
    if (e instanceof FsError) {
      ctx.err(sh.name === 'zsh' ? `${ctx.name}: no such file or directory: ${f}\n` : `${sh.name}: ${f}: No such file or directory\n`);
      return 1;
    }
    throw e;
  }
};
B('source', source);
B('.', source);

function test(ctx: Ctx, args: string[]): number {
  const { sh } = ctx;
  const fileTest = (op: string, f: string): boolean => {
    const n = sh.fs.lookup(sh.abs(f));
    switch (op) {
      case '-e':
        return !!n;
      case '-f':
        return n?.type === 'file';
      case '-d':
        return n?.type === 'dir';
      case '-s':
        return !!n && n.type === 'file' && !!n.content?.length;
      case '-r':
        return !!n && sh.fs.canRead(n);
      case '-w':
        return !!n && sh.fs.canWrite(n);
      case '-x':
        return !!n && !!(n.mode & 0o111);
      case '-L':
      case '-h':
        return sh.fs.lookup(sh.abs(f), false)?.type === 'link';
    }
    return false;
  };
  const evalExpr = (a: string[]): boolean => {
    if (!a.length) return false;
    if (a[0] === '!') return !evalExpr(a.slice(1));
    const oi = a.findIndex((x) => x === '-a' || x === '-o' || x === '&&' || x === '||');
    if (oi > 0) {
      const l = evalExpr(a.slice(0, oi));
      const r = evalExpr(a.slice(oi + 1));
      return a[oi] === '-a' || a[oi] === '&&' ? l && r : l || r;
    }
    if (a.length === 1) return a[0] !== '';
    if (a.length === 2) {
      if (a[0] === '-z') return a[1] === '';
      if (a[0] === '-n') return a[1] !== '';
      return fileTest(a[0], a[1]);
    }
    if (a.length === 3) {
      const [l, op, r] = a;
      if (op === '==' && sh.posix) throw new TestError(`${l}: unexpected operator`);
      if (/^-(eq|ne|lt|le|gt|ge)$/.test(op)) {
        for (const x of [l, r]) {
          if (!/^\s*-?\d+\s*$/.test(x)) throw new TestError(sh.posix ? `Illegal number: ${x}` : `${x}: integer expression expected`);
        }
      }
      const nl = Number(l);
      const nr = Number(r);
      switch (op) {
        case '=':
        case '==':
          return l === r;
        case '!=':
          return l !== r;
        case '-eq':
          return nl === nr;
        case '-ne':
          return nl !== nr;
        case '-lt':
          return nl < nr;
        case '-le':
          return nl <= nr;
        case '-gt':
          return nl > nr;
        case '-ge':
          return nl >= nr;
        case '<':
          return l < r;
        case '>':
          return l > r;
      }
    }
    return false;
  };
  try {
    return evalExpr(args) ? 0 : 1;
  } catch (e) {
    if (!(e instanceof TestError)) throw e;
    ctx.err(sh.name === 'zsh' ? `${ctx.name}: ${e.message}\n` : sh.builtinErr(ctx.name, e.message));
    return 2;
  }
}

class TestError extends Error {}

B('test', (ctx) => test(ctx, ctx.args));
B('[', (ctx) => {
  if (ctx.args[ctx.args.length - 1] !== ']') {
    ctx.err(ctx.sh.name === 'zsh' ? `[: ']' expected\n` : ctx.sh.builtinErr('[', "missing `]'"));
    return 2;
  }
  return test(ctx, ctx.args.slice(0, -1));
});
B('[[', (ctx) => {
  if (ctx.args[ctx.args.length - 1] !== ']]') return 2;
  return test(ctx, ctx.args.slice(0, -1));
});

B('read', async (ctx) => {
  const { sh } = ctx;
  let args = [...ctx.args];
  let prompt = '';
  let silent = false;
  while (args[0]?.startsWith('-')) {
    const o = args.shift()!;
    if (o === '-p') prompt = args.shift() ?? '';
    else if (o === '-s') silent = true;
    else if (o === '-r') continue;
  }
  let line: string | null;
  let eof = false;
  if (ctx.inTTY) {
    line = await sh.host.readLine(prompt, silent);
    if (silent) ctx.out('\n');
  } else if (ctx.cursor) {
    // a pipe or a < file: each read takes the next line
    const rest = ctx.stdin.slice(ctx.cursor.pos);
    if (!rest) return 1;
    const nl = rest.indexOf('\n');
    line = nl < 0 ? rest : rest.slice(0, nl);
    ctx.cursor.pos += nl < 0 ? rest.length : nl + 1;
    // bash: a last line without a newline is read, but read fails
    if (nl < 0) eof = true;
  } else {
    const nl = ctx.stdin.indexOf('\n');
    line = ctx.stdin ? (nl < 0 ? ctx.stdin : ctx.stdin.slice(0, nl)) : null;
  }
  if (line === null) return 1;
  const names = args.length ? args : ['REPLY'];
  const parts = line.trim().split(/\s+/);
  names.forEach((n, i) => sh.setVar(n, i === names.length - 1 ? parts.slice(i).join(' ') : parts[i] ?? ''));
  return eof ? 1 : 0;
});

B('shift', (ctx) => {
  const n = Number(ctx.args[0] ?? 1);
  if (n > ctx.sh.positional.length) {
    if (ctx.sh.posix) {
      ctx.err(ctx.sh.builtinErr('shift', "can't shift that many"));
      // a special builtin error ends a non-interactive dash
      if (ctx.sh.scripting) throw new ExitSignal(2);
      return 2;
    }
    return 1;
  }
  ctx.sh.positional = ctx.sh.positional.slice(n);
  return 0;
});

B('return', (ctx) => ctx.sh.throwReturn(Number(ctx.args[0] ?? ctx.sh.lastCode)));
B('local', (ctx) => {
  if (!ctx.sh.funcDepth) {
    ctx.err(ctx.sh.posix ? ctx.sh.builtinErr('local', 'not in a function') : ctx.sh.builtinErr('local', 'can only be used in a function'));
    return ctx.sh.posix ? 2 : 1;
  }
  for (const a of ctx.args) {
    const [k, v] = a.split(/=(.*)/s);
    ctx.sh.setVar(k, v ?? '');
  }
  return 0;
});

B('set', (ctx) => {
  const { sh } = ctx;
  if (ctx.args[0] === '--') {
    sh.positional = ctx.args.slice(1);
    return 0;
  }
  if (!ctx.args.length) {
    for (const k of [...sh.vars.keys()].sort()) ctx.out(`${k}=${sh.vars.get(k)}\n`);
  }
  return 0;
});

B('umask', (ctx) => {
  if (ctx.args[0] === '-S') {
    const allow = 0o777 & ~ctx.sh.umask;
    const part = (who: string, sh: number) => `${who}=${(allow >> sh) & 4 ? 'r' : ''}${(allow >> sh) & 2 ? 'w' : ''}${(allow >> sh) & 1 ? 'x' : ''}`;
    ctx.out(`${part('u', 6)},${part('g', 3)},${part('o', 0)}\n`);
    return 0;
  }
  if (ctx.args[0]) {
    ctx.sh.umask = parseInt(ctx.args[0], 8) & 0o777;
    return 0;
  }
  ctx.out((ctx.sh.name === 'zsh' ? '' : '0') + ctx.sh.umask.toString(8).padStart(3, '0') + '\n');
  return 0;
});

B('jobs', (ctx) => {
  const { sh } = ctx;
  sh.updateJobs();
  const l = ctx.args.includes('-l');
  for (const j of sh.jobs) {
    const line = sh.jobLine(j, true);
    ctx.out(l ? line.replace(/^(\[\d+\][+\- ]{1,3})/, `$1${j.pid} `) : line);
  }
  // reported here, so not again before the prompt
  sh.jobs = sh.jobs.filter((j) => j.state === 'Running' || j.state === 'Stopped');
  return 0;
});
const noJob = (ctx: Ctx, cmd: string, spec?: string) => {
  ctx.err(ctx.sh.name === 'zsh' ? (spec ? `${cmd}: ${spec}: no such job\n` : `${cmd}: no current job\n`) : ctx.sh.builtinErr(cmd, `${spec ?? 'current'}: no such job`));
  return 1;
};
B('fg', async (ctx) => {
  const { sh } = ctx;
  const job = sh.findJob(ctx.args[0]);
  if (!job) return noJob(ctx, 'fg', ctx.args[0]);
  ctx.out(sh.name === 'zsh' ? `[${job.id}]  - continued  ${job.cmd}\n` : `${job.cmd}\n`);
  const left = job.state === 'Stopped' ? job.remaining : Math.max(0, job.endAt - Date.now());
  sh.jobs = sh.jobs.filter((j) => j !== job);
  try {
    await sh.sleep(left);
  } catch (e) {
    if (e instanceof Suspend) {
      // Ctrl+Z again: the same job stops again
      job.state = 'Stopped';
      job.remaining = e.remaining;
      sh.jobs.push(job);
      sh.jobs.sort((a, b) => a.id - b.id);
      ctx.out('\n' + sh.jobLine(job));
      return 148;
    }
    throw e;
  }
  return 0;
});
B('bg', (ctx) => {
  const { sh } = ctx;
  const job = sh.findJob(ctx.args[0]);
  if (!job) return noJob(ctx, 'bg', ctx.args[0]);
  if (job.state === 'Running') {
    ctx.err(sh.name === 'zsh' ? `bg: job already in background\n` : sh.builtinErr('bg', `job ${job.id} already in background`));
    return sh.name === 'zsh' ? 1 : 0;
  }
  job.state = 'Running';
  job.endAt = Date.now() + job.remaining;
  ctx.out(sh.name === 'zsh' ? `[${job.id}]  - continued  ${job.cmd}\n` : `[${job.id}]${sh.jobMark(job)} ${job.cmd} &\n`);
  return 0;
});
B('wait', async (ctx) => {
  const { sh } = ctx;
  sh.updateJobs();
  const run = sh.jobs.filter((j) => j.state === 'Running');
  const until = Math.max(0, ...run.map((j) => j.endAt - Date.now()));
  if (until) await sh.sleep(until);
  sh.updateJobs();
  return 0;
});

B('help', async (ctx) => {
  if (ctx.sh.name === 'zsh') {
    ctx.err('zsh: command not found: help\n');
    return 127;
  }
  if (ctx.args[0]) {
    const { MANPAGES } = await import('../manpages');
    const name = ctx.args[0];
    const d = registry.get(name);
    const page = MANPAGES[name];
    if (!d?.builtin || !page) {
      ctx.err(`bash: help: no help topics match \`${name}'.  Try \`help help' or \`man -k ${name}' or \`info ${name}'.\n`);
      return 1;
    }
    ctx.out(`${name}: ${page.synopsis[0]}\n    ${page.desc.charAt(0).toUpperCase() + page.desc.slice(1)}.\n\n` + page.body.map((b) => '    ' + b).join('\n\n') + '\n');
    return 0;
  }
  const names = [...registry.entries()].filter(([, d]) => d.builtin).map(([n]) => n).sort();
  ctx.out(
    'GNU bash, version 5.2.21(1)-release (x86_64-pc-linux-gnu)\n' +
      "These shell commands are defined internally.  Type `help' to see this list.\n" +
      "Type `help name' to find out more about the function `name'.\n" +
      "Use `info bash' to find out more about the shell in general.\n" +
      "Use `man -k' or `info' to find out more about commands not in this list.\n\n" +
      names.join('  ') +
      '\n',
  );
  return 0;
});

// zsh has `which` as a builtin; bash uses /usr/bin/which
def('which', {
  fn: (ctx) => {
    const { sh } = ctx;
    let code = 0;
    const all = ctx.args.includes('-a');
    for (const n of ctx.args.filter((a) => !a.startsWith('-'))) {
      if (sh.name === 'zsh') {
        if (sh.aliases.has(n)) {
          ctx.out(`${n}: aliased to ${sh.aliases.get(n)}\n`);
          continue;
        }
        if (registry.get(n)?.builtin) {
          ctx.out(`${n}: shell built-in command\n`);
          continue;
        }
      }
      const p = sh.which(n);
      if (p) ctx.out(p + '\n');
      else {
        if (sh.name === 'zsh') ctx.out(`${n} not found\n`);
        code = 1;
      }
      void all;
    }
    return code;
  },
  dir: '/usr/bin',
});

// helper used by interactive commands
export async function readAll(ctx: Ctx) {
  return readInput(ctx);
}

// sh, dash and bash as programs: `sh file`, `sh -c 'text'`, or a new shell at the prompt
const SHELL_PROGRAMS = ['sh', 'dash', 'bash'];
for (const prog of SHELL_PROGRAMS) {
  def(prog, {
    dir: '/usr/bin',
    fn: async (ctx) => {
      const { sh } = ctx;
      const as = prog === 'bash' ? 'bash' : 'sh';
      const args = [...ctx.args];
      if (args[0] === '-c') {
        if (args.length < 2) {
          ctx.err(as === 'sh' ? `${prog}: 0: -c requires an argument\n` : 'bash: -c: option requires an argument\n');
          return 2;
        }
        const [, text, name, ...rest] = args;
        const io = { stdin: ctx.stdin, out: ctx.out, err: ctx.err, isTTY: ctx.isTTY, inTTY: ctx.inTTY };
        if (as === 'sh') {
          const savedOpt = sh.opt;
          const saved = [sh.errName, sh.positional, sh.lineBase] as const;
          sh.opt = { ...sh.opt, name: 'sh' };
          sh.errName = name ?? prog;
          sh.positional = rest;
          try {
            const r = await sh.runPosix(text, io);
            return r ?? sh.lastCode;
          } finally {
            sh.opt = savedOpt;
            [sh.errName, sh.positional, sh.lineBase] = saved;
          }
        }
        return sh.runScript(text, rest, io, name ?? 'bash', 'bash');
      }
      if (args.length) {
        const file = args[0];
        const node = sh.fs.lookup(sh.abs(file));
        if (!node || node.type !== 'file') {
          ctx.err(as === 'sh' ? `${prog}: 0: cannot open ${file}: No such file\n` : `bash: ${file}: No such file or directory\n`);
          return as === 'sh' ? 2 : 127;
        }
        return sh.runScript(node.content ?? '', args.slice(1), { stdin: ctx.stdin, out: ctx.out, err: ctx.err, isTTY: ctx.isTTY, inTTY: ctx.inTTY }, file, as);
      }
      if (ctx.inTTY && ctx.isTTY) {
        // a new interactive shell inside this one: `exit` comes back
        sh.enter(as);
        return 0;
      }
      return sh.runScript(ctx.stdin, [], { stdin: '', out: ctx.out, err: ctx.err, isTTY: false, inTTY: false }, prog, as);
    },
  });
}

// ---------------------------------------------------------------- setopt / unsetopt (zsh)
// The option names of zsh 5.9 (taken from real zsh 5.9: ${(k)options}, aliases removed).
// Names ignore case and underscores; "no" before a name turns it the other way.
// ZSH_ON: the options that are on by default (real zsh 5.9, interactive, native mode).
const ZSH_OPTS = 'aliases aliasfuncdef allexport alwayslastprompt alwaystoend appendcreate appendhistory autocd autocontinue autolist automenu autonamedirs autoparamkeys autoparamslash autopushd autoremoveslash autoresume badpattern banghist bareglobqual bashautolist bashrematch beep bgnice braceccl bsdecho caseglob casematch casepaths cbases cdablevars cdsilent chasedots chaselinks checkjobs checkrunningjobs clobber clobberempty combiningchars completealiases completeinword continueonerror correct correctall cprecedences cshjunkiehistory cshjunkieloops cshjunkiequotes cshnullcmd cshnullglob debugbeforecmd dvorak emacs equals errexit errreturn evallineno exec extendedglob extendedhistory flowcontrol forcefloat functionargzero glob globalexport globalrcs globassign globcomplete globdots globstarshort globsubst hashcmds hashdirs hashexecutablesonly hashlistall histallowclobber histbeep histexpiredupsfirst histfcntllock histfindnodups histignorealldups histignoredups histignorespace histlexwords histnofunctions histnostore histreduceblanks histsavebycopy histsavenodups histsubstpattern histverify hup ignorebraces ignoreclosebraces ignoreeof incappendhistory incappendhistorytime interactive interactivecomments ksharrays kshautoload kshglob kshoptionprint kshtypeset kshzerosubscript listambiguous listbeep listpacked listrowsfirst listtypes localloops localoptions localpatterns localtraps login longlistjobs magicequalsubst mailwarning markdirs menucomplete monitor multibyte multifuncdef multios nomatch notify nullglob numericglobsort octalzeroes overstrike pathdirs pathscript pipefail posixaliases posixargzero posixbuiltins posixcd posixidentifiers posixjobs posixstrings posixtraps printeightbit printexitvalue privileged promptbang promptcr promptpercent promptsp promptsubst pushdignoredups pushdminus pushdsilent pushdtohome rcexpandparam rcquotes rcs recexact rematchpcre restricted rmstarsilent rmstarwait sharehistory shfileexpansion shglob shinstdin shnullcmd shoptionletters shortloops shortrepeat shwordsplit singlecommand singlelinezle sourcetrace sunkeyboardhack transientrprompt trapsasync typesetsilent typesettounset unset verbose vi warncreateglobal warnnestedvar xtrace zle'.split(' ');
const ZSH_ON = 'aliases alwayslastprompt appendhistory autolist automenu autoparamkeys autoparamslash autoremoveslash badpattern banghist bareglobqual beep bgnice caseglob casematch checkjobs checkrunningjobs clobber debugbeforecmd equals evallineno exec flowcontrol functionargzero glob globalexport globalrcs hashcmds hashdirs hashlistall histbeep histsavebycopy hup listambiguous listbeep listtypes multibyte multifuncdef multios nomatch notify promptcr promptpercent promptsp rcs shortloops unset'.split(' ');
/** other names for options (man zshoptions, "Option Aliases"); a leading ! means the other way */
const ZSH_ALIAS: Record<string, string> = { braceexpand: '!ignorebraces', dotglob: 'globdots', hashall: 'hashcmds', histappend: 'appendhistory', histexpand: 'banghist', log: '!histnofunctions', mailwarn: 'mailwarning', onecmd: 'singlecommand', physical: 'chaselinks', promptvars: 'promptsubst', stdin: 'shinstdin', trackall: 'hashcmds' };
/** the options that a new interactive login zsh in Terminal.app has in a state other than the default
 *  (macOS /etc/zshrc turns on combiningchars for a UTF-8 locale) */
const ZSH_START = ['combiningchars', 'interactive', 'login', 'monitor', 'shinstdin', 'zle'];
function zshOpts(sh: Ctx['sh']): Set<string> {
  const x = sh as unknown as { zshOpts?: Set<string> };
  return (x.zshOpts ??= new Set([...ZSH_ON, ...ZSH_START]));
}
function zsetopt(ctx: Ctx, on: boolean): number {
  const name = ctx.name;
  const opts = zshOpts(ctx.sh);
  if (!ctx.args.length) {
    // zsh options.c, printoptionnode(): setopt lists the options in a state other than
    // their default, unsetopt the others; "no" marks an option that is on by default
    const list = ZSH_OPTS.filter((o) => (opts.has(o) !== ZSH_ON.includes(o)) === on).map((o) => (ZSH_ON.includes(o) ? 'no' : '') + o);
    ctx.out(list.map((o) => o + '\n').join(''));
    return 0;
  }
  let code = 0;
  for (const a of ctx.args) {
    let n = a.toLowerCase().replace(/_/g, '');
    let want = on;
    const known = (x: string) => ZSH_OPTS.includes(x) || x in ZSH_ALIAS;
    if (!known(n) && n.startsWith('no') && known(n.slice(2))) {
      n = n.slice(2);
      want = !want;
    }
    if (n in ZSH_ALIAS) {
      const t = ZSH_ALIAS[n];
      if (t.startsWith('!')) want = !want;
      n = t.replace('!', '');
    }
    if (!ZSH_OPTS.includes(n)) {
      ctx.err(`${name}: no such option: ${a}\n`);
      code = 1;
      continue;
    }
    if (want) opts.add(n);
    else opts.delete(n);
  }
  return code;
}
def('setopt', { builtin: true, shell: 'zsh', fn: (ctx) => zsetopt(ctx, true) });
def('unsetopt', { builtin: true, shell: 'zsh', fn: (ctx) => zsetopt(ctx, false) });
