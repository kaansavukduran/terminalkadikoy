// cmd.exe commands: the built-in ones and the common programs in System32.
// Output texts and exit codes come from real Windows (tests/win-parity/golden.json).
import type { VNode } from '../shell/vfs';
import type { CmdShell } from './shell';
import { BatchGoto } from './shell';
import { WIN_VERSION, dateText, isReadOnly, cmdWild, splitArgs } from './util';
import { treeLines, VOLUME } from './tree';
import { toWin, isHidden, DriveError } from '../pwsh/paths';
import HELP from './help.json';
import { RC_HELP } from './robocopy-help';

export interface Io {
  out(s: string): void;
  err(s: string): void;
  /** text piped or redirected in (null: the keyboard) */
  input: string | null;
}
export interface Ctx {
  sh: CmdShell;
  io: Io;
  /** arguments split on spaces, quotes removed */
  args: string[];
  /** the text after the command name, as typed */
  raw: string;
  name: string;
}
export interface CmdDef {
  internal: boolean;
  help?: string;
  /** where.exe shows this path */
  path?: string;
  run(c: Ctx): number | Promise<number>;
}

const H = HELP as Record<string, string>;
export const HELP_LIST = H[''];
export const COMMANDS = new Map<string, CmdDef>();
const SYS = 'C:\\Windows\\System32\\';

function cmd(names: string[], d: Omit<CmdDef, 'help'> & { helpKey?: string }) {
  const help = H[d.helpKey ?? names[0]];
  for (const n of names) COMMANDS.set(n, { ...d, help });
}

// ------------------------------------------------------------------ helpers
const pad2 = (n: number) => String(n).padStart(2, '0');
function timeText(d: Date) {
  const h = d.getHours() % 12 || 12;
  return `${pad2(h)}:${pad2(d.getMinutes())} ${d.getHours() < 12 ? 'AM' : 'PM'}`;
}
const num = (n: number) => n.toLocaleString('en-US');
const FREE = 182503346176;
const isSwitch = (a: string) => a.startsWith('/') && a.length >= 2;
const opts = (args: string[]) => args.filter(isSwitch).map((a) => a.toLowerCase());
const plain = (args: string[]) => args.filter((a) => !isSwitch(a));
function sizeOf(n: VNode): number {
  return n.type === 'file' ? new TextEncoder().encode(n.content ?? '').length : 0;
}
function abs(c: Ctx, p: string): string | null {
  try {
    return c.sh.abs(p);
  } catch (e) {
    if (e instanceof DriveError) return null;
    throw e;
  }
}
function lookup(c: Ctx, p: string): { path: string; node: VNode | null } | null {
  const path = abs(c, p);
  return path ? { path, node: c.sh.fs.lookup(path) } : null;
}
const parentOf = (p: string) => p.slice(0, p.lastIndexOf('/')) || '/';
const baseOf = (p: string) => p.slice(p.lastIndexOf('/') + 1);
const childPath = (dir: string, name: string) => (dir === '/' ? '' : dir) + '/' + name;
const hasWild = (s: string) => /[*?]/.test(s);
/** files and folders a path (maybe with wildcards) names */
function matches(c: Ctx, p: string): { path: string; node: VNode; shown: string }[] {
  if (hasWild(p)) return c.sh.glob(p);
  const l = lookup(c, p);
  return l && l.node ? [{ path: l.path, node: l.node, shown: p }] : [];
}
async function ask(c: Ctx, q: string): Promise<boolean> {
  const a = await c.sh.host.readLine(q);
  return /^y/i.test(a ?? '');
}

// ------------------------------------------------------------------ dir
interface DirOpts {
  bare: boolean;
  wide: boolean;
  sub: boolean;
  attr: string | null;
  order: string | null;
}
function attrOk(n: VNode, name: string, attr: string | null): boolean {
  const hidden = isHidden(name);
  if (attr === null) return !hidden;
  let ok = true;
  for (let i = 0; i < attr.length; i++) {
    const neg = attr[i] === '-';
    if (neg) i++;
    const ch = attr[i];
    const has = ch === 'd' ? n.type === 'dir' : ch === 'h' ? hidden : ch === 'r' ? isReadOnly(n) : ch === 'a' ? n.type === 'file' : ch === 's' ? /^ntuser\.dat$/i.test(name) : false;
    if (has === neg) ok = false;
  }
  return ok;
}
function sortEntries(list: { name: string; node: VNode }[], order: string | null) {
  const o = order ?? '';
  const keys = o.replace(/-?[^nsedg-]/g, '') || (order !== null ? 'gn' : '');
  if (!keys) return list;
  const cmps: ((a: { name: string; node: VNode }, b: { name: string; node: VNode }) => number)[] = [];
  for (let i = 0; i < keys.length; i++) {
    const neg = keys[i] === '-';
    if (neg) i++;
    const k = keys[i];
    const s = neg ? -1 : 1;
    const ext = (n: string) => (n.includes('.') && n !== '.' && n !== '..' ? n.slice(n.lastIndexOf('.') + 1).toLowerCase() : '');
    if (k === 'n') cmps.push((a, b) => s * a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
    if (k === 's') cmps.push((a, b) => s * (sizeOf(a.node) - sizeOf(b.node)));
    if (k === 'e') cmps.push((a, b) => s * ext(a.name).localeCompare(ext(b.name)));
    if (k === 'd') cmps.push((a, b) => s * (a.node.mtime - b.node.mtime));
    if (k === 'g') cmps.push((a, b) => s * ((a.node.type === 'dir' ? 0 : 1) - (b.node.type === 'dir' ? 0 : 1)));
  }
  return [...list].sort((a, b) => {
    for (const f of cmps) {
      const r = f(a, b);
      if (r) return r;
    }
    return 0;
  });
}
function dirLine(name: string, n: VNode) {
  const d = new Date(n.mtime);
  const when = `${pad2(d.getMonth() + 1)}/${pad2(d.getDate())}/${d.getFullYear()}  ${timeText(d)}`;
  return n.type === 'dir' ? `${when}    <DIR>          ${name}` : `${when} ${num(sizeOf(n)).padStart(17)} ${name}`;
}
const fileSum = (files: number, bytes: number) => `${String(files).padStart(16)} File(s) ${num(bytes).padStart(14)} bytes`;
const dirSum = (dirs: number) => `${String(dirs).padStart(16)} Dir(s) ${num(FREE).padStart(15)} bytes free`;

function runDir(c: Ctx): number {
  const sh = c.sh;
  const o: DirOpts = { bare: false, wide: false, sub: false, attr: null, order: null };
  const targets: string[] = [];
  for (const a of c.args) {
    if (!isSwitch(a)) {
      targets.push(a);
      continue;
    }
    // several switches can be written together: /b/s
    for (const sw of a.split('/').filter(Boolean)) {
      const l = sw.toLowerCase();
      if (l === 'b') o.bare = true;
      else if (l === 'w' || l === 'd') o.wide = true;
      else if (l === 's') o.sub = true;
      else if (l[0] === 'a') o.attr = l.slice(1).replace(/^:/, '');
      else if (l[0] === 'o') o.order = l.slice(1).replace(/^:/, '');
      else if (!['p', 'q', 'c', '-c', 'l', 'n', 'x', '4', 'r'].includes(l) && !l.startsWith('t')) {
        c.io.err(`Invalid switch - "${sw}".\n`);
        return 1;
      }
    }
  }
  const target = targets[0] ?? '.';
  const l = lookup(c, target);
  if (!l) {
    c.io.err('The system cannot find the path specified.\n');
    return 1;
  }
  let dir: string;
  let pat: RegExp | null = null;
  if (l.node && l.node.type === 'dir' && !hasWild(target)) dir = l.path;
  else {
    dir = parentOf(l.path);
    pat = cmdWild(hasWild(target) ? target.slice(Math.max(target.lastIndexOf('\\'), target.lastIndexOf('/')) + 1) : baseOf(l.path));
    if (!sh.fs.lookup(dir)) {
      if (!o.bare) c.io.out(` Volume in drive C is ${VOLUME.label}\n Volume Serial Number is ${VOLUME.serial}\n\n`);
      c.io.err('The system cannot find the path specified.\n');
      return 1;
    }
  }
  if (!o.bare) c.io.out(` Volume in drive C is ${VOLUME.label}\n Volume Serial Number is ${VOLUME.serial}\n`);
  let totalFiles = 0;
  let totalBytes = 0;
  let totalDirs = 0;
  let blocks = 0;
  const list = (path: string): { name: string; node: VNode }[] => {
    const node = sh.fs.lookup(path)!;
    const out: { name: string; node: VNode }[] = [];
    if (path !== '/' && !o.bare) {
      out.push({ name: '.', node });
      out.push({ name: '..', node: sh.fs.lookup(parentOf(path)) ?? node });
    }
    for (const ch of node.children!.values()) out.push({ name: ch.name, node: ch });
    return out
      .filter((e) => (e.name === '.' || e.name === '..' ? !pat && (o.attr === null || attrOk(e.node, 'x', o.attr)) : attrOk(e.node, e.name, o.attr) && (!pat || pat.test(e.name))))
      .sort((a, b) => (a.name === '.' ? -1 : b.name === '.' ? 1 : a.name === '..' ? -1 : b.name === '..' ? 1 : a.name.toLowerCase().localeCompare(b.name.toLowerCase())));
  };
  const walk = (path: string) => {
    const entries = sortEntries(list(path), o.order);
    if (o.bare) {
      for (const e of entries) c.io.out((o.sub ? toWin(childPath(path, e.name)) : e.name) + '\n');
    } else if (entries.length || !o.sub) {
      blocks++;
      c.io.out(`\n Directory of ${toWin(path)}\n\n`);
      let files = 0;
      let bytes = 0;
      if (o.wide) {
        const names = entries.map((e) => (e.node.type === 'dir' ? `[${e.name}]` : e.name));
        const w = Math.max(...names.map((n) => n.length), 1) + 1;
        const per = Math.max(1, Math.floor((sh.host.cols?.() ?? 80) / w));
        for (let i = 0; i < names.length; i += per) {
          const row = names.slice(i, i + per).map((n) => n.padEnd(w));
          c.io.out((i + per >= names.length && row.length < per ? row.join('') : row.join('').trimEnd()) + '\n');
        }
      } else for (const e of entries) c.io.out(dirLine(e.name, e.node) + '\n');
      for (const e of entries) {
        if (e.node.type === 'dir') totalDirs++;
        else {
          files++;
          bytes += sizeOf(e.node);
        }
      }
      totalFiles += files;
      totalBytes += bytes;
      if (!entries.length && !o.sub) {
        c.io.err('File Not Found\n');
        return;
      }
      c.io.out(fileSum(files, bytes) + '\n');
    }
    if (o.sub)
      for (const ch of [...sh.fs.lookup(path)!.children!.values()].filter((x) => x.type === 'dir' && attrOk(x, x.name, null)).sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()))) walk(childPath(path, ch.name));
  };
  walk(dir);
  if (o.bare) return totalFiles + totalDirs || !pat ? 0 : (c.io.err('File Not Found\n'), 1);
  if (!o.sub && totalFiles + totalDirs === 0) return 1;
  if (o.sub) {
    if (!blocks || totalFiles + totalDirs === 0) {
      c.io.err('File Not Found\n');
      return 1;
    }
    c.io.out(`\n     Total Files Listed:\n${fileSum(totalFiles, totalBytes)}\n`);
  }
  c.io.out(dirSum(totalDirs) + '\n');
  return 0;
}
cmd(['dir'], { internal: true, run: runDir });

// ------------------------------------------------------------------ folders
function runCd(c: Ctx): number {
  const sh = c.sh;
  let rest = c.raw.trim();
  if (/^\/d\s+/i.test(rest)) rest = rest.replace(/^\/d\s+/i, '');
  rest = rest.replace(/"/g, '').trim();
  if (!rest || /^[a-z]:$/i.test(rest)) {
    if (rest && rest.toUpperCase() !== 'C:') {
      c.io.err('The system cannot find the drive specified.\n');
      return 1;
    }
    c.io.out(sh.winCwd + '\n');
    return 0;
  }
  const l = lookup(c, rest);
  if (!l) {
    c.io.err('The system cannot find the drive specified.\n');
    return 1;
  }
  if (!l.node || l.node.type !== 'dir') {
    c.io.err(l.node ? 'The directory name is invalid.\n' : 'The system cannot find the path specified.\n');
    return 1;
  }
  sh.cwd = l.path;
  return 0;
}
cmd(['cd', 'chdir'], { internal: true, helpKey: 'cd', run: runCd });

cmd(['pushd'], {
  internal: true,
  run: (c) => {
    const before = c.sh.cwd;
    if (!c.raw.trim()) return 0;
    const code = runCd(c);
    if (code === 0) c.sh.dirStack.push(before);
    return code;
  },
});
cmd(['popd'], {
  internal: true,
  run: (c) => {
    const p = c.sh.dirStack.pop();
    if (p) c.sh.cwd = p;
    return 0;
  },
});

cmd(['md', 'mkdir'], {
  internal: true,
  helpKey: 'md',
  run: (c) => {
    const names = splitArgs(c.raw);
    if (!names.length) {
      c.io.err('The syntax of the command is incorrect.\n');
      return 1;
    }
    let code = 0;
    for (const n of names) {
      const l = lookup(c, n);
      if (!l) {
        c.io.err('The system cannot find the path specified.\n');
        code = 1;
      } else if (l.node) {
        c.io.err(`A subdirectory or file ${n} already exists.\n`);
        code = 1;
      } else c.sh.fs.mkdir(l.path, true);
    }
    return code;
  },
});

cmd(['rd', 'rmdir'], {
  internal: true,
  helpKey: 'rd',
  run: async (c) => {
    const o = opts(c.args);
    const names = plain(c.args);
    if (!names.length) {
      c.io.err('The syntax of the command is incorrect.\n');
      return 1;
    }
    let code = 0;
    for (const n of names) {
      const l = lookup(c, n);
      if (!l || !l.node) {
        c.io.err('The system cannot find the file specified.\n');
        code = 2;
        continue;
      }
      if (l.node.type !== 'dir') {
        c.io.err('The directory name is invalid.\n');
        code = 267;
        continue;
      }
      if (c.sh.cwd === l.path || c.sh.cwd.startsWith(l.path + '/')) {
        c.io.err('The process cannot access the file because it is being used by another process.\n');
        code = 32;
        continue;
      }
      if (o.includes('/s')) {
        if (!o.includes('/q') && !(await ask(c, `${n}, Are you sure (Y/N)? `))) continue;
        c.sh.fs.remove(l.path, true);
      } else if (l.node.children!.size) {
        c.io.err('The directory is not empty.\n');
        code = 145;
      } else c.sh.fs.remove(l.path);
    }
    return code;
  },
});

// ------------------------------------------------------------------ files
cmd(['type'], {
  internal: true,
  run: (c) => {
    const names = plain(c.args);
    if (!names.length) {
      c.io.err('The syntax of the command is incorrect.\n');
      return 1;
    }
    const many = names.length > 1 || names.some(hasWild);
    let code = 0;
    for (const n of names) {
      const found = matches(c, n);
      if (!found.length) {
        c.io.err('The system cannot find the file specified.\n');
        if (many) c.io.err(`Error occurred while processing: ${n}.\n`);
        code = 1;
        continue;
      }
      for (const f of found) {
        if (f.node.type === 'dir') {
          c.io.err('Access is denied.\n');
          code = 1;
          continue;
        }
        if (many) c.io.err(`\n${f.shown}\n\n\n`);
        c.io.out(f.node.content ?? '');
      }
    }
    return code;
  },
});

async function copyOrMove(c: Ctx, move: boolean): Promise<number> {
  const sh = c.sh;
  const o = opts(c.args);
  const names = plain(c.args);
  if (!names.length) {
    c.io.err('The syntax of the command is incorrect.\n');
    return 1;
  }
  const src = names[0];
  const dst = names[1] ?? '.';
  const found = matches(c, src).filter((f) => move || f.node.type === 'file' || !hasWild(src));
  const say = move ? c.io.err : c.io.out;
  if (!found.length) {
    say('The system cannot find the file specified.\n');
    return 1;
  }
  // copying a folder copies the files in it
  let items = found;
  if (!move && found.length === 1 && found[0].node.type === 'dir') items = sh.glob((src.endsWith('\\') ? src : src + '\\') + '*', 'file');
  const d = lookup(c, dst);
  if (!d) {
    c.io.err('The system cannot find the path specified.\n');
    return 1;
  }
  const toDir = !!d.node && d.node.type === 'dir';
  if (!toDir && !sh.fs.lookup(parentOf(d.path))) {
    say('The system cannot find the path specified.\n');
    if (!move) c.io.out('        0 file(s) copied.\n');
    return 1;
  }
  const many = items.length > 1 || hasWild(src) || (!move && found[0].node.type === 'dir');
  let n = 0;
  let all = o.includes('/y');
  for (const it of items) {
    const target = toDir ? childPath(d.path, it.node.name) : d.path;
    if (target === it.path) {
      c.io.out('The file cannot be copied onto itself.\n');
      if (!move) c.io.out(`        ${n} file(s) copied.\n`);
      return 1;
    }
    if (many && !move) c.io.out(it.shown + '\n');
    const exists = sh.fs.lookup(target);
    if (exists && !all) {
      const a = (await sh.host.readLine(`Overwrite ${toWin(target)}? (Yes/No/All): `)) ?? '';
      if (/^a/i.test(a)) all = true;
      else if (!/^y/i.test(a)) continue;
    }
    if (exists && exists.type === 'file') sh.fs.remove(target);
    if (move) sh.fs.move(it.path, target);
    else sh.fs.writeFile(target, it.node.content ?? '');
    n++;
  }
  const dirMoved = move && items.length === 1 && items[0].node.type === 'dir';
  c.io.out(`        ${n} ${dirMoved ? 'dir(s)' : 'file(s)'} ${move ? 'moved' : 'copied'}.\n`);
  return 0;
}
cmd(['copy'], { internal: true, run: (c) => copyOrMove(c, false) });
cmd(['move'], { internal: true, run: (c) => copyOrMove(c, true) });

cmd(['ren', 'rename'], {
  internal: true,
  helpKey: 'ren',
  run: (c) => {
    const [a, b] = plain(c.args);
    if (!a || !b || /[\\/:]/.test(b)) {
      c.io.err('The syntax of the command is incorrect.\n');
      return 1;
    }
    const found = matches(c, a);
    if (!found.length) {
      c.io.err('The system cannot find the file specified.\n');
      return 1;
    }
    for (const f of found) {
      const target = childPath(parentOf(f.path), b);
      if (c.sh.fs.lookup(target) && target.toLowerCase() !== f.path.toLowerCase()) {
        c.io.err('A duplicate file name exists, or the file\ncannot be found.\n');
        return 1;
      }
      c.sh.fs.move(f.path, target);
    }
    return 0;
  },
});

cmd(['del', 'erase'], {
  internal: true,
  helpKey: 'del',
  run: async (c) => {
    const sh = c.sh;
    const o = opts(c.args);
    const names = plain(c.args);
    if (!names.length) {
      c.io.err('The syntax of the command is incorrect.\n');
      return 1;
    }
    const quiet = o.includes('/q');
    const force = o.includes('/f');
    const sub = o.includes('/s');
    for (const n of names) {
      const l = lookup(c, n);
      if (!l) {
        c.io.err('The system cannot find the path specified.\n');
        continue;
      }
      let files: { path: string; node: VNode }[];
      let pattern = n;
      if (l.node && l.node.type === 'dir') {
        pattern = (n.endsWith('\\') ? n : n + '\\') + '*';
        if (!quiet && !(await ask(c, `${toWin(l.path)}\\*, Are you sure (Y/N)? `))) continue;
      } else if (/(^|\\)\*(\.\*)?$/.test(n) && !quiet) {
        if (!(await ask(c, `${toWin(parentOf(l.path))}\\*, Are you sure (Y/N)? `))) continue;
      }
      const collect = (p: string, acc: { path: string; node: VNode }[]) => {
        acc.push(...sh.glob(p, 'file'));
        if (sub) {
          const base = p.slice(0, Math.max(p.lastIndexOf('\\'), p.lastIndexOf('/')) + 1);
          for (const d of sh.glob(base + '*', 'dir')) collect(d.shown + '\\' + p.slice(base.length), acc);
        }
        return acc;
      };
      files = hasWild(pattern) || pattern !== n ? collect(pattern, []) : l.node ? [{ path: l.path, node: l.node }] : sub ? collect(pattern, []) : [];
      if (!files.length) {
        c.io.err(`Could Not Find ${toWin(l.path)}\n`);
        continue;
      }
      for (const f of files) {
        if (isReadOnly(f.node) && !force) {
          c.io.err(`${toWin(f.path)}\nAccess is denied.\n`);
          continue;
        }
        sh.fs.remove(f.path);
        if (sub) c.io.out(`Deleted file - ${toWin(f.path)}\n`);
      }
    }
    return 0;
  },
});

// ------------------------------------------------------------------ text and settings
cmd(['echo'], {
  internal: true,
  run: (c) => {
    const raw = c.raw;
    if (!raw.trim()) {
      if (raw.length && /^[.:/\\(+=;,[\]]/.test(raw)) {
        c.io.out('\n');
        return 0;
      }
      c.io.out(`ECHO is ${c.sh.echoOn ? 'on' : 'off'}.\n`);
      return 0;
    }
    const text = raw.slice(1);
    const w = text.trim().toLowerCase();
    if (/^\s/.test(raw) && (w === 'on' || w === 'off')) {
      c.sh.echoOn = w === 'on';
      return 0;
    }
    c.io.out(text + '\n');
    return 0;
  },
});

cmd(['set'], {
  internal: true,
  run: async (c) => {
    const sh = c.sh;
    const raw = c.raw.replace(/^\s+/, '');
    if (/^\/a/i.test(raw)) {
      const expr = raw.slice(2).trim().replace(/^"|"$/g, '');
      try {
        const v = evalArith(expr, sh);
        // the console shows the value; a batch file does not
        if (!sh.batch) c.io.out(String(v));
        return 0;
      } catch (e) {
        c.io.err((e as Error).message + '\n');
        return (e as Error).message.startsWith('Divide') ? 1073750993 : 1073750989;
      }
    }
    if (/^\/p/i.test(raw)) {
      const m = /^\/p\s*"?([^=]+)=(.*?)"?$/i.exec(raw);
      if (!m) {
        c.io.err('The syntax of the command is incorrect.\n');
        return 1;
      }
      const v = await sh.host.readLine(m[2]);
      if (v) sh.setVar(m[1].trim(), v);
      return v ? 0 : 1;
    }
    let body = raw;
    if (/^".*"\s*$/.test(body)) body = body.trim().slice(1, -1);
    const eq = body.indexOf('=');
    if (eq < 0) {
      const pre = body.trim().toLowerCase();
      const all = [...sh.env.entries()].filter(([k]) => k.toLowerCase().startsWith(pre)).sort((a, b) => a[0].toLowerCase().localeCompare(b[0].toLowerCase()));
      if (!all.length) {
        c.io.err(`Environment variable ${body.trim()} not defined\n`);
        return 1;
      }
      for (const [k, v] of all) c.io.out(`${k}=${v}\n`);
      return 0;
    }
    const name = body.slice(0, eq);
    if (!name.trim()) {
      c.io.err('The syntax of the command is incorrect.\n');
      return 1;
    }
    sh.setVar(name, body.slice(eq + 1));
    return 0;
  },
});

cmd(['path'], {
  internal: true,
  run: (c) => {
    const v = c.raw.trim();
    if (!v) {
      const p = c.sh.getVar('PATH');
      c.io.out(p ? `PATH=${p}\n` : 'PATH=(null)\n');
      return 0;
    }
    c.sh.setVar('Path', v === ';' ? null : v.replace(/^=/, ''));
    return 0;
  },
});
cmd(['prompt'], {
  internal: true,
  run: (c) => {
    c.sh.setVar('PROMPT', c.raw.trim() || '$P$G');
    return 0;
  },
});
cmd(['cls'], {
  internal: true,
  run: (c) => {
    c.sh.host.clear();
    c.sh.cleared = true;
    return 0;
  },
});
cmd(['ver'], { internal: true, run: (c) => (c.io.out(`\nMicrosoft Windows [Version ${WIN_VERSION}]\n`), 0) });
cmd(['vol'], { internal: true, run: (c) => (c.io.out(` Volume in drive C is ${VOLUME.label}\n Volume Serial Number is ${VOLUME.serial}\n`), 0) });
cmd(['title'], {
  internal: true,
  run: (c) => {
    c.sh.title = c.raw.trim();
    return 0;
  },
});
cmd(['color'], {
  internal: true,
  run: (c) => {
    const v = c.raw.trim();
    if (v && (!/^[0-9a-f]{1,2}$/i.test(v) || (v.length === 2 && v[0].toLowerCase() === v[1].toLowerCase()))) return 1;
    c.sh.color = v || null;
    return 0;
  },
});
cmd(['rem'], { internal: true, run: () => 0 });
cmd(['setlocal'], {
  internal: true,
  run: (c) => {
    c.sh.envStack.push(new Map(c.sh.env));
    return 0;
  },
});
cmd(['endlocal'], {
  internal: true,
  run: (c) => {
    const e = c.sh.envStack.pop();
    if (e) c.sh.env = e;
    return 0;
  },
});
cmd(['shift'], {
  internal: true,
  run: (c) => {
    if (c.sh.batch) c.sh.batch.args.splice(1, 1);
    return 0;
  },
});
cmd(['goto'], {
  internal: true,
  run: (c) => {
    // at the prompt goto does nothing; in a batch file it jumps to the label
    const label = c.raw.trim().replace(/^:/, '').split(/\s/)[0];
    if (!c.sh.batch) return 0;
    throw new BatchGoto(label);
  },
});
cmd(['call'], {
  internal: true,
  run: async (c) => {
    const line = c.raw.trim();
    if (!line) return 0;
    c.sh.inCall = true;
    try {
      return await c.sh.runLine(line, c.io, !!c.sh.batch);
    } finally {
      c.sh.inCall = false;
    }
  },
});
cmd(['pause'], {
  internal: true,
  run: async (c) => {
    await c.sh.host.readLine('Press any key to continue . . . ');
    return 0;
  },
});
cmd(['date'], {
  internal: true,
  run: async (c) => {
    if (/\/t/i.test(c.raw)) {
      c.io.out(dateText(new Date()) + ' \n');
      return 0;
    }
    c.io.out(`The current date is: ${dateText(new Date())}\n`);
    const v = await c.sh.host.readLine('Enter the new date: (mm-dd-yy) ');
    if (v) {
      c.io.err('A required privilege is not held by the client.\n');
      return 1;
    }
    return 0;
  },
});
cmd(['time'], {
  internal: true,
  run: async (c) => {
    if (/\/t/i.test(c.raw)) {
      c.io.out(timeText(new Date()) + '\n');
      return 0;
    }
    c.io.out(`The current time is: ${c.sh.lookupVar('TIME')}\n`);
    const v = await c.sh.host.readLine('Enter the new time: ');
    if (v) {
      c.io.err('A required privilege is not held by the client.\n');
      return 1;
    }
    return 0;
  },
});
cmd(['exit'], {
  internal: true,
  run: (c): number => {
    const a = plain(c.args);
    const b = opts(c.args).includes('/b');
    const code = Number(a[0]) || 0;
    if (b && c.sh.batch) c.sh.exitBatch(code);
    if (c.sh.nested > 0) {
      c.sh.nested--;
      return code;
    }
    return c.sh.exitShell(code);
  },
});
cmd(['help'], {
  internal: true,
  run: (c) => {
    const what = c.raw.trim().toLowerCase();
    if (!what) {
      c.io.out(HELP_LIST);
      return 1;
    }
    const def = COMMANDS.get(what);
    // help runs `robocopy /?` (real cmd: the robocopy text, then exit code 1)
    if (what === 'robocopy' && def) {
      def.run({ ...c, args: ['/?'], raw: '/?', name: 'robocopy' });
      return 1;
    }
    if (def?.help) {
      c.io.out(def.help);
      return 1;
    }
    c.io.out(`This command is not supported by the help utility.  Try "${what} /?".\n`);
    return 1;
  },
});
cmd(['doskey'], {
  internal: true,
  run: (c) => {
    if (/\/history/i.test(c.raw)) for (const h of c.sh.history) c.io.out(h + '\n');
    return 0;
  },
});
cmd(['start'], {
  internal: true,
  run: (c) => {
    const args = splitArgs(c.raw.replace(/^\s*"[^"]*"/, ''));
    const what = plain(args)[0];
    if (!what) return 0;
    if (/^https?:\/\//i.test(what)) {
      c.sh.host.openUrl?.(what);
      return 0;
    }
    const app = APPS[what.toLowerCase().replace(/\.exe$/, '')];
    if (app) {
      startApp(c, app);
      return 0;
    }
    const l = lookup(c, what);
    if (l?.node) return 0;
    c.io.err(`The system cannot find the file ${what}.\n`);
    return 1;
  },
});
cmd(['cmd'], {
  internal: false,
  path: SYS + 'cmd.exe',
  run: async (c) => {
    const m = /^\s*\/[ck]\s+(.*)$/is.exec(c.raw.replace(/\s\/d\b/i, ''));
    if (m) {
      const code = await c.sh.runLine(m[1].replace(/^"(.*)"$/, '$1'), c.io, false);
      if (/^\s*\/k/i.test(c.raw)) c.sh.nested++;
      return code;
    }
    c.io.out(`Microsoft Windows [Version ${WIN_VERSION}]\n(c) Microsoft Corporation. All rights reserved.\n`);
    c.sh.nested++;
    return 0;
  },
});

// ------------------------------------------------------------------ programs in System32
const APPS: Record<string, string> = { notepad: 'Notepad.exe', calc: 'CalculatorApp.exe', mspaint: 'mspaint.exe', explorer: 'explorer.exe', taskmgr: 'Taskmgr.exe', winver: 'winver.exe' };
function startApp(c: Ctx, image: string) {
  if (image !== 'explorer.exe' || !c.sh.processes.some((p) => p.name === 'explorer.exe')) c.sh.processes.push({ name: image, pid: c.sh.nextPid++, session: 'Console', mem: 18432 });
}
for (const [n, image] of Object.entries(APPS))
  cmd([n], {
    internal: false,
    path: n === 'explorer' ? 'C:\\Windows\\explorer.exe' : SYS + n + '.exe',
    run: (c) => (startApp(c, image), 0),
  });

cmd(['whoami'], { internal: false, path: SYS + 'whoami.exe', run: (c) => (c.io.out(`${c.sh.opt.host.toLowerCase()}\\${c.sh.opt.user}\n`), 0) });
cmd(['hostname'], { internal: false, path: SYS + 'hostname.exe', run: (c) => (c.io.out(c.sh.opt.host + '\n'), 0) });
cmd(['ipconfig'], {
  internal: false,
  path: SYS + 'ipconfig.exe',
  run: (c) => {
    c.io.out(
      [
        '',
        'Windows IP Configuration',
        '',
        '',
        'Ethernet adapter Ethernet:',
        '',
        '   Connection-specific DNS Suffix  . : home',
        '   Link-local IPv6 Address . . . . . : fe80::4c2a:9d1e:7b3f:12a8%12',
        '   IPv4 Address. . . . . . . . . . . : 192.168.1.34',
        '   Subnet Mask . . . . . . . . . . . : 255.255.255.0',
        '   Default Gateway . . . . . . . . . : 192.168.1.1',
        '',
      ].join('\n'),
    );
    return 0;
  },
});
cmd(['systeminfo'], {
  internal: false,
  path: SYS + 'systeminfo.exe',
  run: (c) => {
    c.io.out(['', `Host Name:                 ${c.sh.opt.host}`, 'OS Name:                   Microsoft Windows 11 Home', `OS Version:                ${WIN_VERSION.split('.').slice(0, 3).join('.')} N/A Build 26100`, 'OS Manufacturer:           Microsoft Corporation', 'System Type:               x64-based PC', 'Total Physical Memory:     16,165 MB', ''].join('\n'));
    return 0;
  },
});
cmd(['tree'], {
  internal: false,
  path: SYS + 'tree.com',
  run: (c) => {
    const files = opts(c.args).includes('/f');
    const p = plain(c.args)[0] ?? '.';
    const l = lookup(c, p);
    if (!l || !l.node || l.node.type !== 'dir') {
      c.io.out(`Folder PATH listing for volume ${VOLUME.label}\nVolume serial number is ${VOLUME.serial}\nInvalid path - ${toWin(l?.path ?? p).slice(2).toUpperCase()}\nNo subfolders exist \n\n`);
      return 0;
    }
    c.io.out(treeLines(c.sh.fs, l.path, l.path === c.sh.cwd ? 'C:.' : toWin(l.path).toUpperCase(), files).join('\n') + '\n');
    return 0;
  },
});
cmd(['where'], {
  internal: false,
  path: SYS + 'where.exe',
  run: (c) => {
    let found = false;
    for (const a of plain(c.args)) {
      const re = cmdWild(/[.*?]/.test(a) ? a : a + '.*');
      // the current folder first, then the programs on the PATH
      for (const g of c.sh.glob('*', 'file')) if (re.test(g.node.name)) (c.io.out(toWin(g.path) + '\n'), (found = true));
      for (const [k, d] of COMMANDS)
        if (d.path && re.test(d.path.slice(d.path.lastIndexOf('\\') + 1)) && k === d.path.slice(d.path.lastIndexOf('\\') + 1).replace(/\.\w+$/, '').toLowerCase()) {
          c.io.out(d.path + '\n');
          if (k === 'notepad') c.io.out('C:\\Windows\\notepad.exe\n');
          found = true;
        }
    }
    if (!found) {
      c.io.err('INFO: Could not find files for the given pattern(s).\n');
      return 1;
    }
    return 0;
  },
});

cmd(['attrib'], {
  internal: false,
  path: SYS + 'attrib.exe',
  run: (c) => {
    const sets = c.args.filter((a) => /^[+-][rhsa]$/i.test(a));
    const names = c.args.filter((a) => !/^[+-][rhsa]$/i.test(a) && !isSwitch(a));
    const pattern = names[0] ?? '*.*';
    const found = c.sh.glob(hasWild(pattern) ? pattern : pattern).filter((f) => f.node.type === 'file');
    const one = !hasWild(pattern) ? lookup(c, pattern) : null;
    const list = one ? (one.node ? [{ path: one.path, node: one.node }] : []) : found;
    if (!list.length) {
      c.io.out(`File not found - ${toWin(abs(c, pattern) ?? pattern)}\n`);
      return 0;
    }
    for (const f of list) {
      if (sets.length) {
        for (const s of sets) if (s[1].toLowerCase() === 'r') f.node.mode = s[0] === '+' ? f.node.mode & ~0o222 : f.node.mode | 0o200;
        continue;
      }
      const flags = [' ', ' ', ' ', ' ', ' ', ' ', ' ', ' ', ' ', ' ', ' ', ' ', ' ', ' ', ' ', ' ', ' ', ' ', ' ', ' ', ' '];
      if (f.node.type === 'file') flags[0] = 'A';
      if (/^ntuser\.dat$/i.test(f.node.name)) flags[3] = 'S';
      if (isHidden(f.node.name)) flags[4] = 'H';
      if (isReadOnly(f.node)) flags[5] = 'R';
      c.io.out(flags.join('') + toWin(f.path) + '\n');
    }
    return 0;
  },
});

cmd(['xcopy'], {
  internal: false,
  path: SYS + 'xcopy.exe',
  run: async (c) => {
    const sh = c.sh;
    const o = opts(c.args);
    const [src, dst0] = plain(c.args);
    if (!src) {
      c.io.err('Invalid number of parameters\n');
      return 4;
    }
    const dst = dst0 ?? '.';
    const s = lookup(c, src);
    if (!s || (!s.node && !hasWild(src))) {
      c.io.err(`File not found - ${baseOf(src.replace(/\\/g, '/'))}\n0 File(s) copied\n`);
      return 4;
    }
    const d = lookup(c, dst);
    if (!d) return 4;
    let toDir = !!d.node && d.node.type === 'dir';
    if (!d.node) {
      if (dst.endsWith('\\') || o.includes('/i') && (s.node?.type === 'dir' || hasWild(src))) toDir = true;
      else {
        const a = (await sh.host.readLine(`Does ${dst} specify a file name\nor directory name on the target\n(F = file, D = directory)? `)) ?? '';
        if (/^d/i.test(a)) toDir = true;
        else if (!/^f/i.test(a)) return 4;
      }
      if (toDir) sh.fs.mkdir(d.path, true);
    }
    const files: { from: string; to: string; shown: string }[] = [];
    const recurse = o.includes('/s') || o.includes('/e');
    const walk = (dir: string, shownDir: string, to: string) => {
      const node = sh.fs.lookup(dir)!;
      for (const ch of [...node.children!.values()].sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()))) {
        if (isHidden(ch.name)) continue;
        if (ch.type === 'file') files.push({ from: childPath(dir, ch.name), to: childPath(to, ch.name), shown: shownDir + '\\' + ch.name });
      }
      if (recurse)
        for (const ch of [...node.children!.values()].filter((x) => x.type === 'dir').sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()))) {
          if (o.includes('/e')) sh.fs.mkdir(childPath(to, ch.name), true);
          walk(childPath(dir, ch.name), shownDir + '\\' + ch.name, childPath(to, ch.name));
        }
    };
    if (s.node && s.node.type === 'dir') walk(s.path, src.replace(/\\$/, ''), d.path);
    else for (const g of matches(c, src)) files.push({ from: g.path, to: toDir ? childPath(d.path, g.node.name) : d.path, shown: g.shown });
    for (const f of files) {
      sh.fs.mkdir(parentOf(f.to), true);
      sh.fs.writeFile(f.to, sh.fs.lookup(f.from)!.content ?? '');
      c.io.out(f.shown + '\n');
    }
    c.io.out(`${files.length} File(s) copied\n`);
    return 0;
  },
});

// ------------------------------------------------------------------ robocopy
// Checked against real robocopy output (Windows Server 2025 runner, tests/win-parity/golden.json):
// header, item lines, summary table, exit codes and the error texts. Speed lines are left out: real robocopy
// prints them only when the copy took a measurable time.
const RC_LINE = '-'.repeat(79);
const RC_SUM = '-'.repeat(78);
const RC_USAGE =
  '       Simple Usage :: ROBOCOPY source destination /MIR\n\n' +
  '             source :: Source Directory (drive:\\path or \\\\server\\share\\path).\n' +
  '        destination :: Destination Dir  (drive:\\path or \\\\server\\share\\path).\n' +
  '               /MIR :: Mirror a complete directory tree.\n\n' +
  '    For more usage information run ROBOCOPY /?\n\n' +
  '                                                          \n' +
  '****  /MIR can DELETE files as well as copy them !\n';
// the order of the Options line (real output).
// /NJH hides the whole header, so its place never shows
const RC_ORDER = ['/ndl', '/nfl', '/njs', '/l', '/s', '/e', '/dcopy:da', '/copy:dat', '/purge', '/mir', '/mov', '/move', '/np'];
const RC_KNOWN = new Set([...RC_ORDER, '/njh', '/njs']);
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function rcDate(d: Date) {
  const h = d.getHours() % 12 || 12;
  return `${DAYS[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()} ${h}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())} ${d.getHours() < 12 ? 'AM' : 'PM'}`;
}
function rcBytes(n: number) {
  if (n < 1024) return String(n);
  const units = ['k', 'm', 'g', 't'];
  let v = n / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(2)} ${units[i]}`;
}
cmd(['robocopy'], {
  internal: false,
  path: SYS + 'Robocopy.exe',
  run: (c) => {
    const sh = c.sh;
    const now = new Date(sh.fs.now());
    const out = (t: string) => c.io.out(t);
    const title = `\n${RC_LINE}\n   ROBOCOPY     ::     Robust File Copy for Windows                              \n${RC_LINE}\n\n  Started : ${rcDate(now)}\n`;
    const win = (p: string) => toWin(p).replace(/\\?$/, '\\');
    const args = c.args;
    if (!args.length) {
      out(title + RC_USAGE);
      return 16;
    }
    if (args.includes('/?')) {
      out(title + RC_HELP);
      return 16;
    }
    const names = plain(args);
    const o = opts(args);
    const [src, dst] = names;
    const specs = names.slice(2);
    const srcPath = abs(c, src);
    const dstPath = dst !== undefined ? abs(c, dst) : null;
    const bad = args.findIndex((a) => isSwitch(a) && !RC_KNOWN.has(a.toLowerCase()) && !/^\/(r|w):\d+$/i.test(a));
    // real robocopy stops reading switches at the first invalid one
    const seen = bad >= 0 ? opts(args.slice(0, bad)) : o;
    const mir = seen.includes('/mir');
    const move = seen.includes('/move');
    const flags = new Set(seen);
    if (mir) ['/s', '/e', '/purge'].forEach((f) => flags.add(f));
    if (flags.has('/e')) flags.add('/s');
    if (move) flags.add('/mov');
    const list = flags.has('/l');
    const optText = [...(specs.length || bad >= 0 ? [] : ['*.*']), ...RC_ORDER.filter((f) => flags.has(f) && f !== '/move' && !(f === '/mov' && move)).map((f) => f.toUpperCase()).flatMap((f) => (f === '/COPY:DAT' || f === '/DCOPY:DA' ? [] : [f]))];
    // /DCOPY:DA and /COPY:DAT are the defaults; they come after /S /E and before /PURGE (real output)
    const at = optText.findIndex((f) => ['/PURGE', '/MIR', '/MOV', '/NP'].includes(f));
    optText.splice(at < 0 ? optText.length : at, 0, '/DCOPY:DA', '/COPY:DAT');
    if (move) optText.splice(optText.indexOf('/COPY:DAT') + 1, 0, '/MOVE');
    const options = `  Options : ${[...optText, '/R:1000000', '/W:30'].join(' ')} \n`;
    if (bad >= 0) {
      out(title + `   Source - ${srcPath ? win(srcPath) : ''}\n     Dest - ${dstPath ? win(dstPath) : ''}\n\n    Files : \n` + options.replace('*.* ', '') + `\n${RC_SUM}\n\nERROR : Invalid Parameter #${bad + 1} : "${args[bad]}"\n\n` + RC_USAGE);
      return 16;
    }
    const files = `    Files : ${specs.length ? specs.join('\n\t    ') : '*.*'}\n\t    \n`;
    if (!dstPath) {
      out(title + `   Source : ${srcPath ? win(srcPath) : ''}\n     Dest - \n\n` + files + options + `\n${RC_SUM}\n\nERROR : No Destination Directory Specified.\n\n` + RC_USAGE);
      return 16;
    }
    const header = flags.has('/njh') ? '\n' : title + `   Source : ${win(srcPath!)}\n     Dest : ${win(dstPath)}\n\n` + files + options + `\n${RC_SUM}\n\n`;
    const srcNode = srcPath ? sh.fs.lookup(srcPath) : null;
    if (!srcNode || srcNode.type !== 'dir') {
      const t = now;
      const stamp = `${t.getFullYear()}/${pad2(t.getMonth() + 1)}/${pad2(t.getDate())} ${pad2(t.getHours())}:${pad2(t.getMinutes())}:${pad2(t.getSeconds())}`;
      const why = srcNode ? 'ERROR 267 (0x0000010B) Accessing Source Directory' : 'ERROR 2 (0x00000002) Accessing Source Directory';
      out(header + `${stamp} ${why} ${win(srcPath!)}\n${srcNode ? 'The directory name is invalid.' : 'The system cannot find the file specified.'}\r\r\n`);
      return 16;
    }
    const pats = (specs.length ? specs : ['*.*']).map((p) => cmdWild(p));
    const want = (n: string) => pats.some((re) => re.test(n));
    const sum = { dirs: [0, 0, 0, 0], files: [0, 0, 0, 0], bytes: [0, 0, 0, 0] }; // total, copied, skipped, extras
    const lines: string[] = [];
    const sorted = (n: VNode) => [...n.children!.values()].sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
    const walk = (from: string, to: string, top: boolean) => {
      const node = sh.fs.lookup(from)!;
      const kids = sorted(node);
      const mine = kids.filter((k) => k.type === 'file' && want(k.name));
      const target = sh.fs.lookup(to);
      const fresh = !target;
      if (!top && !flags.has('/e') && !mine.length && !kids.some((k) => k.type === 'dir')) return;
      sum.dirs[0]++;
      sum.dirs[fresh ? 1 : 2]++;
      if (!flags.has('/ndl')) lines.push(fresh ? `\t  New Dir${String(mine.length).padStart(11)}\t${win(from)}` : `\t${String(mine.length).padStart(20)}\t${win(from)}`);
      if (fresh && !list) sh.fs.mkdir(to, true);
      // files and folders that are only in the destination
      if (target && target.type === 'dir') {
        for (const k of sorted(target)) {
          if (node.children!.has(k.name) || (k.type === 'file' && !want(k.name))) continue;
          if (k.type === 'dir' && !flags.has('/s')) continue;
          if (k.type === 'file') {
            sum.files[3]++;
            sum.bytes[3] += sizeOf(k);
            if (!flags.has('/nfl')) lines.push(`\t  *EXTRA File \t\t${String(sizeOf(k)).padStart(8)}\t${k.name}`);
          } else {
            sum.dirs[3]++;
            if (!flags.has('/ndl')) lines.push(`\t*EXTRA Dir        -1\t${win(childPath(to, k.name))}`);
          }
          if (flags.has('/purge') && !list) sh.fs.remove(childPath(to, k.name), true);
        }
      }
      for (const f of mine) {
        const size = sizeOf(f);
        const there = fresh ? null : sh.fs.lookup(childPath(to, f.name));
        sum.files[0]++;
        sum.bytes[0] += size;
        let kind = 'New File  ';
        if (there && there.type === 'file') {
          if (there.mtime === f.mtime && sizeOf(there) === size) {
            sum.files[2]++;
            sum.bytes[2] += size;
            continue;
          }
          kind = there.mtime < f.mtime ? 'Newer     ' : there.mtime > f.mtime ? 'Older     ' : 'Changed   ';
        }
        sum.files[1]++;
        sum.bytes[1] += size;
        if (!flags.has('/nfl')) lines.push(`\t    ${kind}\t\t${String(size).padStart(8)}\t${f.name}${list || flags.has('/np') ? '' : '\r100%  '}`);
        if (list) continue;
        const dest = childPath(to, f.name);
        sh.fs.writeFile(dest, f.content ?? '');
        const copy = sh.fs.lookup(dest);
        if (copy) copy.mtime = f.mtime;
        if (flags.has('/mov')) sh.fs.remove(childPath(from, f.name));
      }
      if (flags.has('/s')) for (const k of kids) if (k.type === 'dir') walk(childPath(from, k.name), childPath(to, k.name), false);
      if (move && !list && sh.fs.lookup(from)?.children?.size === 0) sh.fs.remove(from);
    };
    walk(srcPath!, dstPath, true);
    let text = header + lines.map((l) => l + '\n').join('');
    if (!flags.has('/njs')) {
      const row = (label: string, v: number[], f: (n: number) => string = String) => `${label} :${[v[0], v[1], v[2], 0, 0, v[3]].map((x) => f(x).padStart(10)).join('')}\n`;
      text +=
        `\n${RC_SUM}\n\n               Total    Copied   Skipped  Mismatch    FAILED    Extras\n` +
        row('    Dirs', sum.dirs) +
        row('   Files', sum.files) +
        row('   Bytes', sum.bytes, rcBytes) +
        '   Times :   0:00:00   0:00:00                       0:00:00   0:00:00\n' +
        `   Ended : ${rcDate(now)}\n\n`;
    }
    out(text);
    // 1: files copied, 2: extra files or folders (real exit codes)
    return (sum.files[1] ? 1 : 0) | (sum.files[3] || sum.dirs[3] ? 2 : 0);
  },
});

// ------------------------------------------------------------------ text filters
function inputText(c: Ctx, files: string[], tool: string): { name: string; text: string }[] | null {
  if (!files.length) return [{ name: '', text: c.io.input ?? '' }];
  const out: { name: string; text: string }[] = [];
  for (const f of files) {
    const found = matches(c, f).filter((x) => x.node.type === 'file');
    if (!found.length) {
      c.io.err(tool === 'find' ? `File not found - ${f.toUpperCase()}\n` : tool === 'sort' ? 'The system cannot find the file specified.\n' : `FINDSTR: Cannot open ${f}\n`);
      if (tool !== 'findstr') return null;
    }
    for (const x of found) out.push({ name: x.shown, text: x.node.content ?? '' });
  }
  return out;
}
const linesOf = (t: string) => {
  const l = t.replace(/\r\n/g, '\n').split('\n');
  if (l[l.length - 1] === '') l.pop();
  return l;
};

cmd(['find'], {
  internal: false,
  path: SYS + 'find.exe',
  run: (c) => {
    const m = /"([^"]*)"/.exec(c.raw);
    if (!m) {
      c.io.err('FIND: Parameter format not correct\n');
      return 2;
    }
    const o = opts(splitArgs(c.raw.replace(m[0], ' ')));
    const files = plain(splitArgs(c.raw.replace(m[0], ' ')));
    const ci = o.includes('/i');
    const want = ci ? m[1].toLowerCase() : m[1];
    const inv = o.includes('/v');
    const src = inputText(c, files, 'find');
    if (!src) return 1;
    let any = false;
    for (const f of src) {
      const hits: string[] = [];
      linesOf(f.text).forEach((l, i) => {
        const has = (ci ? l.toLowerCase() : l).includes(want);
        if (has !== inv) hits.push(o.includes('/n') ? `[${i + 1}]${l}` : l);
      });
      if (hits.length) any = true;
      if (o.includes('/c')) c.io.out(f.name ? `\n---------- ${f.name.toUpperCase()}: ${hits.length}\n` : `${hits.length}\n`);
      else {
        if (f.name) c.io.out(`\n---------- ${f.name.toUpperCase()}\n`);
        for (const h of hits) c.io.out(h + '\n');
      }
    }
    return any ? 0 : 1;
  },
});

function findstrRegex(p: string, ci: boolean, literal: boolean): RegExp {
  if (literal) return new RegExp(p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), ci ? 'i' : '');
  // findstr's small regex: . * ^ $ [class] \< \> ; other characters are plain
  let r = '';
  for (let i = 0; i < p.length; i++) {
    const ch = p[i];
    if (ch === '\\' && i + 1 < p.length) {
      const n = p[++i];
      r += n === '<' || n === '>' ? '\\b' : '\\' + n;
    } else if (ch === '[') {
      const e = p.indexOf(']', i);
      if (e < 0) r += '\\[';
      else {
        r += p.slice(i, e + 1);
        i = e;
      }
    } else if ('.*^$'.includes(ch)) r += ch;
    else r += ch.replace(/[+?{}()|]/g, '\\$&');
  }
  return new RegExp(r, ci ? 'i' : '');
}
cmd(['findstr'], {
  internal: false,
  path: SYS + 'findstr.exe',
  run: (c) => {
    const args = splitArgs(c.raw);
    const o: string[] = [];
    const pats: string[] = [];
    let k = 0;
    for (; k < args.length && isSwitch(args[k]); k++) {
      const a = args[k];
      const cm = /^\/c:(.*)$/i.exec(a);
      if (cm) pats.push(cm[1]);
      else for (const ch of a.slice(1).toLowerCase()) o.push('/' + ch);
    }
    if (!pats.length) {
      if (k >= args.length) {
        c.io.err('FINDSTR: Bad command line\n');
        return 2;
      }
      pats.push(...args[k++].split(' ').filter(Boolean));
    }
    const files = args.slice(k);
    const ci = o.includes('/i');
    const res = pats.map((p) => findstrRegex(p, ci, o.includes('/l')));
    const inv = o.includes('/v');
    let src: { name: string; text: string }[] | null;
    if (o.includes('/s')) {
      src = [];
      const walk = (dir: string, prefix: string) => {
        for (const f of files) for (const g of c.sh.glob(prefix + f, 'file')) src!.push({ name: g.shown, text: g.node.content ?? '' });
        for (const d of c.sh.glob(prefix + '*', 'dir')) walk(d.path, d.shown + '\\');
      };
      walk(c.sh.cwd, '');
    } else src = inputText(c, files, 'findstr');
    if (!src) return 1;
    const prefix = files.length > 1 || files.some(hasWild) || o.includes('/s');
    let any = false;
    for (const f of src) {
      let fileHit = false;
      linesOf(f.text).forEach((l, i) => {
        let hit = res.some((re) => (o.includes('/x') ? new RegExp('^(?:' + re.source + ')$', re.flags).test(l) : o.includes('/b') ? new RegExp('^(?:' + re.source + ')', re.flags).test(l) : o.includes('/e') ? new RegExp('(?:' + re.source + ')$', re.flags).test(l) : re.test(l)));
        if (inv) hit = !hit;
        if (!hit) return;
        any = true;
        if (o.includes('/m')) {
          if (!fileHit) c.io.out(f.name + '\n');
          fileHit = true;
          return;
        }
        c.io.out(`${prefix && f.name ? f.name + ':' : ''}${o.includes('/n') ? i + 1 + ':' : ''}${l}\n`);
      });
    }
    return any ? 0 : 1;
  },
});

cmd(['sort'], {
  internal: false,
  path: SYS + 'sort.exe',
  run: (c) => {
    const src = inputText(c, plain(c.args), 'sort');
    if (!src) return 1;
    const lines = src.flatMap((s) => linesOf(s.text)).sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase(), 'en'));
    if (opts(c.args).includes('/r')) lines.reverse();
    for (const l of lines) c.io.out(l + '\n');
    return 0;
  },
});
cmd(['more'], {
  internal: false,
  path: SYS + 'more.com',
  run: async (c) => {
    const src = inputText(c, plain(c.args), 'more');
    if (!src) return 1;
    const text = src.map((s) => s.text).join('');
    // in the console, more stops at each full screen
    const rows = c.sh.host.rows?.() ?? 0;
    const lines = linesOf(text);
    if (c.io.input === null && rows > 2 && lines.length >= rows && !c.sh.demo) {
      for (let i = 0; i < lines.length; i++) {
        if (i && i % (rows - 1) === 0) {
          const a = await c.sh.host.readLine(`-- More (${Math.floor((i * 100) / lines.length)}%) -- `);
          if (a === null || /^q/i.test(a)) return 0;
        }
        c.io.out(lines[i] + '\n');
      }
      return 0;
    }
    for (const l of lines) c.io.out(l + '\n');
    return 0;
  },
});
cmd(['clip'], {
  internal: false,
  path: SYS + 'clip.exe',
  run: (c) => {
    c.sh.host.setClipboard?.(c.io.input ?? '');
    return 0;
  },
});

// ------------------------------------------------------------------ processes and network
cmd(['tasklist'], {
  internal: false,
  path: SYS + 'tasklist.exe',
  run: (c) => {
    const fi = /\/fi\s+"?imagename eq ([^"]+)"?/i.exec(c.raw);
    const list = c.sh.processes.filter((p) => !fi || p.name.toLowerCase() === fi[1].trim().toLowerCase());
    if (!list.length) {
      c.io.out('INFO: No tasks are running which match the specified criteria.\n');
      return 0;
    }
    c.io.out(`\nImage Name                     PID Session Name        Session#    Mem Usage\n========================= ======== ================ =========== ============\n`);
    for (const p of list) c.io.out(`${p.name.slice(0, 25).padEnd(25)} ${String(p.pid).padStart(8)} ${p.session.padEnd(16)} ${String(p.session === 'Services' ? 0 : 1).padStart(11)} ${(num(p.mem) + ' K').padStart(12)}\n`);
    return 0;
  },
});
cmd(['taskkill'], {
  internal: false,
  path: SYS + 'taskkill.exe',
  run: (c) => {
    const im = /\/im\s+"?([^"\s]+)"?/i.exec(c.raw);
    const pid = /\/pid\s+(\d+)/i.exec(c.raw);
    if (!im && !pid) {
      c.io.err('ERROR: Invalid syntax. Neither /FI nor /PID nor /IM were specified.\nType "TASKKILL /?" for usage.\n');
      return 1;
    }
    const hits = c.sh.processes.filter((p) => (im ? cmdWild(im[1]).test(p.name) : p.pid === Number(pid![1])));
    if (!hits.length) {
      c.io.err(im ? `ERROR: The process "${im[1]}" not found.\n` : `ERROR: The process "${pid![1]}" not found.\n`);
      return 128;
    }
    for (const p of hits) {
      if (p.pid < 1000) {
        c.io.err(`ERROR: The process with PID ${p.pid} could not be terminated.\nReason: Access is denied.\n`);
        continue;
      }
      c.sh.processes = c.sh.processes.filter((x) => x !== p);
      c.io.out(im ? `SUCCESS: The process "${p.name}" with PID ${p.pid} has been terminated.\n` : `SUCCESS: The process with PID ${p.pid} has been terminated.\n`);
      if (p.name === 'cmd.exe' && p.pid === 8164) c.sh.exitShell(1);
    }
    return 0;
  },
});
cmd(['timeout'], {
  internal: false,
  path: SYS + 'timeout.exe',
  run: async (c) => {
    const m = /(?:\/t\s+)?(-?\d+)/i.exec(c.raw);
    const n = m ? Number(m[1]) : NaN;
    if (isNaN(n)) {
      c.io.err('ERROR: Invalid syntax. Default option is not allowed more than \'1\' time(s).\nType "TIMEOUT /?" for usage.\n');
      return 1;
    }
    c.io.out(`\nWaiting for ${String(n).padStart(2)} seconds, press a key to continue ...`);
    for (let i = n - 1; i >= 0; i--) {
      await c.sh.sleep(1000);
      c.io.out(`\rWaiting for ${String(i).padStart(2)} seconds, press a key to continue ...`);
    }
    c.io.out('\n');
    return 0;
  },
});
cmd(['ping'], {
  internal: false,
  path: SYS + 'PING.EXE',
  run: async (c) => {
    const sh = c.sh;
    const args = c.args;
    const host = args.find((a, i) => !a.startsWith('-') && !a.startsWith('/') && !/^-n$/i.test(args[i - 1] ?? ''));
    if (!host) {
      c.io.out('\nUsage: ping [-t] [-a] [-n count] [-l size] [-f] [-i TTL] [-v TOS]\n            [-r count] [-s count] [[-j host-list] | [-k host-list]]\n            [-w timeout] [-R] [-S srcaddr] [-c compartment] [-p]\n            [-4] [-6] target_name\n\n');
      return 1;
    }
    const known: Record<string, string> = { 'example.com': '23.192.228.80', 'google.com': '142.250.187.206', 'www.google.com': '142.250.187.196', localhost: '::1', '127.0.0.1': '127.0.0.1', '8.8.8.8': '8.8.8.8', '1.1.1.1': '1.1.1.1', 'microsoft.com': '20.76.201.171', 'github.com': '140.82.121.3' };
    const ip = known[host.toLowerCase()] ?? (/^\d+\.\d+\.\d+\.\d+$/.test(host) ? host : null);
    if (!ip) {
      c.io.out(`Ping request could not find host ${host}. Please check the name and try again.\n`);
      return 1;
    }
    const forever = args.some((a) => /^[-/]t$/i.test(a));
    const ni = args.findIndex((a) => /^[-/]n$/i.test(a));
    const count = forever ? Infinity : ni >= 0 ? Number(args[ni + 1]) || 4 : 4;
    const local = ip === '::1' || ip === '127.0.0.1';
    c.io.out(ip === '::1' ? `\nPinging ${sh.opt.host} [::1] with 32 bytes of data:\n` : `\nPinging ${host === ip ? ip : `${host} [${ip}]`} with 32 bytes of data:\n`);
    const times: number[] = [];
    const stats = () => {
      const sent = times.length;
      c.io.out(`\nPing statistics for ${ip}:\n    Packets: Sent = ${sent}, Received = ${sent}, Lost = 0 (0% loss),\n`);
      if (sent) c.io.out(`Approximate round trip times in milli-seconds:\n    Minimum = ${Math.min(...times)}ms, Maximum = ${Math.max(...times)}ms, Average = ${Math.round(times.reduce((a, x) => a + x, 0) / sent)}ms\n`);
    };
    try {
      for (let i = 0; i < count; i++) {
        if (i) await sh.sleep(1000);
        const t = local ? 0 : 11 + Math.floor(Math.random() * 6);
        times.push(t);
        c.io.out(ip === '::1' ? 'Reply from ::1: time<1ms\n' : `Reply from ${ip}: bytes=32 time${t ? '=' + t : '<1'}ms TTL=${local ? 128 : 56}\n`);
      }
    } catch (e) {
      stats();
      c.io.out('Control-C\n');
      throw e;
    }
    stats();
    return 0;
  },
});

// ------------------------------------------------------------------ set /a
/** cmd's integer arithmetic (32-bit), with the precedence from SET /? */
export function evalArith(src: string, sh: CmdShell): number {
  const toks = src.match(/0x[0-9a-f]+|\d+|[A-Za-z_][\w.]*|<<=|>>=|<<|>>|[*/%+\-&^|]=|[-+*/%()!~&^|=,]/gi) ?? [];
  if (!toks.length) throw new Error('The syntax of the command is incorrect.');
  let i = 0;
  const peek = () => toks[i];
  const i32 = (n: number) => n | 0;
  const varVal = (name: string) => {
    const v = sh.lookupVar(name);
    return v ? parseNum(v) : 0;
  };
  const parseNum = (s: string) => {
    const t = s.trim();
    if (/^-?0x[0-9a-f]+$/i.test(t)) return i32(parseInt(t, 16));
    if (/^-?0[0-7]+$/.test(t)) return i32(parseInt(t, 8));
    const n = parseInt(t, 10);
    return isNaN(n) ? 0 : i32(n);
  };
  const primary = (): number => {
    const t = toks[i++];
    if (t === undefined) throw new Error('Missing operand.');
    if (t === '(') {
      const v = comma();
      if (toks[i++] !== ')') throw new Error('Missing closing parenthesis.');
      return v;
    }
    if (t === '-') return i32(-primary());
    if (t === '+') return primary();
    if (t === '!') return primary() ? 0 : 1;
    if (t === '~') return ~primary();
    if (/^(0x[0-9a-f]+|\d+)$/i.test(t)) return parseNum(t);
    if (/^[A-Za-z_]/.test(t)) return varVal(t);
    throw new Error('Missing operand.');
  };
  const bin = (next: () => number, ops: string[], f: (a: number, op: string, b: number) => number) => (): number => {
    let v = next();
    while (ops.includes(peek())) {
      const op = toks[i++];
      v = f(v, op, next());
    }
    return v;
  };
  const mul = bin(primary, ['*', '/', '%'], (a, op, b) => {
    if ((op === '/' || op === '%') && b === 0) throw new Error('Divide by zero error.');
    return i32(op === '*' ? Math.imul(a, b) : op === '/' ? Math.trunc(a / b) : a % b);
  });
  const add = bin(mul, ['+', '-'], (a, op, b) => i32(op === '+' ? a + b : a - b));
  const shift = bin(add, ['<<', '>>'], (a, op, b) => (op === '<<' ? a << b : a >> b));
  const and = bin(shift, ['&'], (a, _o, b) => a & b);
  const xor = bin(and, ['^'], (a, _o, b) => a ^ b);
  const or = bin(xor, ['|'], (a, _o, b) => a | b);
  const assign = (): number => {
    if (/^[A-Za-z_]/.test(toks[i] ?? '') && /^([*/%+\-&^|]|<<|>>)?=$/.test(toks[i + 1] ?? '')) {
      const name = toks[i];
      const op = toks[i + 1];
      i += 2;
      let v = assign();
      if (op !== '=') {
        const cur = varVal(name);
        const o = op.slice(0, -1);
        if ((o === '/' || o === '%') && v === 0) throw new Error('Divide by zero error.');
        v = i32(o === '+' ? cur + v : o === '-' ? cur - v : o === '*' ? Math.imul(cur, v) : o === '/' ? Math.trunc(cur / v) : o === '%' ? cur % v : o === '&' ? cur & v : o === '|' ? cur | v : o === '^' ? cur ^ v : o === '<<' ? cur << v : cur >> v);
      }
      sh.setVar(name, String(v));
      return v;
    }
    return or();
  };
  const comma = (): number => {
    let v = assign();
    while (peek() === ',') {
      i++;
      v = assign();
    }
    return v;
  };
  const v = comma();
  if (i < toks.length) throw new Error(toks[i] === ')' ? 'Unbalanced parenthesis.' : 'Missing operator.');
  return v;
}

// if and for are parsed by the shell itself; these entries give their /? help
cmd(['if'], { internal: true, run: () => 0 });
cmd(['for'], { internal: true, run: () => 0 });
