import { def, Ctx, cmpLocale, cmpBytes } from '../shell';
import { VNode, basename, dirname, join, FsError } from '../vfs';
import { parseOpts, gnu, q, cq, errText, errCode, invalidOption, missingOperand, modeString, lsDate, humanSize, columns, C, eachInput, readInput } from '../util';

// ---------------------------------------------------------------- ls
function isExec(n: VNode) {
  return n.type === 'file' && !!(n.mode & 0o111);
}

function colorFor(n: VNode, name: string): string {
  if (n.type === 'dir') {
    // dircolors: sticky and other-writable (tw), other-writable (ow), sticky (st)
    const ow = n.mode & 0o002;
    const st = n.mode & 0o1000;
    if (ow && st) return '\x1b[30;42m';
    if (ow) return '\x1b[34;42m';
    if (st) return '\x1b[37;44m';
    return C.dir;
  }
  if (n.type === 'link') return C.link;
  if (isExec(n)) return C.exe;
  if (/\.(tar|tgz|gz|zip|bz2|xz|7z|rar|deb)$/i.test(name)) return C.arch;
  if (/\.(png|jpe?g|gif|bmp|svg|webp|mp4|mkv)$/i.test(name)) return C.img;
  return '';
}

function lsQuote(name: string, tty: boolean, isGnu: boolean): string {
  if (!isGnu || !tty) return name;
  if (/[\s'"$`\\!*?&;|<>(){}[\]#~]/.test(name)) return name.includes("'") ? `"${name}"` : `'${name}'`;
  return name;
}

def('ls', async (ctx) => {
  const { sh } = ctx;
  const isGnu = gnu(ctx);
  const o = parseOpts(ctx.args, [], 'aAlhR1FdtrSGfnis');
  if (o.bad) return invalidOption(ctx, o.bad, 'usage: ls [-@ABCFGHILOPRSTUWabcdefghiklmnopqrstuvwxy1%,] [--color=when] [-D format] [file ...]');
  const F = o.flags;
  const all = F.has('a') || F.has('all') || F.has('f');
  const almost = F.has('A') || F.has('almost-all');
  const long = F.has('l') || F.has('n');
  const human = F.has('h') || F.has('human-readable');
  const colorOpt = o.vals.get('color') ?? (F.has('color') ? 'always' : undefined);
  const color = (colorOpt === 'always' || (colorOpt === 'auto' && ctx.isTTY) || (!isGnu && F.has('G') && ctx.isTTY)) && colorOpt !== 'never';
  const classify = F.has('F') || F.has('classify');
  const one = F.has('1') || !ctx.isTTY;
  const reverse = F.has('r');
  const cols = sh.host.cols();

  const sortEntries = (list: { name: string; node: VNode }[]) => {
    const cmp = isGnu ? cmpLocale : cmpBytes;
    list.sort((a, b) => cmp(a.name, b.name));
    if (F.has('t')) list.sort((a, b) => b.node.mtime - a.node.mtime);
    if (F.has('S')) list.sort((a, b) => sizeOf(b.node) - sizeOf(a.node));
    if (reverse) list.reverse();
    return list;
  };

  const sizeOf = (n: VNode) => (n.type === 'dir' ? (isGnu ? 4096 : 64 + 32 * n.children!.size) : n.type === 'link' ? n.target!.length : new TextEncoder().encode(n.content ?? '').length);
  const nlink = (n: VNode) => (n.type === 'dir' ? 2 + [...n.children!.values()].filter((c) => c.type === 'dir').length : 1);
  const blocks = (n: VNode) => {
    if (n.type === 'link') return 0;
    const s = n.type === 'dir' ? 4096 : sizeOf(n);
    const k = s === 0 ? 0 : Math.ceil(s / 4096) * 4;
    return isGnu ? k : k * 2;
  };

  const fmtName = (name: string, n: VNode, display = name) => {
    let s = lsQuote(display, ctx.isTTY, isGnu);
    if (color) {
      const c = colorFor(n, name);
      if (c) s = c + s + C.reset;
    }
    if (classify) s += n.type === 'dir' ? '/' : n.type === 'link' ? '@' : isExec(n) ? '*' : '';
    return s;
  };

  const visibleLen = (name: string, n: VNode) => lsQuote(name, ctx.isTTY, isGnu).length + (classify && (n.type === 'dir' || n.type === 'link' || isExec(n)) ? 1 : 0);

  const render = (entries: { name: string; node: VNode }[], showTotal: boolean): string => {
    if (long) {
      const rows = entries.map(({ name, node }) => {
        // Cygwin (Git Bash) shows folders with size 0 and one link
        const cyg = sh.opt.env === 'gitbash';
        const size = cyg && node.type === 'dir' ? 0 : sizeOf(node);
        return {
          mode: modeString(node) + (isGnu ? '' : ' '),
          nl: cyg ? '1' : String(nlink(node)),
          owner: F.has('n') ? (node.owner === 'root' ? '0' : '1000') : node.owner,
          group: F.has('n') ? (node.group === 'root' ? '0' : '1000') : isGnu ? node.group : node.group === sh.opt.user ? 'staff' : node.group === 'root' ? 'wheel' : node.group,
          size: human ? humanSize(size) : String(size),
          date: lsDate(node.mtime),
          name: fmtName(name, node) + (node.type === 'link' ? ` -> ${node.target}` : ''),
        };
      });
      const w = (k: keyof (typeof rows)[0]) => Math.max(0, ...rows.map((r) => r[k].length));
      const [wn, wo, wg, ws] = [w('nl'), w('owner'), w('group'), w('size')];
      let out = '';
      if (showTotal) {
        const tot = entries.reduce((a, e) => a + blocks(e.node), 0);
        out += `total ${human && isGnu ? humanSize(tot * 1024) : tot}\n`;
      }
      for (const r of rows) {
        out += isGnu
          ? `${r.mode} ${r.nl.padStart(wn)} ${r.owner.padEnd(wo)} ${r.group.padEnd(wg)} ${r.size.padStart(ws)} ${r.date} ${r.name}\n`
          : `${r.mode} ${r.nl.padStart(wn)} ${r.owner.padEnd(wo)}  ${r.group.padEnd(wg)}  ${r.size.padStart(ws)} ${r.date} ${r.name}\n`;
      }
      return out;
    }
    if (one) return entries.map((e) => fmtName(e.name, e.node) + '\n').join('');
    const names = entries.map((e) => fmtName(e.name, e.node));
    const widths = entries.map((e) => visibleLen(e.name, e.node));
    if (isGnu) return columns(names, widths, cols, 2);
    // BSD: columns aligned to tab stops of 8
    const maxw = Math.max(...widths);
    const colw = (Math.floor(maxw / 8) + 1) * 8;
    const padded = names.map((nm, i) => nm + ' '.repeat(Math.max(0, colw - widths[i])));
    const ncols = Math.max(1, Math.floor(cols / colw));
    const nrows = Math.ceil(names.length / ncols);
    let out = '';
    for (let r = 0; r < nrows; r++) {
      let line = '';
      for (let c = 0; c < ncols; c++) {
        const i = c * nrows + r;
        if (i < names.length) line += (c * nrows + r + nrows < names.length ? padded[i] : names[i]);
      }
      out += line.replace(/\s+$/, '') + '\n';
    }
    return out;
  };

  const listDir = (path: string, node: VNode) => {
    const entries = [...node.children!.values()].filter((c) => all || almost || !c.name.startsWith('.')).map((c) => ({ name: c.name, node: c }));
    if (all) {
      entries.push({ name: '.', node }, { name: '..', node: node.parent ?? node });
    }
    return sortEntries(entries);
  };

  const targets = o.rest.length ? o.rest : ['.'];
  const files: { name: string; node: VNode }[] = [];
  const dirs: { name: string; node: VNode; path: string }[] = [];
  let code = 0;
  for (const t of targets) {
    const abs = sh.abs(t);
    const node = sh.fs.lookup(abs, !long);
    const resolved = node?.type === 'link' ? sh.fs.lookup(abs) : node;
    if (!node) {
      ctx.err(isGnu ? `ls: cannot access ${q(t)}: No such file or directory\n` : `ls: ${t}: No such file or directory\n`);
      code = isGnu ? 2 : 1;
      continue;
    }
    if (resolved?.type === 'dir' && !F.has('d') && !(long && node.type === 'link' && !t.endsWith('/'))) {
      if (!sh.fs.canRead(resolved)) {
        ctx.err(isGnu ? `ls: cannot open directory ${q(t)}: Permission denied\n` : `ls: ${t}: Permission denied\n`);
        code = isGnu ? 2 : 1;
        continue;
      }
      dirs.push({ name: t, node: resolved, path: abs });
    } else files.push({ name: t, node });
  }
  let out = '';
  if (files.length) out += render(sortEntries(files), false);
  const showHeader = targets.length > 1 || F.has('R');
  const walk = (d: { name: string; node: VNode; path: string }, first: boolean) => {
    if (!first || files.length) out += '\n';
    if (showHeader) out += `${d.name}:\n`;
    const entries = listDir(d.path, d.node);
    out += render(entries, true);
    if (F.has('R')) {
      for (const e of entries) {
        if (e.node.type === 'dir' && e.name !== '.' && e.name !== '..') walk({ name: join(d.name, e.name).replace(/^\.\//, d.name === '.' ? './' : ''), node: e.node, path: join(d.path, e.name) }, false);
      }
    }
  };
  sortEntries(dirs as any).forEach((d: any, i: number) => walk(d, i === 0));
  ctx.out(out);
  return code;
});

// ---------------------------------------------------------------- cat
def('cat', async (ctx) => {
  const o = parseOpts(ctx.args, [], 'nbEAsTuev');
  if (o.bad) return invalidOption(ctx, o.bad, 'usage: cat [-belnstuv] [file ...]');
  let lineNo = 0;
  const fmt = (text: string) => {
    let t = text;
    if (o.flags.has('s')) t = t.replace(/\n{3,}/g, '\n\n');
    if (o.flags.has('E') || o.flags.has('A')) t = t.replace(/\n/g, '$\n');
    if (o.flags.has('T') || o.flags.has('A')) t = t.replace(/\t/g, '^I');
    if (o.flags.has('n') || o.flags.has('b')) {
      const lines = t.split('\n');
      const last = lines.pop();
      t = lines.map((l) => (o.flags.has('b') && l === '' ? l : `${String(++lineNo).padStart(6)}\t${l}`)).join('\n') + '\n' + (last ?? '');
    }
    return t;
  };
  // interactive cat echoes each line as soon as it is entered
  if (!o.rest.length && ctx.inTTY) {
    (ctx as any).onLine = (line: string) => ctx.out(fmt(line + '\n'));
    await readInput(ctx);
    return 0;
  }
  return eachInput(
    ctx,
    o.rest,
    (text) => ctx.out(fmt(text)),
    (f, e) => ctx.err(`cat: ${f}: ${errText(e)}\n`),
  );
});

// ---------------------------------------------------------------- touch
def('touch', (ctx) => {
  const o = parseOpts(ctx.args, ['d', 't', 'r'], 'acmd');
  if (!o.rest.length) return missingOperand(ctx, 'file operand', 'usage: touch [-A [-][[hh]mm]SS] [-achm] [-r file] [-t [[CC]YY]MMDDhhmm[.SS]] file ...');
  let code = 0;
  for (const f of o.rest) {
    try {
      if (o.flags.has('c') && !ctx.sh.fs.exists(ctx.sh.abs(f))) continue;
      ctx.sh.fs.touch(ctx.sh.abs(f));
    } catch (e) {
      ctx.err(gnu(ctx) ? `touch: cannot touch ${q(f)}: ${errText(e)}\n` : `touch: ${f}: ${errText(e)}\n`);
      code = 1;
    }
  }
  return code;
});

// ---------------------------------------------------------------- mkdir
def('mkdir', (ctx) => {
  const o = parseOpts(ctx.args, ['m'], 'pvm');
  if (o.bad) return invalidOption(ctx, o.bad, 'usage: mkdir [-pv] [-m mode] directory_name ...');
  if (!o.rest.length) return missingOperand(ctx, 'operand', 'usage: mkdir [-pv] [-m mode] directory_name ...');
  let code = 0;
  for (const d of o.rest) {
    try {
      const abs = ctx.sh.abs(d);
      ctx.sh.fs.mkdir(abs, o.flags.has('p'));
      if (o.vals.has('m')) ctx.sh.fs.lookup(abs)!.mode = parseInt(o.vals.get('m')!, 8);
      if (o.flags.has('v')) ctx.out(gnu(ctx) ? `mkdir: created directory ${cq(d)}\n` : `${d}\n`);
    } catch (e) {
      ctx.err(gnu(ctx) ? `mkdir: cannot create directory ${cq(d)}: ${errText(e)}\n` : `mkdir: ${d}: ${errText(e)}\n`);
      code = 1;
    }
  }
  return code;
});

// ---------------------------------------------------------------- rm
def('rm', async (ctx) => {
  const { sh } = ctx;
  const o = parseOpts(ctx.args, [], 'rRfivd');
  if (o.bad) return invalidOption(ctx, o.bad, 'usage: rm [-f | -i] [-dIPRrvWx] file ...\n       unlink [--] file');
  const rec = o.flags.has('r') || o.flags.has('R') || o.flags.has('recursive');
  const force = o.flags.has('f') || o.flags.has('force');
  const inter = o.flags.has('i');
  if (!o.rest.length) {
    if (force) return 0;
    return missingOperand(ctx, 'operand', 'usage: rm [-f | -i] [-dIPRrvWx] file ...\n       unlink [--] file');
  }
  let code = 0;
  for (const f of o.rest) {
    const abs = sh.abs(f);
    const n = sh.fs.lookup(abs, false);
    const base = basename(f);
    if (base === '.' || base === '..') {
      ctx.err(gnu(ctx) ? `rm: refusing to remove '.' or '..' directory: skipping ${q(f)}\n` : `rm: "." and ".." may not be removed\n`);
      code = 1;
      continue;
    }
    if (abs === '/') {
      ctx.err(gnu(ctx) ? `rm: it is dangerous to operate recursively on '/'\nrm: use --no-preserve-root to override this failsafe\n` : `rm: "/" may not be removed\n`);
      code = 1;
      continue;
    }
    if (!n) {
      if (!force) {
        ctx.err(gnu(ctx) ? `rm: cannot remove ${q(f)}: No such file or directory\n` : `rm: ${f}: No such file or directory\n`);
        code = 1;
      }
      continue;
    }
    if (n.type === 'dir' && !rec) {
      if (o.flags.has('d') && !n.children!.size) {
        sh.fs.remove(abs);
        continue;
      }
      ctx.err(gnu(ctx) ? `rm: cannot remove ${q(f)}: Is a directory\n` : `rm: ${f}: is a directory\n`);
      code = 1;
      continue;
    }
    if (inter) {
      const what = n.type === 'dir' ? 'directory' : n.content ? 'regular file' : 'regular empty file';
      const ans = await sh.host.readLine(gnu(ctx) ? `rm: remove ${what} ${q(f)}? ` : `remove ${f}? `);
      if (!ans || !/^y/i.test(ans)) continue;
    }
    try {
      sh.fs.remove(abs, rec);
      if (o.flags.has('v')) ctx.out(gnu(ctx) ? `removed ${q(f)}\n` : `${f}\n`);
    } catch (e) {
      ctx.err(gnu(ctx) ? `rm: cannot remove ${q(f)}: ${errText(e)}\n` : `rm: ${f}: ${errText(e)}\n`);
      code = 1;
    }
  }
  return code;
});

def('rmdir', (ctx) => {
  const o = parseOpts(ctx.args, [], 'pv');
  if (!o.rest.length) return missingOperand(ctx, 'operand', 'usage: rmdir [-pv] directory ...');
  let code = 0;
  for (const d of o.rest) {
    const abs = ctx.sh.abs(d);
    const n = ctx.sh.fs.lookup(abs, false);
    let err: string | null = null;
    if (!n) err = 'No such file or directory';
    else if (n.type !== 'dir') err = 'Not a directory';
    else if (n.children!.size) err = 'Directory not empty';
    if (err) {
      ctx.err(gnu(ctx) ? `rmdir: failed to remove ${q(d)}: ${err}\n` : `rmdir: ${d}: ${err}\n`);
      code = 1;
      continue;
    }
    try {
      ctx.sh.fs.remove(abs);
    } catch (e) {
      ctx.err(gnu(ctx) ? `rmdir: failed to remove ${q(d)}: ${errText(e)}\n` : `rmdir: ${d}: ${errText(e)}\n`);
      code = 1;
    }
  }
  return code;
});

// ---------------------------------------------------------------- cp / mv
async function copyMove(ctx: Ctx, move: boolean): Promise<number> {
  const { sh } = ctx;
  const cmd = move ? 'mv' : 'cp';
  const o = parseOpts(ctx.args, [], move ? 'finvu' : 'rRfinvaupT');
  if (o.bad) return invalidOption(ctx, o.bad);
  const rec = o.flags.has('r') || o.flags.has('R') || o.flags.has('a') || o.flags.has('recursive');
  const usage = move ? 'usage: mv [-f | -i | -n] [-hv] source target\n       mv [-f | -i | -n] [-v] source ... directory' : 'usage: cp [-R [-H | -L | -P]] [-fi | -n] [-aclpSsvXx] source_file target_file\n       cp [-R [-H | -L | -P]] [-fi | -n] [-aclpSsvXx] source_file ... target_directory';
  if (o.rest.length === 0) return missingOperand(ctx, 'file operand', usage);
  if (o.rest.length === 1) {
    if (gnu(ctx)) ctx.err(`${cmd}: missing destination file operand after ${q(o.rest[0])}\nTry '${cmd} --help' for more information.\n`);
    else ctx.err(usage + '\n');
    return 1;
  }
  const dest = o.rest[o.rest.length - 1];
  const srcs = o.rest.slice(0, -1);
  const destAbs = sh.abs(dest);
  const destNode = sh.fs.lookup(destAbs);
  const destIsDir = destNode?.type === 'dir';
  if (srcs.length > 1 && !destIsDir) {
    ctx.err(gnu(ctx) ? `${cmd}: target ${q(dest)}: ${destNode ? 'Not a directory' : 'No such file or directory'}\n` : `${usage}\n`);
    return 1;
  }
  let code = 0;
  for (const s of srcs) {
    const sAbs = sh.abs(s);
    const sNode = sh.fs.lookup(sAbs, false);
    if (!sNode) {
      if (gnu(ctx)) ctx.err(`${cmd}: cannot stat ${q(s)}: No such file or directory\n`);
      else ctx.err(move ? `mv: rename ${s} to ${dest}: No such file or directory\n` : `cp: ${s}: No such file or directory\n`);
      code = 1;
      continue;
    }
    if (!move && sNode.type === 'dir' && !rec) {
      ctx.err(gnu(ctx) ? `cp: -r not specified; omitting directory ${q(s)}\n` : `cp: ${s} is a directory (not copied).\n`);
      code = 1;
      continue;
    }
    const target = destIsDir ? join(destAbs, basename(sAbs)) : destAbs;
    if (target === sAbs) {
      ctx.err(gnu(ctx) ? `${cmd}: ${q(s)} and ${q(dest)} are the same file\n` : `${cmd}: ${s} and ${dest} are identical (not ${move ? 'moved' : 'copied'}).\n`);
      code = 1;
      continue;
    }
    if (sNode.type === 'dir' && (target + '/').startsWith(sAbs + '/')) {
      ctx.err(gnu(ctx) ? `${cmd}: cannot ${move ? 'move' : 'copy a directory,'} ${q(s)}${move ? ' to a subdirectory of itself, ' : ' into itself, '}${q(join(dest, basename(s)))}\n` : `${cmd}: ${s}: Invalid argument\n`);
      code = 1;
      continue;
    }
    const exists = sh.fs.lookup(target);
    if (exists && o.flags.has('n')) continue;
    if (exists && o.flags.has('i')) {
      const ans = await sh.host.readLine(gnu(ctx) ? `${cmd}: overwrite ${q(sh.tildify(target) === target ? join(dest, destIsDir ? basename(s) : '') || dest : dest)}? ` : `overwrite ${dest}? (y/n [n]) `);
      if (!ans || !/^y/i.test(ans)) continue;
    }
    try {
      if (exists?.type === 'dir' && sNode.type === 'dir' && !move) {
        // copy contents into existing dir
        for (const c of sNode.children!.values()) sh.fs.copy(join(sAbs, c.name), join(target, c.name));
      } else if (move) sh.fs.move(sAbs, target);
      else sh.fs.copy(sAbs, target);
      if (o.flags.has('v')) ctx.out(gnu(ctx) ? `${move ? 'renamed ' : ''}${q(s)} -> ${q(destIsDir ? join(dest, basename(s)) : dest)}\n` : `${s} -> ${destIsDir ? join(dest, basename(s)) : dest}\n`);
    } catch (e) {
      const c = errCode(e);
      if (gnu(ctx)) {
        if (move) ctx.err(`mv: cannot move ${q(s)} to ${q(dest)}: ${errText(e)}\n`);
        else ctx.err(`cp: cannot create ${c === 'EISDIR' ? 'regular file' : 'regular file'} ${q(dest)}: ${errText(e)}\n`);
      } else ctx.err(`${cmd}: ${dest}: ${errText(e)}\n`);
      code = 1;
    }
  }
  return code;
}
def('cp', (ctx) => copyMove(ctx, false));
def('mv', (ctx) => copyMove(ctx, true));

// ---------------------------------------------------------------- ln
def('ln', (ctx) => {
  const o = parseOpts(ctx.args, [], 'sfv');
  if (o.rest.length < 1) return missingOperand(ctx, 'file operand');
  const [target, link = basename(o.rest[0])] = o.rest;
  const abs = ctx.sh.abs(link);
  try {
    if (o.flags.has('f') && ctx.sh.fs.lookup(abs, false)) ctx.sh.fs.remove(abs);
    if (o.flags.has('s')) ctx.sh.fs.symlink(target, ctx.sh.fs.isDir(abs) ? join(abs, basename(target)) : abs);
    else ctx.sh.fs.copy(ctx.sh.abs(target), abs);
  } catch (e) {
    ctx.err(gnu(ctx) ? `ln: failed to create ${o.flags.has('s') ? 'symbolic' : 'hard'} link ${q(link)}: ${errText(e)}\n` : `ln: ${link}: ${errText(e)}\n`);
    return 1;
  }
  return 0;
});

// ---------------------------------------------------------------- chmod / chown
function applyMode(spec: string, mode: number, isDir: boolean): number | null {
  if (/^[0-7]{1,4}$/.test(spec)) return parseInt(spec, 8);
  let m = mode;
  for (const clause of spec.split(',')) {
    const mm = /^([ugoa]*)([-+=])([rwxX]*)$/.exec(clause);
    if (!mm) return null;
    const who = mm[1] || 'a';
    let bits = 0;
    for (const p of mm[3]) {
      const b = p === 'r' ? 4 : p === 'w' ? 2 : p === 'x' || (p === 'X' && (isDir || mode & 0o111)) ? 1 : 0;
      bits |= b;
    }
    let mask = 0;
    if (who.includes('u') || who.includes('a')) mask |= bits << 6;
    if (who.includes('g') || who.includes('a')) mask |= bits << 3;
    if (who.includes('o') || who.includes('a')) mask |= bits;
    if (mm[2] === '+') m |= mask;
    else if (mm[2] === '-') m &= ~mask;
    else {
      let clear = 0;
      if (who.includes('u') || who.includes('a')) clear |= 0o700;
      if (who.includes('g') || who.includes('a')) clear |= 0o070;
      if (who.includes('o') || who.includes('a')) clear |= 0o007;
      m = (m & ~clear) | mask;
    }
  }
  return m;
}

def('chmod', (ctx) => {
  const { sh } = ctx;
  const args = ctx.args.filter((a) => a !== '-R' && a !== '-v');
  const rec = ctx.args.includes('-R');
  if (args.length < 2) return missingOperand(ctx, args.length ? `operand after ${q(args[0])}` : 'operand', 'usage: chmod [-fhv] [-R [-H | -L | -P]] [-a | +a | =a  [i][# [ n]]] mode|entry file ...');
  const [spec, ...files] = args;
  let code = 0;
  for (const f of files) {
    const n = sh.fs.lookup(sh.abs(f));
    if (!n) {
      ctx.err(gnu(ctx) ? `chmod: cannot access ${q(f)}: No such file or directory\n` : `chmod: ${f}: No such file or directory\n`);
      code = 1;
      continue;
    }
    if (!sh.fs.asRoot && n.owner !== sh.opt.user) {
      ctx.err(gnu(ctx) ? `chmod: changing permissions of ${q(f)}: Operation not permitted\n` : `chmod: Unable to change file mode on ${f}: Operation not permitted\n`);
      code = 1;
      continue;
    }
    const apply = (node: VNode) => {
      const m = applyMode(spec, node.mode, node.type === 'dir');
      if (m === null) throw new Error('bad');
      node.mode = m;
      if (rec && node.children) for (const c of node.children.values()) apply(c);
    };
    try {
      apply(n);
    } catch {
      ctx.err(gnu(ctx) ? `chmod: invalid mode: ${q(spec)}\nTry 'chmod --help' for more information.\n` : `chmod: Invalid file mode: ${spec}\n`);
      return 1;
    }
  }
  return code;
});

// users and groups from /etc/passwd and /etc/group (macOS has no such files in the simulator)
const MAC_USERS = ['root', 'daemon', 'nobody', '_www'];
const MAC_GROUPS = ['wheel', 'daemon', 'staff', 'admin', 'everyone', 'nobody', '_www'];
function dbNames(ctx: Ctx, file: string): Map<string, { id: string; gid: string; members: string[] }> {
  const m = new Map<string, { id: string; gid: string; members: string[] }>();
  let text = '';
  try {
    text = ctx.sh.fs.readFile(file);
  } catch {
    const mac = file.endsWith('passwd') ? [...MAC_USERS, ctx.sh.opt.user] : MAC_GROUPS;
    for (const n of mac) m.set(n, { id: n, gid: n === ctx.sh.opt.user ? 'staff' : n, members: [] });
    if (file.endsWith('group')) m.get('staff')!.members.push(ctx.sh.opt.user);
    return m;
  }
  for (const line of text.split('\n')) {
    const f = line.split(':');
    if (f.length < 3 || line.startsWith('#')) continue;
    m.set(f[0], { id: f[2], gid: f[3] ?? '', members: (f[3] && file.endsWith('group') ? f[3] : '').split(',').filter(Boolean) });
  }
  return m;
}

def('chown', (ctx) => {
  const { sh } = ctx;
  const g = gnu(ctx);
  let rec = false, verbose = false, changes = false, quiet = false;
  const ops: string[] = [];
  let done = false;
  for (const a of ctx.args) {
    if (done || !a.startsWith('-') || a === '-') {
      ops.push(a);
      continue;
    }
    if (a === '--') {
      done = true;
      continue;
    }
    const long: Record<string, () => void> = { '--recursive': () => (rec = true), '--verbose': () => (verbose = true), '--changes': () => (changes = true), '--silent': () => (quiet = true), '--quiet': () => (quiet = true), '--no-dereference': () => {}, '--dereference': () => {} };
    if (a.startsWith('--') && g) {
      if (!long[a]) {
        ctx.err(`chown: unrecognized option '${a}'\nTry 'chown --help' for more information.\n`);
        return 1;
      }
      long[a]();
      continue;
    }
    for (const c of a.slice(1)) {
      if (c === 'R') rec = true;
      else if (c === 'v') verbose = true;
      else if (c === 'c' && g) changes = true;
      else if (c === 'f') quiet = true;
      else if ('hHLP'.includes(c) || (!g && 'nx'.includes(c))) continue;
      else {
        if (g) ctx.err(`chown: invalid option -- '${c}'\nTry 'chown --help' for more information.\n`);
        else ctx.err(`chown: illegal option -- ${c}\nusage: chown [-fhnvx] [-R [-H | -L | -P]] owner[:group] file ...\n       chown [-fhnvx] [-R [-H | -L | -P]] :group file ...\n`);
        return 1;
      }
    }
  }
  if (ops.length < 2) {
    if (!g) {
      ctx.err('usage: chown [-fhnvx] [-R [-H | -L | -P]] owner[:group] file ...\n       chown [-fhnvx] [-R [-H | -L | -P]] :group file ...\n');
      return 1;
    }
    ctx.err(ops.length ? `chown: missing operand after ${q(ops[0])}\nTry 'chown --help' for more information.\n` : "chown: missing operand\nTry 'chown --help' for more information.\n");
    return 1;
  }
  const [spec, ...files] = ops;
  const colon = spec.indexOf(':');
  const owner = colon < 0 ? spec : spec.slice(0, colon);
  let group = colon < 0 ? '' : spec.slice(colon + 1);
  const users = dbNames(ctx, '/etc/passwd');
  const groups = dbNames(ctx, '/etc/group');
  if (owner && !users.has(owner)) {
    ctx.err(g ? `chown: invalid user: ${q(spec)}\n` : `chown: ${owner}: illegal user name\n`);
    return 1;
  }
  // "user:" means the login group of the user
  if (colon >= 0 && !group && owner) {
    const gid = users.get(owner)!.gid;
    group = [...groups].find(([, v]) => v.id === gid)?.[0] ?? owner;
  }
  if (group && !groups.has(group)) {
    ctx.err(g ? `chown: invalid group: ${q(spec)}\n` : `chown: ${group}: illegal group name\n`);
    return 1;
  }
  const me = sh.opt.user;
  const myGroups = new Set([...groups].filter(([n, v]) => n === me || v.members.includes(me)).map(([n]) => n));
  const show = (u: string, gr: string) => (colon < 0 ? u : owner ? `${u}:${gr}` : `:${gr}`);
  let code = 0;
  const one = (path: string, shown: string) => {
    const n = sh.fs.lookup(sh.abs(path));
    if (!n) {
      if (!quiet) ctx.err(g ? `chown: cannot access ${q(shown)}: No such file or directory\n` : `chown: ${shown}: No such file or directory\n`);
      code = 1;
      return;
    }
    if (rec && n.type === 'dir') for (const k of [...n.children!.keys()].sort(cmpBytes)) one(join(path, k), join(shown, k));
    const newOwner = owner || n.owner;
    const newGroup = group || n.group;
    // Linux: only the owner may change the group (to one of the owner's groups); only root may change the owner
    const allowed = sh.fs.asRoot || (n.owner === me && newOwner === n.owner && (newGroup === n.group || myGroups.has(newGroup)));
    if (!allowed) {
      if (!quiet) ctx.err(g ? `chown: changing ${owner ? 'ownership' : 'group'} of ${q(shown)}: Operation not permitted\n` : `chown: ${shown}: Operation not permitted\n`);
      code = 1;
      return;
    }
    const changed = newOwner !== n.owner || newGroup !== n.group;
    if (g && (verbose || (changes && changed))) {
      if (changed) ctx.out(`changed ownership of ${q(shown)} from ${owner ? show(n.owner, n.group) : `${n.owner}:${n.group}`} to ${show(newOwner, newGroup)}\n`);
      else ctx.out(`ownership of ${q(shown)} retained as ${show(newOwner, newGroup)}\n`);
    } else if (!g && verbose) ctx.out(shown + '\n');
    n.owner = newOwner;
    n.group = newGroup;
  };
  for (const f of files) one(f, f);
  return code;
});

// ---------------------------------------------------------------- tree (installed via package manager)
def('tree', (ctx) => {
  const { sh } = ctx;
  const o = parseOpts(ctx.args, ['L'], 'adfL');
  const root = o.rest[0] ?? '.';
  const node = sh.fs.lookup(sh.abs(root));
  if (!node) {
    ctx.out(`${root}  [error opening dir]\n\n0 directories, 0 files\n`);
    return 2;
  }
  const max = o.vals.has('L') ? Number(o.vals.get('L')) : Infinity;
  let nd = 0;
  let nf = 0;
  const color = ctx.isTTY;
  let out = (color && node.type === 'dir' ? C.dir + root + C.reset : root) + '\n';
  const walk = (n: VNode, prefix: string, depth: number) => {
    if (depth > max) return;
    const kids = [...n.children!.values()].filter((c) => o.flags.has('a') || !c.name.startsWith('.')).filter((c) => !o.flags.has('d') || c.type === 'dir').sort((a, b) => cmpLocale(a.name, b.name));
    kids.forEach((c, i) => {
      const last = i === kids.length - 1;
      const nm = color ? (colorFor(c, c.name) ? colorFor(c, c.name) + c.name + C.reset : c.name) : c.name;
      out += `${prefix}${last ? '└── ' : '├── '}${nm}\n`;
      if (c.type === 'dir') {
        nd++;
        walk(c, prefix + (last ? '    ' : '│   '), depth + 1);
      } else nf++;
    });
  };
  if (node.type === 'dir') walk(node, '', 1);
  out += `\n${nd} director${nd === 1 ? 'y' : 'ies'}${o.flags.has('d') ? '' : `, ${nf} file${nf === 1 ? '' : 's'}`}\n`;
  ctx.out(out);
  return 0;
});

// ---------------------------------------------------------------- stat / file / du / df / realpath / basename / dirname
def('stat', (ctx) => {
  const { sh } = ctx;
  let code = 0;
  for (const f of ctx.args.filter((a) => !a.startsWith('-'))) {
    const n = sh.fs.lookup(sh.abs(f), false);
    if (!n) {
      ctx.err(gnu(ctx) ? `stat: cannot statx ${q(f)}: No such file or directory\n` : `stat: ${f}: stat: No such file or directory\n`);
      code = 1;
      continue;
    }
    const size = n.type === 'dir' ? 4096 : (n.content ?? n.target ?? '').length;
    const d = new Date(n.mtime).toISOString().replace('T', ' ').replace('Z', '');
    const kind = n.type === 'dir' ? 'directory' : n.type === 'link' ? 'symbolic link' : size ? 'regular file' : 'regular empty file';
    if (gnu(ctx)) {
      ctx.out(
        `  File: ${f}${n.type === 'link' ? ` -> ${n.target}` : ''}\n  Size: ${size}\tBlocks: ${Math.ceil(size / 4096) * 8}\tIO Block: 4096   ${kind}\n` +
          `Access: (${(n.mode & 0o7777).toString(8).padStart(4, '0')}/${modeString(n)})  Uid: ( ${n.owner === 'root' ? 0 : 1000}/${n.owner.padStart(8)})   Gid: ( ${n.group === 'root' ? 0 : 1000}/${n.group.padStart(8)})\n` +
          `Modify: ${d}\n`,
      );
    } else ctx.out(`16777220 1234567 ${modeString(n)} 1 ${n.owner} staff 0 ${size} "${new Date(n.mtime).toDateString()}" ${f}\n`);
  }
  return code;
});

def('file', (ctx) => {
  const { sh } = ctx;
  for (const f of ctx.args.filter((a) => !a.startsWith('-'))) {
    const n = sh.fs.lookup(sh.abs(f), false);
    let t: string;
    if (!n) t = `cannot open \`${f}' (No such file or directory)`;
    else if (n.type === 'dir') t = 'directory';
    else if (n.type === 'link') t = `symbolic link to ${n.target}`;
    else if (/^#!binary/.test(n.content ?? '')) t = gnu(ctx) ? 'ELF 64-bit LSB pie executable, x86-64, dynamically linked, stripped' : 'Mach-O 64-bit executable arm64';
    else if (/^#!\s*\S*(ba|z)?sh/.test(n.content ?? '')) t = 'Bourne-Again shell script, ASCII text executable';
    else if (!n.content) t = 'empty';
    else if (/\.png$/i.test(f)) t = 'PNG image data, 640 x 480, 8-bit/color RGBA, non-interlaced';
    else if (/\.jpe?g$/i.test(f)) t = 'JPEG image data, JFIF standard 1.01';
    else if (/^\s*[{[]/.test(n.content!)) t = 'JSON text data';
    else t = /[^\x00-\x7f]/.test(n.content!) ? 'Unicode text, UTF-8 text' : 'ASCII text';
    ctx.out(`${f}: ${t}\n`);
  }
  return 0;
});

def('du', (ctx) => {
  const { sh } = ctx;
  const o = parseOpts(ctx.args, ['d'], 'shacd');
  const human = o.flags.has('h');
  const targets = o.rest.length ? o.rest : ['.'];
  const fmt = (kb: number) => (human ? (kb === 0 ? '0' : humanSize(kb * 1024)) : String(gnu(ctx) ? kb : kb * 2));
  for (const t of targets) {
    const n = sh.fs.lookup(sh.abs(t));
    if (!n) {
      ctx.err(gnu(ctx) ? `du: cannot access ${q(t)}: No such file or directory\n` : `du: ${t}: No such file or directory\n`);
      continue;
    }
    const size = (x: VNode, path: string, depth: number): number => {
      if (x.type !== 'dir') {
        const k = x.content?.length ? Math.ceil(x.content.length / 4096) * 4 : 0;
        if (o.flags.has('a')) ctx.out(`${fmt(k)}\t${path}\n`);
        return k;
      }
      let s = 4;
      for (const c of x.children!.values()) s += size(c, join(path, c.name).replace(/^(?!\/)/, path.startsWith('./') || path === '.' ? './' : ''), depth + 1);
      if (!o.flags.has('s') && (!o.vals.has('d') || depth <= Number(o.vals.get('d')))) ctx.out(`${fmt(s)}\t${path}\n`);
      return s;
    };
    const total = size(n, t, 0);
    if (o.flags.has('s')) ctx.out(`${fmt(total)}\t${t}\n`);
  }
  return 0;
});

def('df', (ctx) => {
  const h = ctx.args.includes('-h');
  if (gnu(ctx)) {
    ctx.out(
      h
        ? 'Filesystem      Size  Used Avail Use% Mounted on\ntmpfs           1.6G  2.1M  1.6G   1% /run\n/dev/sda2       234G   41G  181G  19% /\ntmpfs           7.8G     0  7.8G   0% /dev/shm\n/dev/sda1       1.1G  6.2M  1.1G   1% /boot/efi\n'
        : 'Filesystem     1K-blocks     Used Available Use% Mounted on\ntmpfs            1631740     2148   1629592   1% /run\n/dev/sda2      244506940 42411232 189576676  19% /\ntmpfs            8158692        0   8158692   0% /dev/shm\n/dev/sda1        1098632     6284   1092348   1% /boot/efi\n',
    );
  } else {
    ctx.out(
      h
        ? 'Filesystem        Size    Used   Avail Capacity iused ifree %iused  Mounted on\n/dev/disk3s1s1   460Gi    10Gi   312Gi     4%    404k  3.3G    0%   /\n/dev/disk3s5     460Gi   131Gi   312Gi    30%    1.2M  3.3G    0%   /System/Volumes/Data\n'
        : 'Filesystem     512-blocks      Used Available Capacity iused      ifree %iused  Mounted on\n/dev/disk3s1s1  965595304  21854424 654297800     4%  404167 3271489000    0%   /\n/dev/disk3s5    965595304 275012224 654297800    30% 1215463 3271489000    0%   /System/Volumes/Data\n',
    );
  }
  return 0;
});

/** The path with every symbolic link resolved */
function canonical(ctx: Ctx, abs: string, depth = 0): string {
  let cur = '';
  for (const part of abs.split('/').filter(Boolean)) {
    const p = `${cur}/${part}`;
    const n = ctx.sh.fs.lookup(p, false);
    if (n?.type === 'link' && depth < 20) cur = canonical(ctx, n.target!.startsWith('/') ? n.target! : `${cur}/${n.target}`, depth + 1);
    else cur = part === '..' ? cur.replace(/\/[^/]*$/, '') : part === '.' ? cur : p;
  }
  return cur || '/';
}

def('realpath', (ctx) => {
  let code = 0;
  for (const f of ctx.args) {
    const abs = ctx.sh.abs(f);
    if (!ctx.sh.fs.exists(abs)) {
      ctx.err(`realpath: ${f}: No such file or directory\n`);
      code = 1;
      continue;
    }
    ctx.out(canonical(ctx, abs) + '\n');
  }
  return code;
});

def('readlink', (ctx) => {
  // readlink LINK prints the target; -f resolves every link (GNU, BusyBox, BSD)
  const f = ctx.args.includes('-f');
  let code = 0;
  for (const a of ctx.args.filter((x) => !x.startsWith('-'))) {
    const abs = ctx.sh.abs(a);
    const n = ctx.sh.fs.lookup(abs, false);
    if (f) ctx.out(canonical(ctx, abs) + '\n');
    else if (n?.type === 'link') ctx.out(n.target + '\n');
    else code = 1;
  }
  return code;
});

def('basename', (ctx) => {
  const [p, suffix] = ctx.args;
  if (p === undefined) return missingOperand(ctx, 'operand', 'usage: basename string [suffix]\n       basename [-a] [-s suffix] string [...]');
  let b = basename(p);
  if (suffix && b.endsWith(suffix) && b !== suffix) b = b.slice(0, -suffix.length);
  ctx.out(b + '\n');
  return 0;
});

def('dirname', (ctx) => {
  if (!ctx.args.length) return missingOperand(ctx, 'operand', 'usage: dirname string [...]');
  for (const p of ctx.args) ctx.out(dirname(p) + '\n');
  return 0;
});

void FsError;

// ---------------------------------------------------------------- find
def('find', async (ctx) => {
  const { sh } = ctx;
  const isGnu = gnu(ctx);
  const args = [...ctx.args];
  const paths: string[] = [];
  while (args.length && !args[0].startsWith('-') && args[0] !== '!' && args[0] !== '(') paths.push(args.shift()!);
  if (!paths.length) {
    if (!isGnu) {
      ctx.err('usage: find [-H | -L | -P] [-EXdsx] [-f path] path ... [expression]\n       find [-H | -L | -P] [-EXdsx] -f path [path ...] [expression]\n');
      return 1;
    }
    paths.push('.');
  }
  type Test = (n: VNode, path: string, depth: number) => boolean;
  const groups: Test[][] = [[]];
  let maxdepth = Infinity;
  let mindepth = 0;
  let del = false;
  let exec: string[] | null = null;
  let negate = false;
  const add = (t: Test) => {
    const neg = negate;
    negate = false;
    groups[groups.length - 1].push(neg ? (n, p, d) => !t(n, p, d) : t);
  };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    const need = () => {
      const v = args[++i];
      if (v === undefined) throw new Error(isGnu ? `find: missing argument to \`${a}'\n` : `find: ${a}: requires additional arguments\n`);
      return v;
    };
    try {
      switch (a) {
        case '-name':
        case '-iname': {
          const pat = need();
          const re = new RegExp(globToRe(pat).source, a === '-iname' ? 'i' : '');
          add((n, p) => re.test(basename(p) || p));
          // a second bare word right after means the shell expanded an unquoted pattern
          if (args[i + 1] && !args[i + 1].startsWith('-') && args[i + 1] !== '!' && args[i + 1] !== ')') {
            ctx.err(isGnu ? `find: paths must precede expression: \`${args[i + 1]}'\nfind: possible unquoted pattern after predicate \`${a}'?\n` : `find: ${args[i + 1]}: unknown primary or operator\n`);
            return 1;
          }
          break;
        }
        case '-path': {
          const re = globToRe(need());
          add((_n, p) => re.test(p));
          break;
        }
        case '-type': {
          const t = need();
          add((n) => (t === 'f' ? n.type === 'file' : t === 'd' ? n.type === 'dir' : t === 'l' ? n.type === 'link' : false));
          break;
        }
        case '-maxdepth':
          maxdepth = Number(need());
          break;
        case '-mindepth':
          mindepth = Number(need());
          break;
        case '-empty':
          add((n) => (n.type === 'dir' ? n.children!.size === 0 : !(n.content ?? '').length));
          break;
        case '-size': {
          const s = need();
          const m = /^([+-]?)(\d+)([ckMG]?)$/.exec(s);
          if (!m) throw new Error(`find: invalid argument \`${s}' to \`-size'\n`);
          const unit = m[3] === 'c' ? 1 : m[3] === 'k' ? 1024 : m[3] === 'M' ? 1048576 : m[3] === 'G' ? 1073741824 : 512;
          const lim = Number(m[2]);
          add((n) => {
            if (n.type !== 'file') return false;
            const size = Math.ceil((n.content ?? '').length / unit);
            return m[1] === '+' ? size > lim : m[1] === '-' ? size < lim : size === lim;
          });
          break;
        }
        case '-newer': {
          const ref = sh.fs.lookup(sh.abs(need()));
          add((n) => !!ref && n.mtime > ref.mtime);
          break;
        }
        case '-print':
          break;
        case '-delete':
          del = true;
          break;
        case '-exec': {
          const cmd: string[] = [];
          while (i + 1 < args.length && args[i + 1] !== ';' && args[i + 1] !== '+') cmd.push(args[++i]);
          if (i + 1 >= args.length) throw new Error(isGnu ? "find: missing argument to `-exec'\n" : 'find: -exec: no terminating ";" or "+"\n');
          i++;
          exec = cmd;
          break;
        }
        case '!':
        case '-not':
          negate = true;
          break;
        case '-o':
        case '-or':
          groups.push([]);
          break;
        case '-a':
        case '-and':
          break;
        default:
          throw new Error(isGnu ? `find: unknown predicate \`${a}'\n` : `find: ${a}: unknown primary or operator\n`);
      }
    } catch (e) {
      ctx.err((e as Error).message);
      return 1;
    }
  }
  const matches = (n: VNode, p: string, d: number) => groups.some((g) => g.every((t) => t(n, p, d)));
  let code = 0;
  const found: string[] = [];
  for (const start of paths) {
    const node = sh.fs.lookup(sh.abs(start));
    if (!node) {
      ctx.err(isGnu ? `find: ${cq(start)}: No such file or directory\n` : `find: ${start}: No such file or directory\n`);
      code = 1;
      continue;
    }
    const walk = (n: VNode, p: string, depth: number) => {
      if (depth >= mindepth && matches(n, p, depth)) found.push(p);
      if (n.type === 'dir' && depth < maxdepth) {
        for (const c of n.children!.values()) walk(c, p.endsWith('/') ? p + c.name : `${p}/${c.name}`, depth + 1);
      }
    };
    walk(node, start, 0);
  }
  for (const p of found) {
    if (del) {
      try {
        sh.fs.remove(sh.abs(p), true);
      } catch (e) {
        ctx.err(`find: cannot delete ${cq(p)}: ${errText(e)}\n`);
        code = 1;
      }
    } else if (exec) {
      await sh.invoke(exec.map((x) => (x === '{}' ? p : x)), { stdin: '', out: ctx.out, err: ctx.err, isTTY: ctx.isTTY, inTTY: false });
    } else ctx.out(p + '\n');
  }
  return code;
});

function globToRe(g: string): RegExp {
  let re = '^';
  for (const c of g) re += c === '*' ? '.*' : c === '?' ? '.' : c.replace(/[.+^${}()|\\[\]]/g, '\\$&');
  return new RegExp(re + '$');
}
