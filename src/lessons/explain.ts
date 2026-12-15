// "What did this line do?": splits a command line of a POSIX-style shell into its parts
// (commands, options, arguments, wildcards, pipes, redirections) and says what each part
// means. A small dictionary covers the commands of the lessons.
import type { T } from '../i18n';

const t = (tr: string, en: string): T => ({ tr, en });
const UNKNOWN: T = t('komut: bu sözlükte yok (kendi tanımladığın bir işlev, takma ad veya program olabilir)', 'command: not in this dictionary (it can be a function, an alias or a program of your own)');

interface CmdInfo {
  d: T;
  o?: Record<string, T>;
}

export const DICT: Record<string, CmdInfo> = {
  ls: { d: t('klasörün içini listeler', 'lists the contents of a folder'), o: { '-l': t('uzun liste: izinler, sahip, boyut, tarih', 'long list: permissions, owner, size, date'), '-a': t('gizli dosyaları da gösterir (adı `.` ile başlayan)', 'also shows hidden files (names that start with `.`)'), '-h': t('boyutları okunur birimle yazar (K, M, G)', 'writes sizes in readable units (K, M, G)'), '-R': t('alt klasörleri de listeler', 'also lists the subfolders'), '-t': t('değişme zamanına göre sıralar', 'sorts by modification time'), '-r': t('sırayı ters çevirir', 'reverses the order'), '-1': t('her satıra bir ad yazar', 'writes one name on each line') } },
  cd: { d: t('bulunduğun klasörü değiştirir', 'changes the folder you are in') },
  pwd: { d: t('bulunduğun klasörün tam yolunu yazar', 'prints the full path of the folder you are in') },
  mkdir: { d: t('yeni klasör oluşturur', 'creates a new folder'), o: { '-p': t('eksik üst klasörleri de oluşturur; klasör varsa hata vermez', 'also creates missing parent folders; no error if the folder exists'), '-v': t('yaptığını yazar', 'prints what it does') } },
  rmdir: { d: t('boş bir klasörü siler', 'removes an empty folder') },
  touch: { d: t('boş dosya oluşturur veya dosyanın tarihini günceller', 'creates an empty file or updates the date of a file') },
  cp: { d: t('dosya kopyalar: önce kaynak, sonra hedef', 'copies files: first the source, then the target'), o: { '-r': t('klasörü içindekilerle kopyalar', 'copies a folder with its contents'), '-R': t('klasörü içindekilerle kopyalar', 'copies a folder with its contents'), '-i': t('üzerine yazmadan önce sorar', 'asks before it overwrites'), '-v': t('yaptığını yazar', 'prints what it does'), '-n': t('var olan dosyanın üzerine yazmaz', 'does not overwrite a file that exists') } },
  mv: { d: t('taşır veya adını değiştirir: önce kaynak, sonra hedef', 'moves or renames: first the source, then the target'), o: { '-i': t('üzerine yazmadan önce sorar', 'asks before it overwrites'), '-v': t('yaptığını yazar', 'prints what it does'), '-n': t('var olan dosyanın üzerine yazmaz', 'does not overwrite a file that exists') } },
  rm: { d: t('dosya siler; çöp kutusu yoktur', 'removes files; there is no trash'), o: { '-r': t('klasörü içindekilerle siler', 'removes a folder with its contents'), '-R': t('klasörü içindekilerle siler', 'removes a folder with its contents'), '-f': t('sormaz, yok olan dosya için hata vermez', 'does not ask, no error for a missing file'), '-i': t('her dosyadan önce sorar', 'asks before each file'), '-v': t('yaptığını yazar', 'prints what it does') } },
  cat: { d: t('dosyaların içini ekrana yazar (veya birleştirir)', 'prints the contents of files (or joins them)'), o: { '-n': t('satır numarası ekler', 'adds line numbers') } },
  less: { d: t('dosyayı sayfa sayfa gösterir (çıkmak için q)', 'shows a file page by page (q to quit)') },
  more: { d: t('dosyayı sayfa sayfa gösterir', 'shows a file page by page') },
  head: { d: t('dosyanın ilk satırlarını yazar (10 satır)', 'prints the first lines of a file (10 lines)'), o: { '-n': t('kaç satır yazılacağını verir', 'gives how many lines to print') } },
  tail: { d: t('dosyanın son satırlarını yazar (10 satır)', 'prints the last lines of a file (10 lines)'), o: { '-n': t('kaç satır yazılacağını verir', 'gives how many lines to print'), '-f': t('dosyayı izler, yeni satırları yazar', 'follows the file and prints new lines') } },
  echo: { d: t('verilen metni yazar', 'prints the given text'), o: { '-n': t('sona satır sonu eklemez', 'adds no newline at the end'), '-e': t('`\\n` gibi kaçış işaretlerini açar', 'expands escapes like `\\n`') } },
  printf: { d: t('metni bir biçime göre yazar', 'prints text by a format') },
  grep: { d: t('satırlarda metin arar, eşleşen satırları yazar', 'searches lines for a text and prints the matching lines'), o: { '-i': t('büyük-küçük harfe bakmaz', 'ignores upper and lower case'), '-c': t('yalnız eşleşen satır sayısını yazar', 'prints only the number of matching lines'), '-n': t('satır numarasını yazar', 'prints the line number'), '-v': t('eşleşMEYEN satırları yazar', 'prints the lines that do NOT match'), '-r': t('klasörlerin içinde de arar', 'also searches inside folders'), '-l': t('yalnız dosya adlarını yazar', 'prints only the file names'), '-w': t('yalnız tam kelimeyle eşleşir', 'matches whole words only'), '-E': t('genişletilmiş düzenli ifade kullanır', 'uses extended regular expressions') } },
  wc: { d: t('satır, kelime ve bayt sayar', 'counts lines, words and bytes'), o: { '-l': t('yalnız satırları sayar', 'counts only lines'), '-w': t('yalnız kelimeleri sayar', 'counts only words'), '-c': t('yalnız baytları sayar', 'counts only bytes') } },
  sort: { d: t('satırları sıralar', 'sorts lines'), o: { '-n': t('sayıya göre sıralar', 'sorts by number'), '-r': t('ters sıralar', 'sorts in reverse'), '-u': t('tekrar eden satırları bir kez yazar', 'prints repeated lines once'), '-k': t('hangi sütuna göre sıralanacağını verir', 'gives the column to sort by') } },
  uniq: { d: t('art arda tekrar eden satırları bir kez yazar', 'prints lines that repeat one after another once'), o: { '-c': t('her satırın önüne kaç kez geçtiğini yazar', 'writes how many times each line occurs'), '-d': t('yalnız tekrar eden satırları yazar', 'prints only the repeated lines') } },
  cut: { d: t('satırlardan sütun keser', 'cuts columns from lines'), o: { '-d': t('sütun ayracını verir', 'gives the column separator'), '-f': t('hangi sütunların alınacağını verir', 'gives which columns to take'), '-c': t('hangi karakterlerin alınacağını verir', 'gives which characters to take') } },
  tr: { d: t('karakterleri değiştirir veya siler', 'replaces or deletes characters'), o: { '-d': t('karakterleri siler', 'deletes characters') } },
  find: { d: t('klasör ağacında dosya arar', 'searches a folder tree for files'), o: { '-name': t('ada göre arar (joker kullanılabilir)', 'searches by name (wildcards allowed)'), '-type': t('türe göre arar: `f` dosya, `d` klasör', 'searches by type: `f` file, `d` folder'), '-size': t('boyuta göre arar', 'searches by size'), '-mtime': t('değişme gününe göre arar', 'searches by modification day'), '-exec': t('bulunan her dosya için komut çalıştırır', 'runs a command for each file found'), '-iname': t('ada göre arar, büyük-küçük harfe bakmaz', 'searches by name, ignores case') } },
  chmod: { d: t('dosya izinlerini değiştirir', 'changes file permissions'), o: { '-R': t('klasörün içindekilere de uygular', 'also applies to the contents of a folder') } },
  chown: { d: t('dosyanın sahibini değiştirir', 'changes the owner of a file'), o: { '-R': t('klasörün içindekilere de uygular', 'also applies to the contents of a folder') } },
  sudo: { d: t('sonraki komutu yönetici (root) olarak çalıştırır', 'runs the next command as the administrator (root)') },
  doas: { d: t('sonraki komutu yönetici (root) olarak çalıştırır (OpenBSD)', 'runs the next command as the administrator (root) (OpenBSD)') },
  man: { d: t('bir komutun kılavuz sayfasını açar', 'opens the manual page of a command') },
  which: { d: t('bir komutun hangi dosya olduğunu yazar', 'prints which file a command is') },
  type: { d: t('bir adın ne olduğunu yazar: komut, takma ad, yerleşik', 'prints what a name is: command, alias, builtin') },
  history: { d: t('önceki komutları listeler', 'lists the earlier commands') },
  clear: { d: t('ekranı temizler', 'clears the screen') },
  nano: { d: t('metin düzenleyiciyi açar', 'opens the text editor') },
  vim: { d: t('vim düzenleyiciyi açar (çıkmak: Esc, sonra :q)', 'opens the vim editor (to quit: Esc, then :q)') },
  vi: { d: t('vi düzenleyiciyi açar (çıkmak: Esc, sonra :q)', 'opens the vi editor (to quit: Esc, then :q)') },
  tar: { d: t('arşiv oluşturur veya açar', 'creates or extracts an archive'), o: { '-c': t('yeni arşiv oluşturur', 'creates a new archive'), '-x': t('arşivi açar', 'extracts an archive'), '-t': t('arşivin içini listeler', 'lists the contents of an archive'), '-z': t('gzip ile sıkıştırır veya açar', 'compresses or decompresses with gzip'), '-v': t('işlenen dosyaları yazar', 'prints the files it handles'), '-f': t('arşiv dosyasının adını verir', 'gives the name of the archive file'), '-C': t('hedef klasörü verir', 'gives the target folder') } },
  gzip: { d: t('dosyayı sıkıştırır (.gz)', 'compresses a file (.gz)'), o: { '-d': t('sıkıştırmayı açar', 'decompresses'), '-k': t('asıl dosyayı tutar', 'keeps the original file') } },
  gunzip: { d: t('.gz dosyasını açar', 'decompresses a .gz file') },
  zip: { d: t('zip arşivi oluşturur', 'creates a zip archive'), o: { '-r': t('klasörü içindekilerle ekler', 'adds a folder with its contents') } },
  unzip: { d: t('zip arşivini açar', 'extracts a zip archive'), o: { '-l': t('arşivin içini listeler', 'lists the contents of the archive') } },
  ps: { d: t('çalışan süreçleri listeler', 'lists the running processes'), o: { '-e': t('bütün süreçleri gösterir', 'shows all processes'), '-f': t('tam bilgi gösterir', 'shows full information') } },
  kill: { d: t('bir sürece sinyal gönderir (normalde: dur)', 'sends a signal to a process (normally: stop)'), o: { '-9': t('süreci zorla durdurur (SIGKILL)', 'stops the process by force (SIGKILL)') } },
  top: { d: t('süreçleri canlı gösterir (çıkmak için q)', 'shows processes live (q to quit)') },
  jobs: { d: t('bu kabuktaki arka plan işlerini listeler', 'lists the background jobs of this shell') },
  curl: { d: t('bir adresten veri indirir ve yazar', 'downloads data from an address and prints it'), o: { '-o': t('çıktıyı verilen dosyaya yazar', 'writes the output into the given file'), '-O': t('uzak dosyanın adıyla kaydeder', 'saves with the name of the remote file'), '-I': t('yalnız başlıkları gösterir', 'shows only the headers'), '-L': t('yönlendirmeleri izler', 'follows redirects'), '-s': t('ilerleme çubuğunu göstermez', 'shows no progress bar') } },
  wget: { d: t('bir adresten dosya indirir', 'downloads a file from an address'), o: { '-O': t('kaydedilecek dosyanın adını verir', 'gives the name of the file to save'), '-q': t('sessiz çalışır', 'works quietly') } },
  ping: { d: t('bir bilgisayara ulaşılıp ulaşılmadığını dener', 'tests if a computer can be reached'), o: { '-c': t('kaç paket gönderileceğini verir', 'gives how many packets to send') } },
  ssh: { d: t('uzak bir bilgisayara güvenli bağlanır', 'connects securely to a remote computer'), o: { '-p': t('bağlantı noktasını (port) verir', 'gives the port'), '-i': t('kimlik (anahtar) dosyasını verir', 'gives the identity (key) file') } },
  scp: { d: t('dosyayı uzak bir bilgisayara veya oradan kopyalar', 'copies a file to or from a remote computer'), o: { '-r': t('klasörü içindekilerle kopyalar', 'copies a folder with its contents'), '-P': t('bağlantı noktasını (port) verir', 'gives the port') } },
  git: { d: t('sürüm denetimi: alt komut neyin yapılacağını söyler', 'version control: the subcommand says what to do') },
  sed: { d: t('akan metni düzenler (örneğin bul ve değiştir)', 'edits a stream of text (for example find and replace)'), o: { '-i': t('dosyanın kendisini değiştirir', 'changes the file itself'), '-n': t('yalnız istenen satırları yazar', 'prints only the requested lines'), '-E': t('genişletilmiş düzenli ifade kullanır', 'uses extended regular expressions') } },
  awk: { d: t('satırları sütunlara böler ve işler', 'splits lines into columns and processes them'), o: { '-F': t('sütun ayracını verir', 'gives the column separator') } },
  apt: { d: t('Debian/Ubuntu paket yöneticisi', 'the Debian/Ubuntu package manager') },
  dnf: { d: t('Fedora paket yöneticisi', 'the Fedora package manager') },
  pacman: { d: t('Arch paket yöneticisi', 'the Arch package manager') },
  apk: { d: t('Alpine paket yöneticisi', 'the Alpine package manager') },
  pkg: { d: t('FreeBSD paket yöneticisi', 'the FreeBSD package manager') },
  brew: { d: t('macOS paket yöneticisi (Homebrew)', 'the macOS package manager (Homebrew)') },
  df: { d: t('disklerde boş yeri gösterir', 'shows the free space on disks'), o: { '-h': t('okunur birim kullanır', 'uses readable units') } },
  du: { d: t('dosya ve klasörlerin boyutunu gösterir', 'shows the size of files and folders'), o: { '-h': t('okunur birim kullanır', 'uses readable units'), '-s': t('yalnız toplamı yazar', 'prints only the total') } },
  whoami: { d: t('kullanıcı adını yazar', 'prints your user name') },
  date: { d: t('tarihi ve saati yazar', 'prints the date and time') },
  export: { d: t('değişkeni alt süreçlere de verir', 'gives a variable to child processes too') },
  alias: { d: t('bir komut için kısa ad tanımlar', 'defines a short name for a command') },
  file: { d: t('dosyanın türünü yazar', 'prints the type of a file') },
  ln: { d: t('bağlantı (link) oluşturur', 'creates a link'), o: { '-s': t('sembolik bağlantı oluşturur', 'creates a symbolic link') } },
  diff: { d: t('iki dosyanın farkını yazar', 'prints the difference of two files'), o: { '-u': t('birleşik biçimde yazar', 'prints in unified format') } },
  tee: { d: t('girdiyi hem ekrana hem dosyaya yazar', 'writes the input to the screen and to a file'), o: { '-a': t('dosyanın sonuna ekler', 'adds to the end of the file') } },
  xargs: { d: t('girdideki satırları bir komuta argüman yapar', 'makes the input lines arguments of a command'), o: { '-n1': t('komutu her sözcük için ayrı çalıştırır', 'runs the command once for each word'), '-t': t('çalıştırmadan önce komutu yazar', 'prints the command before it runs it'), '-0': t('adları boşlukta değil NUL karakterinde ayırır (find -print0 ile)', 'splits the names at NUL, not at spaces (with find -print0)'), '-I': t('`{}` yerine her satırı koyar', 'puts each line in place of `{}`') } },
  defaults: { d: t('macOS: uygulama ayarlarını okur (read), yazar (write) veya siler (delete)', 'macOS: reads (read), writes (write) or deletes (delete) app settings') },
  mdfind: { d: t('macOS: Spotlight dizininde dosya arar', 'macOS: searches for files in the Spotlight index'), o: { '-name': t('yalnız dosya adlarında arar', 'searches only in file names'), '-onlyin': t('yalnız bu klasörde arar', 'searches only in this folder') } },
  caffeinate: { d: t('macOS: Mac\'in uyumasını engeller', 'macOS: keeps the Mac from going to sleep'), o: { '-t': t('bu kadar saniye', 'for this many seconds'), '-i': t('komut bitene kadar sistem uykusunu engeller', 'prevents system sleep until the command ends') } },
  setopt: { d: t('zsh: bir seçeneği açar; tek başına açık seçenekleri listeler', 'zsh: turns an option on; alone it lists the options that are on') },
  unsetopt: { d: t('zsh: bir seçeneği kapatır', 'zsh: turns an option off') },
  apropos: { d: t('kılavuz sayfalarının açıklamalarında bir sözcük arar', 'searches for a word in the descriptions of the manual pages') },
  umask: { d: t('yeni dosya ve klasörlerden çıkarılan izin bitlerini gösterir veya ayarlar', 'shows or sets the permission bits removed from new files and folders'), o: { '-S': t('izin verilenleri harflerle yazar', 'prints the allowed permissions as letters') } },
  read: { d: t('bir satır okur ve değişkene koyar', 'reads one line and puts it into a variable'), o: { '-r': t('ters eğik çizgiyi düz harf sayar', 'takes backslashes as plain letters'), '-p': t('önce bir soru yazar', 'prints a prompt first') } },
  crontab: { d: t('zamanlanmış görev tablosunu gösterir (-l), düzenler (-e) veya bir dosyadan kurar', 'shows (-l), edits (-e) or installs from a file the table of scheduled jobs') },
  jq: { d: t('JSON verisinden alan seçer, süzer ve biçimler', 'selects, filters and formats fields of JSON data'), o: { '-r': t('metinleri tırnaksız yazar', 'prints strings without quotes'), '-c': t('her sonucu tek satırda yazar', 'prints each result on one line'), '-n': t('girdi okumaz; null ile başlar', 'reads no input; starts with null'), '-s': t('tüm girdiyi tek bir diziye toplar', 'collects all input into one array'), '-e': t('son sonuca göre çıkış kodu verir', 'sets the exit status from the last result') } },
  exit: { d: t('kabuktan çıkar', 'leaves the shell') },
  source: { d: t('bir betiği bu kabukta çalıştırır', 'runs a script in this shell') },
  tmux: { d: t('terminal çoklayıcı: oturum, pencere ve bölme açar', 'terminal multiplexer: opens sessions, windows and panes') },
  screen: { d: t('GNU screen: kopsa da süren terminal oturumu', 'GNU screen: a terminal session that stays after a disconnect') },
  zellij: { d: t('terminal çoklayıcı (bölmeler ve sekmeler)', 'terminal multiplexer (panes and tabs)') },
  hostname: { d: t('bilgisayarın adını yazar', 'prints the computer name') },
  tree: { d: t('klasör ağacını çizer', 'draws the folder tree') },
  sleep: { d: t('verilen saniye kadar bekler', 'waits for the given seconds') },
  uname: { d: t('işletim sistemi bilgisini yazar', 'prints information on the operating system'), o: { '-a': t('bütün bilgiyi yazar', 'prints all the information'), '-r': t('çekirdek sürümünü yazar', 'prints the kernel version'), '-s': t('sistemin adını yazar', 'prints the name of the system') } },
  env: { d: t('ortam değişkenlerini listeler', 'lists the environment variables') },
  printenv: { d: t('ortam değişkenlerini yazar', 'prints the environment variables') },
  set: { d: t('kabuk ayarlarını veya değişkenlerini verir (fish: değişken tanımlar)', 'sets shell options or variables (fish: defines a variable)') },
  setenv: { d: t('ortam değişkeni tanımlar (tcsh)', 'defines an environment variable (tcsh)') },
  unset: { d: t('değişkeni siler', 'removes a variable') },
  command: { d: t('bir komutu takma ad ve işlevlere bakmadan çalıştırır', 'runs a command, not an alias or a function'), o: { '-v': t('komutun ne olduğunu yazar', 'prints what the command is') } },
  help: { d: t('kabuğun yerleşik komutlarının yardımını yazar', 'prints the help of the shell builtins') },
  'ssh-keygen': { d: t('SSH anahtar çifti oluşturur', 'creates an SSH key pair'), o: { '-t': t('anahtar türünü verir (ed25519)', 'gives the key type (ed25519)') } },
  'ssh-copy-id': { d: t('açık anahtarını sunucuya kopyalar', 'copies your public key to a server') },
  groups: { d: t('kullanıcının gruplarını yazar', 'prints the groups of the user') },
  id: { d: t('kullanıcı ve grup numaralarını yazar', 'prints the user and group numbers') },
  tty: { d: t('bu terminalin aygıt dosyasını yazar', 'prints the device file of this terminal') },
  su: { d: t('başka bir kullanıcıya (normalde root) geçer', 'switches to another user (normally root)') },
  rpm: { d: t('RPM paketlerini sorgular (Fedora)', 'queries RPM packages (Fedora)') },
  dpkg: { d: t('Debian paketlerini sorgular', 'queries Debian packages') },
  pkg_add: { d: t('OpenBSD paketi kurar', 'installs an OpenBSD package') },
  pkg_info: { d: t('kurulu OpenBSD paketlerini listeler', 'lists the installed OpenBSD packages') },
  sw_vers: { d: t('macOS sürümünü yazar', 'prints the macOS version') },
  pbcopy: { d: t('girdiyi macOS panosuna kopyalar', 'copies the input to the macOS clipboard') },
  pbpaste: { d: t('macOS panosundakini yazar', 'prints what is on the macOS clipboard') },
  say: { d: t('metni sesli okur (macOS)', 'reads the text aloud (macOS)') },
  open: { d: t('dosyayı veya klasörü kendi uygulamasıyla açar (macOS)', 'opens a file or folder with its app (macOS)') },
  test: { d: t('bir koşulu dener; çıkış kodu 0 ise doğru', 'tests a condition; exit code 0 means true') },
  '[': { d: t('`test` ile aynı: koşulu dener, `]` ile biter', 'the same as `test`: tests a condition, ends with `]`') },
  '[[': { d: t('bash koşulu: `]]` ile biter', 'a bash condition: ends with `]]`') },
  true: { d: t('hiçbir şey yapmaz, başarılı biter (kod 0)', 'does nothing and succeeds (code 0)') },
  false: { d: t('hiçbir şey yapmaz, başarısız biter (kod 1)', 'does nothing and fails (code 1)') },
  sysctl: { d: t('çekirdek ayarlarını yazar veya değiştirir', 'prints or changes kernel settings') },
  readlink: { d: t('bir bağlantının hedefini yazar', 'prints the target of a link'), o: { '-f': t('tam yolu çözer', 'resolves the full path') } },
  busybox: { d: t('tek dosyada birçok küçük Unix aracı', 'many small Unix tools in one file') },
  wslpath: { d: t('Windows yolu ile Linux yolu arasında çevirir', 'converts between Windows and Linux paths') },
  'explorer.exe': { d: t('Windows Dosya Gezgini\'ni açar (WSL içinden)', 'opens Windows File Explorer (from WSL)') },
  cmd: { d: t('Windows komut istemini (cmd) başlatır', 'starts the Windows Command Prompt (cmd)') },
  'cmd.exe': { d: t('Windows komut istemini çalıştırır (WSL içinden)', 'runs the Windows Command Prompt (from WSL)') },
  'freebsd-version': { d: t('FreeBSD sürümünü yazar', 'prints the FreeBSD version') },
  '.': { d: t('bir betiği bu kabukta çalıştırır (`source` gibi)', 'runs a script in this shell (like `source`)') },
  abbr: { d: t('fish kısaltması tanımlar: yazınca açılır', 'defines a fish abbreviation: it expands as you type') },
  functions: { d: t('fish işlevlerini listeler veya gösterir', 'lists or shows fish functions') },
  funcsave: { d: t('fish işlevini kalıcı kaydeder', 'saves a fish function for good') },
  string: { d: t('fish metin işlemleri (string upper, split, replace...)', 'fish text operations (string upper, split, replace...)') },
  math: { d: t('fish hesap yapar', 'fish does arithmetic') },
  count: { d: t('argümanları sayar (fish)', 'counts the arguments (fish)') },
  contains: { d: t('bir değer listede var mı diye bakar (fish)', 'checks if a value is in a list (fish)') },
  bash: { d: t('yeni bir bash kabuğu başlatır (veya betik çalıştırır)', 'starts a new bash shell (or runs a script)') },
  sh: { d: t('POSIX kabuğu başlatır (veya betik çalıştırır)', 'starts a POSIX shell (or runs a script)') },
};

// shell keywords (bash, sh, fish, tcsh)
const KEYWORDS: Record<string, T> = {
  if: t('anahtar kelime: koşul başlar', 'keyword: a condition starts'),
  then: t('anahtar kelime: koşul doğruysa çalışacak kısım', 'keyword: the part that runs if the condition is true'),
  else: t('anahtar kelime: koşul yanlışsa çalışacak kısım', 'keyword: the part that runs if the condition is false'),
  elif: t('anahtar kelime: başka bir koşul', 'keyword: another condition'),
  fi: t('anahtar kelime: `if` bloğu biter', 'keyword: the `if` block ends'),
  for: t('anahtar kelime: döngü; sonraki ad her öğeyi tutar', 'keyword: a loop; the next name holds each item'),
  foreach: t('anahtar kelime: döngü (tcsh)', 'keyword: a loop (tcsh)'),
  while: t('anahtar kelime: koşul doğru oldukça döner', 'keyword: loops while the condition is true'),
  until: t('anahtar kelime: koşul doğru olana kadar döner', 'keyword: loops until the condition is true'),
  do: t('anahtar kelime: döngünün gövdesi başlar', 'keyword: the body of the loop starts'),
  done: t('anahtar kelime: döngü biter', 'keyword: the loop ends'),
  case: t('anahtar kelime: bir değeri kalıplarla karşılaştırır', 'keyword: compares a value with patterns'),
  esac: t('anahtar kelime: `case` biter', 'keyword: `case` ends'),
  function: t('anahtar kelime: işlev tanımlar', 'keyword: defines a function'),
  end: t('anahtar kelime: blok biter (fish, tcsh)', 'keyword: the block ends (fish, tcsh)'),
  switch: t('anahtar kelime: bir değeri kalıplarla karşılaştırır (fish)', 'keyword: compares a value with patterns (fish)'),
  and: t('fish: önceki komut başarılıysa çalışır', 'fish: runs if the command before succeeded'),
  or: t('fish: önceki komut başarısızsa çalışır', 'fish: runs if the command before failed'),
  not: t('fish: sonucu ters çevirir', 'fish: reverses the result'),
  in: t('anahtar kelime: listeden önce gelir', 'keyword: comes before the list'),
};

export interface Part {
  text: string;
  kind: 'cmd' | 'opt' | 'arg' | 'glob' | 'var' | 'op' | 'redir' | 'unknown';
  info: T;
}

// operators between commands, longest first
const OPS: [string, T][] = [
  ['&&', t('önceki komut başarılıysa sonrakini çalıştırır', 'runs the next command if the one before succeeded')],
  ['||', t('önceki komut başarısızsa sonrakini çalıştırır', 'runs the next command if the one before failed')],
  ['|', t('boru: soldaki komutun çıktısı sağdakinin girdisi olur', 'pipe: the output of the left command becomes the input of the right one')],
  [';', t('komutları sırayla çalıştırır', 'runs the commands one after another')],
  ['&', t('soldaki komutu arka planda çalıştırır', 'runs the left command in the background')],
];
const REDIRS: [string, T][] = [
  ['2>&1', t('hata çıktısını da aynı yere gönderir', 'sends the error output to the same place')],
  ['&>', t('çıktıyı ve hataları dosyaya yazar', 'writes the output and the errors into a file')],
  ['2>>', t('hata çıktısını dosyanın sonuna ekler', 'adds the error output to the end of a file')],
  ['2>', t('hata çıktısını dosyaya yazar', 'writes the error output into a file')],
  ['>>', t('çıktıyı dosyanın sonuna ekler', 'adds the output to the end of a file')],
  ['>', t('çıktıyı dosyaya yazar; dosya varsa içi silinir', 'writes the output into a file; if the file exists, its content is lost')],
  ['<', t('dosyayı komutun girdisi yapar', 'makes the file the input of the command')],
];

/** split a line into words and operators; quotes stay with their word */
export function tokens(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let q: string | null = null;
  const push = () => {
    if (cur) out.push(cur);
    cur = '';
  };
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) {
      cur += ch;
      if (ch === q) q = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      q = ch;
      cur += ch;
      continue;
    }
    if (ch === '\\' && i + 1 < line.length) {
      cur += ch + line[++i];
      continue;
    }
    if (/\s/.test(ch)) {
      push();
      continue;
    }
    const rest = line.slice(i);
    const op = [...REDIRS.map((r) => r[0]), ...OPS.map((o) => o[0])].find((o) => rest.startsWith(o));
    // "2>" only at the start of a word
    if (op && !(op.startsWith('2') && cur)) {
      push();
      out.push(op);
      i += op.length - 1;
      continue;
    }
    cur += ch;
  }
  push();
  return out;
}

const unq = (w: string) => w.replace(/^(['"])(.*)\1$/, '$2');

/** the parts of a command line, each with its meaning; [] when there is nothing to say */
export function explainLine(line: string): Part[] {
  const parts: Part[] = [];
  let atCmd = true;
  let cmd = '';
  let afterRedir = false;
  for (const w of tokens(line.trim())) {
    const op = OPS.find((o) => o[0] === w);
    if (op) {
      parts.push({ text: w, kind: 'op', info: op[1] });
      atCmd = true;
      continue;
    }
    const rd = REDIRS.find((r) => r[0] === w);
    if (rd) {
      parts.push({ text: w, kind: 'redir', info: rd[1] });
      afterRedir = w !== '2>&1';
      continue;
    }
    if (afterRedir) {
      parts.push({ text: w, kind: 'arg', info: t('yönlendirmenin dosyası', 'the file of the redirection') });
      afterRedir = false;
      continue;
    }
    // the options of xargs and sudo come before the command they run
    if (atCmd && (cmd === 'xargs' || cmd === 'sudo') && /^-/.test(w)) {
      const o = DICT[cmd]?.o?.[w];
      parts.push({ text: w, kind: 'opt', info: o ?? t('seçenek: komutun davranışını değiştirir', 'option: it changes how the command works') });
      continue;
    }
    if (atCmd) {
      if (/^\w+=/.test(w)) {
        parts.push({ text: w, kind: 'var', info: t('bir değişkene değer verir', 'gives a value to a variable') });
        continue;
      }
      if (KEYWORDS[w]) {
        parts.push({ text: w, kind: 'op', info: KEYWORDS[w] });
        // after for/foreach comes a name, after do/then/else a command
        atCmd = !['for', 'foreach', 'case', 'function', 'select'].includes(w);
        if (!atCmd) cmd = w;
        continue;
      }
      if (w.startsWith('(')) {
        parts.push({ text: w, kind: 'arg', info: t('koşul veya alt kabuk (parantez içinde)', 'a condition or a subshell (in brackets)') });
        atCmd = false;
        cmd = '';
        continue;
      }
      if (w === '..' || (/\/$/.test(w) && !w.includes(' '))) {
        parts.push({ text: w, kind: 'cmd', info: t('fish: yalnız bir klasör adı yazmak o klasöre geçer (`cd` gibi)', 'fish: a folder name alone goes into that folder (like `cd`)') });
        atCmd = false;
        cmd = '';
        continue;
      }
      if (/^\.{0,2}\/\S/.test(w)) {
        parts.push({ text: w, kind: 'cmd', info: t('bu yoldaki programı veya betiği çalıştırır', 'runs the program or script at this path') });
        atCmd = false;
        cmd = '';
        continue;
      }
      cmd = w;
      const info = DICT[w];
      parts.push(info ? { text: w, kind: 'cmd', info: info.d } : { text: w, kind: 'unknown', info: UNKNOWN });
      // sudo and xargs: the next word is a command again
      atCmd = w === 'sudo' || w === 'doas' || w === 'xargs';
      continue;
    }
    if ((cmd === 'for' || cmd === 'case') && w === 'in') {
      parts.push({ text: w, kind: 'op', info: KEYWORDS.in });
      continue;
    }
    if ((cmd === 'for' || cmd === 'foreach' || cmd === 'function') && parts[parts.length - 1]?.text === cmd) {
      parts.push({ text: w, kind: 'var', info: cmd === 'function' ? t('işlevin adı', 'the name of the function') : t('döngü değişkeni: her turda bir öğeyi tutar', 'loop variable: holds one item in each round') });
      continue;
    }
    const opts = DICT[cmd]?.o ?? {};
    if (/^--?[A-Za-z0-9]/.test(w)) {
      if (opts[w]) parts.push({ text: w, kind: 'opt', info: opts[w] });
      else if (/^-[A-Za-z]{2,}$/.test(w) && !opts[w] && [...w.slice(1)].every((c) => opts[`-${c}`])) {
        // grouped short options: -la = -l -a
        parts.push({ text: w, kind: 'opt', info: { tr: [...w.slice(1)].map((c) => `\`-${c}\` ${opts[`-${c}`].tr}`).join('; '), en: [...w.slice(1)].map((c) => `\`-${c}\` ${opts[`-${c}`].en}`).join('; ') } });
      } else parts.push({ text: w, kind: 'opt', info: t('seçenek: komutun davranışını değiştirir', 'option: it changes how the command works') });
      continue;
    }
    if (/^\$\w|^\$\{/.test(unq(w))) {
      parts.push({ text: w, kind: 'var', info: t('değişken: kabuk yerine değerini koyar', 'variable: the shell puts its value in its place') });
      continue;
    }
    if (/^["']/.test(w)) {
      parts.push({ text: w, kind: 'arg', info: w.startsWith("'") ? t('tek tırnak: içindeki her şey düz metin', 'single quotes: everything inside is plain text') : t('çift tırnak: boşluklar korunur, `$değişken` açılır', 'double quotes: spaces stay, `$variable` expands') });
      continue;
    }
    if (/[*?]|\[.+\]/.test(w)) {
      parts.push({ text: w, kind: 'glob', info: t('joker: kabuk bunu eşleşen dosya adlarıyla değiştirir', 'wildcard: the shell replaces it with the matching file names') });
      continue;
    }
    if (w === '~' || w.startsWith('~/')) {
      parts.push({ text: w, kind: 'arg', info: t('`~` ev klasörünün kısa adıdır', '`~` is the short name of the home folder') });
      continue;
    }
    if (w === '..' || w.startsWith('../')) {
      parts.push({ text: w, kind: 'arg', info: t('`..` bir üst klasördür', '`..` is the parent folder') });
      continue;
    }
    if (cmd === 'git' && parts.filter((p) => p.kind !== 'op').slice(-1)[0]?.text === 'git') {
      parts.push({ text: w, kind: 'arg', info: t('git alt komutu', 'git subcommand') });
      continue;
    }
    parts.push({ text: w, kind: 'arg', info: w.startsWith('/') ? t('tam yol (kökten başlar)', 'full path (starts at the root)') : t('argüman: komutun üzerinde çalıştığı şey (dosya, klasör, metin)', 'argument: what the command works on (file, folder, text)') });
  }
  return parts;
}

// ------------------------------------------------------------------ PowerShell
// cmdlets (and functions) of the lessons; aliases lead to them
export const PS_DICT: Record<string, T> = {
  'get-childitem': t('klasörün içini listeler', 'lists the contents of a folder'),
  'set-location': t('bulunduğun klasörü değiştirir', 'changes the folder you are in'),
  'get-location': t('bulunduğun klasörü yazar', 'prints the folder you are in'),
  'new-item': t('yeni dosya veya klasör oluşturur', 'creates a new file or folder'),
  mkdir: t('yeni klasör oluşturur (New-Item -ItemType Directory)', 'creates a new folder (New-Item -ItemType Directory)'),
  'copy-item': t('kopyalar: önce kaynak, sonra hedef', 'copies: first the source, then the target'),
  'move-item': t('taşır veya adını değiştirir', 'moves or renames'),
  'remove-item': t('siler; geri dönüşüm kutusu yoktur', 'removes; there is no Recycle Bin'),
  'rename-item': t('adını değiştirir', 'renames'),
  'get-content': t('dosyanın içini yazar', 'prints the contents of a file'),
  'set-content': t('dosyaya yazar; eski içerik silinir', 'writes into a file; the old content is lost'),
  'add-content': t('dosyanın sonuna ekler', 'adds to the end of a file'),
  'write-output': t('nesneyi boruya (veya ekrana) gönderir', 'sends an object into the pipeline (or to the screen)'),
  'write-host': t('metni yalnız ekrana yazar', 'writes text to the screen only'),
  'select-string': t('satırlarda metin arar (grep gibi)', 'searches lines for a text (like grep)'),
  'where-object': t('nesneleri bir koşulla süzer', 'filters objects by a condition'),
  'foreach-object': t('her nesne için bir blok çalıştırır', 'runs a block for each object'),
  'select-object': t('nesnelerden özellik veya ilk/son öğeleri seçer', 'selects properties or the first/last items of objects'),
  'sort-object': t('nesneleri sıralar', 'sorts objects'),
  'measure-object': t('nesneleri sayar (ve toplar)', 'counts (and sums) objects'),
  'group-object': t('nesneleri bir özelliğe göre gruplar', 'groups objects by a property'),
  'format-table': t('nesneleri tablo olarak gösterir', 'shows objects as a table'),
  'format-list': t('nesneleri liste olarak gösterir', 'shows objects as a list'),
  'get-member': t('bir nesnenin özelliklerini ve yöntemlerini yazar', 'prints the properties and methods of an object'),
  'get-help': t('bir komutun yardımını yazar', 'prints the help of a command'),
  help: t('bir komutun yardımını sayfa sayfa yazar', 'prints the help of a command page by page'),
  'get-command': t('komutları bulur', 'finds commands'),
  'get-process': t('çalışan süreçleri listeler', 'lists the running processes'),
  'stop-process': t('bir süreci durdurur', 'stops a process'),
  'clear-host': t('ekranı temizler', 'clears the screen'),
  'get-date': t('tarihi ve saati verir', 'gives the date and time'),
  'test-path': t('bir yolun var olup olmadığını söyler (True/False)', 'says if a path exists (True/False)'),
  'get-item': t('bir dosya veya klasörün kendisini verir', 'gives a file or folder itself'),
  'invoke-webrequest': t('bir adresten veri indirir', 'downloads data from an address'),
  'test-connection': t('bir bilgisayara ulaşılıp ulaşılmadığını dener (ping)', 'tests if a computer can be reached (ping)'),
  'get-alias': t('takma adları listeler', 'lists the aliases'),
  'set-alias': t('bir takma ad tanımlar', 'defines an alias'),
  'get-history': t('önceki komutları listeler', 'lists the earlier commands'),
  'out-file': t('çıktıyı dosyaya yazar', 'writes the output into a file'),
  'get-unique': t('art arda tekrar eden öğeleri bir kez verir', 'gives items that repeat one after another once'),
  'get-executionpolicy': t('betik çalıştırma kuralını yazar', 'prints the rule for running scripts'),
  'start-process': t('bir programı ayrı başlatır', 'starts a program on its own'),
  whoami: t('kullanıcı adını yazar (Windows programı)', 'prints your user name (a Windows program)'),
  ipconfig: t('ağ ayarlarını yazar (Windows programı)', 'prints the network settings (a Windows program)'),
  ping: t('bir bilgisayara ulaşılıp ulaşılmadığını dener (Windows programı)', 'tests if a computer can be reached (a Windows program)'),
  hostname: t('bilgisayarın adını yazar (Windows programı)', 'prints the computer name (a Windows program)'),
  'set-executionpolicy': t('betik çalıştırma kuralını değiştirir', 'changes the rule for running scripts'),
  'get-service': t('Windows hizmetlerini ve durumlarını listeler', 'lists the Windows services and their status'),
  'start-service': t('durmuş bir hizmeti başlatır (yönetici gerekir)', 'starts a stopped service (needs an administrator)'),
  'stop-service': t('çalışan bir hizmeti durdurur (yönetici gerekir)', 'stops a running service (needs an administrator)'),
  'restart-service': t('bir hizmeti durdurup yeniden başlatır (yönetici gerekir)', 'stops a service and starts it again (needs an administrator)'),
  'set-service': t('bir hizmetin ayarını değiştirir, örneğin başlangıç türünü (yönetici gerekir)', 'changes a setting of a service, for example its start type (needs an administrator)'),
  'convertto-json': t('nesneleri JSON metnine çevirir', 'turns objects into JSON text'),
  'convertfrom-json': t('JSON metnini nesnelere çevirir', 'turns JSON text into objects'),
  winget: t('Windows Paket Yöneticisi: program arar, kurar, günceller (simülatörde çalışmaz)', 'the Windows Package Manager: finds, installs and updates programs (it does not work in the simulator)'),
  'export-csv': t('nesneleri CSV dosyasına yazar (her özellik bir sütun)', 'writes objects into a CSV file (each property is a column)'),
  'import-csv': t('CSV dosyasını okur; her satır bir nesne olur', 'reads a CSV file; each row becomes an object'),
};
export const PS_ALIAS: Record<string, string> = {
  ls: 'get-childitem', dir: 'get-childitem', gci: 'get-childitem', cd: 'set-location', sl: 'set-location', chdir: 'set-location', pwd: 'get-location', gl: 'get-location', ni: 'new-item', md: 'mkdir',
  cp: 'copy-item', copy: 'copy-item', cpi: 'copy-item', mv: 'move-item', move: 'move-item', mi: 'move-item', rm: 'remove-item', del: 'remove-item', erase: 'remove-item', ri: 'remove-item', rd: 'remove-item', rmdir: 'remove-item',
  ren: 'rename-item', rni: 'rename-item', cat: 'get-content', gc: 'get-content', type: 'get-content', sc: 'set-content', ac: 'add-content', echo: 'write-output', write: 'write-output', sls: 'select-string',
  where: 'where-object', '?': 'where-object', foreach: 'foreach-object', '%': 'foreach-object', select: 'select-object', sort: 'sort-object', measure: 'measure-object', group: 'group-object', ft: 'format-table', fl: 'format-list', gm: 'get-member', gsv: 'get-service', sasv: 'start-service', spsv: 'stop-service', epcsv: 'export-csv', ipcsv: 'import-csv',
  man: 'help', gcm: 'get-command', ps: 'get-process', gps: 'get-process', kill: 'stop-process', spps: 'stop-process', cls: 'clear-host', clear: 'clear-host', gi: 'get-item', iwr: 'invoke-webrequest', gal: 'get-alias', sal: 'set-alias', h: 'get-history', history: 'get-history', ghy: 'get-history', gu: 'get-unique', saps: 'start-process', start: 'start-process',
};
// parameters: one meaning for each name, whatever the cmdlet
const PS_PARAMS: Record<string, T> = {
  path: t('üzerinde çalışılacak yol', 'the path to work on'),
  literalpath: t('yol; joker karakterler düz harf sayılır', 'path; wildcard characters count as plain letters'),
  destination: t('hedef yol', 'the target path'),
  recurse: t('alt klasörlere de iner', 'also goes into the subfolders'),
  force: t('gizli dosyaları da alır, soru sormadan yapar', 'also takes hidden files, does it without asking'),
  filter: t('ada göre süzer (joker kullanılabilir)', 'filters by name (wildcards allowed)'),
  include: t('yalnız bu adlara uyanları alır', 'takes only the names that match'),
  exclude: t('bu adlara uyanları dışarıda bırakır', 'leaves out the names that match'),
  name: t('ad', 'the name'),
  itemtype: t('oluşturulacak şeyin türü: File veya Directory', 'the type to create: File or Directory'),
  value: t('yazılacak değer', 'the value to write'),
  pattern: t('aranacak metin (düzenli ifade)', 'the text to search for (regular expression)'),
  simplematch: t('aranan metni düz metin sayar', 'takes the search text as plain text'),
  casesensitive: t('büyük-küçük harfe bakar', 'pays attention to upper and lower case'),
  property: t('kullanılacak özellik', 'the property to use'),
  descending: t('büyükten küçüğe sıralar', 'sorts from large to small'),
  first: t('ilk N öğeyi alır', 'takes the first N items'),
  last: t('son N öğeyi alır', 'takes the last N items'),
  unique: t('her değeri bir kez alır', 'takes each value once'),
  count: t('sayı (kaç kez, kaç öğe)', 'a number (how many times, how many items)'),
  sum: t('değerleri toplar', 'adds the values'),
  totalcount: t('ilk N satırı okur', 'reads the first N lines'),
  tail: t('son N satırı okur', 'reads the last N lines'),
  raw: t('dosyayı tek bir metin olarak okur', 'reads the file as one text'),
  wait: t('dosyayı izler, yeni satırları yazar', 'follows the file and prints new lines'),
  encoding: t('karakter kodlaması', 'the character encoding'),
  directory: t('yalnız klasörleri alır', 'takes only folders'),
  file: t('yalnız dosyaları alır', 'takes only files'),
  hidden: t('yalnız gizli öğeleri alır', 'takes only hidden items'),
  whatif: t('yapmadan önce ne yapacağını gösterir', 'shows what it would do, without doing it'),
  confirm: t('her adımdan önce sorar', 'asks before each step'),
  examples: t('yalnız örnekleri gösterir', 'shows only the examples'),
  full: t('bütün yardımı gösterir', 'shows the full help'),
  id: t('süreç numarası', 'the process number'),
  computername: t('bilgisayar adı veya adresi', 'the computer name or address'),
  uri: t('internet adresi', 'the internet address'),
  outfile: t('kaydedilecek dosya', 'the file to save into'),
  append: t('dosyanın sonuna ekler', 'adds to the end of the file'),
  autosize: t('sütun genişliğini içeriğe göre ayarlar', 'sets the column width by the content'),
};

const PS_OPS: [string, T][] = [
  ['&&', t('önceki komut başarılıysa sonrakini çalıştırır (PowerShell 7)', 'runs the next command if the one before succeeded (PowerShell 7)')],
  ['||', t('önceki komut başarısızsa sonrakini çalıştırır (PowerShell 7)', 'runs the next command if the one before failed (PowerShell 7)')],
  ['|', t('boru: soldaki komutun nesneleri sağdakinin girdisi olur', 'pipe: the objects of the left command become the input of the right one')],
  [';', t('komutları sırayla çalıştırır', 'runs the commands one after another')],
];
const PS_REDIRS: [string, T][] = [
  ['*>', t('bütün çıktıları dosyaya yazar', 'writes all the outputs into a file')],
  ['2>&1', t('hataları da başarılı çıktıya katar', 'adds the errors to the success output')],
  ['2>', t('hataları dosyaya yazar', 'writes the errors into a file')],
  ['>>', t('çıktıyı dosyanın sonuna ekler', 'adds the output to the end of a file')],
  ['>', t('çıktıyı dosyaya yazar; dosya varsa içi silinir', 'writes the output into a file; if the file exists, its content is lost')],
];

function split(line: string, ops: string[]): string[] {
  const out: string[] = [];
  let cur = '';
  let q: string | null = null;
  let depth = 0;
  const push = () => {
    if (cur) out.push(cur);
    cur = '';
  };
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) {
      cur += ch;
      if (ch === q) q = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      q = ch;
      cur += ch;
      continue;
    }
    // a script block or a sub-expression stays one word
    if (ch === '{' || ch === '(') depth++;
    if (ch === '}' || ch === ')') depth = Math.max(0, depth - 1);
    if (depth || ch === '}' || ch === ')') {
      cur += ch;
      continue;
    }
    if (/\s/.test(ch)) {
      push();
      continue;
    }
    const rest = line.slice(i);
    const op = ops.find((o) => rest.startsWith(o));
    if (op && !(/^[0-9*]/.test(op) && cur)) {
      push();
      out.push(op);
      i += op.length - 1;
      continue;
    }
    cur += ch;
  }
  push();
  return out;
}

export function explainPwsh(line: string): Part[] {
  const parts: Part[] = [];
  let atCmd = true;
  let fnName = false;
  // names that `function NAME` defines on this line
  const ownFns = new Set([...line.matchAll(/\bfunction\s+([\w-]+)/gi)].map((m) => m[1].toLowerCase()));
  let afterRedir = false;
  for (const w of split(line.trim(), [...PS_REDIRS.map((r) => r[0]), ...PS_OPS.map((o) => o[0])])) {
    const op = PS_OPS.find((o) => o[0] === w);
    if (op) {
      parts.push({ text: w, kind: 'op', info: op[1] });
      atCmd = true;
      continue;
    }
    const rd = PS_REDIRS.find((r) => r[0] === w);
    if (rd) {
      parts.push({ text: w, kind: 'redir', info: rd[1] });
      afterRedir = w !== '2>&1';
      continue;
    }
    if (afterRedir) {
      parts.push({ text: w, kind: 'arg', info: t('yönlendirmenin dosyası', 'the file of the redirection') });
      afterRedir = false;
      continue;
    }
    if (atCmd) {
      atCmd = false;
      if (/^\$\w+\s*=?$/.test(w) || /^\$\w+=/.test(w)) {
        parts.push({ text: w, kind: 'var', info: t('değişken', 'a variable') });
        atCmd = false;
        continue;
      }
      if (w.startsWith('(')) {
        parts.push({ text: w, kind: 'arg', info: t('parantez: içindeki komut önce çalışır, sonucu burada kullanılır', 'brackets: the command inside runs first, its result is used here') });
        continue;
      }
      if (/^\$env:/i.test(w)) {
        parts.push({ text: w, kind: 'var', info: t('ortam değişkeni: değerini yazar', 'environment variable: prints its value') });
        continue;
      }
      if (w.startsWith('$')) {
        parts.push({ text: w, kind: 'var', info: /\.\w+$/.test(w) ? t('değişkenin bir özelliği (nokta ile)', 'a property of a variable (with a dot)') : t('değişken: değerini yazar', 'variable: prints its value') });
        continue;
      }
      if (/^["']/.test(w)) {
        parts.push({ text: w, kind: 'arg', info: w.startsWith("'") ? t('tek tırnaklı metin: olduğu gibi yazılır', 'single-quoted text: printed as it is') : t('çift tırnaklı metin: içindeki `$değişken` açılır, sonra yazılır', 'double-quoted text: the `$variable` inside expands, then it is printed') });
        continue;
      }
      if (/^\.{1,2}[\\/]/.test(w)) {
        parts.push({ text: w, kind: 'cmd', info: t('bu yoldaki betiği veya programı çalıştırır', 'runs the script or program at this path') });
        continue;
      }
      const lw = w.toLowerCase();
      if (lw === 'function') {
        parts.push({ text: w, kind: 'op', info: t('anahtar kelime: bir işlev (kendi komutun) tanımlar; sonraki sözcük onun adıdır', 'keyword: defines a function (your own command); the next word is its name') });
        fnName = true;
        continue;
      }
      if (lw === 'foreach' && /foreach\s*\(/i.test(line)) {
        parts.push({ text: w, kind: 'op', info: t('anahtar kelime: bir dizinin her öğesi için döner; `($x in $dizi)` biçimi', 'keyword: loops over each item of an array; the form `($x in $array)`') });
        continue;
      }
      if (/^\d+\.\.\d+$/.test(w)) {
        parts.push({ text: w, kind: 'arg', info: t('aralık: iki sayı arasındaki bütün tam sayıları üretir', 'range: makes all the whole numbers between the two numbers') });
        continue;
      }
      if (/^\[[\w.]+\]/.test(w)) {
        parts.push({ text: w, kind: 'arg', info: t('tür dönüşümü: `[Tür]` sonraki değeri o türe çevirir; `[PSCustomObject]@{}` bir nesne yapar', 'type cast: `[Type]` turns the next value into that type; `[PSCustomObject]@{}` makes an object') });
        continue;
      }
      if (fnName) {
        fnName = false;
        parts.push({ text: w, kind: 'var', info: t('işlevin adı', 'the name of the function') });
        continue;
      }
      if (ownFns.has(lw)) {
        parts.push({ text: w, kind: 'cmd', info: t('bu satırda veya daha önce tanımlanan bir işlev', 'a function defined on this line or before') });
        continue;
      }
      const full = PS_ALIAS[lw] ?? lw;
      const d = PS_DICT[full];
      const alias = PS_ALIAS[lw] && PS_DICT[full] ? { tr: ` (\`${titleCase(full)}\` için takma ad)`, en: ` (an alias of \`${titleCase(full)}\`)` } : { tr: '', en: '' };
      parts.push(d ? { text: w, kind: 'cmd', info: { tr: d.tr + alias.tr, en: d.en + alias.en } } : { text: w, kind: 'unknown', info: UNKNOWN });
      continue;
    }
    if (/^-[A-Za-z]/.test(w)) {
      const n = w.slice(1).replace(/:.*$/, '').toLowerCase();
      const hit = PS_PARAMS[n] ?? Object.entries(PS_PARAMS).find(([k]) => n.length >= 2 && k.startsWith(n))?.[1];
      parts.push({ text: w, kind: 'opt', info: hit ? { tr: `parametre: ${hit.tr}`, en: `parameter: ${hit.en}` } : t('parametre: komuta bir değer veya anahtar verir', 'parameter: gives the command a value or a switch') });
      continue;
    }
    if (w.startsWith('{')) {
      parts.push({ text: w, kind: 'arg', info: t('betik bloğu: her nesne için çalışan kod; `$_` o anki nesnedir', 'script block: code that runs for each object; `$_` is the current object') });
      continue;
    }
    if (w.startsWith('(')) {
      parts.push({ text: w, kind: 'arg', info: t('parantez: içindeki komut önce çalışır', 'brackets: the command inside runs first') });
      continue;
    }
    if (/^\$/.test(w)) {
      parts.push({ text: w, kind: 'var', info: t('değişken: değeri burada kullanılır', 'variable: its value is used here') });
      continue;
    }
    if (/^["']/.test(w)) {
      parts.push({ text: w, kind: 'arg', info: w.startsWith("'") ? t('tek tırnak: düz metin', 'single quotes: plain text') : t('çift tırnak: `$değişken` açılır', 'double quotes: `$variable` expands') });
      continue;
    }
    if (/[*?]/.test(w)) {
      parts.push({ text: w, kind: 'glob', info: t('joker: komut bunu eşleşen adlarla değiştirir', 'wildcard: the command replaces it with the matching names') });
      continue;
    }
    if (w === ',') continue;
    parts.push({ text: w, kind: 'arg', info: w === '~' || /^~[\\/]/.test(w) ? t('`~` ev klasörünün kısa adıdır', '`~` is the short name of the home folder') : t('argüman: komutun üzerinde çalıştığı şey', 'argument: what the command works on') });
  }
  return parts;
}

function titleCase(n: string) {
  return n.replace(/(^|-)(\w)/g, (_, a, b) => a + b.toUpperCase()).replace('Childitem', 'ChildItem').replace('Executionpolicy', 'ExecutionPolicy').replace('Webrequest', 'WebRequest');
}

// ------------------------------------------------------------------ cmd.exe
interface CmdCmd {
  d: T;
  s?: Record<string, T>;
}
export const CMD_DICT: Record<string, CmdCmd> = {
  dir: { d: t('klasörün içini listeler', 'lists the contents of a folder'), s: { '/s': t('alt klasörleri de listeler', 'also lists the subfolders'), '/b': t('yalnız adları yazar', 'prints only the names'), '/a': t('gizli ve sistem dosyalarını da gösterir', 'also shows hidden and system files'), '/w': t('geniş liste', 'wide list'), '/o': t('sıralar', 'sorts'), '/p': t('her sayfada durur', 'stops after each page') } },
  cd: { d: t('bulunduğun klasörü değiştirir (yalnız `cd` yolu yazar)', 'changes the folder you are in (`cd` alone prints the path)'), s: { '/d': t('sürücüyü de değiştirir', 'also changes the drive') } },
  chdir: { d: t('bulunduğun klasörü değiştirir', 'changes the folder you are in') },
  md: { d: t('yeni klasör oluşturur (eksik üst klasörlerle)', 'creates a new folder (with missing parent folders)') },
  mkdir: { d: t('yeni klasör oluşturur (eksik üst klasörlerle)', 'creates a new folder (with missing parent folders)') },
  rd: { d: t('klasör siler', 'removes a folder'), s: { '/s': t('içindekilerle birlikte siler', 'removes it with its contents'), '/q': t('sormaz', 'does not ask') } },
  rmdir: { d: t('klasör siler', 'removes a folder'), s: { '/s': t('içindekilerle birlikte siler', 'removes it with its contents'), '/q': t('sormaz', 'does not ask') } },
  copy: { d: t('dosya kopyalar: önce kaynak, sonra hedef', 'copies files: first the source, then the target'), s: { '/y': t('üzerine yazmadan önce sormaz', 'does not ask before it overwrites'), '/-y': t('üzerine yazmadan önce sorar', 'asks before it overwrites') } },
  xcopy: { d: t('dosya ve klasör ağacı kopyalar', 'copies files and folder trees'), s: { '/s': t('alt klasörleri de kopyalar', 'also copies the subfolders'), '/e': t('boş alt klasörleri de kopyalar', 'also copies empty subfolders'), '/i': t('hedefi klasör sayar', 'takes the target as a folder') } },
  robocopy: { d: t('klasörleri güvenli kopyalar ve eşler: önce kaynak, sonra hedef klasör; dosya adları en sonda', 'copies and mirrors folders safely: first the source, then the target folder; file names come last'), s: { '/s': t('boş olmayan alt klasörleri de kopyalar', 'also copies the subfolders that are not empty'), '/e': t('boş alt klasörleri de kopyalar', 'also copies empty subfolders'), '/mir': t('hedefi kaynağın aynısı yapar; kaynakta olmayanı hedeften SİLER', 'makes the target the same as the source; DELETES what is not in the source'), '/purge': t('kaynakta olmayan dosyaları hedeften siler', 'deletes the files from the target that are not in the source'), '/mov': t('dosyaları taşır (kopyalar, sonra kaynaktan siler)', 'moves the files (copies, then deletes them from the source)'), '/move': t('dosyaları ve klasörleri taşır', 'moves the files and the folders'), '/l': t('yalnız listeler; hiçbir şeyi kopyalamaz (deneme)', 'only lists; copies nothing (a dry run)'), '/np': t('yüzde ilerlemesini yazmaz', 'does not print the percent progress'), '/njh': t('baştaki başlığı yazmaz', 'does not print the header'), '/njs': t('sondaki özeti yazmaz', 'does not print the summary'), '/nfl': t('dosya adlarını yazmaz', 'does not print the file names'), '/ndl': t('klasör adlarını yazmaz', 'does not print the folder names') } },
  move: { d: t('taşır veya adını değiştirir', 'moves or renames'), s: { '/y': t('üzerine yazmadan önce sormaz', 'does not ask before it overwrites') } },
  ren: { d: t('adını değiştirir', 'renames') },
  rename: { d: t('adını değiştirir', 'renames') },
  del: { d: t('dosya siler; geri dönüşüm kutusu yoktur', 'deletes files; there is no Recycle Bin'), s: { '/s': t('alt klasörlerdeki eşleşen dosyaları da siler', 'also deletes the matching files in subfolders'), '/q': t('sormaz', 'does not ask'), '/p': t('her dosyadan önce sorar', 'asks before each file'), '/f': t('salt okunur dosyaları da siler', 'also deletes read-only files') } },
  erase: { d: t('dosya siler', 'deletes files') },
  type: { d: t('dosyanın içini yazar', 'prints the contents of a file') },
  more: { d: t('çıktıyı sayfa sayfa gösterir', 'shows the output page by page') },
  echo: { d: t('metni yazar (`echo.` boş satır yazar)', 'prints text (`echo.` prints an empty line)') },
  set: { d: t('ortam değişkeni verir veya listeler', 'sets or lists environment variables'), s: { '/a': t('sayısal hesap yapar', 'does arithmetic'), '/p': t('kullanıcıdan değer ister', 'asks the user for a value') } },
  cls: { d: t('ekranı temizler', 'clears the screen') },
  find: { d: t('satırlarda düz metin arar', 'searches lines for plain text'), s: { '/c': t('yalnız eşleşen satır sayısını yazar', 'prints only the number of matching lines'), '/i': t('büyük-küçük harfe bakmaz', 'ignores upper and lower case'), '/v': t('eşleşMEYEN satırları yazar', 'prints the lines that do NOT match'), '/n': t('satır numarasını yazar', 'prints the line number') } },
  findstr: { d: t('satırlarda metin arar (düzenli ifade de olur)', 'searches lines for text (regular expressions too)'), s: { '/i': t('büyük-küçük harfe bakmaz', 'ignores upper and lower case'), '/s': t('alt klasörlerde de arar', 'also searches subfolders'), '/n': t('satır numarasını yazar', 'prints the line number'), '/v': t('eşleşMEYEN satırları yazar', 'prints the lines that do NOT match'), '/c': t('boşluklu metni tek arama sayar: `/c:"disk full"`', 'takes text with spaces as one search: `/c:"disk full"`'), '/m': t('yalnız dosya adlarını yazar', 'prints only the file names') } },
  sort: { d: t('satırları sıralar', 'sorts lines'), s: { '/r': t('ters sıralar', 'sorts in reverse') } },
  where: { d: t('bir programın nerede olduğunu yazar', 'prints where a program is') },
  help: { d: t('komutları listeler veya bir komutun yardımını yazar', 'lists commands or prints the help of a command') },
  exit: { d: t('cmd penceresini kapatır', 'closes the cmd window'), s: { '/b': t('yalnız toplu dosyadan çıkar', 'leaves only the batch file') } },
  start: { d: t('bir programı veya dosyayı ayrı açar', 'opens a program or file on its own') },
  tree: { d: t('klasör ağacını çizer', 'draws the folder tree'), s: { '/f': t('dosyaları da gösterir', 'also shows the files'), '/a': t('düz karakterlerle çizer', 'draws with plain characters') } },
  attrib: { d: t('dosya özniteliklerini gösterir veya değiştirir', 'shows or changes file attributes') },
  ipconfig: { d: t('ağ ayarlarını yazar', 'prints the network settings'), s: { '/all': t('bütün ayrıntıları yazar', 'prints all the details') } },
  ping: { d: t('bir bilgisayara ulaşılıp ulaşılmadığını dener', 'tests if a computer can be reached'), s: { '-n': t('kaç paket gönderileceğini verir', 'gives how many packets to send') } },
  tasklist: { d: t('çalışan programları listeler', 'lists the running programs') },
  taskkill: { d: t('bir programı durdurur', 'stops a program'), s: { '/im': t('program adını verir', 'gives the program name'), '/pid': t('süreç numarasını verir', 'gives the process number'), '/f': t('zorla durdurur', 'stops it by force') } },
  ver: { d: t('Windows sürümünü yazar', 'prints the Windows version') },
  whoami: { d: t('kullanıcı adını yazar', 'prints your user name') },
  hostname: { d: t('bilgisayarın adını yazar', 'prints the computer name') },
  systeminfo: { d: t('sistem bilgisini yazar', 'prints system information') },
  doskey: { d: t('komut kısaltması (makro) tanımlar', 'defines a command shortcut (macro)') },
  path: { d: t('program arama yolunu (PATH) yazar veya değiştirir', 'prints or changes the program search path (PATH)') },
  title: { d: t('pencere başlığını değiştirir', 'changes the window title') },
  color: { d: t('yazı ve arka plan rengini değiştirir', 'changes the text and background colour') },
  date: { d: t('tarihi yazar veya değiştirir', 'prints or changes the date'), s: { '/t': t('yalnız yazar, sormaz', 'only prints, does not ask') } },
  time: { d: t('saati yazar veya değiştirir', 'prints or changes the time'), s: { '/t': t('yalnız yazar, sormaz', 'only prints, does not ask') } },
  if: { d: t('koşula göre komut çalıştırır', 'runs a command by a condition') },
  for: { d: t('bir listedeki her öğe için komut çalıştırır', 'runs a command for each item of a list') },
  call: { d: t('başka bir toplu dosyayı çalıştırır, sonra geri döner', 'runs another batch file, then comes back') },
};
const CMD_OPS: [string, T][] = [
  ['&&', t('önceki komut başarılıysa sonrakini çalıştırır', 'runs the next command if the one before succeeded')],
  ['||', t('önceki komut başarısızsa sonrakini çalıştırır', 'runs the next command if the one before failed')],
  ['|', t('boru: soldaki komutun çıktısı sağdakinin girdisi olur', 'pipe: the output of the left command becomes the input of the right one')],
  ['&', t('komutları sırayla çalıştırır', 'runs the commands one after another')],
];
const CMD_REDIRS: [string, T][] = [
  ['2>&1', t('hataları da aynı yere gönderir', 'sends the errors to the same place')],
  ['2>', t('hataları dosyaya yazar', 'writes the errors into a file')],
  ['>>', t('çıktıyı dosyanın sonuna ekler', 'adds the output to the end of a file')],
  ['>', t('çıktıyı dosyaya yazar; dosya varsa içi silinir', 'writes the output into a file; if the file exists, its content is lost')],
  ['<', t('dosyayı komutun girdisi yapar', 'makes the file the input of the command')],
];

export function explainCmd(line: string): Part[] {
  const parts: Part[] = [];
  let atCmd = true;
  let cmd = '';
  let afterRedir = false;
  // "cd.." and "echo." are one word in cmd
  for (const w of split(line.trim(), [...CMD_REDIRS.map((r) => r[0]), ...CMD_OPS.map((o) => o[0])])) {
    const op = CMD_OPS.find((o) => o[0] === w);
    if (op) {
      parts.push({ text: w, kind: 'op', info: op[1] });
      atCmd = true;
      continue;
    }
    const rd = CMD_REDIRS.find((r) => r[0] === w);
    if (rd) {
      parts.push({ text: w, kind: 'redir', info: rd[1] });
      afterRedir = w !== '2>&1';
      continue;
    }
    if (afterRedir) {
      parts.push({ text: w, kind: 'arg', info: t('yönlendirmenin dosyası', 'the file of the redirection') });
      afterRedir = false;
      continue;
    }
    if (atCmd) {
      atCmd = false;
      // "cd.." and "cd\" are a command and its argument in one word
      const glued = w.match(/^(cd|chdir)(\.\.?|\\.*)$/i);
      if (glued) {
        parts.push({ text: glued[1], kind: 'cmd', info: CMD_DICT.cd.d }, { text: glued[2], kind: 'arg', info: glued[2] === '..' ? t('`..` bir üst klasördür', '`..` is the parent folder') : t('sürücünün kök klasörü', 'the root folder of the drive') });
        cmd = 'cd';
        continue;
      }
      cmd = w.toLowerCase();
      const d = CMD_DICT[cmd];
      parts.push(d ? { text: w, kind: 'cmd', info: d.d } : { text: w, kind: 'unknown', info: UNKNOWN });
      continue;
    }
    const sw = CMD_DICT[cmd]?.s ?? {};
    if (/^[/-][A-Za-z?-]/.test(w) && !(w.startsWith('-') && !sw[w.toLowerCase()])) {
      const key = w.toLowerCase().replace(/:.*$/, '');
      parts.push({ text: w, kind: 'opt', info: w === '/?' ? t('komutun yardımını yazar', 'prints the help of the command') : sw[key] ?? t('anahtar: komutun davranışını değiştirir', 'switch: it changes how the command works') });
      continue;
    }
    if (/^%\w+%$/.test(w) || /%\w+%/.test(w)) {
      parts.push({ text: w, kind: 'var', info: t('ortam değişkeni: cmd yerine değerini koyar', 'environment variable: cmd puts its value in its place') });
      continue;
    }
    if (/^"/.test(w)) {
      parts.push({ text: w, kind: 'arg', info: t('tırnak: boşluklu bir adı tek argüman yapar', 'quotes: make a name with spaces one argument') });
      continue;
    }
    if (/[*?]/.test(w)) {
      parts.push({ text: w, kind: 'glob', info: t('joker: komut bunu eşleşen adlarla değiştirir', 'wildcard: the command replaces it with the matching names') });
      continue;
    }
    parts.push({ text: w, kind: 'arg', info: w === '..' ? t('`..` bir üst klasördür', '`..` is the parent folder') : /^[A-Za-z]:\\/.test(w) ? t('tam yol (sürücüden başlar)', 'full path (starts at the drive)') : t('argüman: komutun üzerinde çalıştığı şey', 'argument: what the command works on') });
  }
  return parts;
}

// ------------------------------------------------------------------ Nushell
// commands of the Nushell lessons; two-word commands (str upcase) are one key
export const NU_DICT: Record<string, CmdInfo> = {
  ls: { d: t('klasörün içini bir tablo olarak verir', 'gives the contents of a folder as a table'), o: { '-a': t('gizli dosyaları da alır', 'also takes hidden files'), '-l': t('daha çok sütun verir', 'gives more columns') } },
  cd: { d: t('bulunduğun klasörü değiştirir', 'changes the folder you are in') },
  pwd: { d: t('bulunduğun klasörü yazar', 'prints the folder you are in') },
  mkdir: { d: t('klasör oluşturur (eksik üst klasörlerle)', 'creates folders (with missing parent folders)') },
  touch: { d: t('boş dosya oluşturur', 'creates an empty file') },
  rm: { d: t('siler', 'removes'), o: { '-r': t('klasörü içindekilerle siler', 'removes a folder with its contents'), '-t': t('çöp kutusuna gönderir', 'sends to the trash'), '-f': t('sormaz', 'does not ask') } },
  cp: { d: t('kopyalar: önce kaynak, sonra hedef', 'copies: first the source, then the target'), o: { '-r': t('klasörü içindekilerle kopyalar', 'copies a folder with its contents') } },
  mv: { d: t('taşır veya adını değiştirir', 'moves or renames') },
  open: { d: t('dosyayı açar; JSON ve CSV gibi biçimleri tabloya çevirir', 'opens a file; turns formats like JSON and CSV into a table'), o: { '-r': t('çevirmez, düz metin verir', 'does not convert, gives plain text'), '--raw': t('çevirmez, düz metin verir', 'does not convert, gives plain text') } },
  save: { d: t('girdiyi dosyaya yazar (uzantıya göre biçimler)', 'writes the input into a file (formats by the extension)'), o: { '-f': t('var olan dosyanın üzerine yazar', 'overwrites a file that exists'), '-a': t('dosyanın sonuna ekler', 'adds to the end of the file') } },
  glob: { d: t('jokere uyan yolların listesini verir', 'gives the list of paths that match a wildcard') },
  where: { d: t('satırları bir koşulla süzer', 'filters the rows by a condition') },
  get: { d: t('bir sütunu veya alanı alır', 'takes a column or a field') },
  select: { d: t('yalnız verilen sütunları tutar', 'keeps only the given columns') },
  reject: { d: t('verilen sütunları atar', 'drops the given columns') },
  'sort-by': { d: t('satırları bir sütuna göre sıralar', 'sorts the rows by a column'), o: { '-r': t('ters sıralar', 'sorts in reverse'), '--reverse': t('ters sıralar', 'sorts in reverse') } },
  sort: { d: t('listeyi sıralar', 'sorts a list'), o: { '-r': t('ters sıralar', 'sorts in reverse') } },
  reverse: { d: t('sırayı ters çevirir', 'reverses the order') },
  first: { d: t('ilk N öğeyi verir (sayı yoksa 1)', 'gives the first N items (1 without a number)') },
  last: { d: t('son N öğeyi verir', 'gives the last N items') },
  skip: { d: t('ilk N öğeyi atlar', 'skips the first N items') },
  take: { d: t('ilk N öğeyi alır', 'takes the first N items') },
  length: { d: t('öğeleri (satırları) sayar', 'counts the items (rows)') },
  uniq: { d: t('tekrar edenleri bir kez verir', 'gives repeated items once'), o: { '-c': t('her öğenin kaç kez geçtiğini verir', 'gives how many times each item occurs') } },
  'group-by': { d: t('satırları bir sütuna göre gruplar', 'groups the rows by a column') },
  each: { d: t('her öğe için bir blok çalıştırır', 'runs a block for each item') },
  insert: { d: t('yeni bir sütun ekler', 'adds a new column') },
  update: { d: t('bir sütunun değerini değiştirir', 'changes the value of a column') },
  rename: { d: t('sütunların adını değiştirir', 'renames columns') },
  columns: { d: t('sütun adlarını verir', 'gives the column names') },
  flatten: { d: t('iç içe listeleri tek liste yapar', 'turns nested lists into one list') },
  describe: { d: t('verinin türünü yazar', 'prints the type of the data') },
  find: { d: t('metin arar, eşleşen satırları verir', 'searches for text, gives the matching rows') },
  lines: { d: t('metni satırlara böler (liste)', 'splits text into lines (a list)') },
  'split row': { d: t('metni bir ayraçla böler', 'splits text by a separator') },
  'split column': { d: t('metni sütunlara böler', 'splits text into columns') },
  'str upcase': { d: t('büyük harfe çevirir', 'turns into upper case') },
  'str downcase': { d: t('küçük harfe çevirir', 'turns into lower case') },
  'str trim': { d: t('baştaki ve sondaki boşlukları siler', 'removes the spaces at the start and the end') },
  'str replace': { d: t('metnin bir parçasını değiştirir', 'replaces a part of the text'), o: { '-a': t('hepsini değiştirir', 'replaces all') } },
  'str contains': { d: t('metin içeriyor mu: true veya false', 'does it contain the text: true or false') },
  'str join': { d: t('listeyi bir ayraçla tek metin yapar', 'joins a list into one text with a separator') },
  'str length': { d: t('metnin uzunluğunu verir', 'gives the length of the text') },
  'math sum': { d: t('sayıları toplar', 'adds the numbers') },
  'math avg': { d: t('ortalamayı verir', 'gives the average') },
  'math max': { d: t('en büyüğü verir', 'gives the largest') },
  'math min': { d: t('en küçüğü verir', 'gives the smallest') },
  'from json': { d: t('JSON metnini tabloya çevirir', 'turns JSON text into a table') },
  'from csv': { d: t('CSV metnini tabloya çevirir', 'turns CSV text into a table') },
  'to json': { d: t('veriyi JSON metnine çevirir', 'turns data into JSON text') },
  'to csv': { d: t('veriyi CSV metnine çevirir', 'turns data into CSV text') },
  'to text': { d: t('veriyi düz metne çevirir', 'turns data into plain text') },
  'into int': { d: t('tam sayıya çevirir', 'turns into an integer') },
  'into string': { d: t('metne çevirir', 'turns into text') },
  'path exists': { d: t('yol var mı: true veya false', 'does the path exist: true or false') },
  'date now': { d: t('şimdiki tarihi ve saati verir', 'gives the date and time now') },
  'http get': { d: t('bir adresten veri indirir (JSON ise tablo)', 'downloads data from an address (a table if JSON)') },
  'sys host': { d: t('bilgisayar bilgisini verir', 'gives information on the computer') },
  echo: { d: t('değeri boruya verir', 'gives the value into the pipeline') },
  print: { d: t('ekrana yazar', 'prints to the screen') },
  table: { d: t('veriyi tablo olarak gösterir', 'shows data as a table') },
  let: { d: t('değişmez bir değişken tanımlar', 'defines a variable that does not change') },
  mut: { d: t('değişebilen bir değişken tanımlar', 'defines a variable that can change') },
  def: { d: t('yeni bir komut tanımlar', 'defines a new command') },
  if: { d: t('koşula göre bir blok çalıştırır', 'runs a block by a condition') },
  for: { d: t('listedeki her öğe için bir blok çalıştırır', 'runs a block for each item of a list') },
  help: { d: t('bir komutun yardımını yazar', 'prints the help of a command') },
  ps: { d: t('süreçleri tablo olarak verir', 'gives the processes as a table') },
  history: { d: t('önceki komutları verir', 'gives the earlier commands') },
  clear: { d: t('ekranı temizler', 'clears the screen') },
  which: { d: t('bir komutun ne olduğunu yazar', 'prints what a command is') },
  version: { d: t('Nushell sürüm bilgisini verir', 'gives the Nushell version information') },
  seq: { d: t('bir sayı dizisi verir', 'gives a list of numbers') },
};

const NU_TWO = new Set(['str', 'math', 'split', 'to', 'from', 'into', 'path', 'date', 'http', 'sys', 'random', 'format', 'url']);
const NU_CMP = /^(==|!=|<=|>=|<|>|=~|!~|in|not-in|and|or|like|not-like|starts-with|ends-with)$/;

export function explainNu(line: string): Part[] {
  const parts: Part[] = [];
  let atCmd = true;
  let cmd = '';
  const words = split(line.trim(), ['|', ';']);
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (w === '|') {
      parts.push({ text: w, kind: 'op', info: t('boru: soldaki komutun verisi (tablo, liste, metin) sağdakinin girdisi olur', 'pipe: the data of the left command (table, list, text) becomes the input of the right one') });
      atCmd = true;
      continue;
    }
    if (w === ';') {
      parts.push({ text: w, kind: 'op', info: t('komutları sırayla çalıştırır', 'runs the commands one after another') });
      atCmd = true;
      continue;
    }
    if (atCmd) {
      atCmd = false;
      const two = NU_TWO.has(w) && words[i + 1] && !/^[-|;]/.test(words[i + 1]) ? `${w} ${words[i + 1]}` : '';
      if (two && NU_DICT[two]) {
        parts.push({ text: two, kind: 'cmd', info: NU_DICT[two].d });
        cmd = two;
        i++;
        continue;
      }
      if (w.startsWith('^')) {
        parts.push({ text: w, kind: 'cmd', info: t('`^` ile: Nushell komutu değil, dışarıdaki program çalışır', 'with `^`: the outside program runs, not the Nushell command') });
        cmd = '';
        continue;
      }
      cmd = '';
      // a value at the start of a pipeline ($x, (..), [..], {..}, "text", 3): the value rules below
      if (!(/^[$([{"'0-9]/.test(w))) {
        cmd = w;
        const d = NU_DICT[w];
        parts.push(d ? { text: w, kind: 'cmd', info: d.d } : { text: w, kind: 'unknown', info: UNKNOWN });
        continue;
      }
    }
    if (/^--?[A-Za-z]/.test(w) && !/^-\d/.test(w)) {
      const o = NU_DICT[cmd]?.o?.[w];
      parts.push({ text: w, kind: 'opt', info: o ?? t('bayrak: komutun davranışını değiştirir', 'flag: it changes how the command works') });
      continue;
    }
    if (NU_CMP.test(w)) {
      const cmp: Record<string, T> = {
        '==': t('eşittir', 'is equal to'), '!=': t('eşit değildir', 'is not equal to'), '<': t('küçüktür', 'is less than'), '>': t('büyüktür', 'is greater than'), '<=': t('küçük veya eşittir', 'is less than or equal to'), '>=': t('büyük veya eşittir', 'is greater than or equal to'),
        '=~': t('içerir (düzenli ifade)', 'contains (regular expression)'), '!~': t('içermez (düzenli ifade)', 'does not contain (regular expression)'), in: t('listede var', 'is in the list'), and: t('ve: iki koşul da doğru', 'and: both conditions are true'), or: t('veya: koşullardan biri doğru', 'or: one of the conditions is true'),
      };
      parts.push({ text: w, kind: 'op', info: cmp[w] ?? t('karşılaştırma', 'comparison') });
      continue;
    }
    if (w.startsWith('{')) {
      parts.push({ text: w, kind: 'arg', info: /^\{\s*\|/.test(w) ? t('kapanış (closure): her öğe için çalışan kod; `|x|` öğenin adıdır', 'closure: code that runs for each item; `|x|` is the name of the item') : t('blok veya kayıt (record): `{ad: değer}`', 'block or record: `{name: value}`') });
      continue;
    }
    if (w.startsWith('[')) {
      parts.push({ text: w, kind: 'arg', info: t('liste', 'a list') });
      continue;
    }
    if (w.startsWith('(')) {
      parts.push({ text: w, kind: 'arg', info: t('alt ifade: içindeki komut önce çalışır', 'subexpression: the command inside runs first') });
      continue;
    }
    if (w.startsWith('$')) {
      const v: T = w === '$it' ? t('`$it`: `where` içinde o anki satır', '`$it`: the current row in `where`') : w === '$in' ? t('`$in`: borudan gelen değer', '`$in`: the value from the pipeline') : w.startsWith('$env.') ? t('ortam değişkeni', 'an environment variable') : t('değişken', 'a variable');
      parts.push({ text: w, kind: 'var', info: v });
      continue;
    }
    if (/^\d+(\.\d+)?(b|kb|mb|gb|kib|mib|gib)$/i.test(w)) {
      parts.push({ text: w, kind: 'arg', info: t('dosya boyutu değeri (1kb = 1000 bayt)', 'a file size value (1kb = 1000 bytes)') });
      continue;
    }
    if (/^\d+(\.\d+)?(ns|us|ms|sec|min|hr|day|wk)$/.test(w)) {
      parts.push({ text: w, kind: 'arg', info: t('süre değeri', 'a duration value') });
      continue;
    }
    if (/^["']/.test(w)) {
      parts.push({ text: w, kind: 'arg', info: t('metin (string)', 'text (a string)') });
      continue;
    }
    if (/[*?]/.test(w)) {
      parts.push({ text: w, kind: 'glob', info: t('joker: eşleşen adları seçer', 'wildcard: selects the matching names') });
      continue;
    }
    if (/^-?\d+(\.\d+)?$/.test(w)) {
      parts.push({ text: w, kind: 'arg', info: t('sayı', 'a number') });
      continue;
    }
    parts.push({ text: w, kind: 'arg', info: ['where', 'get', 'select', 'reject', 'sort-by', 'group-by', 'update', 'insert'].includes(cmd) ? t('sütun adı', 'a column name') : t('argüman: komutun üzerinde çalıştığı şey', 'argument: what the command works on') });
  }
  return parts;
}
