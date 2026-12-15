import { VFS } from './vfs';
import { Shell, Host, registry, ShellOptions } from './shell';
import './commands/builtins';
import './commands/files';
import './commands/text';
import './commands/system';
import './commands/windows';
import './commands/git';
import './commands/net';
import './commands/bsd';
import './commands/obsd';
import './commands/ssh';
import './commands/cron';
import './commands/jq';
import './commands/archive';
import { fedoraCnf } from './commands/distro';
import { PACKAGES, APT_EXTRA } from './commands/system';
import type { CmdShell } from '../cmd/shell';
import type { PwshShell } from '../pwsh/shell';
import { need } from '../engines';
import type { PsFlavor } from '../pwsh/values';

/** what TermSession and the lessons need from any shell */
export type AnyShell = Shell | PwshShell | CmdShell;
export type { FishShell } from '../fish/shell';
/** the Windows shell: PowerShell 7, Windows PowerShell 5.1 or cmd.exe */
export type WinShell = PsFlavor | 'cmd';

export type OsId = 'linux' | 'macos' | 'windows';

const MAC_BIN = ['ls', 'cat', 'cp', 'mv', 'rm', 'mkdir', 'rmdir', 'pwd', 'echo', 'date', 'chmod', 'ps', 'sleep', 'kill', 'ln', 'df', 'hostname', 'test', '[', 'sh', 'bash', 'zsh'];
const EXTRA_BINARIES = ['echo', 'pwd', 'kill', 'test', '[', 'true', 'false'];

export interface SystemSpec {
  os: OsId;
  user: string;
  /** Windows shell: '7' (PowerShell 7), '5' (Windows PowerShell 5.1) or 'cmd' */
  ps?: WinShell;
  /**
   * Linux shell other than bash: 'sh' (dash), 'fish' or 'nu'.
   * Or a bash that runs on Windows: 'wsl' (Ubuntu in WSL 2) or 'gitbash' (Git Bash, MSYS2).
   */
  unix?: Unix;
}

export type Unix = 'sh' | 'fish' | 'nu' | 'wsl' | 'gitbash' | 'arch' | 'fedora' | 'freebsd' | 'tcsh' | 'openbsd' | 'alpine';

/** FreeBSD: the user's shell is sh ('freebsd') or tcsh ('tcsh') */
export function isBsd(u?: Unix): u is 'freebsd' | 'tcsh' {
  return u === 'freebsd' || u === 'tcsh';
}

/** Linux distributions other than Ubuntu */
export const DISTROS = ['arch', 'fedora'] as const;
export function isDistro(u?: Unix): u is 'arch' | 'fedora' {
  return u === 'arch' || u === 'fedora';
}

/** the host name; WSL and Git Bash run on a Windows computer */
export function hostName(os: OsId, unix?: Unix) {
  if (unix === 'wsl' || unix === 'gitbash') return 'DESKTOP-KADIKOY';
  if (unix === 'arch') return 'archlinux';
  if (isBsd(unix)) return 'freebsd';
  if (unix === 'openbsd') return 'openbsd';
  // docker run gives the container a short id as its host name
  if (unix === 'alpine') return ALPINE_ID;
  if (unix === 'fedora') return 'fedora';
  return os === 'linux' ? 'kadikoy' : os === 'windows' ? 'DESKTOP-KADIKOY' : 'MacBook-Air';
}

export function homeOf(spec: SystemSpec) {
  if (spec.unix === 'gitbash') return `/c/Users/${spec.user}`;
  if (spec.unix === 'alpine') return '/root';
  return spec.os === 'linux' ? `/home/${spec.user}` : `/Users/${spec.user}`;
}

/** what the user sees as the home path (C:\Users\kaan on Windows) */
export function homeShown(spec: SystemSpec) {
  return spec.os === 'windows' ? `C:\\Users\\${spec.user}` : homeOf(spec);
}

export function shellOptions(spec: SystemSpec): ShellOptions {
  if (spec.unix === 'openbsd') return { name: 'sh', flavor: 'bsd', user: spec.user, host: 'openbsd', home: homeOf(spec), env: 'openbsd' };
  if (spec.unix === 'alpine') return { name: 'sh', flavor: 'gnu', user: 'root', host: ALPINE_ID, home: '/root', env: 'alpine' };
  if (isBsd(spec.unix)) return { name: spec.unix === 'tcsh' ? 'tcsh' : 'sh', flavor: 'bsd', user: spec.user, host: 'freebsd', home: homeOf(spec), env: 'freebsd' };
  const env = spec.unix === 'wsl' || spec.unix === 'gitbash' || isDistro(spec.unix) ? spec.unix : undefined;
  return spec.os === 'linux'
    ? { name: spec.unix === 'sh' ? 'sh' : 'bash', flavor: 'gnu', user: spec.user, host: hostName('linux', spec.unix), home: homeOf(spec), ubuntuCnf: spec.unix !== 'gitbash' && !isDistro(spec.unix), env }
    : { name: 'zsh', flavor: 'bsd', user: spec.user, host: hostName('macos'), home: homeOf(spec) };
}

const OS_RELEASE: Record<'ubuntu' | 'arch' | 'fedora', string> = {
  ubuntu: 'PRETTY_NAME="Ubuntu 24.04.3 LTS"\nNAME="Ubuntu"\nVERSION_ID="24.04"\nVERSION="24.04.3 LTS (Noble Numbat)"\nVERSION_CODENAME=noble\nID=ubuntu\nID_LIKE=debian\nHOME_URL="https://www.ubuntu.com/"\nUBUNTU_CODENAME=noble\n',
  // Arch is a rolling release: no version number
  arch: 'NAME="Arch Linux"\nPRETTY_NAME="Arch Linux"\nID=arch\nBUILD_ID=rolling\nANSI_COLOR="38;2;23;147;209"\nHOME_URL="https://archlinux.org/"\nDOCUMENTATION_URL="https://wiki.archlinux.org/"\nSUPPORT_URL="https://bbs.archlinux.org/"\nBUG_REPORT_URL="https://gitlab.archlinux.org/groups/archlinux/-/issues"\nPRIVACY_POLICY_URL="https://terms.archlinux.org/docs/privacy-policy/"\nLOGO=archlinux-logo\n',
  fedora: 'NAME="Fedora Linux"\nVERSION="45 (Workstation Edition)"\nID=fedora\nVERSION_ID=45\nVERSION_CODENAME=""\nPLATFORM_ID="platform:f45"\nPRETTY_NAME="Fedora Linux 45 (Workstation Edition)"\nANSI_COLOR="0;38;2;60;110;180"\nLOGO=fedora-logo-icon\nCPE_NAME="cpe:/o:fedoraproject:fedora:45"\nDEFAULT_HOSTNAME="fedora"\nHOME_URL="https://fedoraproject.org/"\nSUPPORT_URL="https://ask.fedoraproject.org/"\nBUG_REPORT_URL="https://bugzilla.redhat.com/"\nREDHAT_SUPPORT_PRODUCT="Fedora"\nREDHAT_SUPPORT_PRODUCT_VERSION=45\nSUPPORT_END=2027-12-08\nVARIANT="Workstation Edition"\nVARIANT_ID=workstation\n',
};

/** Ubuntu's programs that Arch and Fedora do not have */
const UBUNTU_ONLY = ['apt', 'apt-get', 'dpkg', 'crontab'];

/** /etc/skel/.bashrc of Arch Linux */
const ARCH_BASHRC = `#
# ~/.bashrc
#

# If not running interactively, don't do anything
[[ $- != *i* ]] && return

alias ls='ls --color=auto'
alias grep='grep --color=auto'
PS1='[\\u@\\h \\W]\\$ '
`;

/** /etc/skel/.bashrc of Fedora (the prompt comes from /etc/bashrc) */
const FEDORA_BASHRC = `# .bashrc

# Source global definitions
if [ -f /etc/bashrc ]; then
    . /etc/bashrc
fi

# User specific environment
if ! [[ "$PATH" =~ "$HOME/.local/bin:$HOME/bin:" ]]; then
    PATH="$HOME/.local/bin:$HOME/bin:$PATH"
fi
export PATH

# Uncomment the following line if you don't like systemctl's auto-paging feature:
# export SYSTEMD_PAGER=

# User specific aliases and functions
if [ -d ~/.bashrc.d ]; then
    for rc in ~/.bashrc.d/*; do
        if [ -f "$rc" ]; then
            . "$rc"
        fi
    done
fi
unset rc
`;

/** files of Arch and Fedora: package manager, sudoers, kernel */
function addDistro(fs: VFS, spec: SystemSpec) {
  const file = (p: string, content: string, mode = 0o644) => {
    fs.writeFile(p, content);
    fs.lookup(p)!.mode = mode;
  };
  const bin = (p: string) => file(p, '#!binary\n', 0o755);
  for (const [name, d] of registry) if (d.env === spec.unix) bin(`${d.dir ?? '/usr/bin'}/${name}`);
  if (spec.unix === 'arch') {
    bin('/usr/bin/makepkg');
    file('/etc/pacman.conf', '#\n# /etc/pacman.conf\n#\n[options]\nHoldPkg     = pacman glibc\nArchitecture = auto\nColor\nCheckSpace\nParallelDownloads = 5\nSigLevel    = Required DatabaseOptional\nLocalFileSigLevel = Optional\n\n[core]\nInclude = /etc/pacman.d/mirrorlist\n\n[extra]\nInclude = /etc/pacman.d/mirrorlist\n');
    fs.mkdir('/etc/pacman.d', true);
    file('/etc/pacman.d/mirrorlist', '## Worldwide\nServer = https://geo.mirror.pkgbuild.com/$repo/os/$arch\n');
    fs.mkdir('/var/lib/pacman/local', true);
    file('/etc/sudoers', '## Uncomment to allow members of group wheel to execute any command\n%wheel ALL=(ALL:ALL) ALL\n', 0o440);
  } else {
    fs.mkdir('/etc/dnf', true);
    file('/etc/dnf/dnf.conf', '# see `man dnf.conf` for defaults and possible options\n\n[main]\n');
    fs.mkdir('/etc/yum.repos.d', true);
    file('/etc/yum.repos.d/fedora.repo', '[fedora]\nname=Fedora $releasever - $basearch\nmetalink=https://mirrors.fedoraproject.org/metalink?repo=fedora-$releasever&arch=$basearch\nenabled=1\ngpgcheck=1\n');
    file('/etc/fedora-release', 'Fedora release 45 (Forty Five)\n');
    file('/etc/redhat-release', 'Fedora release 45 (Forty Five)\n');
    file('/etc/bashrc', '# /etc/bashrc\n\n# System wide functions and aliases\n# Environment stuff goes in /etc/profile\n\n  [ "$PS1" = "\\\\s-\\\\v\\\\\\$ " ] && PS1="[\\u@\\h \\W]\\\\$ "\n', 0o644);
    file('/etc/sudoers', '## Allows people in group wheel to run all commands\n%wheel\tALL=(ALL)\tALL\n', 0o440);
  }
  // the user is in the group wheel (sudo rights)
  file('/etc/group', `root:x:0:\nwheel:x:10:${spec.user}\n${spec.user}:x:1000:\n`);
  fs.mkdir('/usr/share/bash-completion', true);
}

const BASHRC = `# ~/.bashrc: executed by bash(1) for non-login shells.

# If not running interactively, don't do anything
case $- in
    *i*) ;;
      *) return;;
esac

# don't put duplicate lines or lines starting with space in the history.
HISTCONTROL=ignoreboth

# set a fancy prompt
PS1='\\u@\\h:\\w\\$ '

# enable color support of ls and also add handy aliases
alias ls='ls --color=auto'
alias grep='grep --color=auto'
alias fgrep='fgrep --color=auto'
alias egrep='egrep --color=auto'

# some more ls aliases
alias ll='ls -alF'
alias la='ls -A'
alias l='ls -CF'
`;

const PROFILE = `# ~/.profile: executed by the command interpreter for login shells.

# if running bash
if [ -n "$BASH_VERSION" ]; then
    # include .bashrc if it exists
    if [ -f "$HOME/.bashrc" ]; then
	. "$HOME/.bashrc"
    fi
fi

# set PATH so it includes user's private bin if it exists
if [ -d "$HOME/bin" ] ; then
    PATH="$HOME/bin:$PATH"
fi
`;

/** Build a fresh file system for the chosen OS. Files are owned by root unless created as the user. */
export function createFs(spec: SystemSpec): VFS {
  if (spec.os === 'windows') return createWinFs(spec);
  if (spec.unix === 'gitbash') return createGitBashFs(spec);
  if (isBsd(spec.unix)) return createFreeBsdFs(spec);
  if (spec.unix === 'openbsd') return createOpenBsdFs(spec);
  if (spec.unix === 'alpine') return createAlpineFs();
  const fs = new VFS();
  fs.now = () => Date.now();
  const home = homeOf(spec);
  fs.asRoot = true;
  const dir = (p: string, mode = 0o755) => {
    fs.mkdir(p, true);
    fs.lookup(p)!.mode = mode;
  };
  const file = (p: string, content: string, mode = 0o644) => {
    fs.writeFile(p, content);
    fs.lookup(p)!.mode = mode;
  };
  const bin = (p: string) => file(p, '#!binary\n', 0o755);

  if (spec.os === 'linux') {
    for (const d of ['boot', 'dev', 'etc', 'home', 'media', 'mnt', 'opt', 'proc', 'run', 'snap', 'srv', 'sys', 'usr/bin', 'usr/sbin', 'usr/lib', 'usr/local/bin', 'usr/share', 'var/log', 'var/lib', 'var/cache', 'var/tmp']) dir('/' + d);
    dir('/root', 0o700);
    dir('/tmp', 0o1777);
    fs.symlink('usr/bin', '/bin');
    fs.symlink('usr/sbin', '/sbin');
    fs.symlink('usr/lib', '/lib');
    const hn = hostName('linux', spec.unix);
    file('/etc/hostname', hn + '\n');
    file('/etc/hosts', (spec.unix === 'wsl' ? '# This file was automatically generated by WSL. To stop automatic generation of this file, add the following entry to /etc/wsl.conf:\n# [network]\n# generateHosts = false\n' : '') + `127.0.0.1\tlocalhost\n127.0.1.1\t${hn}\n` + '\n# The following lines are desirable for IPv6 capable hosts\n::1     ip6-localhost ip6-loopback\n');
    file('/etc/os-release', OS_RELEASE[isDistro(spec.unix) ? spec.unix : 'ubuntu']);
    const loginShell = spec.unix === 'fish' ? '/usr/bin/fish' : spec.unix === 'nu' ? '/usr/bin/nu' : '/bin/bash';
    file('/etc/passwd', `root:x:0:0:root:/root:/bin/bash\ndaemon:x:1:1:daemon:/usr/sbin:/usr/sbin/nologin\nbin:x:2:2:bin:/bin:/usr/sbin/nologin\nsys:x:3:3:sys:/dev:/usr/sbin/nologin\nwww-data:x:33:33:www-data:/var/www:/usr/sbin/nologin\nnobody:x:65534:65534:nobody:/nonexistent:/usr/sbin/nologin\n${spec.user}:x:1000:1000:${spec.user}:${home}:${loginShell}\n`);
    // Ubuntu groups; the user's groups match the output of id
    const u = spec.user;
    file('/etc/group', `root:x:0:\ndaemon:x:1:\nbin:x:2:\nsys:x:3:\nadm:x:4:syslog,${u}\ntty:x:5:\ndisk:x:6:\nlp:x:7:\nmail:x:8:\ncdrom:x:24:${u}\nsudo:x:27:${u}\naudio:x:29:\ndip:x:30:${u}\nwww-data:x:33:\nvideo:x:44:\nplugdev:x:46:${u}\nstaff:x:50:\nusers:x:100:${u}\nlpadmin:x:114:${u}\nnogroup:x:65534:\n${u}:x:1000:\n`);
    file('/etc/shadow', `root:*:20000:0:99999:7:::\n${spec.user}:$y$j9T$...:20000:0:99999:7:::\n`, 0o640);
    file('/etc/shells', '# /etc/shells: valid login shells\n/bin/sh\n/usr/bin/sh\n/bin/bash\n/usr/bin/bash\n/bin/rbash\n/usr/bin/rbash\n/usr/bin/dash\n' + (spec.unix === 'fish' ? '/usr/bin/fish\n/bin/fish\n' : spec.unix === 'nu' ? '/usr/bin/nu\n' : ''));
    file('/var/log/syslog', 'Dec  9 09:12:01 kadikoy systemd[1]: Started Daily apt download activities.\nDec  9 09:12:04 kadikoy kernel: [    0.000000] Linux version 6.8.0-88-generic\nDec  9 09:13:10 kadikoy NetworkManager[812]: <info>  device (wlp2s0): state change: activated\n', 0o640);
    for (const [name, d] of registry) {
      if (d.builtin || d.only === 'bsd' || d.env || name in PACKAGES || name in APT_EXTRA || ['sh', 'dash', 'bash'].includes(name)) continue;
      // Arch and Fedora have no apt
      if (isDistro(spec.unix) && UBUNTU_ONLY.includes(name)) continue;
      bin(`/usr/bin/${name}`);
    }
    if (isDistro(spec.unix)) addDistro(fs, spec);
    for (const n of EXTRA_BINARIES) bin(`/usr/bin/${n}`);
    bin('/usr/bin/bash');
    if (isDistro(spec.unix)) {
      // Arch and Fedora: sh is bash
      fs.symlink('bash', '/usr/bin/sh');
    } else {
      bin('/usr/bin/dash');
      fs.symlink('dash', '/usr/bin/sh');
    }
    if (spec.unix === 'fish') bin('/usr/bin/fish');
    if (spec.unix === 'nu') bin('/usr/bin/nu');
    // the git lessons assume an installed git (Ubuntu desktop: sudo apt install git)
    bin('/usr/bin/git');
    if (spec.unix === 'wsl') addWsl(fs, spec);
  } else {
    for (const d of ['Applications', 'Library', 'System/Library', 'Users/Shared', 'Volumes', 'bin', 'cores', 'dev', 'opt/homebrew/bin', 'private/etc', 'private/var/log', 'sbin', 'usr/bin', 'usr/lib', 'usr/libexec', 'usr/local/bin', 'usr/sbin', 'usr/share']) dir('/' + d);
    dir('/private/tmp', 0o1777);
    fs.symlink('private/etc', '/etc');
    fs.symlink('private/tmp', '/tmp');
    fs.symlink('private/var', '/var');
    for (const a of ['Safari.app', 'Utilities', 'Calculator.app', 'Notes.app']) dir('/Applications/' + a);
    file('/etc/hosts', '##\n# Host Database\n##\n127.0.0.1\tlocalhost\n255.255.255.255\tbroadcasthost\n::1             localhost\n');
    file('/etc/sudoers', '#\n# Sudoers file.\n#\nroot ALL = (ALL) ALL\n%admin  ALL = (ALL) ALL\n', 0o440);
    file('/etc/shells', '# List of acceptable shells for chpass(1).\n/bin/bash\n/bin/csh\n/bin/dash\n/bin/ksh\n/bin/sh\n/bin/tcsh\n/bin/zsh\n');
    for (const [name, d] of registry) {
      if (d.builtin || d.only === 'gnu' || d.env || name in PACKAGES || ['sh', 'dash', 'bash'].includes(name)) continue;
      if (d.dir === '/opt/homebrew/bin') bin(`/opt/homebrew/bin/${name}`);
      else bin(`${MAC_BIN.includes(name) ? '/bin' : '/usr/bin'}/${name}`);
    }
    for (const n of EXTRA_BINARIES) bin(`${MAC_BIN.includes(n) ? '/bin' : '/usr/bin'}/${n}`);
    for (const n of ['sh', 'bash', 'zsh']) bin(`/bin/${n}`);
    // Apple git from the Command Line Tools
    bin('/usr/bin/git');
  }

  // home directory, owned by the user
  fs.asRoot = true;
  dir(home, spec.os === 'linux' ? 0o750 : 0o755);
  const h = fs.lookup(home)!;
  h.owner = spec.user;
  h.group = spec.user;
  fs.asRoot = false;
  fs.user = spec.user;
  fs.group = spec.user;
  // macOS and Arch: umask 022, so new files are rw-r--r-- and folders rwxr-xr-x
  if (spec.os === 'macos' || spec.unix === 'arch') {
    fs.fileMode = 0o644;
    fs.dirMode = 0o755;
  }
  const folders = spec.os === 'linux' ? ['Desktop', 'Documents', 'Downloads', 'Music', 'Pictures', 'Public', 'Templates', 'Videos'] : ['Desktop', 'Documents', 'Downloads', 'Library', 'Movies', 'Music', 'Pictures', 'Public'];
  for (const f of folders) {
    fs.mkdir(`${home}/${f}`);
    fs.lookup(`${home}/${f}`)!.mode = 0o755;
  }
  if (spec.os === 'linux') {
    if (spec.unix === 'arch') {
      fs.writeFile(`${home}/.bashrc`, ARCH_BASHRC);
      fs.writeFile(`${home}/.bash_profile`, '#\n# ~/.bash_profile\n#\n\n[[ -f ~/.bashrc ]] && . ~/.bashrc\n');
      fs.writeFile(`${home}/.bash_logout`, '#\n# ~/.bash_logout\n#\n');
    } else if (spec.unix === 'fedora') {
      fs.writeFile(`${home}/.bashrc`, FEDORA_BASHRC);
      fs.writeFile(`${home}/.bash_profile`, '# .bash_profile\n\n# Get the aliases and functions\nif [ -f ~/.bashrc ]; then\n\t. ~/.bashrc\nfi\n\n# User specific environment and startup programs\n');
      fs.writeFile(`${home}/.bash_logout`, '# ~/.bash_logout\n');
    } else {
      fs.writeFile(`${home}/.bashrc`, BASHRC);
      fs.writeFile(`${home}/.profile`, PROFILE);
      fs.writeFile(`${home}/.bash_logout`, '# ~/.bash_logout: executed by bash(1) when login shell exits.\n');
    }
  } else {
    // the common folders of ~/Library (hidden in Finder)
    for (const d of ['Application Support', 'Caches', 'Containers', 'Fonts', 'Logs', 'Preferences', 'Saved Application State']) fs.mkdir(`${home}/Library/${d}`, true);
    fs.lookup(`${home}/Library`)!.mode = 0o700;
    fs.writeFile(`${home}/.zprofile`, '# Set PATH, MANPATH, etc., for Homebrew.\neval "$(/opt/homebrew/bin/brew shellenv)"\n');
    fs.mkdir(`${home}/.zsh_sessions`);
  }
  for (const p of [`${home}/.bashrc`, `${home}/.profile`, `${home}/.bash_profile`, `${home}/.bash_logout`, `${home}/.zprofile`]) {
    const n = fs.lookup(p);
    if (n) n.mode = 0o644;
  }
  return fs;
}

/** Sample files for free practice (sandbox). */
export function addSampleFiles(fs: VFS, spec: SystemSpec) {
  const home = homeOf(spec);
  if (spec.os === 'windows') {
    const w = (p: string, c: string) => fs.writeFile(`${home}/${p}`, c);
    w('Documents/notes.txt', 'Terminal Kadıköy\r\nBuy bread\r\nCall Ayşe\r\nLearn the terminal\r\n');
    w('Documents/todo.txt', 'Get-ChildItem\r\nSet-Location\r\nNew-Item\r\nCopy-Item\r\nMove-Item\r\nRemove-Item\r\n');
    fs.mkdir(`${home}/Documents/projects`);
    w('Documents/projects/README.md', '# My project\r\n\r\nThis is a sample project.\r\n');
    w('Downloads/photo.jpg', 'JFIF-binary-data');
    w('Music/playlist.txt', 'Barış Manço - Dönence\r\nSezen Aksu - Gidiyorum\r\nMFÖ - Ele Güne Karşı\r\n');
    return;
  }
  const w = (p: string, c: string) => {
    // FreeBSD homes have no Music folder: make the folders of the sample files
    fs.mkdir(`${home}/${p.slice(0, p.lastIndexOf('/'))}`, true);
    fs.writeFile(`${home}/${p}`, c);
  };
  w('Documents/notes.txt', 'Terminal Kadıköy\nBuy bread\nCall Ayşe\nLearn the terminal\n');
  w('Documents/todo.txt', 'ls\ncd\nmkdir\ncp\nmv\nrm\n');
  fs.mkdir(`${home}/Documents/projects`);
  w('Documents/projects/README.md', '# My project\n\nThis is a sample project.\n');
  w('Downloads/photo.jpg', 'JFIF-binary-data');
  w('Music/playlist.txt', 'Barış Manço - Dönence\nSezen Aksu - Gidiyorum\nMFÖ - Ele Güne Karşı\n');
}

/** A Windows 11 file system. Internal paths use '/', PowerShell shows them as C:\\... */
function createWinFs(spec: SystemSpec): VFS {
  const fs = new VFS();
  fs.now = () => Date.now();
  const home = homeOf(spec);
  fs.asRoot = true;
  const dir = (p: string) => {
    fs.mkdir(p, true);
    fs.lookup(p)!.mode = 0o755;
  };
  const file = (p: string, content: string, mode = 0o644) => {
    fs.writeFile(p, content);
    fs.lookup(p)!.mode = mode;
  };
  for (const d of ['PerfLogs', 'Program Files/PowerShell/7', 'Program Files/WindowsApps', 'Program Files/Common Files', 'Program Files (x86)/Microsoft/Edge/Application', 'ProgramData/Microsoft', 'Users/Public/Documents', 'Users/Public/Desktop', 'Windows/System32/drivers/etc', 'Windows/System32/WindowsPowerShell/v1.0', 'Windows/Temp', 'Windows/Fonts', 'Windows/Logs']) dir('/' + d);
  for (const exe of ['cmd.exe', 'PING.EXE', 'whoami.exe', 'HOSTNAME.EXE', 'ipconfig.exe', 'notepad.exe', 'calc.exe', 'where.exe', 'tree.com', 'winver.exe', 'systeminfo.exe', 'findstr.exe', 'tasklist.exe']) file('/Windows/System32/' + exe, 'MZ-binary', 0o755);
  file('/Windows/System32/WindowsPowerShell/v1.0/powershell.exe', 'MZ-binary', 0o755);
  file('/Program Files/PowerShell/7/pwsh.exe', 'MZ-binary', 0o755);
  file('/Windows/explorer.exe', 'MZ-binary', 0o755);
  file('/Windows/notepad.exe', 'MZ-binary', 0o755);
  file('/Windows/System32/drivers/etc/hosts', '# Copyright (c) 1993-2009 Microsoft Corp.\r\n#\r\n# This is a sample HOSTS file used by Microsoft TCP/IP for Windows.\r\n#\r\n# localhost name resolution is handled within DNS itself.\r\n#\t127.0.0.1       localhost\r\n#\t::1             localhost\r\n');
  file('/Windows/win.ini', '; for 16-bit app support\r\n[fonts]\r\n[extensions]\r\n[mci extensions]\r\n[files]\r\n[Mail]\r\nMAPI=1\r\n');
  file('/pagefile.sys', '', 0o600);
  // the protected system folders: only administrators may write
  for (const d of ['/Windows', '/Program Files', '/Program Files (x86)', '/Windows/System32']) fs.lookup(d)!.mode = 0o755;
  dir(home);
  const h = fs.lookup(home)!;
  h.owner = spec.user;
  h.group = spec.user;
  fs.asRoot = false;
  fs.user = spec.user;
  fs.group = spec.user;
  for (const f of ['Contacts', 'Desktop', 'Documents', 'Downloads', 'Favorites', 'Links', 'Music', 'OneDrive', 'Pictures', 'Saved Games', 'Searches', 'Videos', 'AppData/Local/Temp', 'AppData/Local/Microsoft/WindowsApps', 'AppData/Roaming/Microsoft/Windows/PowerShell/PSReadLine']) fs.mkdir(`${home}/${f}`, true);
  fs.writeFile(`${home}/NTUSER.DAT`, '');
  fs.writeFile(`${home}/AppData/Roaming/Microsoft/Windows/PowerShell/PSReadLine/ConsoleHost_history.txt`, '');
  return fs;
}

export function createShell(spec: SystemSpec, host: Host, fs?: VFS): AnyShell {
  const theFs = fs ?? createFs(spec);
  if (spec.os === 'windows') {
    const { CmdShell, PwshShell } = need('win');
    if (spec.ps === 'cmd') return new CmdShell(theFs, { user: spec.user, host: hostName('windows'), home: homeOf(spec) }, host);
    return new PwshShell(theFs, { user: spec.user, host: hostName('windows'), home: homeOf(spec), ps: spec.ps ?? '7' }, host);
  }
  if (spec.unix === 'fish') return new (need('fish').FishShell)(theFs, shellOptions({ ...spec, unix: undefined }), host);
  if (spec.unix === 'nu') return new (need('nu').NuShell)(theFs, shellOptions({ ...spec, unix: undefined }), host);
  if (spec.unix === 'tcsh') {
    const t = new (need('tcsh').TcshShell)(theFs, shellOptions(spec), host);
    // /usr/share/skel/dot.cshrc of FreeBSD
    for (const [k, v] of Object.entries({ h: 'history 25', j: 'jobs -l', la: 'ls -aF', lf: 'ls -FA', ll: 'ls -lAF' })) t.aliases.set(k, v);
    return t;
  }
  if (spec.unix === 'freebsd' || spec.unix === 'openbsd') return new Shell(theFs, shellOptions(spec), host);
  if (spec.unix === 'alpine') {
    const a = new Shell(theFs, shellOptions(spec), host);
    // the container runs as root
    a.root = true;
    theFs.asRoot = true;
    theFs.user = 'root';
    theFs.group = 'root';
    a.cwd = '/';
    a.setVar('PWD', '/');
    return a;
  }
  const sh = new Shell(theFs, shellOptions(spec), host);
  if (spec.unix === 'gitbash') {
    // /etc/profile.d/aliases.sh of Git for Windows
    sh.aliases.set('ls', 'ls -F --color=auto --show-control-chars');
    sh.aliases.set('ll', 'ls -l');
    // Cygwin shows the Windows group "None" (or its number) for files of the user
    theFs.group = GITBASH_GROUP;
    theFs.fileMode = 0o644;
    theFs.dirMode = 0o755;
    return sh;
  }
  if (spec.unix === 'arch') {
    // /etc/skel/.bashrc of Arch
    sh.aliases.set('ls', 'ls --color=auto');
    sh.aliases.set('grep', 'grep --color=auto');
    // Arch: UMASK 022 in /etc/login.defs, so new files are rw-r--r--
    sh.umask = 0o022;
    return sh;
  }
  if (spec.unix === 'fedora') {
    // /etc/profile.d/colorls.sh and colorgrep.sh of Fedora
    for (const [k, v] of Object.entries({ 'l.': 'ls -d .* --color=auto', ll: 'ls -l --color=auto', ls: 'ls --color=auto', grep: 'grep --color=auto', egrep: 'grep -E --color=auto', fgrep: 'grep -F --color=auto' })) sh.aliases.set(k, v);
    sh.cnfHook = (name, io) => fedoraCnf(sh, name, io);
    return sh;
  }
  if (spec.os === 'linux' && spec.unix !== 'sh') {
    // aliases from ~/.bashrc (sourced the simple way to keep startup fast)
    for (const [k, v] of Object.entries({ ls: 'ls --color=auto', grep: 'grep --color=auto', fgrep: 'fgrep --color=auto', egrep: 'egrep --color=auto', ll: 'ls -alF', la: 'ls -A', l: 'ls -CF' })) sh.aliases.set(k, v);
    sh.cnfHook = (name) => (name in PACKAGES || name in APT_EXTRA || name === 'vim' ? `Command '${name}' not found, but can be installed with:\nsudo apt install ${name}\n` : null);
  }
  return sh;
}

// ---------------------------------------------------------------- WSL and Git Bash
export const WSL_KERNEL = '6.18.54.1-microsoft-standard-WSL2';
export const WIN_BUILD = '10.0.26100.4652';
/** Git for Windows 2.56.1(2): Git 2.56.1, Bash 5.3.20, MSYS2 runtime from Cygwin 3.6.12 */
export const GIT_VERSION = '2.56.1.windows.2';
export const MSYS_RELEASE = '3.6.12-2f7a3a50.x86_64';
export const GITBASH_GROUP = '197121';

/** the Windows user folders, below a drive root (/mnt/c in WSL, /c in Git Bash) */
function windowsDrive(fs: VFS, root: string, user: string, mode: number) {
  const mk = (p: string) => {
    fs.mkdir(root + p, true);
    fs.lookup(root + p)!.mode = mode;
  };
  for (const d of ['/PerfLogs', '/Program Files/Common Files', '/Program Files (x86)', '/ProgramData', '/Users/Public', '/Windows/System32/drivers/etc', '/Windows/System32/WindowsPowerShell/v1.0', '/Windows/Temp']) mk(d);
  for (const f of ['Desktop', 'Documents', 'Downloads', 'Music', 'OneDrive', 'Pictures', 'Videos', 'AppData/Local/Microsoft/WindowsApps']) mk(`/Users/${user}/${f}`);
  const exe = (p: string) => {
    fs.writeFile(root + p, '#!binary\n');
    fs.lookup(root + p)!.mode = mode | 0o111;
  };
  for (const e of ['/Windows/System32/cmd.exe', '/Windows/explorer.exe', '/Windows/notepad.exe', '/Windows/System32/notepad.exe', '/Windows/System32/clip.exe', '/Windows/System32/ipconfig.exe']) exe(e);
  fs.writeFile(`${root}/Windows/System32/drivers/etc/hosts`, '# Copyright (c) 1993-2009 Microsoft Corp.\r\n#\r\n# This is a sample HOSTS file used by Microsoft TCP/IP for Windows.\r\n');
  fs.writeFile(`${root}/Users/${user}/Documents/rapor.txt`, 'Windows tarafindaki bir dosya.\r\nA file on the Windows side.\r\n');
  fs.writeFile(`${root}/Users/${user}/NTUSER.DAT`, '');
  for (const p of [`/Windows/System32/drivers/etc/hosts`, `/Users/${user}/Documents/rapor.txt`, `/Users/${user}/NTUSER.DAT`]) fs.lookup(root + p)!.mode = root === '/mnt/c' ? 0o777 : 0o644;
  // drvfs (WSL) shows every item as owned by the user; Cygwin keeps the modes above
  const walk = (p: string) => {
    const n = fs.lookup(p)!;
    if (root === '/mnt/c') {
      n.owner = user;
      n.group = user;
      n.mode = 0o777;
    } else if (n.type === 'dir') n.mode = 0o755;
    if (n.type === 'dir') for (const c of n.children!.keys()) walk(`${p}/${c}`);
  };
  walk(root);
}

/** WSL 2: Ubuntu plus the Windows drive at /mnt/c (files there show as rwxrwxrwx) */
function addWsl(fs: VFS, spec: SystemSpec) {
  const was = fs.asRoot;
  fs.asRoot = true;
  windowsDrive(fs, '/mnt/c', spec.user, 0o777);
  fs.mkdir('/mnt/wsl', true);
  fs.mkdir('/mnt/wslg', true);
  fs.writeFile('/etc/wsl.conf', '[boot]\nsystemd=true\n\n[user]\ndefault=' + spec.user + '\n');
  fs.writeFile('/proc/version', `Linux version ${WSL_KERNEL} (root@3e2b5a1c9d4f) (gcc (GCC) 13.2.0, GNU ld (GNU Binutils) 2.41) #1 SMP PREEMPT_DYNAMIC Tue Sep 30 18:04:12 UTC 2026\n`);
  const bin = (p: string) => {
    fs.writeFile(p, '#!binary\n');
    fs.lookup(p)!.mode = 0o755;
  };
  bin('/usr/bin/wslpath');
  // the Ubuntu image of WSL includes git
  bin('/usr/bin/git');
    fs.asRoot = was;
}

/** Git Bash: the MSYS2 tree of C:\Program Files\Git at "/", Windows drives at /c */
// ---------------------------------------------------------------- FreeBSD
export const FREEBSD_RELEASE = '15.1-RELEASE';
/** programs of FreeBSD's /bin (the rest are in /usr/bin) */
const BSD_BIN = ['ls', 'cat', 'cp', 'mv', 'rm', 'mkdir', 'rmdir', 'pwd', 'echo', 'date', 'chmod', 'ps', 'sleep', 'kill', 'ln', 'df', 'hostname', 'test', '[', 'expr', 'realpath'];
/** Linux and macOS programs that FreeBSD does not have */
const NOT_ON_FREEBSD = ['apt', 'apt-get', 'sudo', 'snap', 'systemctl', 'journalctl', 'dpkg', 'nano', 'lsb_release', 'free', 'useradd', 'open', 'pbcopy', 'pbpaste', 'say', 'defaults', 'mdfind', 'caffeinate', 'sw_vers', 'brew', 'pico', 'htop', 'vim', 'curl'];

function createFreeBsdFs(spec: SystemSpec): VFS {
  const fs = new VFS();
  fs.fileMode = 0o644;
  fs.dirMode = 0o755;
  fs.now = () => Date.now();
  fs.asRoot = true;
  const dir = (p: string, mode = 0o755) => {
    fs.mkdir(p, true);
    fs.lookup(p)!.mode = mode;
  };
  const file = (p: string, content: string, mode = 0o644) => {
    fs.writeFile(p, content);
    fs.lookup(p)!.mode = mode;
  };
  const bin = (p: string) => file(p, '#!binary\n', 0o555);
  for (const d of ['bin', 'boot/kernel', 'dev', 'etc/rc.d', 'home', 'lib', 'libexec', 'media', 'mnt', 'proc', 'rescue', 'sbin', 'usr/bin', 'usr/sbin', 'usr/lib', 'usr/libexec', 'usr/local/bin', 'usr/local/etc', 'usr/local/sbin', 'usr/share/skel', 'usr/ports', 'var/db/pkg', 'var/log', 'var/mail']) dir('/' + d);
  dir('/root', 0o750);
  dir('/tmp', 0o1777);
  for (const [name, d] of registry) {
    if (d.builtin || d.only === 'gnu' || (d.env && d.env !== 'freebsd') || name in PACKAGES || name in APT_EXTRA || NOT_ON_FREEBSD.includes(name) || ['bash', 'dash', 'zsh'].includes(name)) continue;
    bin(`${d.env === 'freebsd' ? d.dir ?? '/usr/bin' : BSD_BIN.includes(name) ? '/bin' : '/usr/bin'}/${name}`);
  }
  for (const n of EXTRA_BINARIES) bin(`${BSD_BIN.includes(n) ? '/bin' : '/usr/bin'}/${n}`);
  for (const n of ['sh', 'csh', 'tcsh']) bin(`/bin/${n}`);
  for (const n of ['ee', 'vi', 'fetch', 'doas']) if (!fs.lookup(`/usr/bin/${n}`)) bin(`/usr/bin/${n}`);
  fs.remove('/usr/bin/doas');
  const login = spec.unix === 'tcsh' ? '/bin/tcsh' : '/bin/sh';
  file('/etc/passwd', `root:*:0:0:Charlie &:/root:/bin/sh\ntoor:*:0:0:Bourne-again Superuser:/root:\ndaemon:*:1:1:Owner of many system processes:/root:/usr/sbin/nologin\n${spec.user}:*:1001:1001:${spec.user}:/home/${spec.user}:${login}\n`);
  file('/etc/group', `wheel:*:0:root,${spec.user}\ndaemon:*:1:\noperator:*:5:root\n${spec.user}:*:1001:\n`);
  file('/etc/shells', '# List of acceptable shells for chpass(1).\n# Ftpd will not allow users to connect who are not using\n# one of these shells.\n\n/bin/sh\n/bin/csh\n/bin/tcsh\n');
  file('/etc/hosts', '::1\t\t\tlocalhost localhost.my.domain\n127.0.0.1\t\tlocalhost localhost.my.domain\n');
  file('/etc/rc.conf', 'hostname="freebsd"\nifconfig_em0="DHCP"\nsshd_enable="YES"\nmoused_nondefault_enable="NO"\ndumpdev="AUTO"\nzfs_enable="YES"\n');
  file('/etc/os-release', `NAME=FreeBSD\nVERSION="${FREEBSD_RELEASE}"\nVERSION_ID="15.1"\nID=freebsd\nANSI_COLOR="0;31"\nPRETTY_NAME="FreeBSD ${FREEBSD_RELEASE}"\nCPE_NAME="cpe:/o:freebsd:freebsd:15.1"\nHOME_URL="https://FreeBSD.org/"\nBUG_REPORT_URL="https://bugs.FreeBSD.org/"\n`);
  file('/etc/motd.template', MOTD);
  file('/var/log/messages', 'Dec  9 09:12:01 freebsd syslogd: kernel boot file is /boot/kernel/kernel\nDec  9 09:12:01 freebsd kernel: Copyright (c) 1992-2026 The FreeBSD Project.\n', 0o644);
  dir('/usr/local/etc/pkg/repos');
  dir('/home/' + spec.user);
  fs.asRoot = false;
  const home = homeOf(spec);
  const h = fs.lookup(home)!;
  h.owner = spec.user;
  h.group = spec.user;
  fs.user = spec.user;
  fs.group = spec.user;
  // /usr/share/skel of FreeBSD
  fs.writeFile(`${home}/.shrc`, FREEBSD_SHRC);
  fs.writeFile(`${home}/.profile`, '# $FreeBSD$\n#\n# .profile - Bourne Shell startup script for login shells\n\n# set ENV to a file invoked each time sh is started for interactive use.\nENV=$HOME/.shrc; export ENV\n\n# Query terminal size; useful for serial lines.\nif [ -x /usr/bin/resizewin ] ; then /usr/bin/resizewin -z ; fi\n\n# Display a random cookie on each login.\nif [ -x /usr/bin/fortune ] ; then /usr/bin/fortune freebsd-tips ; fi\n');
  fs.writeFile(`${home}/.cshrc`, FREEBSD_CSHRC);
  fs.writeFile(`${home}/.login`, '# .login - csh login script, read by login shell, after `.cshrc\' at login.\n\n# Query terminal size; useful for serial lines.\nif ( -x /usr/bin/resizewin ) /usr/bin/resizewin -z\n\n# Display a random cookie on each login.\nif ( -x /usr/bin/fortune ) /usr/bin/fortune freebsd-tips\n');
  for (const f of ['Documents', 'Downloads']) fs.mkdir(`${home}/${f}`);
  return fs;
}

const MOTD = `FreeBSD ${'15.1-RELEASE'} (GENERIC) releng/15.1

Welcome to FreeBSD!

Release Notes, Errata: https://www.FreeBSD.org/releases/
Security Advisories:   https://www.FreeBSD.org/security/
FreeBSD Handbook:      https://www.FreeBSD.org/handbook/
FreeBSD FAQ:           https://www.FreeBSD.org/faq/
Questions List:        https://www.FreeBSD.org/lists/questions/
FreeBSD Forums:        https://forums.FreeBSD.org/

Documents installed with the system are in the /usr/local/share/doc/freebsd/
directory, or can be installed later with:  pkg install en-freebsd-doc
For other languages, replace "en" with a language code like de or fr.

Show the version of FreeBSD installed:  freebsd-version ; uname -a
Please include that output and any error messages when posting questions.
Introduction to manual pages:  man man
FreeBSD directory layout:      man hier

To change this login announcement, see motd(5).
`;
export const FREEBSD_MOTD = MOTD;

const FREEBSD_SHRC = `#
# .shrc - bourne shell startup file
#
# This file will be used if the shell is invoked for interactive use and
# the environment variable ENV is set to this file.
#
# see also sh(1), environ(7).
#

# file permissions: rwxr-xr-x
#
# umask	022

# Uncomment this to enable the builtin vi(1) command line editor in sh(1),
# e.g. ESC to go into visual mode.
# set -o vi

# some useful aliases
# alias h='fc -l'
# alias j=jobs
# alias m="$PAGER"
# alias ll='ls -laFo'
# alias l='ls -l'
# alias g='egrep -i'

# set prompt: \`\`username@hostname:directory $ ''
PS1="\\u@\\h:\\w \\\\$ "

# search path for cd(1)
# CDPATH=:$HOME
`;

const FREEBSD_CSHRC = `#
# .cshrc - csh resource script, read at beginning of execution by each shell
#
# see also csh(1), environ(7).
# more examples available at /usr/share/examples/csh/
#

alias h		history 25
alias j		jobs -l
alias la	ls -aF
alias lf	ls -FA
alias ll	ls -lAF

# A righteous umask
umask 22

set path = (/sbin /bin /usr/sbin /usr/bin /usr/local/sbin /usr/local/bin $HOME/bin)

setenv	EDITOR	vi
setenv	PAGER	less

if ($?prompt) then
	# An interactive shell -- set some stuff up
	set prompt = "%N@%m:%~ %# "
	set promptchars = "%#"

	set filec
	set history = 1000
	set savehist = (1000 merge)
	set autolist = ambiguous
	# Use history to aid expansion
	set autoexpand
	set autorehash
	set mail = (/var/mail/$USER)
endif
`;

// ---------------------------------------------------------------- OpenBSD
export const OPENBSD_RELEASE = '8.0';
const NOT_ON_OPENBSD = [...NOT_ON_FREEBSD, 'pkg', 'su', 'freebsd-version', 'sysctl'];

function createOpenBsdFs(spec: SystemSpec): VFS {
  const fs = new VFS();
  fs.fileMode = 0o644;
  fs.dirMode = 0o755;
  fs.now = () => Date.now();
  fs.asRoot = true;
  const dir = (p: string, mode = 0o755) => {
    fs.mkdir(p, true);
    fs.lookup(p)!.mode = mode;
  };
  const file = (p: string, content: string, mode = 0o644) => {
    fs.writeFile(p, content);
    fs.lookup(p)!.mode = mode;
  };
  const bin = (p: string) => file(p, '#!binary\n', 0o555);
  for (const d of ['bin', 'dev', 'etc/examples', 'home', 'mnt', 'sbin', 'usr/bin', 'usr/sbin', 'usr/lib', 'usr/libexec', 'usr/local/bin', 'usr/local/sbin', 'usr/X11R6/bin', 'usr/share', 'var/db/pkg', 'var/log', 'var/mail']) dir('/' + d);
  dir('/root', 0o700);
  dir('/tmp', 0o1777);
  for (const [name, d] of registry) {
    if (d.builtin || d.only === 'gnu' || (d.env && d.env !== 'openbsd') || name in PACKAGES || name in APT_EXTRA || NOT_ON_OPENBSD.includes(name) || ['bash', 'dash', 'zsh'].includes(name)) continue;
    bin(`${d.env === 'openbsd' ? d.dir ?? '/usr/bin' : BSD_BIN.includes(name) ? '/bin' : '/usr/bin'}/${name}`);
  }
  for (const n of EXTRA_BINARIES) bin(`${BSD_BIN.includes(n) ? '/bin' : '/usr/bin'}/${n}`);
  for (const n of ['sh', 'ksh', 'csh']) bin(`/bin/${n}`);
  for (const n of ['vi', 'mg', 'ftp']) if (!fs.lookup(`/usr/bin/${n}`)) bin(`/usr/bin/${n}`);
  file('/etc/passwd', `root:*:0:0:Charlie &:/root:/bin/ksh\ndaemon:*:1:1:The devil himself:/root:/sbin/nologin\n${spec.user}:*:1000:1000:${spec.user}:/home/${spec.user}:/bin/ksh\n`);
  file('/etc/group', `wheel:*:0:root,${spec.user}\ndaemon:*:1:daemon\nstaff:*:20:root\n${spec.user}:*:1000:\n`);
  file('/etc/shells', '# $OpenBSD: shells,v 1.8 2009/02/14 17:06:40 sobrado Exp $\n#\n# list of acceptable shells for chpass(1).\n# Ftpd will not allow users to connect who are not using\n# one of these shells.\n/bin/sh\n/bin/csh\n/bin/ksh\n');
  file('/etc/myname', 'openbsd.my.domain\n');
  file('/etc/installurl', 'https://cdn.openbsd.org/pub/OpenBSD\n');
  file('/etc/examples/doas.conf', '# $OpenBSD: doas.conf,v 1.1 2016/09/03 11:58:32 pirofti Exp $\n# Configuration sample file for doas(1).\n# See doas.conf(5) for syntax and examples.\n\n# Allow wheel by default\npermit keepenv :wheel\n');
  // the lessons use doas: a wheel rule as in /etc/examples
  file('/etc/doas.conf', 'permit persist :wheel\n', 0o600);
  file('/etc/motd', OPENBSD_MOTD);
  file('/etc/rc.conf.local', 'sshd_flags=\n');
  const home = homeOf(spec);
  dir(home);
  fs.asRoot = false;
  const h = fs.lookup(home)!;
  h.owner = spec.user;
  h.group = spec.user;
  fs.user = spec.user;
  fs.group = spec.user;
  // /etc/skel of OpenBSD
  fs.writeFile(`${home}/.profile`, '# $OpenBSD: dot.profile,v 1.8 2022/08/10 07:40:37 tb Exp $\n#\n# sh/ksh initialization\n\nPATH=$HOME/bin:/bin:/sbin:/usr/bin:/usr/sbin:/usr/X11R6/bin:/usr/local/bin:/usr/local/sbin\nexport PATH HOME TERM\n');
  fs.writeFile(`${home}/.kshrc`, '');
  fs.writeFile(`${home}/.cshrc`, '# $OpenBSD: dot.cshrc,v 1.10 2020/01/24 02:09:51 okan Exp $\n#\n# csh initialization\n\numask 022\nset path=(~/bin /bin /sbin /usr/{bin,sbin,X11R6/bin,local/bin,local/sbin})\n');
  return fs;
}

export const OPENBSD_MOTD = `OpenBSD 8.0 (GENERIC.MP) #0: Mon Oct 12 09:41:06 MDT 2026

Welcome to OpenBSD: The proactively secure Unix-like operating system.

Please use the sendbug(1) utility to report bugs in the system.
Before reporting a bug, please try to reproduce it with the latest
version of the code.  With bug reports, please try to ensure that
enough information to reproduce the problem is enclosed, and if a
known fix for it exists, include that as well.

`;

// ---------------------------------------------------------------- Alpine in a container
export const ALPINE_ID = '7f3c9a2b1d4e';
export const ALPINE_RELEASE = '3.25.0';
export const BUSYBOX = 'BusyBox v1.37.0 (2026-11-26 10:21:44 UTC) multi-call binary.';
/** BusyBox applets: one binary, many names (links) */
const APPLETS_BIN = ['ash', 'cat', 'chmod', 'cp', 'date', 'df', 'echo', 'grep', 'hostname', 'kill', 'ln', 'ls', 'mkdir', 'more', 'mv', 'ps', 'pwd', 'rm', 'rmdir', 'sed', 'sleep', 'touch', 'uname', 'vi'];
const APPLETS_USR = ['awk', 'clear', 'cut', 'diff', 'du', 'env', 'find', 'head', 'id', 'less', 'printenv', 'printf', 'sort', 'tail', 'tee', 'test', 'tr', 'uniq', 'uptime', 'wc', 'wget', 'which', 'whoami', 'xargs', 'yes', 'tty', 'nproc', 'seq', 'realpath', 'readlink', 'basename', 'dirname'];

function createAlpineFs(): VFS {
  const fs = new VFS();
  fs.now = () => Date.now();
  fs.asRoot = true;
  fs.user = 'root';
  fs.group = 'root';
  fs.fileMode = 0o644;
  fs.dirMode = 0o755;
  const dir = (p: string, mode = 0o755) => {
    fs.mkdir(p, true);
    fs.lookup(p)!.mode = mode;
  };
  const file = (p: string, content: string, mode = 0o644) => {
    fs.writeFile(p, content);
    fs.lookup(p)!.mode = mode;
  };
  for (const d of ['bin', 'dev', 'etc/apk', 'home', 'lib/apk/db', 'media', 'mnt', 'opt', 'proc', 'run', 'sbin', 'srv', 'sys', 'usr/bin', 'usr/sbin', 'usr/lib', 'usr/local/bin', 'usr/share', 'var/cache/apk', 'var/log']) dir('/' + d);
  dir('/root', 0o700);
  dir('/tmp', 0o1777);
  file('/bin/busybox', '#!binary\n', 0o755);
  for (const n of [...APPLETS_BIN, 'sh']) fs.symlink('/bin/busybox', `/bin/${n}`);
  for (const n of APPLETS_USR) if (!fs.lookup(`/usr/bin/${n}`)) fs.symlink('/bin/busybox', `/usr/bin/${n}`);
  file('/sbin/apk', '#!binary\n', 0o755);
  file('/etc/alpine-release', ALPINE_RELEASE + '\n');
  file('/etc/os-release', `NAME="Alpine Linux"\nID=alpine\nVERSION_ID=${ALPINE_RELEASE}\nPRETTY_NAME="Alpine Linux v3.25"\nHOME_URL="https://alpinelinux.org/"\nBUG_REPORT_URL="https://gitlab.alpinelinux.org/alpine/aports/-/issues"\n`);
  file('/etc/hostname', ALPINE_ID + '\n');
  file('/etc/hosts', `127.0.0.1\tlocalhost\n::1\tlocalhost ip6-localhost ip6-loopback\n172.17.0.2\t${ALPINE_ID}\n`);
  file('/etc/apk/repositories', 'https://dl-cdn.alpinelinux.org/alpine/v3.25/main\nhttps://dl-cdn.alpinelinux.org/alpine/v3.25/community\n');
  file('/etc/apk/world', 'alpine-baselayout\nalpine-keys\napk-tools\nbusybox\nca-certificates-bundle\nlibc-utils\n');
  file('/etc/passwd', 'root:x:0:0:root:/root:/bin/sh\nbin:x:1:1:bin:/bin:/sbin/nologin\ndaemon:x:2:2:daemon:/sbin:/sbin/nologin\nnobody:x:65534:65534:nobody:/:/sbin/nologin\n');
  file('/etc/group', 'root:x:0:root\nbin:x:1:root,bin,daemon\nwheel:x:10:root\nnobody:x:65534:\n');
  file('/etc/profile', "export PATH=\"/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin\"\nexport PAGER=less\numask 022\n\n# use nicer PS1 for bash and busybox ash\nif [ -n \"$BASH_VERSION\" -o \"$BB_ASH_VERSION\" ]; then\n\tPS1='\\h:\\w\\$ '\nelse\n\tPS1='${HOSTNAME%%.*}:$PWD'\n\t[ \"$(id -u)\" -eq 0 ] && PS1=\"${PS1}# \" || PS1=\"${PS1}\\$ \"\nfi\n");
  file('/.dockerenv', '');
  return fs;
}

function createGitBashFs(spec: SystemSpec): VFS {
  const fs = new VFS();
  fs.fileMode = 0o644;
  fs.dirMode = 0o755;
  fs.now = () => Date.now();
  fs.asRoot = true;
  const dir = (p: string) => {
    fs.mkdir(p, true);
    fs.lookup(p)!.mode = 0o755;
  };
  for (const d of ['/bin', '/cmd', '/dev', '/etc/profile.d', '/mingw64', '/ucrt64/bin', '/proc', '/tmp', '/usr/bin', '/usr/share', '/usr/lib']) dir(d);
  windowsDrive(fs, '/c', spec.user, 0o755);
  const bin = (p: string) => {
    fs.writeFile(p, '#!binary\n');
    fs.lookup(p)!.mode = 0o755;
  };
  for (const [name, d] of registry) {
    if (d.builtin || d.only === 'bsd' || d.env || name in PACKAGES || name in APT_EXTRA || ['sh', 'dash', 'bash'].includes(name)) continue;
    if (['apt', 'apt-get', 'sudo', 'snap', 'systemctl', 'journalctl', 'dpkg', 'service', 'useradd', 'adduser', 'passwd', 'nano', 'man', 'top', 'htop', 'free', 'lsb_release', 'wget'].includes(name)) continue;
    bin(`/usr/bin/${name}`);
  }
  for (const n of EXTRA_BINARIES) bin(`/usr/bin/${n}`);
  bin('/usr/bin/bash');
  bin('/usr/bin/sh');
  bin('/ucrt64/bin/git');
  bin('/cmd/git');
  fs.writeFile('/etc/profile.d/aliases.sh', "# Some good standards, which are not used if the user\n# creates his/her own .bashrc/.bash_profile\n\nalias ls='ls -F --color=auto --show-control-chars'\nalias ll='ls -l'\n");
  fs.writeFile('/etc/bash.bashrc', '# System-wide bashrc file\n');
  fs.writeFile('/etc/gitconfig', '[core]\n\tautocrlf = true\n\tfscache = true\n\tsymlinks = false\n[init]\n\tdefaultBranch = main\n');
  fs.asRoot = false;
  const home = homeOf(spec);
  const h = fs.lookup(home)!;
  h.owner = spec.user;
  fs.user = spec.user;
  fs.group = GITBASH_GROUP;
  const walk = (p: string) => {
    const n = fs.lookup(p)!;
    n.owner = spec.user;
    n.group = GITBASH_GROUP;
    if (n.type === 'dir') for (const c of n.children!.keys()) walk(`${p}/${c}`);
  };
  walk(home);
  fs.writeFile(`${home}/.bash_history`, '');
  fs.lookup(`${home}/.bash_history`)!.mode = 0o644;
  return fs;
}
