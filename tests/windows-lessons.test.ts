// Every Windows lesson: type steps and task solutions must work in both PowerShell flavors.
import { describe, it, expect } from 'vitest';
import { WINDOWS } from '../src/lessons/windows';
import { createFs, addSampleFiles, homeOf, createShell } from '../src/shell/setup';
import { PwshShell, stripAnsi } from '../src/pwsh/shell';
import type { CheckCtx } from '../src/lessons/types';
import type { ExecRecord } from '../src/shell/shell';
import { tx, setLang } from '../src/i18n';
import { testHost } from './helpers';

const vars = (s: string) => s.replace(/\{user\}/g, 'kaan');
// steps that show an error on purpose
const EXPECTED_ERR = /^(Get-Dat|ls -l|\.\\selam\.ps1|Stop-Service Spooler|winget search firefox)$/;

for (const flavor of ['7', '5'] as const) {
  describe(`Windows lessons on PowerShell ${flavor}`, () => {
    for (const m of WINDOWS)
      for (const l of m.lessons)
        it(`${l.id} ${tx(l.title)}`, async () => {
          setLang('en');
          const spec = { os: 'windows' as const, user: 'kaan', ps: flavor };
          const fs = createFs(spec);
          addSampleFiles(fs, spec);
          const home = homeOf(spec);
          l.setup?.(fs, home, 'windows');
          const sh = createShell(spec, { ...testHost(), cols: () => 120 }, fs) as PwshShell;
          if (l.cwd) sh.cwd = `${home}/${l.cwd}`;
          let out = '';
          sh.write = (s) => (out += s);
          const runs: ExecRecord[] = [];
          sh.onExec.push((r) => runs.push(r));
          const ctx = (): CheckCtx => ({
            sh,
            last: runs[runs.length - 1] ?? null,
            runs,
            keys: [],
            home,
            os: 'windows',
            cwd: sh.cwd,
            exists: (p) => !!sh.fs.lookup(sh.abs(p.startsWith('/') ? p : `${home}/${p}`)),
            isDir: (p) => sh.fs.lookup(sh.abs(p.startsWith('/') ? p : `${home}/${p}`))?.type === 'dir',
            read: (p) => {
              try {
                return sh.fs.readFile(sh.abs(p.startsWith('/') ? p : `${home}/${p}`));
              } catch {
                return null;
              }
            },
          });
          for (const s of l.steps) {
            if (s.kind === 'type' || s.kind === 'demo') {
              runs.length = 0;
              out = '';
              const cmd = vars(s.cmd);
              if (/^ping .*-t\b/.test(cmd)) {
                const pr = sh.run(cmd);
                setTimeout(() => sh.interrupt(), 300);
                await pr;
                expect(stripAnsi(out)).toContain('Control-C');
                continue;
              }
              await sh.run(cmd);
              const allowErr = EXPECTED_ERR.test(cmd) || (flavor === '5' && /selam\.ps1$/.test(cmd));
              if (!allowErr) expect(runs[0]?.code, `${cmd}\n${stripAnsi(out)}`).toBe(0);
            } else if (s.kind === 'task') {
              runs.length = 0;
              out = '';
              for (const part of vars(s.solution).split('\n')) await sh.run(part);
              expect(s.check(ctx()), `${s.solution}\n${stripAnsi(out)}`).toBe(true);
            }
          }
        });
  });
}
