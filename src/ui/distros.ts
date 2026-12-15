import type { T } from '../i18n';

const t = (tr: string, en: string): T => ({ tr, en });

/** a lesson path that a distribution uses: its own, or the nearest one */
export type DistroTrack = 'bash' | 'fedora' | 'arch' | 'alpine';

export interface Distro {
  id: string;
  name: string;
  /** the package manager command */
  pkg: string;
  track: DistroTrack;
  /** true: this site has a path for exactly this distribution */
  own: boolean;
  /** what is different from the others, or why the nearest path is used */
  note: T;
}

export interface Family {
  name: T;
  distros: Distro[];
}

export const FAMILIES: Family[] = [
  {
    name: t('Debian ailesi · paket komutu apt', 'Debian family · package command apt'),
    distros: [
      { id: 'ubuntu', name: 'Ubuntu', pkg: 'apt', track: 'bash', own: true, note: t('Bu sitenin ana Linux yolu: Ubuntu, bash ve GNOME Terminal.', 'The main Linux path of this site: Ubuntu, bash and GNOME Terminal.') },
      { id: 'debian', name: 'Debian', pkg: 'apt', track: 'bash', own: false, note: t('Ubuntu, Debian üzerine kuruludur: komutlar ve `apt` aynıdır. Bir fark: kurulumda root parolası verdiysen `sudo` hazır gelmez; o zaman yönetici işleri için `su -` kullanırsın.', 'Ubuntu is built on Debian: the commands and `apt` are the same. One difference: if you gave a root password at install, `sudo` is not set up; then you use `su -` for administrator work.') },
      { id: 'mint', name: 'Linux Mint', pkg: 'apt', track: 'bash', own: false, note: t('Linux Mint, Ubuntu üzerine kuruludur: komutlar ve `apt` aynıdır. Yalnız masaüstü ve pencereler farklı görünür.', 'Linux Mint is built on Ubuntu: the commands and `apt` are the same. Only the desktop and the windows look different.') },
      { id: 'pop', name: 'Pop!_OS', pkg: 'apt', track: 'bash', own: false, note: t('Pop!_OS, Ubuntu üzerine kuruludur: komutlar ve `apt` aynıdır.', 'Pop!_OS is built on Ubuntu: the commands and `apt` are the same.') },
      { id: 'kali', name: 'Kali Linux', pkg: 'apt', track: 'bash', own: false, note: t('Kali, Debian üzerine kuruludur ve `apt` kullanır. Fark: varsayılan kabuğu bash değil, zsh. Komutlar aynıdır, yalnız istem farklı görünür.', 'Kali is built on Debian and uses `apt`. Difference: its default shell is zsh, not bash. The commands are the same; only the prompt looks different.') },
    ],
  },
  {
    name: t('Red Hat ailesi · paket komutu dnf', 'Red Hat family · package command dnf'),
    distros: [
      { id: 'fedora', name: 'Fedora', pkg: 'dnf', track: 'fedora', own: true, note: t('Fedora yolu: bash, `dnf` ve Ptyxis terminali. İstem köşeli parantezle başlar: `[kullanıcı@makine ~]$`.', 'The Fedora path: bash, `dnf` and the Ptyxis terminal. The prompt starts with a square bracket: `[user@host ~]$`.') },
      { id: 'rhel', name: 'RHEL, Rocky, AlmaLinux', pkg: 'dnf', track: 'fedora', own: false, note: t('Bu dağıtımlar Fedora ile aynı aileden gelir: `dnf` ve aynı istem. Eski kılavuzlarda `yum` görürsün; bu sürümlerde `yum` de `dnf`i çalıştırır.', 'These come from the same family as Fedora: `dnf` and the same prompt. Old guides use `yum`; on these releases `yum` also runs `dnf`.') },
    ],
  },
  {
    name: t('Arch ailesi · paket komutu pacman', 'Arch family · package command pacman'),
    distros: [
      { id: 'arch', name: 'Arch Linux', pkg: 'pacman', track: 'arch', own: true, note: t('Arch yolu: bash ve `pacman`. Arch kurulumda masaüstü veya terminal seçmez; onları sen kurarsın.', 'The Arch path: bash and `pacman`. Arch does not choose a desktop or a terminal at install; you install them.') },
      { id: 'manjaro', name: 'Manjaro, EndeavourOS', pkg: 'pacman', track: 'arch', own: false, note: t('Bu dağıtımlar Arch üzerine kuruludur ve `pacman` kullanır. Komutlar Arch yolu ile aynıdır.', 'These are built on Arch and use `pacman`. The commands are the same as on the Arch path.') },
    ],
  },
  {
    name: t('Diğer aileler', 'Other families'),
    distros: [
      { id: 'alpine', name: 'Alpine Linux', pkg: 'apk', track: 'alpine', own: true, note: t('Alpine yolu: `apk` ve BusyBox `sh` (ash). Çok küçüktür; Docker kapsayıcılarında çok kullanılır. Bazı komutların seçenekleri daha azdır.', 'The Alpine path: `apk` and the BusyBox `sh` (ash). It is very small and common in Docker containers. Some commands have fewer options.') },
      { id: 'suse', name: 'openSUSE', pkg: 'zypper', track: 'fedora', own: false, note: t('Bu sitede openSUSE yolu yok. Paket komutu `zypper`. En yakın yol Fedora: ikisi de RPM paketleri kullanır. Kabuk komutları aynıdır, yalnız paket komutu farklıdır.', 'This site has no openSUSE path. The package command is `zypper`. The nearest path is Fedora: both use RPM packages. The shell commands are the same; only the package command is different.') },
      { id: 'gentoo', name: 'Gentoo', pkg: 'emerge', track: 'arch', own: false, note: t('Bu sitede Gentoo yolu yok. Paket komutu `emerge`; programları çoğunlukla kaynak koddan derler. En yakın yol Arch: ikisi de kurulumu kullanıcıya bırakır. Kabuk komutları aynıdır.', 'This site has no Gentoo path. The package command is `emerge`; it mostly builds programs from source code. The nearest path is Arch: both leave the setup to the user. The shell commands are the same.') },
    ],
  },
];

export const ALL_DISTROS = FAMILIES.flatMap((f) => f.distros);

export function distroById(id: string): Distro {
  return ALL_DISTROS.find((d) => d.id === id) ?? ALL_DISTROS[0];
}

/** the distribution card that matches a saved lesson path */
export function distroOfShell(shell: string): string {
  return shell === 'fedora' ? 'fedora' : shell === 'arch' ? 'arch' : shell === 'alpine' ? 'alpine' : 'ubuntu';
}

/** the shells offered for each computer; the first is the default */
export interface ShellChoice {
  id: string;
  name: string;
  desc: T;
}

export const SHELLS_FOR: Record<'linux' | 'macos' | 'windows' | 'bsd', ShellChoice[]> = {
  linux: [
    { id: 'sh', name: 'sh (POSIX, dash)', desc: t('En sade kabuk. Her sistemde çalışan betikler için.', 'The simplest shell. For scripts that run on every system.') },
    { id: 'fish', name: 'fish', desc: t('Yazarken öneri yapan, renkli kabuk. Sözdizimi bash\'ten biraz farklı.', 'A colorful shell that makes suggestions as you type. Its syntax is a little different from bash.') },
    { id: 'nu', name: 'Nushell', desc: t('Çıktıyı tablo olarak işleyen yeni bir kabuk. Komutları bash\'ten çok farklı.', 'A new shell that works with output as tables. Its commands are very different from bash.') },
  ],
  macos: [{ id: 'zsh', name: 'Zsh', desc: t('2019\'dan beri macOS\'un varsayılan kabuğu. Terminal uygulaması ile.', 'The default macOS shell since 2019. With the Terminal app.') }],
  windows: [
    { id: 'pwsh', name: 'PowerShell 7', desc: t('Güncel PowerShell, Windows Terminal içinde. Windows için en iyi başlangıç.', 'The current PowerShell, in Windows Terminal. The best start for Windows.') },
    { id: 'winps', name: 'Windows PowerShell 5.1', desc: t('Windows ile hazır gelen eski PowerShell. Bazı komutları 7\'den farklı.', 'The older PowerShell that comes with Windows. Some commands differ from 7.') },
    { id: 'cmd', name: 'Komut İstemi / Command Prompt (cmd)', desc: t('En eski Windows kabuğu. Eski .bat betiklerinde ve kılavuzlarda çok geçer.', 'The oldest Windows shell. Common in old .bat scripts and guides.') },
    { id: 'wsl', name: 'WSL (Ubuntu bash)', desc: t('Windows içinde gerçek bir Linux. Linux komutlarını Windows\'ta öğrenmek için.', 'A real Linux inside Windows. To learn Linux commands on Windows.') },
    { id: 'gitbash', name: 'Git Bash', desc: t('Git for Windows ile gelen bash. Windows dosyalarında Linux komutları.', 'The bash that comes with Git for Windows. Linux commands on Windows files.') },
  ],
  bsd: [
    { id: 'freebsd', name: 'FreeBSD (sh)', desc: t('FreeBSD\'nin varsayılan kabuğu, metin konsolunda. Paket komutu `pkg`.', 'The default FreeBSD shell, on the text console. Package command `pkg`.') },
    { id: 'tcsh', name: 'tcsh', desc: t('C kabuğu ailesi. FreeBSD\'de uzun yıllar root kullanıcısının kabuğuydu. Sözdizimi farklı.', 'The C shell family. For many years the shell of root on FreeBSD. Different syntax.') },
    { id: 'openbsd', name: 'OpenBSD (ksh, doas)', desc: t('OpenBSD\'nin kabuğu ksh. Yönetici işleri için `sudo` yerine `doas`.', 'The OpenBSD shell is ksh. For administrator work, `doas` instead of `sudo`.') },
  ],
};

/** the terminal windows (profile ids) for a chosen shell, the default first.
 *  A shell with one window gets no window question in the onboarding. */
export function windowsFor(shell: string): string[] {
  switch (shell) {
    case 'bash':
      return ['gnome', 'ptyxis', 'konsole', 'alacritty', 'kitty', 'wezterm', 'xterm', 'vscode'];
    case 'zsh':
      return ['mac-light', 'mac-dark', 'iterm2', 'ghostty', 'vscode-mac'];
    case 'pwsh':
      return ['wt'];
    case 'winps':
      return ['winps', 'wt-winps'];
    case 'cmd':
      return ['wt-cmd', 'conhost'];
    default:
      return [];
  }
}

/** the computer that a terminal window runs on (the header groups the windows by it) */
export function hostOf(p: { os: string; hostOs?: string; unix?: string }): 'linux' | 'macos' | 'windows' | 'bsd' {
  if (p.hostOs) return p.hostOs as 'windows';
  if (p.unix === 'freebsd' || p.unix === 'tcsh' || p.unix === 'openbsd') return 'bsd';
  return p.os as 'linux' | 'macos' | 'windows';
}
