// crontab: the simulator against the real crontab of Ubuntu (package cron).
// Runs where /usr/bin/crontab exists (CI installs cron). The real program keeps one
// table per user; each case starts with an empty table. Real user names are replaced
// with the simulator's user.
import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir, userInfo } from 'node:os';
import { join } from 'node:path';
import { makeShell, run } from './helpers';
import { cronError } from '../src/shell/commands/cron';

const real = existsSync('/usr/bin/crontab');

const CASES = [
  'crontab -l',
  'crontab -r',
  'printf "*/5 * * * * echo hi\\n" > c; crontab c && crontab -l',
  'printf "61 * * * * x\\n" > c; crontab c',
  'printf "* * * *\\n" > c; crontab c',
  'printf "abc\\n" > c; crontab c',
  'printf "* * * * * ok\\n* 25 * * * x\\n" > c; crontab c',
  'printf "1-70 * * * * x\\n" > c; crontab c',
  'printf "*/0 * * * * x\\n" > c; crontab c',
  'printf "* * 32 * * x\\n" > c; crontab c',
  'printf "* * * 13 * x\\n" > c; crontab c',
  'printf "* * * * 8 x\\n" > c; crontab c',
  'printf "# c\\n\\n5 4 * * sun x\\nMAILTO=\\"\\"\\n" > c; crontab c && crontab -l',
  'printf "* * * * * x" > c; crontab c',
  'printf "@hourly\\n@daily x\\n" > c; crontab c && crontab -l',
  'printf "0 0 1 jan * x\\n30 8 * * 1-5 x\\n0 */2 * * * x\\n" > c; crontab c && crontab -l',
  'crontab nofile',
  'printf "0 9 * * * x\\n" > c; crontab -n c; crontab -l',
  'echo "0 9 * * 1-5 date" | crontab - && crontab -l',
  'printf "0 9 * * * x\\n" > c; crontab c; crontab -r; crontab -l',
  'crontab -l -r',
  'crontab -z',
  'crontab --help',
];

function runReal(c: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'cron-'));
  try {
    execFileSync('/usr/bin/crontab', ['-r'], { stdio: 'ignore' });
  } catch {
    /* no table */
  }
  let out = '';
  try {
    out = execFileSync('/bin/bash', ['--norc', '-c', `{ ${c}; } 2>&1; echo "=$?"`], { cwd: dir, encoding: 'utf8' });
  } catch (e: any) {
    out = String(e.stdout ?? '');
  }
  return out.replace(new RegExp(`\\b${userInfo().username}\\b`, 'g'), 'kaan');
}

describe.skipIf(!real)('crontab parity with the real Ubuntu crontab', () => {
  for (const c of CASES) {
    it(c, async () => {
      const want = runReal(c);
      const sh = makeShell('linux');
      const r = await run(sh, `{ ${c}; } 2>&1; echo "=$?"`);
      expect(r.out + r.err).toBe(want);
    });
  }
});

describe('crontab checks (always)', () => {
  it('reports the line the way Vixie cron does', () => {
    expect(cronError('61 * * * * x\n')).toEqual([0, 'bad minute']);
    expect(cronError('abc\n')).toEqual([1, 'bad minute']);
    expect(cronError('* * * *\n')).toEqual([1, 'bad day-of-week']);
    expect(cronError('# x\n0 5 * * 1 tar\n')).toBeNull();
  });
  it('keeps the table between commands', async () => {
    const sh = makeShell('linux');
    await run(sh, 'echo "0 9 * * * date" | crontab -');
    expect((await run(sh, 'crontab -l')).out).toBe('0 9 * * * date\n');
    const mac = makeShell('macos');
    const r = await run(mac, 'crontab -l');
    expect(r.err).toBe('crontab: no crontab for kaan\n');
  });
});
