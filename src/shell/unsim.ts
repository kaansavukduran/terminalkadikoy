// Real commands that Terminal Kadıköy does not simulate.
// Before v1.40 these gave "command not found". That was false: the command exists on the
// real system. Now the engines print a marked note instead, and the error explainer says,
// in the learner's language, what the real command does.
// The lists name only programs that are part of the operating system or come with it.
// A name that an engine already simulates never reaches these lists at run time:
// the engines check them only after their own lookup fails.
import type { T } from '../i18n';

export type SimOs = 'ubuntu' | 'wsl' | 'arch' | 'fedora' | 'alpine' | 'macos' | 'freebsd' | 'openbsd' | 'gitbash' | 'windows' | 'cmd';

/** what each command does on a real system (one short sentence) */
export const WHAT: Record<string, T> = {
  // Linux (systemd, iproute2, util-linux, procps)
  systemctl: { tr: 'systemd hizmetlerini başlatır, durdurur ve durumunu gösterir.', en: 'starts and stops systemd services and shows their state.' },
  journalctl: { tr: 'systemd günlüğünü (log kayıtlarını) gösterir.', en: 'shows the systemd journal (the log).' },
  service: { tr: 'bir hizmeti başlatır, durdurur veya durumunu gösterir.', en: 'starts or stops a service, or shows its state.' },
  timedatectl: { tr: 'saati, tarihi ve saat dilimini gösterir ve ayarlar.', en: 'shows and sets the clock, the date and the time zone.' },
  hostnamectl: { tr: 'bilgisayarın adını ve sistem bilgisini gösterir.', en: 'shows the computer name and system information.' },
  loginctl: { tr: 'açık oturumları ve kullanıcıları gösterir.', en: 'shows the open sessions and users.' },
  ip: { tr: 'ağ arayüzlerini, adresleri ve yolları gösterir ve ayarlar.', en: 'shows and sets network interfaces, addresses and routes.' },
  ss: { tr: 'açık ağ bağlantılarını ve dinleyen portları gösterir.', en: 'shows the open network connections and listening ports.' },
  nslookup: { tr: 'bir alan adının IP adresini DNS sunucusuna sorar.', en: 'asks a DNS server for the IP address of a domain name.' },
  dig: { tr: 'DNS kayıtlarını ayrıntılı olarak sorar.', en: 'asks for DNS records and shows the full answer.' },
  traceroute: { tr: 'paketlerin hedefe giderken geçtiği yönlendiricileri gösterir.', en: 'shows the routers that packets go through to a target.' },
  tracepath: { tr: 'paketlerin hedefe giderken geçtiği yolu gösterir.', en: 'shows the path that packets take to a target.' },
  crontab: { tr: 'belirli zamanlarda kendiliğinden çalışacak komutları düzenler.', en: 'edits the commands that run by themselves at set times.' },
  lsblk: { tr: 'diskleri ve bölümleri ağaç biçiminde listeler.', en: 'lists disks and partitions as a tree.' },
  mount: { tr: 'bir disk bölümünü bir klasöre bağlar veya bağlı olanları listeler.', en: 'attaches a disk partition to a folder, or lists what is attached.' },
  umount: { tr: 'bağlı bir disk bölümünü ayırır.', en: 'detaches a mounted disk partition.' },
  fdisk: { tr: 'disk bölümlerini gösterir ve değiştirir. Yanlış kullanım veriyi siler.', en: 'shows and changes disk partitions. Wrong use erases data.' },
  lsusb: { tr: 'bağlı USB aygıtlarını listeler.', en: 'lists the connected USB devices.' },
  lspci: { tr: 'PCI aygıtlarını (ekran kartı, ağ kartı) listeler.', en: 'lists PCI devices (graphics card, network card).' },
  lscpu: { tr: 'işlemci bilgisini gösterir.', en: 'shows information about the processor.' },
  dmesg: { tr: 'çekirdeğin mesajlarını (aygıt ve sürücü olaylarını) gösterir.', en: 'shows the kernel messages (device and driver events).' },
  nmcli: { tr: 'NetworkManager ile ağ bağlantılarını yönetir.', en: 'manages network connections with NetworkManager.' },
  useradd: { tr: 'yeni bir kullanıcı hesabı açar.', en: 'creates a new user account.' },
  usermod: { tr: 'bir kullanıcı hesabını değiştirir (örnek: gruba ekler).', en: 'changes a user account (for example, adds it to a group).' },
  groupadd: { tr: 'yeni bir kullanıcı grubu açar.', en: 'creates a new user group.' },
  passwd: { tr: 'bir kullanıcının parolasını değiştirir.', en: 'changes the password of a user.' },
  shutdown: { tr: 'bilgisayarı kapatır veya yeniden başlatır.', en: 'turns the computer off or restarts it.' },
  reboot: { tr: 'bilgisayarı yeniden başlatır.', en: 'restarts the computer.' },
  lsof: { tr: 'açık dosyaları ve onları kullanan süreçleri listeler.', en: 'lists open files and the processes that use them.' },
  strace: { tr: 'bir programın çekirdeğe yaptığı çağrıları gösterir.', en: 'shows the calls that a program makes to the kernel.' },
  watch: { tr: 'bir komutu birkaç saniyede bir yeniden çalıştırır ve çıktısını gösterir.', en: 'runs a command again every few seconds and shows its output.' },
  python3: { tr: 'Python programlama dilinin yorumlayıcısıdır.', en: 'is the interpreter of the Python programming language.' },
  perl: { tr: 'Perl programlama dilinin yorumlayıcısıdır.', en: 'is the interpreter of the Perl programming language.' },
  'xdg-open': { tr: 'bir dosyayı veya adresi varsayılan uygulamayla açar.', en: 'opens a file or address with the default application.' },
  snap: { tr: 'Ubuntu\'da snap paketlerini kurar ve yönetir.', en: 'installs and manages snap packages on Ubuntu.' },
  ufw: { tr: 'Ubuntu\'nun basit güvenlik duvarını (firewall) yönetir.', en: 'manages the simple firewall of Ubuntu.' },
  'firewall-cmd': { tr: 'Fedora\'nun güvenlik duvarını (firewalld) yönetir.', en: 'manages the firewall of Fedora (firewalld).' },
  // Alpine (OpenRC)
  'rc-service': { tr: 'OpenRC ile bir hizmeti başlatır veya durdurur.', en: 'starts or stops a service with OpenRC.' },
  'rc-update': { tr: 'bir hizmetin açılışta başlamasını ayarlar (OpenRC).', en: 'sets a service to start at boot (OpenRC).' },
  'rc-status': { tr: 'OpenRC hizmetlerinin durumunu gösterir.', en: 'shows the state of the OpenRC services.' },
  // macOS
  defaults: { tr: 'macOS uygulama ve sistem ayarlarını okur ve yazar.', en: 'reads and writes macOS app and system settings.' },
  mdfind: { tr: 'Spotlight dizininde dosya arar.', en: 'finds files in the Spotlight index.' },
  mdls: { tr: 'bir dosyanın Spotlight bilgilerini gösterir.', en: 'shows the Spotlight data of a file.' },
  caffeinate: { tr: 'Mac\'in uyku moduna geçmesini engeller.', en: 'keeps the Mac from going to sleep.' },
  say: { tr: 'yazılan metni sesli okur.', en: 'speaks the text aloud.' },
  diskutil: { tr: 'diskleri ve bölümleri listeler ve yönetir.', en: 'lists and manages disks and volumes.' },
  hdiutil: { tr: 'disk görüntülerini (.dmg) açar ve oluşturur.', en: 'opens and creates disk images (.dmg).' },
  networksetup: { tr: 'ağ ayarlarını gösterir ve değiştirir.', en: 'shows and changes the network settings.' },
  scutil: { tr: 'sistem yapılandırmasını (bilgisayar adı, DNS) gösterir ve ayarlar.', en: 'shows and sets system configuration (computer name, DNS).' },
  softwareupdate: { tr: 'macOS güncellemelerini listeler ve kurar.', en: 'lists and installs macOS updates.' },
  launchctl: { tr: 'launchd hizmetlerini yönetir.', en: 'manages launchd services.' },
  system_profiler: { tr: 'donanım ve yazılım bilgisini ayrıntılı gösterir.', en: 'shows detailed hardware and software information.' },
  pmset: { tr: 'güç ve uyku ayarlarını gösterir ve değiştirir.', en: 'shows and changes the power and sleep settings.' },
  'xcode-select': { tr: 'komut satırı geliştirici araçlarını kurar ve seçer.', en: 'installs and selects the command line developer tools.' },
  osascript: { tr: 'AppleScript betiklerini çalıştırır.', en: 'runs AppleScript scripts.' },
  screencapture: { tr: 'ekran görüntüsü alır.', en: 'takes a screenshot.' },
  dscl: { tr: 'kullanıcı ve grup dizinini okur ve değiştirir.', en: 'reads and changes the user and group directory.' },
  plutil: { tr: 'özellik listesi (.plist) dosyalarını denetler ve dönüştürür.', en: 'checks and converts property list (.plist) files.' },
  ifconfig: { tr: 'ağ arayüzlerini ve adreslerini gösterir ve ayarlar.', en: 'shows and sets network interfaces and their addresses.' },
  netstat: { tr: 'ağ bağlantılarını ve istatistiklerini gösterir.', en: 'shows network connections and statistics.' },
  // FreeBSD and OpenBSD
  sysrc: { tr: '/etc/rc.conf ayarlarını güvenli biçimde okur ve yazar.', en: 'reads and writes /etc/rc.conf settings safely.' },
  'freebsd-update': { tr: 'FreeBSD temel sisteminin güvenlik güncellemelerini kurar.', en: 'installs security updates of the FreeBSD base system.' },
  sockstat: { tr: 'açık soketleri (ağ bağlantılarını) listeler.', en: 'lists open sockets (network connections).' },
  sysctl: { tr: 'çekirdek ayarlarını gösterir ve değiştirir.', en: 'shows and changes kernel settings.' },
  kldstat: { tr: 'yüklü çekirdek modüllerini listeler.', en: 'lists the loaded kernel modules.' },
  zfs: { tr: 'ZFS dosya sistemlerini yönetir.', en: 'manages ZFS file systems.' },
  zpool: { tr: 'ZFS disk havuzlarını yönetir.', en: 'manages ZFS storage pools.' },
  gpart: { tr: 'disk bölümlerini gösterir ve değiştirir.', en: 'shows and changes disk partitions.' },
  jls: { tr: 'çalışan jail ortamlarını listeler.', en: 'lists the running jails.' },
  rcctl: { tr: 'OpenBSD hizmetlerini başlatır, durdurur ve ayarlar.', en: 'starts, stops and configures OpenBSD services.' },
  syspatch: { tr: 'OpenBSD temel sistemine güvenlik yamalarını kurar.', en: 'installs security patches of the OpenBSD base system.' },
  sysupgrade: { tr: 'OpenBSD\'yi yeni sürüme yükseltir.', en: 'upgrades OpenBSD to a new release.' },
  pfctl: { tr: 'pf güvenlik duvarını yönetir.', en: 'manages the pf firewall.' },
  fw_update: { tr: 'aygıt yazılımı (firmware) paketlerini kurar.', en: 'installs firmware packages.' },
  // Windows (PowerShell cmdlets)
  'get-service': { tr: 'Windows hizmetlerini ve durumlarını listeler.', en: 'lists Windows services and their state.' },
  'start-service': { tr: 'bir Windows hizmetini başlatır.', en: 'starts a Windows service.' },
  'stop-service': { tr: 'bir Windows hizmetini durdurur.', en: 'stops a Windows service.' },
  'restart-service': { tr: 'bir Windows hizmetini yeniden başlatır.', en: 'restarts a Windows service.' },
  'get-netipaddress': { tr: 'ağ arayüzlerinin IP adreslerini gösterir.', en: 'shows the IP addresses of the network interfaces.' },
  'get-netadapter': { tr: 'ağ bağdaştırıcılarını listeler.', en: 'lists the network adapters.' },
  'get-nettcpconnection': { tr: 'açık TCP bağlantılarını listeler.', en: 'lists the open TCP connections.' },
  'test-netconnection': { tr: 'bir bilgisayara veya porta bağlantıyı dener.', en: 'tests a connection to a computer or a port.' },
  'resolve-dnsname': { tr: 'bir alan adını DNS ile çözer.', en: 'resolves a domain name with DNS.' },
  'export-csv': { tr: 'nesneleri CSV (virgülle ayrılmış) dosyasına yazar.', en: 'writes objects to a CSV (comma-separated) file.' },
  'import-csv': { tr: 'bir CSV dosyasını nesnelere çevirir.', en: 'reads a CSV file into objects.' },
  'get-ciminstance': { tr: 'CIM/WMI ile sistem bilgisi okur.', en: 'reads system information with CIM/WMI.' },
  'get-computerinfo': { tr: 'bilgisayar ve Windows bilgisini gösterir.', en: 'shows information about the computer and Windows.' },
  'get-winevent': { tr: 'Windows olay günlüklerini okur.', en: 'reads the Windows event logs.' },
  'get-volume': { tr: 'disk birimlerini ve boş alanı gösterir.', en: 'shows the disk volumes and free space.' },
  'get-disk': { tr: 'diskleri listeler.', en: 'lists the disks.' },
  'get-scheduledtask': { tr: 'zamanlanmış görevleri listeler.', en: 'lists the scheduled tasks.' },
  'install-module': { tr: 'PowerShell Gallery\'den bir modül kurar.', en: 'installs a module from the PowerShell Gallery.' },
  'find-module': { tr: 'PowerShell Gallery\'de modül arar.', en: 'finds modules in the PowerShell Gallery.' },
  // Windows programs (PowerShell, cmd and Git Bash can start them)
  winget: { tr: 'Windows Paket Yöneticisidir. Uygulama arar, kurar ve günceller.', en: 'is the Windows Package Manager: finds, installs and updates apps.' },
  ipconfig: { tr: 'ağ arayüzlerinin IP ayarlarını gösterir.', en: 'shows the IP settings of the network interfaces.' },
  tracert: { tr: 'paketlerin hedefe giderken geçtiği yönlendiricileri gösterir.', en: 'shows the routers that packets go through to a target.' },
  tasklist: { tr: 'çalışan programları (süreçleri) listeler.', en: 'lists the running programs (processes).' },
  taskkill: { tr: 'çalışan bir programı (süreci) sonlandırır.', en: 'ends a running program (process).' },
  systeminfo: { tr: 'Windows ve donanım bilgisini gösterir.', en: 'shows information about Windows and the hardware.' },
  sfc: { tr: 'Windows sistem dosyalarını denetler ve onarır. Yönetici yetkisi ister.', en: 'checks and repairs Windows system files. It needs administrator rights.' },
  chkdsk: { tr: 'diski hatalara karşı denetler. Onarım yönetici yetkisi ister.', en: 'checks a disk for errors. A repair needs administrator rights.' },
  robocopy: { tr: 'klasörleri güvenilir biçimde kopyalar ve eşitler.', en: 'copies and mirrors folders reliably.' },
  sc: { tr: 'Windows hizmetlerini sorgular ve ayarlar.', en: 'queries and configures Windows services.' },
  reg: { tr: 'Windows kayıt defterini okur ve değiştirir.', en: 'reads and changes the Windows registry.' },
  schtasks: { tr: 'zamanlanmış görevleri oluşturur ve listeler.', en: 'creates and lists scheduled tasks.' },
  diskpart: { tr: 'diskleri ve bölümleri yönetir. Yanlış kullanım veriyi siler.', en: 'manages disks and partitions. Wrong use erases data.' },
  wsl: { tr: 'Linux için Windows Alt Sistemi\'ni (WSL) yönetir ve başlatır.', en: 'manages and starts the Windows Subsystem for Linux (WSL).' },
  notepad: { tr: 'Not Defteri\'ni açar.', en: 'opens Notepad.' },
  explorer: { tr: 'Dosya Gezgini\'ni açar.', en: 'opens File Explorer.' },
  control: { tr: 'Denetim Masası\'nı açar.', en: 'opens Control Panel.' },
};

// Each list names only programs that the default install of that system has.
// (A program that the default install does not have gives "not found" there too.)
const SYSTEMD = ['systemctl', 'journalctl', 'timedatectl', 'hostnamectl', 'loginctl', 'shutdown', 'reboot'];
const LINUX_CORE = ['ip', 'ss', 'tracepath', 'lsblk', 'mount', 'umount', 'fdisk', 'lscpu', 'dmesg', 'useradd', 'usermod', 'groupadd', 'passwd', 'watch'];
const UBUNTU = [...SYSTEMD, ...LINUX_CORE, 'service', 'nslookup', 'dig', 'crontab', 'lsof', 'strace', 'python3', 'perl', 'snap', 'ufw'];
const BSD = ['traceroute', 'crontab', 'mount', 'umount', 'dmesg', 'ifconfig', 'netstat', 'sysctl', 'shutdown', 'reboot', 'passwd'];
const WIN_PROGRAMS = ['winget', 'ipconfig', 'tracert', 'nslookup', 'netstat', 'tasklist', 'taskkill', 'systeminfo', 'sfc', 'chkdsk', 'robocopy', 'sc', 'reg', 'schtasks', 'diskpart', 'shutdown', 'wsl', 'notepad', 'explorer', 'control'];

export const UNSIM: Record<SimOs, string[]> = {
  ubuntu: [...UBUNTU, 'lsusb', 'lspci', 'nmcli', 'xdg-open'],
  wsl: UBUNTU,
  arch: [...SYSTEMD, ...LINUX_CORE, 'perl'],
  fedora: [...SYSTEMD, ...LINUX_CORE, 'lsusb', 'lspci', 'nmcli', 'python3', 'xdg-open', 'firewall-cmd'],
  alpine: ['rc-service', 'rc-update', 'rc-status', 'ip', 'ifconfig', 'netstat', 'nslookup', 'traceroute', 'crontab', 'mount', 'umount', 'dmesg', 'passwd', 'reboot', 'watch'],
  macos: [...BSD, 'defaults', 'mdfind', 'mdls', 'caffeinate', 'say', 'diskutil', 'hdiutil', 'networksetup', 'scutil', 'softwareupdate', 'launchctl', 'system_profiler', 'pmset', 'xcode-select', 'osascript', 'screencapture', 'dscl', 'plutil', 'nslookup', 'dig', 'lsof', 'python3', 'perl'],
  freebsd: [...BSD, 'service', 'sysrc', 'freebsd-update', 'sockstat', 'kldstat', 'zfs', 'zpool', 'gpart', 'jls'],
  openbsd: [...BSD, 'rcctl', 'syspatch', 'sysupgrade', 'pfctl', 'fw_update', 'nslookup', 'dig', 'perl'],
  gitbash: ['winget', 'ipconfig', 'tracert', 'tasklist', 'taskkill', 'systeminfo', 'robocopy', 'notepad', 'explorer', 'perl'],
  windows: ['Get-Service', 'Start-Service', 'Stop-Service', 'Restart-Service', 'Get-NetIPAddress', 'Get-NetAdapter', 'Get-NetTCPConnection', 'Test-NetConnection', 'Resolve-DnsName', 'Export-Csv', 'Import-Csv', 'Get-CimInstance', 'Get-ComputerInfo', 'Get-WinEvent', 'Get-Volume', 'Get-Disk', 'Get-ScheduledTask', 'Install-Module', 'Find-Module', ...WIN_PROGRAMS],
  cmd: WIN_PROGRAMS,
};

/** the marker that every engine prints; the error explainer looks for it */
export const UNSIM_MARK = 'this real command is not simulated in Terminal Kadıköy';

/** the canonical name if `name` is a real, unsimulated command on this OS, else null.
 *  Windows names ignore case and accept .exe; Unix names must match exactly. */
export function unsimulated(os: SimOs, name: string): string | null {
  const win = os === 'windows' || os === 'cmd';
  const n = win ? name.toLowerCase().replace(/\.(exe|com)$/, '') : os === 'gitbash' ? name.replace(/\.exe$/i, '') : name;
  for (const c of UNSIM[os]) if ((win ? c.toLowerCase() : c) === n) return c;
  return null;
}

/** the text an engine prints (one line) */
export function unsimLine(name: string): string {
  return `${name}: ${UNSIM_MARK}\n`;
}

/** what the real command does, or null */
export function unsimWhat(name: string): T | null {
  return WHAT[name] ?? WHAT[name.toLowerCase().replace(/\.(exe|com)$/i, '')] ?? null;
}

/** the system a Unix-like shell stands for, from its options */
export function simOsOf(opt: { flavor: string; env?: string }): SimOs {
  if (opt.env) return opt.env as SimOs;
  return opt.flavor === 'bsd' ? 'macos' : 'ubuntu';
}
