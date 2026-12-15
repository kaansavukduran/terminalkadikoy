// Compare the simulator with real Windows output collected by collect.ps1.
// Usage: npx vite-node tests/win-parity/compare.ts tests/win-parity/golden.json [filter]
// tests/win-parity.test.ts runs the same check on every test run.
import { readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createFs, addSampleFiles, createShell } from '../../src/shell/setup';
import { PwshShell, PsExit, stripAnsi } from '../../src/pwsh/shell';

export function loadRuns(file: string) {
  return JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
}
let info: { computer: string; user: string; date?: string } = { computer: '', user: '' };

// older runs put a $PSStyle line before every 5.1 command: undo its shift
const PREFIX = "$PSStyle.OutputRendering='PlainText' 2>$null; ";
function unprefix(s: string) {
  if (!s.includes('+ ' + PREFIX)) return s;
  const n = PREFIX.length;
  return s
    .replace(/char:(\d+)/g, (_, c) => `char:${Math.max(1, +c - n)}`)
    .split('+ ' + PREFIX).join('+ ')
    .replace(/^\+ {2,}(?=~)/gm, (m) => '+ ' + ' '.repeat(Math.max(0, m.length - 2 - n)))
    .replace(/^\n/, '');
}

function norm(s: string, dir: string) {
  // older runs set $PSStyle, which 5.1 does not have: drop that error first
  const clean = stripAnsi(s).replace(/\r\n/g, '\n').replace(/The property 'OutputRendering' cannot be found[\s\S]*?PropertyNotFound\n ?\n?/g, '');
  // old runs: the removed 5.1 $PSStyle error left its blank line before the next error
  return unprefix(clean).replace(/^\n(?=\S+ : )/, '')
    .split(dir).join('C:\\Users\\kaan')
    // the runner image gets Windows updates: the build revision changes
    .replace(/(Microsoft Windows \[Version 10\.0\.\d+)\.\d+\]/g, '$1.x]')
    // per-user services carry a random suffix for each logon session
    .replace(/((?:Svc|Service|UserService)_)[0-9a-f]{4,6}\b/g, '$1xxxxx')
    // whoami prints the computer name in lower case
    .replace(new RegExp(info.computer + '(?=\\\\)', 'gi'), 'desktop-kadikoy')
    .replace(new RegExp(info.computer, 'gi'), 'DESKTOP-KADIKOY')
    .replace(new RegExp('\\b' + info.user + '\\b', 'gi'), 'kaan')
    .split('\n').map((l) => l.trimEnd()).join('\n')
    // 5.1 breaks a long "+ CategoryInfo" line after 118 characters; the place depends on the length of
    // the home path (C:\\tk\\18 on the runner), so compare the text without that break
    .replace(/^( {4}\+ (?:CategoryInfo|FullyQualifiedErrorId) .*)\n {3}(\S.*)$/gm, '$1$2')
    // robocopy: the clock of the run, and Speed lines that real robocopy prints only for a slow copy
    .replace(/^( {2}Started| {3}Ended) : .*$/gm, '$1 : Tuesday, December 15, 2026 7:33:00 AM')
    .replace(/^\d{4}\/\d{2}\/\d{2} \d{2}:\d{2}:\d{2} ERROR/gm, '2026/12/15 07:33:00 ERROR')
    .replace(/\n\n\n {3}Speed : .*\n {3}Speed : .*/g, '')
    .replace(/Serial Number is [0-9A-F]{4}-[0-9A-F]{4}/gi, 'Serial Number is 7A3E-1F2C')
    .replace(/Dir\(s\) +[\d,]+ bytes free/g, 'Dir(s)  N bytes free')
    // new items get the runner's clock: show every time as the fixed stamp
    .replace(/ +\d{1,2}:\d{2} (AM|PM)\b/g, ' 7:33 AM')
    .replace(/\n+$/, '');
}

/** real differences the simulator does not copy on purpose */
const KNOWN: [string, RegExp, string][] = [
  // 5.1 reads UTF-8 files without a BOM as ANSI (mojibake); the lessons use 7-style text
  ['5', /^Get-Content Documents\\notes\.txt/, 'utf8-no-bom'],
  // the runner has no local help files
  ['ps', /^(Get-Help|help)\b/, 'no-help-files'],
  // PS7 hashtable order is not fixed
  ['7', /^@\{/, 'hashtable-order'],
  // the runner is an admin with policy RemoteSigned; the simulator is a new home PC
  ['ps', /ExecutionPolicy|\.\\hi\.ps1/, 'runner-policy'],
  // the runner's PATH starts with its build tools
  ['5', /^\$env:Path/, 'runner-path'],
  // collect.ps1 passes arguments with .NET, which escapes " as \" for cmd.exe
  ['cmd', /"/, 'quote-escaping'],
  // the runner's PATH has Git's Unix tools (find, notepad) and many build tools
  ['cmd', /^(path|where notepad|set U|ipconfig)$|\bfind\b/, 'runner-tools'],
  // the runner's clock and network
  ['cmd', /^(date|time) \/t$|^ping\b/, 'runner-clock'],
  // dir /o:s keeps no fixed order for items of the same size
  ['cmd', /^dir \/o:s/, 'unstable-order'],
  // cmd /c treats %% differently from the console
  ['cmd', /%%/, 'cmd-c-percent'],
  // tree draws with ASCII when its output goes to a file; the simulator shows the console
  ['cmd', /^tree\b/, 'console-graphics'],
  // the runner's work folder has another time; it moves '..' when sorted
  ['cmd', /^dir \| sort$/, 'runner-clock'],
  // a nested cmd gets its arguments through .NET quoting
  ['cmd', /^cmd \/c/, 'quote-escaping'],
  // the runner is a server with its own services; these cases give the names for the simulator's list
  ['ps', /^Get-Service \| Select-Object -First 3$|^Get-Service AppIDSvc,/, 'runner-services'],
  // these cases are the data of src/pwsh/services.ts (tests/win-parity/gen-services.py)
  ['ps', /^Get-Service \| ForEach-Object \{|^'Afd',|^Get-Service \| Where-Object \{ \$null -eq \$_\.ServiceHandle/, 'service-data'],
  // the simulator leaves out the runner's third-party programs and server roles (Apache, IIS, Google Updater)
  ['ps', /^Get-Service \| Measure-Object|^Get-Service W\* |^Get-Service -DisplayName \*Update\*$|^Get-Service Dhcp \| ConvertTo-Json$/, 'runner-services'],
];

async function sim(flavor: '7' | '5' | 'cmd', cmd: string) {
  const spec = { os: 'windows' as const, user: 'kaan', ps: flavor };
  const fs = createFs(spec);
  addSampleFiles(fs, spec);
  // the same home folder and times as collect.ps1 makes on the runner
  const home = '/Users/kaan';
  for (const n of ['Contacts', 'Favorites', 'Links', 'OneDrive', 'Saved Games', 'Searches', 'AppData', 'NTUSER.DAT']) fs.remove(`${home}/${n}`, true);
  const stamp = new Date(2026, 11, 9, 7, 33, 0).getTime();
  const walk = (n: any) => {
    n.mtime = stamp;
    if (n.children) for (const c of n.children.values()) walk(c);
  };
  walk(fs.root);
  // new items get the runner's date (collect.ps1 saves it); the time of day is made the same in norm()
  const [y, mo, da] = (info.date ?? '2026-12-09').split('-').map(Number);
  const today = new Date(y, mo - 1, da, 7, 33, 0).getTime();
  fs.now = () => today;
  // cmd.exe with redirected output lays out dir /w for 80 columns
  const sh = createShell(spec, { readLine: async () => null, pager: async () => {}, clear: () => {}, cols: () => (flavor === 'cmd' ? 80 : 120), rows: () => 30 }, fs) as PwshShell;
  (sh as any).plainHome = true;
  let out = '';
  sh.write = (s) => (out += s);
  let rec: { out: string; err: string } | null = null;
  sh.onExec.push((r) => (rec = r));
  try {
    await sh.run(cmd);
  } catch (e) {
    if (!(e instanceof PsExit)) throw e;
  }
  // the runner saves stdout and stderr apart: compare in the same order
  return rec ? (rec as { out: string }).out + (rec as { err: string }).err : out;
}

export async function comparePs(data: any, filter?: string) {
  info = data.info;
  let same = 0;
  const diffs: string[] = [];
  const skipped: string[] = [];
  for (const r of data.results) {
    if (filter && !r.cmd.includes(filter)) continue;
    const known = KNOWN.find(([f, re]) => (f === r.shell || (f === 'ps' && r.shell !== 'cmd')) && re.test(r.cmd));
    if (known) {
      skipped.push(`${r.shell} ${r.cmd} (${known[2]})`);
      continue;
    }
    const real = norm((r.out ?? '') + (r.err ?? ''), r.dir);
    // -NonInteractive hides suggestions and mandatory-parameter prompts
    const mine = norm(await sim(r.shell, r.cmd), '\u0000')
      .replace(/\n*Suggestion \[3,General\][\s\S]*?\n\.\\\S+\n*/, '')
      .replace(/^\ncmdlet \S+ at command pipeline position 1\nSupply values for the following parameters:\n/, '');
    if (real === mine) same++;
    else diffs.push(`=== [${r.shell}] ${r.cmd}\n--- real\n${real}\n--- sim\n${mine}\n`);
  }
  return { same, diffs, skipped };
}

// run as a script (vite-node), not when a test imports it
if (!process.env.VITEST) {
  const [file, filter] = process.argv.slice(2);
  const data = loadRuns(file);
  comparePs(data, filter).then(({ same, diffs, skipped }) => {
    const out = process.env.DIFF_OUT ?? join(tmpdir(), 'win-diff.txt');
    writeFileSync(out, diffs.join('\n'));
    console.log(`info ${JSON.stringify(data.info)}\nsame ${same} differ ${diffs.length} known ${skipped.length}\ndiffs: ${out}`);
  });
}
