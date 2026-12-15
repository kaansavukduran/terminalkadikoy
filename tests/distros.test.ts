import { describe, it, expect } from 'vitest';
import { FAMILIES, ALL_DISTROS, SHELLS_FOR, distroById, distroOfShell } from '../src/ui/distros';

describe('onboarding distributions', () => {
  it('each distribution has a path, a package command and both languages', () => {
    for (const d of ALL_DISTROS) {
      expect(['bash', 'fedora', 'arch', 'alpine']).toContain(d.track);
      expect(d.pkg).toMatch(/^[a-z]+$/);
      expect(d.note.tr.length > 20 && d.note.en.length > 20).toBe(true);
    }
    expect(new Set(ALL_DISTROS.map((d) => d.id)).size).toBe(ALL_DISTROS.length);
    expect(FAMILIES.length).toBeGreaterThan(2);
  });
  it('a distribution without its own path says so', () => {
    for (const d of ALL_DISTROS.filter((x) => !x.own)) expect(d.note.tr + d.note.en).toMatch(/Ubuntu|Debian|Fedora|Arch|yol yok|no .* path/);
    expect(ALL_DISTROS.filter((d) => d.own).map((d) => d.id).sort()).toEqual(['alpine', 'arch', 'fedora', 'ubuntu']);
  });
  it('a saved path finds its card again', () => {
    expect(distroOfShell('fedora')).toBe('fedora');
    expect(distroOfShell('fish')).toBe('ubuntu');
    expect(distroById('nope').id).toBe('ubuntu');
  });
  it('each computer offers only its own shells', () => {
    expect(SHELLS_FOR.macos.map((s) => s.id)).toEqual(['zsh']);
    expect(SHELLS_FOR.bsd.map((s) => s.id)).toEqual(['freebsd', 'tcsh', 'openbsd']);
    expect(SHELLS_FOR.windows.map((s) => s.id)).toEqual(['pwsh', 'winps', 'cmd', 'wsl', 'gitbash']);
  });
});

describe('terminal windows for a shell (v1.41)', () => {
  it('every window exists and opens the chosen shell on the right computer', async () => {
    const { windowsFor, hostOf } = await import('../src/ui/distros');
    const { PROFILES } = await import('../src/term/profiles');
    const want: Record<string, { os: string; host: string; ps?: string }> = {
      bash: { os: 'linux', host: 'linux' },
      zsh: { os: 'macos', host: 'macos' },
      pwsh: { os: 'windows', host: 'windows', ps: '7' },
      winps: { os: 'windows', host: 'windows', ps: '5' },
      cmd: { os: 'windows', host: 'windows', ps: 'cmd' },
    };
    for (const [shell, w] of Object.entries(want)) {
      const list = windowsFor(shell);
      expect(list.length, shell).toBeGreaterThan(0);
      for (const id of list) {
        const p = PROFILES.find((x) => x.id === id)!;
        expect(p, id).toBeTruthy();
        expect(p.status, id).toBe('ready');
        expect(p.os, id).toBe(w.os);
        expect(hostOf(p), id).toBe(w.host);
        expect(p.unix, id).toBeUndefined();
        if (w.ps) expect(p.ps, id).toBe(w.ps);
      }
    }
    // shells with their own single window get no question
    for (const s of ['sh', 'fish', 'nu', 'wsl', 'gitbash', 'arch', 'fedora', 'alpine', 'freebsd', 'tcsh', 'openbsd']) expect(windowsFor(s), s).toEqual([]);
  });
  it('the header groups windows by computer', async () => {
    const { hostOf } = await import('../src/ui/distros');
    const { PROFILES } = await import('../src/term/profiles');
    const by = (id: string) => hostOf(PROFILES.find((x) => x.id === id)!);
    expect(by('wt-wsl')).toBe('windows');
    expect(by('mintty')).toBe('windows');
    expect(by('vt-freebsd')).toBe('bsd');
    expect(by('wscons-openbsd')).toBe('bsd');
    expect(by('kgx-arch')).toBe('linux');
    expect(by('iterm2')).toBe('macos');
  });
});
