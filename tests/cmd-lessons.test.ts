// Every cmd lesson: type steps and task solutions must work in the cmd engine.
import { describe, it, expect } from 'vitest';
import { CMD } from '../src/lessons/cmd';
import { createFs, addSampleFiles, homeOf, createShell } from '../src/shell/setup';
import type { CmdShell } from '../src/cmd/shell';
import type { CheckCtx } from '../src/lessons/types';
import type { ExecRecord } from '../src/shell/shell';
import { tx, setLang } from '../src/i18n';
import { testHost } from './helpers';

const vars = (s: string) => s.replace(/\{user\}/g, 'kaan');
// steps that show an error on purpose
const EXPECTED_ERR = /^(dri|rd cop|cd yok && echo girildi|dir yok\.txt( 2>nul)?|help|dir \/\?|help copy|find \/\?|robocopy Documents yedek \/E)$/;

describe('cmd lessons', () => {
  for (const m of CMD)
    for (const l of m.lessons)
      it(`${l.id} ${tx(l.title)}`, async () => {
        setLang('en');
        const spec = { os: 'windows' as const, user: 'kaan', ps: 'cmd' as const };
        const fs = createFs(spec);
        addSampleFiles(fs, spec);
        const home = homeOf(spec);
        l.setup?.(fs, home, 'windows');
        const sh = createShell(spec, { ...testHost(), readLine: async () => 'y', cols: () => 120 }, fs) as CmdShell;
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
            await sh.run(cmd);
            if (!EXPECTED_ERR.test(cmd)) expect(runs[0]?.code, `${cmd}\n${out}`).toBe(0);
            expect(out, cmd).not.toMatch(/is not recognized|was unexpected/);
          } else if (s.kind === 'task') {
            runs.length = 0;
            out = '';
            for (const part of vars(s.solution).split('\n')) await sh.run(part);
            expect(s.check(ctx()), `${s.solution}\n${out}`).toBe(true);
          }
        }
      });
});
