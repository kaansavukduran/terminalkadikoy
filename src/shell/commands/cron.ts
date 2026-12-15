// crontab: the table of commands that cron runs at set times.
// Ubuntu: the cron package (Vixie cron 3.0pl1 with Debian patches); texts taken from
// the real program on Ubuntu 24.04. macOS and FreeBSD: the BSD crontab (texts from
// its source and manual page). The table is kept, but no job runs: the simulator has
// no clock daemon. The lessons say so.
import { def, type Ctx } from '../shell';
import { readInput } from '../util';

const SPOOL = '/var/spool/cron/crontabs';

/** the template of a new crontab on Debian and Ubuntu */
export const CRON_TEMPLATE = `# Edit this file to introduce tasks to be run by cron.
#
# Each task to run has to be defined through a single line
# indicating with different fields when the task will be run
# and what command to run for the task
#
# To define the time you can provide concrete values for
# minute (m), hour (h), day of month (dom), month (mon),
# and day of week (dow) or use '*' in these fields (for 'any').
#
# Notice that tasks will be started based on the cron's system
# daemon's notion of time and timezones.
#
# Output of the crontab jobs (including errors) is sent through
# email to the user the crontab file belongs to (unless redirected).
#
# For example, you can run a backup of all your user accounts
# at 5 a.m every week with:
# 0 5 * * 1 tar -zcf /var/backups/home.tgz /home/
#
# For more information see the manual pages of crontab(5) and cron(8)
#
# m h  dom mon dow   command
`;

const USAGE = `usage:\tcrontab [-u user] [-n] file
\tcrontab [ -u user ] [ -i ] { -e | -l | -r }

\t-h\t(displays this help message)

\tfile\t(default operation is replace, per 1003.2)
\t-n\t(dry run: checks the syntax, then bails out)
\t-u user\t(choose the user whose crontab is touched)

\t-e\t(edit user's crontab)
\t-l\t(list user's crontab)
\t-r\t(delete user's crontab)

\t-i\t(prompt before deleting user's crontab)
`;

const FIELDS: { name: string; min: number; max: number; names?: string[] }[] = [
  { name: 'minute', min: 0, max: 59 },
  { name: 'hour', min: 0, max: 23 },
  { name: 'day-of-month', min: 1, max: 31 },
  { name: 'month', min: 1, max: 12, names: ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'] },
  { name: 'day-of-week', min: 0, max: 7, names: ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] },
];
const SPECIAL = ['@reboot', '@yearly', '@annually', '@monthly', '@weekly', '@daily', '@midnight', '@hourly'];

function fieldOk(tok: string, f: (typeof FIELDS)[number]): boolean {
  const nameIdx = (s: string) => (f.names ? f.names.indexOf(s.toLowerCase()) : -1);
  if (f.names && nameIdx(tok) >= 0) return true;
  for (const item of tok.split(',')) {
    const m = /^(\*|(\d+)(?:-(\d+))?)(?:\/(\d+))?$/.exec(item);
    if (!m) return false;
    if (m[4] !== undefined && Number(m[4]) < 1) return false;
    if (m[2] !== undefined) {
      const a = Number(m[2]);
      const b = m[3] !== undefined ? Number(m[3]) : a;
      if (a < f.min || a > f.max || b < f.min || b > f.max || b < a) return false;
    }
  }
  return true;
}

/** the first error of a crontab text: [line number as cron reports it, message], or null */
export function cronError(text: string): [number, string] | null {
  const lines = text.split('\n');
  if (lines[lines.length - 1] === '') lines.pop();
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i].trim();
    if (!l || l.startsWith('#')) continue;
    if (/^[A-Za-z_][A-Za-z0-9_]*\s*=/.test(l)) continue;
    const toks = l.split(/\s+/);
    if (toks[0].startsWith('@')) {
      if (SPECIAL.includes(toks[0].toLowerCase())) continue;
      return [i + (toks.length === 1 ? 1 : 0), 'bad minute'];
    }
    for (let k = 0; k < 5; k++) {
      const tok = toks[k];
      // Vixie cron counts the newline only when the bad field ends the line
      const last = k >= toks.length - 1;
      if (tok === undefined || !fieldOk(tok, FIELDS[k])) return [i + (last ? 1 : 0), `bad ${FIELDS[k].name}`];
    }
  }
  return null;
}

def('crontab', { dir: '/usr/bin', ownHelp: true, fn: async (ctx: Ctx) => {
  const { sh } = ctx;
  const bsd = sh.opt.flavor === 'bsd';
  const user = sh.root ? 'root' : sh.opt.user;
  const store = `${SPOOL}/${user}`;
  const asRoot = <R>(f: () => R): R => {
    const was = sh.fs.asRoot;
    sh.fs.asRoot = true;
    try {
      return f();
    } finally {
      sh.fs.asRoot = was;
    }
  };
  const current = (): string | null => asRoot(() => (sh.fs.lookup(store)?.type === 'file' ? sh.fs.readFile(store) : null));
  const save = (text: string) => asRoot(() => {
    sh.fs.mkdir(SPOOL, true);
    sh.fs.writeFile(store, text);
  });
  const none = () => ctx.err(bsd ? `crontab: no crontab for ${user}\n` : `no crontab for ${user}\n`);
  const usage = (msg: string) => {
    ctx.err(bsd ? `crontab: ${msg}\nusage: crontab [-u user] file\n       crontab [-u user] [ -e | -l | -r ]\n` : `crontab: usage error: ${msg}\n${USAGE}`);
    return 1;
  };

  let op: 'e' | 'l' | 'r' | null = null;
  let ask = false, dry = false;
  const files: string[] = [];
  for (const a of ctx.args) {
    if (/^-[elrin]+$/.test(a)) {
      for (const c of a.slice(1)) {
        if (c === 'i') ask = true;
        else if (c === 'n') dry = true;
        else if (op && op !== c) return usage('only one operation permitted');
        else op = c as 'e' | 'l' | 'r';
      }
    } else if (a === '-h') {
      ctx.err(USAGE);
      return 1;
    } else if (a.startsWith('-') && a !== '-') {
      const c = a[1];
      ctx.err(`crontab: ${bsd ? 'illegal option' : 'invalid option'} -- '${c}'\n`);
      return usage('unrecognized option');
    } else files.push(a);
  }
  if (op && files.length) return usage('no arguments permitted after this option');

  if (op === 'l') {
    const c = current();
    if (c === null) {
      none();
      return 1;
    }
    ctx.out(c);
    return 0;
  }
  if (op === 'r') {
    if (current() === null) {
      none();
      return 1;
    }
    if (ask) {
      const a = await sh.host.readLine(`crontab: really delete ${user}'s crontab? (y/n) `);
      if (!a || !/^y/i.test(a.trim())) return 0;
    }
    asRoot(() => sh.fs.remove(store));
    return 0;
  }
  if (op === 'e') {
    if (!sh.host.editor) {
      ctx.err('crontab: no editor in this terminal\n');
      return 1;
    }
    let text = current();
    if (text === null) {
      ctx.err(bsd ? `crontab: no crontab for ${user} - using an empty one\n` : `no crontab for ${user} - using an empty one\n`);
      text = bsd ? '' : CRON_TEMPLATE;
    }
    const tmp = `/tmp/crontab.${Math.random().toString(36).slice(2, 8)}/crontab`;
    let draft = text;
    for (;;) {
      const r = await sh.host.editor(tmp, draft, bsd ? 'vim' : 'nano');
      if (r === null || r === text) {
        ctx.err(bsd ? 'crontab: no changes made to crontab\n' : 'No modification made\n');
        return 0;
      }
      draft = r;
      ctx.err('crontab: installing new crontab\n');
      const e = cronError(r);
      if (!e && r && !r.endsWith('\n')) {
        ctx.err('new crontab file is missing newline before EOF, can\'t install.\n');
      } else if (!e) {
        save(r);
        return 0;
      } else ctx.err(`"${tmp}":${e[0]}: ${e[1]}\n${bsd ? 'crontab: ' : ''}errors in crontab file, can't install${bsd ? '' : '.'}\n`);
      const a = await sh.host.readLine('Do you want to retry the same edit? (y/n) ');
      if (!a || !/^y/i.test(a.trim())) {
        ctx.err(`crontab: edits left in ${tmp}\n`);
        return 0;
      }
    }
  }
  // crontab FILE: replace the table with the file; no file or "-": the standard input
  const f = files[0] ?? '-';
  let text: string;
  if (f === '-') text = await readInput(ctx);
  else {
    try {
      text = sh.fs.readFile(sh.abs(f));
    } catch {
      ctx.err(bsd ? `crontab: ${f}: No such file or directory\n` : `${f}: No such file or directory\n`);
      return 1;
    }
  }
  const e = cronError(text);
  if (e) {
    ctx.err(`"${f}":${e[0]}: ${e[1]}\n${bsd ? 'crontab: ' : ''}errors in crontab file, can't install${bsd ? '' : '.'}\n`);
    return 1;
  }
  if (text && !text.endsWith('\n')) {
    ctx.err('new crontab file is missing newline before EOF, can\'t install.\n');
    return 1;
  }
  if (dry) {
    ctx.out('The syntax of the crontab file was successfully checked.\n');
    return 0;
  }
  save(text);
  return 0;
} });
