// The cmd path: the Windows Command Prompt (cmd.exe), from the first command to batch files.
import type { Module, Step, CheckCtx } from './types';
import type { T } from '../i18n';
import type { VFS } from '../shell/vfs';
import { logsPractice } from './practice';

const t = (tr: string, en: string): T => ({ tr, en });
const ex = (tr: string, en: string): Step => ({ kind: 'explain', text: t(tr, en) });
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

/** last command line, normalized (cmd ignores letter case) */
const line = (c: CheckCtx) => (c.last?.line ?? '').trim().replace(/\s+/g, ' ');
const ok = (c: CheckCtx) => c.last?.code === 0;
const lower = (c: CheckCtx) => c.cwd.toLowerCase();
const out = (c: CheckCtx) => c.last?.out ?? '';

const files = (fs: VFS, home: string, map: Record<string, string>) => {
  for (const [p, content] of Object.entries(map)) {
    const full = `${home}/${p}`;
    fs.mkdir(full.slice(0, full.lastIndexOf('/')), true);
    fs.writeFile(full, content);
  }
};

const LOG = `2026-12-01 09:00:01 INFO  server started
2026-12-01 09:05:13 WARN  disk usage 81%
2026-12-01 09:07:44 ERROR database connection failed
2026-12-01 09:07:46 INFO  database connected
2026-12-01 10:12:09 WARN  slow request: /api/users 2300ms
2026-12-01 11:40:00 ERROR file not found: logo.png
2026-12-01 12:00:00 INFO  backup completed
`.replace(/\n/g, '\r\n');

export const CMD: Module[] = [
  // ------------------------------------------------------------ 0
  {
    id: 'c0',
    title: t('Komut İstemi\'ne giriş', 'Getting started with the Command Prompt'),
    lessons: [
      {
        id: 'c0.l1',
        title: t('İlk komutun', 'Your first command'),
        steps: [
          ex(
            'Bu pencerede **Komut İstemi** (Command Prompt) çalışıyor. Programın adı **cmd.exe**. cmd bir **kabuk** (shell): yazdığın komutu okur ve çalıştırır.\n\ncmd, MS-DOS\'tan gelen eski Windows kabuğudur. Yeni işler için Microsoft PowerShell\'i önerir. Ama cmd her Windows\'ta var ve birçok kılavuz, betik ve kurulum talimatı onu kullanır.\n\nAçmak için: Başlat\'a tıkla, `cmd` yaz ve Enter tuşuna bas. Windows 11\'de cmd, **Windows Terminal** içinde açılır.\n\nBurada yaptığın hiçbir şey kendi bilgisayarına zarar vermez.',
            'The **Command Prompt** runs in this window. The program is **cmd.exe**. cmd is a **shell**: it reads the command you type and runs it.\n\ncmd is the old Windows shell that comes from MS-DOS. For new work, Microsoft recommends PowerShell. But cmd is on every Windows PC, and many guides, scripts and install steps use it.\n\nTo open it: click Start, type `cmd` and press Enter. On Windows 11, cmd opens in **Windows Terminal**.\n\nNothing you do here can harm your own computer.',
          ),
          ex(
            'Satırın başındaki `C:\\Users\\{user}>` yazısı **istem** (prompt). İstem, cmd\'nin komut beklediğini gösterir.\n\n- `C:`: sürücü\n- `\\Users\\{user}`: bulunduğun klasör\n- `>`: komutu buraya yaz\n\nPowerShell\'in isteminin başında `PS` vardır. cmd\'nin isteminde yoktur.',
            'The text `C:\\Users\\{user}>` at the start of the line is the **prompt**. It shows that cmd waits for a command.\n\n- `C:`: the drive\n- `\\Users\\{user}`: the folder you are in\n- `>`: type your command here\n\nThe PowerShell prompt starts with `PS`. The cmd prompt does not.',
          ),
          ty('ver', '`ver` Windows sürümünü gösterir. Terminale tıkla, şunu yaz ve Enter tuşuna bas:', '`ver` shows the Windows version. Click the terminal, type this and press Enter:'),
          ty('echo Merhaba', '`echo` ekrana yazı yazar.', '`echo` prints text on the screen.', ['echo Hello']),
          ex(
            'Her komuttan sonra cmd bir **boş satır** bırakır, sonra yeni istemi yazar. Bu cmd\'nin normal görünümüdür.',
            'After each command, cmd leaves an **empty line** and then writes the new prompt. This is how cmd normally looks.',
          ),
          task(
            '`echo` ile kendi adını ekrana yazdır.',
            'Print your own name with `echo`.',
            (c) => /^echo \S+/i.test(line(c)) && ok(c),
            [['Komut `echo` ile başlar.', 'The command starts with `echo`.'], ['Örnek: `echo Kaan`', 'Example: `echo Kaan`']],
            'echo Kaan',
          ),
          ty('whoami', '`whoami` bilgisayarın adını ve kullanıcı adını yazar: `bilgisayar\\kullanıcı`.', '`whoami` prints the computer name and your user name: `computer\\user`.'),
          ty('cls', '`cls` ekranı temizler (clear screen).', '`cls` clears the screen.'),
          quiz(
            "`ver` ne gösterir?",
            "What does `ver` show?",
            [["Windows sürümünü", "The Windows version"], ["Tarihi ve saati", "The date and time"], ["Kullanıcı adını", "The user name"]],
            0,
            "`ver` Windows sürümünü yazar. Kullanıcı adını `whoami` yazar.",
            "`ver` prints the Windows version. `whoami` prints the user name.",
          ),
        ],
      },
      {
        id: 'c0.l2',
        title: t('Hata mesajları ve büyük-küçük harf', 'Error messages and letter case'),
        steps: [
          task(
            'Hata yapmak normaldir. Bilerek yanlış yaz: `dri` yaz ve Enter tuşuna bas.',
            'Making mistakes is normal. Type a wrong command on purpose: type `dri` and press Enter.',
            (c) => /^dri$/i.test(line(c)),
            [['Tam olarak `dri` yaz.', 'Type exactly `dri`.']],
            'dri',
          ),
          ex(
            'cmd şunu yazar: "\'dri\' is not recognized as an internal or external command, operable program or batch file."\n\nAnlamı: "`dri` diye bir iç komut, program veya toplu iş dosyası yok." Harfleri kontrol et. Hata mesajını her zaman oku.',
            'cmd writes: "\'dri\' is not recognized as an internal or external command, operable program or batch file."\n\nIt means: "there is no internal command, program or batch file named `dri`." Check the letters. Always read the error message.',
          ),
          task(
            'cmd büyük ve küçük harfi ayırmaz. `VER` yaz (hepsi büyük harf).',
            'cmd does not care about letter case. Type `VER` (all capitals).',
            (c) => line(c) === 'VER' && ok(c),
            [['Hepsi büyük harf: `VER`', 'All capitals: `VER`']],
            'VER',
          ),
          ex(
            '**İç komut** (internal command) cmd\'nin içindedir: `cd`, `dir`, `echo`, `copy`, `del`. **Dış komut** (external command) ayrı bir programdır: `ping.exe`, `whoami.exe`, `findstr.exe`. Bu programlar `C:\\Windows\\System32` klasöründedir.\n\nİkisini aynı biçimde çalıştırırsın.',
            'An **internal command** is part of cmd: `cd`, `dir`, `echo`, `copy`, `del`. An **external command** is a separate program: `ping.exe`, `whoami.exe`, `findstr.exe`. These programs are in `C:\\Windows\\System32`.\n\nYou run both in the same way.',
          ),
          ty('where whoami', '`where` bir programın yerini gösterir.', '`where` shows where a program is.'),
          quiz(
            '`where dir` ne gösterir?',
            'What does `where dir` show?',
            [['Hiçbir dosya bulamaz, çünkü `dir` cmd\'nin iç komutudur', 'It finds no file, because `dir` is an internal command of cmd'], ['`C:\\Windows\\System32\\dir.exe`', '`C:\\Windows\\System32\\dir.exe`']],
            0,
            '`dir` ayrı bir program değil. cmd onu kendisi çalıştırır. Bu yüzden `where` "INFO: Could not find files" yazar.',
            '`dir` is not a separate program. cmd runs it itself. So `where` writes "INFO: Could not find files".',
          ),
        ],
      },
    ],
  },
  // ------------------------------------------------------------ 1
  {
    id: 'c1',
    title: t('Klasörlerde gezinme', 'Moving around folders'),
    lessons: [
      {
        id: 'c1.l1',
        title: t('Neredeyim, ne var?', 'Where am I, what is here?'),
        steps: [
          ty('cd', '`cd` tek başına bulunduğun klasörü gösterir. Bu senin **ev klasörün**: `C:\\Users\\{user}`.', 'Alone, `cd` shows the folder you are in. This is your **home folder**: `C:\\Users\\{user}`.', ['chdir']),
          ty('dir', '`dir` bu klasördeki dosya ve klasörleri listeler.', '`dir` lists the files and folders in this folder.'),
          ex(
            '`dir` çıktısı:\n- En üstte **sürücü adı** ve **seri numarası**\n- `Directory of`: listelenen klasör\n- Her satırda tarih, saat, `<DIR>` (klasör) veya dosya boyutu (bayt), ad\n- `.` bu klasör, `..` üst klasör demek\n- En altta dosya sayısı, toplam bayt ve diskteki boş yer',
            'The `dir` output:\n- At the top, the **drive name** and **serial number**\n- `Directory of`: the folder in the list\n- Each line: date, time, `<DIR>` (folder) or the file size (bytes), name\n- `.` means this folder, `..` the parent folder\n- At the bottom: the number of files, total bytes and free disk space',
          ),
          ty('cd Documents', '`cd` ile bir klasöre girersin. Documents klasörüne gir. İstemin değiştiğine bak.', 'With `cd` you go into a folder. Go into Documents. Watch the prompt change.', ['cd documents', 'chdir Documents']),
          ty('dir', 'Documents klasörünün içini listele.', 'List the content of Documents.'),
          ty('cd ..', '`..` bir üst klasör demek. Bir üst klasöre dön.', '`..` means the parent folder. Go back up one folder.', ['cd..']),
          task(
            'Sürücünün en üst klasörüne (kök) git. Kök klasör `\\` işaretidir.',
            'Go to the top folder of the drive (the root). The root folder is `\\`.',
            (c) => c.cwd === '/',
            [['`cd \\`', '`cd \\`']],
            'cd \\',
          ),
          task(
            'Ev klasörüne geri dön. cmd\'de `~` yok. Ev klasörünün yolu `%USERPROFILE%` değişkenindedir.',
            'Go back to your home folder. cmd has no `~`. The path of your home folder is in the variable `%USERPROFILE%`.',
            (c) => lower(c) === c.home.toLowerCase(),
            [['`cd %USERPROFILE%`', '`cd %USERPROFILE%`'], ['Tam yol da olur: `cd \\Users\\{user}`', 'The full path also works: `cd \\Users\\{user}`']],
            'cd %USERPROFILE%',
          ),
          ex(
            'Windows yolları ters eğik çizgi `\\` kullanır: `C:\\Users\\{user}\\Documents`.\n\n- **Tam yol**: `C:\\` veya `\\` ile başlar. Her yerden aynı yeri gösterir.\n- **Göreli yol**: bulunduğun klasörden başlar: `Documents`, `..\\Music`.\n\nBaşka sürücüye geçmek için `cd /d D:\\Oyunlar` yaz. `/d` olmadan `cd` sürücüyü değiştirmez.',
            'Windows paths use the backslash `\\`: `C:\\Users\\{user}\\Documents`.\n\n- **Full path**: starts with `C:\\` or `\\`. It points to the same place from anywhere.\n- **Relative path**: starts from the folder you are in: `Documents`, `..\\Music`.\n\nTo go to another drive, type `cd /d D:\\Games`. Without `/d`, `cd` does not change the drive.',
          ),
          quiz(
            "cmd'de ev klasörüne hangi komutla dönersin?",
            "In cmd, which command takes you back to the home folder?",
            [["`cd ~`", "`cd ~`"], ["`cd %USERPROFILE%`", "`cd %USERPROFILE%`"], ["`cd \\`", "`cd \\`"]],
            1,
            "cmd'de `~` yoktur. Ev klasörünün yolu `%USERPROFILE%` değişkenindedir. `cd \\` sürücünün köküne gider.",
            "cmd has no `~`. The path of the home folder is in `%USERPROFILE%`. `cd \\` goes to the root of the drive.",
          ),
        ],
      },
      {
        id: 'c1.l2',
        title: t('dir seçenekleri ve tree', 'dir options and tree'),
        steps: [
          ex(
            'cmd komutlarının seçenekleri `/` ile başlar: `dir /b`. Linux\'ta seçenekler `-` ile başlar: `ls -l`.\n\nBirden çok seçeneği birlikte yazabilirsin: `dir /b /s`.',
            'Options of cmd commands start with `/`: `dir /b`. On Linux, options start with `-`: `ls -l`.\n\nYou can write several options together: `dir /b /s`.',
          ),
          ty('dir /b', '`/b` (bare) sadece adları yazar.', '`/b` (bare) writes only the names.'),
          ty('dir /w', '`/w` (wide) adları yan yana sütunlarda yazar. Köşeli parantez `[ ]` klasör demek.', '`/w` (wide) writes the names side by side in columns. Square brackets `[ ]` mean a folder.'),
          ty('dir /a', '`/a` gizli dosyaları da gösterir. `AppData` ve `NTUSER.DAT` gizlidir.', '`/a` also shows hidden files. `AppData` and `NTUSER.DAT` are hidden.', ['dir /a:h', 'dir /ah']),
          ty('dir *.txt /s', '`*` her ad demek. `/s` alt klasörlere de bakar. Bu komut tüm `.txt` dosyalarını bulur.', '`*` means any name. `/s` also looks in the subfolders. This command finds all `.txt` files.', ['dir /s *.txt']),
          ty('tree /f Documents', '`tree` klasörleri ağaç olarak çizer. `/f` dosyaları da gösterir.', '`tree` draws the folders as a tree. `/f` also shows the files.', ['tree Documents /f']),
          task(
            '`Documents` klasöründeki dosyaları ada göre **ters** sırada listele. Sıra seçeneği `/o`; ters için `-` ekle: `/o:-n`.',
            'List the files in `Documents` by name in **reverse** order. The order option is `/o`; add `-` for reverse: `/o:-n`.',
            (c) => /^dir\b.*\/o:?-n/i.test(line(c)) && /documents/i.test(line(c)) && ok(c),
            [['`dir Documents /o:-n`', '`dir Documents /o:-n`']],
            'dir Documents /o:-n',
          ),
          quiz(
            "`dir /b` ne yazar?",
            "What does `dir /b` print?",
            [["Gizli dosyaları da", "Also the hidden files"], ["Alt klasörlerdeki dosyaları da", "Also the files in the subfolders"], ["Yalnız adları", "Only the names"]],
            2,
            "`/b` (bare) yalnız adları yazar. Gizli dosyalar için `/a`, alt klasörler için `/s` kullanılır.",
            "`/b` (bare) prints only the names. `/a` shows hidden files, `/s` looks in the subfolders.",
          ),
        ],
      },
      {
        id: 'c1.l3',
        title: t('Tab ile tamamlama ve boşluklu adlar', 'Tab completion and names with spaces'),
        steps: [
          ex(
            '**Tab** tuşu dosya ve klasör adını tamamlar. Bu, yazım hatalarını önler.\n\ncmd\'de Tab tuşuna her basışta sıradaki eşleşen ada geçersin. **Shift+Tab** bir öncekine döner.',
            'The **Tab** key completes a file or folder name. This prevents typing mistakes.\n\nIn cmd, each Tab press moves to the next matching name. **Shift+Tab** goes back to the previous one.',
          ),
          key('tab', 'Tab', '`cd Doc` yaz ve **Tab** tuşuna bas. cmd `Documents` yazar.', 'Type `cd Doc` and press **Tab**. cmd writes `Documents`.'),
          key('shift-tab', 'Shift+Tab', 'Satırı Esc ile sil. `dir D` yaz ve birkaç kez **Tab** tuşuna bas: `Desktop`, `Documents`, `Downloads`. Sonra **Shift+Tab** ile geri dön.', 'Delete the line with Esc. Type `dir D` and press **Tab** a few times: `Desktop`, `Documents`, `Downloads`. Then go back with **Shift+Tab**.'),
          ex(
            'Bazı adlarda boşluk vardır: `Saved Games`. cmd boşluğu iki ayrı kelime sayar. Böyle bir adı **tırnak** içine yaz: `"Saved Games"`.\n\nTab tuşu tırnakları kendisi ekler.',
            'Some names have spaces: `Saved Games`. cmd reads a space as a break between two words. Put such a name in **quotes**: `"Saved Games"`.\n\nThe Tab key adds the quotes for you.',
          ),
          task(
            '`Saved Games` klasörüne gir.',
            'Go into the `Saved Games` folder.',
            (c) => lower(c).endsWith('/saved games'),
            [['Tırnak kullan: `cd "Saved Games"`', 'Use quotes: `cd "Saved Games"`'], ['Veya `cd Sav` yaz ve Tab tuşuna bas.', 'Or type `cd Sav` and press Tab.']],
            'cd "Saved Games"',
          ),
          quiz(
            '`copy notlar.txt Yeni Klasor` komutunda sorun ne?',
            'What is wrong with `copy notes.txt New Folder`?',
            [['Hedefte boşluk var; tırnak gerekir: `"Yeni Klasor"`', 'The target has a space; it needs quotes: `"New Folder"`'], ['`copy` iki dosyayı kopyalayamaz', '`copy` cannot copy two files']],
            0,
            'Tırnak olmadan cmd `Yeni` ve `Klasor` adlı iki ayrı parametre görür. `cd` istisnadır: boşluklu adı tırnaksız da kabul eder.',
            'Without quotes, cmd sees two parameters: `New` and `Folder`. `cd` is the exception: it also accepts a name with spaces without quotes.',
          ),
        ],
      },
    ],
  },
  // ------------------------------------------------------------ 2
  {
    id: 'c2',
    title: t('Dosya ve klasör işleri', 'Working with files and folders'),
    lessons: [
      {
        id: 'c2.l1',
        title: t('Klasör ve dosya oluşturma', 'Creating folders and files'),
        steps: [
          ty('md deneme', '`md` (make directory) yeni bir klasör oluşturur. Uzun adı `mkdir`.', '`md` (make directory) creates a new folder. Its long name is `mkdir`.', ['mkdir deneme']),
          ty('cd deneme', 'Yeni klasöre gir.', 'Go into the new folder.'),
          ty('echo Merhaba dunya> selam.txt', '`>` işareti komutun çıktısını ekran yerine bir **dosyaya** yazar. Dosya yoksa oluşur, varsa içi silinip yeniden yazılır.', 'The `>` sign writes the output of a command into a **file** instead of the screen. If the file does not exist, it is created; if it exists, its content is replaced.', ['echo Merhaba dunya > selam.txt', 'echo Hello world> selam.txt', 'echo Hello world > selam.txt']),
          ty('type selam.txt', '`type` bir metin dosyasının içini gösterir.', '`type` shows the content of a text file.'),
          ty('echo ikinci satir>> selam.txt', '`>>` dosyanın sonuna **ekler**. Eski içerik kalır.', '`>>` **adds** to the end of the file. The old content stays.', ['echo ikinci satir >> selam.txt', 'echo second line>> selam.txt', 'echo second line >> selam.txt']),
          ty('type selam.txt', 'Dosyaya yeniden bak. İki satır var.', 'Look at the file again. It has two lines.'),
          ex(
            'Dikkat: `echo merhaba > a.txt` yazarsan `>` işaretinden önceki **boşluk** da dosyaya girer. Bu yüzden ilk örnekte `>` işaretini kelimeye bitişik yazdık.\n\nBoş bir dosya oluşturmak için `type nul > bos.txt` yaz. `nul` hiçbir şey içermeyen özel bir aygıttır.',
            'Note: if you type `echo hello > a.txt`, the **space** before `>` also goes into the file. That is why the first example puts `>` right after the word.\n\nTo create an empty file, type `type nul > empty.txt`. `nul` is a special device that contains nothing.',
          ),
          task(
            '`liste.txt` adlı bir dosya oluştur. İçinde iki satır olsun: `elma` ve `armut`.',
            'Create a file named `liste.txt`. It must have two lines: `elma` and `armut`.',
            (c) => {
              const s = c.read(`deneme/liste.txt`) ?? '';
              return /^elma\s*\r?\narmut\s*\r?\n?$/i.test(s);
            },
            [['Önce `echo elma> liste.txt`', 'First `echo elma> liste.txt`'], ['Sonra `>>` ile ekle: `echo armut>> liste.txt`', 'Then add with `>>`: `echo armut>> liste.txt`']],
            'echo elma> liste.txt\necho armut>> liste.txt',
          ),
          quiz(
            "`echo hello > a.txt` dosyaya ne yazar?",
            "What does `echo hello > a.txt` write to the file?",
            [["`hello`", "`hello`"], ["`hello` ve sonunda bir boşluk", "`hello` and a space at the end"], ["Hiçbir şey", "Nothing"]],
            1,
            "`>` işaretinden önceki boşluk da dosyaya girer. Bu yüzden `echo hello> a.txt` yaz.",
            "The space before `>` also goes into the file. So write `echo hello> a.txt`.",
          ),
        ],
      },
      {
        id: 'c2.l2',
        title: t('Kopyalama, taşıma, ad değiştirme', 'Copying, moving, renaming'),
        cwd: 'Documents',
        steps: [
          ty('copy notes.txt yedek.txt', '`copy kaynak hedef` bir dosyayı kopyalar.', '`copy source target` copies a file.', ['copy notes.txt backup.txt']),
          ty('ren yedek.txt eski.txt', '`ren` (rename) dosyanın adını değiştirir. Uzun adı `rename`.', '`ren` (rename) changes the name of a file. Its long name is `rename`.', ['rename yedek.txt eski.txt', 'ren backup.txt old.txt', 'rename backup.txt old.txt']),
          ty('move eski.txt projects', '`move` bir dosyayı başka klasöre taşır.', '`move` moves a file to another folder.', ['move old.txt projects']),
          ty('dir /b projects', '`projects` klasörüne bak. Dosya orada.', 'Look in the `projects` folder. The file is there.'),
          ty('copy *.txt projects', '`*.txt` tüm `.txt` dosyaları demek. **Joker karakter** (wildcard) ile birçok dosyayı tek komutla kopyalarsın. cmd her dosyanın adını yazar.', '`*.txt` means all `.txt` files. With a **wildcard** you copy many files with one command. cmd writes the name of each file.'),
          task(
            '`todo.txt` dosyasını `..\\Desktop` klasörüne kopyala.',
            'Copy `todo.txt` into the `..\\Desktop` folder.',
            (c) => c.exists('Desktop/todo.txt'),
            [['`copy todo.txt ..\\Desktop`', '`copy todo.txt ..\\Desktop`']],
            'copy todo.txt ..\\Desktop',
          ),
          ex(
            'Hedefte aynı adda bir dosya varsa cmd sorar: "Overwrite ...? (Yes/No/All)". `Y` evet, `N` hayır, `A` hepsi için evet demek. `/y` seçeneği soru sormadan üzerine yazar.\n\nKlasörleri alt klasörleriyle birlikte kopyalamak için `xcopy kaynak hedef /e /i` kullanılır.',
            'If the target already has a file with the same name, cmd asks: "Overwrite ...? (Yes/No/All)". `Y` means yes, `N` no, `A` yes to all. The `/y` option overwrites without a question.\n\nTo copy folders with their subfolders, use `xcopy source target /e /i`.',
          ),
          quiz(
            "Hedefte aynı adlı bir dosya varsa `copy` ne yapar?",
            "What does `copy` do when the target has a file with the same name?",
            [["\"Overwrite ...? (Yes/No/All)\" diye sorar", "It asks \"Overwrite ...? (Yes/No/All)\""], ["Hata verir ve durur", "It gives an error and stops"], ["Dosyaya yeni bir ad verir", "It gives the file a new name"]],
            0,
            "`Y` evet, `N` hayır, `A` hepsine evet demektir. `/y` seçeneği sormadan üzerine yazar.",
            "`Y` means yes, `N` no, `A` yes to all. The `/y` option overwrites without a question.",
          ),
        ],
      },
      {
        id: 'c2.l3',
        title: t('Silme', 'Deleting'),
        setup: (fs, home) => files(fs, home, { 'cop/a.txt': 'a\r\n', 'cop/b.txt': 'b\r\n', 'cop/eski/c.log': 'c\r\n' }),
        steps: [
          ex(
            '**Önemli:** `del` ve `rd` ile silinen dosyalar **Geri Dönüşüm Kutusu\'na gitmez**. Geri alma yoktur. Silmeden önce `dir` ile neyi sildiğini kontrol et.',
            '**Important:** files you delete with `del` and `rd` do **not go to the Recycle Bin**. There is no undo. Before you delete, check with `dir` what you delete.',
          ),
          ty('dir /b cop', '`cop` klasörünün içine bak.', 'Look inside the `cop` folder.'),
          ty('del cop\\a.txt', '`del` bir dosyayı siler. Uzun adı `erase`.', '`del` deletes a file. Its long name is `erase`.', ['erase cop\\a.txt']),
          task(
            '`cop` klasörünü `rd cop` ile silmeyi dene. Hata mesajını oku.',
            'Try to delete the `cop` folder with `rd cop`. Read the error message.',
            (c) => /^(rd|rmdir) cop$/i.test(line(c)),
            [['`rd cop`', '`rd cop`']],
            'rd cop',
          ),
          ex(
            '"The directory is not empty." `rd` (remove directory) yalnız **boş** klasörü siler.\n\n`rd /s` klasörü içindekilerle birlikte siler ve önce sorar. `/q` (quiet) soruyu atlar. `rd /s /q` çok güçlüdür; dikkatli kullan.',
            '"The directory is not empty." `rd` (remove directory) deletes only an **empty** folder.\n\n`rd /s` deletes the folder with its content and asks first. `/q` (quiet) skips the question. `rd /s /q` is very powerful; use it with care.',
          ),
          task(
            '`cop` klasörünü içindekilerle birlikte sil.',
            'Delete the `cop` folder with its content.',
            (c) => !c.exists('cop'),
            [['`/s` gerekir.', 'You need `/s`.'], ['`rd /s /q cop`', '`rd /s /q cop`']],
            'rd /s /q cop',
          ),
          quiz(
            '`del *.*` ne yapar?',
            'What does `del *.*` do?',
            [['Bu klasördeki tüm dosyaları siler (önce sorar)', 'It deletes all files in this folder (it asks first)'], ['Hiçbir şey; `*` bir dosya adı değildir', 'Nothing; `*` is not a file name']],
            0,
            '`*.*` her dosya demek. cmd "Are you sure (Y/N)?" diye sorar. `/q` ile sormaz. Alt klasörleri silmez.',
            '`*.*` means every file. cmd asks "Are you sure (Y/N)?". With `/q` it does not ask. It does not delete subfolders.',
          ),
        ],
      },
      {
        id: 'c2.c1',
        title: t('Uygulama: dağınık indirilenler klasörü', 'Practice: a messy downloads folder'),
        challenge: true,
        setup: (fs, home) => files(fs, home, { 'indirilenler/tatil.jpg': 'jpg', 'indirilenler/deniz.jpg': 'jpg', 'indirilenler/fatura.pdf': 'pdf', 'indirilenler/ozgecmis.pdf': 'pdf', 'indirilenler/kurulum.tmp': 'tmp', 'indirilenler/notlar.txt': 'Toplantı: Cuma 10:00\r\nKonu: bütçe\r\n' }),
        steps: [
          ex(
            'Bu bir **uygulama** dersi. Yeni komut yok. Önceki derslerdeki komutlarla gerçek bir işi kendin yaparsın.\n\nKomutları sen seçersin. Doğru olan, sonuçtur: hangi yoldan gidersen git, sonuç doğruysa görev tamamlanır. İpucu düğmesi 3 denemeden sonra açılır. Önce kendin dene: hatırlamaya çalışmak, öğrendiğini kalıcı yapar.',
            'This is a **practice** lesson. There is no new command. You do a real job yourself with the commands of the earlier lessons.\n\nYou choose the commands. The result is what counts: if the result is correct, the task is complete, whatever way you use. The hint button opens after 3 tries. Try first yourself: the effort to remember makes what you learned stay.',
          ),
          ty('dir indirilenler', 'Önce bak: `indirilenler` klasöründe resimler, belgeler ve gereksiz bir dosya karışık duruyor.', 'Look first: in the `indirilenler` folder, pictures, documents and a file you do not need are mixed.', undefined),
          task(
            '`indirilenler` klasörünün içinde iki klasör oluştur: `resimler` ve `belgeler`.',
            'In the `indirilenler` folder, create two folders: `resimler` and `belgeler`.',
            (c) => c.isDir('indirilenler/resimler') && c.isDir('indirilenler/belgeler'),
            [['Önce `cd indirilenler` ile klasöre gir.', 'First go into the folder with `cd indirilenler`.'], ['`md` bir komutta birden çok ad alır.', '`md` takes many names in one command.']],
            'cd /d %USERPROFILE%\\indirilenler\nmd resimler belgeler',
          ),
          task(
            'İki `.jpg` dosyasını `resimler` klasörüne taşı.',
            'Move the two `.jpg` files into the `resimler` folder.',
            (c) => c.exists('indirilenler/resimler/tatil.jpg') && c.exists('indirilenler/resimler/deniz.jpg') && !c.exists('indirilenler/tatil.jpg') && !c.exists('indirilenler/deniz.jpg'),
            [['Taşımak için `move`. Joker `*` her adla eşleşir: `*.jpg`.', 'Use `move` to move. The wildcard `*` matches any name: `*.jpg`.'], ['`move *.jpg resimler`', '`move *.jpg resimler`']],
            'cd /d %USERPROFILE%\\indirilenler\nmove *.jpg resimler',
          ),
          task(
            'İki `.pdf` dosyasını `belgeler` klasörüne taşı.',
            'Move the two `.pdf` files into the `belgeler` folder.',
            (c) => c.exists('indirilenler/belgeler/fatura.pdf') && c.exists('indirilenler/belgeler/ozgecmis.pdf') && !c.exists('indirilenler/fatura.pdf') && !c.exists('indirilenler/ozgecmis.pdf'),
            [['Bir önceki görevle aynı yol.', 'The same way as the task before.'], ['`move *.pdf belgeler`', '`move *.pdf belgeler`']],
            'cd /d %USERPROFILE%\\indirilenler\nmove *.pdf belgeler',
          ),
          task(
            'Gereksiz `kurulum.tmp` dosyasını sil. Başka bir şeyi silme.',
            'Remove the file `kurulum.tmp` that you do not need. Do not remove anything else.',
            (c) => !c.exists('indirilenler/kurulum.tmp') && c.exists('indirilenler/notlar.txt') && c.isDir('indirilenler/resimler') && c.isDir('indirilenler/belgeler'),
            [['Silmek için `del`. Geri dönüşüm kutusu yoktur: adı dikkatli yaz.', 'Use `del` to remove. There is no Recycle Bin: write the name carefully.'], ['`del kurulum.tmp`', '`del kurulum.tmp`']],
            'cd /d %USERPROFILE%\\indirilenler\ndel kurulum.tmp',
          ),
          task(
            '`notlar.txt` dosyasının bir kopyasını ev klasörüne `toplanti.txt` adıyla koy. Asıl dosya yerinde kalsın.',
            'Put a copy of `notlar.txt` into the home folder with the name `toplanti.txt`. The original file stays where it is.',
            (c) => c.read('toplanti.txt') === 'Toplantı: Cuma 10:00\r\nKonu: bütçe\r\n' && c.exists('indirilenler/notlar.txt'),
            [['Kopyalamak için `copy`. Ev klasörü `%USERPROFILE%` değişkenindedir.', 'Use `copy` to copy. The home folder is in the variable `%USERPROFILE%`.'], ['`copy notlar.txt %USERPROFILE%\\toplanti.txt`', '`copy notlar.txt %USERPROFILE%\\toplanti.txt`']],
            'cd /d %USERPROFILE%\\indirilenler\ncopy notlar.txt %USERPROFILE%\\toplanti.txt',
          ),
          quiz(
            '`move *.jpg resimler` komutunda `*.jpg` neyi seçer?',
            'In `move *.jpg resimler`, what does `*.jpg` select?',
            [['Bu klasörde adı `.jpg` ile biten bütün dosyaları', 'All files in this folder whose name ends in `.jpg`'], ['Yalnız `*.jpg` adında bir dosyayı', 'Only a file named `*.jpg`'], ['Bilgisayardaki bütün resimleri', 'All pictures on the computer']],
            0,
            'cmd jokeri `move` içinde açar: `*.jpg`, `.jpg` ile biten bütün adları seçer. Alt klasörlere inmez.',
            'cmd expands the wildcard in `move`: `*.jpg` selects all names that end in `.jpg`. It does not go into subfolders.',
          ),
        ],
      },
    ],
  },
  // ------------------------------------------------------------ 3
  {
    id: 'c3',
    title: t('Yardım ve klavye', 'Help and the keyboard'),
    lessons: [
      {
        id: 'c3.l1',
        title: t('Yardım almak: /? ve help', 'Getting help: /? and help'),
        steps: [
          ty('help', '`help` cmd komutlarının listesini verir. Her satırda bir komut ve kısa açıklaması var.', '`help` gives the list of cmd commands. Each line has a command and a short description.'),
          ty('dir /?', 'Her komutun yardımı `/?` ile açılır. `dir` seçeneklerini oku.', 'Each command opens its help with `/?`. Read the `dir` options.'),
          ty('help copy', '`help komut` da aynı yardımı verir.', '`help command` gives the same help.'),
          ex(
            'Yardım metninde:\n- `[ ]` içindeki kısımlar isteğe bağlıdır.\n- `|` "veya" demek: `[/Y | /-Y]`.\n- Büyük harfle yazılan komut adı küçük harfle de çalışır.',
            'In the help text:\n- Parts in `[ ]` are optional.\n- `|` means "or": `[/Y | /-Y]`.\n- Command names in capitals also work in lowercase.',
          ),
          task(
            '`find` komutunun yardımını aç.',
            'Open the help of the `find` command.',
            (c) => /^(find \/\?|help find)$/i.test(line(c)),
            [['`find /?`', '`find /?`']],
            'find /?',
          ),
          quiz(
            "Yardım metninde `[ ]` içindeki bölüm ne demek?",
            "In the help text, what does a part in `[ ]` mean?",
            [["Zorunlu", "Required"], ["İsteğe bağlı", "Optional"], ["Bir klasör adı", "A folder name"]],
            1,
            "`[ ]` içindeki bölümü yazmak zorunda değilsin. `|` \"veya\" demektir.",
            "You do not have to type a part in `[ ]`. `|` means \"or\".",
          ),
        ],
      },
      {
        id: 'c3.l2',
        title: t('Geçmiş, Esc ve kopyala-yapıştır', 'History, Esc and copy-paste'),
        steps: [
          ty('echo bir', 'Önce bir komut çalıştır.', 'First, run a command.', ['echo one']),
          key('up', '↑', '**Yukarı ok** tuşu bir önceki komutu geri getirir. Bas.', 'The **Up arrow** key brings back the previous command. Press it.'),
          key('escape', 'Esc', '**Esc** tuşu satırın tamamını siler. Satırda yazı varken bas.', 'The **Esc** key deletes the whole line. Press it while the line has text.'),
          ty('doskey /history', '`doskey /history` bu pencerede yazdığın komutları listeler.', '`doskey /history` lists the commands you typed in this window.'),
          ex(
            'Gerçek cmd\'de **F7** tuşu geçmişi bir pencerede gösterir. **F3** son komutu yeniden yazar.\n\ncmd\'de Linux tuşları (Ctrl+A, Ctrl+R, Ctrl+U) çalışmaz.',
            'In the real cmd, the **F7** key shows the history in a window. **F3** writes the last command again.\n\nThe Linux keys (Ctrl+A, Ctrl+R, Ctrl+U) do not work in cmd.',
          ),
          key('copy', 'Ctrl+C', 'Fare ile terminaldeki bir yazıyı seç. Sonra **Ctrl+C** tuşuna bas. Seçim varken Ctrl+C kopyalar.', 'Select some text in the terminal with the mouse. Then press **Ctrl+C**. With a selection, Ctrl+C copies.'),
          key(['paste', 'right-click'], 'Ctrl+V', 'Şimdi **Ctrl+V** ile yapıştır. Sağ tık da olur.', 'Now paste with **Ctrl+V**. A right click also works.'),
          quiz(
            'Seçim **yokken** Ctrl+C ne yapar?',
            'What does Ctrl+C do when there is **no** selection?',
            [['Çalışan komutu durdurur', 'It stops the running command'], ['Hiçbir şey', 'Nothing']],
            0,
            'Seçim yokken Ctrl+C, çalışan komuta "dur" sinyali gönderir. Satırı da iptal eder. cmd `^C` yazar.',
            'Without a selection, Ctrl+C sends a "stop" signal to the running command. It also cancels the line. cmd writes `^C`.',
          ),
        ],
      },
    ],
  },
  // ------------------------------------------------------------ 4
  {
    id: 'c4',
    title: t('Arama, boru ve yönlendirme', 'Search, pipes and redirection'),
    lessons: [
      {
        id: 'c4.l1',
        title: t('find ve findstr', 'find and findstr'),
        setup: (fs, home) => files(fs, home, { 'server.log': LOG }),
        steps: [
          ty('type server.log', '`server.log` bir sunucu kayıt dosyası. İçine bak.', '`server.log` is a server log file. Look inside.'),
          ty('find "ERROR" server.log', '`find "metin" dosya` metni içeren satırları gösterir. Metin **tırnak** içinde olmalı.', '`find "text" file` shows the lines that contain the text. The text must be in **quotes**.'),
          ty('find /c "WARN" server.log', '`/c` (count) satırları yazmaz, sayısını yazar.', '`/c` (count) does not write the lines; it writes how many there are.'),
          ty('findstr /i error server.log', '`findstr` daha güçlüdür. Tırnak gerekmez. `/i` büyük-küçük harfi ayırmaz.', '`findstr` is more powerful. It needs no quotes. `/i` ignores letter case.'),
          ty('findstr /n database server.log', '`/n` satır numaralarını da yazar.', '`/n` also writes the line numbers.'),
          task(
            '`server.log` içinde `INFO` **içermeyen** satırları göster. `find` veya `findstr` için "içermeyen" seçeneği `/v`.',
            'Show the lines in `server.log` that do **not** contain `INFO`. For `find` or `findstr`, "does not contain" is the `/v` option.',
            (c) => /^(find \/v "INFO"|findstr \/v "?INFO"?) server\.log$/i.test(line(c)) && ok(c),
            [['`findstr /v INFO server.log`', '`findstr /v INFO server.log`']],
            'findstr /v INFO server.log',
          ),
          quiz(
            "`find /c \"WARN\" server.log` ne yazar?",
            "What does `find /c \"WARN\" server.log` print?",
            [["`WARN` geçen satırları", "The lines with `WARN`"], ["`WARN` geçen satırların sayısını", "The number of lines with `WARN`"], ["Satır numaralarını", "The line numbers"]],
            1,
            "`/c` (count) satırları değil, sayıyı yazar. Satır numaraları için `findstr /n` kullanılır.",
            "`/c` (count) prints the number, not the lines. `findstr /n` prints line numbers.",
          ),
        ],
      },
      {
        id: 'c4.l2',
        title: t('Boru | ve yönlendirme >', 'Pipe | and redirection >'),
        setup: (fs, home) => files(fs, home, { 'server.log': LOG }),
        steps: [
          ex(
            '**Boru** (pipe) `|` bir komutun çıktısını sonraki komuta verir: `komut1 | komut2`.\n\nBöylece küçük komutları birleştirip büyük işler yaparsın.',
            'The **pipe** `|` gives the output of one command to the next command: `command1 | command2`.\n\nSo you join small commands to do big jobs.',
          ),
          ty('type server.log | find "WARN"', '`type` dosyayı yazar, `find` içinden `WARN` satırlarını seçer.', '`type` writes the file, `find` picks the `WARN` lines from it.'),
          ty('dir /b | sort /r', '`sort` satırları sıralar. `/r` ters sıra demek.', '`sort` sorts lines. `/r` means reverse order.'),
          ty('find "ERROR" server.log > hatalar.txt', '`>` çıktıyı bir dosyaya yazar. Ekranda bir şey görünmez.', '`>` writes the output to a file. Nothing shows on the screen.', ['find "ERROR" server.log> hatalar.txt']),
          ty('type hatalar.txt', 'Dosyaya bak.', 'Look at the file.'),
          ex(
            'Her komutun iki çıktısı vardır:\n- **1** normal çıktı (stdout)\n- **2** hata çıktısı (stderr)\n\n`>` yalnız normal çıktıyı yönlendirir. `2>` hata çıktısını yönlendirir. `2>nul` hataları siler. `>nul 2>&1` her şeyi gizler.',
            'Each command has two outputs:\n- **1** normal output (stdout)\n- **2** error output (stderr)\n\n`>` redirects only the normal output. `2>` redirects the error output. `2>nul` throws errors away. `>nul 2>&1` hides everything.',
          ),
          ty('dir yok.txt 2>nul', 'Bu dosya yok. Hata mesajı gizlenir, başlık görünür.', 'This file does not exist. The error message is hidden; the header shows.', ['dir nope.txt 2>nul']),
          task(
            '`server.log` içindeki `ERROR` satırlarının **sayısını** `sayi.txt` dosyasına yaz.',
            'Write the **number** of `ERROR` lines in `server.log` into the file `sayi.txt`.',
            (c) => /2/.test(c.read('sayi.txt') ?? ''),
            [['Sayı için `find /c` kullan.', 'Use `find /c` for the number.'], ['`find /c "ERROR" server.log > sayi.txt`', '`find /c "ERROR" server.log > sayi.txt`']],
            'find /c "ERROR" server.log > sayi.txt',
          ),
          quiz(
            "`dir yok.txt 2>nul` içinde `2>nul` ne yapar?",
            "In `dir yok.txt 2>nul`, what does `2>nul` do?",
            [["Hata çıktısını gizler", "It hides the error output"], ["Normal çıktıyı gizler", "It hides the normal output"], ["Komutu iki kez çalıştırır", "It runs the command two times"]],
            0,
            "`2` hata çıktısıdır (stderr). `nul` her şeyi atan özel bir aygıttır.",
            "`2` is the error output (stderr). `nul` is a special device that discards everything.",
          ),
        ],
      },
    ],
  },
  // ------------------------------------------------------------ 5
  {
    id: 'c5',
    title: t('Ortam değişkenleri', 'Environment variables'),
    lessons: [
      {
        id: 'c5.l1',
        title: t('%DEĞİŞKEN% okuma ve set', 'Reading %VARIABLE% and set'),
        steps: [
          ty('echo %USERNAME%', 'cmd\'de değişkenin değeri `%AD%` ile okunur. `USERNAME` kullanıcı adındır.', 'In cmd you read a variable with `%NAME%`. `USERNAME` is your user name.'),
          ty('echo %CD%', '`%CD%` bulunduğun klasör demek.', '`%CD%` means the folder you are in.'),
          ty('set U', '`set` tek başına tüm değişkenleri listeler. `set U` adı `U` ile başlayanları listeler.', 'Alone, `set` lists all variables. `set U` lists the ones whose names start with `U`.'),
          ty('set SEHIR=Istanbul', '`set AD=değer` bir değişken oluşturur. `=` işaretinin iki yanına **boşluk koyma**: boşluk da değere girer.', '`set NAME=value` creates a variable. Do **not** put spaces around `=`: the space goes into the value too.', ['set CITY=Istanbul']),
          ty('echo %SEHIR%', 'Değişkeni oku.', 'Read the variable.', ['echo %CITY%']),
          ex(
            '`set` ile oluşturduğun değişken yalnız bu pencerede yaşar. Pencere kapanınca silinir. Kalıcı değişken için `setx` komutu kullanılır.\n\n`PATH` değişkeni cmd\'nin programları aradığı klasörlerin listesidir. Klasörler `;` ile ayrılır.',
            'A variable you create with `set` lives only in this window. When the window closes, it is gone. For a permanent variable, use the `setx` command.\n\nThe `PATH` variable is the list of folders where cmd looks for programs. A `;` separates the folders.',
          ),
          ty('path', '`path` PATH değişkenini gösterir.', '`path` shows the PATH variable.', ['echo %PATH%']),
          task(
            '`AD` adlı bir değişkene kendi adını ver. Sonra `echo` ile değerini yaz.',
            'Give your own name to a variable named `AD`. Then write its value with `echo`.',
            (c) => /^echo %AD%$/i.test(line(c)) && !/%AD%/i.test(out(c)) && out(c).trim().length > 0,
            [['Önce `set AD=Kaan`', 'First `set AD=Kaan`'], ['Sonra `echo %AD%`', 'Then `echo %AD%`']],
            'set AD=Kaan\necho %AD%',
          ),
          quiz(
            "`set SEHIR = Istanbul` yazarsan (`=` çevresinde boşluk) ne olur?",
            "What happens if you type `set SEHIR = Istanbul` (spaces around `=`)?",
            [["Boşluklar değişkenin adına ve değerine girer", "The spaces go into the name and the value of the variable"], ["cmd boşlukları atar", "cmd removes the spaces"], ["cmd hata verir", "cmd gives an error"]],
            0,
            "cmd boşlukları atmaz. Değişkenin adı `SEHIR ` olur ve `%SEHIR%` boş kalır. `=` çevresine boşluk koyma.",
            "cmd keeps the spaces. The name becomes `SEHIR ` and `%SEHIR%` stays empty. Do not put spaces around `=`.",
          ),
        ],
      },
      {
        id: 'c5.l2',
        title: t('set /a ile hesap', 'Arithmetic with set /a'),
        steps: [
          ty('set /a 2+3*4', '`set /a` bir hesap yapar. Çarpma, toplamadan önce yapılır.', '`set /a` does arithmetic. Multiplication comes before addition.'),
          ty('set /a 17/5', 'cmd yalnız **tam sayı** kullanır. Bölmede küsurat atılır.', 'cmd uses only **whole numbers**. Division drops the fraction.'),
          ty('set /a puan=10', 'Sonucu bir değişkene de verebilirsin.', 'You can also give the result to a variable.', ['set /a score=10']),
          ty('set /a puan+=5', '`+=` değişkene ekler. Değişkenin adı `%` olmadan da okunur.', '`+=` adds to the variable. In `set /a`, you can read a variable without `%`.', ['set /a score+=5']),
          task(
            '`puan` değişkenini 3 ile çarp. `*=` kullan.',
            'Multiply the variable `puan` by 3. Use `*=`.',
            (c) => /^set \/a "?puan\*=3"?$/i.test(line(c)) && out(c).trim() === '45',
            [['`set /a puan*=3`', '`set /a puan*=3`']],
            'set /a puan*=3',
          ),
          quiz(
            "`set /a 17/5` ne yazar?",
            "What does `set /a 17/5` print?",
            [["`3.4`", "`3.4`"], ["`3`", "`3`"], ["`4`", "`4`"]],
            1,
            "cmd yalnız tam sayı kullanır. Bölme kesirli kısmı atar; yuvarlamaz.",
            "cmd uses only whole numbers. Division drops the fraction; it does not round.",
          ),
        ],
      },
    ],
  },
  // ------------------------------------------------------------ 6
  {
    id: 'c6',
    title: t('Komut zincirleri ve hata kodları', 'Command chains and exit codes'),
    lessons: [
      {
        id: 'c6.l1',
        title: t('& && ||', '& && ||'),
        steps: [
          ex(
            'Birden çok komutu tek satırda çalıştırabilirsin:\n- `a & b`: önce `a`, sonra her durumda `b`\n- `a && b`: `b` yalnız `a` **başarılı** olursa çalışır\n- `a || b`: `b` yalnız `a` **başarısız** olursa çalışır',
            'You can run several commands on one line:\n- `a & b`: first `a`, then `b` in every case\n- `a && b`: `b` runs only if `a` **succeeds**\n- `a || b`: `b` runs only if `a` **fails**',
          ),
          ty('echo bir & echo iki', '`&` ile iki komut.', 'Two commands with `&`.', ['echo one & echo two']),
          ty('cd yok && echo girildi', 'Bu klasör yok. `cd` başarısız olur, `echo` çalışmaz.', 'This folder does not exist. `cd` fails, so `echo` does not run.', ['cd nope && echo girildi', 'cd yok && echo done', 'cd nope && echo done']),
          ty('cd yok || echo bulunamadi', '`||` hata olunca çalışır.', '`||` runs when there is an error.', ['cd nope || echo bulunamadi', 'cd yok || echo not found', 'cd nope || echo not found']),
          ex(
            'Her komut bitince bir **çıkış kodu** (exit code) bırakır. `0` başarı demek. `0` dışındaki sayılar hata demek.\n\ncmd son hata kodunu `%ERRORLEVEL%` değişkeninde tutar.',
            'Each command leaves an **exit code** when it ends. `0` means success. Any other number means an error.\n\ncmd keeps the last error code in the `%ERRORLEVEL%` variable.',
          ),
          ty('dir yok.txt', 'Olmayan bir dosyayı listele.', 'List a file that does not exist.', ['dir nope.txt']),
          ty('echo %ERRORLEVEL%', 'Hata kodunu yaz. `1` görürsün.', 'Write the error code. You see `1`.'),
          task(
            'Tek satırda: `Documents\\notes.txt` dosyasını bulunduğun klasöre (`.`) kopyala; kopyalama **başarılı olursa** `tamam` yaz.',
            'On one line: copy `Documents\\notes.txt` into the folder you are in (`.`); **if the copy succeeds**, write `tamam`.',
            (c) => /&&\s*echo tamam/i.test(line(c)) && /tamam/i.test(out(c)) && c.exists('notes.txt'),
            [['`copy ... && echo tamam`', '`copy ... && echo tamam`'], ['`copy Documents\\notes.txt . && echo tamam`', '`copy Documents\\notes.txt . && echo tamam`']],
            'copy Documents\\notes.txt . && echo tamam',
          ),
          quiz(
            "`a && b` içinde `b` ne zaman çalışır?",
            "In `a && b`, when does `b` run?",
            [["`a` başarısız olursa", "If `a` fails"], ["Her durumda", "In every case"], ["`a` başarılı olursa", "If `a` succeeds"]],
            2,
            "`&&` başarıda, `||` hatada, `&` her durumda çalıştırır.",
            "`&&` runs on success, `||` on error, `&` in every case.",
          ),
        ],
      },
      {
        id: 'c6.l2',
        title: t('if ile karar', 'Decisions with if'),
        steps: [
          ty('if exist Documents echo var', '`if exist yol komut`: yol varsa komutu çalıştırır.', '`if exist path command`: runs the command if the path exists.', ['if exist Documents echo yes']),
          ty('if not exist Oyunlar echo yok', '`not` koşulu ters çevirir.', '`not` reverses the condition.', ['if not exist Games echo no']),
          ty('if /i "%USERNAME%"=="{user}" echo merhaba', '`==` iki metni karşılaştırır. `/i` büyük-küçük harfi ayırmaz. Değişkeni tırnak içine al: değişken boşsa da komut bozulmaz.', '`==` compares two texts. `/i` ignores letter case. Put the variable in quotes: then the command works even when the variable is empty.', ['if /i "%USERNAME%"=="{user}" echo hello']),
          ex(
            'Diğer karşılaştırmalar: `EQU` (eşit), `NEQ` (eşit değil), `LSS` (küçük), `LEQ`, `GTR` (büyük), `GEQ`. Sayılarda bunları kullan: `if %puan% GTR 50 echo gecti`.\n\n`else` için parantez gerekir: `if exist a.txt (echo var) else (echo yok)`.',
            'Other comparisons: `EQU` (equal), `NEQ` (not equal), `LSS` (less), `LEQ`, `GTR` (greater), `GEQ`. Use them for numbers: `if %score% GTR 50 echo passed`.\n\n`else` needs parentheses: `if exist a.txt (echo yes) else (echo no)`.',
          ),
          task(
            '`if` ile kontrol et: `Music\\playlist.txt` varsa `bulundu`, yoksa `yok` yaz. `else` kullan.',
            'Check with `if`: if `Music\\playlist.txt` exists, write `bulundu`, else write `yok`. Use `else`.',
            (c) => /^if exist .*else/i.test(line(c)) && /bulundu/.test(out(c)),
            [['Parantez kullan.', 'Use parentheses.'], ['`if exist Music\\playlist.txt (echo bulundu) else (echo yok)`', '`if exist Music\\playlist.txt (echo bulundu) else (echo yok)`']],
            'if exist Music\\playlist.txt (echo bulundu) else (echo yok)',
          ),
          quiz(
            "`if %score% GTR 50 echo passed` içinde `GTR` ne demek?",
            "In `if %score% GTR 50 echo passed`, what does `GTR` mean?",
            [["Büyüktür", "Greater than"], ["Küçüktür", "Less than"], ["Eşittir", "Equal"]],
            0,
            "`GTR` büyüktür, `LSS` küçüktür, `EQU` eşittir demektir.",
            "`GTR` means greater than, `LSS` less than, `EQU` equal.",
          ),
        ],
      },
    ],
  },
  // ------------------------------------------------------------ 7
  {
    id: 'c7',
    title: t('Toplu iş dosyaları (.bat)', 'Batch files (.bat)'),
    lessons: [
      {
        id: 'c7.l1',
        title: t('İlk .bat dosyan', 'Your first .bat file'),
        steps: [
          ex(
            '**Toplu iş dosyası** (batch file) komutları sırayla çalıştıran bir metin dosyasıdır. Uzantısı `.bat` veya `.cmd`. Adını yazınca cmd içindeki komutları çalıştırır.\n\nNormalde dosyayı Not Defteri ile yazarsın. Burada `echo` ve `>>` ile satır satır yazacağız.',
            'A **batch file** is a text file that runs commands in order. Its extension is `.bat` or `.cmd`. When you type its name, cmd runs the commands in it.\n\nNormally you write the file in Notepad. Here we write it line by line with `echo` and `>>`.',
          ),
          ty('echo @echo off> selam.bat', 'İlk satır: `@echo off`. Bu satır, cmd\'nin her komutu ekrana yazmasını kapatır. `@` bu satırın kendisini de gizler.', 'First line: `@echo off`. It stops cmd from showing each command on the screen. `@` also hides this line itself.', ['echo @echo off > selam.bat']),
          ty('echo echo Merhaba %1> selam.bat', 'Hata! `>` dosyanın içini sildi. Yanlışlıkla `>` yazınca ne olduğunu görmek için bunu bilerek yazıyoruz.', 'Mistake! `>` replaced the content of the file. We do this on purpose so you see what a wrong `>` does.', ['echo echo Merhaba %1 > selam.bat']),
          ty('type selam.bat', 'Dosyada yalnız ikinci satır kaldı.', 'Only the second line is left in the file.'),
          ty('echo @echo off> selam.bat', 'Dosyayı baştan yaz.', 'Write the file again from the start.', ['echo @echo off > selam.bat']),
          ty('echo echo Merhaba %1>> selam.bat', 'Bu kez `>>` ile ekle. `%1` dosyaya verilen **ilk parametre** demek.', 'This time add with `>>`. `%1` means the **first parameter** given to the file.', ['echo echo Merhaba %1 >> selam.bat']),
          ty('selam Kaan', 'Dosyayı çalıştır. Uzantıyı yazmana gerek yok. `Kaan` burada `%1` olur.', 'Run the file. You do not need to type the extension. Here `Kaan` becomes `%1`.', ['selam.bat Kaan', 'selam {user}', 'selam.bat {user}']),
          task(
            '`selam.bat` dosyasını kendi adınla çalıştır.',
            'Run `selam.bat` with your own name.',
            (c) => /^selam(\.bat)? \S+/i.test(line(c)) && /Merhaba \S+/.test(out(c)),
            [['`selam Ayse`', '`selam Ayse`']],
            'selam Ayse',
          ),
          quiz(
            "Bir `.bat` dosyasının başındaki `@echo off` ne yapar?",
            "What does `@echo off` at the start of a `.bat` file do?",
            [["Komutların ekranda gösterilmesini durdurur", "It stops cmd from showing each command on the screen"], ["`echo` komutunun çıktısını gizler", "It hides the output of the `echo` command"], ["Ekranı temizler", "It clears the screen"]],
            0,
            "`echo` yine metin yazar. Yalnız komut satırlarının kendisi ekranda görünmez. `@` bu satırı da gizler.",
            "`echo` still prints text. Only the command lines themselves are not shown. `@` also hides this line.",
          ),
        ],
      },
      {
        id: 'c7.l2',
        title: t('for döngüsü', 'The for loop'),
        cwd: 'Documents',
        steps: [
          ty('for %f in (*.txt) do @echo %f', '`for` bir listedeki her öğe için komutu çalıştırır. `%f` sıradaki öğedir. `@` her komutun ekrana yazılmasını gizler.', '`for` runs the command for each item in a list. `%f` is the current item. `@` hides the echo of each command.'),
          ty('for /l %i in (1,1,5) do @echo %i', '`/l` sayı sayar: `(başlangıç,adım,bitiş)`.', '`/l` counts numbers: `(start,step,end)`.'),
          ty('for /d %d in (*) do @echo %d', '`/d` yalnız klasörleri alır.', '`/d` takes only folders.'),
          ty('for /f "tokens=1" %a in (todo.txt) do @echo %a', '`/f` bir dosyayı satır satır okur. `tokens=1` her satırın ilk kelimesini alır.', '`/f` reads a file line by line. `tokens=1` takes the first word of each line.'),
          ex(
            '**Önemli:** `.bat` dosyasının içinde `%f` yerine `%%f` yazılır. Komut satırında tek `%`, dosyada çift `%%`.',
            '**Important:** inside a `.bat` file, write `%%f` instead of `%f`. One `%` on the command line, two `%%` in a file.',
          ),
          task(
            '`for /l` ile 10, 20, 30 sayılarını alt alta yaz.',
            'With `for /l`, write the numbers 10, 20, 30 one under the other.',
            (c) => /^for \/l/i.test(line(c)) && /10\s+20\s+30/.test(out(c).replace(/\r/g, '').replace(/\n[^\n]*>[^\n]*\n/g, '\n')),
            [['`(10,10,30)`', '`(10,10,30)`'], ['`for /l %i in (10,10,30) do @echo %i`', '`for /l %i in (10,10,30) do @echo %i`']],
            'for /l %i in (10,10,30) do @echo %i',
          ),
          quiz(
            "Bir `.bat` dosyasının içinde `for` değişkeni nasıl yazılır?",
            "How do you write the `for` variable inside a `.bat` file?",
            [["`%f`", "`%f`"], ["`%%f`", "`%%f`"], ["`$f`", "`$f`"]],
            1,
            "Komut satırında tek `%`, dosyada iki `%%` yazılır.",
            "One `%` on the command line, two `%%` in a file.",
          ),
        ],
      },
    ],
  },
  // ------------------------------------------------------------ 8
  {
    id: 'c8',
    title: t('Sistem, ağ ve programlar', 'System, network and programs'),
    lessons: [
      {
        id: 'c8.l1',
        title: t('Sistem ve ağ bilgisi', 'System and network information'),
        steps: [
          ty('hostname', '`hostname` bilgisayarın adını yazar.', '`hostname` prints the computer name.'),
          ty('systeminfo', '`systeminfo` Windows sürümünü, bellek miktarını ve daha fazlasını gösterir.', '`systeminfo` shows the Windows version, the memory size and more.'),
          ty('ipconfig', '`ipconfig` ağ ayarlarını gösterir. **IPv4 Address** bu bilgisayarın yerel ağdaki adresidir. **Default Gateway** genelde modemin adresidir.', '`ipconfig` shows the network settings. **IPv4 Address** is the address of this computer in the local network. **Default Gateway** is usually the address of the router.'),
          ty('ping -n 2 example.com', '`ping` bir bilgisayarın cevap verip vermediğini ölçer. Windows\'ta `ping` 4 kez dener ve durur. `-n 2` iki kez dener.', '`ping` checks whether another computer answers. On Windows, `ping` tries 4 times and stops. `-n 2` tries two times.'),
          ex(
            '`time=12ms` cevabın kaç milisaniyede geldiğini gösterir. "Request timed out" cevap gelmediği demek.\n\n`ping -t` durmadan dener. Durdurmak için **Ctrl+C** tuşuna bas.',
            '`time=12ms` shows how many milliseconds the answer took. "Request timed out" means no answer came.\n\n`ping -t` tries without end. Press **Ctrl+C** to stop it.',
          ),
          quiz(
            "Windows'ta `ping` kaç kez dener?",
            "On Windows, how many times does `ping` try?",
            [["1 kez", "1 time"], ["Durdurana kadar", "Until you stop it"], ["4 kez", "4 times"]],
            2,
            "Windows `ping` 4 kez dener ve durur. `-n` sayıyı değiştirir. `-t` durdurana kadar dener; Ctrl+C durdurur.",
            "Windows `ping` tries 4 times and stops. `-n` changes the number. `-t` tries until you stop it with Ctrl+C.",
          ),
        ],
      },
      {
        id: 'c8.l2',
        title: t('Çalışan programlar: tasklist ve taskkill', 'Running programs: tasklist and taskkill'),
        steps: [
          ty('tasklist', '`tasklist` çalışan programları (işlemleri) listeler. **PID** her işlemin numarasıdır.', '`tasklist` lists the running programs (processes). **PID** is the number of each process.'),
          ty('start notepad', '`start` bir programı ayrı pencerede açar. Not Defteri\'ni aç.', '`start` opens a program in its own window. Open Notepad.', ['notepad']),
          ty('tasklist /fi "imagename eq notepad.exe"', '`/fi` (filter) listeyi süzer. Yalnız Not Defteri\'ni göster.', '`/fi` (filter) filters the list. Show only Notepad.', ['tasklist /fi "imagename eq Notepad.exe"']),
          task(
            'Not Defteri\'ni `taskkill` ile kapat. `/im` (image name) seçeneğine programın dosya adını ver.',
            'Close Notepad with `taskkill`. Give the program file name to the `/im` (image name) option.',
            (c) => /^taskkill .*\/im "?notepad\.exe"?/i.test(line(c)) && ok(c),
            [['`taskkill /im notepad.exe`', '`taskkill /im notepad.exe`']],
            'taskkill /im notepad.exe',
          ),
          ex(
            '`taskkill /f` programı kaydetme sorusu sormadan zorla kapatır. Kaydedilmemiş iş kaybolur.\n\nTebrikler, cmd yolunu bitirdin. Sonraki adım: aynı işleri **PowerShell** ile yap. "Terminal görünümü" menüsünden Windows Terminal + PowerShell 7\'yi seç.',
            '`taskkill /f` closes a program by force, with no question about saving. Unsaved work is lost.\n\nWell done, you finished the cmd path. Next step: do the same jobs with **PowerShell**. Select Windows Terminal + PowerShell 7 in the "Terminal look" menu.',
          ),
          quiz(
            "`taskkill /f` ne yapar?",
            "What does `taskkill /f` do?",
            [["Programı zorla, kaydetme sorusu olmadan kapatır", "It closes the program by force, with no question about saving"], ["Programı yeniden başlatır", "It restarts the program"], ["Çalışan programları listeler", "It lists the running programs"]],
            0,
            "`/f` zorla demektir. Kaydedilmemiş iş kaybolur. Programları `tasklist` listeler.",
            "`/f` means by force. Unsaved work is lost. `tasklist` lists the programs.",
          ),
        ],
      },
    ],
  },
];
CMD.find((m) => m.id === 'c4')!.lessons.push(
  logsPractice('c4.c1', {
    shell: 'cmd',
    tools: { tr: '`findstr`, `find`, yönlendirme (`>`, `<`), boru (`|`) ve joker (`*`)', en: '`findstr`, `find`, redirection (`>`, `<`), the pipe (`|`) and wildcards (`*`)' },
    crlf: true,
    cd: 'cd /d %USERPROFILE%\\kayitlar',
    archive: { hint: { tr: '`copy` jokeri anlar: `*.log`, `.log` ile biten bütün adları seçer.', en: '`copy` understands wildcards: `*.log` selects all names that end in `.log`.' }, sol: 'md arsiv\ncopy *.log arsiv' },
    count: { hint: { tr: '`find /c` eşleşen satırları sayar. `<` dosyayı girdi yapar, `>` çıktıyı dosyaya yazar.', en: '`find /c` counts the matching lines. `<` makes the file the input, `>` writes the output into a file.' }, sol: 'find /c "ERROR" < web.log > hata-sayisi.txt' },
    all: { hint: { tr: '`findstr` jokerle birden çok dosyada arar.', en: '`findstr` searches many files with a wildcard.' }, sol: 'findstr ERROR *.log > hatalar.txt' },
    pipe: { hint: { tr: '`type` dosyayı yazar. Boruyla `find /c` içine gönder.', en: '`type` prints the file. Send it through the pipe into `find /c`.' }, sol: 'type web.log | find /c "disk full"', ok: (o) => o.trim() === '2' },
    quiz: {
      text: { tr: '`find /c "ERROR" < web.log` ne yazar?', en: 'What does `find /c "ERROR" < web.log` print?' },
      options: [{ tr: '`ERROR` geçen satırların sayısını', en: 'The number of lines with `ERROR`' }, { tr: '`ERROR` geçen satırları', en: 'The lines with `ERROR`' }, { tr: 'Dosyanın adını', en: 'The name of the file' }],
      answer: 0,
      explain: { tr: '`/c` (count) yalnız sayıyı yazar. `<` ile dosyayı girdi yaptığın için `find` dosya adını da yazmaz.', en: '`/c` (count) prints only the number. Because `<` makes the file the input, `find` does not print the file name.' },
    },
  }),
);

// ================================================================ v1.45b: planned commands that had no lesson
// Added at the end of their modules, so the earlier lesson ids keep their places.
const EXTRA_CMD: Record<string, Module['lessons']> = {
  c2: [
    {
      id: 'c2.l4',
      title: t('Klasör yedeklemek: robocopy', 'Backing up folders: robocopy'),
      steps: [
        ex('`robocopy` (Robust File Copy) klasörleri kopyalar. Biçim:\n\n`robocopy KAYNAK HEDEF [dosyalar] [seçenekler]`\n\n`copy` ve `xcopy` gibi değildir: hedefte aynı olan dosyaları **atlar**, yalnız yeni ve değişen dosyaları kopyalar. Bu yüzden yedek almak için uygundur.', '`robocopy` (Robust File Copy) copies folders. Form:\n\n`robocopy SOURCE TARGET [files] [options]`\n\nIt is not like `copy` and `xcopy`: it **skips** the files that are the same in the target and copies only new and changed files. So it is good for backups.'),
        ty('robocopy Documents yedek /E', '`/E` boş olanlar dahil bütün alt klasörleri kopyalar. Çıktının sonunda bir özet tablo var.', '`/E` copies all subfolders, also the empty ones. At the end of the output there is a summary table.'),
        ex('Özet tablo: `Copied` kopyalanan, `Skipped` aynı olduğu için atlanan, `Extras` hedefte olup kaynakta olmayan öğeleri sayar.', 'The summary table: `Copied` counts what was copied, `Skipped` what was the same and skipped, `Extras` what is in the target but not in the source.'),
        ty('robocopy Documents yedek /E', 'Aynı komutu yeniden çalıştır. Bu kez dosyalar `Skipped` sütununda.', 'Run the same command again. This time the files are in the `Skipped` column.'),
        ty('echo %errorlevel%', 'robocopy\'nin çıkış kodu farklıdır: `0` değişiklik yok, `1` dosya kopyalandı demektir. `8` ve üstü hatadır.', 'The exit code of robocopy is different: `0` means no change, `1` means files were copied. `8` and higher is an error.'),
        task('`Documents` klasörünü `yedek2` klasörüne kopyala, ama yalnız `.txt` dosyalarını. Alt klasörleri de kopyala.', 'Copy the folder `Documents` to the folder `yedek2`, but only the `.txt` files. Copy the subfolders too.', (c) => c.exists('yedek2/notes.txt') && c.exists('yedek2/todo.txt') && !c.exists('yedek2/projects/README.md') && /robocopy/i.test(line(c)), [['Dosya deseni hedeften sonra gelir: `*.txt`', 'The file pattern comes after the target: `*.txt`'], ['`robocopy Documents yedek2 *.txt /S`', '`robocopy Documents yedek2 *.txt /S`']], 'robocopy Documents yedek2 *.txt /S'),
        ex('**Dikkat:** `/MIR` hedefi kaynağın **aynısı** yapar: kaynakta olmayan dosyaları hedeften **siler**. Kaynak ile hedefi karıştırırsan yedeğin silinir. Önce `/L` ile dene: `/L` yalnız listeler, hiçbir şeyi değiştirmez.', '**Careful:** `/MIR` makes the target the **same** as the source: it **deletes** from the target the files that are not in the source. If you mix up the source and the target, the backup is deleted. Try first with `/L`: `/L` only lists and changes nothing.'),
        quiz(
          '`robocopy` bir dosyayı ne zaman atlar?',
          'When does `robocopy` skip a file?',
          [['Hedefte aynı dosya zaten varsa', 'When the same file is already in the target'], ['Dosya büyükse', 'When the file is big'], ['Hiçbir zaman', 'Never']],
          0,
          'Aynı boyut ve tarihli dosya kopyalanmaz. Bu yüzden ikinci yedek çok hızlıdır.',
          'A file with the same size and date is not copied. So the second backup is very fast.',
        ),
      ],
    },
  ],
  c4: [
    {
      id: 'c4.l3',
      title: t('Uzun çıktıyı sayfa sayfa okumak: more', 'Reading long output page by page: more'),
      setup: (fs, home) => files(fs, home, { 'liste.txt': 'elma\r\narmut\r\nkiraz\r\n' }),
      steps: [
        ex('Çıktı ekrana sığmazsa baş kısmı yukarı kayar. `more` çıktıyı **bir ekran** gösterir ve durur. En altta `-- More --` yazar:\n- **Boşluk**: sonraki sayfa\n- **Enter**: sonraki satır\n- **Q**: çıkış', 'When the output does not fit on the screen, the start scrolls up. `more` shows **one screen** of output and stops. At the bottom it shows `-- More --`:\n- **Space**: the next page\n- **Enter**: the next line\n- **Q**: quit'),
        ty('more liste.txt', '`more` bir dosyayı okur. Bu dosya kısa, bu yüzden hemen biter.', '`more` reads a file. This file is short, so it ends at once.'),
        ty('type liste.txt | more', '`more` boru hattının sonunda da çalışır: önceki komutun çıktısını sayfa sayfa gösterir.', '`more` also works at the end of a pipeline: it shows the output of the command before it page by page.'),
        task('`dir /s` çıktısını sayfa sayfa göster.', 'Show the output of `dir /s` page by page.', (c) => /^dir \/s \| more$/i.test(line(c)) && ok(c), [['Boru: `|`', 'The pipe: `|`'], ['`dir /s | more`', '`dir /s | more`']], 'dir /s | more'),
        quiz(
          '`-- More --` görünce bir sonraki sayfaya hangi tuşla geçersin?',
          'When you see `-- More --`, which key goes to the next page?',
          [['Boşluk', 'Space'], ['Esc', 'Esc'], ['Tab', 'Tab']],
          0,
          'Boşluk bir sayfa, Enter bir satır ilerler. Q çıkar.',
          'Space goes one page, Enter one line. Q quits.',
        ),
      ],
    },
  ],
  c7: [
    {
      id: 'c7.l3',
      title: t('Atlamak ve çağırmak: goto ve call', 'Jumping and calling: goto and call'),
      setup: (fs, home) => files(fs, home, {
        'sayac.bat': '@echo off\r\nset /a n=0\r\n:dongu\r\nset /a n+=1\r\necho Tur %n%\r\nif %n% lss 3 goto dongu\r\necho bitti\r\n',
        'alt.bat': '@echo off\r\necho alt betik calisti\r\n',
        'ana.bat': '@echo off\r\nalt.bat\r\necho ana betik devam ediyor\r\n',
      }),
      steps: [
        ex('`:ad` bir **etikettir**: dosyada bir yer adı. `goto ad` bu etikete atlar. `if` ile birlikte bir döngü yapar.', '`:name` is a **label**: the name of a place in the file. `goto name` jumps to this label. Together with `if` it makes a loop.'),
        ty('type sayac.bat', 'Dosyaya bak. `:dongu` etiket, `goto dongu` ona geri atlar.', 'Look at the file. `:dongu` is the label; `goto dongu` jumps back to it.'),
        ty('sayac', 'Çalıştır. `n` 3 olana kadar döner.', 'Run it. It loops until `n` is 3.', ['sayac.bat']),
        ex('`goto :eof` dosyanın sonuna atlar, yani betiği bitirir. Etiket yoksa cmd şunu yazar: `The system cannot find the batch label specified`.', '`goto :eof` jumps to the end of the file, so it ends the script. If the label does not exist, cmd prints: `The system cannot find the batch label specified`.'),
        ty('type ana.bat', '`ana.bat` başka bir betiği, `alt.bat` dosyasını çalıştırır.', '`ana.bat` runs another script, `alt.bat`.'),
        ty('ana', 'Çalıştır ve son satırı ara.', 'Run it and look for the last line.', ['ana.bat']),
        ex('`ana betik devam ediyor` yazılmadı. Bir betik başka bir betiği **`call` olmadan** çalıştırırsa, kontrol geri **gelmez**. `call alt.bat` yazınca alt betik biter ve ana betik devam eder.', '`ana betik devam ediyor` was not printed. When a script runs another script **without `call`**, control does **not** come back. With `call alt.bat`, the other script ends and the first one goes on.'),
        task('`iki.bat` adında bir betik yaz: önce `call` ile `alt.bat` dosyasını çalıştırsın, sonra `bitti` yazsın. Sonra `iki` ile çalıştır.', 'Write a script named `iki.bat`: first it runs `alt.bat` with `call`, then it prints `bitti`. Then run it with `iki`.', (c) => /^iki(\.bat)?$/i.test(line(c)) && /alt betik calisti/.test(out(c)) && /bitti/.test(out(c)), [['Üç satır: `@echo off`, `call alt.bat`, `echo bitti`. İlkini `>`, öbürlerini `>>` ile yaz.', 'Three lines: `@echo off`, `call alt.bat`, `echo bitti`. Write the first with `>`, the others with `>>`.'], ['`echo @echo off> iki.bat`, `echo call alt.bat>> iki.bat`, `echo echo bitti>> iki.bat`, sonra `iki`', '`echo @echo off> iki.bat`, `echo call alt.bat>> iki.bat`, `echo echo bitti>> iki.bat`, then `iki`']], 'echo @echo off> iki.bat\necho call alt.bat>> iki.bat\necho echo bitti>> iki.bat\niki'),
        quiz(
          'Bir `.bat` dosyası başka bir `.bat` dosyasını `call` olmadan çalıştırırsa ne olur?',
          'What happens when a `.bat` file runs another `.bat` file without `call`?',
          [['İkinci dosya biter ve birinciye geri dönülmez', 'The second file ends and control does not come back to the first'], ['İki dosya aynı anda çalışır', 'Both files run at the same time'], ['Hata verir', 'It gives an error']],
          0,
          '`call` dönüş yerini hatırlar. `call` olmadan birinci betiğin kalanı çalışmaz.',
          '`call` remembers where to come back. Without `call`, the rest of the first script does not run.',
        ),
      ],
    },
  ],
};
for (const m of CMD) m.lessons.push(...(EXTRA_CMD[m.id] ?? []));
