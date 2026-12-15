import { enroll, grade, dueItems, order, hardCount, DAY, HARD_WAIT, INTERVALS, type ReviewItem } from '../lessons/review';
import { t, tx, setLang, lang, Key } from '../i18n';
import { TermSession } from '../term/session';
import { waitFonts } from './fonts';
import type { Lab, LabState } from '../lab/lab';
import { PROFILES, profileById, defaultProfile, SHELLS, Profile } from '../term/profiles';
import { hostOf } from './distros';
import { createFs, addSampleFiles, homeOf, hostName, OsId } from '../shell/setup';
import { VFS } from '../shell/vfs';
import { modulesFor, loadLessons, NEXT_MODULES } from '../lessons/curriculum';
import { loadEngine, E } from '../engines';
import type { Lesson, Module } from '../lessons/types';
import { LessonRunner, md, fill } from '../lessons/engine';
import { explainError, familyOf } from '../lessons/errhelp';
import { explainLine, explainPwsh, explainCmd, explainNu, type Part } from '../lessons/explain';
import { note, entries, asText, deck, isRight, type Card } from '../lessons/notebook';
import { Settings, Track, save, clearAll, loadFs, saveFs, dropFs, exportBackup, importBackup } from './store';
import { onboarding } from './onboarding';
import { h } from './dom';

type Fam = 'posix' | 'pwsh' | 'cmd' | 'nu';

/** first module for each level (0 = beginner) */
const levelStart = (track: Track, level: number) => (track === 'windows' ? ['w0', 'w4', 'w6'] : track === 'cmd' ? ['c0', 'c3', 'c6'] : track === 'sh' ? ['s0', 's2', 's4'] : track === 'fish' ? ['f0', 'f2', 'f4'] : track === 'nu' ? ['n0', 'n2', 'n4'] : track === 'gitbash' ? ['g0', 'g1', 'g2'] : track === 'wsl' ? ['wsl0', 'm4', 'm7'] : track === 'arch' ? ['arch0', 'm4', 'm7'] : track === 'freebsd' ? ['bsd0', 'bsd1', 'bsd2'] : track === 'tcsh' ? ['tc0', 'tc1', 'tc2'] : track === 'openbsd' ? ['ob0', 'ob1', 'ob2'] : track === 'alpine' ? ['al0', 'al1', 'al2'] : track === 'fedora' ? ['fed0', 'm4', 'm7'] : ['m0', 'm4', 'm7'])[level];
/** the lesson path for an OS and its profile: cmd.exe has its own lessons */
const trackOf = (os: OsId, profile?: string): Track => {
  const p = profile ? profileById(profile) : null;
  if (os === 'windows' && p?.ps === 'cmd') return 'cmd';
  if (os === 'linux' && p?.unix) return p.unix;
  return os;
};

/** load the shell and the lessons of a path before the app uses them */
async function prepare(os: OsId, profile: string) {
  const p = profileById(profile);
  const prof = p.os === os ? p : profileById(defaultProfile(os));
  await Promise.all([loadEngine({ os, unix: prof.unix }), loadLessons(trackOf(os, prof.id))]);
}

const HINTS: Record<string, Key> = {
  'demo-typing': 'busyTyping',
  'hidden-input': 'hiddenInput',
  'paste-linux': 'hintPasteLinux',
  'paste-mac': 'hintPasteMac',
  'paste-mintty': 'hintPasteMintty',
  'copy-linux': 'hintCopyLinux',
  'copy-mac': 'hintCopyMac',
};

/** keys that a lesson can ask for, shown as keyboard caps */
function kbd(label: string) {
  return h('span', { class: 'kbd-row' }, ...label.split('+').map((k, i) => [i ? h('span', { class: 'plus' }, '+') : null, h('kbd', {}, k)]).flat());
}

export class App {
  s: Settings;
  session!: TermSession;
  runner: LessonRunner | null = null;
  private root: HTMLElement;
  private els!: {
    top: HTMLElement;
    panel: HTMLElement;
    desk: HTMLElement;
    win: HTMLElement;
    title: HTMLElement;
    termHost: HTMLElement;
    drawer: HTMLElement;
    keys: HTMLElement;
  };
  private saveTimer: number | undefined;
  private toastTimer: number | undefined;

  constructor(root: HTMLElement, s: Settings) {
    this.root = root;
    this.s = s;
    setLang(s.lang);
  }

  /** s: the saved settings; r: the answers of the onboarding (first visit), which main.ts shows before this module loads */
  static async boot(root: HTMLElement, s: Settings | null, r?: Awaited<ReturnType<typeof onboarding>>) {
    if (!s) {
      const a = r ?? (await onboarding(root, null));
      s = { lang: a.lang, os: a.os, level: a.level, user: a.user, profile: a.profile ?? defaultProfile(a.os), mode: 'lessons', done: {}, current: {}, review: {} };
      const tr = trackOf(a.os, s.profile);
      await prepare(a.os, s.profile);
      const start = modulesFor(tr).find((m) => m.id === levelStart(tr, a.level)) ?? modulesFor(tr)[0];
      s.current[tr] = start.lessons[0].id;
      save(s);
    }
    await Promise.all([waitFonts(profileById(s.profile).fontFamily), prepare(s.os, s.profile)]);
    const app = new App(root, s);
    app.mount();
    return app;
  }

  get os(): OsId {
    return this.s.os;
  }
  /** the real Linux lab (v86): made on the first visit of its tab, kept while the page is open */
  private lab: Lab | null = null;
  private labOn = false;
  private labRo: ResizeObserver | null = null;
  private labState: { s: LabState | 'idle'; info?: string } = { s: 'idle' };
  private labHost = h('div', { class: 'lab-host', hidden: true });
  /** the open review: its questions, the current one, the picked option, the right answers */
  /** the error explainer: one box that each panel view shows below its text */
  private helpBox = h('div', { class: 'errhelp', role: 'status', 'aria-live': 'polite', hidden: true });
  /** the panel view the shown help belongs to; another view hides it */
  private helpKey = '';

  private panelKey(): string {
    if (this.s.mode === 'sandbox') return 'sandbox';
    if (this.rev) return `rev:${this.rev.i}`;
    return this.runner ? `${this.runner.lesson.id}:${this.runner.stepIdx}` : '';
  }

  /** narrow screens: the boxes are below the terminal; this line under the terminal says that one is there */
  private peek = h('button', { class: 'peek', type: 'button', hidden: true, onclick: () => this.peekTarget()?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }) as HTMLButtonElement;

  private peekTarget(): HTMLElement | null {
    return !this.helpBox.hidden && this.helpBox.isConnected ? this.helpBox : !this.lineBox.hidden && this.lineBox.isConnected ? this.lineBox : null;
  }

  private peekKind: 'peekErr' | 'peekLine' | null = null;

  private setPeek(kind: 'peekErr' | 'peekLine' | null, text = '') {
    this.peekKind = kind;
    const plain = text.replace(/[`*_]/g, '').replace(/\s+/g, ' ').trim();
    const first = plain.match(/^.*?[.!?](\s|$)/)?.[0].trim() ?? plain;
    this.peek.hidden = !kind;
    this.peek.textContent = kind ? t(kind).replace('{s}', first.length > 90 ? first.slice(0, 89) + '…' : first) : '';
  }

  private showHelp(text: string | null) {
    this.helpKey = this.panelKey();
    if (text) this.setPeek('peekErr', text);
    else if (this.peekKind === 'peekErr') this.setPeek(null);
    this.helpBox.hidden = !text;
    this.helpBox.replaceChildren(...(text ? [h('strong', {}, t('errHelpHead')), h('div', { class: 'md', html: md(text) })] : []));
  }

  /** sandbox: what the last line did, part by part (POSIX-style shells) */
  private lineBox = h('div', { class: 'linehelp', hidden: true });

  private explainer(fam: Fam): (line: string) => Part[] {
    return fam === 'pwsh' ? explainPwsh : fam === 'cmd' ? explainCmd : fam === 'nu' ? explainNu : explainLine;
  }

  private showLine(line: string | null, fam: Fam = 'posix') {
    const parts = line ? this.explainer(fam)(line).slice(0, 14) : [];
    const c = parts.find((p) => p.kind === 'cmd');
    if (c) this.setPeek('peekLine', `${c.text}: ${tx(c.info)}`);
    else if (this.helpBox.hidden) this.setPeek(null);
    this.lineBox.hidden = !parts.length;
    this.lineBox.replaceChildren(
      ...(parts.length
        ? [
            h('strong', {}, t('lineHelpHead')),
            h('dl', {}, ...parts.flatMap((p) => [h('dt', { class: `k-${p.kind}` }, h('code', {}, p.text)), h('dd', { class: 'md', html: md(tx(p.info)) })])),
          ]
        : []),
    );
  }

  private help(): HTMLElement {
    if (this.helpKey !== this.panelKey()) this.showHelp(null);
    return this.helpBox;
  }

  private rev: {
    items: ReviewItem[];
    i: number;
    /** the picked option of a question */
    pick: number | null;
    /** the result of the current item, once known */
    result: 'right' | 'wrong' | null;
    right: number;
    /** a task item changed the terminal: the lesson starts again at the end */
    touched: boolean;
  } | null = null;
  /** the sticky Ctrl button of the key bar */
  private ctrlKey: HTMLElement | null = null;
  /** the look of a text console while one is on the screen */
  private look: Profile | null = null;

  get profile(): Profile {
    const p = profileById(this.s.profile);
    return p.os === this.os ? p : profileById(defaultProfile(this.os));
  }
  get track(): Track {
    return trackOf(this.os, this.profile.id);
  }
  /** the key of the saved sandbox files: WSL and Git Bash have their own */
  get fsKey(): string {
    const u = this.profile.unix;
    return u === 'wsl' || u === 'gitbash' || u === 'arch' || u === 'fedora' || u === 'freebsd' || u === 'tcsh' || u === 'openbsd' || u === 'alpine' ? u : this.os;
  }
  get modules(): Module[] {
    return modulesFor(this.track);
  }
  get vars() {
    const unix = this.profile.unix;
    return { user: this.s.user, host: hostName(this.os, unix), home: homeOf({ os: this.os, user: this.s.user, unix }), os: this.os };
  }

  private persist() {
    save(this.s);
  }

  // ---------------------------------------------------------------- layout
  mount() {
    const termHost = h('div', { class: 'term-host' });
    const title = h('div', { class: 'win-title' });
    const win = h('div', { class: 'win' });
    const desk = h('div', { class: 'desk' }, win);
    const panel = h('aside', { class: 'panel' });
    const top = h('header', { class: 'top' });
    const drawer = h('div', { class: 'drawer hidden' });
    const keys = h('div', { class: 'keybar' });
    this.els = { top, panel, desk, win, title, termHost, drawer, keys };
    this.root.replaceChildren(top, h('main', { class: 'main' }, panel, h('section', { class: 'stage' }, desk, this.labHost, this.peek, keys)), drawer);
    this.renderChrome();
    this.session = new TermSession(termHost, this.profile, { os: this.os, user: this.s.user }, {
      onTitle: (tt) => (title.textContent = tt),
      onKey: (k) => this.onKey(k),
      onExit: () => this.onExit(),
      onBell: () => this.bell(),
      onHint: (id) => HINTS[id] && this.toast(t(HINTS[id])),
      onMenu: (x, y, sel) => this.menu(x, y, sel),
      onCtrl: (on) => {
        this.ctrlKey?.classList.toggle('on', on);
        this.ctrlKey?.setAttribute('aria-pressed', String(on));
      },
      onLeave: (back) => {
        const zone = back ? this.els.top : this.els.panel;
        const first = zone.querySelector<HTMLElement>('button:not([disabled]), select, a[href], input, [tabindex="0"]');
        (first ?? zone).focus();
      },
      onExec: (r, sh) => {
        const x = explainError(r, sh);
        this.showHelp(x ? tx(x.text) : null);
        const fam = E.nu && sh instanceof E.nu.NuShell ? 'nu' : familyOf(sh);
        if (this.s.mode === 'sandbox') this.showLine(!x && r.code === 0 ? r.line : null, fam);
        // the notebook keeps the commands the learner ran, not the ones a demo typed
        if (!x && r.code === 0 && !(sh as any).demo && r.line.trim() && note((this.s.notebook ??= {}), this.track, r.line, this.explainer(fam)(r.line)).length) this.persist();
      },
      onConsole: (look) => {
        this.look = look;
        this.renderChrome();
        // the window is built again: the keyboard stays in the terminal
        this.session.focus();
      },
    });
    new ResizeObserver(() => this.session.fitNow()).observe(termHost);
    // screen readers hear how to leave the terminal
    const help = h('p', { id: 'term-help', class: 'sr-only' }, t('termLeave'));
    this.els.desk.before(help);
    termHost.querySelector('textarea')?.setAttribute('aria-describedby', 'term-help');
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.closeOverlays();
    });
    // the learner clicked outside the terminal and types: the keys go to the terminal, not nowhere
    document.addEventListener('keydown', (e) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      if (e.key.length !== 1 || e.key === ' ') return;
      const el = e.target as HTMLElement;
      if (el.closest('input, textarea, select, [contenteditable], .modal-wrap, .ctx, .term-host')) return;
      if (this.labOn || document.querySelector('.modal-wrap') || !this.els.drawer.classList.contains('hidden')) return;
      e.preventDefault();
      this.session.focus();
      this.session.input(e.key);
    }, true);
    document.addEventListener('click', (e) => {
      const m = document.querySelector('.ctx');
      if (m && !m.contains(e.target as Node)) m.remove();
    });
    this.renderTop();
    this.renderKeys();
    this.enterMode();
  }

  private renderTop() {
    const { top } = this.els;
    const profSel = h('select', { class: 'sel', title: t('terminal'), 'aria-label': t('terminal') }) as HTMLSelectElement;
    const sorted = [...PROFILES].sort((a, b) => a.rank - b.rank);
    // v1.41: the windows of this computer first; the others in their own group
    const here = hostOf(this.profile);
    const HOST: Record<string, string> = { linux: 'Linux', windows: 'Windows', macos: 'macOS', bsd: 'BSD' };
    const mine = h('optgroup', { label: t('winHere').replace('{os}', HOST[here]) }) as HTMLOptGroupElement;
    const other = h('optgroup', { label: t('winOther') }) as HTMLOptGroupElement;
    for (const p of sorted) {
      const usable = p.status === 'ready' && p.os === this.os;
      const host = hostOf(p);
      const label = p.status === 'soon' ? `${p.name} — ${t('soon')} (${p.release})` : host !== here ? `${p.name} (${HOST[host]})` : p.name;
      const o = h('option', { value: p.id, disabled: !usable && p.status === 'soon' }, label) as HTMLOptionElement;
      if (p.id === this.profile.id) o.selected = true;
      (host === here ? mine : other).append(o);
    }
    profSel.append(mine, other);
    profSel.onchange = async () => {
      const p = profileById(profSel.value);
      if (p.os !== this.os) {
        void this.switchOs(p.os as OsId, p.id);
        return;
      }
      await prepare(this.os, p.id);
      // PowerShell 7 and Windows PowerShell 5.1 are different programs: start the new one
      const restart = (p.os === 'windows' && p.ps !== this.session.spec.ps) || p.unix !== this.session.spec.unix;
      if (restart) this.flushSandbox();
      this.s.profile = p.id;
      this.persist();
      this.renderChrome();
      this.session.spec = { ...this.session.spec, ps: p.ps, unix: p.unix };
      this.session.setProfile(p);
      this.renderKeys();
      if (restart) {
        this.renderPanel();
        this.enterMode();
      }
    };
    const pathSel = h(
      'select',
      { class: 'sel', 'aria-label': t('path') },
      h('option', { value: 'linux' }, t('pathLinux')),
      h('option', { value: 'sh' }, t('pathSh')),
      PROFILES.some((p) => p.id === 'gnome-fish' && p.status === 'ready') ? h('option', { value: 'fish' }, t('pathFish')) : null,
      PROFILES.some((p) => p.id === 'gnome-nu' && p.status === 'ready') ? h('option', { value: 'nu' }, t('pathNu')) : null,
      h('option', { value: 'arch' }, t('pathArch')),
      h('option', { value: 'fedora' }, t('pathFedora')),
      h('option', { value: 'freebsd' }, t('pathFreeBsd')),
      h('option', { value: 'tcsh' }, t('pathTcsh')),
      h('option', { value: 'openbsd' }, t('pathOpenBsd')),
      h('option', { value: 'alpine' }, t('pathAlpine')),
      h('option', { value: 'wsl' }, t('pathWsl')),
      h('option', { value: 'gitbash' }, t('pathGitBash')),
      h('option', { value: 'macos' }, t('pathMac')),
      h('option', { value: 'windows' }, t('pathWin')),
      h('option', { value: 'cmd' }, t('pathCmd')),
    ) as HTMLSelectElement;
    pathSel.value = this.track;
    pathSel.onchange = () => {
      // a learning path is an OS plus, for some, the window that runs another shell
      const v = pathSel.value as Track;
      const map: Record<Track, [OsId, string | undefined]> = { linux: ['linux', undefined], sh: ['linux', 'gnome-sh'], fish: ['linux', 'gnome-fish'], nu: ['linux', 'gnome-nu'], wsl: ['linux', 'wt-wsl'], gitbash: ['linux', 'mintty'], arch: ['linux', 'kgx-arch'], fedora: ['linux', 'ptyxis-fedora'], freebsd: ['linux', 'vt-freebsd'], tcsh: ['linux', 'vt-tcsh'], openbsd: ['linux', 'wscons-openbsd'], alpine: ['linux', 'gnome-alpine'], macos: ['macos', undefined], windows: ['windows', undefined], cmd: ['windows', 'wt-cmd'] };
      const [os, prof] = map[v];
      void this.switchOs(os, prof);
    };

    const tab = (mode: Settings['mode'], label: string) =>
      h('button', { class: `tab${this.s.mode === mode && !this.labOn ? ' on' : ''}`, type: 'button', onclick: () => (this.labOn ? this.closeLab(mode) : this.setMode(mode)) }, label);

    top.replaceChildren(
      h('div', { class: 'brand' }, h('span', { class: 'logo-mark' }, '>_'), h('h1', { class: 'brand-name' }, 'Terminal Kadıköy')),
      h('nav', { class: 'tabs' }, tab('lessons', t('lessons')), tab('sandbox', t('sandbox')), h('button', { class: `tab${this.labOn ? ' on' : ''}`, type: 'button', onclick: () => this.openLab() }, t('labTab'))),
      h('div', { class: 'spacer' }),
      h('label', { class: 'field' }, h('span', {}, t('path')), pathSel),
      h('label', { class: 'field' }, h('span', {}, t('terminal')), profSel),
      h('button', { class: 'btn ghost small', type: 'button', onclick: () => this.toggleLang() }, lang() === 'tr' ? 'EN' : 'TR'),
      h('button', { class: 'btn ghost small', type: 'button', onclick: () => this.notebook() }, t('notebook')),
      h('button', { class: 'btn ghost small', type: 'button', onclick: () => this.roadmap() }, t('roadmap')),
      h('button', { class: 'btn ghost small', type: 'button', onclick: () => this.settings() }, t('settings')),
    );
  }

  private renderChrome() {
    // a Linux text console fills the screen: its look replaces the window's
    const p = this.look ?? this.profile;
    const { win, title, termHost, desk } = this.els;
    desk.className = `desk wp-${p.wallpaper}`;
    win.className = `win chrome-${p.chrome}${p.dark ? ' dark' : ' light'}`;
    win.style.setProperty('--term-bg', String(p.theme.background));
    const ico = (name: string) => h('span', { class: `ico ico-${name}`, 'aria-hidden': 'true' });
    let bar: HTMLElement;
    switch (p.chrome) {
      case 'mac':
      case 'iterm':
        bar = h('div', { class: 'bar' }, h('div', { class: 'lights' }, h('i', { class: 'r' }), h('i', { class: 'y' }), h('i', { class: 'g' })), title, h('span', { class: 'bar-pad' }));
        break;
      case 'gnome':
      case 'ptyxis':
      case 'kgx':
        bar = h(
          'div',
          { class: 'bar' },
          h('div', { class: 'hb-left' }, h('span', { class: 'hb-btn', 'aria-hidden': 'true' }, ico('newtab'))),
          title,
          h('div', { class: 'hb-right' }, h('span', { class: 'hb-btn', 'aria-hidden': 'true' }, ico('search')), h('span', { class: 'hb-btn', 'aria-hidden': 'true' }, ico('menu')), h('span', { class: 'wctl' }, h('i', { class: 'min' }), h('i', { class: 'max' }), h('i', { class: 'close' }))),
        );
        break;
      case 'konsole':
        bar = h(
          'div',
          { class: 'bar-wrap' },
          h('div', { class: 'bar' }, h('span', { class: 'kicon' }, '>_'), title, h('span', { class: 'wctl kde' }, h('i', { class: 'min' }), h('i', { class: 'max' }), h('i', { class: 'close' }))),
          h('div', { class: 'ktools' }, ...['New Tab', 'Split View', 'Copy', 'Paste', 'Find'].map((x) => h('span', {}, x))),
        );
        break;
      case 'wezterm':
        bar = h('div', { class: 'bar' }, h('span', { class: 'wz-tab' }, '1: bash'), h('span', { class: 'wz-plus' }, '+'), h('span', { class: 'bar-pad' }), title);
        break;
      case 'xterm':
        bar = h('div', { class: 'bar' }, title, h('span', { class: 'wctl x' }, h('i', { class: 'min' }), h('i', { class: 'max' }), h('i', { class: 'close' })));
        break;
      case 'wt':
        // Windows Terminal: tabs in the title bar, + and the dropdown, then the window buttons
        bar = h(
          'div',
          { class: 'bar' },
          h('div', { class: 'wt-tab' }, h('span', { class: `wt-ico${p.ps === '5' ? ' v5' : p.ps === 'cmd' ? ' cmd' : p.unix === 'wsl' ? ' wsl' : ''}`, 'aria-hidden': 'true' }), title, h('span', { class: 'wt-x', 'aria-hidden': 'true' }, '✕')),
          h('span', { class: 'wt-new', 'aria-hidden': 'true' }, '+'),
          h('span', { class: 'wt-drop', 'aria-hidden': 'true' }, '⌄'),
          h('span', { class: 'bar-pad' }),
          h('span', { class: 'wctl w11' }, h('i', { class: 'min' }), h('i', { class: 'max' }), h('i', { class: 'close' })),
        );
        break;
      case 'mintty':
        // MinTTY: a plain Windows 11 title bar with the Git icon
        bar = h('div', { class: 'bar' }, h('span', { class: 'wt-ico git', 'aria-hidden': 'true' }), title, h('span', { class: 'bar-pad' }), h('span', { class: 'wctl w11' }, h('i', { class: 'min' }), h('i', { class: 'max' }), h('i', { class: 'close' })));
        break;
      case 'conhost':
        bar = h('div', { class: 'bar' }, h('span', { class: `wt-ico ${p.ps === 'cmd' ? 'cmd' : 'v5'}`, 'aria-hidden': 'true' }), title, h('span', { class: 'bar-pad' }), h('span', { class: 'wctl w11' }, h('i', { class: 'min' }), h('i', { class: 'max' }), h('i', { class: 'close' })));
        break;
      case 'vscode':
        // the bottom panel of VS Code: the panel tabs, then the shell name and the terminal buttons
        bar = h(
          'div',
          { class: 'bar' },
          h('div', { class: 'vsc-tabs' }, ...['PROBLEMS', 'OUTPUT', 'DEBUG CONSOLE', 'TERMINAL', 'PORTS'].map((x) => h('span', { class: x === 'TERMINAL' ? 'on' : '' }, x))),
          h('span', { class: 'bar-pad' }),
          h('span', { class: 'vsc-shell' }, p.os === 'macos' ? 'zsh' : 'bash'),
          h('span', { class: 'vsc-btn', 'aria-hidden': 'true' }, '+'),
          h('span', { class: 'vsc-btn', 'aria-hidden': 'true' }, '⌄'),
          h('span', { class: 'vsc-btn', 'aria-hidden': 'true' }, '◫'),
          h('span', { class: 'vsc-btn', 'aria-hidden': 'true' }, '🗑'),
          h('span', { class: 'vsc-btn', 'aria-hidden': 'true' }, '✕'),
          h('span', { class: 'sr-only' }, title),
        );
        break;
      case 'vt':
        // a text console has no window: the title is kept only for screen readers
        bar = h('div', { class: 'bar sr-only' }, title);
        break;
      default:
        bar = h('div', { class: 'bar' }, p.os === 'macos' ? h('div', { class: 'lights' }, h('i', { class: 'r' }), h('i', { class: 'y' }), h('i', { class: 'g' })) : null, title, h('span', { class: 'bar-pad' }));
    }
    win.replaceChildren(bar, h('div', { class: 'term-pad' }, termHost));
  }

  private renderKeys() {
    const k = (label: string, seq: string) =>
      h(
        'button',
        {
          type: 'button',
          class: 'kb',
          onmousedown: (e: Event) => e.preventDefault(),
          onclick: () => {
            this.session.input(seq);
            this.session.focus();
          },
        },
        label,
      );
    // a sticky Ctrl: tap it, then a letter (Ctrl+C, Ctrl+R, ...)
    const ctrl = k('Ctrl', '');
    ctrl.setAttribute('aria-pressed', 'false');
    ctrl.onclick = () => {
      this.session.ctrlArmed = !this.session.ctrlArmed;
      ctrl.classList.toggle('on', this.session.ctrlArmed);
      ctrl.setAttribute('aria-pressed', String(this.session.ctrlArmed));
      this.session.focus();
    };
    this.ctrlKey = ctrl;
    this.els.keys.replaceChildren(
      ctrl,
      k('Tab', '\t'),
      k('Esc', '\x1b'),
      k('Ctrl+C', '\x03'),
      this.os === 'windows' ? k('Shift+Tab', '\x1b[Z') : k('Ctrl+D', '\x04'),
      k('Ctrl+L', '\x0c'),
      k('Ctrl+R', '\x12'),
      k('←', '\x1b[D'),
      k('→', '\x1b[C'),
      k('↑', '\x1b[A'),
      k('↓', '\x1b[B'),
    );
    // on a Linux computer, Ctrl+Alt+F3 does not reach the browser: these buttons send it
    if (this.session.hasConsoles)
      for (const n of [3, 2]) {
        const b = k(`Ctrl+Alt+F${n}`, '');
        b.onclick = () => {
          this.session.consoleKey(n);
          this.session.focus();
        };
        this.els.keys.append(b);
      }
  }

  // ---------------------------------------------------------------- real Linux lab
  private openLab() {
    if (this.labOn) return;
    this.labOn = true;
    this.setPeek(null);
    this.els.desk.hidden = true;
    this.els.keys.hidden = true;
    this.labHost.hidden = false;
    if (!this.lab) this.labHost.replaceChildren(h('div', { class: 'lab-empty' }, h('p', {}, t('labIdle')), h('button', { class: 'btn primary', type: 'button', onclick: () => void this.startLab() }, t('labStart'))));
    this.renderTop();
    this.renderPanel();
    this.lab?.fitNow();
    this.lab?.focus();
  }

  /** back to the lessons or the sandbox; the lab keeps running */
  private closeLab(mode: Settings['mode']) {
    this.labOn = false;
    this.labHost.hidden = true;
    this.els.desk.hidden = false;
    this.els.keys.hidden = false;
    if (this.s.mode !== mode) return this.setMode(mode);
    this.renderTop();
    this.renderPanel();
    this.session.fitNow();
    this.session.focus();
  }

  private async startLab() {
    this.lab?.dispose();
    const { Lab } = await import('../lab/lab');
    const term = h('div', { class: 'lab-term' });
    const p = profileById(defaultProfile('linux'));
    this.labHost.replaceChildren(h('div', { class: 'lab-win', style: `--term-bg:${p.theme.background}` }, h('div', { class: 'lab-bar' }, `${this.s.user}@kadikoy-lab: ~`), term));
    this.lab = new Lab(term, p, this.s.user, (st, info) => {
      this.labState = { s: st, info };
      this.labStatus();
      if (st === 'booting') this.renderLabPanel();
    });
    this.labRo?.disconnect();
    this.labRo = new ResizeObserver(() => this.lab?.fitNow());
    this.labRo.observe(term);
    this.lab.focus();
    void this.lab.start();
  }

  /** the status line only, so that the panel does not flicker while the files load */
  private labStatus() {
    const el = this.els.panel.querySelector('.lab-status');
    if (el) el.textContent = this.labText();
  }

  private labText(): string {
    const { s, info } = this.labState;
    if (s === 'loading') return t('labLoading').replace('{n}', info ?? '0');
    if (s === 'booting') return t('labBooting');
    if (s === 'ready') return t('labReady');
    if (s === 'error') return t('labError') + (info ? ` (${info})` : '');
    return t('labIdle');
  }

  private renderLabPanel() {
    const started = this.labState.s !== 'idle';
    this.els.panel.replaceChildren(
      h('div', { class: 'p-head' }, h('h2', {}, t('labTitle'))),
      h('div', { class: 'p-body md', html: md(t('labIntro')) }),
      h('p', { class: 'lab-status', role: 'status' }, this.labText()),
      h(
        'div',
        { class: 'p-actions' },
        h('button', { class: started ? 'btn ghost' : 'btn primary', type: 'button', onclick: () => void this.startLab() }, t(started ? 'labRestart' : 'labStart')),
      ),
      h('details', { class: 'lab-src' }, h('summary', {}, t('labSourcesTitle')), h('div', { class: 'md', html: md(t('labSources')) })),
    );
  }

  // ---------------------------------------------------------------- modes
  private setMode(m: Settings['mode']) {
    if (this.s.mode === m) return;
    this.s.mode = m;
    this.persist();
    this.renderTop();
    this.enterMode();
  }

  private enterMode() {
    this.runner?.dispose();
    this.runner = null;
    this.setPeek(null);
    if (this.s.mode === 'sandbox') this.startSandbox();
    else this.openLesson(this.s.current[this.track] ?? this.modules[0].lessons[0].id);
  }

  private async switchOs(os: OsId, profile?: string) {
    await prepare(os, profile ?? defaultProfile(os));
    if (this.s.mode === 'sandbox') this.flushSandbox();
    this.s.os = os;
    this.s.profile = profile ?? defaultProfile(os);
    this.persist();
    this.runner?.dispose();
    this.runner = null;
    this.session.spec = { os, user: this.s.user, ps: this.profile.ps, unix: this.profile.unix };
    this.renderChrome();
    this.session.setProfile(this.profile);
    this.renderTop();
    this.renderKeys();
    this.enterMode();
  }

  private toggleLang() {
    this.s.lang = lang() === 'tr' ? 'en' : 'tr';
    setLang(this.s.lang);
    this.persist();
    this.renderTop();
    this.renderPanel();
  }

  // ---------------------------------------------------------------- sandbox
  private sandboxFs(): VFS {
    // WSL and Git Bash keep their own files (other folders, other computer)
    const unix = this.profile.unix;
    const spec = { os: this.os, user: this.s.user, unix };
    const data = loadFs(this.fsKey, this.s.user);
    if (data) {
      try {
        const fs = VFS.fromJSON(data);
        fs.user = this.s.user;
        fs.group = this.s.user;
        return fs;
      } catch {
        /* fall through */
      }
    }
    const fs = createFs(spec);
    addSampleFiles(fs, spec);
    return fs;
  }

  private sandboxHook = () => {
    clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => this.flushSandbox(), 400);
  };

  private flushSandbox() {
    clearTimeout(this.saveTimer);
    if (this.s.mode === 'sandbox' && this.session.sh) saveFs(this.fsKey, this.s.user, this.session.sh.fs.toJSON());
  }

  private startSandbox() {
    this.rev = null;
    this.session.restart(this.sandboxFs());
    this.session.sh.onExec.push(this.sandboxHook);
    this.renderPanel();
    this.session.focus();
  }

  // ---------------------------------------------------------------- lessons
  private findLesson(id: string): { mod: Module; lesson: Lesson; mi: number; li: number } | null {
    const mods = this.modules;
    for (let mi = 0; mi < mods.length; mi++) {
      const li = mods[mi].lessons.findIndex((l) => l.id === id);
      if (li >= 0) return { mod: mods[mi], lesson: mods[mi].lessons[li], mi, li };
    }
    return null;
  }

  private nextLessonId(id: string): string | null {
    const all = this.modules.flatMap((m) => m.lessons.map((l) => l.id));
    const i = all.indexOf(id);
    return i >= 0 && i < all.length - 1 ? all[i + 1] : null;
  }

  openLesson(id: string) {
    const found = this.findLesson(id) ?? this.findLesson(this.modules[0].lessons[0].id)!;
    this.runner?.dispose();
    this.rev = null;
    this.s.current[this.track] = found.lesson.id;
    this.persist();
    this.runner = new LessonRunner(
      found.lesson,
      this.session,
      this.vars,
      () => this.renderPanel(),
      () => {
        this.s.done[`${this.track}:${found.lesson.id}`] = true;
        enroll(this.s.review, this.track, found.lesson, Date.now() + DAY, this.runner?.struggled, Date.now() + HARD_WAIT);
        this.persist();
      },
    );
    this.runner.begin();
    this.closeOverlays();
    this.session.focus();
  }

  private onKey(k: string) {
    if (k === 'restart') {
      const fs = this.session.sh.fs;
      this.session.restart(fs);
      if (this.s.mode === 'sandbox') this.session.sh.onExec.push(this.sandboxHook);
      this.runner?.attach();
      this.els.win.classList.remove('ended');
      return;
    }
    this.runner?.onKey(k);
  }

  private onExit() {
    this.els.win.classList.add('ended');
    this.toast(t('exited'));
  }

  private bell() {
    this.els.win.classList.remove('flash');
    void this.els.win.offsetWidth;
    this.els.win.classList.add('flash');
  }

  /** true if the terminal can take a demo or a solution; if not, say why */
  private ready(): boolean {
    const b = this.session.busy;
    if (!b) return true;
    const key: Record<string, Key> = { typing: 'busyTyping', running: 'busyRunning', read: 'busyRead', pager: 'busyPager', editor: 'busyEditor', exited: 'busyExited', search: 'busySearch', pending: 'busyPending' };
    this.toast(t(key[b]));
    this.session.focus();
    return false;
  }

  /** a click on Continue before the step is done: say what to do first */
  private nudge(kind: string, btn: HTMLElement) {
    const key: Record<string, Key> = { type: 'waitType', task: 'waitTask', quiz: 'waitQuiz', demo: 'waitDemo', key: 'waitKey' };
    const box = btn.closest('.panel, .modal')?.querySelector('.nudge') ?? h('p', { class: 'nudge', role: 'status' });
    box.textContent = t(key[kind] ?? 'waitType');
    if (!box.isConnected) btn.closest('.p-actions')?.before(box);
    btn.classList.remove('shake');
    void btn.offsetWidth;
    btn.classList.add('shake');
    if (kind !== 'quiz') this.session.focus();
  }

  private toast(msg: string) {
    document.querySelector('.toast')?.remove();
    const el = h('div', { class: 'toast', role: 'status' }, msg);
    document.body.append(el);
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => el.remove(), 5200);
  }

  // ---------------------------------------------------------------- side panel
  renderPanel() {
    const { panel } = this.els;
    if (this.labOn) return this.renderLabPanel();
    if (this.s.mode === 'sandbox') {
      panel.replaceChildren(
        h('div', { class: 'p-head' }, h('h2', {}, t('sandbox'))),
        h('div', { class: 'p-body md', html: md(t(this.track === 'cmd' ? 'sandboxIntroCmd' : this.track === 'sh' ? 'sandboxIntroSh' : this.track === 'fish' ? 'sandboxIntroFish' : this.track === 'nu' ? 'sandboxIntroNu' : this.track === 'wsl' ? 'sandboxIntroWsl' : this.track === 'gitbash' ? 'sandboxIntroGitBash' : this.track === 'arch' ? 'sandboxIntroArch' : this.track === 'freebsd' ? 'sandboxIntroFreeBsd' : this.track === 'tcsh' ? 'sandboxIntroTcsh' : this.track === 'openbsd' ? 'sandboxIntroOpenBsd' : this.track === 'alpine' ? 'sandboxIntroAlpine' : this.track === 'fedora' ? 'sandboxIntroFedora' : this.os === 'windows' ? 'sandboxIntroWin' : 'sandboxIntro')) }),
        this.help(),
        this.lineBox,
        h('p', { class: 'p-note' }, t('simNote')),
        h('p', { class: 'p-note' }, t('browserKeys')),
        h(
          'div',
          { class: 'p-actions' },
          h(
            'button',
            {
              class: 'btn ghost',
              type: 'button',
              onclick: () => {
                dropFs(this.fsKey, this.s.user);
                this.startSandbox();
              },
            },
            t('sandboxReset'),
          ),
        ),
      );
      return;
    }
    if (this.rev) return this.renderReview();
    const r = this.runner;
    if (!r) return;
    const found = this.findLesson(r.lesson.id)!;
    const due = this.dueReview().length;
    const total = this.modules.reduce((n, m) => n + m.lessons.length, 0);
    const doneCount = this.modules.reduce((n, m) => n + m.lessons.filter((l) => this.s.done[`${this.track}:${l.id}`]).length, 0);
    const head = h(
      'div',
      { class: 'p-head' },
      h(
        'button',
        { class: 'crumb', type: 'button', onclick: () => this.openDrawer(), title: t('lessons') },
        h('span', { class: 'ico ico-list', 'aria-hidden': 'true' }),
        `${t('module')} ${found.mi + 1} · ${this.title(found.mod.title)}`,
      ),
      h('h2', {}, this.title(r.lesson.title)),
      h(
        'div',
        { class: 'prog' },
        h('div', { class: 'prog-bar' }, h('i', { style: `width:${r.finished ? 100 : (r.stepIdx / r.lesson.steps.length) * 100}%` })),
        h('span', {}, r.finished ? t('done') : `${t('step')} ${r.stepIdx + 1}${t('of')}${r.lesson.steps.length}`),
      ),
      due
        ? h(
            'div',
            { class: 'rev-note' },
            h('span', {}, t('reviewDue').replace('{n}', String(due))),
            h('button', { class: 'btn small', type: 'button', onclick: () => this.startReview() }, t('reviewStart')),
          )
        : null,
    );

    if (r.finished) {
      const nid = this.nextLessonId(r.lesson.id);
      panel.replaceChildren(
        head,
        h(
          'div',
          { class: 'p-body done-box' },
          h('div', { class: 'big-ok' }, '✓'),
          h('p', {}, t('lessonDone')),
          h('p', { class: 'p-note' }, `${doneCount} / ${total} ${t('completedCount')}`),
          hardCount(r.lesson, r.struggled) ? h('p', { class: 'p-note hard-note' }, t('hardNote').replace('{n}', String(hardCount(r.lesson, r.struggled)))) : null,
          nid ? null : h('p', {}, t('courseDone')),
        ),
        h(
          'div',
          { class: 'p-actions' },
          h('button', { class: 'btn ghost', type: 'button', onclick: () => this.openLesson(r.lesson.id) }, t('resetLesson')),
          nid ? h('button', { class: 'btn primary', type: 'button', onclick: () => this.openLesson(nid) }, t('nextLesson')) : null,
        ),
      );
      return;
    }

    const s = r.step;
    const parts: (Node | null)[] = [h('div', { class: 'md', html: md(r.text(s.text)) })];
    if (s.kind === 'type') {
      parts.push(h('p', { class: 'lbl' }, t('typeIt')), h('pre', { class: 'cmd' }, r.cmd(s.cmd)));
    }
    if (s.kind === 'demo') {
      parts.push(h('p', { class: 'lbl' }, t('watch')), h('pre', { class: 'cmd' }, r.cmd(s.cmd)));
      parts.push(h('button', { class: 'btn primary', type: 'button', disabled: r.demoPlayed && !r.stepDone, onclick: () => this.ready() && r.playDemo() }, t('play')));
    }
    if (s.kind === 'key') {
      parts.push(h('p', { class: 'lbl' }, t('pressKey')), kbd(fill(s.label, this.vars)));
    }
    if (s.kind === 'task') {
      parts.push(h('p', { class: 'lbl task' }, t(r.lesson.challenge ? 'challengeTask' : 'task')));
      if (r.triesLeft > 0) parts.push(h('p', { class: 'chal-note' }, t('challengeNote').replace('{n}', String(r.triesLeft))));
      for (let i = 0; i < r.hintIdx; i++) parts.push(h('div', { class: 'hint md', html: md(r.text(s.hints[i])) }));
      if (r.showSolution) {
        parts.push(
          h('p', { class: 'lbl' }, t('solutionLabel')),
          h('pre', { class: 'cmd' }, r.cmd(s.solution)),
          h('button', { class: 'btn ghost', type: 'button', onclick: () => this.ready() && r.runSolution() }, t('runIt')),
        );
      }
    }
    if (s.kind === 'quiz') {
      parts.push(
        h(
          'div',
          { class: 'quiz' },
          ...s.options.map((o, i) =>
            h(
              'button',
              {
                type: 'button',
                class: `opt${r.quizPick === i ? (i === s.answer ? ' right' : ' wrongpick') : ''}${r.stepDone && i === s.answer ? ' right' : ''}`,
                disabled: r.stepDone,
                onclick: () => r.pick(i),
              },
              h('span', { class: 'opt-l' }, String.fromCharCode(65 + i)),
              h('span', { class: 'md', html: md(r.text(o)) }),
            ),
          ),
        ),
      );
      if (r.stepDone) parts.push(h('div', { class: 'explain md', html: md(r.text(s.explain)) }));
    }
    if (r.feedback) {
      const fb = r.feedback;
      parts.push(h('div', { class: `fb ${fb.kind}`, role: 'status' }, t(fb.text as Key)));
    }

    const actions: (Node | null)[] = [];
    if (r.stepIdx > 0) actions.push(h('button', { class: 'btn ghost', type: 'button', onclick: () => r.prev() }, t('back')));
    if (s.kind === 'type' && !r.stepDone) actions.push(h('button', { class: 'btn ghost', type: 'button', onclick: () => this.ready() && r.playDemo() }, t('showMe')));
    if (s.kind === 'task' && !r.stepDone && r.triesLeft === 0) {
      if (r.hintIdx < s.hints.length) actions.push(h('button', { class: 'btn ghost', type: 'button', onclick: () => r.hint() }, t('hint')));
      // practice lesson: the solution only after all hints
      if (!r.showSolution && (!r.lesson.challenge || r.hintIdx >= s.hints.length)) actions.push(h('button', { class: 'btn ghost', type: 'button', onclick: () => r.solution() }, t('solution')));
    }
    actions.push(h('span', { class: 'spacer' }));
    actions.push(h('button', { class: `btn primary${r.stepDone ? '' : ' off'}`, type: 'button', 'aria-disabled': r.stepDone ? null : 'true', onclick: (e: Event) => (r.stepDone ? r.next() : this.nudge(s.kind, e.currentTarget as HTMLElement)) }, t('next')));

    panel.replaceChildren(
      head,
      h('div', { class: `p-body step-${s.kind}` }, ...parts, s.kind === 'task' || s.kind === 'type' ? this.help() : null),
      h('div', { class: 'p-actions' }, ...actions),
      h(
        'div',
        { class: 'p-foot' },
        h('button', { class: 'link', type: 'button', onclick: () => this.openLesson(r.lesson.id) }, t('restartLesson')),
        !r.stepDone && s.kind !== 'explain' ? h('button', { class: 'link', type: 'button', onclick: () => r.skip() }, t('skip')) : null,
      ),
    );
  }

  /** a lesson or module title: some titles have {{linux|mac}} variants */
  private title(x: { tr: string; en: string }) {
    return fill(tx(x), this.vars);
  }

  // ---------------------------------------------------------------- spaced review
  /** the due questions of this path; lessons finished before v1.19 join the review now */
  private dueReview(): ReviewItem[] {
    const now = Date.now();
    let added = 0;
    for (const m of this.modules) for (const l of m.lessons) if (this.s.done[`${this.track}:${l.id}`]) added += enroll(this.s.review, this.track, l, now);
    if (added) this.persist();
    return dueItems(this.s.review, this.track, this.modules, now);
  }

  startReview() {
    const items = this.dueReview();
    if (!items.length) return;
    this.rev = { items, i: 0, pick: null, result: null, right: 0, touched: false };
    this.closeOverlays();
    this.enterItem();
  }

  /** the item is answered: the result moves its card to the next box or to the first one */
  private gradeItem(right: boolean) {
    const rv = this.rev!;
    if (rv.result) return;
    rv.result = right ? 'right' : 'wrong';
    if (right) rv.right++;
    grade(this.s.review, rv.items[rv.i].key, right, Date.now());
    this.persist();
  }

  /** show the current item; a task starts in a new terminal with the start state of its lesson */
  private enterItem() {
    const rv = this.rev!;
    const it = rv.items[rv.i];
    if (it?.kind === 'task') {
      rv.touched = true;
      this.runner?.dispose();
      const one = { ...it.lesson, steps: [it.step] };
      const runner = new LessonRunner(
        one,
        this.session,
        this.vars,
        () => this.renderPanel(),
        () => this.gradeItem(!runner.showSolution),
      );
      this.runner = runner;
      runner.begin();
      this.session.focus();
      return;
    }
    this.renderPanel();
    (this.els.panel.querySelector('.p-body .opt, .p-actions .btn.primary') as HTMLElement | null)?.focus();
  }

  private nextItem() {
    const rv = this.rev!;
    // a task can be left before it is solved: that counts as not known
    if (!rv.result && rv.items[rv.i]?.kind === 'task') this.gradeItem(false);
    rv.i++;
    rv.pick = null;
    rv.result = null;
    if (rv.i < rv.items.length) this.enterItem();
    else {
      this.renderPanel();
      (this.els.panel.querySelector('.p-actions .btn.primary') as HTMLElement | null)?.focus();
    }
  }

  private endReview() {
    const rv = this.rev;
    if (rv && !rv.result && rv.items[rv.i]?.kind === 'task' && rv.i < rv.items.length) this.gradeItem(false);
    this.rev = null;
    if (rv?.touched) {
      // the terminal holds the task's files: start the current lesson again
      this.openLesson(this.s.current[this.track] ?? this.modules[0].lessons[0].id);
      return;
    }
    this.renderPanel();
    this.session.focus();
  }

  private renderReview() {
    const rv = this.rev!;
    const { panel } = this.els;
    const fillT = (x: { tr: string; en: string }) => fill(tx(x), this.vars);
    const n = rv.items.length;
    const head = h(
      'div',
      { class: 'p-head' },
      h('h2', {}, t('review')),
      h(
        'div',
        { class: 'prog' },
        h('div', { class: 'prog-bar' }, h('i', { style: `width:${(Math.min(rv.i + (rv.result ? 1 : 0), n) / n) * 100}%` })),
        h('span', {}, rv.i >= n ? t('done') : `${rv.i + 1}${t('of')}${n}`),
      ),
    );
    if (rv.i >= n) {
      panel.replaceChildren(
        head,
        h('div', { class: 'p-body done-box' }, h('div', { class: 'big-ok' }, '✓'), h('p', {}, t('reviewEnd').replace('{r}', String(rv.right)).replace('{n}', String(n)))),
        h('div', { class: 'p-actions' }, h('span', { class: 'spacer' }), h('button', { class: 'btn primary', type: 'button', onclick: () => this.endReview() }, t('reviewBack'))),
      );
      return;
    }
    const it = rv.items[rv.i];
    const card = this.s.review[it.key];
    const days = String(INTERVALS[card?.b ?? 0]);
    const parts: (Node | null)[] = [];
    if (rv.i === 0 && !rv.result) parts.push(h('p', {}, t('reviewIntro')));
    parts.push(h('p', { class: 'rev-from' }, `${t('reviewFrom')} ${this.title(it.lesson.title)}`));
    const extra: (Node | null)[] = [];
    if (it.kind === 'quiz') {
      const st = it.step;
      parts.push(
        h('div', { class: 'md', html: md(fillT(st.text)) }),
        h(
          'div',
          { class: 'quiz' },
          ...order(it.key, st.options.length).map((oi, pos) =>
            h(
              'button',
              {
                type: 'button',
                class: `opt${rv.pick === oi ? (oi === st.answer ? ' right' : ' wrongpick') : ''}${rv.pick !== null && oi === st.answer ? ' right' : ''}`,
                disabled: rv.pick !== null,
                onclick: () => {
                  rv.pick = oi;
                  this.gradeItem(oi === st.answer);
                  this.renderPanel();
                  (this.els.panel.querySelector('.p-actions .btn.primary') as HTMLElement | null)?.focus();
                },
              },
              h('span', { class: 'opt-l' }, String.fromCharCode(65 + pos)),
              h('span', { class: 'md', html: md(fillT(st.options[oi])) }),
            ),
          ),
        ),
      );
      if (rv.result)
        parts.push(
          h('div', { class: `fb ${rv.result === 'right' ? 'ok' : 'err'}`, role: 'status' }, rv.result === 'right' ? t('reviewRight').replace('{n}', days) : t('reviewWrong')),
          h('div', { class: 'explain md', html: md(fillT(st.explain)) }),
        );
    } else {
      const st = it.step;
      const r = this.runner;
      parts.push(h('p', { class: 'lbl task' }, t('task')), h('div', { class: 'md', html: md(fillT(st.text)) }), h('p', { class: 'rev-from' }, t('reviewTaskNote')));
      for (let i = 0; i < (r?.hintIdx ?? 0); i++) parts.push(h('div', { class: 'hint md', html: md(fillT(st.hints[i])) }));
      if (r?.showSolution)
        parts.push(
          h('p', { class: 'lbl' }, t('solutionLabel')),
          h('pre', { class: 'cmd' }, fill(st.solution, this.vars)),
          rv.result ? null : h('button', { class: 'btn ghost', type: 'button', onclick: () => this.ready() && r.runSolution() }, t('runIt')),
        );
      if (rv.result)
        parts.push(h('div', { class: `fb ${rv.result === 'right' ? 'ok' : 'err'}`, role: 'status' }, rv.result === 'right' ? t('reviewRight').replace('{n}', days) : t('reviewTaskWrong')));
      else if (r?.feedback) parts.push(h('div', { class: `fb ${r.feedback.kind}`, role: 'status' }, t(r.feedback.text as Key)));
      if (!rv.result && r) {
        if (r.hintIdx < st.hints.length) extra.push(h('button', { class: 'btn ghost', type: 'button', onclick: () => r.hint() }, t('hint')));
        if (!r.showSolution) extra.push(h('button', { class: 'btn ghost', type: 'button', onclick: () => r.solution() }, t('solution')));
      }
    }
    panel.replaceChildren(
      head,
      h('div', { class: `p-body step-${it.kind}` }, ...parts, it.kind === 'task' ? this.help() : null),
      h(
        'div',
        { class: 'p-actions' },
        h('button', { class: 'btn ghost', type: 'button', onclick: () => this.endReview() }, t('reviewBack')),
        ...extra,
        h('span', { class: 'spacer' }),
        h(
          'button',
          { class: `btn primary${it.kind === 'quiz' && !rv.result ? ' off' : ''}`, type: 'button', 'aria-disabled': it.kind === 'quiz' && !rv.result ? 'true' : null, onclick: (e: Event) => (it.kind === 'quiz' && !rv.result ? this.nudge('quiz', e.currentTarget as HTMLElement) : this.nextItem()) },
          it.kind === 'task' && !rv.result ? t('reviewSkip') : t('next'),
        ),
      ),
    );
  }

  // ---------------------------------------------------------------- overlays
  private closeOverlays() {
    this.els.drawer.classList.add('hidden');
    document.querySelector('.modal-wrap')?.remove();
    document.querySelector('.ctx')?.remove();
  }

  private openDrawer() {
    const { drawer } = this.els;
    const cur = this.runner?.lesson.id;
    const mods = this.modules;
    drawer.replaceChildren(
      h('div', { class: 'drawer-bg', onclick: () => this.closeOverlays() }),
      h(
        'nav',
        { class: 'drawer-in', 'aria-label': t('lessons') },
        h('div', { class: 'drawer-head' }, h('h2', {}, t('lessons')), h('button', { class: 'btn ghost small', type: 'button', onclick: () => this.closeOverlays() }, t('close'))),
        ...mods.map((m, mi) =>
          h(
            'section',
            { class: 'mod' },
            h('h3', {}, h('span', { class: 'mod-n' }, String(mi + 1)), this.title(m.title)),
            h(
              'ol',
              {},
              ...m.lessons.map((l) =>
                h(
                  'li',
                  {},
                  h(
                    'button',
                    { type: 'button', class: `les${l.id === cur ? ' cur' : ''}${this.s.done[`${this.track}:${l.id}`] ? ' ok' : ''}`, onclick: () => this.openLesson(l.id) },
                    h('span', { class: 'chk', 'aria-hidden': 'true' }),
                    this.title(l.title),
                  ),
                ),
              ),
            ),
          ),
        ),
        ...(NEXT_MODULES.length ? [h('section', { class: 'mod soon' }, h('h3', {}, t('soonModules')), h('ul', {}, ...NEXT_MODULES.map((n) => h('li', {}, tx(n)))))] : []),
      ),
    );
    drawer.classList.remove('hidden');
  }

  private modal(title: string, ...body: (Node | null)[]) {
    document.querySelector('.modal-wrap')?.remove();
    const wrap = h(
      'div',
      { class: 'modal-wrap', onclick: (e: Event) => e.target === wrap && this.closeOverlays() },
      h('div', { class: 'modal', role: 'dialog', 'aria-label': title }, h('div', { class: 'modal-head' }, h('h2', {}, title), h('button', { class: 'btn ghost small', type: 'button', onclick: () => this.closeOverlays() }, t('close'))), ...body),
    );
    document.body.append(wrap);
  }

  private roadmap() {
    const chip = (ready: boolean, rel?: string) => h('span', { class: `chip ${ready ? 'ready' : 'soon'}` }, ready ? t('ready') : `${t('soon')} · ${rel}`);
    this.modal(
      t('roadmap'),
      h('p', {}, t('roadmapIntro')),
      h('h3', {}, t('shells')),
      h('ul', { class: 'rm' }, ...SHELLS.map((s) => h('li', {}, h('span', {}, s.name, h('small', {}, ` · ${s.os}`)), chip(s.status === 'ready', (s as any).release)))),
      h('h3', {}, t('terminals')),
      h('ul', { class: 'rm' }, ...[...PROFILES].sort((a, b) => a.rank - b.rank).map((p) => h('li', {}, h('span', {}, p.name), chip(p.status === 'ready', p.release)))),
      ...(NEXT_MODULES.length ? [h('h3', {}, t('soonModules')), h('ul', { class: 'rm plain' }, ...NEXT_MODULES.map((n) => h('li', {}, tx(n))))] : []),
    );
  }

  /** the learner's own commands on this path, with what each one does and an example */
  private notebook() {
    const tr = this.track;
    const fam: Fam = tr === 'nu' ? 'nu' : tr === 'cmd' ? 'cmd' : tr === 'windows' ? 'pwsh' : 'posix';
    const list = entries(this.s.notebook ?? {}, tr);
    const meaning = (name: string, ex: string) => tx(this.explainer(fam)(ex).find((p) => p.text === name && p.kind === 'cmd')?.info ?? { tr: '', en: '' });
    const copy = h('button', {
      class: 'btn ghost small', type: 'button',
      onclick: async () => {
        const text = asText(this.s.notebook ?? {}, tr, (n) => meaning(n, this.s.notebook![tr][n].ex).replace(/`/g, ''));
        try { await navigator.clipboard.writeText(text); this.toast(t('copied')); } catch { this.toast(t('copyFail')); }
      },
    }, t('nbCopy'));
    this.modal(
      t('notebook'),
      h('p', {}, t('nbIntro')),
      list.length
        ? h('div', {},
            h('p', { class: 'p-note' }, t('nbCount').replace('{n}', String(list.length))),
            h('dl', { class: 'nb' }, ...list.flatMap(([name, e]) => [
              h('dt', {}, h('code', {}, name), h('small', {}, ` · ${t('nbTimes').replace('{n}', String(e.n))}`)),
              h('dd', {}, h('div', { class: 'md', html: md(meaning(name, e.ex)) }), h('pre', {}, h('code', {}, e.ex))),
            ])),
            h('div', { class: 'p-actions' },
              list.length >= 3 ? h('button', { class: 'btn small', type: 'button', onclick: () => this.selfTest(deck(this.s.notebook ?? {}, tr, meaning), fam !== 'posix' && fam !== 'nu') }, t('nbTest')) : null,
              copy, h('button', { class: 'btn ghost small', type: 'button', onclick: () => window.print() }, t('nbPrint'))),
            list.length < 3 ? h('p', { class: 'p-note' }, t('nbTestNeed')) : null,
          )
        : h('p', { class: 'p-note' }, t('nbEmpty')),
    );
  }

  /** retrieval practice: the meaning is given, the learner types the command */
  private selfTest(cards: Card[], caseless: boolean) {
    const body = h('div', { class: 'nbq' });
    this.modal(t('nbTest'), h('p', { class: 'p-note' }, t('nbTestIntro')), body);
    let i = 0;
    let score = 0;
    const show = () => {
      if (i >= cards.length) {
        body.replaceChildren(
          h('p', { class: 'nbq-score', role: 'status' }, t('nbTestScore').replace('{n}', String(score)).replace('{m}', String(cards.length))),
          h('div', { class: 'p-actions' },
            h('button', { class: 'btn small', type: 'button', onclick: () => this.notebook() }, t('nbBack'))),
        );
        return;
      }
      const c = cards[i];
      let tries = 0;
      const input = h('input', { class: 'nbq-in', type: 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': t('nbTestAnswer') }) as HTMLInputElement;
      const msg = h('p', { class: 'nbq-msg', role: 'status' });
      const next = h('button', { class: 'btn small', type: 'button', hidden: true, onclick: () => { i++; show(); } }, i + 1 < cards.length ? t('next') : t('nbTestEnd'));
      const reveal = (ok: boolean, first = ok) => {
        if (ok && first) score++;
        input.disabled = true;
        check.hidden = give.hidden = true;
        next.hidden = false;
        msg.replaceChildren(h('strong', {}, ok ? t('nbRight') : t('nbAnswerIs')), ' ', h('code', {}, c.name), h('pre', {}, h('code', {}, c.ex)));
        next.focus();
      };
      const check = h('button', { class: 'btn small', type: 'submit' }, t('nbCheck'));
      const give = h('button', { class: 'btn ghost small', type: 'button', onclick: () => reveal(false) }, t('nbShow'));
      const form = h('form', { onsubmit: (e: Event) => {
        e.preventDefault();
        if (!input.value.trim()) return;
        if (isRight(input.value, c.name, caseless)) return reveal(true, tries === 0);
        tries++;
        msg.textContent = tries === 1 ? t('nbWrong1') : t('nbWrong2').replace('{c}', c.name[0]).replace('{n}', String(c.name.length));
        input.select();
      } }, input, h('div', { class: 'p-actions' }, check, give, next));
      body.replaceChildren(
        h('p', { class: 'p-note' }, t('nbTestOf').replace('{n}', String(i + 1)).replace('{m}', String(cards.length))),
        h('div', { class: 'md nbq-clue', html: md(c.clue) }),
        form,
        msg,
      );
      input.focus();
    };
    show();
  }

  private settings() {
    this.modal(
      t('settings'),
      h('p', {}, `${t('username')}: `, h('code', {}, this.s.user)),
      h('p', { class: 'p-note' }, t('simNote')),
      h('p', { class: 'p-note' }, t('browserKeys')),
      h(
        'div',
        { class: 'p-actions' },
        h(
          'button',
          {
            class: 'btn ghost',
            type: 'button',
            onclick: async () => {
              this.closeOverlays();
              this.flushSandbox();
              this.runner?.dispose();
              this.session.dispose();
              const r = await onboarding(this.root, this.s);
              Object.assign(this.s, { lang: r.lang, os: r.os, level: r.level, user: r.user });
              this.s.profile = r.profile ?? defaultProfile(r.os);
              const tr = trackOf(r.os, this.s.profile);
              await prepare(r.os, this.s.profile);
              if (!this.s.current[tr]) this.s.current[tr] = (modulesFor(tr).find((m) => m.id === levelStart(tr, r.level)) ?? modulesFor(tr)[0]).lessons[0].id;
              this.persist();
              const app = new App(this.root, this.s);
              app.mount();
            },
          },
          t('changeSetup'),
        ),
      ),
      h('h3', { class: 'set-h' }, t('backupTitle')),
      h('p', { class: 'p-note' }, t('backupNote')),
      h(
        'div',
        { class: 'p-actions' },
        h(
          'button',
          {
            class: 'btn ghost',
            type: 'button',
            onclick: () => {
              this.flushSandbox();
              this.persist();
              const blob = new Blob([JSON.stringify(exportBackup(), null, 1)], { type: 'application/json' });
              const a = h('a', { href: URL.createObjectURL(blob), download: `terminal-kadikoy-${new Date().toISOString().slice(0, 10)}.json` }) as HTMLAnchorElement;
              document.body.append(a);
              a.click();
              a.remove();
              setTimeout(() => URL.revokeObjectURL(a.href), 1000);
              this.toast(t('backupSaved'));
            },
          },
          t('backupSave'),
        ),
        h(
          'button',
          {
            class: 'btn ghost',
            type: 'button',
            onclick: () => {
              const inp = h('input', { type: 'file', accept: '.json,application/json', hidden: true }) as HTMLInputElement;
              inp.onchange = async () => {
                const f = inp.files?.[0];
                inp.remove();
                if (!f) return;
                const text = await f.text();
                if (!confirm(t('backupConfirm'))) return;
                if (!importBackup(text)) {
                  this.toast(t('backupBad'));
                  return;
                }
                location.reload();
              };
              document.body.append(inp);
              inp.click();
            },
          },
          t('backupLoad'),
        ),
      ),
      h(
        'div',
        { class: 'p-actions' },
        h(
          'button',
          {
            class: 'btn danger',
            type: 'button',
            onclick: () => {
              if (!confirm(t('confirmReset'))) return;
              clearAll();
              location.reload();
            },
          },
          t('resetAll'),
        ),
      ),
    );
  }

  /** right-click menu, styled per terminal */
  private menu(x: number, y: number, hasSel: boolean) {
    document.querySelector('.ctx')?.remove();
    const p = this.profile;
    const item = (label: string, keys: string, fn: (() => void) | null) =>
      h(
        'button',
        {
          type: 'button',
          class: 'ctx-i',
          disabled: !fn,
          onclick: () => {
            m.remove();
            fn?.();
            this.session.focus();
          },
        },
        h('span', {}, label),
        h('span', { class: 'ctx-k' }, keys),
      );
    const sep = () => h('div', { class: 'ctx-sep' });
    const mac = p.os === 'macos';
    const m = h(
      'div',
      { class: `ctx ${mac ? 'ctx-mac' : 'ctx-gtk'}${p.dark ? ' dark' : ''}`, role: 'menu' },
      item(t('copy'), p.copyKeys, hasSel ? () => this.session.copy() : null),
      item(t('paste'), p.pasteKeys, () => this.session.paste()),
      sep(),
      item(t('selectAll'), mac ? 'Cmd+A' : '', () => this.session.selectAll()),
      mac ? item(t('clearScreen'), 'Cmd+K', () => this.session.term.clear()) : null,
      sep(),
      item(t('newTab'), mac ? 'Cmd+T' : 'Ctrl+Shift+T', null),
      item(t('preferences'), mac ? 'Cmd+,' : '', null),
    );
    document.body.append(m);
    const r = m.getBoundingClientRect();
    m.style.left = `${Math.min(x, innerWidth - r.width - 4)}px`;
    m.style.top = `${Math.min(y, innerHeight - r.height - 4)}px`;
  }
}
