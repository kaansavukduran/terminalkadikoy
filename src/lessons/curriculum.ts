import type { Module, Step, CheckCtx } from './types';
import type { T } from '../i18n';
import type { VFS } from '../shell/vfs';
import type { OsId } from '../shell/setup';
import { ARCH, FEDORA, ARCH_DIFF, FEDORA_DIFF, DISTROS } from './distro';
import { REMOTE } from './remote';
import { TOOLS } from './tools';
import { VIMGIT } from './vimgit';
import { COMPARE } from './compare';
import { MUX } from './mux';
import { CONSOLE } from './console';
import type { Track } from '../ui/store';

// ---------------------------------------------------------------- helpers
const t = (tr: string, en: string): T => ({ tr, en });
const ex = (tr: string, en: string): Step => ({ kind: 'explain', text: t(tr, en) });
const demo = (cmd: string, tr: string, en: string): Step => ({ kind: 'demo', cmd, text: t(tr, en) });
const ty = (cmd: string, tr: string, en: string, accept?: string[]): Step => ({ kind: 'type', cmd, text: t(tr, en), accept });
const task = (tr: string, en: string, check: (c: CheckCtx) => boolean, hints: [string, string][], solution: string): Step => ({
  kind: 'task',
  text: t(tr, en),
  check,
  hints: hints.map(([a, b]) => t(a, b)),
  solution,
});
const key = (k: string | string[], label: string, tr: string, en: string): Step => ({ kind: 'key', key: k, label, text: t(tr, en) });
const quiz = (tr: string, en: string, options: [string, string][], answer: number, exTr: string, exEn: string): Step => ({
  kind: 'quiz',
  text: t(tr, en),
  options: options.map(([a, b]) => t(a, b)),
  answer,
  explain: t(exTr, exEn),
});

/** last command line, normalized */
const line = (c: CheckCtx) => (c.last?.line ?? '').trim().replace(/\s+/g, ' ');
const ok = (c: CheckCtx) => c.last?.code === 0;
const ran = (c: CheckCtx, re: RegExp) => c.runs.some((r) => re.test(r.line.trim()));

const files = (fs: VFS, home: string, map: Record<string, string>) => {
  for (const [p, content] of Object.entries(map)) {
    const full = `${home}/${p}`;
    if (p.endsWith('/')) {
      fs.mkdir(full.slice(0, -1), true);
      continue;
    }
    fs.mkdir(full.slice(0, full.lastIndexOf('/')), true);
    fs.writeFile(full, content);
  }
};

const CITIES = 'Adana Adıyaman Afyonkarahisar Ağrı Amasya Ankara Antalya Artvin Aydın Balıkesir Bilecik Bingöl Bitlis Bolu Burdur Bursa Çanakkale Çankırı Çorum Denizli Diyarbakır Edirne Elazığ Erzincan Erzurum Eskişehir Gaziantep Giresun Gümüşhane Hakkari Hatay Isparta Mersin İstanbul İzmir Kars Kastamonu Kayseri Kırklareli Kırşehir Kocaeli Konya Kütahya Malatya Manisa Kahramanmaraş Mardin Muğla Muş Nevşehir Niğde Ordu Rize Sakarya Samsun Siirt Sinop Sivas Tekirdağ Tokat Trabzon Tunceli Şanlıurfa Uşak Van Yozgat Zonguldak Aksaray Bayburt Karaman Kırıkkale Batman Şırnak Bartın Ardahan Iğdır Yalova Karabük Kilis Osmaniye Düzce'.split(' ');

const LOG = `2026-12-01 09:00:01 INFO  server started
2026-12-01 09:00:02 INFO  listening on port 8080
2026-12-01 09:05:13 WARN  disk usage 81%
2026-12-01 09:07:44 ERROR database connection failed
2026-12-01 09:07:45 INFO  retrying database connection
2026-12-01 09:07:46 INFO  database connected
2026-12-01 10:12:09 WARN  slow request: /api/users 2300ms
2026-12-01 11:40:00 ERROR file not found: /var/www/logo.png
2026-12-01 12:00:00 INFO  backup completed
2026-12-01 12:30:31 warn  memory usage 75%
`;

const NAMES = 'Ayşe\nMehmet\nZeynep\nAyşe\nAli\nMehmet\nElif\nAyşe\nCan\nZeynep\n';

// ================================================================ MODULES
// the log files of the practice lesson m8.c1
const LOG_WEB = '09:00 INFO start\n09:05 ERROR disk full\n09:10 INFO user login\n09:15 ERROR timeout\n09:20 ERROR disk full\n';
const LOG_DB = '10:00 INFO start\n10:30 ERROR lock wait\n';

export const CURRICULUM: Module[] = [
  // ------------------------------------------------------------ 0
  {
    id: 'm0',
    title: t('Terminale giriş', 'Getting started'),
    lessons: [
      {
        id: 'm0.l1',
        title: t('İlk komutun', 'Your first command'),
        steps: [
          ex(
            'Ekrandaki büyük pencere bir **terminal**. Terminalde bilgisayara yazıyla komut verirsin.\n\nBu pencere {{Ubuntu Linux\'taki GNOME Terminal|macOS\'taki Terminal uygulaması}} gibi görünür ve çalışır. Burada yaptığın hiçbir şey kendi bilgisayarına zarar vermez.',
            'The big window on the screen is a **terminal**. In a terminal you give commands to the computer by typing.\n\nThis window looks and works like {{GNOME Terminal on Ubuntu Linux|the Terminal app on macOS}}. Nothing you do here can harm your own computer.',
          ),
          ex(
            'Terminaldeki ilk satırın sonunda yanıp sönen bir **imleç** var. İmlecin solundaki yazıya **istem** (prompt) denir.\n\nİstem, terminalin senden komut beklediğini gösterir. Sen bir komut yazarsın ve **Enter** tuşuna basarsın.',
            'At the end of the first line there is a blinking **cursor**. The text left of the cursor is the **prompt**.\n\nThe prompt shows that the terminal waits for a command. You type a command and press **Enter**.',
          ),
          ty('echo Merhaba', '`echo` komutu ekrana yazı yazar.\n\nTerminale tıkla. Sonra şunu yaz ve Enter tuşuna bas:', 'The `echo` command prints text on the screen.\n\nClick the terminal. Then type this and press Enter:', ['echo merhaba', 'echo Hello', 'echo hello']),
          task(
            'Şimdi kendi adını ekrana yazdır. `echo` yaz, bir boşluk bırak, sonra adını yaz.',
            'Now print your own name. Type `echo`, a space, and then your name.',
            (c) => /^echo \S+/.test(line(c)) && ok(c),
            [['Komut `echo` ile başlar.', 'The command starts with `echo`.'], ['Örnek: `echo Kaan`', 'Example: `echo Kaan`']],
            'echo Kaan',
          ),
          ty('whoami', '`whoami` (İngilizce "who am I": ben kimim) senin kullanıcı adını yazar.', '`whoami` ("who am I") prints your user name.'),
          ty('date', '`date` bugünün tarihini ve saatini gösterir.', '`date` shows today\'s date and time.'),
          ty('clear', 'Ekran doluyor. `clear` ekranı temizler.', 'The screen fills up. `clear` cleans the screen.'),
          ex(
            'İlk komutlarını çalıştırdın:\n- `echo` yazı yazar\n- `whoami` kullanıcı adını gösterir\n- `date` tarih ve saati gösterir\n- `clear` ekranı temizler',
            'You ran your first commands:\n- `echo` prints text\n- `whoami` shows your user name\n- `date` shows the date and time\n- `clear` cleans the screen',
          ),
          quiz(
            "Ekranda yanıp sönen imlecin solundaki metnin adı nedir?",
            "What is the name of the text left of the blinking cursor?",
            [["İstem (prompt)", "The prompt"], ["Komut", "The command"], ["Çıktı", "The output"]],
            0,
            "**İstem** (prompt), terminalin bir komut beklediğini gösterir. Komutu istemden sonra yazarsın.",
            "The **prompt** shows that the terminal waits for a command. You type the command after the prompt.",
          ),
        ],
      },
      {
        id: 'm0.l2',
        title: t('İstemi okumak', 'Reading the prompt'),
        steps: [
          ex(
            'İstemin parçalarına bak:\n\n{{`{user}@{host}:~$`|`{user}@{host} ~ %`}}\n\n- `{user}`: kullanıcı adın\n- `{host}`: bilgisayarın adı\n- `~`: bulunduğun klasör. `~` ev klasörün demek.\n- {{`$`|`%`}}: normal kullanıcı işareti. Yönetici (root) için `#` görünür.',
            'Look at the parts of the prompt:\n\n{{`{user}@{host}:~$`|`{user}@{host} ~ %`}}\n\n- `{user}`: your user name\n- `{host}`: the computer name\n- `~`: the folder you are in. `~` means your home folder.\n- {{`$`|`%`}}: normal user sign. For the administrator (root) you see `#`.',
          ),
          ty('hostname', '`hostname` bilgisayarın adını yazar. İstemdeki adla karşılaştır.', '`hostname` prints the computer name. Compare it with the name in the prompt.'),
          quiz('İstemdeki `~` işareti ne demek?', 'What does `~` in the prompt mean?', [['Ev klasörü', 'The home folder'], ['Bir hata oldu', 'An error happened'], ['Bilgisayarın adı', 'The computer name']], 0, '`~` her zaman senin ev klasörün demek: `{home}`', '`~` always means your home folder: `{home}`'),
          ex(
            'İstem bir şey daha gösterir: terminal yeni bir komuta hazır mı?\n\n`sleep` (uyu) komutu yalnız bekler. Ekrana bir şey yazmaz ve hiçbir şeyi değiştirmez. `sleep 3` 3 saniye bekler.\n\nSonraki adımda `sleep 3` yazınca şunlar olur:\n\n1. 3 saniye boyunca çıktı yoktur ve istem görünmez. Komut hâlâ çalışıyor demektir.\n2. 3 saniye sonra komut biter. İstem yeni satırda geri gelir.\n3. Terminal şimdi yeni bir komuta hazırdır.\n\nUzun süren her komutta durum aynıdır: istem gelmediyse komut bitmemiştir.',
            'The prompt shows one more thing: is the terminal ready for a new command?\n\nThe `sleep` command only waits. It prints nothing and changes nothing. `sleep 3` waits 3 seconds.\n\nIn the next step, when you type `sleep 3`, this happens:\n\n1. For 3 seconds there is no output and no prompt. This means the command still runs.\n2. After 3 seconds the command ends. The prompt comes back on a new line.\n3. Now the terminal is ready for a new command.\n\nThis is the same for every long command: if the prompt has not come back, the command has not ended.',
          ),
          ty('sleep 3', '`sleep 3` yaz ve Enter tuşuna bas. 3 saniye çıktı olmaz ve istem görünmez. Bu normaldir. İstem geri gelince adım tamamlanır.', 'Type `sleep 3` and press Enter. For 3 seconds there is no output and no prompt. This is normal. When the prompt comes back, the step is complete.'),
        ],
      },
      {
        id: 'm0.l3',
        title: t('Komutun yapısı ve hata mesajları', 'Command structure and error messages'),
        setup: (fs, home) => files(fs, home, { 'Documents/ders.txt': 'ders\n', 'Documents/odev.txt': 'odev\n' }),
        steps: [
          ex(
            'Bir komut satırının üç parçası olabilir:\n\n`ls -l Documents`\n\n- `ls`: **komut** (ne yapılacak)\n- `-l`: **seçenek** (option). Komutun nasıl çalışacağını değiştirir. Genelde `-` ile başlar.\n- `Documents`: **argüman**. Komutun üzerinde çalışacağı şey.\n\nParçaların arasında boşluk vardır.',
            'A command line can have three parts:\n\n`ls -l Documents`\n\n- `ls`: the **command** (what to do)\n- `-l`: an **option**. It changes how the command works. It usually starts with `-`.\n- `Documents`: an **argument**. The thing the command works on.\n\nSpaces separate the parts.',
          ),
          ty('ls', '`ls` (list: listele) bulunduğun klasördeki dosya ve klasörleri gösterir.', '`ls` (list) shows the files and folders in the current folder.'),
          ty('ls Documents', 'Şimdi bir argüman ekle. `ls Documents` sadece Documents klasörünün içini gösterir.', 'Now add an argument. `ls Documents` shows only the content of the Documents folder.'),
          ty('ls -l Documents', 'Şimdi bir seçenek ekle. `-l` (long: uzun) her dosyayı ayrıntılı bir satırda gösterir.', 'Now add an option. `-l` (long) shows each file on a detailed line.'),
          task(
            'Hata yapmak normaldir. Bilerek yanlış yaz: `lss` yaz ve Enter tuşuna bas.',
            'Making mistakes is normal. Type a wrong command on purpose: type `lss` and press Enter.',
            (c) => line(c) === 'lss',
            [['Tam olarak `lss` yaz.', 'Type exactly `lss`.']],
            'lss',
          ),
          ex(
            'Terminal {{`lss: command not found`|`zsh: command not found: lss`}} yazdı. Bu, "komut bulunamadı" demektir.\n\nBu mesajı görünce harfleri kontrol et. Hata mesajlarını her zaman oku. Mesaj, sorunu genelde söyler.',
            'The terminal printed {{`lss: command not found`|`zsh: command not found: lss`}}. This means "this command does not exist".\n\nWhen you see this message, check the letters. Always read error messages. They usually tell you the problem.',
          ),
          task(
            'Büyük ve küçük harf farklıdır. `LS` yaz ve sonucu gör.',
            'Upper and lower case are different. Type `LS` and see the result.',
            (c) => line(c) === 'LS',
            [['Büyük harflerle `LS` yaz.', 'Type `LS` in capitals.']],
            'LS',
          ),
          ex('`LS` çalışmadı, çünkü komutun adı küçük harfle `ls`. Linux ve macOS terminalleri büyük ve küçük harfi ayırır.', '`LS` did not work, because the command name is `ls` in lowercase. Linux and macOS terminals treat upper and lower case as different.'),
          quiz(
            "`ls -l Documents` içinde `-l` nedir?",
            "In `ls -l Documents`, what is `-l`?",
            [["Komut", "The command"], ["Seçenek", "An option"], ["Argüman", "An argument"]],
            1,
            "`ls` komut, `-l` komutun çalışma biçimini değiştiren seçenek, `Documents` argümandır.",
            "`ls` is the command, `-l` is an option that changes how it works, `Documents` is the argument.",
          ),
        ],
      },
    ],
  },
  // ------------------------------------------------------------ 1
  {
    id: 'm1',
    title: t('Klasörler arasında gezinme', 'Moving between folders'),
    lessons: [
      {
        id: 'm1.l1',
        title: t('Neredeyim? pwd ve ls', 'Where am I? pwd and ls'),
        setup: (fs, home) => files(fs, home, { 'Documents/cv.txt': 'CV\n', 'Documents/projects/README.md': '# project\n', 'Music/playlist.txt': 'songs\n' }),
        steps: [
          ex(
            'Bilgisayardaki dosyalar bir **ağaç** gibi düzenlenir. En üstte **kök** klasör `/` vardır. Diğer bütün klasörler onun içindedir.\n\nSenin kişisel klasörüne **ev klasörü** denir: `{home}`',
            'Files on a computer are arranged like a **tree**. At the top is the **root** folder `/`. All other folders are inside it.\n\nYour personal folder is the **home folder**: `{home}`',
          ),
          ty('pwd', '`pwd` (print working directory: çalışma klasörünü yaz) şu an hangi klasörde olduğunu gösterir.', '`pwd` (print working directory) shows the folder you are in now.'),
          ex('Çıktı `{home}`. Terminal her zaman bir klasörün **içinde** çalışır. Buna **çalışma klasörü** denir.', 'The output is `{home}`. The terminal always works **inside** a folder. This is the **working directory**.'),
          ty('ls', '`ls` ile bu klasörde ne olduğuna bak.', 'Use `ls` to see what is in this folder.'),
          task(
            '`ls` komutuyla `Music` klasörünün içini listele.',
            'List the content of the `Music` folder with `ls`.',
            (c) => /^ls( -\S+)* Music\/?$/.test(line(c)) && ok(c),
            [['Klasörün adını argüman olarak ver.', 'Give the folder name as an argument.'], ['`ls Music`', '`ls Music`']],
            'ls Music',
          ),
          quiz(
            "`pwd` ne yazar?",
            "What does `pwd` print?",
            [["Klasördeki dosyaları", "The files in the folder"], ["Kullanıcı adını", "The user name"], ["İçinde bulunduğun klasörün yolunu", "The path of the folder you are in"]],
            2,
            "`pwd` (print working directory) çalışma klasörünü yazar. Dosyaları `ls`, kullanıcı adını `whoami` yazar.",
            "`pwd` (print working directory) prints the working directory. `ls` lists files, `whoami` prints the user name.",
          ),
        ],
      },
      {
        id: 'm1.l2',
        title: t('cd ile klasör değiştirmek', 'Changing folders with cd'),
        setup: (fs, home) => files(fs, home, { 'Documents/cv.txt': 'CV\n', 'Documents/projects/README.md': '# project\n', 'Music/playlist.txt': 'songs\n' }),
        steps: [
          ty('cd Documents', '`cd` (change directory: klasör değiştir) başka bir klasöre geçer. İstemdeki klasör adının değiştiğine bak.', '`cd` (change directory) moves you to another folder. Watch the folder name in the prompt change.'),
          ty('pwd', 'Şimdi nerede olduğunu kontrol et.', 'Check where you are now.'),
          ty('cd ..', '`..` bir üst klasör demektir. `cd ..` bir üst klasöre çıkar.', '`..` means the parent folder. `cd ..` goes up one folder.'),
          task(
            '`Music` klasörüne geç.',
            'Go into the `Music` folder.',
            (c) => c.cwd === `${c.home}/Music`,
            [['`cd` ve klasörün adını yaz.', 'Type `cd` and the folder name.'], ['`cd Music`', '`cd Music`']],
            'cd Music',
          ),
          ty('cd', 'Argümansız `cd` seni her yerden ev klasörüne götürür.', '`cd` without an argument takes you to your home folder from anywhere.'),
          task(
            'Tek komutla `Documents` içindeki `projects` klasörüne geç. Klasör adlarını `/` ile ayır.',
            'Go to the `projects` folder inside `Documents` with one command. Separate folder names with `/`.',
            (c) => c.cwd === `${c.home}/Documents/projects`,
            [['Yol şöyle yazılır: `Documents/projects`', 'Write the path like this: `Documents/projects`'], ['`cd Documents/projects`', '`cd Documents/projects`']],
            'cd Documents/projects',
          ),
          ty('cd -', '`cd -` bir önceki klasöre geri döner. Terminal yeni klasörün yolunu yazar.', '`cd -` goes back to the previous folder. The terminal prints the new path.'),
          ex('Özet:\n- `cd KLASÖR`: klasöre gir\n- `cd ..`: bir üst klasöre çık\n- `cd`: ev klasörüne dön\n- `cd -`: önceki klasöre dön', 'Summary:\n- `cd FOLDER`: go into a folder\n- `cd ..`: go up one folder\n- `cd`: go to your home folder\n- `cd -`: go back to the previous folder'),
          quiz(
            "Argümansız `cd` seni nereye götürür?",
            "Where does `cd` without an argument take you?",
            [["Ev klasörüne", "To your home folder"], ["Kök klasöre `/`", "To the root folder `/`"], ["Önceki klasöre", "To the previous folder"]],
            0,
            "Argümansız `cd` ev klasörüne gider. Önceki klasöre `cd -` döner.",
            "`cd` without an argument goes home. `cd -` goes back to the previous folder.",
          ),
        ],
      },
      {
        id: 'm1.l3',
        title: t('Mutlak ve göreli yol', 'Absolute and relative paths'),
        steps: [
          ex(
            'Bir dosyanın yerini **yol** (path) ile yazarsın. İki tür yol vardır:\n\n- **Mutlak yol** `/` ile başlar. Kökten başlar ve her yerden aynı yere gider. Örnek: `{home}/Documents`\n- **Göreli yol** `/` ile başlamaz. Bulunduğun klasörden başlar. Örnek: `Documents`',
            'You write the location of a file as a **path**. There are two kinds:\n\n- An **absolute path** starts with `/`. It starts at the root and goes to the same place from anywhere. Example: `{home}/Documents`\n- A **relative path** does not start with `/`. It starts at the current folder. Example: `Documents`',
          ),
          ty('cd /', 'Kök klasöre git.', 'Go to the root folder.'),
          ty('ls', 'Kökte sistemin ana klasörleri var.', 'The root holds the main system folders.'),
          ex(
            'Bazı önemli klasörler:\n- `{{/home|/Users}}`: kullanıcıların ev klasörleri\n- `/etc`: sistem ayar dosyaları\n- `/tmp`: geçici dosyalar\n- `{{/usr/bin|/usr/bin ve /bin}}`: komutların programları',
            'Some important folders:\n- `{{/home|/Users}}`: the users\' home folders\n- `/etc`: system settings files\n- `/tmp`: temporary files\n- `{{/usr/bin|/usr/bin and /bin}}`: the programs of the commands',
          ),
          task('Mutlak yolla `/etc` klasörüne geç.', 'Go to `/etc` with an absolute path.', (c) => c.cwd === '/etc', [['Yol `/` ile başlar.', 'The path starts with `/`.']], 'cd /etc'),
          ty('{{cat hostname|cat hosts}}', '`cat` bir dosyanın içini gösterir. Bu dosya bir sistem ayar dosyasıdır.', '`cat` shows the content of a file. This file is a system settings file.'),
          task(
            '`~` işaretini kullanarak ev klasöründeki `Documents` klasörüne geç.',
            'Use `~` to go to the `Documents` folder in your home folder.',
            (c) => c.cwd === `${c.home}/Documents`,
            [['`~` ev klasörü demek.', '`~` means the home folder.'], ['`cd ~/Documents`', '`cd ~/Documents`']],
            'cd ~/Documents',
          ),
          quiz(
            "Hangisi mutlak (absolute) bir yoldur?",
            "Which one is an absolute path?",
            [["`Documents/projects`", "`Documents/projects`"], ["`/etc/hosts`", "`/etc/hosts`"], ["`../Music`", "`../Music`"]],
            1,
            "Mutlak yol `/` ile başlar ve her yerden aynı yeri gösterir. Öbürleri bulunduğun klasöre göredir (göreli).",
            "An absolute path starts with `/` and points to the same place from anywhere. The others depend on the current folder (relative).",
          ),
        ],
      },
      {
        id: 'm1.l4',
        title: t('Gizli dosyalar ve ls seçenekleri', 'Hidden files and ls options'),
        setup: (fs, home) => files(fs, home, { '.gizli-not.txt': 'secret\n', 'notes.txt': 'hello\n' }),
        steps: [
          ty('ls', 'Önce normal listele.', 'First, list normally.'),
          ty('ls -a', '`-a` (all: hepsi) seçeneği gizli dosyaları da gösterir.', 'The `-a` (all) option also shows hidden files.'),
          ex(
            'Adı `.` ile başlayan dosyalar **gizli** dosyalardır. Genelde ayar dosyalarıdır. Örnek: `{{.bashrc|.zprofile}}`\n\nListede ayrıca iki özel ad var:\n- `.`: bu klasör\n- `..`: üst klasör',
            'Files whose name starts with `.` are **hidden** files. They are usually settings files. Example: `{{.bashrc|.zprofile}}`\n\nThe list also has two special names:\n- `.`: this folder\n- `..`: the parent folder',
          ),
          ty('ls -la', 'Seçenekleri birleştirebilirsin. `-la`, `-l -a` ile aynıdır.', 'You can combine options. `-la` is the same as `-l -a`.'),
          ex(
            'Uzun listede her satırın sütunları:\n\n`-rw-r--r-- 1 {user} {{{user}|staff}} 6 Dec 9 10:00 notes.txt`\n\n1. İzinler (`d` ile başlarsa klasördür)\n2. Bağlantı sayısı\n3. Sahip\n4. Grup\n5. Boyut (bayt)\n6. Değişiklik tarihi\n7. Ad',
            'The columns of each line in the long list:\n\n`-rw-r--r-- 1 {user} {{{user}|staff}} 6 Dec 9 10:00 notes.txt`\n\n1. Permissions (`d` at the start means a folder)\n2. Link count\n3. Owner\n4. Group\n5. Size (bytes)\n6. Modification date\n7. Name',
          ),
          quiz('Gizli bir dosyanın adı neyle başlar?', 'What does the name of a hidden file start with?', [['`.` (nokta)', '`.` (dot)'], ['`~` (tilde)', '`~` (tilde)'], ['`-` (tire)', '`-` (dash)']], 0, 'Adı nokta ile başlayan dosyalar gizlidir. `ls -a` onları gösterir.', 'Files whose names start with a dot are hidden. `ls -a` shows them.'),
        ],
      },
    ],
  },
  // ------------------------------------------------------------ 2
  {
    id: 'm2',
    title: t('Dosya ve klasör işlemleri', 'Working with files and folders'),
    lessons: [
      {
        id: 'm2.l1',
        title: t('Klasör oluşturmak: mkdir', 'Creating folders: mkdir'),
        steps: [
          ty('mkdir okul', '`mkdir` (make directory: klasör yap) yeni bir klasör oluşturur.', '`mkdir` (make directory) creates a new folder.', ['mkdir school']),
          ty('ls', 'Yeni klasörü listede gör.', 'See the new folder in the list.'),
          task('`proje` adında bir klasör oluştur.', 'Create a folder named `proje`.', (c) => c.isDir('proje'), [['`mkdir` ve klasörün adı.', '`mkdir` and the folder name.']], 'mkdir proje'),
          task(
            'İç içe üç klasörü tek komutla oluştur: `site/web/css`. İpucu: `-p` (parents: üst klasörler) seçeneği eksik üst klasörleri de oluşturur.',
            'Create three nested folders with one command: `site/web/css`. Hint: the `-p` (parents) option also creates missing parent folders.',
            (c) => c.isDir('site/web/css'),
            [['Seçeneksiz `mkdir site/web/css` hata verir, çünkü `site` yok.', 'Without the option, `mkdir site/web/css` fails because `site` does not exist.'], ['`mkdir -p site/web/css`', '`mkdir -p site/web/css`']],
            'mkdir -p site/web/css',
          ),
          ty('ls -R site', '`-R` (recursive: alt klasörler dahil) seçeneği bütün alt klasörleri listeler.', 'The `-R` (recursive) option lists all subfolders.'),
          quiz(
            "`mkdir -p site/web/css` içinde `-p` ne yapar?",
            "In `mkdir -p site/web/css`, what does `-p` do?",
            [["Eksik üst klasörleri de oluşturur", "It also creates the missing parent folders"], ["Klasörü gizli yapar", "It makes the folder hidden"], ["Klasöre izin verir", "It gives permissions to the folder"]],
            0,
            "`-p` (parents) olmadan `mkdir`, `site` yoksa hata verir.",
            "Without `-p` (parents), `mkdir` gives an error if `site` does not exist.",
          ),
        ],
      },
      {
        id: 'm2.l2',
        title: t('Dosya oluşturmak: touch', 'Creating files: touch'),
        steps: [
          ty('touch notlar.txt', '`touch` boş bir dosya oluşturur. Dosya varsa sadece tarihini günceller.', '`touch` creates an empty file. If the file exists, it only updates its date.', ['touch notes.txt']),
          ty('ls -l', 'Dosyanın boyutu `0`. Çünkü dosya boş.', 'The file size is `0` because the file is empty.'),
          task(
            'Tek komutla üç dosya oluştur: `a.txt`, `b.txt` ve `c.txt`.',
            'Create three files with one command: `a.txt`, `b.txt` and `c.txt`.',
            (c) => ['a.txt', 'b.txt', 'c.txt'].every((f) => c.exists(f)) && c.runs.some((r) => /^touch\s+\S+\s+\S+\s+\S+/.test(r.line.trim())),
            [['Bir komut birden çok argüman alabilir.', 'A command can take many arguments.'], ['`touch a.txt b.txt c.txt`', '`touch a.txt b.txt c.txt`']],
            'touch a.txt b.txt c.txt',
          ),
          ex('Dosya adında boşluk kullanma. Boşluk komutun parçalarını ayırır. Boşluk yerine `-` veya `_` kullan: `ders-notlari.txt`', 'Do not use spaces in file names. Spaces separate the parts of a command. Use `-` or `_` instead: `lesson-notes.txt`'),
          quiz(
            "`touch` var olan bir dosyaya ne yapar?",
            "What does `touch` do to a file that exists?",
            [["İçeriğini siler", "It deletes its content"], ["Hata verir", "It gives an error"], ["Yalnız tarihini günceller", "It only updates its date"]],
            2,
            "`touch` dosya yoksa boş bir dosya oluşturur. Dosya varsa içeriğine dokunmaz, yalnız tarihini günceller.",
            "`touch` creates an empty file if there is none. If the file exists, it keeps the content and updates the date.",
          ),
        ],
      },
      {
        id: 'm2.l3',
        title: t('Kopyalamak: cp', 'Copying: cp'),
        setup: (fs, home) => files(fs, home, { 'rapor.txt': 'Satış raporu\nOcak: 120\nŞubat: 135\n', 'fotograflar/tatil.jpg': 'jpg', 'fotograflar/deniz.jpg': 'jpg' }),
        steps: [
          ty('cp rapor.txt rapor-yedek.txt', '`cp` (copy: kopyala) bir dosyayı kopyalar. Önce **kaynak**, sonra **hedef** yazılır.', '`cp` (copy) copies a file. First the **source**, then the **target**.'),
          ty('ls', 'İki dosya var.', 'There are two files now.'),
          task('`rapor.txt` dosyasını `Documents` klasörüne kopyala.', 'Copy `rapor.txt` into the `Documents` folder.', (c) => c.exists('Documents/rapor.txt'), [['Hedef bir klasör olabilir.', 'The target can be a folder.'], ['`cp rapor.txt Documents`', '`cp rapor.txt Documents`']], 'cp rapor.txt Documents'),
          ty('cp fotograflar yedek', 'Şimdi bir klasörü kopyalamayı dene.', 'Now try to copy a folder.'),
          ex('Hata verdi: {{`cp: -r not specified; omitting directory \'fotograflar\'`|`cp: fotograflar is a directory (not copied).`}}\n\n`cp` klasörleri sadece `-r` (recursive: içindekilerle birlikte) seçeneğiyle kopyalar.', 'It failed: {{`cp: -r not specified; omitting directory \'fotograflar\'`|`cp: fotograflar is a directory (not copied).`}}\n\n`cp` copies folders only with the `-r` (recursive) option.'),
          task('`fotograflar` klasörünü içindekilerle `yedek` adıyla kopyala.', 'Copy the `fotograflar` folder with its content as `yedek`.', (c) => c.exists('yedek/tatil.jpg'), [['`-r` seçeneğini ekle.', 'Add the `-r` option.']], 'cp -r fotograflar yedek'),
          quiz(
            "Bir klasörü içindekilerle kopyalamak için `cp` hangi seçeneği ister?",
            "Which option does `cp` need to copy a folder with its content?",
            [["`-r`", "`-r`"], ["`-i`", "`-i`"], ["`-p`", "`-p`"]],
            0,
            "`-r` (recursive) olmadan `cp` klasörü atlar. `-i` üzerine yazmadan önce sorar.",
            "Without `-r` (recursive), `cp` skips the folder. `-i` asks before it overwrites.",
          ),
        ],
      },
      {
        id: 'm2.l4',
        title: t('Taşımak ve ad değiştirmek: mv', 'Moving and renaming: mv'),
        setup: (fs, home) => files(fs, home, { 'eski.txt': 'eski\n', 'resim.png': 'png' }),
        steps: [
          ty('mv eski.txt yeni.txt', '`mv` (move: taşı) dosyayı taşır. Aynı klasörde kullanırsan dosyanın adını değiştirir.', '`mv` (move) moves a file. In the same folder it renames the file.'),
          ty('ls', '`eski.txt` artık yok. Adı `yeni.txt` oldu.', '`eski.txt` is gone. Its name is now `yeni.txt`.'),
          task('`yeni.txt` dosyasını `Documents` klasörüne taşı.', 'Move `yeni.txt` into the `Documents` folder.', (c) => c.exists('Documents/yeni.txt') && !c.exists('yeni.txt'), [['Hedef olarak klasörü yaz.', 'Write the folder as the target.']], 'mv yeni.txt Documents'),
          task('`resim.png` dosyasını `Pictures` klasörüne `kapak.png` adıyla taşı.', 'Move `resim.png` into `Pictures` with the name `kapak.png`.', (c) => c.exists('Pictures/kapak.png'), [['Hedef yolu tam yaz: `Pictures/kapak.png`', 'Write the full target path: `Pictures/kapak.png`']], 'mv resim.png Pictures/kapak.png'),
          ex('`cp` ve `mv` aynı adda bir dosya varsa onu **sorusuz** siler ve üzerine yazar. Sormasını istersen `-i` (interactive) seçeneğini kullan.', '`cp` and `mv` overwrite a file with the same name **without asking**. Use the `-i` (interactive) option to get a question first.'),
          quiz(
            "Aynı klasörde `mv eski.txt yeni.txt` ne yapar?",
            "In the same folder, what does `mv eski.txt yeni.txt` do?",
            [["Dosyayı kopyalar", "It copies the file"], ["Dosyanın adını değiştirir", "It renames the file"], ["İki dosyayı birleştirir", "It joins the two files"]],
            1,
            "Aynı klasörde taşımak ad değiştirmektir. `yeni.txt` varsa `mv` sormadan üzerine yazar; sorması için `-i` ekle.",
            "A move in the same folder is a rename. If `yeni.txt` exists, `mv` overwrites it without a question; add `-i` to get one.",
          ),
        ],
      },
      {
        id: 'm2.l5',
        title: t('Silmek: rm ve rmdir', 'Deleting: rm and rmdir'),
        setup: (fs, home) => files(fs, home, { 'cop.txt': 'x\n', 'bos/': '', 'eski-proje/main.c': 'int main(){}\n', 'eski-proje/notes.txt': 'n\n' }),
        steps: [
          ex('**Dikkat:** Terminalde silinen dosya çöp kutusuna gitmez. Geri gelmez. Silmeden önce `ls` ile kontrol et.', '**Warning:** A file deleted in the terminal does not go to the trash. It does not come back. Check with `ls` before you delete.'),
          ty('rm cop.txt', '`rm` (remove: kaldır) dosyayı siler.', '`rm` (remove) deletes a file.'),
          task('Boş `bos` klasörünü `rmdir` ile sil.', 'Delete the empty folder `bos` with `rmdir`.', (c) => !c.exists('bos'), [['`rmdir` sadece boş klasörleri siler.', '`rmdir` deletes only empty folders.']], 'rmdir bos'),
          ty('rmdir eski-proje', 'Dolu bir klasörde `rmdir` dene.', 'Try `rmdir` on a folder that is not empty.'),
          ex('`Directory not empty`: klasör boş değil. Dolu klasörü silmek için `rm -r` kullanılır. `-r` içindeki her şeyi de siler.', '`Directory not empty`: the folder is not empty. Use `rm -r` to delete a full folder. `-r` also deletes everything inside.'),
          task('`eski-proje` klasörünü içindekilerle sil.', 'Delete the `eski-proje` folder with its content.', (c) => !c.exists('eski-proje'), [['`rm -r eski-proje`', '`rm -r eski-proje`']], 'rm -r eski-proje'),
          quiz('`rm` ile silinen dosya nereye gider?', 'Where does a file deleted with `rm` go?', [['Hiçbir yere. Kalıcı olarak silinir.', 'Nowhere. It is deleted permanently.'], ['Çöp kutusuna', 'To the trash'], ['`/tmp` klasörüne', 'To the `/tmp` folder']], 0, '`rm` dosyayı kalıcı olarak siler. Bu yüzden önce `ls` ile kontrol et veya `rm -i` kullan.', '`rm` deletes permanently. So check with `ls` first, or use `rm -i`.'),
        ],
      },
    ],
  },
  // ------------------------------------------------------------ 3
  {
    id: 'm3',
    title: t('Dosya okuma ve düzenleme', 'Reading and editing files'),
    lessons: [
      {
        id: 'm3.l1',
        title: t('cat, echo ve dosyaya yazmak', 'cat, echo and writing to files'),
        setup: (fs, home) => files(fs, home, { 'siir.txt': 'Dönence\nDönence, dönence\nSevgi ile dönence\n' }),
        steps: [
          ty('cat siir.txt', '`cat` dosyanın içeriğini ekrana yazar.', '`cat` prints the content of a file.'),
          ty('echo "ilk satir" > liste.txt', '`>` işareti komutun çıktısını ekrana değil, bir **dosyaya** yazar. Dosya yoksa oluşturulur.', 'The `>` sign writes the output of a command into a **file** instead of the screen. If the file does not exist, it is created.'),
          ty('cat liste.txt', 'Dosyanın içine bak.', 'Look inside the file.'),
          ex('**Dikkat:** `>` dosyanın eski içeriğini siler. Dosyanın **sonuna eklemek** için `>>` kullan.', '**Warning:** `>` deletes the old content of the file. To **add to the end**, use `>>`.'),
          task(
            '`liste.txt` dosyasının sonuna `ikinci satir` yazısını ekle.',
            'Add the text `ikinci satir` to the end of `liste.txt`.',
            (c) => /ilk satir\n.*ikinci satir/.test(c.read('liste.txt') ?? ''),
            [['`echo` ve `>>` kullan.', 'Use `echo` and `>>`.'], ['`echo "ikinci satir" >> liste.txt`', '`echo "ikinci satir" >> liste.txt`']],
            'echo "ikinci satir" >> liste.txt',
          ),
          ty('cat liste.txt', 'Şimdi iki satır var.', 'Now there are two lines.'),
          quiz(
            "`echo \"x\" > liste.txt` dosyada metin varken ne yapar?",
            "What does `echo \"x\" > liste.txt` do when the file has text?",
            [["Eski içeriği siler ve `x` yazar", "It deletes the old content and writes `x`"], ["`x` satırını sona ekler", "It adds the line `x` to the end"], ["Hata verir", "It gives an error"]],
            0,
            "`>` eski içeriği siler. Sona eklemek için `>>` kullan.",
            "`>` deletes the old content. To add to the end, use `>>`.",
          ),
        ],
      },
      {
        id: 'm3.l2',
        title: t('head, tail ve wc', 'head, tail and wc'),
        setup: (fs, home) => files(fs, home, { 'sehirler.txt': CITIES.join('\n') + '\n' }),
        steps: [
          ex('`sehirler.txt` dosyasında Türkiye\'nin illeri var. Uzun dosyanın tamamını görmek yerine bir parçasını görebilirsin.', '`sehirler.txt` holds the provinces of Türkiye. Instead of the whole long file, you can show a part of it.'),
          ty('head sehirler.txt', '`head` (baş) ilk 10 satırı gösterir.', '`head` shows the first 10 lines.'),
          ty('tail -n 3 sehirler.txt', '`tail` (kuyruk) son satırları gösterir. `-n 3` son 3 satır demek.', '`tail` shows the last lines. `-n 3` means the last 3 lines.'),
          task(
            'Dosyada kaç satır var? `wc -l` (word count, lines: satır say) ile say.',
            'How many lines are in the file? Count them with `wc -l` (word count, lines).',
            (c) => /^wc -l/.test(line(c)) && /81/.test(c.last?.out ?? ''),
            [['`wc -l sehirler.txt`', '`wc -l sehirler.txt`']],
            'wc -l sehirler.txt',
          ),
          ex('Çıktı `81 sehirler.txt`. Türkiye\'de 81 il var. `wc` seçeneksiz kullanılırsa satır, kelime ve bayt sayısını birlikte yazar.', 'The output is `81 sehirler.txt`. Türkiye has 81 provinces. Without options, `wc` prints lines, words and bytes.'),
          quiz(
            "`tail -n 3 sehirler.txt` ne gösterir?",
            "What does `tail -n 3 sehirler.txt` show?",
            [["İlk 3 satırı", "The first 3 lines"], ["3. satırı", "Line 3"], ["Son 3 satırı", "The last 3 lines"]],
            2,
            "`tail` dosyanın sonunu, `head` başını gösterir. `-n` satır sayısını verir.",
            "`tail` shows the end of a file, `head` the start. `-n` gives the number of lines.",
          ),
        ],
      },
      {
        id: 'm3.l3',
        title: t('less ile uzun dosya okumak', 'Reading long files with less'),
        setup: (fs, home) => files(fs, home, { 'sehirler.txt': CITIES.join('\n') + '\n' }),
        steps: [
          ex('`less` uzun bir dosyayı sayfa sayfa gösterir. `less` açıkken terminal komut almaz; tuşlar sayfayı kontrol eder.\n\n- **Boşluk**: sonraki sayfa\n- **b**: önceki sayfa\n- **↑ ↓**: satır satır\n- **/kelime**: arama\n- **q**: çıkış', '`less` shows a long file one page at a time. While `less` is open, keys control the page instead of the prompt.\n\n- **Space**: next page\n- **b**: previous page\n- **↑ ↓**: line by line\n- **/word**: search\n- **q**: quit'),
          ty('less sehirler.txt', 'Dosyayı `less` ile aç.', 'Open the file with `less`.'),
          key('pager-next', 'Space', 'Sonraki sayfaya geçmek için **Boşluk** tuşuna bas.', 'Press **Space** to go to the next page.'),
          key('pager-quit', 'q', '`less` programından çıkmak için **q** tuşuna bas.', 'Press **q** to leave `less`.'),
          ex('Bu tuşları iyi öğren. `man` (kılavuz) sayfaları da aynı tuşlarla çalışır. Takılırsan **q** tuşuna bas.', 'Learn these keys well. `man` pages use the same keys. If you get stuck, press **q**.'),
          quiz(
            "`less` içinden hangi tuşla çıkarsın?",
            "Which key leaves `less`?",
            [["Ctrl+C", "Ctrl+C"], ["q", "q"], ["Esc", "Esc"]],
            1,
            "**q** `less` ve `man` sayfalarından çıkar. **Boşluk** sonraki sayfaya geçer.",
            "**q** leaves `less` and `man` pages. **Space** goes to the next page.",
          ),
        ],
      },
      {
        id: 'm3.l4',
        title: t('nano ile dosya düzenlemek', 'Editing files with nano'),
        steps: [
          ex('`nano` terminalde çalışan basit bir metin düzenleyicisidir. {{|macOS\'ta `nano` komutu `pico` düzenleyicisini açar. Tuşlar aynıdır. }}\n\nAlttaki satırlar kısayolları gösterir. `^` işareti **Ctrl** tuşu demektir. Örnek: `^X` = Ctrl+X.', '`nano` is a simple text editor in the terminal. {{|On macOS the `nano` command opens the `pico` editor. The keys are the same. }}\n\nThe bottom lines show the shortcuts. `^` means the **Ctrl** key. Example: `^X` = Ctrl+X.'),
          ty('nano alisveris.txt', 'Yeni bir dosyayı `nano` ile aç.', 'Open a new file with `nano`.', ['nano shopping.txt']),
          key('editor-save', 'Ctrl+O, Enter', 'Birkaç satır yaz (örnek: ekmek, süt). Sonra kaydetmek için **Ctrl+O** tuşuna bas. Dosya adını onaylamak için **Enter** tuşuna bas.', 'Type a few lines (for example: bread, milk). Then press **Ctrl+O** to save. Press **Enter** to confirm the file name.'),
          key('editor-exit', 'Ctrl+X', 'Düzenleyiciden çıkmak için **Ctrl+X** tuşuna bas.', 'Press **Ctrl+X** to leave the editor.'),
          task('Dosyanın içini `cat` ile göster.', 'Show the file with `cat`.', (c) => /^cat /.test(line(c)) && ok(c) && !!c.last?.out.trim(), [['`cat alisveris.txt`', '`cat alisveris.txt`']], 'cat alisveris.txt'),
          ex('Kaydetmeden **Ctrl+X** basarsan `nano` sorar: "Save modified buffer?" **Y** kaydeder, **N** kaydetmeden çıkar.', 'If you press **Ctrl+X** without saving, `nano` asks: "Save modified buffer?" **Y** saves, **N** quits without saving.'),
          quiz(
            "`nano` içinde dosyayı hangi tuş kaydeder?",
            "In `nano`, which key saves the file?",
            [["Ctrl+O", "Ctrl+O"], ["Ctrl+X", "Ctrl+X"], ["Ctrl+S", "Ctrl+S"]],
            0,
            "**Ctrl+O** kaydeder (write Out), **Ctrl+X** çıkar. Kaydetmeden çıkarken `nano` sorar.",
            "**Ctrl+O** saves (write Out), **Ctrl+X** quits. If you quit without saving, `nano` asks.",
          ),
        ],
      },
      {
        id: 'm3.c1',
        title: t('Uygulama: dağınık indirilenler klasörü', 'Practice: a messy downloads folder'),
        challenge: true,
        setup: (fs, home) => files(fs, home, { 'indirilenler/tatil.jpg': 'jpg', 'indirilenler/deniz.jpg': 'jpg', 'indirilenler/fatura.pdf': 'pdf', 'indirilenler/ozgecmis.pdf': 'pdf', 'indirilenler/kurulum.tmp': 'tmp', 'indirilenler/notlar.txt': 'Toplantı: Cuma 10:00\nKonu: bütçe\n' }),
        steps: [
          ex(
            'Bu bir **uygulama** dersi. Yeni komut yok. Önceki derslerdeki komutlarla gerçek bir işi kendin yaparsın.\n\nKomutları sen seçersin. Doğru olan, sonuçtur: hangi yoldan gidersen git, sonuç doğruysa görev tamamlanır. İpucu düğmesi 3 denemeden sonra açılır. Önce kendin dene: hatırlamaya çalışmak, öğrendiğini kalıcı yapar.',
            'This is a **practice** lesson. There is no new command. You do a real job yourself with the commands of the earlier lessons.\n\nYou choose the commands. The result is what counts: if the result is correct, the task is complete, whatever way you use. The hint button opens after 3 tries. Try first yourself: the effort to remember makes what you learned stay.',
          ),
          ty('ls indirilenler', 'Önce bak: `indirilenler` klasöründe resimler, belgeler ve gereksiz bir dosya karışık duruyor.', 'Look first: in the `indirilenler` folder, pictures, documents and a file you do not need are mixed.'),
          task(
            '`indirilenler` klasörünün içinde iki klasör oluştur: `resimler` ve `belgeler`.',
            'In the `indirilenler` folder, create two folders: `resimler` and `belgeler`.',
            (c) => c.isDir('indirilenler/resimler') && c.isDir('indirilenler/belgeler'),
            [['Önce `cd indirilenler` ile klasöre gir.', 'First go into the folder with `cd indirilenler`.'], ['`mkdir` bir komutta birden çok ad alır.', '`mkdir` takes many names in one command.']],
            'cd ~/indirilenler\nmkdir resimler belgeler',
          ),
          task(
            'İki `.jpg` dosyasını `resimler` klasörüne taşı.',
            'Move the two `.jpg` files into the `resimler` folder.',
            (c) => c.exists('indirilenler/resimler/tatil.jpg') && c.exists('indirilenler/resimler/deniz.jpg') && !c.exists('indirilenler/tatil.jpg') && !c.exists('indirilenler/deniz.jpg'),
            [['Taşımak için `mv` kullan. Son argüman hedef klasördür.', 'Use `mv` to move. The last argument is the target folder.'], ['`mv tatil.jpg deniz.jpg resimler`', '`mv tatil.jpg deniz.jpg resimler`']],
            'cd ~/indirilenler\nmv tatil.jpg deniz.jpg resimler',
          ),
          task(
            'İki `.pdf` dosyasını `belgeler` klasörüne taşı.',
            'Move the two `.pdf` files into the `belgeler` folder.',
            (c) => c.exists('indirilenler/belgeler/fatura.pdf') && c.exists('indirilenler/belgeler/ozgecmis.pdf') && !c.exists('indirilenler/fatura.pdf') && !c.exists('indirilenler/ozgecmis.pdf'),
            [['Bir önceki görevle aynı yol.', 'The same way as the task before.'], ['`mv fatura.pdf ozgecmis.pdf belgeler`', '`mv fatura.pdf ozgecmis.pdf belgeler`']],
            'cd ~/indirilenler\nmv fatura.pdf ozgecmis.pdf belgeler',
          ),
          task(
            'Gereksiz `kurulum.tmp` dosyasını sil. Başka bir şeyi silme.',
            'Remove the file `kurulum.tmp` that you do not need. Do not remove anything else.',
            (c) => !c.exists('indirilenler/kurulum.tmp') && c.exists('indirilenler/notlar.txt') && c.isDir('indirilenler/resimler') && c.isDir('indirilenler/belgeler'),
            [['Silmek için `rm` kullan. Geri alma yoktur: adı dikkatli yaz.', 'Use `rm` to remove. There is no undo: write the name carefully.'], ['`rm kurulum.tmp`', '`rm kurulum.tmp`']],
            'cd ~/indirilenler\nrm kurulum.tmp',
          ),
          task(
            '`notlar.txt` dosyasının bir kopyasını ev klasörüne `toplanti.txt` adıyla koy. Asıl dosya yerinde kalsın.',
            'Put a copy of `notlar.txt` into the home folder with the name `toplanti.txt`. The original file stays where it is.',
            (c) => c.read('toplanti.txt') === 'Toplantı: Cuma 10:00\nKonu: bütçe\n' && c.exists('indirilenler/notlar.txt'),
            [['Kopyalamak için `cp`. Ev klasörünün kısa adı `~`.', 'Use `cp` to copy. The short name of the home folder is `~`.'], ['`cp notlar.txt ~/toplanti.txt`', '`cp notlar.txt ~/toplanti.txt`']],
            'cd ~/indirilenler\ncp notlar.txt ~/toplanti.txt',
          ),
          ty('ls -R ~/indirilenler', 'Sonuca bak: her dosya kendi klasöründe.', 'Look at the result: each file is in its own folder.'),
          quiz(
            '`mv tatil.jpg deniz.jpg resimler` komutunda `resimler` nedir?',
            'In `mv tatil.jpg deniz.jpg resimler`, what is `resimler`?',
            [['Dosyaların gideceği hedef klasör', 'The target folder that the files go to'], ['Yeni bir dosya adı', 'A new file name'], ['Silinecek klasör', 'A folder to remove']],
            0,
            '`mv` ve `cp` komutlarında son argüman hedeftir. Birden çok dosya verirsen hedef bir klasör olmalı.',
            'In `mv` and `cp`, the last argument is the target. If you give many files, the target must be a folder.',
          ),
        ],
      },
    ],
  },
  // ------------------------------------------------------------ 4
  {
    id: 'm4',
    title: t('Klavye ustalığı', 'Keyboard skills'),
    lessons: [
      {
        id: 'm4.l1',
        title: t('Tab ile otomatik tamamlama', 'Auto-completion with Tab'),
        setup: (fs, home) => files(fs, home, { 'cok-uzun-bir-dosya-adi.txt': 'Tab tuşu zaman kazandırır.\n' }),
        steps: [
          ex('**Tab** tuşu en önemli kısayoldur. Bir komutun veya dosyanın adının başını yazarsın. Tab tuşuna basarsın. Terminal adın geri kalanını yazar.\n\nBu hem zaman kazandırır hem de yazım hatasını önler.', '**Tab** is the most important shortcut. Type the start of a command or file name. Press Tab. The terminal completes the rest.\n\nThis saves time and prevents typing mistakes.'),
          task(
            '`cat cok` yaz. Enter tuşuna basma. **Tab** tuşuna bas. Ad tamamlanınca Enter tuşuna bas.',
            'Type `cat cok`. Do not press Enter. Press **Tab**. When the name is complete, press Enter.',
            (c) => line(c) === 'cat cok-uzun-bir-dosya-adi.txt' && c.keys.includes('tab'),
            [['Önce `cat cok` yaz, sonra Tab.', 'Type `cat cok` first, then Tab.']],
            'cat cok-uzun-bir-dosya-adi.txt',
          ),
          ex('Birden çok eşleşme varsa {{bash tek Tab tuşunda bir şey yazmaz. **İki kez** Tab tuşuna basınca seçenekleri listeler.|zsh ilk Tab tuşunda seçenekleri listeler. Tab tuşuna tekrar basınca seçenekler arasında gezinir.}}', 'If there are several matches, {{bash does nothing on one Tab. Press Tab **twice** to see the list.|zsh lists the choices on the first Tab. Press Tab again to move through the choices.}}'),
          key('tab', 'Tab', '`cd D` yaz ve Tab tuşuna {{iki kez|bir kez}} bas. `D` ile başlayan klasörleri gör. Sonra satırı **Ctrl+U** ile sil.', 'Type `cd D` and press Tab {{twice|once}}. See the folders that start with `D`. Then clear the line with **Ctrl+U**.'),
          ex('Tab tuşu komut adlarını da tamamlar. Örnek: `whoa` + Tab → `whoami`.', 'Tab also completes command names. Example: `whoa` + Tab → `whoami`.'),
          quiz(
            "**Tab** tuşu ne yapar?",
            "What does the **Tab** key do?",
            [["Komutu çalıştırır", "It runs the command"], ["Komut veya dosya adının kalanını tamamlar", "It completes the rest of a command or file name"], ["Satırı siler", "It deletes the line"]],
            1,
            "Tab yazım hatasını önler ve zaman kazandırır. Birden çok eşleşme varsa seçenekleri gösterir.",
            "Tab prevents typing mistakes and saves time. With several matches, it shows the choices.",
          ),
        ],
      },
      {
        id: 'm4.l2',
        title: t('Komut geçmişi', 'Command history'),
        steps: [
          ty('echo bir', 'Önce birkaç komut çalıştır.', 'First, run a few commands.', ['echo one']),
          ty('echo iki', 'Bir tane daha.', 'One more.', ['echo two']),
          key('up', '↑', '**Yukarı ok** tuşuna bas. Önceki komut tekrar yazılır. Çalıştırmak için Enter tuşuna basabilirsin.', 'Press the **Up arrow**. The previous command appears again. You can press Enter to run it.'),
          ty('history', '`history` bütün geçmişi numaralarla gösterir.', '`history` shows the whole history with numbers.'),
          key('ctrl-r', 'Ctrl+R', '**Ctrl+R** geçmişte arar. Ctrl+R tuşuna bas, sonra `bir` yaz. Bulunan komutu çalıştırmak için Enter tuşuna bas.', '**Ctrl+R** searches the history. Press Ctrl+R, then type `bir`. Press Enter to run the found command.'),
          ex('Özet:\n- **↑ / ↓**: önceki ve sonraki komut\n- `history`: geçmiş listesi\n- **Ctrl+R**: geçmişte arama\n- `!!`: son komutu tekrar çalıştırır', 'Summary:\n- **↑ / ↓**: previous and next command\n- `history`: the history list\n- **Ctrl+R**: search the history\n- `!!`: runs the last command again'),
          quiz(
            "**Ctrl+R** ne yapar?",
            "What does **Ctrl+R** do?",
            [["Ekranı yeniler", "It refreshes the screen"], ["Son komutu yeniden çalıştırır", "It runs the last command again"], ["Komut geçmişinde arar", "It searches the command history"]],
            2,
            "Ctrl+R geçmişte arar. Son komutu `!!` yeniden çalıştırır.",
            "Ctrl+R searches the history. `!!` runs the last command again.",
          ),
        ],
      },
      {
        id: 'm4.l3',
        title: t('Durdurmak ve satır düzenlemek', 'Stopping commands and editing the line'),
        steps: [
          ty('ping example.com', '`ping` bir bilgisayarın cevap verip vermediğini kontrol eder. Bu komut kendiliğinden durmaz.', '`ping` checks if a computer answers. This command does not stop by itself.'),
          key('ctrl-c', 'Ctrl+C', 'Çalışan komutu durdurmak için **Ctrl+C** tuşuna bas.', 'Press **Ctrl+C** to stop the running command.'),
          ex('**Ctrl+C** çalışan komutu durdurur. Terminalde Ctrl+C **kopyalamaz**. {{Kopyalamak için Ctrl+Shift+C kullanılır.|Kopyalamak için Cmd+C kullanılır.}}', '**Ctrl+C** stops the running command. In a terminal, Ctrl+C does **not** copy. {{Copy with Ctrl+Shift+C.|Copy with Cmd+C.}}'),
          ty('cat', 'Argümansız `cat` klavyeden okur ve takılmış gibi görünür. Birkaç kelime yaz ve Enter tuşuna bas. `cat` yazdığını tekrar eder.', '`cat` without arguments reads from the keyboard and looks stuck. Type some words and press Enter. `cat` repeats them.'),
          key(['ctrl-d', 'ctrl-c'], 'Ctrl+D', 'Girişi bitirmek için **Ctrl+D** tuşuna bas. Ctrl+D "giriş bitti" demektir.', 'Press **Ctrl+D** to end the input. Ctrl+D means "end of input".'),
          key('ctrl-l', 'Ctrl+L', '**Ctrl+L** ekranı temizler. `clear` ile aynıdır.', '**Ctrl+L** cleans the screen. It is the same as `clear`.'),
          ex('Satır düzenleme kısayolları:\n- **Ctrl+A**: satırın başına git\n- **Ctrl+E**: satırın sonuna git\n- **Ctrl+U**: imlecin solunu sil\n- **Ctrl+K**: imlecin sağını sil\n- **Ctrl+W**: önceki kelimeyi sil\n- **Alt+B / Alt+F**: kelime kelime git', 'Line editing shortcuts:\n- **Ctrl+A**: go to the start of the line\n- **Ctrl+E**: go to the end of the line\n- **Ctrl+U**: delete left of the cursor\n- **Ctrl+K**: delete right of the cursor\n- **Ctrl+W**: delete the previous word\n- **Alt+B / Alt+F**: move word by word'),
          key('ctrl-a', 'Ctrl+A', 'Bir şey yaz (Enter tuşuna basma). **Ctrl+A** ile satırın başına git. Sonra **Ctrl+U** ile satırı temizle.', 'Type something (do not press Enter). Press **Ctrl+A** to go to the start of the line. Then clear it with **Ctrl+U**.'),
          quiz(
            "Terminalde **Ctrl+C** ne yapar?",
            "What does **Ctrl+C** do in a terminal?",
            [["Çalışan komutu durdurur", "It stops the running command"], ["Seçili metni kopyalar", "It copies the selected text"], ["Girişi bitirir", "It ends the input"]],
            0,
            "Terminalde Ctrl+C kopyalamaz; çalışan komutu durdurur. Girişi **Ctrl+D** bitirir.",
            "In a terminal, Ctrl+C does not copy; it stops the running command. **Ctrl+D** ends the input.",
          ),
        ],
      },
      {
        id: 'm4.l4',
        title: t('Kopyalama, yapıştırma ve fare', 'Copy, paste and the mouse'),
        steps: [
          ex(
            '{{Linux terminalinde:\n- **Kopyala**: yazıyı fareyle seç, **Ctrl+Shift+C**\n- **Yapıştır**: **Ctrl+Shift+V**\n- **Sağ tık**: Kopyala ve Yapıştır menüsünü açar\n- **Orta tık** (tekerleğe basmak): fareyle seçtiğin son yazıyı yapıştırır|macOS Terminal\'de:\n- **Kopyala**: yazıyı seç, **Cmd+C**\n- **Yapıştır**: **Cmd+V**\n- **Sağ tık** (veya iki parmakla tıklama): Kopyala ve Yapıştır menüsünü açar\n- **Cmd+K**: ekranı ve geçmişi temizler}}',
            '{{In a Linux terminal:\n- **Copy**: select text with the mouse, **Ctrl+Shift+C**\n- **Paste**: **Ctrl+Shift+V**\n- **Right click**: opens the Copy and Paste menu\n- **Middle click** (press the wheel): pastes the last text you selected with the mouse|In macOS Terminal:\n- **Copy**: select text, **Cmd+C**\n- **Paste**: **Cmd+V**\n- **Right click** (or two-finger click): opens the Copy and Paste menu\n- **Cmd+K**: clears the screen and the scrollback}}',
          ),
          ty('echo kopyalanacak-metin', 'Bu komutu çalıştır.', 'Run this command.', ['echo text-to-copy']),
          key('copy', '{{Ctrl+Shift+C|Cmd+C}}', 'Çıktıdaki `kopyalanacak-metin` yazısını fareyle seç. Sonra {{**Ctrl+Shift+C**|**Cmd+C**}} tuşlarına bas veya sağ tıklayıp **Kopyala** seç.', 'Select the output text with the mouse. Then press {{**Ctrl+Shift+C**|**Cmd+C**}}, or right click and choose **Copy**.'),
          key('paste', '{{Ctrl+Shift+V|Cmd+V}}', '`echo ` yaz ve {{**Ctrl+Shift+V**|**Cmd+V**}} ile yapıştır. Sonra Enter tuşuna bas.', 'Type `echo ` and paste with {{**Ctrl+Shift+V**|**Cmd+V**}}. Then press Enter.'),
          ex('Windows Terminal\'de sağ tık farklı çalışır: seçili yazı varsa kopyalar, yoksa yapıştırır. Bu davranışı Windows yolunda öğreneceksin.', 'Right click works differently in Windows Terminal: it copies the selection, or pastes when nothing is selected. You will learn this in the Windows path.'),
          quiz(
            "{{Linux terminalinde|macOS Terminal'de}} yapıştırma tuşu hangisidir?",
            "{{In a Linux terminal|In macOS Terminal}}, which key pastes?",
            [["Ctrl+V", "Ctrl+V"], ["{{Ctrl+Shift+V|Cmd+V}}", "{{Ctrl+Shift+V|Cmd+V}}"], ["Ctrl+P", "Ctrl+P"]],
            1,
            "{{Linux terminalinde Ctrl+V başka bir iş yapar. Kopyala Ctrl+Shift+C, yapıştır Ctrl+Shift+V.|macOS'te Cmd tuşu kopyalar ve yapıştırır; Ctrl tuşları terminalde kalır.}}",
            "{{In a Linux terminal, Ctrl+V does another job. Copy is Ctrl+Shift+C, paste is Ctrl+Shift+V.|On macOS, the Cmd key copies and pastes; the Ctrl keys stay in the terminal.}}",
          ),
        ],
      },
    ],
  },
  // ------------------------------------------------------------ 5
  {
    id: 'm5',
    title: t('Yardım almak', 'Getting help'),
    lessons: [
      {
        id: 'm5.l1',
        title: t('man, --help, type ve which', 'man, --help, type and which'),
        steps: [
          ex('Bir komutu unuttuğunda terminal sana yardım eder. Her komutun bir **kılavuz sayfası** (manual page) vardır.', 'When you forget a command, the terminal helps you. Every command has a **manual page**.'),
          ty('man ls', '`man` (manual: kılavuz) bir komutun kılavuzunu açar. `less` tuşları burada da çalışır.', '`man` (manual) opens the manual of a command. The `less` keys work here too.'),
          key('pager-quit', 'q', 'Kılavuzu oku. Çıkmak için **q** tuşuna bas.', 'Read the manual. Press **q** to quit.'),
          ty('{{ls --help|man -k list}}', '{{Çoğu Linux komutu `--help` seçeneğiyle kısa bir yardım yazar.|`man -k KELİME` kısa açıklamalarda arama yapar.}}', '{{Most Linux commands print a short help with `--help`.|`man -k WORD` searches the short descriptions.}}'),
          ty('type cd', '`type` bir adın ne olduğunu söyler. `cd` kabuğun kendi komutudur (builtin).', '`type` tells what a name is. `cd` is a command built into the shell (builtin).'),
          ty('which ls', '`which` bir komutun programının yerini gösterir.', '`which` shows where the program of a command is.'),
          ty('{{help cd|man cd}}', '{{Kabuğun kendi komutları için `help` kullanılır.|macOS\'ta kabuk komutlarının kılavuzu da `man` ile açılır. Çıkmak için q.}}', '{{For commands built into the shell, use `help`.|On macOS, shell commands also have manual pages. Press q to quit.}}'),
          quiz(
            "Bir komutun programının nerede olduğunu hangi komut gösterir?",
            "Which command shows where the program of a command is?",
            [["`which`", "`which`"], ["`man`", "`man`"], ["`pwd`", "`pwd`"]],
            0,
            "`which ls` programın yolunu yazar. `man` kılavuzu açar. `type` bir adın ne olduğunu söyler.",
            "`which ls` prints the path of the program. `man` opens the manual. `type` tells what a name is.",
          ),
        ],
      },
    ],
  },
  // ------------------------------------------------------------ 6
  {
    id: 'm6',
    title: t('Arama', 'Searching'),
    lessons: [
      {
        id: 'm6.l1',
        title: t('grep ile metin aramak', 'Searching text with grep'),
        setup: (fs, home) => files(fs, home, { 'server.log': LOG, 'notlar/ders1.txt': 'terminal güzel\n', 'notlar/ders2.txt': 'grep arar\nterminal hızlı\n' }),
        steps: [
          ty('grep ERROR server.log', '`grep` bir dosyada bir kelimeyi arar ve o kelimeyi içeren satırları yazar.', '`grep` searches a word in a file and prints the lines that contain it.'),
          ty('grep -n ERROR server.log', '`-n` satır numarasını da yazar.', '`-n` also prints the line number.'),
          ty('grep -i warn server.log', '`grep` büyük ve küçük harfi ayırır. `-i` (ignore case) bu farkı yok sayar.', '`grep` treats upper and lower case as different. `-i` (ignore case) ignores the difference.'),
          task(
            '`server.log` dosyasında `INFO` içeren kaç satır var? `grep -c` (count: say) kullan.',
            'How many lines of `server.log` contain `INFO`? Use `grep -c` (count).',
            (c) => /^grep (-c INFO|INFO -c)/.test(line(c)) && (c.last?.out.trim() ?? '') === '5',
            [['`grep -c INFO server.log`', '`grep -c INFO server.log`']],
            'grep -c INFO server.log',
          ),
          ty('grep -r terminal notlar', '`-r` (recursive) bir klasördeki bütün dosyalarda arar. Çıktıda dosya adı da görünür.', '`-r` (recursive) searches all files in a folder. The output also shows the file name.'),
          quiz(
            "`grep -i warn server.log` içinde `-i` ne yapar?",
            "In `grep -i warn server.log`, what does `-i` do?",
            [["Satır numaralarını yazar", "It prints line numbers"], ["Büyük-küçük harf farkını yok sayar", "It ignores the difference between upper and lower case"], ["Satırları sayar", "It counts the lines"]],
            1,
            "`-i` harf büyüklüğünü yok sayar, `-n` satır numarası yazar, `-c` sayar.",
            "`-i` ignores letter case, `-n` prints line numbers, `-c` counts.",
          ),
        ],
      },
      {
        id: 'm6.l2',
        title: t('find ile dosya bulmak', 'Finding files with find'),
        setup: (fs, home) => files(fs, home, { 'arsiv/2024/tatil.jpg': 'j', 'arsiv/2024/rapor.txt': 'r', 'arsiv/2025/dugun.jpg': 'j', 'arsiv/2025/fatura.pdf': 'p', 'arsiv/notlar.txt': 'n' }),
        steps: [
          ty('find arsiv', '`find` bir klasörün altındaki her şeyi listeler.', '`find` lists everything under a folder.'),
          ty('find arsiv -name "*.txt"', '`-name` ada göre arar. `*` "herhangi bir yazı" demektir. Deseni tırnak içine yaz.', '`-name` searches by name. `*` means "any text". Put the pattern in quotes.'),
          task('`arsiv` içindeki bütün `.jpg` dosyalarını bul.', 'Find all `.jpg` files in `arsiv`.', (c) => /^find /.test(line(c)) && /tatil\.jpg/.test(c.last?.out ?? '') && /dugun\.jpg/.test(c.last?.out ?? '') && !/rapor/.test(c.last?.out ?? ''), [['`find arsiv -name "*.jpg"`', '`find arsiv -name "*.jpg"`']], 'find arsiv -name "*.jpg"'),
          ty('find arsiv -type d', '`-type d` sadece klasörleri (directory), `-type f` sadece dosyaları (file) bulur.', '`-type d` finds only folders (directories), `-type f` only files.'),
          ex('**locate** dosyaları bir veri tabanında arar; `find` gibi klasörleri gezmez, bu yüzden çok hızlıdır. Veri tabanı günde bir kez güncellenir, yeni dosyaları hemen bulamaz. {{Ubuntu\'da `locate` kurulu gelmez: `sudo apt install plocate`. Simülatörde `locate` yok.|macOS\'ta `locate` vardır ama veri tabanı kapalı gelir. macOS\'ta dosya aramak için Spotlight\'ın komutu `mdfind` kullanılır.}}', '**locate** searches for files in a database; it does not walk through folders like `find`, so it is very fast. The database is updated once a day, so new files are not found at once. {{On Ubuntu, `locate` is not installed: `sudo apt install plocate`. The simulator has no `locate`.|On macOS, `locate` exists but its database is off. To search for files on macOS, use `mdfind`, the command of Spotlight.}}'),
          quiz(
            "`find arsiv -type d` ne bulur?",
            "What does `find arsiv -type d` find?",
            [["Yalnız dosyaları", "Only files"], ["Silinen dosyaları", "Deleted files"], ["Yalnız klasörleri", "Only folders"]],
            2,
            "`-type d` klasör (directory), `-type f` dosya (file) bulur.",
            "`-type d` finds folders (directories), `-type f` files.",
          ),
        ],
      },
    ],
  },
  // ------------------------------------------------------------ 7
  {
    id: 'm7',
    title: t('Yönlendirme ve boru', 'Redirection and pipes'),
    lessons: [
      {
        id: 'm7.l1',
        title: t('Çıktıyı ve hataları yönlendirmek', 'Redirecting output and errors'),
        setup: (fs, home) => files(fs, home, { 'isimler.txt': NAMES }),
        steps: [
          ex('Her komutun üç akışı vardır:\n- **standart giriş** (stdin, 0): komutun okuduğu veri\n- **standart çıktı** (stdout, 1): normal sonuç\n- **standart hata** (stderr, 2): hata mesajları\n\nYönlendirme işaretleri bu akışları dosyalara bağlar.', 'Every command has three streams:\n- **standard input** (stdin, 0): the data the command reads\n- **standard output** (stdout, 1): the normal result\n- **standard error** (stderr, 2): error messages\n\nRedirection signs connect these streams to files.'),
          ty('ls > dosyalar.txt', '`>` standart çıktıyı dosyaya yazar. Ekranda bir şey görünmez.', '`>` writes standard output to a file. Nothing appears on the screen.'),
          ty('cat dosyalar.txt', 'Çıktı dosyada.', 'The output is in the file.'),
          ty('ls olmayan-klasor 2> hatalar.txt', '`2>` sadece hata mesajlarını dosyaya yazar.', '`2>` writes only the error messages to a file.'),
          ty('cat hatalar.txt', 'Hata mesajı dosyada.', 'The error message is in the file.'),
          ty('sort < isimler.txt', '`<` bir dosyayı komutun girişi yapar.', '`<` makes a file the input of a command.'),
          quiz(
            "`ls olmayan-klasor 2> hatalar.txt` dosyaya ne yazar?",
            "What does `ls olmayan-klasor 2> hatalar.txt` write to the file?",
            [["Hata iletisini", "The error message"], ["Klasör listesini", "The folder list"], ["Hiçbir şey; komut çalışmaz", "Nothing; the command does not run"]],
            0,
            "`2>` yalnız hata çıktısını (stderr, 2) yönlendirir. `>` normal çıktıyı (stdout, 1) yönlendirir.",
            "`2>` sends only the error output (stderr, 2). `>` sends the normal output (stdout, 1).",
          ),
        ],
      },
      {
        id: 'm7.l2',
        title: t('Boru: komutları birleştirmek', 'Pipes: joining commands'),
        setup: (fs, home) => files(fs, home, { 'isimler.txt': NAMES }),
        steps: [
          ex('**Boru** (pipe) işareti `|` bir komutun çıktısını sonraki komutun girişine verir. Küçük komutları birleştirip güçlü işler yaparsın.', 'The **pipe** sign `|` sends the output of one command into the input of the next. You join small commands to do powerful work.'),
          ty('cat isimler.txt | sort', 'İsimleri sırala.', 'Sort the names.'),
          ty('cat isimler.txt | sort | uniq', '`uniq` art arda gelen tekrarları siler. Bu yüzden önce `sort` kullanılır.', '`uniq` removes repeated lines that are next to each other. That is why `sort` comes first.'),
          ty('sort isimler.txt | uniq -c', '`uniq -c` her ismin kaç kez geçtiğini sayar.', '`uniq -c` counts how often each name appears.'),
          task(
            'Dosyada kaç **farklı** isim var? `sort`, `uniq` ve `wc -l` komutlarını boruyla birleştir.',
            'How many **different** names are in the file? Join `sort`, `uniq` and `wc -l` with pipes.',
            (c) => /\|/.test(line(c)) && /wc -l/.test(line(c)) && (c.last?.out.trim() ?? '') === '6',
            [['Sırala, tekrarları sil, satırları say.', 'Sort, remove repeats, count lines.'], ['`sort isimler.txt | uniq | wc -l`', '`sort isimler.txt | uniq | wc -l`']],
            'sort isimler.txt | uniq | wc -l',
          ),
          quiz(
            "`uniq` komutundan önce neden `sort` kullanılır?",
            "Why does `sort` come before `uniq`?",
            [["`uniq` yalnız sıralı dosyaları açar", "`uniq` opens only sorted files"], ["`uniq` yalnız yan yana duran tekrarları siler", "`uniq` removes only repeated lines that are next to each other"], ["`sort` satırları sayar", "`sort` counts the lines"]],
            1,
            "`sort` aynı satırları yan yana getirir. Sonra `uniq` tekrarları siler.",
            "`sort` puts the same lines next to each other. Then `uniq` removes the repeats.",
          ),
        ],
      },
      {
        id: 'm7.l3',
        title: t('cut, tr ve tee', 'cut, tr and tee'),
        setup: (fs, home) => files(fs, home, { 'notlar.csv': 'ali,90,istanbul\nayse,85,izmir\nmehmet,70,ankara\nzeynep,95,bursa\n' }),
        steps: [
          ty('cat notlar.csv', 'Bu bir CSV dosyası: virgülle ayrılmış değerler.', 'This is a CSV file: comma-separated values.'),
          ty('cut -d, -f1 notlar.csv', '`cut` satırların bir parçasını alır. `-d,` ayırıcı virgül, `-f1` birinci alan demek.', '`cut` takes a part of each line. `-d,` sets the separator to a comma, `-f1` means field 1.'),
          task('Sadece şehirleri (3. alan) göster.', 'Show only the cities (field 3).', (c) => /^cut /.test(line(c)) && /istanbul/.test(c.last?.out ?? '') && !/ali/.test(c.last?.out ?? ''), [['`-f3` kullan.', 'Use `-f3`.']], 'cut -d, -f3 notlar.csv'),
          ty('cut -d, -f1 notlar.csv | tr a-z A-Z', '`tr` (translate) karakterleri değiştirir. Burada küçük harfleri büyük yapar.', '`tr` (translate) changes characters. Here it makes lowercase letters uppercase.'),
          ty('sort -t, -k2 -n notlar.csv | tee sirali.csv', '`tee` çıktıyı hem ekrana hem dosyaya yazar.', '`tee` writes the output to the screen and to a file.'),
          quiz(
            "`tee` ne yapar?",
            "What does `tee` do?",
            [["Çıktıyı hem ekrana hem dosyaya yazar", "It writes the output to the screen and to a file"], ["Karakterleri değiştirir", "It changes characters"], ["Satırın bir bölümünü alır", "It takes a part of each line"]],
            0,
            "Karakterleri `tr`, satırın bir bölümünü `cut` alır.",
            "`tr` changes characters, `cut` takes a part of each line.",
          ),
        ],
      },
    ],
  },
  // ------------------------------------------------------------ 8
  {
    id: 'm8',
    title: t('Joker karakterler ve genişletme', 'Wildcards and expansion'),
    lessons: [
      {
        id: 'm8.l1',
        title: t('Joker karakterler: * ve ?', 'Wildcards: * and ?'),
        setup: (fs, home) => files(fs, home, { 'a.txt': '', 'b.txt': '', 'ab.txt': '', 'resim.png': '', 'gecici1.tmp': '', 'gecici2.tmp': '', 'not.md': '' }),
        steps: [
          ex('Kabuk bazı karakterleri komut çalışmadan önce dosya adlarına çevirir:\n- `*`: herhangi bir yazı (boş da olabilir)\n- `?`: tek bir karakter\n- `[ab]`: köşeli parantezdeki karakterlerden biri', 'The shell turns some characters into file names before the command runs:\n- `*`: any text (also empty)\n- `?`: exactly one character\n- `[ab]`: one of the characters in brackets'),
          ty('ls *.txt', 'Adı `.txt` ile biten bütün dosyalar.', 'All files whose name ends with `.txt`.'),
          ty('ls ?.txt', 'Adı tek harf + `.txt` olan dosyalar.', 'Files whose name is one letter + `.txt`.'),
          ty('echo *', '`echo *` aslında `echo` komutuna bütün dosya adlarını verir. Kabuk `*` işaretini komuttan önce genişletir.', '`echo *` gives `echo` all file names. The shell expands `*` before the command runs.'),
          task('Bütün `.tmp` dosyalarını tek komutla sil.', 'Delete all `.tmp` files with one command.', (c) => !c.exists('gecici1.tmp') && !c.exists('gecici2.tmp') && c.exists('a.txt'), [['`rm *.tmp`', '`rm *.tmp`']], 'rm *.tmp'),
          ex('**Dikkat:** `rm *` bulunduğun klasördeki bütün dosyaları siler. Joker karakterle silmeden önce aynı deseni `ls` ile dene.', '**Warning:** `rm *` deletes every file in the current folder. Before you delete with a wildcard, test the same pattern with `ls`.'),
          quiz(
            "`ls ?.txt` hangi dosyaları gösterir?",
            "Which files does `ls ?.txt` show?",
            [["Bütün `.txt` dosyalarını", "All `.txt` files"], ["Adı `?` olan dosyayı", "The file named `?`"], ["Adı tek karakter + `.txt` olan dosyaları", "Files whose name is one character + `.txt`"]],
            2,
            "`?` tam bir karakter, `*` herhangi bir metin demektir. Kabuk bunları komut çalışmadan önce dosya adlarına çevirir.",
            "`?` means exactly one character, `*` any text. The shell turns them into file names before the command runs.",
          ),
        ],
      },
      {
        id: 'm8.l2',
        title: t('Değişkenler ve genişletmeler', 'Variables and expansions'),
        steps: [
          ty('echo $HOME', '`$` ile başlayan adlar **değişkendir**. `$HOME` ev klasörünün yolunu tutar.', 'Names that start with `$` are **variables**. `$HOME` holds the path of your home folder.'),
          ty('isim=Kaan', 'Kendi değişkenini oluştur. `=` işaretinin iki yanında boşluk **olmamalı**.', 'Create your own variable. There must be **no** spaces around `=`.', ['name=Kaan']),
          ty('echo "Merhaba $isim"', 'Çift tırnak içinde değişkenler genişler.', 'Inside double quotes, variables expand.', ['echo "Hello $name"']),
          ty("echo 'Merhaba $isim'", 'Tek tırnak içinde hiçbir şey genişlemez. Yazı olduğu gibi kalır.', 'Inside single quotes, nothing expands. The text stays as it is.', ["echo 'Hello $name'"]),
          ty('echo {1..5}', 'Süslü parantez **dizi** üretir.', 'Braces create **sequences**.'),
          task('Tek komutla `gun1`, `gun2`, … `gun7` adlı 7 klasör oluştur.', 'Create 7 folders named `gun1` … `gun7` with one command.', (c) => [1, 2, 3, 4, 5, 6, 7].every((i) => c.isDir(`gun${i}`)), [['`mkdir` ve `{1..7}` birleştir.', 'Combine `mkdir` and `{1..7}`.'], ['`mkdir gun{1..7}`', '`mkdir gun{1..7}`']], 'mkdir gun{1..7}'),
          ty('echo $((7 * 6))', '`$(( ))` hesap yapar.', '`$(( ))` does arithmetic.'),
          ty('echo "Bugün $(date +%A)"', '`$( )` içindeki komut çalışır ve çıktısı yerine yazılır.', 'The command inside `$( )` runs, and its output takes its place.', ['echo "Today is $(date +%A)"']),
          quiz(
            "`isim=Kaan` iken `echo 'Merhaba $isim'` ne yazar?",
            "When `isim=Kaan`, what does `echo 'Merhaba $isim'` print?",
            [["`Merhaba Kaan`", "`Merhaba Kaan`"], ["`Merhaba $isim`", "`Merhaba $isim`"], ["`Merhaba`", "`Merhaba`"]],
            1,
            "Tek tırnak içinde hiçbir şey açılmaz. Çift tırnak içinde değişken açılır: `\"Merhaba $isim\"`.",
            "Nothing expands in single quotes. In double quotes the variable expands: `\"Merhaba $isim\"`.",
          ),
        ],
      },
      {
        id: 'm8.c1',
        title: t('Uygulama: kayıt dosyalarında hata ara', 'Practice: find errors in log files'),
        challenge: true,
        setup: (fs, home) => files(fs, home, { 'kayitlar/web.log': LOG_WEB, 'kayitlar/db.log': LOG_DB, 'kayitlar/notlar.txt': 'Pazartesi yedek al.\n' }),
        cwd: 'kayitlar',
        steps: [
          ex(
            'Bu bir **uygulama** dersi. Bir sunucunun kayıt (log) dosyalarında hataları bul. `grep`, yönlendirme (`>`), boru (`|`) ve joker (`*`) kullanırsın.\n\nKomutları sen seçersin. İpucu düğmesi 3 denemeden sonra açılır.',
            'This is a **practice** lesson. Find the errors in the log files of a server. You use `grep`, redirection (`>`), the pipe (`|`) and wildcards (`*`).\n\nYou choose the commands. The hint button opens after 3 tries.',
          ),
          ty('ls', 'Bu klasörde iki kayıt dosyası ve bir not var.', 'This folder has two log files and a note.'),
          task(
            'Bir `arsiv` klasörü oluştur. Sonra **yalnız** `.log` dosyalarını tek bir `cp` komutuyla oraya kopyala.',
            'Create a folder `arsiv`. Then copy **only** the `.log` files into it with one `cp` command.',
            (c) => c.exists('kayitlar/arsiv/web.log') && c.exists('kayitlar/arsiv/db.log') && !c.exists('kayitlar/arsiv/notlar.txt') && c.runs.some((r) => /\*/.test(r.line) && /^\s*cp\b/.test(r.line)),
            [['Joker `*` her adla eşleşir. `*.log`, `.log` ile biten bütün adları seçer.', 'The wildcard `*` matches any name. `*.log` selects all names that end in `.log`.'], ['`mkdir arsiv`, sonra `cp *.log arsiv`', '`mkdir arsiv`, then `cp *.log arsiv`']],
            'cd ~/kayitlar\nmkdir -p arsiv\ncp *.log arsiv',
          ),
          task(
            '`web.log` içinde `ERROR` geçen satırları say. Sayıyı `hata-sayisi.txt` dosyasına yaz.',
            'Count the lines with `ERROR` in `web.log`. Write the number into the file `hata-sayisi.txt`.',
            (c) => (c.read('kayitlar/hata-sayisi.txt') ?? '').trim() === '3',
            [['`grep -c` eşleşen satırları sayar. `>` çıktıyı bir dosyaya yazar.', '`grep -c` counts the matching lines. `>` writes the output into a file.'], ['`grep -c ERROR web.log > hata-sayisi.txt`', '`grep -c ERROR web.log > hata-sayisi.txt`']],
            'cd ~/kayitlar\ngrep -c ERROR web.log > hata-sayisi.txt',
          ),
          task(
            'İki `.log` dosyasındaki bütün `ERROR` satırlarını tek bir `hatalar.txt` dosyasına yaz.',
            'Write all the `ERROR` lines of the two `.log` files into one file `hatalar.txt`.',
            (c) => (c.read('kayitlar/hatalar.txt') ?? '').split('\n').filter((l) => l.includes('ERROR')).length === 4,
            [['`grep` birden çok dosya alır. Joker burada da çalışır.', '`grep` takes many files. The wildcard works here too.'], ['`grep ERROR *.log > hatalar.txt`', '`grep ERROR *.log > hatalar.txt`']],
            'cd ~/kayitlar\ngrep ERROR *.log > hatalar.txt',
          ),
          ty('cat hatalar.txt', 'Sonuca bak. Birden çok dosyada `grep`, her satırın önüne dosyanın adını yazar.', 'Look at the result. With many files, `grep` writes the file name before each line.'),
          task(
            'Hangi hata en çok tekrar ediyor? `web.log` içindeki `disk full` satırlarını `grep` ve `wc -l` ile, bir boru (`|`) kullanarak say.',
            'Which error repeats most? Count the `disk full` lines in `web.log` with `grep` and `wc -l`, with a pipe (`|`).',
            (c) => c.runs.some((r) => /grep\b.*disk full.*\|\s*wc\s+-l/.test(r.line) && r.code === 0 && r.out.trim() === '2'),
            [['Boşluklu bir aramayı tırnak içine al: `"disk full"`.', 'Put a search with a space in quotes: `"disk full"`.'], ['`grep "disk full" web.log | wc -l`', '`grep "disk full" web.log | wc -l`']],
            'cd ~/kayitlar\ngrep "disk full" web.log | wc -l',
          ),
          quiz(
            '`grep ERROR *.log > hatalar.txt` komutunda `*.log` neyi seçer?',
            'In `grep ERROR *.log > hatalar.txt`, what does `*.log` select?',
            [['Bu klasörde adı `.log` ile biten bütün dosyaları', 'All files in this folder whose name ends in `.log`'], ['Yalnız `*.log` adında bir dosyayı', 'Only a file named `*.log`'], ['Alt klasörlerdeki bütün dosyaları', 'All files in the subfolders']],
            0,
            'Kabuk joker karakterini komut çalışmadan önce açar: `grep` artık `web.log` ve `db.log` adlarını görür. Joker alt klasörlere inmez.',
            'The shell expands the wildcard before the command runs: `grep` sees the names `web.log` and `db.log`. The wildcard does not go into subfolders.',
          ),
        ],
      },
    ],
  },
  // ------------------------------------------------------------ 9
  {
    id: 'm9',
    title: t('İzinler ve yönetici', 'Permissions and the administrator'),
    lessons: [
      {
        id: 'm9.l1',
        title: t('Dosya izinleri: chmod', 'File permissions: chmod'),
        setup: (fs, home) => {
          files(fs, home, { 'betik.sh': '#!/bin/bash\necho "Betik çalıştı!"\n', 'gizli.txt': 'şifre: 1234\n' });
        },
        steps: [
          ty('ls -l', 'İzinlere bak: `-rw-{{rw-|r--}}r--` gibi.', 'Look at the permissions: like `-rw-{{rw-|r--}}r--`.'),
          ex('İzin dizisi 3 gruba ayrılır:\n\n`- rw- rw- r--`\n\n1. **sahip** (user)\n2. **grup** (group)\n3. **diğerleri** (others)\n\n`r` okuma, `w` yazma, `x` çalıştırma izni demek. `-` izin yok demek.', 'The permission string has 3 groups:\n\n`- rw- rw- r--`\n\n1. **owner** (user)\n2. **group**\n3. **others**\n\n`r` read, `w` write, `x` execute. `-` means no permission.'),
          ty('./betik.sh', 'Betiği çalıştırmayı dene. `./` "bu klasördeki" demektir.', 'Try to run the script. `./` means "in this folder".'),
          ex('`Permission denied`: izin yok. Dosyanın `x` (çalıştırma) izni yok.', '`Permission denied`: no permission. The file has no `x` (execute) permission.'),
          task('`betik.sh` dosyasına çalıştırma izni ver ve betiği çalıştır.', 'Give `betik.sh` execute permission and run it.', (c) => ran(c, /^\.\/betik\.sh$/) && c.runs.some((r) => /^\.\/betik\.sh$/.test(r.line.trim()) && r.code === 0), [['`chmod +x betik.sh` ve sonra `./betik.sh`', '`chmod +x betik.sh` then `./betik.sh`']], 'chmod +x betik.sh && ./betik.sh'),
          ex('İzinler sayıyla da yazılır: `r=4`, `w=2`, `x=1`. Her grup için toplanır.\n- `755` = `rwxr-xr-x`\n- `644` = `rw-r--r--`\n- `600` = `rw-------` (sadece sahip)', 'Permissions can also be numbers: `r=4`, `w=2`, `x=1`. Add them for each group.\n- `755` = `rwxr-xr-x`\n- `644` = `rw-r--r--`\n- `600` = `rw-------` (owner only)'),
          task('`gizli.txt` dosyasını sadece senin okuyup yazabileceğin şekilde ayarla.', 'Set `gizli.txt` so that only you can read and write it.', (c) => (c.sh.fs.lookup(c.sh.abs('gizli.txt'))?.mode ?? 0) === 0o600, [['Sayı: 600', 'Number: 600'], ['`chmod 600 gizli.txt`', '`chmod 600 gizli.txt`']], 'chmod 600 gizli.txt'),
          quiz(
            "`chmod 600 gizli.txt` sonucunda izinler ne olur?",
            "After `chmod 600 gizli.txt`, what are the permissions?",
            [["`rw-------`: yalnız sahibi okur ve yazar", "`rw-------`: only the owner reads and writes"], ["`rwxr-xr-x`", "`rwxr-xr-x`"], ["`rw-r--r--`", "`rw-r--r--`"]],
            0,
            "`6 = 4 + 2` (r + w). Grup ve öbürleri için `0`: izin yok.",
            "`6 = 4 + 2` (r + w). `0` for the group and others: no permission.",
          ),
        ],
      },
      {
        id: 'm9.l2',
        title: t('Yönetici olarak çalışmak: sudo', 'Running as administrator: sudo'),
        steps: [
          ty('{{cat /etc/shadow|cat /etc/sudoers}}', 'Bu sistem dosyasını okumayı dene.', 'Try to read this system file.'),
          ex('`Permission denied`. Bu dosyayı sadece **root** (yönetici) okuyabilir.\n\n`sudo` (superuser do) bir komutu yönetici olarak çalıştırır. `sudo` **senin** şifreni sorar.', '`Permission denied`. Only **root** (the administrator) can read this file.\n\n`sudo` (superuser do) runs a command as the administrator. `sudo` asks for **your** password.'),
          ty('sudo {{cat /etc/shadow|cat /etc/sudoers}}', 'Komutu `sudo` ile çalıştır. Şifre sorulunca herhangi bir şifre yaz ve Enter tuşuna bas.\n\n**Önemli:** Şifre yazarken ekranda hiçbir şey görünmez, yıldız da görünmez. Bu normaldir.', 'Run the command with `sudo`. When asked, type any password and press Enter.\n\n**Important:** While you type the password, nothing appears, not even stars. This is normal.'),
          ty('whoami', 'Normal kullanıcı adın.', 'Your normal user name.'),
          ty('sudo whoami', 'Aynı komut `sudo` ile `root` yazar. Şifre 15 dakika boyunca tekrar sorulmaz.', 'The same command with `sudo` prints `root`. The password is not asked again for 15 minutes.'),
          ex('**Güvenlik kuralı:** `sudo` sadece gerektiğinde kullan. İnternetten kopyaladığın bir komutu, ne yaptığını anlamadan `sudo` ile çalıştırma.', '**Safety rule:** Use `sudo` only when needed. Never run a command copied from the internet with `sudo` before you understand it.'),
          quiz(
            "`sudo` için şifre yazarken ekranda neden hiçbir şey görünmez?",
            "Why does nothing appear while you type the password for `sudo`?",
            [["Klavye bozuktur", "The keyboard is broken"], ["Bu normaldir; güvenlik için yıldız da gösterilmez", "This is normal; for safety, not even stars appear"], ["Şifre gerekmez", "No password is needed"]],
            1,
            "Şifreyi yaz ve Enter tuşuna bas. `sudo` komutu yönetici (root) olarak çalıştırır.",
            "Type the password and press Enter. `sudo` runs the command as the administrator (root).",
          ),
        ],
      },
    ],
  },
  // ------------------------------------------------------------ 10
  {
    id: 'm10',
    title: t('Ortam, değişkenler ve kısa adlar', 'Environment, variables and aliases'),
    lessons: [
      {
        id: 'm10.l1',
        title: t('PATH, env ve alias', 'PATH, env and alias'),
        steps: [
          ty('env', '`env` bütün **ortam değişkenlerini** gösterir. Programlar bu değişkenleri okur.', '`env` shows all **environment variables**. Programs read these variables.'),
          ty('echo $PATH', '`PATH` kabuğun komutları aradığı klasörlerin listesidir. Klasörler `:` ile ayrılır.', '`PATH` is the list of folders where the shell looks for commands. `:` separates the folders.'),
          ty('which ls', '`ls` komutu bu klasörlerden birinde.', 'The `ls` command is in one of these folders.'),
          ty('alias', '`alias` kısa adları listeler. {{Ubuntu bazı kısa adlarla gelir. Örnek: `ll`|macOS varsayılan olarak kısa ad içermez.}}', '`alias` lists aliases. {{Ubuntu comes with some aliases. Example: `ll`|macOS has no aliases by default.}}'),
          task(
            '`selam` adında bir kısa ad oluştur. `echo Merhaba` komutunu çalıştırsın. Sonra `selam` yaz.',
            'Create an alias named `selam` that runs `echo Merhaba`. Then type `selam`.',
            (c) => c.sh.aliases.has('selam') && line(c) === 'selam' && ok(c),
            [["`alias selam='echo Merhaba'`", "`alias selam='echo Merhaba'`"], ['Sonra `selam` yaz.', 'Then type `selam`.']],
            "alias selam='echo Merhaba'\nselam",
          ),
          ex('Kısa adlar ve değişkenler terminal kapanınca silinir. Kalıcı olmaları için onları `{{~/.bashrc|~/.zshrc}}` dosyasına ekle:\n\n`echo "alias selam=\'echo Merhaba\'" >> {{~/.bashrc|~/.zshrc}}`\n\nSonra `source {{~/.bashrc|~/.zshrc}}` ile dosyayı yeniden oku.', 'Aliases and variables are lost when the terminal closes. To keep them, add them to `{{~/.bashrc|~/.zshrc}}`:\n\n`echo "alias selam=\'echo Merhaba\'" >> {{~/.bashrc|~/.zshrc}}`\n\nThen reload it with `source {{~/.bashrc|~/.zshrc}}`.'),
          quiz(
            "`PATH` değişkeni ne tutar?",
            "What does the `PATH` variable hold?",
            [["Ev klasörünün yolunu", "The path of the home folder"], ["Kabuğun komutları aradığı klasörleri", "The folders where the shell looks for commands"], ["Takma adları", "The aliases"]],
            1,
            "Klasörler `:` ile ayrılır. Takma adları `alias` listeler.",
            "The folders are separated by `:`. `alias` lists the aliases.",
          ),
        ],
      },
    ],
  },
  // ------------------------------------------------------------ 11
  {
    id: 'm11',
    title: t('Program kurmak', 'Installing programs'),
    lessons: [
      {
        id: 'm11.l1',
        title: t('{{apt ile paket kurmak|Homebrew ile paket kurmak}}', '{{Installing packages with apt|Installing packages with Homebrew}}'),
        steps: [
          ty('tree', '`tree` klasörleri ağaç şeklinde gösterir. Önce çalıştırmayı dene.', '`tree` shows folders as a tree. Try to run it first.'),
          ex('{{Ubuntu bu programın kurulu olmadığını söyledi. Kurmak için `apt` paket yöneticisini kullanacaksın.|zsh komutu bulamadı. macOS\'ta komut satırı programlarını genelde **Homebrew** (`brew`) ile kurarsın. Bu simülasyonda Homebrew kurulu.}}', '{{Ubuntu says this program is not installed. You will use the `apt` package manager to install it.|zsh did not find the command. On macOS you usually install command-line programs with **Homebrew** (`brew`). In this simulation Homebrew is installed.}}'),
          ty('{{apt install tree|brew install tree}}', '{{Kurmayı `sudo` olmadan dene.|Programı kur.}}', '{{Try to install without `sudo`.|Install the program.}}'),
          ty('{{sudo apt update|brew list}}', '{{`are you root?` hatası: kurulum yönetici izni ister. Önce paket listesini `sudo apt update` ile güncelle.|`brew list` kurulu programları gösterir. Homebrew ile `sudo` kullanılmaz.}}', '{{`are you root?`: installing needs administrator rights. First update the package list with `sudo apt update`.|`brew list` shows the installed programs. Do not use `sudo` with Homebrew.}}'),
          task('{{`tree` programını `sudo` ile kur.|`tree` komutunu çalıştır.}}', '{{Install `tree` with `sudo`.|Run the `tree` command.}}', (c) => (c.os === 'linux' ? c.exists('/usr/bin/tree') : ran(c, /^tree/) && ok(c)), [['{{`sudo apt install tree`|`tree`}}', '{{`sudo apt install tree`|`tree`}}']], '{{sudo apt install tree|tree}}'),
          ty('tree -L 1', 'Program çalışıyor. `-L 1` sadece bir seviye derinliği gösterir.', 'The program works. `-L 1` shows only one level.'),
          quiz(
            "{{`apt install tree` neden \"are you root?\" hatası verir?|`brew` neden `sudo` olmadan çalışır?}}",
            "{{Why does `apt install tree` give the error \"are you root?\"?|Why does `brew` work without `sudo`?}}",
            [["{{Program kurmak yönetici izni ister; `sudo` gerekir|Homebrew programları kendi klasörüne, kullanıcı izniyle kurar}}", "{{Installing needs administrator rights; it needs `sudo`|Homebrew installs programs in its own folder with user rights}}"], ["{{`tree` adlı paket yoktur|`brew` programları kurmaz}}", "{{There is no package named `tree`|`brew` does not install programs}}"], ["{{İnternet bağlantısı yoktur|macOS izin istemez}}", "{{There is no internet connection|macOS does not ask for permissions}}"]],
            0,
            "{{`sudo apt install tree` paketi kurar. Önce `sudo apt update` paket listesini günceller.|Homebrew'u `sudo` ile çalıştırma.}}",
            "{{`sudo apt install tree` installs the package. First, `sudo apt update` updates the package list.|Do not run Homebrew with `sudo`.}}",
          ),
        ],
      },
    ],
  },
  // ------------------------------------------------------------ 12
  {
    id: 'm12',
    title: t('Betik yazmak', 'Writing scripts'),
    lessons: [
      {
        id: 'm12.l1',
        title: t('İlk betiğin', 'Your first script'),
        steps: [
          ex('**Betik** (script), komutları içeren bir metin dosyasıdır. Betiği çalıştırınca komutlar sırayla çalışır. Tekrar eden işleri böyle otomatikleştirirsin.', 'A **script** is a text file with commands. When you run it, the commands run in order. This is how you automate repeated work.'),
          ty("echo '#!/bin/bash' > merhaba.sh", 'İlk satır **shebang**: betiği hangi programın çalıştıracağını söyler.', 'The first line is the **shebang**: it tells which program runs the script.'),
          ty('echo \'echo "Merhaba, $USER! Bugün $(date +%A)."\' >> merhaba.sh', 'Betiğe bir komut ekle.', 'Add a command to the script.'),
          ty('cat merhaba.sh', 'Betiğe bak.', 'Look at the script.'),
          task('Betiği çalıştırılabilir yap ve çalıştır.', 'Make the script executable and run it.', (c) => c.runs.some((r) => /^\.\/merhaba\.sh$/.test(r.line.trim()) && r.code === 0), [['Önce `chmod +x merhaba.sh`', 'First `chmod +x merhaba.sh`'], ['Sonra `./merhaba.sh`', 'Then `./merhaba.sh`']], 'chmod +x merhaba.sh && ./merhaba.sh'),
          quiz(
            "Betiğin ilk satırındaki `#!/bin/bash` nedir?",
            "What is `#!/bin/bash` on the first line of a script?",
            [["Bir yorum; hiçbir etkisi yoktur", "A comment; it does nothing"], ["Betiği hangi programın çalıştıracağını söyleyen shebang satırı", "The shebang line: it tells which program runs the script"], ["Çalıştırma izni", "The execute permission"]],
            1,
            "Çalıştırma iznini `chmod +x` verir. Betiği `./merhaba.sh` ile çalıştırırsın.",
            "`chmod +x` gives the execute permission. You run the script with `./merhaba.sh`.",
          ),
        ],
      },
      {
        id: 'm12.l2',
        title: t('Döngü ve koşul', 'Loops and conditions'),
        steps: [
          ty('for i in 1 2 3; do echo "Sayı $i"; done', '`for` döngüsü bir listedeki her eleman için komutları tekrarlar.', 'A `for` loop repeats commands for each item in a list.', ['for i in 1 2 3; do echo "Number $i"; done']),
          task('`for` döngüsüyle `rapor1.txt`, `rapor2.txt`, `rapor3.txt` dosyalarını oluştur.', 'Use a `for` loop to create `rapor1.txt`, `rapor2.txt`, `rapor3.txt`.', (c) => [1, 2, 3].every((i) => c.exists(`rapor${i}.txt`)) && /^for /.test(line(c)), [['`for i in 1 2 3; do touch rapor$i.txt; done`', '`for i in 1 2 3; do touch rapor$i.txt; done`']], 'for i in 1 2 3; do touch rapor$i.txt; done'),
          ty('if [ -f rapor1.txt ]; then echo "var"; else echo "yok"; fi', '`if` bir koşulu kontrol eder. `[ -f DOSYA ]` dosya varsa doğrudur.', '`if` checks a condition. `[ -f FILE ]` is true if the file exists.'),
          ty('echo $?', '`$?` son komutun **çıkış kodunu** gösterir. `0` başarı, başka sayı hata demek.', '`$?` shows the **exit code** of the last command. `0` means success, other numbers mean an error.'),
          ty('ls olmayan && echo tamam || echo hata', '`&&` önceki komut başarılıysa, `||` başarısızsa çalışır.', '`&&` runs if the previous command succeeded, `||` if it failed.'),
          quiz(
            "Son komut başarılı olduysa `echo $?` ne yazar?",
            "If the last command succeeded, what does `echo $?` print?",
            [["`0`", "`0`"], ["`1`", "`1`"], ["`true`", "`true`"]],
            0,
            "`0` başarı demektir. Başka her sayı bir hatadır.",
            "`0` means success. Any other number is an error.",
          ),
        ],
      },
    ],
  },
  // ------------------------------------------------------------ 14-16: ssh, tmux, VS Code
  ...REMOTE,
  // ------------------------------------------------------------ 17-19: processes, sed/awk, archives
  ...TOOLS,
  ...VIMGIT,
  ...COMPARE,
  ...MUX,
  ...CONSOLE,
  DISTROS,
  // ------------------------------------------------------------ 13 (macOS only)
  {
    id: 'm13',
    title: t('macOS\'a özel komutlar', 'macOS-only commands'),
    only: 'macos',
    lessons: [
      {
        id: 'm13.l1',
        title: t('open, pbcopy, say', 'open, pbcopy, say'),
        steps: [
          ty('sw_vers', '`sw_vers` macOS sürümünü gösterir.', '`sw_vers` shows the macOS version.'),
          ty('echo "panoya gitti" | pbcopy', '`pbcopy` girişi panoya (clipboard) kopyalar.', '`pbcopy` copies its input to the clipboard.'),
          ty('pbpaste', '`pbpaste` panodaki yazıyı yazar.', '`pbpaste` prints the clipboard.'),
          ty('say Merhaba', '`say` yazıyı sesli okur. Hoparlörün açık olsun.', '`say` reads the text aloud. Turn on your speakers.', ['say Hello']),
          ty('open .', '`open .` bulunduğun klasörü Finder\'da açar. Bu simülasyonda Finder açılmaz.', '`open .` opens the current folder in Finder. Finder does not open in this simulation.'),
          ex('macOS ve Linux komutlarının çoğu aynıdır. Bazı seçenekler farklıdır. Örnek: Linux\'ta `sed -i` doğrudan çalışır. macOS\'ta `sed -i \'\'` yazılır.', 'Most macOS and Linux commands are the same. Some options are different. Example: on Linux `sed -i` works directly. On macOS you write `sed -i \'\'`.'),
          quiz(
            "`echo \"metin\" | pbcopy` ne yapar?",
            "What does `echo \"metin\" | pbcopy` do?",
            [["Metni ekrana yazar", "It prints the text on the screen"], ["Metni panoya kopyalar", "It copies the text to the clipboard"], ["Metni sesli okur", "It reads the text aloud"]],
            1,
            "`pbcopy` girdisini panoya koyar. `pbpaste` panoyu yazar. Sesli okumayı `say` yapar.",
            "`pbcopy` puts its input on the clipboard. `pbpaste` prints the clipboard. `say` reads aloud.",
          ),
        ],
      },
    ],
  },
];

// ================================================================ v1.45: planned commands that had no lesson
// They are added at the end of their modules, so the earlier lesson ids keep their places.
const CRON_FILE = (c: CheckCtx) => c.sh.fs.lookup(`/var/spool/cron/crontabs/kaan`)?.content ?? c.sh.fs.lookup(`/var/at/tabs/kaan`)?.content ?? '';
const EXTRA_LESSONS: Record<string, Module['lessons']> = {
  m13: [
    {
      id: 'm13.l2',
      title: t('Mac klasörleri ve Spotlight: /Applications, ~/Library, mdfind', 'Mac folders and Spotlight: /Applications, ~/Library, mdfind'),
      steps: [
        ty('ls /Applications', '`/Applications` uygulamaların klasörüdür. Her uygulama `.app` ile biten bir klasördür (paket).', '`/Applications` is the folder of the apps. Each app is a folder that ends in `.app` (a bundle).'),
        ty('open -a Calculator', '`open -a` bir uygulamayı adıyla açar.', '`open -a` opens an app by its name.'),
        ty('ls ~/Library', '`~/Library` senin uygulama ayarlarının ve önbelleklerinin klasörüdür. Finder onu gizler.', '`~/Library` is the folder of the settings and caches of your apps. Finder hides it.'),
        ex('- `~/Library/Preferences`: uygulama ayarları\n- `~/Library/Application Support`: uygulama verileri\n- `~/Library/Caches`: önbellek; silinirse uygulama yeniden oluşturur\n\n**Dikkat:** Bu klasörde ne yaptığını bilmeden dosya silme. Adında boşluk olan klasörü tırnakla yaz: `cd ~/Library/"Application Support"`.', '- `~/Library/Preferences`: app settings\n- `~/Library/Application Support`: app data\n- `~/Library/Caches`: caches; an app makes them again if you delete them\n\n**Careful:** Do not delete files in this folder before you know what they are. Put a folder name with spaces in quotes: `cd ~/Library/"Application Support"`.'),
        ex('**Spotlight** Mac\'in arama dizinidir (⌘ Boşluk). `mdfind` aynı dizinde terminalden arar. `find` gibi klasörleri gezmez, bu yüzden hızlıdır.\n- `mdfind sözcük`: adında veya içinde sözcük geçen dosyalar\n- `mdfind -name ad`: yalnız adında arar\n- `mdfind -onlyin klasör sözcük`: yalnız bir klasörde arar', '**Spotlight** is the search index of the Mac (⌘ Space). `mdfind` searches the same index from the terminal. It does not walk through folders like `find`, so it is fast.\n- `mdfind word`: files with the word in the name or in the content\n- `mdfind -name name`: searches only in names\n- `mdfind -onlyin folder word`: searches only in one folder'),
        ty('mdfind -name notes', 'Adında `notes` geçen dosyaları ve uygulamaları bul.', 'Find the files and apps with `notes` in their name.'),
        task('İçinde `bread` sözcüğü geçen dosyaları yalnız `~/Documents` klasöründe ara.', 'Search for the files that contain the word `bread`, only in the folder `~/Documents`.', (c) => /^mdfind /.test(line(c)) && /-onlyin/.test(line(c)) && /notes\.txt/.test(c.last?.out ?? '') && ok(c), [['Seçenek: `-onlyin KLASÖR`', 'The option: `-onlyin FOLDER`'], ['`mdfind -onlyin ~/Documents bread`', '`mdfind -onlyin ~/Documents bread`']], 'mdfind -onlyin ~/Documents bread'),
        ex('**Simülatör notu:** `mdfind` burada simülatördeki dosyalarda arar. Gerçek Spotlight e-posta, kişi ve başka verileri de bulur. Bu komutların çıktısı Apple belgelerine dayanır.', '**Simulator note:** Here `mdfind` searches the files of the simulator. The real Spotlight also finds mail, contacts and other data. The output of these commands is based on the Apple documentation.'),
        quiz(
          '`mdfind` neden `find` komutundan hızlıdır?',
          'Why is `mdfind` faster than `find`?',
          [['Klasörleri gezmez; Spotlight dizininde arar', 'It does not walk through folders; it searches the Spotlight index'], ['Yalnız bir dosyaya bakar', 'It looks at only one file'], ['İnternette arar', 'It searches the internet']],
          0,
          '`find` her klasörü tek tek açar. `mdfind` hazır bir dizini sorgular.',
          '`find` opens each folder one by one. `mdfind` queries a ready index.',
        ),
      ],
    },
    {
      id: 'm13.l3',
      title: t('Ayarlar ve uyku: defaults, caffeinate, setopt', 'Settings and sleep: defaults, caffeinate, setopt'),
      steps: [
        ex('`defaults` macOS uygulamalarının ayarlarını okur ve yazar. Her uygulamanın bir **alanı** (domain) vardır. Örnek: Dock için `com.apple.dock`, Finder için `com.apple.finder`.', '`defaults` reads and writes the settings of macOS apps. Each app has a **domain**. Examples: `com.apple.dock` for the Dock, `com.apple.finder` for Finder.'),
        ty('defaults read com.apple.dock', 'Dock\'un ayarlarını listele.', 'List the settings of the Dock.'),
        ty('defaults read com.apple.dock tilesize', 'Tek bir ayarın değerini oku.', 'Read the value of one setting.'),
        task('Finder\'da gizli dosyaları gösteren `AppleShowAllFiles` ayarını `true` yap. Değer türü `-bool`.', 'Set the Finder setting `AppleShowAllFiles`, which shows hidden files, to `true`. The value type is `-bool`.', (c) => ran(c, /^defaults write com\.apple\.finder AppleShowAllFiles -bool (true|yes|1)$/i) && ok(c), [['`defaults write ALAN ANAHTAR -bool DEĞER`', '`defaults write DOMAIN KEY -bool VALUE`'], ['`defaults write com.apple.finder AppleShowAllFiles -bool true`', '`defaults write com.apple.finder AppleShowAllFiles -bool true`']], 'defaults write com.apple.finder AppleShowAllFiles -bool true'),
        ty('defaults read com.apple.finder AppleShowAllFiles', 'Değeri oku. `1` doğru (true) demektir.', 'Read the value. `1` means true.'),
        ex('Ayar dosyaya yazıldı ama Finder onu yeniden açılınca okur: `killall Finder`. Bir ayarı silip varsayılana dönmek için: `defaults delete com.apple.finder AppleShowAllFiles`.\n\n**Dikkat:** İnternetten kopyaladığın `defaults write` komutlarını önce anla; bazıları sistem davranışını değiştirir.', 'The setting is saved, but Finder reads it when it opens again: `killall Finder`. To delete a setting and go back to the default: `defaults delete com.apple.finder AppleShowAllFiles`.\n\n**Careful:** Understand `defaults write` commands from the internet before you run them; some change how the system works.'),
        ex('`caffeinate` Mac\'in uyumasını engeller. Uzun bir indirme veya derleme sırasında kullanılır:\n- `caffeinate`: Ctrl+C\'ye kadar uyanık tutar\n- `caffeinate -t 3600`: 3600 saniye\n- `caffeinate -i KOMUT`: komut bitene kadar', '`caffeinate` keeps the Mac from going to sleep. Use it during a long download or build:\n- `caffeinate`: until Ctrl+C\n- `caffeinate -t 3600`: for 3600 seconds\n- `caffeinate -i COMMAND`: until the command ends'),
        ty('caffeinate -t 2', '2 saniye bekler, sonra istem geri gelir.', 'It waits 2 seconds, then the prompt comes back.'),
        ty('caffeinate -i echo derleme bitti', 'Komut çalışırken Mac uyumaz.', 'While the command runs, the Mac does not sleep.'),
        ex('`setopt` zsh\'in seçeneklerini açar, `unsetopt` kapatır. Seçeneksiz `setopt` açık olanları listeler. Örnek: `setopt autocd` ile yalnız bir klasör adı yazınca o klasöre geçersin.', '`setopt` turns zsh options on, `unsetopt` turns them off. `setopt` alone lists the options that are on. Example: with `setopt autocd`, typing only a folder name goes into that folder.'),
        ty('setopt', 'Açık seçeneklere bak.', 'Look at the options that are on.'),
        task('`autocd` seçeneğini aç, sonra yalnız `Documents` yazarak o klasöre geç.', 'Turn on the option `autocd`, then go into `Documents` by typing only `Documents`.', (c) => /\/Documents$/.test(c.cwd) && /^Documents\/?$/.test(line(c)), [['`setopt autocd`', '`setopt autocd`'], ['Sonra yalnız `Documents` yaz.', 'Then type only `Documents`.']], 'setopt autocd\nDocuments'),
        quiz(
          '`defaults write` ile değiştirdiğin Finder ayarı ne zaman görünür?',
          'When does a Finder setting changed with `defaults write` show?',
          [['Finder yeniden açılınca (`killall Finder`)', 'When Finder opens again (`killall Finder`)'], ['Hiçbir zaman', 'Never'], ['Mac kapatılınca', 'When the Mac shuts down']],
          0,
          'Uygulamalar ayarlarını açılırken okur.',
          'Apps read their settings when they open.',
        ),
      ],
    },
  ],
  m5: [
    {
      id: 'm5.l2',
      title: t('Komutun adını bilmiyorsan: apropos', 'When you do not know the name: apropos'),
      steps: [
        ex('`man` bir komutun adını bilirsen yardım verir. Adı bilmiyorsan `apropos` kullan. `apropos` kılavuz sayfalarının kısa açıklamalarında bir sözcük arar.', '`man` helps when you know the name of a command. When you do not know the name, use `apropos`. `apropos` searches for a word in the short descriptions of the manual pages.'),
        ty('apropos copy', 'Kopyalama yapan komutları ara.', 'Search for the commands that copy.'),
        ex('Her satırda komutun adı, parantez içinde kılavuz bölümü ve kısa açıklama vardır. `(1)` normal kullanıcı komutları bölümüdür. Gerçek sistemde liste daha uzundur. Simülatör yalnız kendi kılavuz sayfalarını gösterir.', 'Each line has the name, the manual section in brackets and a short description. `(1)` is the section of user commands. On a real system the list is longer. The simulator shows only its own manual pages.'),
        task('`apropos` ile dosya veya klasör **silen** (remove) komutu bul.', 'Use `apropos` to find the command that **removes** files or folders.', (c) => ran(c, /^apropos (-k )?remove$/) && ok(c), [['İngilizce sözcüğü ara: `remove`', 'Search for the English word: `remove`'], ['`apropos remove`', '`apropos remove`']], 'apropos remove'),
        ty('apropos zzzz', 'Eşleşme olmazsa ne olur?', 'What happens when nothing matches?'),
        quiz(
          'Bir komutun adını bilmiyorsun, yalnız ne yaptığını biliyorsun. Hangi komutu kullanırsın?',
          'You do not know the name of a command, only what it does. Which command do you use?',
          [['`apropos sözcük`', '`apropos word`'], ['`man sözcük`', '`man word`'], ['`which sözcük`', '`which word`']],
          0,
          '`apropos` açıklamalarda arar. `man` ve `which` komutun adını ister.',
          '`apropos` searches the descriptions. `man` and `which` need the name of the command.',
        ),
      ],
    },
  ],
  m7: [
    {
      id: 'm7.l4',
      title: t('xargs: satırları argümana çevirmek', 'xargs: turning lines into arguments'),
      setup: (fs, home) => files(fs, home, { 'klasorler.txt': 'resimler\nbelgeler\nmuzik\n', 'a.txt': 'bir\niki\n', 'b.txt': 'üç\n' }),
      steps: [
        ex('Boru (`|`) bir komutun çıktısını öbür komutun **girdisine** verir. Bazı komutlar girdi okumaz, yalnız **argüman** alır. Örnek: `mkdir`, `rm`, `touch`. `xargs` girdideki sözcükleri okur ve onları komuta argüman olarak verir.', 'A pipe (`|`) gives the output of a command to the **input** of the next command. Some commands do not read input, they only take **arguments**. Examples: `mkdir`, `rm`, `touch`. `xargs` reads the words of its input and gives them to a command as arguments.'),
        ty('ls *.txt | xargs wc -l', '`ls` dosya adlarını yazar. `xargs` bu adları `wc -l` komutuna verir.', '`ls` prints the file names. `xargs` gives these names to `wc -l`.'),
        ty('cat klasorler.txt | xargs -n1 echo klasör:', '`-n1`: komutu her sözcük için ayrı çalıştırır.', '`-n1`: runs the command once for each word.'),
        ty('cat klasorler.txt | xargs -t echo', '`-t`: çalıştırmadan önce komutu yazar. Ne olacağını görmek için kullan.', '`-t`: prints the command before it runs it. Use it to see what will happen.'),
        task('`klasorler.txt` dosyasındaki her ad için bir klasör oluştur. `xargs` ve `mkdir` kullan.', 'Create a folder for each name in `klasorler.txt`. Use `xargs` and `mkdir`.', (c) => ['resimler', 'belgeler', 'muzik'].every((d) => c.isDir(d)) && ran(c, /xargs/), [['`cat klasorler.txt | xargs ...`', '`cat klasorler.txt | xargs ...`'], ['`cat klasorler.txt | xargs mkdir`', '`cat klasorler.txt | xargs mkdir`']], 'cat klasorler.txt | xargs mkdir'),
        ty('ls -d */', 'Klasörlere bak.', 'Look at the folders.'),
        ex('**Dikkat:** `xargs` sözcükleri boşlukta ayırır. Adında boşluk olan dosyada `find . -print0 | xargs -0` kullan. `xargs rm` komutunu önce `-t` veya `echo` ile dene.', '**Careful:** `xargs` splits words at spaces. For file names with spaces, use `find . -print0 | xargs -0`. Try `xargs rm` first with `-t` or `echo`.'),
        quiz(
          '`cat liste.txt | mkdir` neden klasör oluşturmaz?',
          'Why does `cat liste.txt | mkdir` not create folders?',
          [['`mkdir` girdi okumaz; adları argüman olarak ister. `xargs mkdir` gerekir', '`mkdir` does not read input; it wants the names as arguments. You need `xargs mkdir`'], ['`cat` dosyayı okuyamaz', '`cat` cannot read the file'], ['Boru yalnız `grep` ile çalışır', 'Pipes work only with `grep`']],
          0,
          '`xargs` girdiyi argümana çevirir.',
          '`xargs` turns input into arguments.',
        ),
      ],
    },
  ],
  m9: [
    {
      id: 'm9.l3',
      title: t('Sahiplik ve yeni dosya izni: chown, umask', 'Ownership and the mode of new files: chown, umask'),
      setup: (fs, home) => files(fs, home, { 'rapor.txt': 'aylık rapor\n' }),
      steps: [
        ty('ls -l rapor.txt', 'Üçüncü ve dördüncü sütun dosyanın **sahibi** ve **grubudur**.', 'The third and the fourth columns are the **owner** and the **group** of the file.'),
        ex('`chown` (change owner) dosyanın sahibini değiştirir. Biçim: `chown KULLANICI dosya` veya `chown KULLANICI:GRUP dosya`.', '`chown` (change owner) changes the owner of a file. Form: `chown USER file` or `chown USER:GROUP file`.'),
        ty('chown root rapor.txt', 'Dosyayı `root` kullanıcısına vermeyi dene.', 'Try to give the file to the user `root`.'),
        ex('`Operation not permitted`: normal kullanıcı bir dosyayı başka kullanıcıya veremez. Bunu yalnız yönetici yapar.', '`Operation not permitted`: a normal user cannot give a file to another user. Only the administrator can do this.'),
        task('Dosyanın sahibini `sudo` ile `root` yap.', 'Make `root` the owner of the file with `sudo`.', (c) => c.sh.fs.lookup(c.sh.abs(`${c.home}/rapor.txt`))?.owner === 'root', [['Komutun önüne `sudo` yaz.', 'Put `sudo` before the command.'], ['`sudo chown root rapor.txt`', '`sudo chown root rapor.txt`']], 'sudo chown root rapor.txt'),
        ty('ls -l rapor.txt', 'Sahip artık `root`.', 'The owner is now `root`.'),
        ex('Yeni dosyanın izinlerini **umask** belirler. umask, izinlerden **çıkarılan** bitlerdir. Yeni dosya `666` (rw-rw-rw-), yeni klasör `777` izniyle başlar; umask bunlardan çıkarılır.\n- umask `022` → dosya `644` (rw-r--r--)\n- umask `002` → dosya `664` (rw-rw-r--)\n- umask `077` → dosya `600` (rw-------)', '**umask** sets the permissions of new files. The umask is the bits that are **removed**. A new file starts at `666` (rw-rw-rw-), a new folder at `777`; the umask is removed from these.\n- umask `022` → file `644` (rw-r--r--)\n- umask `002` → file `664` (rw-rw-r--)\n- umask `077` → file `600` (rw-------)'),
        ty('umask', 'Şu anki umask değerine bak.', 'Look at the current umask.'),
        task('umask değerini `077` yap. Sonra `ozel.txt` dosyasını oluştur. Dosya izni `rw-------` olmalı.', 'Set the umask to `077`. Then create the file `ozel.txt`. Its mode must be `rw-------`.', (c) => (c.sh.fs.lookup(c.sh.abs(`${c.home}/ozel.txt`))?.mode ?? 0) === 0o600, [['`umask 077`', '`umask 077`'], ['Sonra `touch ozel.txt`', 'Then `touch ozel.txt`']], 'umask 077\ntouch ozel.txt'),
        ty('ls -l ozel.txt', 'Yalnız sen okuyup yazabilirsin. umask yalnız bu terminal için geçerlidir; kalıcı yapmak için başlangıç dosyasına yazılır.', 'Only you can read and write it. The umask applies only to this terminal; to keep it, put it in the start-up file.'),
        quiz(
          'umask `022` iken yeni bir dosyanın izni nedir?',
          'With umask `022`, what is the mode of a new file?',
          [['`rw-r--r--` (644)', '`rw-r--r--` (644)'], ['`rwxr-xr-x` (755)', '`rwxr-xr-x` (755)'], ['`rw-rw-rw-` (666)', '`rw-rw-rw-` (666)']],
          0,
          '`666 - 022 = 644`. Dosyalar `x` izniyle başlamaz; `755` klasörler içindir.',
          '`666 - 022 = 644`. Files do not start with `x`; `755` is for folders.',
        ),
      ],
    },
  ],
  m11: [
    {
      id: 'm11.l2',
      title: t('JSON okumak: jq', 'Reading JSON: jq'),
      setup: (fs, home) => files(fs, home, { 'kisi.json': '{"ad": "Ayşe", "sehir": "İzmir", "yas": 31, "diller": ["Türkçe", "İngilizce"]}\n' }),
      steps: [
        ex('**JSON** programların veri alışverişinde kullandığı bir metin biçimidir. `jq` JSON verisini okur, süzer ve düzenli yazar.{{ Ubuntu\'da `jq` kurulu gelmez.| macOS 15 ve sonrasında `jq` kurulu gelir.}}', '**JSON** is a text format that programs use to exchange data. `jq` reads, filters and prints JSON data neatly.{{ On Ubuntu, `jq` is not installed by default.| On macOS 15 and later, `jq` is installed.}}'),
        ty('{{sudo apt install jq|jq --version}}', '{{`jq` programını kur.|`jq` sürümüne bak.}}', '{{Install `jq`.|Look at the `jq` version.}}'),
        ty('cat kisi.json', 'Dosya tek satırdır. Okuması zordur.', 'The file is one line. It is hard to read.'),
        ty('jq . kisi.json', '`.` filtresi veriyi olduğu gibi, girintili ve renkli yazar.', 'The `.` filter prints the data as it is, indented and in color.'),
        ty("jq '.sehir' kisi.json", '`.ad` gibi bir filtre tek bir alanı alır. Metin tırnak içinde gelir.', 'A filter like `.ad` takes one field. Text comes in quotes.'),
        ty("jq -r '.sehir' kisi.json", '`-r` (raw) metni tırnaksız yazar. Betiklerde bunu kullan.', '`-r` (raw) prints text without quotes. Use it in scripts.'),
        task('`diller` listesinin her öğesini tırnaksız, ayrı satırlarda yaz.', 'Print each item of the `diller` list without quotes, on separate lines.', (c) => !!c.last && /^jq /.test(line(c)) && ok(c) && c.last.out.replace(/\x1b\[[0-9;]*m/g, '') === 'Türkçe\nİngilizce\n', [['Listenin öğeleri: `.diller[]`', 'The items of a list: `.diller[]`'], ["`jq -r '.diller[]' kisi.json`", "`jq -r '.diller[]' kisi.json`"]], "jq -r '.diller[]' kisi.json"),
        quiz(
          "`jq '.ad' kisi.json` ile `jq -r '.ad' kisi.json` arasındaki fark nedir?",
          "What is the difference between `jq '.ad' kisi.json` and `jq -r '.ad' kisi.json`?",
          [['`-r` metni tırnaksız yazar', '`-r` prints the text without quotes'], ['`-r` dosyayı siler', '`-r` deletes the file'], ['Fark yoktur', 'There is no difference']],
          0,
          'JSON metni `"Ayşe"` olarak yazar. `-r` yalnız `Ayşe` yazar.',
          'JSON writes text as `"Ayşe"`. `-r` prints only `Ayşe`.',
        ),
      ],
    },
  ],
  m12: [
    {
      id: 'm12.l3',
      title: t('Satır satır okumak: while read', 'Reading line by line: while read'),
      setup: (fs, home) => files(fs, home, { 'isimler.txt': 'Ayşe\nMehmet\nZeynep\n' }),
      steps: [
        ex('`for` bir listeyi döner. Bir **dosyayı satır satır** okumak için `while read` kullan:\n\n`while read SATIR; do KOMUTLAR; done < dosya`\n\n`read` her turda bir satırı `SATIR` değişkenine koyar. Dosya bitince döngü durur.', '`for` loops over a list. To read **a file line by line**, use `while read`:\n\n`while read LINE; do COMMANDS; done < file`\n\nOn each turn, `read` puts one line into the variable `LINE`. The loop stops at the end of the file.'),
        ty('while read ad; do echo "Merhaba $ad"; done < isimler.txt', 'Her ad için bir selam yaz.', 'Print a greeting for each name.', ['while read ad; do echo "Hello $ad"; done < isimler.txt']),
        ty('n=0; while [ $n -lt 3 ]; do n=$((n+1)); echo "Tur $n"; done', '`while` bir koşul doğru olduğu sürece de döner. `$((n+1))` sayı hesabıdır.', '`while` also loops while a condition is true. `$((n+1))` does arithmetic.', ['n=0; while [ $n -lt 3 ]; do n=$((n+1)); echo "Turn $n"; done']),
        task('`isimler.txt` dosyasındaki her ad için `AD.txt` adında boş bir dosya oluştur. Örnek: `Ayşe.txt`.', 'For each name in `isimler.txt`, create an empty file named `NAME.txt`. Example: `Ayşe.txt`.', (c) => ['Ayşe', 'Mehmet', 'Zeynep'].every((n) => c.exists(`${n}.txt`)) && ran(c, /while/), [['`while read ad; do ...; done < isimler.txt`', '`while read ad; do ...; done < isimler.txt`'], ['`while read ad; do touch "$ad.txt"; done < isimler.txt`', '`while read ad; do touch "$ad.txt"; done < isimler.txt`']], 'while read ad; do touch "$ad.txt"; done < isimler.txt'),
        ex('**Not:** `\"$ad\"` gibi değişkeni tırnak içinde yaz. Tırnak olmazsa, boşluklu bir ad iki ayrı sözcük olur.', '**Note:** Put the variable in quotes, like `\"$ad\"`. Without quotes, a name with a space becomes two words.'),
        quiz(
          '`while read ad; do ...; done < isimler.txt` döngüsü kaç kez döner?',
          'How many times does `while read ad; do ...; done < isimler.txt` loop?',
          [['Dosyadaki satır sayısı kadar', 'Once for each line of the file'], ['Bir kez', 'Once'], ['Sonsuza kadar', 'Forever']],
          0,
          '`read` dosya bitince başarısız olur ve döngü durur.',
          '`read` fails at the end of the file and the loop stops.',
        ),
      ],
    },
    {
      id: 'm12.l4',
      title: t('Zamanlanmış işler: crontab', 'Scheduled jobs: crontab'),
      steps: [
        ex('**cron** komutları belirli zamanlarda kendiliğinden çalıştıran bir hizmettir. Her kullanıcının bir **crontab** tablosu vardır.\n\n**Simülatör notu:** Tablo saklanır ama işler çalışmaz. Simülatörde cron hizmeti yoktur.', '**cron** is a service that runs commands by itself at set times. Each user has a **crontab** table.\n\n**Simulator note:** The table is kept, but the jobs do not run. The simulator has no cron service.'),
        ty('crontab -l', 'Tabloyu listele. Henüz tablo yok.', 'List the table. There is no table yet.'),
        ex('Her satır 5 zaman alanı ve bir komuttur:\n\n`dakika saat gün ay haftanın-günü komut`\n\n- `*` her değer demektir.\n- `0 9 * * 1` → her pazartesi 09:00\n- `*/15 * * * *` → her 15 dakikada\n- Haftanın günü: `0` pazar, `1` pazartesi … `6` cumartesi', 'Each line is 5 time fields and a command:\n\n`minute hour day month weekday command`\n\n- `*` means every value.\n- `0 9 * * 1` → every Monday at 09:00\n- `*/15 * * * *` → every 15 minutes\n- Weekday: `0` Sunday, `1` Monday … `6` Saturday'),
        ty("echo '0 9 * * 1 echo haftalik-toplanti' > isler.txt", 'İş satırını bir dosyaya yaz.', 'Write the job line into a file.'),
        ty('crontab isler.txt', '`crontab DOSYA` tabloyu bu dosyayla değiştirir. Komut başarılıysa bir şey yazmaz.', '`crontab FILE` replaces the table with this file. When it succeeds, it prints nothing.'),
        ty('crontab -l', 'Tablo artık bu işi içerir. Tabloyu düzenlemek için `crontab -e` kullanılır; `crontab -e` bir düzenleyici açar.', 'The table now has this job. To edit the table, use `crontab -e`; it opens an editor.'),
        task("Tabloyu, her gün saat 07:30'da `~/yedek.sh` betiğini çalıştıran tek bir işle değiştir.", 'Replace the table with one job that runs `~/yedek.sh` every day at 07:30.', (c) => /^30 0?7 \* \* \* \S*yedek\.sh\s*$/m.test(CRON_FILE(c)), [['Zaman alanları: `30 7 * * *`', 'The time fields: `30 7 * * *`'], ["`echo '30 7 * * * ~/yedek.sh' > isler.txt` ve sonra `crontab isler.txt`", "`echo '30 7 * * * ~/yedek.sh' > isler.txt` then `crontab isler.txt`"]], "echo '30 7 * * * ~/yedek.sh' > isler.txt\ncrontab isler.txt"),
        ty('crontab -r', '`crontab -r` tablonun tamamını soru sormadan siler. **Dikkat:** `-r` ile `-e` klavyede yan yanadır.', '`crontab -r` deletes the whole table without a question. **Careful:** `-r` and `-e` are next to each other on the keyboard.'),
        quiz(
          '`0 9 * * 1` ne zaman çalışır?',
          'When does `0 9 * * 1` run?',
          [['Her pazartesi 09:00', 'Every Monday at 09:00'], ['Her gün 01:09', 'Every day at 01:09'], ['Her ayın 9. günü', 'On the 9th day of every month']],
          0,
          'Sıra: dakika (0), saat (9), gün (*), ay (*), haftanın günü (1 = pazartesi).',
          'The order: minute (0), hour (9), day (*), month (*), weekday (1 = Monday).',
        ),
      ],
    },
  ],
};
for (const m of CURRICULUM) m.lessons.push(...(EXTRA_LESSONS[m.id] ?? []));

/** Planned modules, shown in the menu as "coming soon". */
export const NEXT_MODULES: T[] = [
];

/** Ubuntu-specific words of the Linux path, for Arch and Fedora */
const DISTRO_TEXT: Record<'arch' | 'fedora', [string, string][]> = {
  arch: [
    ["Ubuntu Linux\'taki GNOME Terminal", "Arch Linux\'taki GNOME Console"],
    ["Ubuntu Linux'taki GNOME Terminal", "Arch Linux'taki GNOME Console"],
    ['GNOME Terminal on Ubuntu Linux', 'GNOME Console on Arch Linux'],
    ['`lss: command not found`', '`bash: lss: command not found`'],
    ['Ubuntu bazı kısa adlarla gelir. Örnek: `ll`', 'Arch yalnız `ls` ve `grep` için kısa ad içerir.'],
    ['Ubuntu comes with some aliases. Example: `ll`', 'Arch has aliases only for `ls` and `grep`.'],
  ],
  fedora: [
    ["Ubuntu Linux'taki GNOME Terminal", "Fedora Linux'taki Ptyxis"],
    ['GNOME Terminal on Ubuntu Linux', 'Ptyxis on Fedora Linux'],
    ['`lss: command not found`', '`bash: lss: command not found...`'],
    ['Ubuntu bazı kısa adlarla gelir. Örnek: `ll`', 'Fedora bazı kısa adlarla gelir. Örnek: `ll`'],
    ['Ubuntu comes with some aliases. Example: `ll`', 'Fedora comes with some aliases. Example: `ll`'],
  ],
};

function retext<X>(x: X, pairs: [string, string][]): X {
  if (typeof x === 'string') return pairs.reduce((s, [a, b]) => s.split(a).join(b), x as string) as X;
  if (Array.isArray(x)) return x.map((y) => retext(y, pairs)) as X;
  if (x && typeof x === 'object') return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, typeof v === 'function' ? v : retext(v, pairs)])) as X;
  return x;
}

/** WSL, Arch and Fedora: no Ubuntu text console here (m25.l1); the package manager lesson stays */
function withoutConsole(ms: Module[]): Module[] {
  return ms.map((m) => (m.id === 'm25' ? { ...m, title: { tr: 'Paket yöneticileri', en: 'Package managers' }, lessons: m.lessons.filter((l) => l.id !== 'm25.l1') } : m));
}

// ---------------------------------------------------------------- lessons of the other paths
// They load when a path needs them (smaller first download): loadLessons() before modulesFor().
type Sets = 'CMD' | 'SH' | 'FISH' | 'NU' | 'WSL' | 'GITBASH' | 'WINDOWS' | 'FREEBSD' | 'TCSH' | 'OPENBSD' | 'ALPINE';
const L: Partial<Record<Sets, Module[]>> = {};
const LOADERS: Partial<Record<Track, () => Promise<unknown>>> = {
  cmd: () => import('./cmd').then((m) => (L.CMD = m.CMD)),
  sh: () => import('./sh').then((m) => (L.SH = m.SH)),
  fish: () => import('./fish').then((m) => (L.FISH = m.FISH)),
  nu: () => import('./nu').then((m) => (L.NU = m.NU)),
  wsl: () => import('./winbash').then((m) => Object.assign(L, { WSL: m.WSL, GITBASH: m.GITBASH })),
  gitbash: () => import('./winbash').then((m) => Object.assign(L, { WSL: m.WSL, GITBASH: m.GITBASH })),
  windows: () => import('./windows').then((m) => (L.WINDOWS = m.WINDOWS)),
  freebsd: () => import('./bsd').then((m) => Object.assign(L, { FREEBSD: m.FREEBSD, TCSH: m.TCSH })),
  tcsh: () => import('./bsd').then((m) => Object.assign(L, { FREEBSD: m.FREEBSD, TCSH: m.TCSH })),
  openbsd: () => import('./obsd').then((m) => Object.assign(L, { OPENBSD: m.OPENBSD, ALPINE: m.ALPINE })),
  alpine: () => import('./obsd').then((m) => Object.assign(L, { OPENBSD: m.OPENBSD, ALPINE: m.ALPINE })),
};

export async function loadLessons(track: Track): Promise<void> {
  await LOADERS[track]?.();
}

export async function loadAllLessons(): Promise<void> {
  await Promise.all(Object.values(LOADERS).map((f) => f!()));
}

function got(name: Sets): Module[] {
  const m = L[name];
  if (!m) throw new Error(`the lessons ${name} are not loaded`);
  return m;
}

export function modulesFor(os: Track): Module[] {
  if (os === 'openbsd') return got('OPENBSD');
  if (os === 'alpine') return got('ALPINE');
  if (os === 'freebsd') return got('FREEBSD');
  if (os === 'tcsh') return got('TCSH');
  if (os === 'arch' || os === 'fedora') {
    // the apt lesson (m11) is replaced by the distribution's own package manager; their own differences module replaces m26
    const linux = withoutConsole(retext(modulesFor('linux').filter((m) => m.id !== 'm11' && m.id !== 'm26'), DISTRO_TEXT[os]));
    // Arch has no cron by default (cronie is a separate package): no crontab lesson there
    const own = os === 'arch' ? linux.map((m) => ({ ...m, lessons: m.lessons.filter((l) => l.id !== 'm12.l4') })) : linux;
    return os === 'arch' ? [...ARCH, ARCH_DIFF, ...own] : [...FEDORA, FEDORA_DIFF, ...own];
  }
  if (os === 'nu') return got('NU');
  if (os === 'gitbash') return got('GITBASH');
  if (os === 'wsl') return [...got('WSL'), ...withoutConsole(modulesFor('linux'))];
  if (os === 'cmd') return got('CMD');
  if (os === 'sh') return got('SH');
  if (os === 'fish') return got('FISH');
  if (os === 'windows') return got('WINDOWS');
  return CURRICULUM.filter((m) => !m.only || m.only === os).map((m) => ({ ...m, lessons: m.lessons.filter((l) => !l.only || l.only === os) }));
}
