import type { Lesson, Step, CheckCtx } from './types';
import type { ExecRecord } from '../shell/shell';
import type { TermSession } from '../term/session';
import { createFs, homeOf, addSampleFiles, OsId } from '../shell/setup';
import { tx, T } from '../i18n';

export interface Vars {
  user: string;
  host: string;
  home: string;
  os: OsId;
}

/** Choose the OS variant of {{linux|mac}} blocks and fill {user}-style placeholders. */
export function fill(s: string, v: Vars): string {
  return s
    .replace(/\{\{([^|{}]*(?:\{[^{}]*\}[^|{}]*)*)\|([^{}]*(?:\{[^{}]*\}[^{}]*)*)\}\}/g, (_m, a, b) => (v.os === 'linux' ? a : b))
    .replace(/\{user\}/g, v.user)
    .replace(/\{host\}/g, v.host)
    .replace(/\{home\}/g, v.home);
}

function esc(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Very small markdown: `code`, **bold**, "- " lists, | tables |, paragraphs. */
export function md(text: string): string {
  const blocks = text.split(/\n{2,}/);
  return blocks
    .map((b) => {
      const lines = b.split('\n');
      const inline = (s: string) =>
        esc(s)
          .replace(/`([^`]+)`/g, '<code>$1</code>')
          .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
          .replace(/(^|\s)(https:\/\/[^\s<]*[^\s<.,;)])/g, '$1<a href="$2" target="_blank" rel="noopener">$2</a>');
      if (lines.length > 2 && lines.every((l) => /^\|.*\|$/.test(l)) && /^\|[-| ]+\|$/.test(lines[1])) {
        const cells = (l: string) => l.slice(1, -1).split('|').map((c) => c.trim());
        const head = cells(lines[0]).map((c) => `<th>${inline(c)}</th>`).join('');
        const body = lines.slice(2).map((l) => `<tr>${cells(l).map((c, i) => (i === 0 ? `<th>${inline(c)}</th>` : `<td>${inline(c)}</td>`)).join('')}</tr>`).join('');
        return `<table class="md-table"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
      }
      if (lines.every((l) => /^(- |\d+\. )/.test(l))) {
        const ordered = /^\d+\. /.test(lines[0]);
        const items = lines.map((l) => `<li>${inline(l.replace(/^(- |\d+\. )/, ''))}</li>`).join('');
        return ordered ? `<ol>${items}</ol>` : `<ul>${items}</ul>`;
      }
      const first = lines.findIndex((l) => /^- /.test(l));
      if (first > 0 && lines.slice(first).every((l) => /^- /.test(l))) {
        return `<p>${lines.slice(0, first).map(inline).join('<br>')}</p><ul>${lines.slice(first).map((l) => `<li>${inline(l.slice(2))}</li>`).join('')}</ul>`;
      }
      return `<p>${lines.map(inline).join('<br>')}</p>`;
    })
    .join('');
}

const norm = (s: string) => s.trim().replace(/\s+/g, ' ');

/** Commands that take over the screen or never end by themselves.
 *  A type step accepts these when they start, not when they end. */
function longRunning(line: string) {
  const w = norm(line).toLowerCase().split(' ');
  if (['help', 'get-help'].includes(w[0]) && w[0] === 'help') return true;
  if (w[0] === 'ping' && w.includes('-t')) return true;
  if (['less', 'more', 'man', 'nano', 'pico', 'vi', 'vim', 'ping', 'top', 'yes', 'watch'].includes(w[0])) return true;
  if (w[0] === 'cat' && w.length === 1) return true;
  if (w[0] === 'tail' && w.includes('-f')) return true;
  return false;
}

export type Feedback = { kind: 'ok' | 'err' | 'info'; text: string } | null;

/** tries before the hints of a task in a practice lesson open */
export const TRIES = 3;

export class LessonRunner {
  stepIdx = 0;
  runs: ExecRecord[] = [];
  keys: string[] = [];
  stepDone = false;
  finished = false;
  feedback: Feedback = null;
  hintIdx = 0;
  showSolution = false;
  quizPick: number | null = null;
  demoPlayed = false;
  /** steps of this run where the learner needed help: hint, solution, a wrong answer, a skip, many tries */
  struggled = new Set<number>();
  private advanceTimer: number | undefined;
  private execHook = (r: ExecRecord) => this.onExec(r);
  private startHook = (line: string) => this.onStart(line);
  /** a line already accepted when it started (full-screen programs) */
  private consumed: string | null = null;
  /** lines typed by "Run in terminal"; the last one completes the task */
  private solutionLines: string[] | null = null;

  constructor(
    public lesson: Lesson,
    public session: TermSession,
    public vars: Vars,
    private onChange: () => void,
    private onComplete: () => void,
  ) {}

  get step(): Step {
    return this.lesson.steps[this.stepIdx];
  }

  /** practice lesson: tries left before the hints open (0 = open) */
  get triesLeft(): number {
    if (!this.lesson.challenge || this.step?.kind !== 'task' || this.stepDone) return 0;
    return Math.max(0, TRIES - this.runs.filter((r) => r.line.trim()).length);
  }

  text(t: T) {
    return fill(tx(t), this.vars);
  }

  cmd(s: string) {
    return fill(s, this.vars);
  }

  begin() {
    const spec = { os: this.vars.os, user: this.vars.user, ps: this.session.spec.ps, unix: this.session.spec.unix };
    const fs = createFs(spec);
    addSampleFiles(fs, spec);
    const home = homeOf(spec);
    this.lesson.setup?.(fs, home, this.vars.os);
    this.session.restart(fs, this.lesson.cwd ? `${home}/${this.lesson.cwd}` : undefined);
    this.attach();
    this.stepIdx = 0;
    this.finished = false;
    this.struggled.clear();
    this.resetStep();
    this.onChange();
  }

  /** re-attach after the session restarted (exit) */
  attach() {
    const sh = this.session.sh;
    if (!sh.onExec.includes(this.execHook)) sh.onExec.push(this.execHook);
    if (!sh.onStart.includes(this.startHook)) sh.onStart.push(this.startHook);
  }

  dispose() {
    clearTimeout(this.advanceTimer);
    const sh = this.session.sh;
    sh.onExec = sh.onExec.filter((f) => f !== this.execHook);
    sh.onStart = sh.onStart.filter((f) => f !== this.startHook);
  }

  private resetStep() {
    this.runs = [];
    this.keys = [];
    this.stepDone = ['explain'].includes(this.step?.kind ?? '');
    this.feedback = null;
    this.hintIdx = 0;
    this.showSolution = false;
    this.quizPick = null;
    this.demoPlayed = false;
    this.solutionLines = null;
  }

  ctx(): CheckCtx {
    const sh = this.session.sh;
    const home = sh.opt.home;
    return {
      sh,
      last: this.runs[this.runs.length - 1] ?? null,
      runs: this.runs,
      keys: this.keys,
      home,
      os: this.vars.os,
      cwd: sh.cwd,
      exists: (p) => !!sh.fs.lookup(sh.abs(p.startsWith('/') ? p : `${home}/${p}`)) || !!sh.fs.lookup(sh.abs(p)),
      isDir: (p) => sh.fs.lookup(sh.abs(p.startsWith('/') ? p : `${home}/${p}`))?.type === 'dir' || sh.fs.lookup(sh.abs(p))?.type === 'dir',
      read: (p) => {
        try {
          return sh.fs.readFile(sh.abs(p.startsWith('/') ? p : `${home}/${p}`));
        } catch {
          return null;
        }
      },
    };
  }

  private success() {
    if (this.stepDone && this.step.kind !== 'demo') return;
    if (this.step.kind === 'task' && this.runs.filter((r) => r.line.trim()).length > TRIES + 1) this.struggled.add(this.stepIdx);
    this.stepDone = true;
    this.feedback = { kind: 'ok', text: 'wellDone' };
    this.onChange();
    clearTimeout(this.advanceTimer);
    this.advanceTimer = window.setTimeout(() => this.next(), 1100);
  }

  private matches(line: string) {
    return this.matchesStep(this.step, line);
  }

  private matchesStep(s: Step | undefined, line: string) {
    if (s?.kind !== 'type') return false;
    const want = [this.cmd(s.cmd), ...(s.accept ?? []).map((a) => this.cmd(a))].map(norm);
    if (this.vars.os === 'windows') return want.map((w) => w.toLowerCase()).includes(norm(line).toLowerCase());
    return want.includes(norm(line));
  }

  /** Type steps succeed as soon as the right line starts, so full-screen
   *  programs (less, nano, man) and long commands (ping) can continue. */
  onStart(line: string) {
    if (this.finished || !this.step || (this.session.sh as any).demo) return;
    if (longRunning(line)) this.early(line);
    if (this.step.kind === 'type' && !this.stepDone && longRunning(line) && this.matches(line)) {
      this.consumed = line;
      this.success();
    }
  }

  onExec(r: ExecRecord) {
    if (this.finished || !this.step) return;
    if (this.consumed !== null && r.line === this.consumed) {
      this.consumed = null;
      if (this.step.kind === 'type') this.runs.push(r);
      return;
    }
    if ((this.session.sh as any).demo && this.step.kind !== 'demo') return;
    this.early(r.line);
    const s = this.step;
    this.runs.push(r);
    if (s.kind === 'type') {
      if (this.matches(r.line)) this.success();
      else {
        this.feedback = { kind: 'err', text: 'tryAgain' };
        this.onChange();
      }
    } else if (s.kind === 'task') {
      let passed = false;
      try {
        passed = s.check(this.ctx());
      } catch {
        passed = false;
      }
      // the shown solution always passes: with the "Run it" button, and also when the learner
      // types it (all its lines, in order). A check that wants `./x.sh` on its own line must not
      // fail a learner who typed the solution `chmod +x x.sh && ./x.sh`.
      const sol = this.solutionLines ?? this.cmd(s.solution).split('\n').map(norm);
      if (!passed && r.code === 0 && norm(r.line) === sol[sol.length - 1] && sol.slice(0, -1).every((l) => this.runs.some((x) => norm(x.line) === l))) passed = true;
      if (passed) this.success();
      else if (r.line.trim()) {
        this.feedback = { kind: 'info', text: 'notYet' };
        this.onChange();
      }
    } else if (s.kind === 'demo') {
      this.stepDone = true;
      this.onChange();
    }
  }

  /** On an explain step the learner already typed the command of the next step:
   *  go to that step, so the run counts (before v1.41 the run was lost and the
   *  next step asked for the same command again). */
  private early(line: string) {
    const nxt = this.lesson.steps[this.stepIdx + 1];
    if (this.step?.kind !== 'explain' || nxt?.kind !== 'type' || !this.matchesStep(nxt, line)) return;
    this.next();
  }

  onKey(k: string) {
    if (this.finished || !this.step) return;
    this.keys.push(k);
    const s = this.step;
    if (s.kind === 'key') {
      const want = Array.isArray(s.key) ? s.key : [s.key];
      if (want.includes(k)) this.success();
    }
  }

  async playDemo() {
    const s = this.step;
    if (s.kind !== 'demo' && s.kind !== 'type') return;
    // the terminal waits for something else: the demo cannot start, so the button stays usable
    if (this.session.busy) return;
    this.demoPlayed = true;
    this.onChange();
    this.session.focus();
    await this.session.typeAndRun(this.cmd(s.cmd));
  }

  pick(i: number) {
    const s = this.step;
    if (s.kind !== 'quiz') return;
    this.quizPick = i;
    if (i === s.answer) {
      this.stepDone = true;
      this.feedback = { kind: 'ok', text: 'wellDone' };
    } else {
      this.feedback = { kind: 'err', text: 'wrong' };
      this.struggled.add(this.stepIdx);
    }
    this.onChange();
  }

  hint() {
    const s = this.step;
    if (s.kind !== 'task') return;
    this.hintIdx = Math.min(this.hintIdx + 1, s.hints.length);
    this.struggled.add(this.stepIdx);
    this.onChange();
  }

  solution() {
    this.showSolution = true;
    this.struggled.add(this.stepIdx);
    this.onChange();
  }

  async runSolution() {
    const s = this.step;
    if (s.kind !== 'task') return;
    this.session.focus();
    this.solutionLines = this.cmd(s.solution).split('\n').map(norm);
    for (const part of this.cmd(s.solution).split('\n')) await this.session.typeAndRun(part, 35, false);
  }

  next() {
    clearTimeout(this.advanceTimer);
    if (this.stepIdx >= this.lesson.steps.length - 1) {
      this.finished = true;
      this.feedback = null;
      this.onComplete();
      this.onChange();
      return;
    }
    this.stepIdx++;
    this.resetStep();
    this.onChange();
    this.session.focus();
  }

  prev() {
    clearTimeout(this.advanceTimer);
    if (this.stepIdx === 0) return;
    this.stepIdx--;
    this.resetStep();
    this.stepDone = true;
    this.onChange();
  }

  skip() {
    if (this.step?.kind === 'task' || this.step?.kind === 'quiz') this.struggled.add(this.stepIdx);
    this.stepDone = true;
    this.next();
  }
}
