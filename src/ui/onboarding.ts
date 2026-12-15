import { setLang, t, tx, lang, Lang } from '../i18n';
import { SHELLS, profileById } from '../term/profiles';
import { detectOs, Settings } from './store';
import type { OsId } from '../shell/setup';
import { h } from './dom';
import { testFor, levelOf, type TestFamily } from './leveltest';
import { FAMILIES, SHELLS_FOR, distroById, distroOfShell, windowsFor } from './distros';

/** text with `code` parts */
const inl = (s: string) => s.split('`').map((x, i) => (i % 2 ? h('code', {}, x) : x));

const USER_RE = /^[a-z_][a-z0-9_-]{0,15}$/;

/** First-run questions. Resolves with the chosen settings. */
export function onboarding(root: HTMLElement, prev: Settings | null): Promise<Pick<Settings, 'lang' | 'os' | 'level' | 'user'> & { profile?: string }> {
  return new Promise((resolve) => {
    let step = 0;
    const bsdShell = prev?.profile === 'vt-freebsd' || prev?.profile === 'vt-tcsh' || prev?.profile === 'wscons-openbsd';
    let computer: OsId | 'unknown' | 'bsd' = bsdShell ? 'bsd' : prev?.os ?? detectOs() ?? 'unknown';
    // WSL and Git Bash run a Linux-like bash, but the computer is Windows
    const winBash = prev?.profile === 'wt-wsl' ? 'wsl' : prev?.profile === 'mintty' ? 'gitbash' : null;
    // Arch and Fedora: another Linux distribution, each with its own window
    const distro = prev?.profile === 'kgx-arch' ? 'arch' : prev?.profile === 'ptyxis-fedora' ? 'fedora' : prev?.profile === 'vt-freebsd' ? 'freebsd' : prev?.profile === 'vt-tcsh' ? 'tcsh' : prev?.profile === 'wscons-openbsd' ? 'openbsd' : prev?.profile === 'gnome-alpine' ? 'alpine' : null;
    let path: OsId = winBash ? 'windows' : prev?.os ?? (computer === 'unknown' || computer === 'bsd' ? 'linux' : computer);
    // WSL and Git Bash: the computer is Windows
    if (winBash) computer = 'windows';
    let shell: string = prev?.profile && ['winps', 'wt-winps'].includes(prev.profile) ? 'winps' : prev?.profile && ['conhost', 'wt-cmd'].includes(prev.profile) ? 'cmd' : prev?.profile === 'gnome-sh' ? 'sh' : prev?.profile === 'gnome-fish' ? 'fish' : prev?.profile === 'gnome-nu' ? 'nu' : winBash ? winBash : distro ? distro : path === 'linux' ? 'bash' : path === 'macos' ? 'zsh' : 'pwsh';
    // the terminal window: kept when it fits the shell, else the first window of the shell
    let win: string | null = prev?.profile ?? null;
    const curWin = () => {
      const l = windowsFor(shell);
      return win && l.includes(win) ? win : l[0];
    };
    /** the Linux distribution card: the lesson path follows it */
    let distroId = distroOfShell(shell);
    let level: 0 | 1 | 2 = prev?.level ?? 0;
    let user = prev?.user ?? '';
    /** the level test: the question number and the right answers */
    let test: { i: number; right: number } | null = null;
    const family = (): TestFamily => (path === 'windows' ? (shell === 'cmd' ? 'cmd' : 'ps') : 'unix');
    const box = h('div', { class: 'ob' });
    root.replaceChildren(h('main', { class: 'ob-wrap' }, box));

    const card = (label: string, desc: string | null, selected: boolean, onClick: () => void, disabled = false, badge?: string) =>
      h(
        'button',
        { class: `ob-card${selected ? ' picked' : ''}${disabled ? ' off' : ''}`, disabled, onclick: onClick, type: 'button' },
        h('span', { class: 'ob-card-t' }, label, badge ? h('span', { class: `chip ${disabled ? 'soon' : 'ready'}` }, badge) : null),
        desc ? h('span', { class: 'ob-card-d' }, desc) : null,
      );

    const render = () => {
      const dots = h('div', { class: 'ob-dots' }, ...[0, 1, 2, 3, 4].map((i) => h('span', { class: i === step ? 'on' : i < step ? 'past' : '' })));
      const nav = (canNext: boolean, onNext: () => void, label = t('next')) =>
        h(
          'div',
          { class: 'ob-nav' },
          step > 0 ? h('button', { class: 'btn ghost', type: 'button', onclick: () => ((step -= 1), render()) }, t('back')) : h('span'),
          h('button', { class: 'btn primary', type: 'button', disabled: !canNext, onclick: onNext }, label),
        );
      let body: (Node | null)[] = [];
      if (step === 0) {
        const pick = (l: Lang) => {
          setLang(l);
          step = 1;
          render();
        };
        body = [
          h('h1', { class: 'ob-logo' }, h('span', { class: 'logo-mark' }, '>_'), ' Terminal Kadıköy'),
          h('p', { class: 'ob-tag' }, t('tagline')),
          h('h2', {}, 'Dilini seç · Choose your language'),
          h('div', { class: 'ob-grid two' }, card('Türkçe', null, lang() === 'tr', () => pick('tr')), card('English', null, lang() === 'en', () => pick('en'))),
        ];
      } else if (step === 1) {
        const pick = (c: typeof computer) => {
          computer = c;
          path = c === 'unknown' || c === 'bsd' ? 'linux' : c;
          shell = c === 'bsd' ? 'freebsd' : path === 'linux' ? 'bash' : path === 'macos' ? 'zsh' : 'pwsh';
          distroId = 'ubuntu';
          render();
        };
        body = [
          h('h2', {}, t('ob2Title')),
          h('p', { class: 'ob-note' }, t('ob2Note')),
          h(
            'div',
            { class: 'ob-grid' },
            card(t('osLinux'), 'Ubuntu, Fedora, Debian…', computer === 'linux', () => pick('linux')),
            card(t('osMac'), 'MacBook, iMac, Mac mini', computer === 'macos', () => pick('macos')),
            card(t('osWin'), 'Windows 10, 11', computer === 'windows', () => pick('windows')),
            card('BSD', 'FreeBSD, OpenBSD', computer === 'bsd', () => pick('bsd')),
            card(t('osUnknown'), t('osUnknownD'), computer === 'unknown', () => pick('unknown')),
          ),
          computer === 'windows' ? h('p', { class: 'ob-warn' }, t('winNote')) : null,
          nav(true, () => ((step = 2), render())),
        ];
      } else if (step === 2) {
        const pickShell = (id: string, os: OsId) => () => {
          path = os;
          shell = id;
          render();
        };
        const shellCards = (list: { id: string; name: string; desc: { tr: string; en: string } }[], os: OsId) =>
          list.map((c) => card(c.name, tx(c.desc).replace(/`/g, ''), shell === c.id && path === os, pickShell(c.id, os)));
        const d = distroById(distroId);
        const base = d.track;
        const baseName = base === 'alpine' ? 'BusyBox sh (ash)' : `Bash · ${d.name}`;
        const linuxPart = (): (Node | null)[] => [
          h('h3', { class: 'ob-h3' }, t('obDistro')),
          ...FAMILIES.map((f) =>
            h('div', { class: 'ob-fam' },
              h('p', { class: 'ob-fam-t' }, tx(f.name)),
              h('div', { class: 'ob-grid three' }, ...f.distros.map((x) => card(x.name, null, distroId === x.id, () => {
                const wasBase = shell === distroById(distroId).track;
                distroId = x.id;
                path = 'linux';
                if (wasBase) shell = x.track;
                render();
              }))),
            ),
          ),
          h('div', { class: 'ob-info', role: 'status' },
            h('strong', {}, `${d.name} · `, h('code', {}, d.pkg)),
            h('p', {}, ...inl(tx(d.note))),
            d.own ? null : h('p', { class: 'ob-near' }, t('obNear').replace('{p}', base === 'bash' ? 'Ubuntu' : base === 'fedora' ? 'Fedora' : base === 'arch' ? 'Arch Linux' : 'Alpine')),
            h('p', { class: 'ob-same' }, ...inl(t('obSame'))),
          ),
          h('h3', { class: 'ob-h3' }, t('obShell')),
          h('div', { class: 'ob-grid' },
            card(baseName, t('obShellBase'), shell === base && path === 'linux', pickShell(base, 'linux')),
            ...shellCards(SHELLS_FOR.linux, 'linux'),
          ),
          distroId !== 'ubuntu' ? h('p', { class: 'ob-note ob-after' }, t('obOtherShells')) : null,
        ];
        const group = (title: string, list: { id: string; name: string; desc: { tr: string; en: string } }[], os: OsId) => [h('h3', { class: 'ob-h3' }, title), h('div', { class: 'ob-grid' }, ...shellCards(list, os))];
        const parts: (Node | null)[] =
          computer === 'linux' ? linuxPart()
          : computer === 'bsd' ? group(t('obShell'), SHELLS_FOR.bsd, 'linux')
          : computer === 'windows' ? group(t('obShell'), SHELLS_FOR.windows, 'windows')
          : computer === 'macos' ? group(t('obShell'), SHELLS_FOR.macos, 'macos')
          : [...linuxPart(), ...group('Windows', SHELLS_FOR.windows, 'windows'), ...group('macOS', SHELLS_FOR.macos, 'macos'), ...group('BSD', SHELLS_FOR.bsd, 'linux')];
        body = [
          h('h2', {}, t(computer === 'linux' ? 'ob3TitleLinux' : 'ob3Title')),
          h('p', { class: 'ob-note' }, t('ob3Note')),
          ...parts,
          ...(windowsFor(shell).length > 1
            ? [
                h('h3', { class: 'ob-h3' }, t('obWindow')),
                h('p', { class: 'ob-note' }, t('obWindowNote')),
                h('div', { class: 'ob-grid three' }, ...windowsFor(shell).map((id) => card(profileById(id).name, null, curWin() === id, () => ((win = id), render())))),
              ]
            : []),
          nav(true, () => ((step = 3), render())),
        ];
      } else if (step === 3 && test && test.i < 6) {
        // the level test: one question at a time
        const qs = testFor(family());
        const cur = qs[test.i];
        const tt = test;
        body = [
          h('h2', {}, t('testTitle'), ' ', h('span', { class: 'ob-count' }, `${tt.i + 1}/6`)),
          h('p', { class: 'ob-q' }, ...inl(tx(cur.q))),
          h(
            'div',
            { class: 'ob-grid one', role: 'group', 'aria-label': tx(cur.q).replace(/`/g, '') },
            ...cur.options.map((o, i) =>
              h('button', { class: 'ob-card', type: 'button', onclick: () => {
                if (i === cur.answer) tt.right += 1;
                tt.i += 1;
                if (tt.i === 6) level = levelOf(tt.right);
                render();
              } }, h('span', { class: 'ob-card-t' }, ...inl(tx(o)))),
            ),
          ),
          h('div', { class: 'ob-nav' }, h('button', { class: 'btn ghost', type: 'button', onclick: () => ((test = null), render()) }, t('testStop')), h('span')),
        ];
      } else if (step === 3) {
        const lv = (n: 0 | 1 | 2) => () => {
          level = n;
          test = null;
          render();
        };
        const result = test ? h('p', { class: 'ob-result', role: 'status' }, t('testResult').replace('{n}', String(test.right))) : null;
        body = [
          h('h2', {}, t('ob4Title')),
          h(
            'div',
            { class: 'ob-grid one' },
            card(t('lvl0'), t('lvl0d'), level === 0, lv(0)),
            card(t('lvl1'), t('lvl1d'), level === 1, lv(1)),
            card(t('lvl2'), t('lvl2d'), level === 2, lv(2)),
          ),
          result,
          h('button', { class: 'btn ghost ob-test', type: 'button', onclick: () => ((test = { i: 0, right: 0 }), render()) }, t(test ? 'testAgain' : 'testStart')),
          nav(true, () => ((step = 4), render())),
        ];
      } else {
        if (!user) user = lang() === 'tr' ? 'ogrenci' : 'student';
        const input = h('input', { class: 'ob-input', 'aria-label': t('ob5Title'), value: user, maxlength: 16, spellcheck: false, autocapitalize: 'off', autocomplete: 'off' }) as HTMLInputElement;
        const err = h('p', { class: 'ob-err' });
        const preview = h('code', { class: 'ob-preview' });
        const finish = h('button', { class: 'btn primary', type: 'button' }, t('finish')) as HTMLButtonElement;
        const upd = () => {
          user = input.value.trim();
          const okName = USER_RE.test(user);
          err.textContent = okName || !user ? '' : t('invalidUser');
          finish.disabled = !okName;
          const host = shell === 'freebsd' || shell === 'tcsh' ? 'freebsd' : shell === 'arch' ? 'archlinux' : shell === 'fedora' ? 'fedora' : path === 'linux' ? 'kadikoy' : path === 'windows' ? 'DESKTOP-KADIKOY' : 'MacBook-Air';
          preview.textContent = shell === 'openbsd' ? 'openbsd$ ' : shell === 'alpine' ? '/ # ' : shell === 'freebsd' ? `${user || '?'}@freebsd:~ $ ` : shell === 'tcsh' ? `${user || '?'}@freebsd:~ % ` : shell === 'arch' || shell === 'fedora' ? `[${user || '?'}@${host} ~]$ ` : shell === 'sh' ? '$ ' : shell === 'fish' ? `${user || '?'}@${host} ~> ` : shell === 'nu' ? '~> ' : shell === 'wsl' ? `${user || '?'}@${host}:~$ ` : shell === 'gitbash' ? `${user || '?'}@${host} UCRT64 ~ $ ` : path === 'windows' ? (shell === 'cmd' ? `C:\\Users\\${user || '?'}>` : `PS C:\\Users\\${user || '?'}> `) : path === 'linux' ? `${user || '?'}@${host}:~$ ` : `${user || '?'}@${host} ~ % `;
        };
        input.addEventListener('input', upd);
        const done = () => {
          if (!USER_RE.test(user)) return;
          if (shell === 'wsl' || shell === 'gitbash') {
            resolve({ lang: lang(), os: 'linux', level, user, profile: shell === 'wsl' ? 'wt-wsl' : 'mintty' });
            return;
          }
          if (shell === 'arch' || shell === 'fedora' || shell === 'freebsd' || shell === 'tcsh' || shell === 'openbsd' || shell === 'alpine') {
            resolve({ lang: lang(), os: 'linux', level, user, profile: ({ arch: 'kgx-arch', fedora: 'ptyxis-fedora', freebsd: 'vt-freebsd', tcsh: 'vt-tcsh', openbsd: 'wscons-openbsd', alpine: 'gnome-alpine' } as Record<string, string>)[shell] });
            return;
          }
          if (windowsFor(shell).length > 1) {
            resolve({ lang: lang(), os: path, level, user, profile: curWin() });
            return;
          }
          resolve({ lang: lang(), os: path, level, user, profile: path === 'windows' ? (shell === 'winps' ? 'winps' : shell === 'cmd' ? 'wt-cmd' : 'wt') : shell === 'sh' ? 'gnome-sh' : shell === 'fish' ? 'gnome-fish' : shell === 'nu' ? 'gnome-nu' : undefined });
        };
        input.addEventListener('keydown', (e) => e.key === 'Enter' && done());
        finish.onclick = done;
        upd();
        body = [
          h('h2', {}, t('ob5Title')),
          h('p', { class: 'ob-note' }, t('ob5Note')),
          input,
          err,
          preview,
          h('div', { class: 'ob-nav' }, h('button', { class: 'btn ghost', type: 'button', onclick: () => ((step = 3), render()) }, t('back')), finish),
        ];
        setTimeout(() => input.focus(), 0);
      }
      // every step has a level-one heading: the first shows it, the others keep it for screen readers
      const h1 = step === 0 ? null : h('h1', { class: 'sr-only' }, 'Terminal Kadıköy');
      box.replaceChildren(...[h1, dots, ...body].filter(Boolean) as Node[]);
    };
    render();
  });
}
