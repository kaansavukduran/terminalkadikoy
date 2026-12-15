// zsh options: the simulator against real zsh 5.9 (runs where zsh is installed; CI installs it).
// Real zsh runs with -f (no startup files), so "norcs" is left out, and the options that
// depend on the terminal (interactive, login, monitor, shinstdin, zle, combiningchars) too.
import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { makeShell, run } from './helpers';

const zsh = ['/usr/bin/zsh', '/bin/zsh'].find((p) => existsSync(p));
const STATE = new Set(['rcs', 'norcs', 'interactive', 'login', 'monitor', 'shinstdin', 'zle', 'combiningchars', 'hashdirs', 'nohashdirs']);
const clean = (s: string) => s.split('\n').filter((l) => l && !STATE.has(l)).join('\n');

const CASES = [
  // `[` alone is the test command, not a pattern
  '[ 1 -lt 3 ] && echo ok',
  'n=0; while [ $n -lt 3 ]; do n=$((n+1)); echo "Tur $n"; done',
  'echo [; echo [ ]',
  'umask; umask -S; umask 077; umask; umask -S',
  'setopt',
  'setopt autocd; setopt',
  'setopt AUTO_CD no_nomatch; setopt',
  'setopt dotglob nobraceexpand NO_LOG; setopt',
  'setopt extendedglob; unsetopt extended_glob; setopt',
  'unsetopt nohup; setopt',
  'setopt noaliases; setopt',
  'setopt foo 2>&1; echo $?',
  'unsetopt NO_bar 2>&1; echo $?',
  'unsetopt | head -12',
];

describe.skipIf(!zsh)('zsh setopt parity', () => {
  for (const c of CASES) {
    it(c, async () => {
      let real = '';
      try {
        real = execFileSync(zsh!, ['-f', '-c', c], { encoding: 'utf8', env: { PATH: '/usr/bin:/bin', LANG: 'C.UTF-8' } });
      } catch (e: any) {
        real = String(e.stdout ?? '');
      }
      // zsh -c names the script in error messages ("zsh:setopt:1:"); at the prompt it does not
      real = real.replace(/^zsh:(\w+):1: /gm, '$1: ');
      const sh = makeShell('macos');
      const r = await run(sh, c);
      const sim = r.out + r.err;
      expect(clean(sim)).toBe(clean(real));
    });
  }
});
