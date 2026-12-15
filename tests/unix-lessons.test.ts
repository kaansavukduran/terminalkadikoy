// Every lesson of the Linux and macOS tracks: type and demo steps run, and each task passes
// after its own solution. Full-screen programs (nano, less, vim, top …) get no keys here: the
// browser test (tests/e2e/lessons.cjs) drives those.
import { describe, it, expect } from 'vitest';
import { modulesFor, loadAllLessons } from '../src/lessons/curriculum';
import { fill } from '../src/lessons/engine';
import { createFs, addSampleFiles, homeOf, createShell, hostName, type SystemSpec } from '../src/shell/setup';
import type { ExecRecord } from '../src/shell/shell';
import type { CheckCtx } from '../src/lessons/types';
import { testHost } from './helpers';

await loadAllLessons();
const INTERACTIVE = /^(nano|vim?|less|more|top|htop|man|ssh|tmux|screen|zellij|watch|sleep|ping(?! -c)|yes|tail -f|crontab -e|python3?|node|bc|cat$)\b/;

for (const track of ['linux', 'macos'] as const) {
  describe(`${track} lessons`, () => {
    for (const m of modulesFor(track))
      for (const lesson of m.lessons)
        it(`${lesson.id}`, async () => {
          const spec = { os: track, user: 'kaan' } as SystemSpec;
          const fs = createFs(spec);
          addSampleFiles(fs, spec);
          const home = homeOf(spec);
          lesson.setup?.(fs, home, spec.os);
          const sh: any = createShell(spec, { ...testHost(), cols: () => 120, readLine: async () => 'y' } as any, fs);
          if (lesson.cwd) sh.cwd = `${home}/${lesson.cwd}`;
          sh.write = () => {};
          const vars = { user: 'kaan', host: hostName(spec.os), home, os: spec.os };
          for (const [i, step] of lesson.steps.entries()) {
            if (step.kind !== 'task' && step.kind !== 'type' && step.kind !== 'demo') continue;
            const text = fill(step.kind === 'task' ? step.solution : step.cmd, vars);
            if (text.split('\n').some((l) => INTERACTIVE.test(l.replace(/^sudo /, '')))) return; // the rest needs a person at the keys
            const runs: ExecRecord[] = [];
            const hook = (r: ExecRecord) => runs.push(r);
            sh.onExec.push(hook);
            for (const part of text.split('\n')) await sh.run(part);
            sh.onExec = sh.onExec.filter((f: any) => f !== hook);
            if (step.kind !== 'task') continue;
            const abs = (p: string) => sh.abs(p.startsWith('/') ? p : `${home}/${p}`);
            const ctx: CheckCtx = {
              sh, last: runs[runs.length - 1] ?? null, runs, keys: [], home, os: spec.os, cwd: sh.cwd,
              exists: (p) => !!sh.fs.lookup(abs(p)),
              isDir: (p) => sh.fs.lookup(abs(p))?.type === 'dir',
              read: (p) => { try { return sh.fs.readFile(abs(p)); } catch { return null; } },
            };
            // the engine also passes a task when the learner types its shown solution (engine.ts)
            const norm = (x: string) => x.trim().replace(/\s+/g, ' ');
            const sol = text.split('\n').map(norm);
            const typed = runs.length > 0 && runs[runs.length - 1].code === 0 && norm(runs[runs.length - 1].line) === sol[sol.length - 1];
            expect(step.check(ctx) || typed, `${lesson.id}:${i} ${JSON.stringify(runs.map((r) => [r.line, r.code, r.err.slice(0, 120)]))}`).toBe(true);
          }
        }, 20000);
  });
}
