// v1.40: a real command that the simulator does not run never says "not found".
// Each system runs every name on its list: the output is either a simulation (the engine
// knows the command) or the marked note, and the error explainer then names the command.
import { it, expect, describe } from 'vitest';
import { explainError } from '../src/lessons/errhelp';
import { createFs, addSampleFiles, createShell, type SystemSpec } from '../src/shell/setup';
import type { ExecRecord } from '../src/shell/shell';
import { UNSIM, UNSIM_MARK, WHAT, unsimulated, simOsOf, type SimOs } from '../src/shell/unsim';
import { testHost } from './helpers';

const SYSTEMS: [string, SystemSpec, SimOs][] = [
  ['ubuntu bash', { os: 'linux', user: 'kaan' } as any, 'ubuntu'],
  ['ubuntu dash', { os: 'linux', unix: 'sh', user: 'kaan' } as any, 'ubuntu'],
  ['ubuntu fish', { os: 'linux', unix: 'fish', user: 'kaan' } as any, 'ubuntu'],
  ['ubuntu nu', { os: 'linux', unix: 'nu', user: 'kaan' } as any, 'ubuntu'],
  ['wsl', { os: 'linux', unix: 'wsl', user: 'kaan' } as any, 'wsl'],
  ['arch', { os: 'linux', unix: 'arch', user: 'kaan' } as any, 'arch'],
  ['fedora', { os: 'linux', unix: 'fedora', user: 'kaan' } as any, 'fedora'],
  ['alpine', { os: 'linux', unix: 'alpine', user: 'kaan' } as any, 'alpine'],
  ['macos zsh', { os: 'macos', user: 'kaan' } as any, 'macos'],
  ['freebsd sh', { os: 'linux', unix: 'freebsd', user: 'kaan' } as any, 'freebsd'],
  ['freebsd tcsh', { os: 'linux', unix: 'tcsh', user: 'kaan' } as any, 'freebsd'],
  ['openbsd', { os: 'linux', unix: 'openbsd', user: 'kaan' } as any, 'openbsd'],
  ['gitbash', { os: 'linux', unix: 'gitbash', user: 'kaan' } as any, 'gitbash'],
  ['pwsh 7', { os: 'windows', ps: '7', user: 'kaan' } as any, 'windows'],
  ['pwsh 5.1', { os: 'windows', ps: '5.1', user: 'kaan' } as any, 'windows'],
  ['cmd', { os: 'windows', ps: 'cmd', user: 'kaan' } as any, 'cmd'],
];

function make(spec: SystemSpec) {
  const fs = createFs(spec);
  addSampleFiles(fs, spec);
  const sh: any = createShell(spec, { ...testHost(), cols: () => 120 } as any, fs);
  let shown = '';
  sh.write = (s: string) => (shown += s);
  let rec: ExecRecord | null = null;
  sh.onExec.push((r: ExecRecord) => (rec = r));
  return {
    sh,
    async run(line: string) {
      shown = '';
      rec = null;
      await sh.run(line);
      return { rec: rec as ExecRecord | null, shown };
    },
  };
}

const NOT_FOUND = /command not found|Command not found|not found\s*$|Unknown command|is not recognized|Command `[^`]+` not found/m;

it('every listed command has a description in both languages', () => {
  for (const names of Object.values(UNSIM))
    for (const n of names) {
      const w = WHAT[n] ?? WHAT[n.toLowerCase()];
      expect(w, n).toBeTruthy();
      expect(w.tr.length > 5 && w.en.length > 5, n).toBe(true);
    }
});

it('names match by case only on Windows', () => {
  expect(unsimulated('windows', 'get-netipaddress')).toBe('Get-NetIPAddress');
  expect(unsimulated('windows', 'ROBOCOPY.EXE')).toBe('robocopy');
  expect(unsimulated('cmd', 'Get-NetIPAddress')).toBeNull();
  expect(unsimulated('ubuntu', 'Systemctl')).toBeNull();
  expect(unsimulated('ubuntu', 'defaults')).toBeNull();
  expect(unsimulated('macos', 'defaults')).toBe('defaults');
  expect(simOsOf({ flavor: 'bsd' })).toBe('macos');
  expect(simOsOf({ flavor: 'gnu' })).toBe('ubuntu');
  expect(simOsOf({ flavor: 'gnu', env: 'fedora' })).toBe('fedora');
});

describe.each(SYSTEMS)('%s', (_label, spec, os) => {
  it('no listed real command says "not found"', async () => {
    const t = make(spec);
    for (const name of UNSIM[os]) {
      const { rec, shown } = await t.run(name);
      expect(shown, name).not.toMatch(NOT_FOUND);
      if (shown.includes(UNSIM_MARK)) {
        expect(rec, name).toBeTruthy();
        expect(rec!.code, name).not.toBe(0);
        const help = explainError(rec!, t.sh);
        expect(help?.id, name).toBe('unsim');
        expect(help!.text.tr, name).toContain('gerçek bir komuttur');
        expect(help!.text.en, name).toContain('is a real command');
      }
    }
  });

  it('a typing error still says "not found" with a suggestion', async () => {
    const t = make(spec);
    const { shown, rec } = await t.run('lss');
    expect(shown).not.toContain(UNSIM_MARK);
    expect(explainError(rec!, t.sh)?.id).toBe('notfound');
  });
});

it('sudo and doas name an unsimulated command honestly', async () => {
  const u = make({ os: 'linux', user: 'kaan' } as any);
  u.sh.sudoUntil = Date.now() + 60_000;
  const a = await u.run('sudo systemctl restart ssh');
  expect(a.shown).toContain(`sudo: systemctl: ${UNSIM_MARK}`);
  expect(a.shown).not.toMatch(NOT_FOUND);
  const o = make({ os: 'linux', unix: 'openbsd', user: 'kaan' } as any);
  o.sh.sudoUntil = Date.now() + 60_000;
  const b = await o.run('doas rcctl restart sshd');
  expect(b.shown).toContain(`doas: rcctl: ${UNSIM_MARK}`);
});

describe('zsh setopt and unsetopt (option data from real zsh 5.9)', () => {
  const mac = { os: 'macos', user: 'kaan' } as any;
  it('setopt without arguments lists the options that differ from the default', async () => {
    const t = make(mac);
    expect((await t.run('setopt')).shown).toBe('combiningchars\ninteractive\nlogin\nmonitor\nshinstdin\nzle\n');
    await t.run('setopt Auto_Cd NO_NOMATCH dotglob nobraceexpand NO_LOG');
    // real zsh: the list is sorted by the name without "no"
    expect((await t.run('setopt')).shown).toBe('autocd\ncombiningchars\nglobdots\nhistnofunctions\nignorebraces\ninteractive\nlogin\nmonitor\nnonomatch\nshinstdin\nzle\n');
    await t.run('unsetopt autocd nohup');
    expect((await t.run('setopt')).shown).not.toContain('autocd');
  });
  it('unsetopt without arguments lists the others, "no" before a default-on option', async () => {
    const t = make(mac);
    const out = (await t.run('unsetopt')).shown.split('\n').filter(Boolean);
    expect(out.slice(0, 5)).toEqual(['noaliases', 'aliasfuncdef', 'allexport', 'noalwayslastprompt', 'alwaystoend']);
    expect(out.length + 6).toBe(185);
  });
  it('an unknown option is an error with the name as typed', async () => {
    const t = make(mac);
    const r = await t.run('setopt foo');
    expect(r.shown).toBe('setopt: no such option: foo\n');
    expect(r.rec!.code).toBe(1);
    expect((await t.run('unsetopt NO_bar')).shown).toBe('unsetopt: no such option: NO_bar\n');
  });
  it('bash has no setopt', async () => {
    const t = make({ os: 'linux', user: 'kaan' } as any);
    expect((await t.run('setopt')).shown).toBe('setopt: command not found\n');
  });
});
