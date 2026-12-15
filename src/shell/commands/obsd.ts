// OpenBSD 8.0: doas(1), pkg_add(1), pkg_info(1), pkg_delete(1); Alpine 3.25: apk and busybox.
import { def, Ctx, Shell } from '../shell';
import { unsimLine, unsimulated } from '../unsim';
import { PACKAGES, install } from './system';

const OBSD_VERSION: Record<string, string> = { tree: '2.2.1', cowsay: '3.8.4' };
const APK_VERSION: Record<string, string> = { tree: '2.2.1-r0', cowsay: '3.8.4-r0' };
const has = (sh: Shell, dir: string, pkg: string) => !!sh.fs.lookup(`${dir}/${pkg}`);

// ---------------------------------------------------------------- doas
def('doas', { env: 'openbsd', dir: '/usr/bin', fn: async (ctx) => {
  const { sh } = ctx;
  const args = [...ctx.args];
  if (!args.length) {
    ctx.err('usage: doas [-Lns] [-a style] [-C config] [-u user] command [arg ...]\n');
    return 1;
  }
  if (args[0] === '-s') {
    ctx.err('doas: interactive root shells are disabled in this simulator. Run one command at a time: doas <command>\n');
    return 1;
  }
  // "permit persist": the password is asked once for a few minutes
  if (Date.now() > sh.sudoUntil && !sh.root) {
    const pw = await sh.host.readLine(`doas (${sh.opt.user}@openbsd.my.domain) password: `, true);
    ctx.out('\n');
    if (!pw) {
      ctx.err('doas: Authentication failed\n');
      return 1;
    }
    sh.sudoUntil = Date.now() + 5 * 60 * 1000;
  }
  const r = sh.resolveCommand(args[0]);
  if (!r) {
    ctx.err(unsimulated('openbsd', args[0]) ? `doas: ${unsimLine(args[0])}` : `doas: ${args[0]}: command not found\n`);
    return 1;
  }
  const was = sh.root;
  sh.root = true;
  sh.fs.asRoot = true;
  try {
    return await sh.invoke(args, { stdin: ctx.stdin, out: ctx.out, err: ctx.err, isTTY: ctx.isTTY, inTTY: ctx.inTTY });
  } finally {
    sh.root = was;
    sh.fs.asRoot = was;
  }
} });

// ---------------------------------------------------------------- pkg_add, pkg_info, pkg_delete
def('pkg_add', { env: 'openbsd', dir: '/usr/sbin', fn: async (ctx) => {
  const { sh } = ctx;
  const names = ctx.args.filter((a) => !a.startsWith('-'));
  if (!sh.root) {
    ctx.err('pkg_add: pkg_add must be run as root\n');
    return 1;
  }
  if (!names.length) {
    ctx.err('usage: pkg_add [-acIinqrsUuVvx] [-B pkg-destdir] [-D name[=value]]\n\t[-L localbase] [-l file] [-P type] [-Q quick-destdir] pkg-name ...\n');
    return 1;
  }
  const slow = (s: string, ms = 200) => sh.sleep(ms).then(() => ctx.out(s));
  await slow('quirks-7.147 signed on 2026-12-08T21:14:03Z\n', 500);
  let code = 0;
  for (const n of names) {
    if (!PACKAGES[n]) {
      ctx.err(`Can't find ${n}\n`);
      code = 1;
      continue;
    }
    if (has(sh, '/usr/local/bin', n)) continue;
    await slow(`${n}-${OBSD_VERSION[n]}: ok\n`, 600);
    install(ctx, n, '/usr/local/bin');
  }
  return code;
} });

def('pkg_info', { env: 'openbsd', dir: '/usr/sbin', fn: (ctx) => {
  const { sh } = ctx;
  const names = ctx.args.filter((a) => !a.startsWith('-'));
  const desc = (n: string) => (n === 'tree' ? 'print ascii formatted tree of a directory structure' : 'configurable talking cow');
  if (!names.length) {
    ctx.out('quirks-7.147        exceptions to pkg_add rules and cache\n');
    for (const n of Object.keys(PACKAGES)) if (has(sh, '/usr/local/bin', n)) ctx.out(`${`${n}-${OBSD_VERSION[n]}`.padEnd(20)}${desc(n)}\n`);
    return 0;
  }
  let code = 0;
  for (const n of names) {
    if (!PACKAGES[n] || !has(sh, '/usr/local/bin', n)) {
      ctx.err(`pkg_info: Can't find ${n}\n`);
      code = 1;
      continue;
    }
    ctx.out(`Information for inst:${n}-${OBSD_VERSION[n]}\n\nComment:\n${desc(n)}\n\nDescription:\n${PACKAGES[n].desc.arch}\n\n`);
  }
  return code;
} });

def('pkg_delete', { env: 'openbsd', dir: '/usr/sbin', fn: async (ctx) => {
  const { sh } = ctx;
  if (!sh.root) {
    ctx.err('pkg_delete: pkg_delete must be run as root\n');
    return 1;
  }
  for (const n of ctx.args.filter((a) => !a.startsWith('-'))) {
    if (!has(sh, '/usr/local/bin', n)) {
      ctx.err(`Problem finding ${n}\n`);
      return 1;
    }
    await sh.sleep(300);
    ctx.out(`${n}-${OBSD_VERSION[n]}: ok\n`);
    sh.fs.remove(`/usr/local/bin/${n}`);
  }
  return 0;
} });

// ---------------------------------------------------------------- apk (Alpine Package Keeper)
/** shells whose apk has the index already (the container's cache) */
const fetched = new WeakSet<Shell>();
def('apk', { env: 'alpine', dir: '/sbin', fn: async (ctx) => {
  const { sh } = ctx;
  const [sub, ...rest] = ctx.args.filter((a) => a !== '--no-cache');
  const names = rest.filter((a) => !a.startsWith('-'));
  const slow = (s: string, ms = 200) => sh.sleep(ms).then(() => ctx.out(s));
  const fetch = async () => {
    if (fetched.has(sh) && !ctx.args.includes('--no-cache') && sub !== 'update') return;
    fetched.add(sh);
    await slow('fetch https://dl-cdn.alpinelinux.org/alpine/v3.25/main/x86_64/APKINDEX.tar.gz\n', 400);
    await slow('fetch https://dl-cdn.alpinelinux.org/alpine/v3.25/community/x86_64/APKINDEX.tar.gz\n', 400);
  };
  const count = () => 16 + Object.keys(PACKAGES).filter((k) => has(sh, '/usr/bin', k)).length;
  if (!sub || sub === '--help') {
    ctx.out('usage: apk [<OPTIONS>...] COMMAND [<ARGUMENTS>...]\n\nPackage installation and removal:\n  add        Add or update constraints to WORLD and commit changes\n  del        Remove constraints from WORLD and commit changes\n\nSystem maintenance:\n  fix        Fix, reinstall or upgrade packages without modifying WORLD\n  update     Update repository indexes\n  upgrade    Install upgrades available from repositories\n\nQuerying package information:\n  info       Give detailed information about packages or repositories\n  list       List packages matching a pattern or other criteria\n  search     Search for packages by name or description\n');
    return sub ? 0 : 1;
  }
  if (['add', 'del', 'update', 'upgrade', 'fix'].includes(sub) && !sh.root) {
    ctx.err('ERROR: Unable to lock database: Permission denied\nERROR: Failed to open apk database: Permission denied\n');
    return 99;
  }
  if (sub === 'update') {
    await fetch();
    ctx.out('v3.25.0-12-g8d1e4b2c9a [https://dl-cdn.alpinelinux.org/alpine/v3.25/main]\nv3.25.0-15-g0f6a3c7e21 [https://dl-cdn.alpinelinux.org/alpine/v3.25/community]\nOK: 26511 distinct packages available\n');
    return 0;
  }
  if (sub === 'upgrade') {
    await fetch();
    ctx.out(`OK: 8 MiB in ${count()} packages\n`);
    return 0;
  }
  if (sub === 'add') {
    await fetch();
    const bad = names.filter((n) => !PACKAGES[n]);
    if (bad.length) {
      ctx.err(`ERROR: unable to select packages:\n${bad.map((n) => `  ${n} (no such package):\n    required by: world[${n}]\n`).join('')}`);
      return bad.length;
    }
    const todo = names.filter((n) => !has(sh, '/usr/bin', n));
    for (let i = 0; i < todo.length; i++) {
      await slow(`(${i + 1}/${todo.length}) Installing ${todo[i]} (${APK_VERSION[todo[i]]})\n`, 400);
      install(ctx, todo[i], '/usr/bin');
    }
    if (todo.length) await slow('Executing busybox-1.37.0-r30.trigger\n', 200);
    ctx.out(`OK: ${8 + todo.length} MiB in ${count()} packages\n`);
    return 0;
  }
  if (sub === 'del') {
    const todo = names.filter((n) => has(sh, '/usr/bin', n));
    for (let i = 0; i < todo.length; i++) {
      await slow(`(${i + 1}/${todo.length}) Purging ${todo[i]} (${APK_VERSION[todo[i]]})\n`, 300);
      sh.fs.remove(`/usr/bin/${todo[i]}`);
    }
    for (const n of names.filter((n) => !todo.includes(n))) ctx.err(`WARNING: No such package: ${n}\n`);
    ctx.out(`OK: 8 MiB in ${count()} packages\n`);
    return 0;
  }
  if (sub === 'search') {
    await fetch();
    for (const [k] of Object.entries(PACKAGES)) if (k.includes(names[0] ?? '')) ctx.out(`${k}-${APK_VERSION[k]}\n`);
    return 0;
  }
  if (sub === 'info') {
    if (!names.length) {
      for (const n of ['alpine-baselayout', 'alpine-keys', 'apk-tools', 'busybox', 'ca-certificates-bundle', 'libc-utils', 'musl']) ctx.out(n + '\n');
      for (const n of Object.keys(PACKAGES)) if (has(sh, '/usr/bin', n)) ctx.out(n + '\n');
      return 0;
    }
    for (const n of names) {
      if (!PACKAGES[n]) continue;
      ctx.out(`${n}-${APK_VERSION[n]} description:\n${PACKAGES[n].desc.arch}\n\n${n}-${APK_VERSION[n]} webpage:\nhttps://oldmanprogrammer.net/source.php?dir=projects/${n}\n\n${n}-${APK_VERSION[n]} installed size:\n${Math.round(PACKAGES[n].kib)} KiB\n\n`);
    }
    return 0;
  }
  ctx.err(`apk: applet '${sub}' not found\n`);
  return 1;
} });

def('busybox', { env: 'alpine', dir: '/bin', fn: (ctx: Ctx) => {
  if (ctx.args.length) {
    return ctx.sh.invoke(ctx.args, { stdin: ctx.stdin, out: ctx.out, err: ctx.err, isTTY: ctx.isTTY, inTTY: ctx.inTTY });
  }
  ctx.out(`BusyBox v1.37.0 (2026-11-26 10:21:44 UTC) multi-call binary.\nBusyBox is copyrighted by many authors between 1998-2015.\nLicensed under GPLv2. See source distribution for detailed\ncopyright notices.\n\nUsage: busybox [function [arguments]...]\n   or: busybox --list[-full]\n   or: busybox --show SCRIPT\n   or: busybox --install [-s] [DIR]\n   or: function [arguments]...\n\n\tBusyBox is a multi-call binary that combines many common Unix\n\tutilities into a single executable.  Most people will create a\n\tlink to busybox for each function they wish to use and BusyBox\n\twill act like whatever it was invoked as.\n`);
  return 0;
} });
