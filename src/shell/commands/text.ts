import { def, Ctx, cmpLocale, registry } from '../shell';
import { simOsOf, unsimLine, unsimulated } from '../unsim';
import { parseOpts, gnu, q, errText, errCode, invalidOption, missingOperand, readInput, eachInput, breToJs, posixClasses, C } from '../util';

const lines = (t: string) => {
  const l = t.split('\n');
  if (l[l.length - 1] === '') l.pop();
  return l;
};

// ---------------------------------------------------------------- head / tail
function headTail(ctx: Ctx, tail: boolean) {
  const args = ctx.args.map((a) => (/^-\d+$/.test(a) ? `-n${a.slice(1)}` : a));
  const o = parseOpts(args, ['n', 'c'], 'nqvcf');
  if (o.bad) return invalidOption(ctx, o.bad, tail ? 'usage: tail [-F | -f | -r] [-q] [-b # | -c # | -n #] [file ...]' : 'usage: head [-n lines | -c bytes] [file ...]');
  const nStr = o.vals.get('n') ?? '10';
  const fromStart = tail && nStr.startsWith('+');
  const n = Math.abs(parseInt(nStr, 10));
  if (Number.isNaN(n)) {
    ctx.err(gnu(ctx) ? `${ctx.name}: invalid number of lines: ${q(nStr)}\n` : `${ctx.name}: illegal line count -- ${nStr}\n`);
    return 1;
  }
  const c = o.vals.has('c') ? Number(o.vals.get('c')) : null;
  const multi = o.rest.length > 1;
  let first = true;
  const run = eachInput(
    ctx,
    o.rest,
    (text, name) => {
      if (multi) {
        ctx.out(`${first ? '' : '\n'}==> ${name ?? 'standard input'} <==\n`);
        first = false;
      }
      if (c !== null) return ctx.out(tail ? text.slice(-c) : text.slice(0, c));
      const ls = lines(text);
      const pick = tail ? (fromStart ? ls.slice(n - 1) : n === 0 ? [] : ls.slice(-n)) : ls.slice(0, n);
      if (pick.length) ctx.out(pick.join('\n') + (text.endsWith('\n') || pick.length < ls.length || !tail ? '\n' : ''));
    },
    (f, e) => {
      if (gnu(ctx)) ctx.err(`${ctx.name}: cannot open ${q(f)} for reading: ${errText(e)}\n`);
      else ctx.err(`${ctx.name}: ${f}: ${errText(e)}\n`);
    },
  );
  if (tail && o.flags.has('f')) {
    return run.then(async () => {
      // follow mode: wait until the user presses Ctrl+C
      await ctx.sh.sleep(1e9);
      return 0;
    });
  }
  return run;
}
def('head', (ctx) => headTail(ctx, false));
def('tail', (ctx) => headTail(ctx, true));

// ---------------------------------------------------------------- wc
def('wc', async (ctx) => {
  const o = parseOpts(ctx.args, [], 'lwcmL');
  if (o.bad) return invalidOption(ctx, o.bad, 'usage: wc [-Lclmw] [file ...]');
  let sel = ['l', 'w', 'c'].filter((k) => o.flags.has(k));
  if (o.flags.has('m')) sel = sel.filter((k) => k !== 'c').concat('m');
  const fields = sel.length ? sel : ['l', 'w', 'c'];
  const rows: { counts: number[]; name: string | null }[] = [];
  let sizeSum = 0;
  let onlyStdin = !o.rest.length;
  const code = await eachInput(
    ctx,
    o.rest,
    (text, name) => {
      const counts = fields.map((f) =>
        f === 'l' ? (text.match(/\n/g) ?? []).length : f === 'w' ? text.split(/\s+/).filter(Boolean).length : f === 'm' ? [...text].length : new TextEncoder().encode(text).length,
      );
      if (name === null) onlyStdin = true;
      sizeSum += new TextEncoder().encode(text).length;
      rows.push({ counts, name });
    },
    (f, e) => ctx.err(`wc: ${f}: ${errText(e)}\n`),
  );
  if (rows.length > 1) rows.push({ counts: fields.map((_, i) => rows.reduce((a, r) => a + r.counts[i], 0)), name: 'total' });
  let width: number;
  if (!gnu(ctx)) width = 8;
  else if (rows.length === 1 && fields.length === 1) width = 1;
  else if (onlyStdin && rows.length === 1) width = 7;
  else width = Math.max(1, String(sizeSum).length);
  for (const r of rows) {
    if (gnu(ctx)) ctx.out(r.counts.map((c) => String(c).padStart(width)).join(' ') + (r.name !== null ? ' ' + r.name : '') + '\n');
    else ctx.out(r.counts.map((c) => String(c).padStart(width)).join('') + (r.name !== null ? ' ' + r.name : '') + '\n');
  }
  return code;
});

// ---------------------------------------------------------------- grep
def('grep', async (ctx) => {
  const { sh } = ctx;
  const o = parseOpts(ctx.args, ['e', 'm', 'A', 'B', 'C'], 'ivnclLrRwxEFoqshHe');
  if (o.bad) return invalidOption(ctx, o.bad, 'usage: grep [-abcdDEFGHhIiJLlMmnOopqRSsUVvwXxZz] [-A num] [-B num] [-C[num]]\n\t[-e pattern] [-f file] [--binary-files=value] [--color=when]\n\t[--context[=num]] [--directories=action] [--label] [--line-buffered]\n\t[--null] [pattern] [file ...]');
  const F = o.flags;
  let pattern = o.vals.get('e');
  const rest = [...o.rest];
  if (pattern === undefined) pattern = rest.shift();
  if (pattern === undefined) {
    if (gnu(ctx)) ctx.err("Usage: grep [OPTION]... PATTERNS [FILE]...\nTry 'grep --help' for more information.\n");
    else ctx.err('usage: grep [-abcdDEFGHhIiJLlMmnOopqRSsUVvwXxZz] [-A num] [-B num] [-C[num]]\n\t[-e pattern] [-f file] [--binary-files=value] [--color=when]\n\t[--context[=num]] [--directories=action] [--label] [--line-buffered]\n\t[--null] [pattern] [file ...]\n');
    return 2;
  }
  let src = F.has('F') ? pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : F.has('E') || ctx.name === 'egrep' ? posixClasses(pattern) : breToJs(pattern);
  if (F.has('w')) src = `(?<![\\w])(?:${src})(?![\\w])`;
  if (F.has('x')) src = `^(?:${src})$`;
  let re: RegExp;
  try {
    re = new RegExp(src, F.has('i') ? 'gi' : 'g');
  } catch {
    ctx.err(gnu(ctx) ? `grep: Unmatched ( or \\(\n` : `grep: parentheses not balanced\n`);
    return 2;
  }
  const colorOpt = o.vals.get('color') ?? o.vals.get('colour');
  const color = colorOpt === 'always' || (colorOpt === 'auto' && ctx.isTTY);
  const recursive = F.has('r') || F.has('R');
  const files: string[] = [];
  let code = 1;
  let errored = false;
  const targets = rest.length ? rest : recursive ? ['.'] : [];
  for (const t of targets) {
    const n = sh.fs.lookup(sh.abs(t));
    if (n?.type === 'dir') {
      if (!recursive) {
        ctx.err(`grep: ${t}: Is a directory\n`);
        errored = true;
        continue;
      }
      const walk = (path: string, rel: string) => {
        const d = sh.fs.lookup(path)!;
        for (const c of d.children!.values()) {
          const r = rel === '.' && !rest.length ? c.name : `${rel.replace(/\/$/, '')}/${c.name}`;
          if (c.type === 'dir') walk(`${path}/${c.name}`, r);
          else if (c.type === 'file') files.push(r);
        }
      };
      walk(sh.abs(t), t);
    } else files.push(t);
  }
  const showName = !F.has('h') && (F.has('H') || files.length > 1 || recursive);
  const maxCount = o.vals.has('m') ? Number(o.vals.get('m')) : Infinity;
  const handle = (text: string, name: string | null) => {
    const ls = lines(text);
    let count = 0;
    const label = name ?? '(standard input)';
    for (let i = 0; i < ls.length && count < maxCount; i++) {
      re.lastIndex = 0;
      const hit = re.test(ls[i]) !== F.has('v');
      if (!hit) continue;
      count++;
      code = 0;
      if (F.has('q') || F.has('l') || F.has('L') || F.has('c')) continue;
      let prefix = '';
      if (showName) prefix += color ? `${C.fname}${label}${C.reset}${C.sep}:${C.reset}` : `${label}:`;
      if (F.has('n')) prefix += color ? `${C.lnum}${i + 1}${C.reset}${C.sep}:${C.reset}` : `${i + 1}:`;
      if (F.has('o') && !F.has('v')) {
        re.lastIndex = 0;
        for (const m of ls[i].matchAll(re)) if (m[0]) ctx.out(prefix + (color ? C.match + m[0] + C.matchEnd : m[0]) + '\n');
        continue;
      }
      let line = ls[i];
      if (color && !F.has('v')) {
        re.lastIndex = 0;
        line = line.replace(re, (m) => (m ? C.match + m + C.matchEnd : m));
      }
      ctx.out(prefix + line + '\n');
    }
    if (F.has('c')) ctx.out((showName ? `${label}:` : '') + count + '\n');
    if (F.has('l') && count) ctx.out(label + '\n');
    if (F.has('L') && !count) ctx.out(label + '\n');
  };
  if (!targets.length) handle(await readInput(ctx), null);
  for (const f of files) {
    try {
      handle(sh.fs.readFile(sh.abs(f)), f);
    } catch (e) {
      if (!F.has('s')) ctx.err(`grep: ${f}: ${errText(e)}\n`);
      errored = true;
    }
    if (F.has('q') && code === 0) return 0;
  }
  return errored && code !== 0 ? 2 : code;
});
def('egrep', (ctx) => registry.get('grep')!.fn({ ...ctx, args: ['-E', ...ctx.args], name: 'grep' }));

// ---------------------------------------------------------------- sort / uniq
def('sort', async (ctx) => {
  const o = parseOpts(ctx.args, ['k', 't', 'o'], 'rnufhkbtVo');
  if (o.bad) return invalidOption(ctx, o.bad);
  const all: string[] = [];
  const code = await eachInput(ctx, o.rest, (t) => void all.push(...lines(t)), (f, e) => ctx.err(gnu(ctx) ? `sort: cannot read: ${f}: ${errText(e)}\n` : `sort: No such file or directory\n`));
  if (code) return 2;
  const sep = o.vals.get('t');
  const key = o.vals.get('k');
  const keyOf = (l: string) => {
    if (!key) return l;
    const k = parseInt(key, 10) - 1;
    const parts = sep ? l.split(sep) : l.trim().split(/\s+/);
    return parts.slice(k).join(sep ?? ' ');
  };
  const num = (s: string) => {
    const m = /^\s*(-?\d+(?:\.\d+)?)([KMGT]?)/i.exec(s);
    if (!m) return 0;
    const mult = { '': 1, K: 1e3, M: 1e6, G: 1e9, T: 1e12 }[m[2].toUpperCase() as '' | 'K'] ?? 1;
    return parseFloat(m[1]) * (o.flags.has('h') ? mult : 1);
  };
  const cmpStr = gnu(ctx) ? (a: string, b: string) => cmpLocale(a, b) : (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  let out = all.slice().sort((a, b) => {
    const ka = keyOf(a);
    const kb = keyOf(b);
    let r = o.flags.has('n') || o.flags.has('h') ? num(ka) - num(kb) : o.flags.has('f') ? cmpStr(ka.toLowerCase(), kb.toLowerCase()) : cmpStr(ka, kb);
    if (r === 0 && (o.flags.has('n') || o.flags.has('h'))) r = cmpStr(a, b);
    return r;
  });
  if (o.flags.has('r')) out.reverse();
  if (o.flags.has('u')) out = out.filter((l, i) => i === 0 || (o.flags.has('n') ? num(l) !== num(out[i - 1]) : l !== out[i - 1]));
  const text = out.length ? out.join('\n') + '\n' : '';
  if (o.vals.has('o')) ctx.sh.fs.writeFile(ctx.sh.abs(o.vals.get('o')!), text);
  else ctx.out(text);
  return 0;
});

def('uniq', async (ctx) => {
  const o = parseOpts(ctx.args, [], 'cdui');
  const input = o.rest[0];
  let text: string;
  try {
    text = input ? ctx.sh.fs.readFile(ctx.sh.abs(input)) : await readInput(ctx);
  } catch (e) {
    ctx.err(gnu(ctx) ? `uniq: ${input}: ${errText(e)}\n` : `uniq: ${input}: ${errText(e)}\n`);
    return 1;
  }
  const ls = lines(text);
  const groups: { l: string; n: number }[] = [];
  for (const l of ls) {
    const last = groups[groups.length - 1];
    if (last && (o.flags.has('i') ? last.l.toLowerCase() === l.toLowerCase() : last.l === l)) last.n++;
    else groups.push({ l, n: 1 });
  }
  let out = '';
  for (const g of groups) {
    if (o.flags.has('d') && g.n < 2) continue;
    if (o.flags.has('u') && g.n > 1) continue;
    out += (o.flags.has('c') ? `${String(g.n).padStart(gnu(ctx) ? 7 : 4)} ` : '') + g.l + '\n';
  }
  if (o.rest[1]) ctx.sh.fs.writeFile(ctx.sh.abs(o.rest[1]), out);
  else ctx.out(out);
  return 0;
});

// ---------------------------------------------------------------- cut
function ranges(spec: string): (i: number) => boolean {
  const parts = spec.split(',').map((p) => {
    const m = /^(\d*)(-?)(\d*)$/.exec(p);
    if (!m) return () => false;
    const a = m[1] ? Number(m[1]) : 1;
    const b = m[2] ? (m[3] ? Number(m[3]) : Infinity) : a;
    return (i: number) => i >= a && i <= b;
  });
  return (i) => parts.some((f) => f(i));
}
def('cut', async (ctx) => {
  const o = parseOpts(ctx.args, ['d', 'f', 'c', 'b'], 'dfcbs');
  const d = o.vals.get('d') ?? '\t';
  if (!o.vals.has('f') && !o.vals.has('c') && !o.vals.has('b')) {
    ctx.err(gnu(ctx) ? "cut: you must specify a list of bytes, characters, or fields\nTry 'cut --help' for more information.\n" : 'usage: cut -b list [-n] [file ...]\n       cut -c list [file ...]\n       cut -f list [-s] [-w | -d delim] [file ...]\n');
    return 1;
  }
  if (o.vals.has('d') && d.length !== 1) {
    ctx.err(gnu(ctx) ? "cut: the delimiter must be a single character\nTry 'cut --help' for more information.\n" : 'cut: bad delimiter\n');
    return 1;
  }
  return eachInput(
    ctx,
    o.rest,
    (text) => {
      let out = '';
      for (const l of lines(text)) {
        if (o.vals.has('f')) {
          if (!l.includes(d)) {
            if (!o.flags.has('s')) out += l + '\n';
            continue;
          }
          const sel = ranges(o.vals.get('f')!);
          out += l.split(d).filter((_, i) => sel(i + 1)).join(d) + '\n';
        } else {
          const sel = ranges(o.vals.get('c') ?? o.vals.get('b')!);
          out += [...l].filter((_, i) => sel(i + 1)).join('') + '\n';
        }
      }
      ctx.out(out);
    },
    (f, e) => ctx.err(`cut: ${f}: ${errText(e)}\n`),
  );
});

// ---------------------------------------------------------------- tr
function expandSet(s: string): string[] {
  s = s
    .replace(/\[:upper:\]/g, 'A-Z')
    .replace(/\[:lower:\]/g, 'a-z')
    .replace(/\[:digit:\]/g, '0-9')
    .replace(/\[:alpha:\]/g, 'A-Za-z')
    .replace(/\[:alnum:\]/g, 'A-Za-z0-9')
    .replace(/\[:space:\]/g, ' \t\n\r\v\f')
    .replace(/\\n/g, '\n')
    .replace(/\\t/g, '\t');
  const out: string[] = [];
  const ch = [...s];
  for (let i = 0; i < ch.length; i++) {
    if (ch[i + 1] === '-' && ch[i + 2] !== undefined) {
      for (let c = ch[i].charCodeAt(0); c <= ch[i + 2].charCodeAt(0); c++) out.push(String.fromCharCode(c));
      i += 2;
    } else out.push(ch[i]);
  }
  return out;
}
def('tr', async (ctx) => {
  const o = parseOpts(ctx.args, [], 'dsc');
  const [a, b] = o.rest;
  if (a === undefined || (!o.flags.has('d') && !o.flags.has('s') && b === undefined)) {
    if (gnu(ctx)) ctx.err(a === undefined ? "tr: missing operand\nTry 'tr --help' for more information.\n" : `tr: missing operand after ${q(a)}\nTwo strings must be given when translating.\nTry 'tr --help' for more information.\n`);
    else ctx.err('usage: tr [-Ccsu] string1 string2\n       tr [-Ccu] -d string1\n       tr [-Ccu] -s string1\n       tr [-Ccu] -ds string1 string2\n');
    return 1;
  }
  const text = await readInput(ctx);
  const A = expandSet(a);
  const Bs = b !== undefined ? expandSet(b) : [];
  let out = '';
  let prev = '';
  for (const c of text) {
    let r = c;
    if (o.flags.has('d')) {
      if (A.includes(c)) continue;
    } else if (Bs.length) {
      const i = A.indexOf(c);
      if (i >= 0) r = Bs[Math.min(i, Bs.length - 1)];
    }
    if (o.flags.has('s') && r === prev && (Bs.length ? Bs : A).includes(r)) continue;
    out += r;
    prev = r;
  }
  ctx.out(out);
  return 0;
});

// ---------------------------------------------------------------- tee
def('tee', async (ctx) => {
  const append = ctx.args.includes('-a');
  const files = ctx.args.filter((a) => !a.startsWith('-'));
  const text = await readInput(ctx);
  let code = 0;
  for (const f of files) {
    try {
      ctx.sh.fs.writeFile(ctx.sh.abs(f), text, append);
    } catch (e) {
      ctx.err(`tee: ${f}: ${errText(e)}\n`);
      code = 1;
    }
  }
  ctx.out(text);
  return code;
});

// ---------------------------------------------------------------- sed
interface SedCmd {
  addr: ((ln: number, line: string, last: boolean) => boolean) | null;
  addr2?: (ln: number, line: string, last: boolean) => boolean;
  cmd: string;
  re?: RegExp;
  rep?: string;
  global?: boolean;
  print?: boolean;
  text?: string;
}
/** split a sed script at ; and newlines, but not inside /regex/ or the parts of s/a/b/ */
function splitSed(script: string): string[] {
  const out: string[] = [];
  let cur = '';
  let i = 0;
  const skipDelimited = (d: string, count: number) => {
    // copy up to `count` unescaped delimiters d
    while (i < script.length && count > 0) {
      const ch = script[i];
      cur += ch;
      i++;
      if (ch === '\\' && i < script.length) {
        cur += script[i];
        i++;
      } else if (ch === d) count--;
    }
  };
  let atStart = true;
  while (i < script.length) {
    const ch = script[i];
    if (ch === ';' || ch === '\n') {
      out.push(cur);
      cur = '';
      i++;
      atStart = true;
      continue;
    }
    if (atStart && ch === '/') {
      cur += ch;
      i++;
      skipDelimited('/', 1);
      continue;
    }
    if (ch === 's' && /^[\s\d$,]*$|\/$/.test(cur.trim() === '' ? '' : cur.trim().slice(-1))) {
      const d = script[i + 1];
      if (d && d !== ';' && d !== '\n') {
        cur += ch + d;
        i += 2;
        skipDelimited(d, 2);
        atStart = false;
        continue;
      }
    }
    if (ch !== ' ' && ch !== ',' && !/\d|\$/.test(ch)) atStart = false;
    cur += ch;
    i++;
  }
  out.push(cur);
  return out;
}

function parseSed(script: string, ere: boolean): SedCmd[] | string {
  const cmds: SedCmd[] = [];
  for (const raw of splitSed(script).map((s) => s.trim()).filter(Boolean)) {
    let s = raw;
    const addrOne = (): ((ln: number, line: string, last: boolean) => boolean) | null => {
      let m: RegExpExecArray | null;
      if ((m = /^(\d+)/.exec(s))) {
        s = s.slice(m[0].length);
        const n = Number(m[1]);
        return (ln) => ln === n;
      }
      if (s[0] === '$') {
        s = s.slice(1);
        return (_l, _x, last) => last;
      }
      if ((m = /^\/((?:\\.|[^/])*)\//.exec(s))) {
        s = s.slice(m[0].length);
        const r = new RegExp(ere ? m[1] : breToJs(m[1]));
        return (_l, line) => r.test(line);
      }
      return null;
    };
    const c: SedCmd = { addr: addrOne(), cmd: '' };
    if (c.addr && s[0] === ',') {
      s = s.slice(1);
      c.addr2 = addrOne() ?? undefined;
    }
    s = s.trim();
    c.cmd = s[0];
    if (c.cmd === 's') {
      const delim = s[1];
      const parts: string[] = [];
      let cur = '';
      for (let i = 2; i < s.length; i++) {
        if (s[i] === '\\' && s[i + 1] === delim) {
          cur += delim;
          i++;
          continue;
        }
        if (s[i] === delim) {
          parts.push(cur);
          cur = '';
          continue;
        }
        cur += s[i];
      }
      if (parts.length < 2) return `unterminated \`s' command`;
      const flags = cur;
      c.re = new RegExp(ere ? parts[0] : breToJs(parts[0]), 'g' + (flags.includes('I') || flags.includes('i') ? 'i' : ''));
      c.rep = parts[1].replace(/\\(\d)/g, '$$$1').replace(/(^|[^\\])&/g, '$1$$&').replace(/\\&/g, '&').replace(/\\n/g, '\n');
      c.global = flags.includes('g');
      c.print = flags.includes('p');
    } else if ('dpq='.includes(c.cmd)) {
      /* ok */
    } else if ('aic'.includes(c.cmd)) {
      c.text = s.slice(1).replace(/^\\?\s*/, '');
    } else return `unknown command: \`${c.cmd}'`;
    cmds.push(c);
  }
  return cmds;
}
def('sed', async (ctx) => {
  const { sh } = ctx;
  const args = [...ctx.args];
  let inPlace: string | null = null;
  let quiet = false;
  let ere = false;
  const scripts: string[] = [];
  const files: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '-n') quiet = true;
    else if (a === '-E' || a === '-r') ere = true;
    else if (a === '-e') scripts.push(args[++i]);
    else if (a === '-i') {
      if (!gnu(ctx)) inPlace = args[++i] ?? '';
      else inPlace = '';
    } else if (a.startsWith('-i')) inPlace = a.slice(2);
    else if (!scripts.length && !a.startsWith('-')) scripts.push(a);
    else files.push(a);
  }
  if (!scripts.length) {
    ctx.err(gnu(ctx) ? 'Usage: sed [OPTION]... {script-only-if-no-other-script} [input-file]...\n' : 'usage: sed script [-Ealnru] [-i extension] [file ...]\n\tsed [-Ealnu] [-i extension] [-e script] ... [-f script_file] ... [file ...]\n');
    return 1;
  }
  const parsed = parseSed(scripts.join('\n'), ere);
  if (typeof parsed === 'string') {
    ctx.err(`sed: -e expression #1, char ${scripts[0].length}: ${parsed}\n`);
    return 1;
  }
  const process = (text: string) => {
    const ls = lines(text);
    let out = '';
    const ranges = new Map<SedCmd, boolean>();
    for (let i = 0; i < ls.length; i++) {
      let line = ls[i];
      const last = i === ls.length - 1;
      let deleted = false;
      let quit = false;
      for (const c of parsed) {
        let match = true;
        if (c.addr) {
          if (c.addr2) {
            const active = ranges.get(c) ?? false;
            if (active) {
              match = true;
              if (c.addr2(i + 1, line, last)) ranges.set(c, false);
            } else if (c.addr(i + 1, line, last)) {
              match = true;
              ranges.set(c, !c.addr2(i + 1, line, last));
            } else match = false;
          } else match = c.addr(i + 1, line, last);
        }
        if (!match) continue;
        if (c.cmd === 's') {
          c.re!.lastIndex = 0;
          const before = line;
          line = c.global ? line.replace(c.re!, c.rep!) : line.replace(new RegExp(c.re!.source, c.re!.flags.replace('g', '')), c.rep!);
          if (c.print && before !== line) out += line + '\n';
        } else if (c.cmd === 'd') {
          deleted = true;
          break;
        } else if (c.cmd === 'p') out += line + '\n';
        else if (c.cmd === '=') out += i + 1 + '\n';
        else if (c.cmd === 'i') out += c.text + '\n';
        else if (c.cmd === 'q') quit = true;
        else if (c.cmd === 'c') {
          line = c.text!;
        }
      }
      if (!deleted && !quiet) out += line + '\n';
      for (const c of parsed) if (c.cmd === 'a' && (!c.addr || c.addr(i + 1, ls[i], last))) out += c.text + '\n';
      if (quit) break;
    }
    return out;
  };
  if (inPlace !== null) {
    for (const f of files) {
      try {
        const abs = sh.abs(f);
        const t = sh.fs.readFile(abs);
        if (inPlace) sh.fs.writeFile(abs + inPlace, t);
        sh.fs.writeFile(abs, process(t));
      } catch (e) {
        ctx.err(gnu(ctx) ? `sed: can't read ${f}: ${errText(e)}\n` : `sed: ${f}: ${errText(e)}\n`);
        return 2;
      }
    }
    return 0;
  }
  return eachInput(
    ctx,
    files,
    (t) => ctx.out(process(t)),
    (f, e) => ctx.err(gnu(ctx) ? `sed: can't read ${f}: ${errText(e)}\n` : `sed: ${f}: ${errText(e)}\n`),
  );
});

// ---------------------------------------------------------------- awk (small subset)
def('awk', async (ctx) => {
  const args = [...ctx.args];
  let fs: string | null = null;
  const vars = new Map<string, string>();
  while (args[0]?.startsWith('-')) {
    const a = args.shift()!;
    if (a === '-F') fs = args.shift() ?? ' ';
    else if (a.startsWith('-F')) fs = a.slice(2);
    else if (a === '-v') {
      const [k, v] = (args.shift() ?? '').split('=');
      vars.set(k, v);
    }
  }
  const prog = args.shift();
  if (!prog) {
    ctx.err(gnu(ctx) ? 'Usage: awk [POSIX or GNU style options] -f progfile [--] file ...\n' : 'usage: awk [-F fs][-v var=value][-safe][-version][prog | -f progfile][file ...]\n');
    return 2;
  }
  // rules: [pattern] { actions }
  const rules: { kind: 'BEGIN' | 'END' | 'main'; pat?: RegExp | string; body: string }[] = [];
  const ruleRe = /\s*(BEGIN|END|\/(?:\\.|[^/])*\/|[^{]*?)\s*\{([^}]*)\}/gy;
  let m: RegExpExecArray | null;
  let consumed = 0;
  while ((m = ruleRe.exec(prog))) {
    consumed = ruleRe.lastIndex;
    const p = m[1].trim();
    if (p === 'BEGIN' || p === 'END') rules.push({ kind: p, body: m[2] });
    else if (p.startsWith('/')) rules.push({ kind: 'main', pat: new RegExp(p.slice(1, -1)), body: m[2] });
    else rules.push({ kind: 'main', pat: p || undefined, body: m[2] });
  }
  if (!rules.length || prog.slice(consumed).trim()) {
    const p = prog.trim();
    if (p.startsWith('/') && p.endsWith('/')) rules.push({ kind: 'main', pat: new RegExp(p.slice(1, -1)), body: 'print' });
    // a pattern without an action prints the matching lines: awk '$2 > 60'
    else if (!rules.length && p && !/[{}]/.test(p)) rules.push({ kind: 'main', pat: p, body: 'print' });
    else if (!rules.length) {
      ctx.err(`awk: syntax error at source line 1\n`);
      return 2;
    }
  }
  let NR = 0;
  let out = '';
  const evalExpr = (e: string, f: string[]): string => {
    e = e.trim();
    // concatenation of tokens
    const toks = e.match(/"(?:\\.|[^"])*"|\$\(?[\w+\- ]+\)?|[A-Za-z_]\w*|\d+(?:\.\d+)?|[-+*/%]/g) ?? [];
    let acc: string | number = '';
    let op: string | null = null;
    for (const t of toks) {
      let v: string;
      if (t.startsWith('"')) v = t.slice(1, -1).replace(/\\n/g, '\n').replace(/\\t/g, '\t');
      else if (t.startsWith('$')) {
        const idx = t.replace(/[$()]/g, '');
        const n = idx === 'NF' ? f.length - 1 : /^NF-\d+$/.test(idx) ? f.length - 1 - Number(idx.split('-')[1]) : Number(idx);
        v = f[n] ?? '';
      } else if (t === 'NR') v = String(NR);
      else if (t === 'NF') v = String(f.length - 1);
      else if (/^\d/.test(t)) v = t;
      else if ('+-*/%'.includes(t)) {
        op = t;
        continue;
      } else v = vars.get(t) ?? '';
      if (op) {
        const a: number = Number(acc) || 0;
        const b: number = Number(v) || 0;
        acc = op === '+' ? a + b : op === '-' ? a - b : op === '*' ? a * b : op === '/' ? a / b : a % b;
        op = null;
      } else acc = String(acc) + v;
    }
    return String(acc);
  };
  /** a pattern: comparisons, /regex/ and $n ~ /regex/, joined by && and || */
  const testPat = (pat: string, f: string[], l: string): boolean => {
    const ors = pat.split('||');
    return ors.some((or) =>
      or.split('&&').every((part) => {
        let p = part.trim();
        let neg = false;
        if (p.startsWith('!') && !p.startsWith('!=')) {
          neg = true;
          p = p.slice(1).trim();
        }
        let ok: boolean;
        let rm: RegExpExecArray | null;
        if (/^\/.*\/$/.test(p)) ok = new RegExp(p.slice(1, -1)).test(l);
        else if ((rm = /^(.+?)\s*(!?~)\s*\/(.*)\/$/.exec(p))) ok = new RegExp(rm[3]).test(evalExpr(rm[1], f)) === (rm[2] === '~');
        else {
          const pm = /^(.+?)\s*(==|!=|>=|<=|>|<)\s*(.+)$/.exec(p);
          if (pm) {
            const a = evalExpr(pm[1], f);
            const b = evalExpr(pm[3], f);
            const [na, nb] = [Number(a), Number(b)];
            const numeric = !isNaN(na) && !isNaN(nb) && a !== '' && b !== '';
            const [x, y] = numeric ? [na, nb] : [a, b];
            ok = pm[2] === '==' ? x === y : pm[2] === '!=' ? x !== y : pm[2] === '>' ? x > y : pm[2] === '<' ? x < y : pm[2] === '>=' ? x >= y : x <= y;
          } else {
            const v = evalExpr(p, f);
            ok = v !== '' && v !== '0';
          }
        }
        return neg ? !ok : ok;
      }),
    );
  };
  const runBody = (body: string, f: string[]) => {
    for (const stmt of body.split(';').map((s) => s.trim()).filter(Boolean)) {
      let mm: RegExpExecArray | null;
      if ((mm = /^print\s*(.*)$/s.exec(stmt))) {
        const argsStr = mm[1].trim();
        if (!argsStr) out += f[0] + '\n';
        else out += argsStr.split(/\s*,\s*/).map((a) => evalExpr(a, f)).join(' ') + '\n';
      } else if ((mm = /^printf\s*(.*)$/s.exec(stmt))) {
        const [fmt, ...rest] = mm[1].split(/\s*,\s*/);
        let i = 0;
        out += evalExpr(fmt, f).replace(/%[-\d.]*[sdf]/g, () => evalExpr(rest[i++] ?? '""', f));
      } else if ((mm = /^([A-Za-z_]\w*)\s*(\+=|=)\s*(.*)$/.exec(stmt))) {
        const v = evalExpr(mm[3], f);
        vars.set(mm[1], mm[2] === '+=' ? String((Number(vars.get(mm[1])) || 0) + (Number(v) || 0)) : v);
      } else if ((mm = /^([A-Za-z_]\w*)\+\+$/.exec(stmt))) {
        vars.set(mm[1], String((Number(vars.get(mm[1])) || 0) + 1));
      }
    }
  };
  for (const r of rules) if (r.kind === 'BEGIN') runBody(r.body, ['']);
  const code = await eachInput(
    ctx,
    args,
    (text) => {
      for (const l of lines(text)) {
        NR++;
        const fields = fs === null || fs === ' ' ? l.trim().split(/\s+/).filter(Boolean) : l.split(fs.length === 1 ? fs : new RegExp(fs));
        const f = [l, ...fields];
        for (const r of rules) {
          if (r.kind !== 'main') continue;
          if (r.pat instanceof RegExp && !r.pat.test(l)) continue;
          if (typeof r.pat === 'string' && !testPat(r.pat, f, l)) continue;
          runBody(r.body, f);
        }
      }
    },
    (f, e) => ctx.err(`awk: can't open file ${f}\n source line number 1\n`.replace('\n source', gnu(ctx) ? '' : '\n source') + (void e, '')),
  );
  for (const r of rules) if (r.kind === 'END') runBody(r.body, ['']);
  ctx.out(out);
  return code ? 2 : 0;
});

// ---------------------------------------------------------------- seq / rev / nl / yes
def('seq', (ctx) => {
  const nums = ctx.args.filter((a) => /^-?\d+(\.\d+)?$/.test(a)).map(Number);
  if (!nums.length) return missingOperand(ctx, 'operand', 'usage: seq [-w] [-f format] [-s string] [-t string] [first [incr]] last');
  const [first, inc, last] = nums.length === 1 ? [1, 1, nums[0]] : nums.length === 2 ? [nums[0], 1, nums[1]] : nums;
  const sIdx = ctx.args.indexOf('-s');
  const sep = sIdx >= 0 ? ctx.args[sIdx + 1] : '\n';
  const out: string[] = [];
  for (let v = first; inc > 0 ? v <= last : v >= last; v += inc) {
    out.push(String(v));
    if (out.length > 100000) break;
  }
  if (out.length) ctx.out(out.join(sep) + '\n');
  return 0;
});

def('rev', async (ctx) =>
  eachInput(ctx, ctx.args, (t) => ctx.out(lines(t).map((l) => [...l].reverse().join('')).join('\n') + (t ? '\n' : '')), (f, e) => ctx.err(`rev: cannot open ${f}: ${errText(e)}\n`)),
);

def('nl', async (ctx) => {
  let n = 0;
  return eachInput(
    ctx,
    ctx.args.filter((a) => !a.startsWith('-')),
    (t) => ctx.out(lines(t).map((l) => (l.trim() ? `${String(++n).padStart(6)}\t${l}` : '       ')).join('\n') + '\n'),
    (f, e) => ctx.err(`nl: ${f}: ${errText(e)}\n`),
  );
});

def('yes', async (ctx) => {
  const word = ctx.args.length ? ctx.args.join(' ') : 'y';
  if (!ctx.isTTY) {
    // finite output when piped (e.g. yes | head)
    ctx.out((word + '\n').repeat(200));
    return 0;
  }
  for (let i = 0; i < 5000; i++) {
    ctx.out((word + '\n').repeat(20));
    await ctx.sh.sleep(16);
  }
  return 0;
});

// ---------------------------------------------------------------- less / more
const pager = async (ctx: Ctx) => {
  const files = ctx.args.filter((a) => !a.startsWith('-'));
  if (!files.length) {
    if (ctx.inTTY) {
      ctx.err(gnu(ctx) ? 'Missing filename ("less --help" for help)\n' : 'Missing filename ("less --help" for help)\n');
      return 1;
    }
    if (!ctx.isTTY) {
      ctx.out(ctx.stdin);
      return 0;
    }
    await ctx.sh.host.pager(ctx.stdin);
    return 0;
  }
  for (const f of files) {
    let text: string;
    try {
      const n = ctx.sh.fs.lookup(ctx.sh.abs(f));
      if (n?.type === 'dir') {
        ctx.err(`${f} is a directory\n`);
        return 1;
      }
      text = ctx.sh.fs.readFile(ctx.sh.abs(f));
    } catch (e) {
      ctx.err(`${f}: ${errText(e)}\n`);
      return 1;
    }
    if (!ctx.isTTY) ctx.out(text);
    else await ctx.sh.host.pager(text, f);
  }
  return 0;
};
def('less', pager);
def('more', pager);

// ---------------------------------------------------------------- diff (line based, simple)
def('diff', (ctx) => {
  const files = ctx.args.filter((a) => !a.startsWith('-'));
  if (files.length < 2) {
    ctx.err(gnu(ctx) ? `diff: missing operand after ${q(files[0] ?? 'diff')}\ndiff: Try 'diff --help' for more information.\n` : 'usage: diff [-aBbdipTtw] [-c | -e | -f | -n | -q | -u] [--ignore-case]\n');
    return 2;
  }
  let a: string[];
  let b: string[];
  try {
    a = lines(ctx.sh.fs.readFile(ctx.sh.abs(files[0])));
    b = lines(ctx.sh.fs.readFile(ctx.sh.abs(files[1])));
  } catch (e) {
    ctx.err(`diff: ${errCode(e) === 'ENOENT' ? files[ctx.sh.fs.exists(ctx.sh.abs(files[0])) ? 1 : 0] : files[0]}: ${errText(e)}\n`);
    return 2;
  }
  // LCS table
  const n = a.length;
  const m = b.length;
  const L = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  let i = 0;
  let j = 0;
  let out = '';
  const hunks: { a0: number; a1: number; b0: number; b1: number }[] = [];
  while (i < n || j < m) {
    if (i < n && j < m && a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    const h = { a0: i, a1: i, b0: j, b1: j };
    while ((i < n || j < m) && !(i < n && j < m && a[i] === b[j])) {
      if (j >= m || (i < n && L[i + 1][j] >= L[i][j + 1])) i++;
      else j++;
    }
    h.a1 = i;
    h.b1 = j;
    hunks.push(h);
  }
  const rng = (s: number, e: number) => (e - s <= 1 ? String(e - s === 1 ? s + 1 : s) : `${s + 1},${e}`);
  for (const h of hunks) {
    const op = h.a0 === h.a1 ? 'a' : h.b0 === h.b1 ? 'd' : 'c';
    out += `${op === 'a' ? h.a0 : rng(h.a0, h.a1)}${op}${op === 'd' ? h.b0 : rng(h.b0, h.b1)}\n`;
    for (let k = h.a0; k < h.a1; k++) out += `< ${a[k]}\n`;
    if (op === 'c') out += '---\n';
    for (let k = h.b0; k < h.b1; k++) out += `> ${b[k]}\n`;
  }
  ctx.out(out);
  return hunks.length ? 1 : 0;
});

// ---------------------------------------------------------------- xargs
// GNU findutils 4.9 (Ubuntu); the BSD xargs of macOS and FreeBSD does not run the
// command when the input is empty.
const XARGS_USAGE = 'Try \'xargs --help\' for more information.\n';
def('xargs', async (ctx) => {
  const { sh } = ctx;
  const bsd = sh.opt.flavor === 'bsd';
  let maxArgs = 0, maxLines = 0, repl: string | null = null, nul = false, delim: string | null = null, eof: string | null = null;
  let noEmpty = bsd, trace = false;
  const a = [...ctx.args];
  let i = 0;
  const bad = (msg: string) => {
    ctx.err(`xargs: ${msg}\n${bsd ? '' : XARGS_USAGE}`);
    return 1;
  };
  const num = (v: string, opt: string): number | null => {
    if (!/^\d+$/.test(v) || Number(v) < 1) {
      ctx.err(`xargs: ${/^\d+$/.test(v) ? `value ${v} for -${opt} option should be >= 1` : `invalid number "${v}" for -${opt} option`}\n${bsd ? '' : XARGS_USAGE}`);
      return null;
    }
    return Number(v);
  };
  const unescape = (d: string) => (d === '\\n' ? '\n' : d === '\\t' ? '\t' : d === '\\0' ? '\0' : d);
  for (; i < a.length; i++) {
    const w = a[i];
    if (w === '--') {
      i++;
      break;
    }
    if (!w.startsWith('-') || w === '-') break;
    if (w.startsWith('--')) {
      const [k, v] = w.includes('=') ? [w.slice(0, w.indexOf('=')), w.slice(w.indexOf('=') + 1)] : [w, undefined];
      if (k === '--null') nul = true;
      else if (k === '--no-run-if-empty') noEmpty = true;
      else if (k === '--verbose') trace = true;
      else if (k === '--replace') repl = v ?? '{}';
      else if (k === '--max-args' || k === '--max-lines' || k === '--delimiter' || k === '--max-procs') {
        const val = v ?? a[++i];
        if (val === undefined) return bad(`option '${k}' requires an argument`);
        if (k === '--delimiter') delim = unescape(val);
        else if (k !== '--max-procs') {
          const n = num(val, k === '--max-args' ? 'n' : 'L');
          if (n === null) return 1;
          if (k === '--max-args') maxArgs = n;
          else maxLines = n;
        }
      } else return bad(`unrecognized option '${w}'`);
      continue;
    }
    for (let j = 1; j < w.length; j++) {
      const c = w[j];
      if (c === '0') nul = true;
      else if (c === 'r') noEmpty = true;
      else if (c === 't') trace = true;
      else if (c === 'x') continue;
      else if (c === 'i') {
        repl = w.slice(j + 1) || '{}';
        break;
      } else if ('nLIdPsE'.includes(c)) {
        const val = w.slice(j + 1) || a[++i];
        if (val === undefined) return bad(`option requires an argument -- '${c}'`);
        if (c === 'I') repl = val;
        else if (c === 'd') delim = unescape(val);
        else if (c === 'E') eof = val;
        else if (c === 'n' || c === 'L') {
          const n = num(val, c);
          if (n === null) return 1;
          if (c === 'n') maxArgs = n;
          else maxLines = n;
        }
        break;
      } else if (bsd) {
        // BSD getopt and usage() of xargs (FreeBSD and macOS source)
        ctx.err(`xargs: illegal option -- ${c}\nusage: xargs [-0opt] [-E eofstr] [-I replstr [-R replacements] [-S replsize]]\n             [-J replstr] [-L number] [-n number [-x]] [-P maxprocs]\n             [-s size] [utility [argument ...]]\n`);
        return 1;
      } else return bad(`invalid option -- '${c}'`);
    }
  }
  const cmd = a.length > i ? a.slice(i) : ['echo'];
  const text = await readInput(ctx);

  // input items; with -I and -L, the items of each line stay together
  let lines: string[][] = [];
  if (nul || delim !== null) {
    const parts = text.split(nul ? '\0' : delim!);
    if (parts.length && parts[parts.length - 1] === '') parts.pop();
    lines = parts.map((p) => [p]);
  } else {
    for (const raw of text.split('\n')) {
      if (repl !== null) {
        const l = raw.replace(/^[ \t]+/, '');
        if (l) lines.push([l]);
        continue;
      }
      const items: string[] = [];
      let cur = '', has = false, q = '';
      for (let k = 0; k < raw.length; k++) {
        const ch = raw[k];
        if (q) {
          if (ch === q) q = '';
          else cur += ch;
        } else if (ch === "'" || ch === '"') {
          q = ch;
          has = true;
        } else if (ch === '\\' && k + 1 < raw.length) {
          cur += raw[++k];
          has = true;
        } else if (ch === ' ' || ch === '\t') {
          if (has || cur) items.push(cur);
          cur = '';
          has = false;
        } else cur += ch;
      }
      if (q) {
        ctx.err(`xargs: unmatched ${q === "'" ? 'single' : 'double'} quote; by default quotes are special to xargs unless you use the -0 option\n`);
        return 1;
      }
      if (has || cur) items.push(cur);
      if (items.length) lines.push(items);
    }
  }
  if (eof !== null) {
    const stop = lines.findIndex((l) => l.includes(eof!));
    if (stop >= 0) {
      lines[stop] = lines[stop].slice(0, lines[stop].indexOf(eof));
      lines = lines.slice(0, stop + 1).filter((l) => l.length);
    }
  }

  // the command lines to run
  const runs: string[][] = [];
  if (repl !== null) for (const [l] of lines) runs.push(cmd.map((w) => w.split(repl!).join(l)));
  else if (maxLines) for (let k = 0; k < lines.length; k += maxLines) runs.push([...cmd, ...lines.slice(k, k + maxLines).flat()]);
  else {
    const items = lines.flat();
    const step = maxArgs || Math.max(items.length, 1);
    for (let k = 0; k < items.length; k += step) runs.push([...cmd, ...items.slice(k, k + step)]);
  }
  if (!runs.length) {
    if (noEmpty || repl !== null) return 0;
    runs.push([...cmd]);
  }

  // xargs starts programs, not shell builtins or functions
  const prog = cmd[0];
  const r = sh.resolveCommand(prog);
  if (!r || (r.kind === 'def' && r.def.builtin && !prog.includes('/') && !sh.which(prog))) {
    ctx.err(unsimulated(simOsOf(sh.opt), prog) ? `xargs: ${unsimLine(prog)}` : `xargs: ${prog}: No such file or directory\n`);
    return 127;
  }
  let code = 0;
  for (const words of runs) {
    if (trace) ctx.err(words.join(' ') + '\n');
    const c = await sh.invoke(words, { stdin: '', out: ctx.out, err: ctx.err, isTTY: ctx.isTTY, inTTY: false });
    if (c === 255) {
      ctx.err(`xargs: ${prog}: exited with status 255; aborting\n`);
      return 124;
    }
    if (c === 126 || c === 127) return c;
    if (c) code = 123;
  }
  return code;
});

// ---------------------------------------------------------------- cowsay (installable)
def('cowsay', async (ctx) => {
  const text = ctx.args.length ? ctx.args.join(' ') : (await readInput(ctx)).trim();
  const line = '_'.repeat(text.length + 2);
  const bottom = '-'.repeat(text.length + 2);
  ctx.out(` ${line}\n< ${text} >\n ${bottom}\n        \\   ^__^\n         \\  (oo)\\_______\n            (__)\\       )\\/\\\n                ||----w |\n                ||     ||\n`);
  return 0;
});

void missingOperand;
