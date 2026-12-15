import { def, Ctx, registry } from '../shell';
import { gnu, strftime, parseOpts, errText, q } from '../util';
import { MANPAGES } from '../manpages';
import { simOsOf, unsimLine, unsimulated } from '../unsim';

const B = (name: string, fn: (ctx: Ctx) => number | Promise<number>) => def(name, { fn, builtin: true });

// ---------------------------------------------------------------- identity
def('whoami', (ctx) => {
  ctx.out((ctx.sh.root ? 'root' : ctx.sh.opt.user) + '\n');
  return 0;
});

def('id', (ctx) => {
  const u = ctx.sh.root ? 'root' : ctx.sh.opt.user;
  const env = ctx.sh.opt.env;
  if (env === 'alpine') {
    ctx.out('uid=0(root) gid=0(root) groups=0(root),1(bin),2(daemon),3(sys),4(adm),6(disk),10(wheel),11(floppy),20(dialout),26(tape),27(video)\n');
    return 0;
  }
  if (env === 'openbsd') {
    ctx.out(ctx.sh.root ? 'uid=0(root) gid=0(wheel) groups=0(wheel), 2(kmem), 3(sys), 4(tty), 5(operator), 20(staff), 31(guest)\n' : `uid=1000(${u}) gid=1000(${u}) groups=1000(${u}), 0(wheel)\n`);
    return 0;
  }
  if (env === 'freebsd') {
    ctx.out(ctx.sh.root ? 'uid=0(root) gid=0(wheel) groups=0(wheel),5(operator)\n' : `uid=1001(${u}) gid=1001(${u}) groups=1001(${u}),0(wheel)\n`);
    return 0;
  }
  if ((env === 'arch' || env === 'fedora') && !ctx.sh.root) {
    ctx.out(`uid=1000(${u}) gid=1000(${u}) groups=1000(${u}),10(wheel)\n`);
    return 0;
  }
  if (ctx.sh.root) ctx.out(gnu(ctx) ? 'uid=0(root) gid=0(root) groups=0(root)\n' : 'uid=0(root) gid=0(wheel) groups=0(wheel),1(daemon),2(kmem),3(sys),4(tty),5(operator),8(procview),9(procmod),12(everyone),20(staff),29(certusers),61(localaccounts),80(admin)\n');
  else if (gnu(ctx)) ctx.out(`uid=1000(${u}) gid=1000(${u}) groups=1000(${u}),4(adm),24(cdrom),27(sudo),30(dip),46(plugdev),100(users),114(lpadmin)\n`);
  else ctx.out(`uid=501(${u}) gid=20(staff) groups=20(staff),12(everyone),61(localaccounts),79(_appserverusr),80(admin),81(_appserveradm),98(_lpadmin),701(com.apple.sharepoint.group.1),33(_appstore),100(_lpoperator),204(_developer),250(_analyticsusers),395(com.apple.access_ftp),398(com.apple.access_screensharing),399(com.apple.access_ssh),400(com.apple.access_remote_ae)\n`);
  return 0;
});

def('groups', (ctx) => {
  const u = ctx.sh.opt.user;
  const env = ctx.sh.opt.env;
  if (ctx.sh.root && (env === 'openbsd' || env === 'freebsd')) {
    ctx.out(env === 'openbsd' ? 'wheel kmem sys tty operator staff guest\n' : 'wheel operator\n');
    return 0;
  }
  if (env === 'alpine') {
    ctx.out('root bin daemon sys adm disk wheel floppy dialout tape video\n');
    return 0;
  }
  if (env === 'freebsd' || env === 'arch' || env === 'fedora' || env === 'openbsd') {
    ctx.out(`${u} wheel\n`);
    return 0;
  }
  ctx.out(gnu(ctx) ? `${u} adm cdrom sudo dip plugdev users lpadmin\n` : 'staff everyone localaccounts _appserverusr admin _appserveradm _lpadmin _appstore _lpoperator _developer _analyticsusers com.apple.access_ftp com.apple.access_screensharing com.apple.access_ssh com.apple.access_remote_ae\n');
  return 0;
});

def('hostname', (ctx) => {
  const env = ctx.sh.opt.env;
  ctx.out((env === 'openbsd' ? 'openbsd.my.domain' : ctx.sh.opt.host + (gnu(ctx) || env === 'freebsd' ? '' : '.local')) + '\n');
  return 0;
});

def('uname', (ctx) => {
  // several fields (uname -sr): each one in the order s n r v m p o, joined by spaces
  const flags = ctx.args.join('').replace(/-/g, '');
  if (flags.length > 1 && !flags.includes('a')) {
    const parts: string[] = [];
    for (const f of 'snrvmpo') if (flags.includes(f)) unameOne({ ...ctx, args: ['-' + f], out: (x: string) => void parts.push(x.replace(/\n$/, '')) });
    ctx.out(parts.join(' ') + '\n');
    return 0;
  }
  return unameOne(ctx);
});

function unameOne(ctx: Ctx): number {
  const a = ctx.args.join('');
  const env = ctx.sh.opt.env;
  if (env === 'gitbash') {
    // MSYS2 runtime of Git for Windows (Cygwin 3.6.12)
    const sys = 'MINGW64_NT-10.0-26100';
    if (a.includes('a')) ctx.out(`${sys} ${ctx.sh.opt.host} 3.6.12-2f7a3a50.x86_64 2026-10-28 14:02 UTC x86_64 Msys\n`);
    else if (a.includes('r')) ctx.out('3.6.12-2f7a3a50.x86_64\n');
    else if (a.includes('o')) ctx.out('Msys\n');
    else if (a.includes('m')) ctx.out('x86_64\n');
    else if (a.includes('n')) ctx.out(ctx.sh.opt.host + '\n');
    else ctx.out(sys + '\n');
    return 0;
  }
  if (env === 'openbsd') {
    if (a.includes('a')) ctx.out(`OpenBSD openbsd.my.domain 8.0 GENERIC.MP#41 amd64\n`);
    else if (a.includes('r')) ctx.out('8.0\n');
    else if (a.includes('v')) ctx.out('GENERIC.MP#41\n');
    else if (a.includes('m') || a.includes('p')) ctx.out('amd64\n');
    else if (a.includes('n')) ctx.out('openbsd.my.domain\n');
    else ctx.out('OpenBSD\n');
    return 0;
  }
  if (env === 'alpine') {
    // a container has no kernel of its own: uname shows the kernel of the host (Ubuntu here)
    if (a.includes('a')) ctx.out(`Linux ${ctx.sh.opt.host} 6.8.0-88-generic #89-Ubuntu SMP PREEMPT_DYNAMIC Sat Oct 11 01:02:46 UTC 2025 x86_64 Linux\n`);
    else if (a.includes('r')) ctx.out('6.8.0-88-generic\n');
    else if (a.includes('m')) ctx.out('x86_64\n');
    else if (a.includes('n')) ctx.out(ctx.sh.opt.host + '\n');
    else ctx.out('Linux\n');
    return 0;
  }
  if (env === 'freebsd') {
    const r = '15.1-RELEASE';
    if (a.includes('a')) ctx.out(`FreeBSD ${ctx.sh.opt.host} ${r} FreeBSD ${r} releng/15.1-n281024-1c3fc2e5e1d4 GENERIC amd64\n`);
    else if (a.includes('r')) ctx.out(r + '\n');
    else if (a.includes('m') || a.includes('p')) ctx.out('amd64\n');
    else if (a.includes('n')) ctx.out(ctx.sh.opt.host + '\n');
    else ctx.out('FreeBSD\n');
    return 0;
  }
  if (env === 'wsl' || env === 'arch' || env === 'fedora') {
    // Fedora 45 ships kernel 7.2; the Arch kernel moves every week (a recent value, not exact)
    const k = env === 'wsl' ? '6.18.54.1-microsoft-standard-WSL2' : env === 'fedora' ? '7.2.15-300.fc45.x86_64' : '7.1.3-arch2-2';
    const build = env === 'wsl' ? '#1 SMP PREEMPT_DYNAMIC Tue Sep 30 18:04:12 UTC 2026 x86_64 x86_64 x86_64' : env === 'fedora' ? '#1 SMP PREEMPT_DYNAMIC Mon Nov  2 16:20:31 UTC 2026 x86_64' : '#1 SMP PREEMPT_DYNAMIC Thu, 26 Nov 2026 19:41:08 +0000 x86_64';
    if (a.includes('a')) ctx.out(`Linux ${ctx.sh.opt.host} ${k} ${build} GNU/Linux\n`);
    else if (a.includes('r')) ctx.out(k + '\n');
    else if (a.includes('o')) ctx.out('GNU/Linux\n');
    else if (a.includes('m')) ctx.out('x86_64\n');
    else if (a.includes('n')) ctx.out(ctx.sh.opt.host + '\n');
    else ctx.out('Linux\n');
    return 0;
  }
  if (gnu(ctx)) {
    if (a.includes('a')) ctx.out(`Linux ${ctx.sh.opt.host} 6.8.0-88-generic #89-Ubuntu SMP PREEMPT_DYNAMIC Sat Oct 11 01:02:46 UTC 2025 x86_64 x86_64 x86_64 GNU/Linux\n`);
    else if (a.includes('r')) ctx.out('6.8.0-88-generic\n');
    else if (a.includes('m')) ctx.out('x86_64\n');
    else if (a.includes('n')) ctx.out(ctx.sh.opt.host + '\n');
    else ctx.out('Linux\n');
  } else {
    if (a.includes('a')) ctx.out(`Darwin ${ctx.sh.opt.host}.local 25.1.0 Darwin Kernel Version 25.1.0: Mon Oct 20 19:32:56 PDT 2025; root:xnu-12377.41.6~2/RELEASE_ARM64_T8132 arm64\n`);
    else if (a.includes('r')) ctx.out('25.1.0\n');
    else if (a.includes('m')) ctx.out('arm64\n');
    else if (a.includes('n')) ctx.out(ctx.sh.opt.host + '.local\n');
    else ctx.out('Darwin\n');
  }
  return 0;
}

def('sw_vers', { fn: (ctx) => {
  ctx.out('ProductName:\t\tmacOS\nProductVersion:\t\t26.1\nBuildVersion:\t\t25B78\n');
  return 0;
}, only: 'bsd', dir: '/usr/bin' });

// ---------------------------------------------------------------- time
def('date', (ctx) => {
  const d = new Date();
  const fmt = ctx.args.find((a) => a.startsWith('+'));
  if (fmt) ctx.out(strftime(fmt.slice(1), d) + '\n');
  else if (ctx.args.includes('-u')) {
    const u = new Date(d.getTime() + d.getTimezoneOffset() * 60000);
    ctx.out(strftime(gnu(ctx) ? '%a %b %e %r UTC %Y' : '%a %b %e %T UTC %Y', u) + '\n');
  } else ctx.out(strftime(gnu(ctx) ? '%a %b %e %r %Z %Y' : '%a %b %e %T %Z %Y', d) + '\n');
  return 0;
});

def('cal', (ctx) => {
  const now = new Date();
  const nums = ctx.args.filter((a) => /^\d+$/.test(a)).map(Number);
  const month = nums.length === 2 ? nums[0] - 1 : now.getMonth();
  const year = nums.length === 2 ? nums[1] : nums.length === 1 ? nums[0] : now.getFullYear();
  const MONL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const title = `${MONL[month]} ${year}`;
  let out = ' '.repeat(Math.floor((20 - title.length) / 2)) + title + '\n';
  out = out.replace(/\n$/, ' '.repeat(Math.max(0, 22 - out.length)) + '\n');
  out += 'Su Mo Tu We Th Fr Sa  \n';
  const first = new Date(year, month, 1).getDay();
  const days = new Date(year, month + 1, 0).getDate();
  let line = '   '.repeat(first);
  for (let d = 1; d <= days; d++) {
    const isToday = ctx.isTTY && d === now.getDate() && month === now.getMonth() && year === now.getFullYear();
    const cell = String(d).padStart(2);
    line += (isToday ? `\x1b[7m${cell}\x1b[27m` : cell) + ' ';
    if ((first + d) % 7 === 0) {
      out += line + ' \n';
      line = '';
    }
  }
  if (line) out += line.padEnd(21) + ' \n';
  ctx.out(out + '\n');
  return 0;
});

def('uptime', (ctx) => {
  const now = new Date();
  const up = Math.floor((Date.now() - ctx.sh.startTime) / 60000) + 134;
  const hm = `${Math.floor(up / 60)}:${String(up % 60).padStart(2, '0')}`;
  if (gnu(ctx)) ctx.out(` ${strftime('%T', now)} up  ${hm},  1 user,  load average: 0.52, 0.48, 0.41\n`);
  else ctx.out(`${strftime('%H:%M', now)}  up  ${hm}, 2 users, load averages: 1.52 1.48 1.41\n`);
  return 0;
});

B('sleep', async (ctx) => {
  const n = parseFloat(ctx.args[0]);
  if (Number.isNaN(n)) {
    ctx.err(gnu(ctx) ? (ctx.args[0] === undefined ? "sleep: missing operand\nTry 'sleep --help' for more information.\n" : `sleep: invalid time interval ${q(ctx.args[0])}\nTry 'sleep --help' for more information.\n`) : 'usage: sleep number[unit] [...]\n');
    return 1;
  }
  await ctx.sh.sleep(n * 1000);
  return 0;
});
registry.get('sleep')!.builtin = false;
registry.get('sleep')!.dir = '/usr/bin';

// ---------------------------------------------------------------- environment
const env = (ctx: Ctx) => {
  const { sh } = ctx;
  if (ctx.args.length && ctx.name === 'printenv') {
    let code = 0;
    for (const k of ctx.args) {
      const v = sh.exported.has(k) ? sh.vars.get(k) : undefined;
      if (v === undefined) code = 1;
      else ctx.out(v + '\n');
    }
    return code;
  }
  for (const k of sh.exported) {
    const v = k === 'PWD' ? sh.cwd : sh.vars.get(k);
    if (v !== undefined) ctx.out(`${k}=${v}\n`);
  }
  return 0;
};
def('env', env);
def('printenv', env);

def('clear', (ctx) => {
  ctx.sh.host.clear();
  return 0;
});

// ---------------------------------------------------------------- processes
def('ps', (ctx) => {
  const { sh } = ctx;
  const full = ctx.args.some((a) => /a|e|x/.test(a));
  if (gnu(ctx)) {
    let out = '    PID TTY          TIME CMD\n';
    out += `${String(sh.pid).padStart(7)} pts/0    00:00:00 ${sh.name}\n`;
    if (full) out = '    PID TTY      STAT   TIME COMMAND\n' + `${String(sh.pid).padStart(7)} pts/0    Ss     0:00 ${sh.name}\n`;
    if (ctx.args.some((a) => /^-?aux$/.test(a) || a === '-ef')) {
      // ps aux: every process, with its user and use of CPU and memory
      const u = sh.opt.user.slice(0, 8);
      const ef = ctx.args.includes('-ef');
      sh.updateJobs();
      const procs: [string, number, string, string][] = [
        ['root', 1, '?', '/sbin/init splash'],
        ['root', 812, '?', '/usr/sbin/cron -f'],
        [u, 1023, '?', '/usr/bin/gnome-shell'],
        [u, 1544, '?', '/usr/libexec/gnome-terminal-server'],
        [u, sh.pid, 'pts/0', sh.name],
        ...sh.jobs.filter((j) => j.state === 'Running' || j.state === 'Stopped').map((j) => [u, j.pid, 'pts/0', j.cmd] as [string, number, string, string]),
        [u, sh.pid + 41, 'pts/0', `ps ${ctx.args.join(' ')}`],
      ];
      ctx.out(
        ef
          ? 'UID          PID    PPID  C STIME TTY          TIME CMD\n' + procs.map(([us, pid, tty, cmd]) => `${us.padEnd(8)} ${String(pid).padStart(7)} ${String(pid === 1 ? 0 : pid === sh.pid ? 1544 : pid > sh.pid ? sh.pid : 1).padStart(7)}  0 08:12 ${tty.padEnd(8)} 00:00:00 ${cmd}`).join('\n') + '\n'
          : 'USER         PID %CPU %MEM    VSZ   RSS TTY      STAT START   TIME COMMAND\n' + procs.map(([us, pid, tty, cmd]) => `${us.padEnd(8)} ${String(pid).padStart(7)}  ${cmd.includes('gnome-shell') ? '1.3  2.4 5432112 398204' : '0.0  0.0  11240  5120'} ${tty.padEnd(8)} ${pid === sh.pid + 41 ? 'R+  ' : tty === '?' ? 'Ss  ' : sh.jobs.find((j) => j.pid === pid)?.state === 'Stopped' ? 'T   ' : 'S   '} 08:12   0:00 ${cmd}`).join('\n') + '\n',
      );
      return 0;
    }
    sh.updateJobs();
    for (const j of sh.jobs.filter((x) => x.state === 'Running' || x.state === 'Stopped')) {
      const name = j.cmd.split(' ')[0];
      out += full ? `${String(j.pid).padStart(7)} pts/0    ${j.state === 'Stopped' ? 'T ' : 'S '}     0:00 ${j.cmd}\n` : `${String(j.pid).padStart(7)} pts/0    00:00:00 ${name}\n`;
    }
    out += full ? `${String(sh.pid + 41).padStart(7)} pts/0    R+     0:00 ps ${ctx.args.join(' ')}\n` : `${String(sh.pid + 41).padStart(7)} pts/0    00:00:00 ps\n`;
    ctx.out(out);
  } else {
    ctx.out(`  PID TTY           TIME CMD\n${String(sh.pid).padStart(5)} ttys000    0:00.04 -zsh\n`);
  }
  return 0;
});

const SIGNALS = ['HUP', 'INT', 'QUIT', 'ILL', 'TRAP', 'ABRT', 'BUS', 'FPE', 'KILL', 'USR1', 'SEGV', 'USR2', 'PIPE', 'ALRM', 'TERM', 'STKFLT', 'CHLD', 'CONT', 'STOP', 'TSTP', 'TTIN', 'TTOU', 'URG', 'XCPU', 'XFSZ', 'VTALRM', 'PROF', 'WINCH', 'IO', 'PWR', 'SYS'];
B('kill', (ctx) => {
  if (ctx.args[0] === '-l' || ctx.args[0] === '-L') {
    if (ctx.sh.name === 'zsh' || !gnu(ctx)) {
      ctx.out(SIGNALS.filter((x) => !['STKFLT', 'PWR'].includes(x)).join(' ') + '\n');
      return 0;
    }
    // bash: five per row, then the real-time signals
    const all: [number, string][] = SIGNALS.map((x, i) => [i + 1, 'SIG' + x]);
    for (let n = 34; n <= 64; n++) all.push([n, n <= 49 ? (n === 34 ? 'SIGRTMIN' : `SIGRTMIN+${n - 34}`) : n === 64 ? 'SIGRTMAX' : `SIGRTMAX-${64 - n}`]);
    let out = '';
    all.forEach(([n, name], i) => {
      out += `${String(n).padStart(2)}) ${name}`;
      out += (i + 1) % 5 === 0 || i === all.length - 1 ? '\n' : '\t';
    });
    ctx.out(out);
    return 0;
  }
  const ids = ctx.args.filter((a) => !a.startsWith('-'));
  if (!ids.length) {
    ctx.err(ctx.sh.name === 'zsh' ? 'kill: not enough arguments\n' : 'kill: usage: kill [-s sigspec | -n signum | -sigspec] pid | jobspec ... or kill -l [sigspec]\n');
    return ctx.sh.name === 'zsh' ? 1 : 2;
  }
  for (const id of ids) {
    if (Number(id) === ctx.sh.pid) continue;
    // a job (%1) or the pid of a job: it ends, and the shell reports it before the next prompt
    const job = ctx.sh.findJob(id);
    if (job) {
      job.state = 'Terminated';
      continue;
    }
    if (id.startsWith('%')) {
      ctx.err(ctx.sh.name === 'zsh' ? `kill: ${id}: no such job\n` : `${ctx.sh.name}: kill: ${id}: no such job\n`);
      return 1;
    }
    ctx.err(ctx.sh.name === 'zsh' ? `kill: kill ${id} failed: no such process\n` : `${ctx.sh.name}: kill: (${id}) - No such process\n`);
    return 1;
  }
  return 0;
});

def('free', { fn: (ctx) => {
  if (ctx.args.includes('-h'))
    ctx.out('               total        used        free      shared  buff/cache   available\nMem:            15Gi       3.9Gi       8.4Gi       337Mi       3.3Gi        11Gi\nSwap:          4.0Gi          0B       4.0Gi\n');
  else ctx.out('               total        used        free      shared  buff/cache   available\nMem:        16316328     4123456     8765432      345678     3456789    11876543\nSwap:        4194300           0     4194300\n');
  return 0;
}, only: 'gnu', dir: '/usr/bin' });

// top (procps-ng): one screen; q leaves it. -b -n 1 prints the screen once (batch mode)
def('top', { fn: async (ctx) => {
  const { sh } = ctx;
  const now = new Date();
  const up = Math.floor((Date.now() - sh.startTime) / 60000) + 134;
  sh.updateJobs();
  const u = sh.opt.user;
  const rows: [number, string, string, string, string, string][] = [
    [1, 'root', '0.0', '0.1', '0:02.91', 'systemd'],
    [812, 'root', '0.0', '0.0', '0:00.04', 'cron'],
    [1023, u, '1.3', '2.4', '0:41.20', 'gnome-shell'],
    [1544, u, '0.7', '0.3', '0:03.11', 'gnome-terminal-'],
    [sh.pid, u, '0.0', '0.0', '0:00.05', sh.name],
    ...sh.jobs.filter((j) => j.state === 'Running' || j.state === 'Stopped').map((j) => [j.pid, u, '0.0', '0.0', '0:00.00', j.cmd.split(' ')[0]] as [number, string, string, string, string, string]),
    [sh.pid + 41, u, '0.3', '0.0', '0:00.01', 'top'],
  ];
  rows.sort((a, b) => +b[2] - +a[2] || a[0] - b[0]);
  const text =
    `top - ${strftime('%T', now)} up ${Math.floor(up / 60)}:${String(up % 60).padStart(2, '0')},  1 user,  load average: 0.52, 0.48, 0.41\n` +
    `Tasks: ${210 + rows.length} total,   1 running, ${209 + rows.length} sleeping,   0 stopped,   0 zombie\n` +
    '%Cpu(s):  2.1 us,  0.8 sy,  0.0 ni, 96.9 id,  0.1 wa,  0.0 hi,  0.1 si,  0.0 st\n' +
    'MiB Mem :  15933.9 total,   8560.0 free,   4026.8 used,   3375.8 buff/cache\n' +
    'MiB Swap:   4096.0 total,   4096.0 free,      0.0 used.  11597.4 avail Mem\n\n' +
    '    PID USER      PR  NI    VIRT    RES    SHR S  %CPU  %MEM     TIME+ COMMAND\n' +
    rows.map(([pid, user, cpu, mem, time, cmd]) => `${String(pid).padStart(7)} ${user.padEnd(8).slice(0, 8)}  20   0  ${cmd === 'gnome-shell' ? '5432112' : '  11240'} ${cmd === 'gnome-shell' ? '398204' : '  5120'}   3584 ${cmd === 'top' ? 'R' : 'S'}  ${cpu.padStart(4)}  ${mem.padStart(4)}  ${time.padStart(8)} ${cmd}`).join('\n') + '\n';
  if (ctx.args.includes('-b') || !ctx.isTTY) {
    ctx.out(text);
    return 0;
  }
  await sh.host.pager(text, 'top');
  return 0;
}, only: 'gnu', dir: '/usr/bin' });

// ---------------------------------------------------------------- network (simulated)
def('ping', async (ctx) => {
  const { sh } = ctx;
  const o = parseOpts(ctx.args, ['c', 'i', 'W', 't'], 'cqinW');
  const host = o.rest[0];
  if (!host) {
    ctx.err(gnu(ctx) ? 'ping: usage error: Destination address required\n' : 'usage: ping [-AaDdfnoQqRrv] [-c count] [-G sweepmaxsize]\n            [-g sweepminsize] [-h sweepincrsize] [-i wait]\n            [-l preload] [-M mask | time] [-m ttl] [-p pattern]\n            [-S src_addr] [-s packetsize] [-t timeout][-W waittime]\n            [-z tos] host\n');
    return gnu(ctx) ? 1 : 64;
  }
  const known: Record<string, string> = { 'example.com': '93.184.215.14', 'google.com': '142.250.187.206', 'github.com': '140.82.121.4', localhost: '127.0.0.1', '127.0.0.1': '127.0.0.1', '1.1.1.1': '1.1.1.1', '8.8.8.8': '8.8.8.8', 'site.example': '192.0.2.10' };
  const ip = known[host] ?? (/^\d+\.\d+\.\d+\.\d+$/.test(host) ? host : null);
  if (!ip) {
    ctx.err(gnu(ctx) ? `ping: ${host}: Name or service not known\n` : `ping: cannot resolve ${host}: Unknown host\n`);
    return gnu(ctx) ? 2 : 68;
  }
  const count = o.vals.has('c') ? Number(o.vals.get('c')) : Infinity;
  const base = ip === '127.0.0.1' ? 0.04 : 12 + Math.random() * 20;
  ctx.out(gnu(ctx) ? `PING ${host} (${ip}) 56(84) bytes of data.\n` : `PING ${host} (${ip}): 56 data bytes\n`);
  const times: number[] = [];
  let sent = 0;
  const start = Date.now();
  try {
    while (sent < count) {
      const t = +(base + Math.random() * 3).toFixed(ip === '127.0.0.1' ? 3 : 1);
      times.push(t);
      sent++;
      const ttl = ip === '127.0.0.1' ? 64 : 56;
      ctx.out(gnu(ctx) ? `64 bytes from ${host === ip ? ip : `${host} (${ip})`}: icmp_seq=${sent} ttl=${ttl} time=${t} ms\n` : `64 bytes from ${ip}: icmp_seq=${sent - 1} ttl=${ttl} time=${t.toFixed(3)} ms\n`);
      if (sent < count) await sh.sleep(1000);
    }
  } catch {
    sh.interrupted = false;
  }
  const min = Math.min(...times);
  const max = Math.max(...times);
  const avg = times.reduce((a, b) => a + b, 0) / times.length;
  const mdev = Math.sqrt(times.reduce((a, b) => a + (b - avg) ** 2, 0) / times.length);
  if (gnu(ctx)) ctx.out(`\n--- ${host} ping statistics ---\n${sent} packets transmitted, ${sent} received, 0% packet loss, time ${Date.now() - start}ms\nrtt min/avg/max/mdev = ${min.toFixed(3)}/${avg.toFixed(3)}/${max.toFixed(3)}/${mdev.toFixed(3)} ms\n`);
  else ctx.out(`\n--- ${host} ping statistics ---\n${sent} packets transmitted, ${sent} packets received, 0.0% packet loss\nround-trip min/avg/max/stddev = ${min.toFixed(3)}/${avg.toFixed(3)}/${max.toFixed(3)}/${mdev.toFixed(3)} ms\n`);
  return 0;
});

// ---------------------------------------------------------------- man
def('man', async (ctx) => {
  const { sh } = ctx;
  const args = ctx.args.filter((a) => !/^\d$/.test(a));
  if (args[0] === '-k' || ctx.name === 'apropos') {
    const kw = (args[0] === '-k' ? args[1] : args[0]) ?? '';
    if (!kw) {
      ctx.err(gnu(ctx) ? 'apropos what?\n' : 'usage: apropos [-afk] [-C file] [-M path] [-m path] [-O outkey] [-S arch]\n\t       [-s section] expression ...\n');
      return 1;
    }
    // only the pages of programs this system has (pbcopy is not on Linux)
    const hits = Object.entries(MANPAGES).filter(([n, p]) => hasPage(sh, n) && (n.includes(kw) || p.desc.toLowerCase().includes(kw.toLowerCase())));
    if (!hits.length) {
      ctx.out(`${kw}: nothing appropriate.\n`);
      return gnu(ctx) ? 16 : 1;
    }
    // man-db: the name and section fill 20 columns, then " - "
    for (const [n, p] of hits.sort()) ctx.out(gnu(ctx) ? `${`${n} (${p.section ?? 1})`.padEnd(20)} - ${p.desc}\n` : `${n} (${p.section ?? 1})${' '.repeat(Math.max(1, 15 - n.length))}- ${p.desc}\n`);
    return 0;
  }
  if (!args.length) {
    ctx.err(gnu(ctx) ? 'What manual page do you want?\nFor example, try \'man man\'.\n' : 'usage: man [-adho] [-t | -w] [-M manpath] [-P pager] [-S mansect]\n\t   [-m arch[:machine]] [-p [eprtv]] [mansect] page ...\n');
    return 1;
  }
  const name = args[0];
  const page = MANPAGES[name];
  if (!hasPage(sh, name)) {
    ctx.err(`No manual entry for ${name}\n`);
    return gnu(ctx) ? 16 : 1;
  }
  const text = renderMan(name, page, sh.host.cols(), gnu(ctx));
  if (!ctx.isTTY) ctx.out(text);
  else await sh.host.pager(text, `Manual page ${name}(${page.section ?? 1})`);
  return 0;
});
def('apropos', (ctx) => registry.get('man')!.fn({ ...ctx, name: 'apropos' }));
const BUILTIN_PAGES = { bash: 1, zsh: 1 };
/** a manual page shows only for a program this system has */
function hasPage(sh: Ctx['sh'], name: string) {
  if (!MANPAGES[name]) return false;
  const d = registry.get(name);
  const isGnu = sh.opt.flavor === 'gnu';
  const installed = !!d && (d.builtin ? !isGnu : !!sh.which(name));
  return installed || name === 'man' || name in BUILTIN_PAGES;
}

function renderMan(name: string, p: (typeof MANPAGES)[string], cols: number, isGnu: boolean): string {
  const w = Math.min(cols, 100);
  const sec = p.section ?? 1;
  const head = `${name.toUpperCase()}(${sec})`;
  const mid = isGnu ? (sec === 1 ? 'User Commands' : 'Miscellaneous') : 'General Commands Manual';
  const gap = Math.max(1, w - head.length * 2 - mid.length);
  const top = head + ' '.repeat(Math.floor(gap / 2)) + mid + ' '.repeat(Math.ceil(gap / 2)) + head;
  const B = (s: string) => `\x1b[1m${s}\x1b[22m`;
  const U = (s: string) => `\x1b[4m${s}\x1b[24m`;
  const wrap = (s: string, indent: number) => {
    const words = s.split(/\s+/);
    const lines: string[] = [];
    let cur = '';
    for (const word of words) {
      if ((cur + ' ' + word).trim().length > w - indent - 2) {
        lines.push(cur);
        cur = word;
      } else cur = (cur + ' ' + word).trim();
    }
    if (cur) lines.push(cur);
    return lines.map((l) => ' '.repeat(indent) + l).join('\n');
  };
  let out = top + '\n\n';
  out += B('NAME') + '\n' + wrap(`${name} - ${p.desc}`, 7) + '\n\n';
  out += B('SYNOPSIS') + '\n' + p.synopsis.map((s) => '       ' + s.replace(/^(\S+)/, (m) => B(m)).replace(/\[([A-Z]+)\]/g, (_m, x) => `[${U(x)}]`)).join('\n') + '\n\n';
  out += B('DESCRIPTION') + '\n' + p.body.map((b) => wrap(b, 7)).join('\n\n') + '\n\n';
  if (p.options?.length) {
    for (const [o, d] of p.options) out += '       ' + B(o) + '\n' + wrap(d, 14) + '\n\n';
  }
  if (p.examples?.length) {
    out += B('EXAMPLES') + '\n' + p.examples.map(([c, d]) => `       ${c}\n${wrap(d, 14)}`).join('\n\n') + '\n\n';
  }
  if (p.seeAlso?.length) out += B('SEE ALSO') + '\n' + wrap(p.seeAlso.map((s) => `${s}(1)`).join(', '), 7) + '\n\n';
  const foot = isGnu ? 'Terminal Kadıköy' : 'macOS';
  out += foot + ' '.repeat(Math.max(1, w - foot.length - head.length)) + head + '\n';
  return out;
}

// ---------------------------------------------------------------- sudo
def('sudo', async (ctx) => {
  const { sh } = ctx;
  let args = [...ctx.args];
  if (args[0] === '-k') {
    sh.sudoUntil = 0;
    return 0;
  }
  if (args[0] === '-i' || args[0] === '-s' || args[0] === 'su') {
    ctx.err('sudo: interactive root shells are disabled in this simulator. Run one command at a time: sudo <command>\n');
    return 1;
  }
  if (!args.length) {
    ctx.err('usage: sudo -h | -K | -k | -V\nusage: sudo -v [-ABkNnS] [-g group] [-h host] [-p prompt] [-u user]\nusage: sudo -l [-ABkNnS] [-g group] [-h host] [-p prompt] [-U user]\n            [-u user] [command [arg ...]]\nusage: sudo [-ABbEHkNnPS] [-r role] [-t type] [-C num] [-D directory]\n            [-g group] [-h host] [-p prompt] [-R directory] [-T timeout]\n            [-u user] [VAR=value] [-i | -s] [command [arg ...]]\nusage: sudo -e [-ABkNnS] [-r role] [-t type] [-C num] [-D directory]\n            [-g group] [-h host] [-p prompt] [-R directory] [-T timeout]\n            [-u user] file ...\n');
    return 1;
  }
  if (Date.now() > sh.sudoUntil && !sh.root) {
    // sudo's default lecture=once (Ubuntu does not show it to the first user)
    if ((sh.opt.env === 'arch' || sh.opt.env === 'fedora') && !sh.lectured) {
      sh.lectured = true;
      ctx.err('\nWe trust you have received the usual lecture from the local System\nAdministrator. It usually boils down to these three things:\n\n    #1) Respect the privacy of others.\n    #2) Think before you type.\n    #3) With great power comes great responsibility.\n\n');
    }
    let ok = false;
    for (let i = 0; i < 3; i++) {
      const pw = await sh.host.readLine(gnu(ctx) ? `[sudo] password for ${sh.opt.user}: ` : 'Password:', true);
      ctx.out('\n');
      if (pw === null) {
        ctx.err(gnu(ctx) ? 'sudo: a password is required\n' : '');
        return 1;
      }
      if (pw.length > 0) {
        ok = true;
        break;
      }
      if (i < 2) ctx.err('Sorry, try again.\n');
    }
    if (!ok) {
      ctx.err('sudo: 3 incorrect password attempts\n');
      return 1;
    }
    sh.sudoUntil = Date.now() + 15 * 60 * 1000;
  }
  const wasRoot = sh.root;
  sh.root = true;
  sh.fs.asRoot = true;
  try {
    if (args[0] === 'cd' || registry.get(args[0])?.builtin) {
      ctx.err(`sudo: ${args[0]}: command not found\n`);
      return 1;
    }
    const r = sh.resolveCommand(args[0]);
    if (!r) {
      ctx.err(unsimulated(simOsOf(sh.opt), args[0]) ? `sudo: ${unsimLine(args[0])}` : `sudo: ${args[0]}: command not found\n`);
      return 1;
    }
    args = [args[0], ...args.slice(1)];
    return await sh.invoke(args, { stdin: ctx.stdin, out: ctx.out, err: ctx.err, isTTY: ctx.isTTY, inTTY: ctx.inTTY });
  } finally {
    sh.root = wasRoot;
    sh.fs.asRoot = wasRoot;
  }
});

// ---------------------------------------------------------------- packages
/** package versions; the Arch and Fedora ones are close to the 2026 repositories, not exact */
export const PACKAGES: Record<string, { apt: string; brew: string; size: string; arch: string; fedora: string; kib: number; desc: { arch: string; fedora: string } }> = {
  tree: { apt: '2.1.1-2ubuntu3', brew: '2.2.1', size: '47.1 kB', arch: '2.2.1-1', fedora: '2.2.1-2.fc45', kib: 110.6, desc: { arch: 'A directory listing program displaying a depth indented list of files', fedora: 'File system tree viewer' } },
  cowsay: { apt: '3.03+dfsg2-8', brew: '3.8.4', size: '18.6 kB', arch: '3.8.4-1', fedora: '3.8.4-3.fc45', kib: 41.2, desc: { arch: 'Configurable talking cow (and a few other creatures)', fedora: 'Configurable speaking/thinking cow' } },
};

/** Ubuntu packages with libraries (only apt knows them; output taken from real apt on Ubuntu 24.04) */
export const APT_EXTRA: Record<string, { debs: { name: string; arch: boolean; ver: string; repo: string; size: string }[]; need: string; after: string }> = {
  jq: {
    debs: [
      { name: 'libonig5', arch: true, ver: '6.9.9-1build1', repo: 'noble/main', size: '172 kB' },
      { name: 'libjq1', arch: true, ver: '1.7.1-3ubuntu0.24.04.3', repo: 'noble-updates/main', size: '143 kB' },
      { name: 'jq', arch: false, ver: '1.7.1-3ubuntu0.24.04.3', repo: 'noble-updates/main', size: '65.8 kB' },
    ],
    need: '381 kB',
    after: '1132 kB',
  },
};

export function install(ctx: Ctx, pkg: string, dir: string) {
  const fs = ctx.sh.fs;
  const wasRoot = fs.asRoot;
  fs.asRoot = true;
  try {
    fs.mkdir(dir, true);
    fs.writeFile(`${dir}/${pkg}`, '#!binary\n');
    fs.lookup(`${dir}/${pkg}`)!.mode = 0o755;
  } finally {
    fs.asRoot = wasRoot;
  }
}

const apt = async (ctx: Ctx) => {
  const { sh } = ctx;
  const [sub, ...rest] = ctx.args.filter((a) => a !== '-y');
  const name = ctx.name;
  if (!sub) {
    ctx.out('apt 2.8.3 (amd64)\nUsage: apt [options] command\n\napt is a commandline package manager and provides commands for\nsearching and managing as well as querying information about packages.\n\nMost used commands:\n  list - list packages based on package names\n  search - search in package descriptions\n  show - show package details\n  install - install packages\n  remove - remove packages\n  update - update list of available packages\n  upgrade - upgrade the system by installing/upgrading packages\n');
    return 0;
  }
  const needRoot = ['install', 'remove', 'update', 'upgrade', 'purge', 'autoremove'].includes(sub);
  if (needRoot && !sh.root) {
    if (sub === 'update') ctx.err('Reading package lists... Done\nE: Could not open lock file /var/lib/apt/lists/lock - open (13: Permission denied)\nE: Unable to lock directory /var/lib/apt/lists/\nW: Problem unlinking the file /var/cache/apt/pkgcache.bin - RemoveCaches (13: Permission denied)\nW: Problem unlinking the file /var/cache/apt/srcpkgcache.bin - RemoveCaches (13: Permission denied)\n');
    else ctx.err('E: Could not open lock file /var/lib/dpkg/lock-frontend - open (13: Permission denied)\nE: Unable to acquire the dpkg frontend lock (/var/lib/dpkg/lock-frontend), are you root?\n');
    return 100;
  }
  const slow = (s: string, ms = 120) => sh.sleep(ms).then(() => ctx.out(s));
  if (sub === 'update') {
    await slow('Hit:1 http://archive.ubuntu.com/ubuntu noble InRelease\n', 300);
    await slow('Get:2 http://security.ubuntu.com/ubuntu noble-security InRelease [126 kB]\n', 300);
    await slow('Hit:3 http://archive.ubuntu.com/ubuntu noble-updates InRelease\n', 200);
    await slow('Fetched 126 kB in 1s (148 kB/s)\nReading package lists... Done\nBuilding dependency tree... Done\nReading state information... Done\nAll packages are up to date.\n', 400);
    return 0;
  }
  if (sub === 'upgrade') {
    await slow('Reading package lists... Done\nBuilding dependency tree... Done\nReading state information... Done\nCalculating upgrade... Done\n0 upgraded, 0 newly installed, 0 to remove and 0 not upgraded.\n', 400);
    return 0;
  }
  if (sub === 'install' || sub === 'remove' || sub === 'purge') {
    if (!rest.length) {
      await slow('Reading package lists... Done\nBuilding dependency tree... Done\nReading state information... Done\n0 upgraded, 0 newly installed, 0 to remove and 0 not upgraded.\n');
      return 0;
    }
    for (const pkg of rest) {
      const p = PACKAGES[pkg];
      await slow('Reading package lists... Done\n', 250);
      await slow('Building dependency tree... Done\nReading state information... Done\n', 250);
      const x = APT_EXTRA[pkg];
      if (x) {
        const have = !!sh.fs.lookup(`/usr/bin/${pkg}`);
        const ver = x.debs[x.debs.length - 1].ver;
        const libs = x.debs.filter((d) => d.name !== pkg).map((d) => d.name).sort();
        if (sub === 'install') {
          if (have) {
            ctx.out(`${pkg} is already the newest version (${ver}).\n0 upgraded, 0 newly installed, 0 to remove and 0 not upgraded.\n`);
            continue;
          }
          ctx.out(`The following additional packages will be installed:\n  ${libs.join(' ')}\nThe following NEW packages will be installed:\n  ${[pkg, ...libs].join(' ')}\n0 upgraded, ${x.debs.length} newly installed, 0 to remove and 0 not upgraded.\nNeed to get ${x.need} of archives.\nAfter this operation, ${x.after} of additional disk space will be used.\n`);
          const ok = await sh.host.readLine('Do you want to continue? [Y/n] ');
          if (ok === null || (ok.trim() && !/^y/i.test(ok.trim()))) {
            ctx.out('Abort.\n');
            return 1;
          }
          for (let i = 0; i < x.debs.length; i++) {
            const d = x.debs[i];
            await slow(`Get:${i + 1} http://archive.ubuntu.com/ubuntu ${d.repo} amd64 ${d.name} amd64 ${d.ver} [${d.size}]\n`, 300);
          }
          await slow(`Fetched ${x.need} in 1s (${x.need.replace(/ kB/, '')} kB/s)\n`, 200);
          let first = true;
          for (const d of x.debs) {
            const full = d.arch ? `${d.name}:amd64` : d.name;
            await slow(`Selecting previously unselected package ${full}.\n${first ? '(Reading database ... 203456 files and directories currently installed.)\n' : ''}Preparing to unpack .../${d.name}_${d.ver}_amd64.deb ...\nUnpacking ${full} (${d.ver}) ...\n`, 200);
            first = false;
          }
          for (const d of x.debs) await slow(`Setting up ${d.arch ? `${d.name}:amd64` : d.name} (${d.ver}) ...\n`, 150);
          await slow('Processing triggers for man-db (2.12.0-4build2) ...\nProcessing triggers for libc-bin (2.39-0ubuntu8.13) ...\n', 200);
          install(ctx, pkg, '/usr/bin');
        } else {
          if (!have) {
            ctx.out(`Package '${pkg}' is not installed, so not removed\n0 upgraded, 0 newly installed, 0 to remove and 0 not upgraded.\n`);
            continue;
          }
          ctx.out(`The following packages were automatically installed and are no longer required:\n  ${libs.join(' ')}\nUse 'sudo apt autoremove' to remove them.\nThe following packages will be REMOVED:\n  ${pkg}\n0 upgraded, 0 newly installed, 1 to remove and 0 not upgraded.\n`);
          await slow(`(Reading database ... 203483 files and directories currently installed.)\nRemoving ${pkg} (${ver}) ...\nProcessing triggers for man-db (2.12.0-4build2) ...\n`, 400);
          sh.fs.asRoot = true;
          sh.fs.remove(`/usr/bin/${pkg}`);
        }
        continue;
      }
      if (!p) {
        ctx.err(`E: Unable to locate package ${pkg}\n`);
        return 100;
      }
      const installed = !!sh.fs.lookup(`/usr/bin/${pkg}`);
      if (sub === 'install') {
        if (installed) {
          ctx.out(`${pkg} is already the newest version (${p.apt}).\n0 upgraded, 0 newly installed, 0 to remove and 0 not upgraded.\n`);
          continue;
        }
        ctx.out(`The following NEW packages will be installed:\n  ${pkg}\n0 upgraded, 1 newly installed, 0 to remove and 0 not upgraded.\nNeed to get ${p.size} of archives.\nAfter this operation, ${(parseFloat(p.size) * 2.4).toFixed(0)} kB of additional disk space will be used.\n`);
        await slow(`Get:1 http://archive.ubuntu.com/ubuntu noble/universe amd64 ${pkg} amd64 ${p.apt} [${p.size}]\n`, 500);
        await slow(`Fetched ${p.size} in 0s (${(parseFloat(p.size) * 3).toFixed(0)} kB/s)\nSelecting previously unselected package ${pkg}.\n(Reading database ... 203456 files and directories currently installed.)\n`, 300);
        await slow(`Preparing to unpack .../${pkg}_${p.apt}_amd64.deb ...\nUnpacking ${pkg} (${p.apt}) ...\n`, 300);
        await slow(`Setting up ${pkg} (${p.apt}) ...\nProcessing triggers for man-db (2.12.0-4build2) ...\n`, 300);
        install(ctx, pkg, '/usr/bin');
      } else {
        if (!installed) {
          ctx.out(`Package '${pkg}' is not installed, so not removed\n0 upgraded, 0 newly installed, 0 to remove and 0 not upgraded.\n`);
          continue;
        }
        ctx.out(`The following packages will be REMOVED:\n  ${pkg}\n0 upgraded, 0 newly installed, 1 to remove and 0 not upgraded.\n`);
        await slow(`(Reading database ... 203520 files and directories currently installed.)\nRemoving ${pkg} (${p.apt}) ...\nProcessing triggers for man-db (2.12.0-4build2) ...\n`, 400);
        sh.fs.asRoot = true;
        sh.fs.remove(`/usr/bin/${pkg}`);
      }
    }
    return 0;
  }
  if (sub === 'search') {
    ctx.out('Sorting... Done\nFull Text Search... Done\n');
    for (const [k, p] of Object.entries(PACKAGES)) if (k.includes(rest[0] ?? '')) ctx.out(`\x1b[32m${k}\x1b[0m/noble ${p.apt} amd64\n  ${k === 'tree' ? 'displays an indented directory tree, in color' : 'configurable talking cow'}\n\n`);
    return 0;
  }
  if (sub === 'list') {
    ctx.out('Listing... Done\n');
    for (const [k, p] of Object.entries(PACKAGES)) {
      if (rest.includes('--installed') && !sh.fs.lookup(`/usr/bin/${k}`)) continue;
      ctx.out(`\x1b[32m${k}\x1b[0m/noble ${p.apt} amd64${sh.fs.lookup(`/usr/bin/${k}`) ? ' [installed]' : ''}\n`);
    }
    return 0;
  }
  ctx.err(`E: Invalid operation ${sub}\n`);
  void name;
  return 100;
};
def('apt', { fn: apt, only: 'gnu', dir: '/usr/bin' });
def('apt-get', { fn: apt, only: 'gnu', dir: '/usr/bin' });

// dpkg -S: which package owns a file (Ubuntu); the base files are left out, as /usr/bin/ls is /bin/ls in noble's dpkg database
def('dpkg', { only: 'gnu', dir: '/usr/bin', fn: (ctx) => {
  const { sh } = ctx;
  const [op, ...rest] = ctx.args;
  if (op === '-S' || op === '--search') {
    if (!rest.length) {
      ctx.err('dpkg-query: error: --search needs at least one file name pattern argument\n\nUse --help for help about querying packages.\n');
      return 2;
    }
    let code = 0;
    for (const t of rest) {
      const owner = t === '/usr/bin/apt' || t === '/usr/bin/apt-get' ? 'apt' : t.startsWith('/usr/bin/') && PACKAGES[t.slice(9)] && sh.fs.lookup(t) ? t.slice(9) : null;
      if (owner) ctx.out(`${owner}: ${t}\n`);
      else {
        ctx.err(`dpkg-query: no path found matching pattern ${t}\n`);
        code = 1;
      }
    }
    return code;
  }
  ctx.err('dpkg: error: need an action option\n\nType dpkg --help for help about installing and deinstalling packages [*];\nUse \'apt\' or \'aptitude\' for user-friendly package management;\nType dpkg -Dhelp for a list of dpkg debug flag values;\nType dpkg --force-help for a list of forcing options;\nType dpkg-deb --help for help about manipulating *.deb files;\n\nOptions marked [*] produce a lot of output - pipe it through \'less\' or \'more\' !\n');
  return 2;
} });

def('brew', { fn: async (ctx) => {
  const { sh } = ctx;
  const [sub, ...rest] = ctx.args;
  if (sh.root) {
    ctx.err('Error: Running Homebrew as root is extremely dangerous and no longer supported.\nAs Homebrew does not drop privileges on installation you would be giving all\nbuild scripts full access to your system.\n');
    return 1;
  }
  const slow = (s: string, ms = 200) => sh.sleep(ms).then(() => ctx.out(s));
  const B = (s: string) => `\x1b[34m==>\x1b[0m \x1b[1m${s}\x1b[0m\n`;
  if (!sub) {
    ctx.out('Example usage:\n  brew search TEXT|/REGEX/\n  brew info [FORMULA|CASK...]\n  brew install FORMULA|CASK...\n  brew update\n  brew upgrade [FORMULA|CASK...]\n  brew uninstall FORMULA|CASK...\n  brew list [FORMULA|CASK...]\n');
    return 0;
  }
  if (sub === 'install') {
    for (const pkg of rest) {
      const p = PACKAGES[pkg];
      if (!p) {
        ctx.err(`\x1b[31mWarning:\x1b[0m No available formula with the name "${pkg}".\n`);
        return 1;
      }
      if (sh.fs.lookup(`/opt/homebrew/bin/${pkg}`)) {
        ctx.out(`\x1b[33mWarning:\x1b[0m ${pkg} ${p.brew} is already installed and up-to-date.\n`);
        continue;
      }
      await slow(B(`Fetching downloads for: ${pkg}`), 400);
      await slow(`\x1b[32m✔︎\x1b[0m Bottle ${pkg} (${p.brew})\n`, 600);
      await slow(B(`Pouring ${pkg}--${p.brew}.arm64_tahoe.bottle.tar.gz`), 400);
      await slow(`🍺  /opt/homebrew/Cellar/${pkg}/${p.brew}: 9 files, 172.5KB\n`, 300);
      install(ctx, pkg, '/opt/homebrew/bin');
    }
    return 0;
  }
  if (sub === 'uninstall' || sub === 'remove') {
    for (const pkg of rest) {
      if (!sh.fs.lookup(`/opt/homebrew/bin/${pkg}`)) {
        ctx.err(`Error: No such keg: /opt/homebrew/Cellar/${pkg}\n`);
        return 1;
      }
      sh.fs.asRoot = true;
      sh.fs.remove(`/opt/homebrew/bin/${pkg}`);
      sh.fs.asRoot = false;
      ctx.out(`Uninstalling /opt/homebrew/Cellar/${pkg}/${PACKAGES[pkg]?.brew ?? '1.0'}... (9 files, 172.5KB)\n`);
    }
    return 0;
  }
  if (sub === 'list') {
    const d = sh.fs.lookup('/opt/homebrew/bin');
    if (d?.children) for (const n of d.children.keys()) if (n !== 'brew') ctx.out(n + '\n');
    return 0;
  }
  if (sub === 'update') {
    await slow('Already up-to-date.\n', 600);
    return 0;
  }
  if (sub === 'search') {
    ctx.out(B('Formulae'));
    for (const k of Object.keys(PACKAGES)) if (k.includes(rest[0] ?? '')) ctx.out(k + '\n');
    return 0;
  }
  ctx.err(`Error: Unknown command: ${sub}\n`);
  return 1;
}, only: 'bsd', dir: '/opt/homebrew/bin' });

// ---------------------------------------------------------------- macOS tools
def('open', { fn: (ctx) => {
  const t = ctx.args.filter((a) => !a.startsWith('-'))[0];
  if (!t) {
    ctx.err('Usage: open [-e] [-t] [-f] [-W] [-R] [-n] [-g] [-h] [-s <partial SDK name>][-b <bundle identifier>] [-a <application>] [-u URL] [filenames] [--args arguments]\n');
    return 1;
  }
  if (/^https?:\/\//.test(t)) {
    ctx.sh.host.openUrl?.(t);
    return 0;
  }
  if (!ctx.sh.fs.exists(ctx.sh.abs(t))) {
    ctx.err(`The file ${ctx.sh.abs(t)} does not exist.\n`);
    return 1;
  }
  return 0;
}, only: 'bsd', dir: '/usr/bin' });

def('pbcopy', { fn: async (ctx) => {
  const { readInput } = await import('../util');
  ctx.sh.host.setClipboard?.(await readInput(ctx));
  return 0;
}, only: 'bsd', dir: '/usr/bin' });

def('pbpaste', { fn: async (ctx) => {
  ctx.out((await ctx.sh.host.getClipboard?.()) ?? '');
  return 0;
}, only: 'bsd', dir: '/usr/bin' });

def('say', { fn: (ctx) => {
  ctx.sh.host.speak?.(ctx.args.join(' '));
  return 0;
}, only: 'bsd', dir: '/usr/bin' });

// ---------------------------------------------------------------- editor
const editor = async (ctx: Ctx) => {
  const { sh } = ctx;
  const vim = ctx.name === 'vi' || ctx.name === 'vim';
  const f = ctx.args.filter((a) => !a.startsWith('-'))[0];
  const abs = f ? sh.abs(f) : '';
  let content = '';
  if (f) {
    const n = sh.fs.lookup(abs);
    if (n?.type === 'dir') {
      if (vim) ctx.err(`"${f}" is a directory\n`);
      else {
        ctx.err(`${ctx.name === 'pico' || !gnu(ctx) ? 'pico' : 'nano'}: ${f} is a directory\n`);
        return 1;
      }
    }
    if (n?.type === 'file') content = n.content ?? '';
  }
  if (!sh.host.editor) {
    ctx.err('Editor not available.\n');
    return 1;
  }
  const result = await sh.host.editor(f ?? '', content, vim ? 'vim' : 'nano');
  if (result !== null && f) {
    try {
      sh.fs.writeFile(abs, result);
    } catch (e) {
      ctx.err(`[ Error writing ${f}: ${errText(e)} ]\n`);
      return 1;
    }
  }
  return 0;
};
def('nano', editor);
def('pico', { fn: editor, only: 'bsd', dir: '/usr/bin' });
def('vi', editor);
// vim itself: macOS ships it; Ubuntu has only vim-tiny as vi
def('vim', { fn: editor, only: 'bsd', dir: '/usr/bin' });

// ---------------------------------------------------------------- macOS: defaults, mdfind, caffeinate
// Based on Apple's manual pages (defaults(1), mdfind(1), caffeinate(8)); not compared with a real Mac.
type PlistVal = boolean | number | string;
const DEFAULTS_SEED: Record<string, Record<string, PlistVal>> = {
  'com.apple.dock': { autohide: false, orientation: 'bottom', tilesize: 48 },
  'com.apple.finder': { ShowPathbar: false },
};
function prefs(sh: Ctx['sh']): Map<string, Map<string, PlistVal>> {
  const s = sh as unknown as { macDefaults?: Map<string, Map<string, PlistVal>> };
  if (!s.macDefaults) s.macDefaults = new Map(Object.entries(DEFAULTS_SEED).map(([d, kv]) => [d, new Map(Object.entries(kv))]));
  return s.macDefaults;
}
const plistText = (v: PlistVal) => (typeof v === 'boolean' ? (v ? '1' : '0') : typeof v === 'number' ? String(v) : /^[A-Za-z0-9_.\/]+$/.test(v) ? v : JSON.stringify(v));
function defaultsStamp(ctx: Ctx) {
  const d = new Date();
  const p = (n: number, w = 2) => String(n).padStart(w, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}.${p(d.getMilliseconds(), 3)} defaults[${ctx.sh.pid}:${ctx.sh.pid * 37}] \n`;
}
def('defaults', { fn: (ctx) => {
  const [verb, domain, key, ...rest] = ctx.args;
  const db = prefs(ctx.sh);
  const usage = 'Command line interface to a user\'s defaults.\nSyntax:\n\n\'defaults\' [-currentHost | -host <hostname>] followed by one of the following:\n\n  read                                 shows all defaults\n  read <domain>                        shows defaults for given domain\n  read <domain> <key>                  shows defaults for given domain, key\n\n  read-type <domain> <key>             shows the type for the given domain, key\n\n  write <domain> <domain_rep>          writes domain (overwrites existing)\n  write <domain> <key> <value>         writes key for domain\n\n  delete <domain>                      deletes domain\n  delete <domain> <key>                deletes the key in domain\n\n  domains                              lists all domains\n';
  if (verb === 'domains') {
    ctx.out([...db.keys()].sort().join(', ') + '\n');
    return 0;
  }
  if (verb === 'read' || verb === 'read-type') {
    if (!domain && verb === 'read') {
      for (const [d, kv] of db) ctx.out(`    "${d}" =     {\n${[...kv].map(([k, v]) => `        ${k} = ${plistText(v)};\n`).join('')}    };\n`);
      return 0;
    }
    const kv = domain ? db.get(domain) : undefined;
    if (!kv) {
      ctx.err(defaultsStamp(ctx) + `Domain ${domain} does not exist\n`);
      return 1;
    }
    if (!key) {
      ctx.out(`{\n${[...kv].map(([k, v]) => `    ${k} = ${plistText(v)};\n`).join('')}}\n`);
      return 0;
    }
    if (!kv.has(key)) {
      ctx.err(defaultsStamp(ctx) + `The domain/default pair of (${domain}, ${key}) does not exist\n`);
      return 1;
    }
    const v = kv.get(key)!;
    ctx.out(verb === 'read' ? plistText(v) + '\n' : `Type is ${typeof v === 'boolean' ? 'boolean' : typeof v === 'number' ? (Number.isInteger(v) ? 'integer' : 'float') : 'string'}\n`);
    return 0;
  }
  if (verb === 'write' && domain && key && rest.length) {
    const [a, b] = rest;
    let v: PlistVal;
    if (/^-bool(ean)?$/.test(a)) v = /^(true|yes|1)$/i.test(b ?? '');
    else if (/^-int(eger)?$/.test(a)) v = parseInt(b ?? '0', 10) || 0;
    else if (a === '-float') v = parseFloat(b ?? '0') || 0;
    else v = a === '-string' ? b ?? '' : a;
    if (!db.has(domain)) db.set(domain, new Map());
    db.get(domain)!.set(key, v);
    return 0;
  }
  if (verb === 'delete' && domain) {
    const kv = db.get(domain);
    if (!kv || (key && !kv.has(key))) {
      ctx.err(defaultsStamp(ctx) + `\nDomain (${domain}) not found.\nDefaults have not been changed.\n`);
      return 1;
    }
    if (key) kv.delete(key);
    else db.delete(domain);
    return 0;
  }
  ctx.err(usage);
  return 255;
}, only: 'bsd', dir: '/usr/bin' });

def('mdfind', { fn: (ctx) => {
  const { sh } = ctx;
  let byName = false;
  let dirs: string[] = [];
  const words: string[] = [];
  for (let i = 0; i < ctx.args.length; i++) {
    const a = ctx.args[i];
    if (a === '-name') byName = true;
    else if (a === '-onlyin') dirs.push(sh.abs(ctx.args[++i] ?? '.'));
    else words.push(a);
  }
  const q = words.join(' ').toLowerCase();
  if (!q) {
    ctx.err('mdfind: no query specified.\n');
    return 1;
  }
  if (!dirs.length) dirs = [sh.opt.home, '/Applications'];
  const hits: string[] = [];
  const walk = (p: string) => {
    const n = sh.fs.lookup(p);
    if (!n) return;
    const name = p.slice(p.lastIndexOf('/') + 1);
    // Spotlight does not index hidden files and folders
    if (name.startsWith('.') && p !== sh.opt.home) return;
    if (name.toLowerCase().includes(q) || (!byName && n.type === 'file' && (n.content ?? '').toLowerCase().includes(q))) hits.push(p);
    if (n.type === 'dir' && !name.endsWith('.app')) for (const k of [...(n.children?.keys() ?? [])].sort()) walk(`${p === '/' ? '' : p}/${k}`);
  };
  for (const d of dirs) walk(d);
  for (const h of hits) ctx.out(h + '\n');
  return 0;
}, only: 'bsd', dir: '/usr/bin' });

def('caffeinate', { fn: async (ctx) => {
  const { sh } = ctx;
  let secs = 0;
  let i = 0;
  for (; i < ctx.args.length; i++) {
    const a = ctx.args[i];
    if (a === '-t') secs = parseInt(ctx.args[++i] ?? '0', 10) || 0;
    else if (/^-[dimsuw]+$/.test(a)) continue;
    else if (a.startsWith('-')) {
      ctx.err(`caffeinate: illegal option -- ${a.slice(1, 2)}\nusage: caffeinate [-disu] [-t timeout] [-w Process ID] [command arguments...]\n`);
      return 1;
    }
    else break;
  }
  const cmd = ctx.args.slice(i);
  // with a command: the Mac stays awake while the command runs
  if (cmd.length) return sh.invoke(cmd, { stdin: '', out: ctx.out, err: ctx.err, isTTY: ctx.isTTY, inTTY: ctx.inTTY });
  // -t: for that many seconds; else until Ctrl+C
  await sh.sleep(secs ? secs * 1000 : 24 * 3600 * 1000);
  return 0;
}, only: 'bsd', dir: '/usr/bin' });
