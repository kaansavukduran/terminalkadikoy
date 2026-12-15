// The Windows path: PowerShell 7 in Windows Terminal (and Windows PowerShell 5.1).
import type { Module, Step, CheckCtx } from './types';
import type { T } from '../i18n';
import type { VFS } from '../shell/vfs';
import { logsPractice } from './practice';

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

/** last command line, normalized (PowerShell ignores letter case) */
const line = (c: CheckCtx) => (c.last?.line ?? '').trim().replace(/\s+/g, ' ');
const ok = (c: CheckCtx) => c.last?.code === 0;
const ran = (c: CheckCtx, re: RegExp) => c.runs.some((r) => re.test(r.line.trim()) && r.code === 0);
const lower = (c: CheckCtx) => c.cwd.toLowerCase();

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

const LOG = `2026-12-01 09:00:01 INFO  server started
2026-12-01 09:05:13 WARN  disk usage 81%
2026-12-01 09:07:44 ERROR database connection failed
2026-12-01 09:07:46 INFO  database connected
2026-12-01 10:12:09 WARN  slow request: /api/users 2300ms
2026-12-01 11:40:00 ERROR file not found: logo.png
2026-12-01 12:00:00 INFO  backup completed
`;

export const WINDOWS: Module[] = [
  // ------------------------------------------------------------ 0
  {
    id: 'w0',
    title: t('PowerShell\'e giriş', 'Getting started with PowerShell'),
    lessons: [
      {
        id: 'w0.l1',
        title: t('İlk komutun', 'Your first command'),
        steps: [
          ex(
            'Ekrandaki pencere bir **terminal**. İçinde **PowerShell** çalışıyor. PowerShell bir **kabuk** (shell): yazdığın komutu okur ve çalıştırır.\n\nWindows 11\'de Başlat düğmesine sağ tıkla ve **Terminal**\'i seç. **Windows Terminal** açılır. Eski mavi pencere ise **Windows PowerShell 5.1** konsoludur. Sağ üstteki "Terminal görünümü" menüsünden ikisini de seçebilirsin.\n\nBurada yaptığın hiçbir şey kendi bilgisayarına zarar vermez.',
            'The window on the screen is a **terminal**. **PowerShell** runs in it. PowerShell is a **shell**: it reads the command you type and runs it.\n\nOn Windows 11, right-click the Start button and select **Terminal**. **Windows Terminal** opens. The old blue window is the **Windows PowerShell 5.1** console. You can choose either one in the "Terminal look" menu at the top right.\n\nNothing you do here can harm your own computer.',
          ),
          ex(
            'Satırın başındaki `PS C:\\Users\\{user}>` yazısı **istem** (prompt). İstem, PowerShell\'in komut beklediğini gösterir.\n\n- `PS`: PowerShell\n- `C:\\Users\\{user}`: bulunduğun klasör\n- `>`: komutu buraya yaz',
            'The text `PS C:\\Users\\{user}>` at the start of the line is the **prompt**. It shows that PowerShell waits for a command.\n\n- `PS`: PowerShell\n- `C:\\Users\\{user}`: the folder you are in\n- `>`: type your command here',
          ),
          ty('Write-Output "Merhaba"', '`Write-Output` ekrana yazı yazar. Terminale tıkla, şunu yaz ve Enter tuşuna bas:', '`Write-Output` prints text on the screen. Click the terminal, type this and press Enter:', ['Write-Output "Hello"', 'Write-Output Merhaba', 'Write-Output Hello']),
          ex(
            'PowerShell komutlarının adı iki parçadır: **Fiil-İsim** (Verb-Noun).\n\n- `Write-Output`: çıktı **yaz**\n- `Get-Date`: tarihi **al**\n- `Get-ChildItem`: klasörün içindekileri **al**\n\nFiil ne yapılacağını, isim neyin üzerinde çalışılacağını söyler. Bu kural sayesinde komutların adını tahmin edebilirsin.',
            'PowerShell command names have two parts: **Verb-Noun**.\n\n- `Write-Output`: **write** output\n- `Get-Date`: **get** the date\n- `Get-ChildItem`: **get** the items in a folder\n\nThe verb says what to do; the noun says what to work on. With this rule you can guess command names.',
          ),
          ty('Get-Date', '`Get-Date` tarihi ve saati gösterir.', '`Get-Date` shows the date and time.'),
          ty('whoami', '`whoami` bir Windows programıdır. Bilgisayarın adını ve kullanıcı adını yazar: `bilgisayar\\kullanıcı`.', '`whoami` is a Windows program. It prints the computer name and your user name: `computer\\user`.'),
          task(
            '`Write-Output` ile kendi adını ekrana yazdır.',
            'Print your own name with `Write-Output`.',
            (c) => /^write-output \S+/i.test(line(c)) && ok(c),
            [['Komut `Write-Output` ile başlar.', 'The command starts with `Write-Output`.'], ['Örnek: `Write-Output Kaan`', 'Example: `Write-Output Kaan`']],
            'Write-Output Kaan',
          ),
          ty('Clear-Host', '`Clear-Host` ekranı temizler. Kısa adı `cls`.', '`Clear-Host` cleans the screen. Its short name is `cls`.', ['cls', 'clear']),
          quiz(
            "PowerShell komut adları hangi biçimdedir?",
            "What form do PowerShell command names have?",
            [["Fiil-İsim: `Get-Date`", "Verb-Noun: `Get-Date`"], ["İsim-Fiil: `Date-Get`", "Noun-Verb: `Date-Get`"], ["Tek kelime: `getdate`", "One word: `getdate`"]],
            0,
            "PowerShell komutları **Fiil-İsim** biçimindedir: `Get-Date` tarihi **alır**, `Write-Output` çıktı **yazar**.",
            "PowerShell commands have the **Verb-Noun** form: `Get-Date` **gets** the date, `Write-Output` **writes** output.",
          ),
        ],
      },
      {
        id: 'w0.l2',
        title: t('Hata mesajları ve büyük-küçük harf', 'Error messages and letter case'),
        steps: [
          task(
            'Hata yapmak normaldir. Bilerek yanlış yaz: `Get-Dat` yaz ve Enter tuşuna bas.',
            'Making mistakes is normal. Type a wrong command on purpose: type `Get-Dat` and press Enter.',
            (c) => /^get-dat$/i.test(line(c)),
            [['Tam olarak `Get-Dat` yaz.', 'Type exactly `Get-Dat`.']],
            'Get-Dat',
          ),
          ex(
            'PowerShell hatayı **kırmızı** yazar: "The term \'Get-Dat\' is not recognized..." Bu, "böyle bir komut yok" demektir.\n\nHatanın başında komutun adı var. Harfleri kontrol et. Hata mesajını her zaman oku.',
            'PowerShell writes errors in **red**: "The term \'Get-Dat\' is not recognized..." This means "there is no such command".\n\nThe start of the error names the command. Check the letters. Always read the error message.',
          ),
          task(
            'PowerShell büyük ve küçük harfi ayırmaz. `get-date` yaz (hepsi küçük harf).',
            'PowerShell does not care about letter case. Type `get-date` (all lowercase).',
            (c) => line(c) === 'get-date' && ok(c),
            [['Hepsi küçük harf: `get-date`', 'All lowercase: `get-date`']],
            'get-date',
          ),
          quiz(
            'Linux\'ta `LS` çalışmaz, `ls` çalışır. PowerShell\'de `GET-DATE` çalışır mı?',
            'On Linux, `LS` fails and `ls` works. Does `GET-DATE` work in PowerShell?',
            [['Evet, harf büyüklüğü önemli değil', 'Yes, letter case does not matter'], ['Hayır, hata verir', 'No, it gives an error']],
            0,
            'PowerShell komut ve dosya adlarında büyük-küçük harfi ayırmaz. Windows dosya sistemi de ayırmaz: `NOTES.TXT` ile `notes.txt` aynı dosyadır.',
            'PowerShell ignores letter case in command and file names. The Windows file system does too: `NOTES.TXT` and `notes.txt` are the same file.',
          ),
        ],
      },
    ],
  },
  // ------------------------------------------------------------ 1
  {
    id: 'w1',
    title: t('Klasörlerde gezinme', 'Moving around folders'),
    lessons: [
      {
        id: 'w1.l1',
        title: t('Neredeyim, ne var?', 'Where am I, what is here?'),
        steps: [
          ty('Get-Location', '`Get-Location` bulunduğun klasörü gösterir. Bu klasör senin **ev klasörün**: `C:\\Users\\{user}`.', '`Get-Location` shows the folder you are in. This is your **home folder**: `C:\\Users\\{user}`.', ['pwd']),
          ty('Get-ChildItem', '`Get-ChildItem` bu klasördeki dosya ve klasörleri listeler.', '`Get-ChildItem` lists the files and folders in this folder.', ['ls', 'dir', 'gci']),
          ex(
            'Tablonun sütunları:\n- **Mode**: `d` klasör (directory), `a` dosya (archive), `r` salt okunur, `h` gizli\n- **LastWriteTime**: son değişiklik zamanı\n- **Length**: dosya boyutu (bayt)\n- **Name**: ad',
            'The table columns:\n- **Mode**: `d` folder (directory), `a` file (archive), `r` read-only, `h` hidden\n- **LastWriteTime**: when it last changed\n- **Length**: file size (bytes)\n- **Name**: the name',
          ),
          ty('Set-Location Documents', '`Set-Location` başka klasöre geçer. Documents klasörüne gir. İstemin değiştiğine bak.', '`Set-Location` goes to another folder. Go into Documents. Watch the prompt change.', ['cd Documents', 'sl Documents', 'cd documents', 'Set-Location documents']),
          ty('Get-ChildItem', 'Documents klasörünün içini listele.', 'List the content of Documents.', ['ls', 'dir', 'gci']),
          ty('Set-Location ..', '`..` bir üst klasör demek. Bir üst klasöre dön.', '`..` means the parent folder. Go back up one folder.', ['cd ..', 'cd..', 'sl ..']),
          task(
            '`C:\\Windows` klasörüne git. Tam yolu yaz: önce sürücü harfi `C:`, sonra `\\Windows`.',
            'Go to `C:\\Windows`. Type the full path: first the drive letter `C:`, then `\\Windows`.',
            (c) => lower(c) === '/windows',
            [['`Set-Location C:\\Windows`', '`Set-Location C:\\Windows`']],
            'Set-Location C:\\Windows',
          ),
          task(
            'Ev klasörüne geri dön. `~` (tilde) her zaman ev klasörün demek.',
            'Go back to your home folder. `~` (tilde) always means your home folder.',
            (c) => lower(c) === c.home.toLowerCase(),
            [['`Set-Location ~`', '`Set-Location ~`']],
            'Set-Location ~',
          ),
          ex(
            'Windows yolları ters eğik çizgi `\\` kullanır: `C:\\Users\\{user}\\Documents`. Linux ve macOS `/` kullanır. PowerShell iki işareti de kabul eder.\n\n- **Tam yol**: `C:\\` ile başlar. Her yerden aynı yeri gösterir.\n- **Göreli yol**: bulunduğun klasörden başlar: `Documents`, `..\\Music`.',
            'Windows paths use the backslash `\\`: `C:\\Users\\{user}\\Documents`. Linux and macOS use `/`. PowerShell accepts both.\n\n- **Full path**: starts with `C:\\`. It points to the same place from anywhere.\n- **Relative path**: starts from the folder you are in: `Documents`, `..\\Music`.',
          ),
          quiz(
            "`Set-Location ..` ne yapar?",
            "What does `Set-Location ..` do?",
            [["Ev klasörüne gider", "It goes to the home folder"], ["Bir üst klasöre gider", "It goes to the parent folder"], ["Sürücünün köküne gider", "It goes to the root of the drive"]],
            1,
            "`..` bir üst klasör demektir. Ev klasörü `~` ile gösterilir.",
            "`..` means the parent folder. The home folder is `~`.",
          ),
        ],
      },
      {
        id: 'w1.l2',
        title: t('Kısa adlar (alias)', 'Short names (aliases)'),
        steps: [
          ex(
            '`Get-ChildItem` uzun bir ad. PowerShell her sık komut için kısa adlar verir. Bunlara **alias** (takma ad) denir.\n\n- `ls`, `dir`, `gci` → `Get-ChildItem`\n- `cd`, `sl` → `Set-Location`\n- `pwd` → `Get-Location`\n- `cls` → `Clear-Host`\n\n`ls` ve `cd` Linux\'tan, `dir` eski Windows komut isteminden (cmd) gelir.',
            '`Get-ChildItem` is a long name. PowerShell gives short names to common commands. They are called **aliases**.\n\n- `ls`, `dir`, `gci` → `Get-ChildItem`\n- `cd`, `sl` → `Set-Location`\n- `pwd` → `Get-Location`\n- `cls` → `Clear-Host`\n\n`ls` and `cd` come from Linux, `dir` from the old Windows Command Prompt (cmd).',
          ),
          ty('dir', '`dir` yaz. Çıktı `Get-ChildItem` ile aynı.', 'Type `dir`. The output is the same as `Get-ChildItem`.'),
          ty('Get-Alias ls', '`Get-Alias` bir kısa adın gerçek komutunu gösterir.', '`Get-Alias` shows the real command behind a short name.', ['gal ls']),
          task(
            '`cd` kısa adının gerçek komutunu bul.',
            'Find the real command behind the short name `cd`.',
            (c) => /^(get-alias|gal) cd$/i.test(line(c)) && ok(c),
            [['`Get-Alias` kullan.', 'Use `Get-Alias`.'], ['`Get-Alias cd`', '`Get-Alias cd`']],
            'Get-Alias cd',
          ),
          quiz(
            'PowerShell\'de `ls -l` çalışır mı?',
            'Does `ls -l` work in PowerShell?',
            [['Hayır. `ls` burada Get-ChildItem demek; `-l` diye bir parametresi yok', 'No. Here `ls` means Get-ChildItem; it has no `-l` parameter'], ['Evet, Linux ile aynı', 'Yes, the same as Linux']],
            0,
            'Kısa ad sadece komutun adını değiştirir. Parametreler PowerShell\'in kendi parametreleridir: `ls -Force`, `ls -Recurse`.',
            'An alias only changes the command name. The parameters are PowerShell\'s own: `ls -Force`, `ls -Recurse`.',
          ),
          task(
            'Deneyerek gör: `ls -l` yaz. Hata mesajını oku.',
            'See for yourself: type `ls -l`. Read the error message.',
            (c) => /^ls -l$/i.test(line(c)),
            [['Tam olarak `ls -l` yaz.', 'Type exactly `ls -l`.']],
            'ls -l',
          ),
        ],
      },
      {
        id: 'w1.l3',
        title: t('Tab ile tamamlama', 'Completion with Tab'),
        steps: [
          ex(
            '**Tab** tuşu yazdığın komut veya dosya adını tamamlar. Bu, yazım hatalarını önler.\n\nPowerShell\'de Tab tuşuna her basışta sıradaki seçeneğe geçersin. **Shift+Tab** bir önceki seçeneğe döner.',
            'The **Tab** key completes the command or file name you type. This prevents typing mistakes.\n\nIn PowerShell, each Tab press moves to the next choice. **Shift+Tab** goes back to the previous choice.',
          ),
          key('tab', 'Tab', '`Get-Chi` yaz ve **Tab** tuşuna bas. PowerShell `Get-ChildItem` yazar.', 'Type `Get-Chi` and press **Tab**. PowerShell writes `Get-ChildItem`.'),
          task(
            'Tab ile Documents klasörüne gir: `cd Doc` yaz, **Tab** tuşuna bas, sonra Enter.',
            'Go into Documents with Tab: type `cd Doc`, press **Tab**, then Enter.',
            (c) => lower(c).endsWith('/documents'),
            [['`cd Doc` yaz, Tab tuşuna bas. Satır `cd .\\Documents\\` olur.', 'Type `cd Doc`, press Tab. The line becomes `cd .\\Documents\\`.']],
            'cd .\\Documents\\',
          ),
          ex(
            'Tab, adı `.\\Documents\\` olarak yazdı. `.\\` bulunduğun klasör demek. Adda boşluk varsa Tab adı tırnak içine de alır: `\'.\\Saved Games\\\'`.',
            'Tab wrote the name as `.\\Documents\\`. `.\\` means the folder you are in. When a name has a space, Tab also puts it in quotes: `\'.\\Saved Games\\\'`.',
          ),
          quiz(
            "Adında boşluk olan bir klasörü Tab tuşu nasıl yazar?",
            "How does the Tab key write a folder name with a space?",
            [["Adı tırnak içine alır", "It puts the name in quotes"], ["Boşluğu siler", "It removes the space"], ["Hata verir", "It gives an error"]],
            0,
            "Tab adı tırnak içine alır: `'.\\Saved Games\\'`. Tırnak olmasa PowerShell boşluktan sonrasını ayrı bir parametre sayar.",
            "Tab puts the name in quotes: `'.\\Saved Games\\'`. Without quotes, PowerShell reads the part after the space as another parameter.",
          ),
        ],
      },
    ],
  },
  // ------------------------------------------------------------ 2
  {
    id: 'w2',
    title: t('Dosya ve klasör işlemleri', 'Working with files and folders'),
    lessons: [
      {
        id: 'w2.l1',
        title: t('Oluşturmak', 'Creating'),
        cwd: 'Documents',
        steps: [
          ty('New-Item -Name proje -ItemType Directory', '`New-Item` yeni öğe oluşturur. `-ItemType Directory` klasör demek.\n\n`-Name` ve `-ItemType` birer **parametre**. Parametre `-` ile başlar ve komuta bilgi verir.', '`New-Item` creates a new item. `-ItemType Directory` means a folder.\n\n`-Name` and `-ItemType` are **parameters**. A parameter starts with `-` and gives the command information.', ['New-Item proje -ItemType Directory', 'ni proje -ItemType Directory']),
          ty('mkdir resimler', '`mkdir` daha kısa yoldur. O da bir klasör oluşturur.', '`mkdir` is a shorter way. It also creates a folder.', ['md resimler']),
          ty('New-Item -Name not.txt -ItemType File', 'Şimdi boş bir dosya oluştur.', 'Now create an empty file.', ['New-Item not.txt', 'ni not.txt', 'New-Item not.txt -ItemType File']),
          task(
            '`proje` klasörünün içinde `plan.txt` adlı bir dosya oluştur.',
            'Create a file named `plan.txt` inside the `proje` folder.',
            (c) => c.exists('Documents/proje/plan.txt'),
            [['Yol: `proje\\plan.txt`', 'Path: `proje\\plan.txt`'], ['`New-Item proje\\plan.txt`', '`New-Item proje\\plan.txt`']],
            'New-Item proje\\plan.txt',
          ),
          ty('Get-ChildItem proje', 'Kontrol et.', 'Check it.', ['ls proje', 'dir proje', 'gci proje']),
          quiz(
            "`New-Item -Name proje -ItemType Directory` ne oluşturur?",
            "What does `New-Item -Name proje -ItemType Directory` create?",
            [["Boş bir dosya", "An empty file"], ["Bir klasör", "A folder"], ["Bir kısayol", "A shortcut"]],
            1,
            "`-ItemType Directory` klasör demektir. Dosya için `-ItemType File` yazılır. `mkdir` de klasör oluşturur.",
            "`-ItemType Directory` means a folder. For a file, write `-ItemType File`. `mkdir` also creates a folder.",
          ),
        ],
      },
      {
        id: 'w2.l2',
        title: t('Kopyalamak, taşımak, ad değiştirmek', 'Copying, moving, renaming'),
        cwd: 'Documents',
        steps: [
          ty('Copy-Item notes.txt notes-yedek.txt', '`Copy-Item KAYNAK HEDEF` bir dosyayı kopyalar.', '`Copy-Item SOURCE TARGET` copies a file.', ['cp notes.txt notes-yedek.txt', 'copy notes.txt notes-yedek.txt']),
          task(
            '`todo.txt` dosyasını `projects` klasörüne kopyala.',
            'Copy `todo.txt` into the `projects` folder.',
            (c) => c.exists('Documents/projects/todo.txt') && c.exists('Documents/todo.txt'),
            [['Hedef bir klasörse dosya onun içine gider.', 'When the target is a folder, the file goes into it.'], ['`Copy-Item todo.txt projects`', '`Copy-Item todo.txt projects`']],
            'Copy-Item todo.txt projects',
          ),
          ty('Rename-Item notes-yedek.txt eski-notlar.txt', '`Rename-Item` adı değiştirir.', '`Rename-Item` changes the name.', ['ren notes-yedek.txt eski-notlar.txt']),
          task(
            '`eski-notlar.txt` dosyasını `projects` klasörüne taşı. Taşıma, kopyalamadan farklı olarak dosyayı eski yerinden kaldırır.',
            'Move `eski-notlar.txt` into the `projects` folder. Unlike a copy, a move removes the file from its old place.',
            (c) => c.exists('Documents/projects/eski-notlar.txt') && !c.exists('Documents/eski-notlar.txt'),
            [['`Move-Item` kullan.', 'Use `Move-Item`.'], ['`Move-Item eski-notlar.txt projects`', '`Move-Item eski-notlar.txt projects`']],
            'Move-Item eski-notlar.txt projects',
          ),
          quiz(
            "`Move-Item` ile `Copy-Item` arasındaki fark nedir?",
            "What is the difference between `Move-Item` and `Copy-Item`?",
            [["`Move-Item` dosyayı eski yerinden kaldırır", "`Move-Item` removes the file from its old place"], ["`Move-Item` yalnız klasörlerle çalışır", "`Move-Item` works only with folders"], ["Fark yoktur", "There is no difference"]],
            0,
            "Kopyada dosya iki yerde olur. Taşımada dosya yalnız yeni yerdedir.",
            "After a copy, the file is in two places. After a move, the file is only in the new place.",
          ),
        ],
      },
      {
        id: 'w2.l3',
        title: t('Silmek ve joker karakterler', 'Deleting and wildcards'),
        cwd: 'Documents',
        setup: (fs, home) => files(fs, home, { 'Documents/tmp/a.tmp': 'a', 'Documents/tmp/b.tmp': 'b', 'Documents/tmp/keep.txt': 'keep\n', 'Documents/eski/x.txt': 'x\n' }),
        steps: [
          ex(
            '**Dikkat:** `Remove-Item` dosyayı siler. Silinen dosya Geri Dönüşüm Kutusu\'na gitmez. Geri alamazsın.',
            '**Careful:** `Remove-Item` deletes files. Deleted files do not go to the Recycle Bin. You cannot undo it.',
          ),
          ty('Get-ChildItem tmp', '`tmp` klasörüne bak.', 'Look at the `tmp` folder.', ['ls tmp', 'dir tmp', 'gci tmp']),
          ex(
            '`*` bir **joker karakter**dir. "Burada herhangi bir şey olabilir" demektir.\n\n- `*.tmp`: `.tmp` ile biten bütün adlar\n- `rapor*`: `rapor` ile başlayan bütün adlar',
            '`*` is a **wildcard**. It means "anything can be here".\n\n- `*.tmp`: every name that ends with `.tmp`\n- `rapor*`: every name that starts with `rapor`',
          ),
          ty('Remove-Item tmp\\*.tmp -WhatIf', 'Önce `-WhatIf` ile dene. `-WhatIf` ne olacağını gösterir ama hiçbir şeyi silmez.', 'Try it first with `-WhatIf`. `-WhatIf` shows what would happen, but it deletes nothing.', ['rm tmp\\*.tmp -WhatIf', 'del tmp\\*.tmp -WhatIf']),
          task(
            'Şimdi `tmp` klasöründeki bütün `.tmp` dosyalarını gerçekten sil. `keep.txt` kalsın.',
            'Now really delete all `.tmp` files in `tmp`. Keep `keep.txt`.',
            (c) => !c.exists('Documents/tmp/a.tmp') && !c.exists('Documents/tmp/b.tmp') && c.exists('Documents/tmp/keep.txt'),
            [['Aynı komut, `-WhatIf` olmadan.', 'The same command without `-WhatIf`.'], ['`Remove-Item tmp\\*.tmp`', '`Remove-Item tmp\\*.tmp`']],
            'Remove-Item tmp\\*.tmp',
          ),
          task(
            '`eski` klasörünü içindekilerle birlikte sil. İçi dolu klasör için `-Recurse` gerekir.',
            'Delete the `eski` folder with everything in it. A folder with items needs `-Recurse`.',
            (c) => !c.exists('Documents/eski'),
            [['`Remove-Item eski -Recurse`', '`Remove-Item eski -Recurse`']],
            'Remove-Item eski -Recurse',
          ),
          ex(
            '`-Recurse` olmadan PowerShell sorar: "The item at ... has children... Are you sure you want to continue?" `Y` evet, `N` hayır demek. Bu soru seni hatalı silmeye karşı korur.',
            'Without `-Recurse`, PowerShell asks: "The item at ... has children... Are you sure you want to continue?" `Y` means yes, `N` means no. This question protects you from deleting by mistake.',
          ),
          quiz(
            "`Remove-Item tmp\\*.tmp -WhatIf` ne yapar?",
            "What does `Remove-Item tmp\\*.tmp -WhatIf` do?",
            [["Dosyaları Geri Dönüşüm Kutusu'na taşır", "It moves the files to the Recycle Bin"], ["Ne olacağını gösterir, hiçbir şey silmez", "It shows what would happen and deletes nothing"], ["Her dosya için sorar, sonra siler", "It asks for each file, then deletes"]],
            1,
            "`-WhatIf` bir denemedir. `Remove-Item` dosyaları Geri Dönüşüm Kutusu'na göndermez; silme geri alınamaz. Bu yüzden önce `-WhatIf` ile dene.",
            "`-WhatIf` is a dry run. `Remove-Item` does not use the Recycle Bin; you cannot undo it. So try with `-WhatIf` first.",
          ),
        ],
      },
    ],
  },
  // ------------------------------------------------------------ 3
  {
    id: 'w3',
    title: t('Dosya okumak ve yazmak', 'Reading and writing files'),
    lessons: [
      {
        id: 'w3.l1',
        title: t('İçerik komutları', 'Content commands'),
        cwd: 'Documents',
        setup: (fs, home) => files(fs, home, { 'Documents/server.log': LOG }),
        steps: [
          ty('Get-Content notes.txt', '`Get-Content` bir dosyanın içini gösterir. Kısa adları: `cat`, `type`, `gc`.', '`Get-Content` shows the content of a file. Short names: `cat`, `type`, `gc`.', ['cat notes.txt', 'type notes.txt', 'gc notes.txt']),
          ty('Get-Content server.log -Tail 3', '`-Tail 3` sadece son 3 satırı gösterir. Kayıt (log) dosyalarında en yeni satırlar sondadır.', '`-Tail 3` shows only the last 3 lines. In log files, the newest lines are at the end.', ['gc server.log -Tail 3', 'cat server.log -Tail 3']),
          ty('Set-Content alisveris.txt "Ekmek"', '`Set-Content` dosyaya yazar. Dosya yoksa oluşturur. Dosya varsa **içini tamamen değiştirir**.', '`Set-Content` writes to a file. It creates the file if needed. If the file exists, it **replaces all of its content**.'),
          task(
            '`Add-Content` ile `alisveris.txt` dosyasının sonuna `Süt` satırını ekle.',
            'With `Add-Content`, add the line `Süt` to the end of `alisveris.txt`.',
            (c) => /Ekmek\r?\nSüt/.test(c.read('Documents/alisveris.txt') ?? ''),
            [['`Add-Content alisveris.txt "Süt"`', '`Add-Content alisveris.txt "Süt"`']],
            'Add-Content alisveris.txt "Süt"',
          ),
          ty('Get-Content alisveris.txt', 'Kontrol et.', 'Check it.', ['cat alisveris.txt', 'gc alisveris.txt', 'type alisveris.txt']),
          quiz(
            "`Set-Content` var olan bir dosyaya yazarsa ne olur?",
            "What happens when `Set-Content` writes to a file that exists?",
            [["Metni sona ekler", "It adds the text to the end"], ["Dosyanın bütün içeriğini değiştirir", "It replaces all the content of the file"], ["Hata verir", "It gives an error"]],
            1,
            "`Set-Content` içeriği değiştirir. Sona eklemek için `Add-Content` kullan.",
            "`Set-Content` replaces the content. To add to the end, use `Add-Content`.",
          ),
        ],
      },
      {
        id: 'w3.l2',
        title: t('Çıktıyı dosyaya yönlendirmek', 'Sending output to a file'),
        cwd: 'Documents',
        steps: [
          ex(
            '`>` işareti bir komutun çıktısını ekran yerine dosyaya yazar. `>>` dosyanın sonuna ekler.\n\n- `komut > dosya`: dosyayı yeniden yazar\n- `komut >> dosya`: dosyanın sonuna ekler',
            'The `>` sign writes the output of a command to a file instead of the screen. `>>` adds to the end of the file.\n\n- `command > file`: rewrites the file\n- `command >> file`: adds to the end',
          ),
          ty('Get-ChildItem > liste.txt', 'Klasör listesini bir dosyaya kaydet. Ekranda çıktı görünmez.', 'Save the folder list in a file. No output appears on the screen.', ['ls > liste.txt', 'dir > liste.txt']),
          ty('Get-Content liste.txt', 'Dosyanın içinde aynı tablo var.', 'The file holds the same table.', ['cat liste.txt', 'type liste.txt', 'gc liste.txt']),
          task(
            '`Get-Date` çıktısını `liste.txt` dosyasının **sonuna** ekle.',
            'Add the output of `Get-Date` to the **end** of `liste.txt`.',
            (c) => /^get-date >> ?liste\.txt$/i.test(line(c)) && ok(c),
            [['`>>` kullan.', 'Use `>>`.'], ['`Get-Date >> liste.txt`', '`Get-Date >> liste.txt`']],
            'Get-Date >> liste.txt',
          ),
          quiz(
            "`Get-Date >> liste.txt` ne yapar?",
            "What does `Get-Date >> liste.txt` do?",
            [["Dosyayı yeniden yazar", "It rewrites the file"], ["Dosyayı siler", "It deletes the file"], ["Çıktıyı dosyanın sonuna ekler", "It adds the output to the end of the file"]],
            2,
            "`>` dosyayı yeniden yazar. `>>` sona ekler.",
            "`>` rewrites the file. `>>` adds to the end.",
          ),
        ],
      },
      {
        id: 'w3.c1',
        title: t('Uygulama: dağınık indirilenler klasörü', 'Practice: a messy downloads folder'),
        challenge: true,
        setup: (fs, home) => files(fs, home, { 'indirilenler/tatil.jpg': 'jpg', 'indirilenler/deniz.jpg': 'jpg', 'indirilenler/fatura.pdf': 'pdf', 'indirilenler/ozgecmis.pdf': 'pdf', 'indirilenler/kurulum.tmp': 'tmp', 'indirilenler/notlar.txt': 'Toplantı: Cuma 10:00\r\nKonu: bütçe\r\n' }),
        steps: [
          ex(
            'Bu bir **uygulama** dersi. Yeni komut yok. Önceki derslerdeki komutlarla gerçek bir işi kendin yaparsın.\n\nKomutları sen seçersin. Doğru olan, sonuçtur: hangi yoldan gidersen git, sonuç doğruysa görev tamamlanır. İpucu düğmesi 3 denemeden sonra açılır. Önce kendin dene: hatırlamaya çalışmak, öğrendiğini kalıcı yapar.',
            'This is a **practice** lesson. There is no new command. You do a real job yourself with the commands of the earlier lessons.\n\nYou choose the commands. The result is what counts: if the result is correct, the task is complete, whatever way you use. The hint button opens after 3 tries. Try first yourself: the effort to remember makes what you learned stay.',
          ),
          ty('Get-ChildItem indirilenler', 'Önce bak: `indirilenler` klasöründe resimler, belgeler ve gereksiz bir dosya karışık duruyor.', 'Look first: in the `indirilenler` folder, pictures, documents and a file you do not need are mixed.', ['ls indirilenler', 'dir indirilenler', 'gci indirilenler']),
          task(
            '`indirilenler` klasörünün içinde iki klasör oluştur: `resimler` ve `belgeler`.',
            'In the `indirilenler` folder, create two folders: `resimler` and `belgeler`.',
            (c) => c.isDir('indirilenler/resimler') && c.isDir('indirilenler/belgeler'),
            [['Önce `cd indirilenler` ile klasöre gir.', 'First go into the folder with `cd indirilenler`.'], ['`New-Item -ItemType Directory` veya kısa adı `mkdir`. Virgülle iki ad verebilirsin.', '`New-Item -ItemType Directory` or its short name `mkdir`. You can give two names with a comma.']],
            'Set-Location ~\\indirilenler\nmkdir resimler, belgeler',
          ),
          task(
            'İki `.jpg` dosyasını `resimler` klasörüne taşı.',
            'Move the two `.jpg` files into the `resimler` folder.',
            (c) => c.exists('indirilenler/resimler/tatil.jpg') && c.exists('indirilenler/resimler/deniz.jpg') && !c.exists('indirilenler/tatil.jpg') && !c.exists('indirilenler/deniz.jpg'),
            [['Taşımak için `Move-Item`. Joker `*` her adla eşleşir: `*.jpg`.', 'Use `Move-Item` to move. The wildcard `*` matches any name: `*.jpg`.'], ['`Move-Item *.jpg resimler`', '`Move-Item *.jpg resimler`']],
            'Set-Location ~\\indirilenler\nMove-Item *.jpg resimler',
          ),
          task(
            'İki `.pdf` dosyasını `belgeler` klasörüne taşı.',
            'Move the two `.pdf` files into the `belgeler` folder.',
            (c) => c.exists('indirilenler/belgeler/fatura.pdf') && c.exists('indirilenler/belgeler/ozgecmis.pdf') && !c.exists('indirilenler/fatura.pdf') && !c.exists('indirilenler/ozgecmis.pdf'),
            [['Bir önceki görevle aynı yol.', 'The same way as the task before.'], ['`Move-Item *.pdf belgeler`', '`Move-Item *.pdf belgeler`']],
            'Set-Location ~\\indirilenler\nMove-Item *.pdf belgeler',
          ),
          task(
            'Gereksiz `kurulum.tmp` dosyasını sil. Başka bir şeyi silme.',
            'Remove the file `kurulum.tmp` that you do not need. Do not remove anything else.',
            (c) => !c.exists('indirilenler/kurulum.tmp') && c.exists('indirilenler/notlar.txt') && c.isDir('indirilenler/resimler') && c.isDir('indirilenler/belgeler'),
            [['Silmek için `Remove-Item`. Geri dönüşüm kutusu yoktur: adı dikkatli yaz.', 'Use `Remove-Item` to remove. There is no Recycle Bin: write the name carefully.'], ['`Remove-Item kurulum.tmp`', '`Remove-Item kurulum.tmp`']],
            'Set-Location ~\\indirilenler\nRemove-Item kurulum.tmp',
          ),
          task(
            '`notlar.txt` dosyasının bir kopyasını ev klasörüne `toplanti.txt` adıyla koy. Asıl dosya yerinde kalsın.',
            'Put a copy of `notlar.txt` into the home folder with the name `toplanti.txt`. The original file stays where it is.',
            (c) => c.read('toplanti.txt') === 'Toplantı: Cuma 10:00\r\nKonu: bütçe\r\n' && c.exists('indirilenler/notlar.txt'),
            [['Kopyalamak için `Copy-Item`. Ev klasörünün kısa adı `~`.', 'Use `Copy-Item` to copy. The short name of the home folder is `~`.'], ['`Copy-Item notlar.txt ~\\toplanti.txt`', '`Copy-Item notlar.txt ~\\toplanti.txt`']],
            'Set-Location ~\\indirilenler\nCopy-Item notlar.txt ~\\toplanti.txt',
          ),
          quiz(
            '`Move-Item *.jpg resimler` komutunda `*.jpg` neyi seçer?',
            'In `Move-Item *.jpg resimler`, what does `*.jpg` select?',
            [['Bu klasörde adı `.jpg` ile biten bütün dosyaları', 'All files in this folder whose name ends in `.jpg`'], ['Yalnız `*.jpg` adında bir dosyayı', 'Only a file named `*.jpg`'], ['Bilgisayardaki bütün resimleri', 'All pictures on the computer']],
            0,
            'PowerShell jokeri `Move-Item` içinde açar: `*.jpg`, `.jpg` ile biten bütün adları seçer. Alt klasörlere inmez.',
            'PowerShell expands the wildcard in `Move-Item`: `*.jpg` selects all names that end in `.jpg`. It does not go into subfolders.',
          ),
        ],
      },
    ],
  },
  // ------------------------------------------------------------ 4
  {
    id: 'w4',
    title: t('Klavye ve Windows Terminal', 'Keyboard and Windows Terminal'),
    lessons: [
      {
        id: 'w4.l1',
        title: t('Geçmiş ve düzenleme tuşları', 'History and editing keys'),
        steps: [
          ty('Get-Date', 'Önce bir komut çalıştır.', 'First run a command.'),
          key('up', '↑', '**Yukarı ok** tuşu bir önceki komutu geri getirir. Bas.', 'The **Up arrow** key brings back the previous command. Press it.'),
          key('escape', 'Esc', '**Esc** tuşu satırın tamamını siler. Satırda yazı varken bas.', 'The **Esc** key deletes the whole line. Press it while the line has text.'),
          ex(
            'Faydalı tuşlar:\n- **↑ / ↓**: komut geçmişi\n- **← / →**: imleci hareket ettir\n- **Ctrl+← / Ctrl+→**: bir kelime atla\n- **Home / End**: satırın başı / sonu\n- **Esc**: satırı sil\n- **Ctrl+R**: geçmişte ara\n- **F7** (sadece klasik konsol): geçmiş listesi',
            'Useful keys:\n- **↑ / ↓**: command history\n- **← / →**: move the cursor\n- **Ctrl+← / Ctrl+→**: jump one word\n- **Home / End**: start / end of the line\n- **Esc**: delete the line\n- **Ctrl+R**: search the history\n- **F7** (classic console only): history list',
          ),
          ex(
            '**Tahmin** (PowerShell 7): yazarken satırın sonunda **soluk gri** bir öneri görebilirsin. Bu öneri komut geçmişinden gelir. **→** (sağ ok) tuşu öneriyi kabul eder.\n\n`Get-D` yazmayı dene. Önceki `Get-Date` komutu gri olarak görünür.',
            '**Prediction** (PowerShell 7): while you type, you can see a **faint grey** suggestion at the end of the line. It comes from your command history. The **→** (right arrow) key accepts it.\n\nTry typing `Get-D`. The earlier `Get-Date` appears in grey.',
          ),
          ty('Get-History', '`Get-History` bu oturumda çalıştırdığın komutları listeler. Kısa adı: `h`.', '`Get-History` lists the commands you ran in this session. Short name: `h`.', ['h', 'history', 'ghy']),
          quiz(
            "Satırda metin varken **Esc** tuşu ne yapar?",
            "What does the **Esc** key do while the line has text?",
            [["Satırın tamamını siler", "It deletes the whole line"], ["PowerShell'i kapatır", "It closes PowerShell"], ["Önceki komutu getirir", "It brings back the previous command"]],
            0,
            "Esc satırı siler. Önceki komut **↑** ile gelir.",
            "Esc deletes the line. The previous command comes with **↑**.",
          ),
        ],
      },
      {
        id: 'w4.l2',
        title: t('Kopyala, yapıştır, durdur', 'Copy, paste, stop'),
        steps: [
          ex(
            'Windows Terminal\'de kopyalama Linux\'tan farklıdır:\n\n- Fare ile yazı **seç**, sonra **Ctrl+C**: kopyalar\n- Seçim **yokken** **Ctrl+C**: çalışan komutu durdurur\n- **Ctrl+V**: yapıştırır\n- **Sağ tık**: seçim varsa kopyalar, yoksa yapıştırır',
            'Copying in Windows Terminal is different from Linux:\n\n- **Select** text with the mouse, then **Ctrl+C**: copies\n- **Ctrl+C** with **no** selection: stops the running command\n- **Ctrl+V**: pastes\n- **Right click**: copies when text is selected, pastes when nothing is selected',
          ),
          key('copy', 'Ctrl+C', 'Fare ile terminaldeki bir yazıyı seç. Sonra **Ctrl+C** tuşuna bas.', 'Select some text in the terminal with the mouse. Then press **Ctrl+C**.'),
          key(['paste', 'right-click'], 'Ctrl+V', 'Şimdi **Ctrl+V** ile yapıştır. Sağ tık da olur.', 'Now paste with **Ctrl+V**. A right click also works.'),
          key('escape', 'Esc', 'Yapıştırdığın yazıyı **Esc** ile sil.', 'Delete the pasted text with **Esc**.'),
          ty('ping -t example.com', '`ping -t` durmadan çalışır. Çalıştır.', '`ping -t` runs without end. Run it.', ['ping example.com -t']),
          key('ctrl-c', 'Ctrl+C', 'Seçim yokken **Ctrl+C** tuşuna bas. Ping durur.', 'With nothing selected, press **Ctrl+C**. Ping stops.'),
          quiz(
            "Windows Terminal'de hiçbir şey seçili değilken **Ctrl+C** ne yapar?",
            "In Windows Terminal, what does **Ctrl+C** do with nothing selected?",
            [["Ekranı kopyalar", "It copies the screen"], ["Çalışan komutu durdurur", "It stops the running command"], ["Panodakini yapıştırır", "It pastes the clipboard"]],
            1,
            "Seçim varken Ctrl+C kopyalar. Seçim yokken çalışan komutu durdurur.",
            "With a selection, Ctrl+C copies. With no selection, it stops the running command.",
          ),
        ],
      },
    ],
  },
  // ------------------------------------------------------------ 5
  {
    id: 'w5',
    title: t('Yardım almak ve komut bulmak', 'Getting help and finding commands'),
    lessons: [
      {
        id: 'w5.l1',
        title: t('Get-Help ve Get-Command', 'Get-Help and Get-Command'),
        steps: [
          ty('Get-Help Get-ChildItem', '`Get-Help` bir komutun yardım sayfasını gösterir: ne yapar (SYNOPSIS), nasıl yazılır (SYNTAX), açıklama.', '`Get-Help` shows the help page of a command: what it does (SYNOPSIS), how to write it (SYNTAX), a description.'),
          ty('Get-Help Get-ChildItem -Examples', '`-Examples` sadece örnekleri gösterir. Bir komutu öğrenmenin en hızlı yolu.', '`-Examples` shows only the examples. The fastest way to learn a command.'),
          ex(
            'SYNTAX satırında `[ ]` içindeki parçalar isteğe bağlıdır. `<string>` bir değer yazman gerektiğini gösterir.\n\nGerçek Windows\'ta yardım sayfalarını ilk kez indirmek için `Update-Help` komutu kullanılır.',
            'In the SYNTAX line, parts in `[ ]` are optional. `<string>` shows that you must give a value.\n\nOn a real Windows computer, `Update-Help` downloads the help pages the first time.',
          ),
          ty('Get-Command -Verb Get', '`Get-Command` komut bulur. `-Verb Get` adı `Get-` ile başlayan komutları listeler.', '`Get-Command` finds commands. `-Verb Get` lists the commands whose names start with `Get-`.', ['gcm -Verb Get']),
          task(
            'Adında `Item` geçen bütün komutları bul. Joker karakter kullan: `*Item*`.',
            'Find all commands with `Item` in the name. Use a wildcard: `*Item*`.',
            (c) => /^(get-command|gcm) (-name )?\*item\*$/i.test(line(c)) && ok(c),
            [['`Get-Command *Item*`', '`Get-Command *Item*`']],
            'Get-Command *Item*',
          ),
          quiz(
            'Bir işlemi (process) durdurmak istiyorsun. Komutun adı büyük olasılıkla nedir?',
            'You want to stop a process. What is the command name most likely?',
            [['Stop-Process', 'Stop-Process'], ['Kill-Task', 'Kill-Task'], ['End-Program', 'End-Program']],
            0,
            'Fiil-İsim kuralı: durdurmak = `Stop`, işlem = `Process`. Onaylı fiiller listesini `Get-Verb` gösterir.',
            'The Verb-Noun rule: stop = `Stop`, process = `Process`. `Get-Verb` shows the list of approved verbs.',
          ),
        ],
      },
      {
        id: 'w5.l2',
        title: t('Her şey bir nesne: Get-Member', 'Everything is an object: Get-Member'),
        cwd: 'Documents',
        steps: [
          ex(
            'Linux kabukları komutlar arasında **metin** taşır. PowerShell **nesne** (object) taşır.\n\nBir nesnenin **özellikleri** (properties) vardır. Örnek: bir dosyanın `Name`, `Length`, `LastWriteTime` özellikleri var.',
            'Linux shells pass **text** between commands. PowerShell passes **objects**.\n\nAn object has **properties**. Example: a file has the properties `Name`, `Length` and `LastWriteTime`.',
          ),
          ty('Get-Item notes.txt | Get-Member', '`Get-Member` bir nesnenin bütün özelliklerini ve yöntemlerini (method) gösterir. `|` işaretini sonraki derste öğreneceksin.', '`Get-Member` shows all properties and methods of an object. You learn the `|` sign in the next lesson.', ['Get-Item notes.txt | gm', 'gi notes.txt | gm']),
          ty('(Get-Item notes.txt).Length', 'Bir özelliği okumak için komutu `( )` içine al ve `.` ile özelliğin adını yaz.', 'To read one property, put the command in `( )` and write `.` and the property name.'),
          task(
            '`notes.txt` dosyasının son değişiklik zamanını (`LastWriteTime`) göster.',
            'Show the last change time (`LastWriteTime`) of `notes.txt`.',
            (c) => /^\((get-item|gi) notes\.txt\)\.lastwritetime$/i.test(line(c)) && ok(c),
            [['`(Get-Item notes.txt).` ile başla.', 'Start with `(Get-Item notes.txt).`'], ['`(Get-Item notes.txt).LastWriteTime`', '`(Get-Item notes.txt).LastWriteTime`']],
            '(Get-Item notes.txt).LastWriteTime',
          ),
          quiz(
            "PowerShell komutlar arasında ne geçirir?",
            "What does PowerShell pass between commands?",
            [["Düz metin", "Plain text"], ["Özellikleri olan nesneler", "Objects with properties"], ["Dosya adları", "File names"]],
            1,
            "PowerShell **nesne** geçirir. `(Get-Item notes.txt).Length` gibi bir özelliği doğrudan okuyabilirsin. Linux kabukları metin geçirir.",
            "PowerShell passes **objects**. You can read a property directly, as in `(Get-Item notes.txt).Length`. Linux shells pass text.",
          ),
        ],
      },
    ],
  },
  // ------------------------------------------------------------ 6
  {
    id: 'w6',
    title: t('Boru hattı ve nesneler', 'The pipeline and objects'),
    lessons: [
      {
        id: 'w6.l1',
        title: t('Sırala, seç, süz', 'Sort, select, filter'),
        steps: [
          ex(
            '`|` (boru, pipe) bir komutun çıktısını sonraki komuta verir. Klavyede genelde **AltGr+<** (Türkçe Q klavye) veya **Shift+\\\\** tuşlarıyla yazılır.\n\n`Get-Process | Sort-Object CPU`: işlemleri al, sonra CPU süresine göre sırala.',
            '`|` (pipe) gives the output of one command to the next command.\n\n`Get-Process | Sort-Object CPU`: get the processes, then sort them by CPU time.',
          ),
          ty('Get-Process', '`Get-Process` çalışan programları (işlemleri) listeler.', '`Get-Process` lists the running programs (processes).', ['ps', 'gps']),
          ty('Get-Process | Sort-Object CPU -Descending', '`Sort-Object` sıralar. `-Descending` büyükten küçüğe demek.', '`Sort-Object` sorts. `-Descending` means largest first.', ['Get-Process | sort CPU -Descending', 'ps | sort CPU -Descending']),
          ty('Get-Process | Sort-Object CPU -Descending | Select-Object -First 3', '`Select-Object -First 3` ilk 3 nesneyi alır.', '`Select-Object -First 3` takes the first 3 objects.', ['ps | sort CPU -Descending | select -First 3']),
          ty('Get-Process | Where-Object CPU -gt 50', '`Where-Object` süzer. `-gt` "büyüktür" (greater than) demek. Sadece 50 saniyeden fazla CPU kullananlar kalır.', '`Where-Object` filters. `-gt` means "greater than". Only the processes with more than 50 seconds of CPU stay.', ['ps | where CPU -gt 50', 'Get-Process | where CPU -gt 50']),
          ex(
            'Karşılaştırma işleçleri:\n- `-eq` eşit, `-ne` eşit değil\n- `-gt` büyük, `-lt` küçük\n- `-ge` büyük veya eşit, `-le` küçük veya eşit\n- `-like` joker ile benzer: `-like "ms*"`\n\nPowerShell `>` ve `<` işaretlerini karşılaştırma için kullanmaz; `>` dosyaya yönlendirmedir.',
            'Comparison operators:\n- `-eq` equal, `-ne` not equal\n- `-gt` greater, `-lt` less\n- `-ge` greater or equal, `-le` less or equal\n- `-like` similar with a wildcard: `-like "ms*"`\n\nPowerShell does not use `>` and `<` to compare; `>` sends output to a file.',
          ),
          task(
            'Sadece adı `msedge` olan işlemleri göster. `Where-Object` ve `-eq` kullan.',
            'Show only the processes named `msedge`. Use `Where-Object` and `-eq`.',
            (c) => /where(-object)?|\?/i.test(line(c)) && /msedge/i.test(line(c)) && /-eq/i.test(line(c)) && ok(c),
            [['Özellik adı: `Name`', 'The property name: `Name`'], ['`Get-Process | Where-Object Name -eq msedge`', '`Get-Process | Where-Object Name -eq msedge`']],
            'Get-Process | Where-Object Name -eq msedge',
          ),
          quiz(
            "`Where-Object CPU -gt 50` içinde `-gt` ne demek?",
            "In `Where-Object CPU -gt 50`, what does `-gt` mean?",
            [["Küçüktür", "Less than"], ["Eşittir", "Equal"], ["Büyüktür", "Greater than"]],
            2,
            "`-gt` büyüktür (greater than), `-lt` küçüktür, `-eq` eşittir demektir.",
            "`-gt` means greater than, `-lt` less than, `-eq` equal.",
          ),
        ],
      },
      {
        id: 'w6.l2',
        title: t('Saymak ve biçimlendirmek', 'Counting and formatting'),
        cwd: 'Documents',
        steps: [
          ty('Get-ChildItem | Measure-Object', '`Measure-Object` nesneleri sayar. `Count` satırına bak.', '`Measure-Object` counts objects. Look at the `Count` line.', ['ls | measure', 'dir | measure', 'gci | measure']),
          ty('Get-ChildItem -File | Measure-Object Length -Sum', '`Length -Sum` dosya boyutlarını toplar. `-File` sadece dosyaları alır.', '`Length -Sum` adds up the file sizes. `-File` takes only files.', ['ls -File | measure Length -Sum']),
          ty('Get-ChildItem | Format-Table Name, Length', '`Format-Table` sadece istediğin sütunları gösterir.', '`Format-Table` shows only the columns you want.', ['ls | ft Name, Length', 'dir | ft Name, Length']),
          ty('Get-Item notes.txt | Format-List *', '`Format-List *` bir nesnenin bütün özelliklerini liste olarak gösterir.', '`Format-List *` shows all properties of an object as a list.', ['gi notes.txt | fl *']),
          ex(
            'Kural: `Format-` komutlarını **en sona** koy. Bu komutlar nesneyi ekran metnine çevirir. Ondan sonra `Sort-Object` veya `Where-Object` çalışmaz.',
            'Rule: put `Format-` commands **at the end**. They turn objects into screen text. After them, `Sort-Object` or `Where-Object` do not work.',
          ),
          quiz(
            "`Format-Table` komutunu boru hattında nereye koymalısın?",
            "Where in the pipeline must you put `Format-Table`?",
            [["En başa", "At the start"], ["En sona", "At the end"], ["`Sort-Object` komutundan önce", "Before `Sort-Object`"]],
            1,
            "`Format-` komutları nesneleri ekran metnine çevirir. Onlardan sonra `Sort-Object` ve `Where-Object` çalışmaz.",
            "`Format-` commands turn objects into screen text. After them, `Sort-Object` and `Where-Object` do not work.",
          ),
        ],
      },
    ],
  },
  // ------------------------------------------------------------ 7
  {
    id: 'w7',
    title: t('Arama', 'Searching'),
    lessons: [
      {
        id: 'w7.l1',
        title: t('Dosya içinde ve klasörlerde arama', 'Searching in files and folders'),
        cwd: 'Documents',
        setup: (fs, home) => files(fs, home, { 'Documents/server.log': LOG, 'Documents/projects/old/report-2025.txt': 'old\n', 'Documents/projects/report-2026.txt': 'new\n' }),
        steps: [
          ty('Select-String -Path server.log -Pattern ERROR', '`Select-String` dosyada yazı arar, Linux\'taki `grep` gibi. Satır numarasını da gösterir.', '`Select-String` searches for text in files, like `grep` on Linux. It also shows the line number.', ['sls -Path server.log -Pattern ERROR', 'Select-String ERROR server.log', 'sls ERROR server.log']),
          task(
            '`server.log` dosyasında `WARN` geçen satırları bul.',
            'Find the lines with `WARN` in `server.log`.',
            (c) => /^(select-string|sls)\b/i.test(line(c)) && /warn/i.test(line(c)) && ok(c) && /WARN/.test(c.last?.out ?? ''),
            [['`Select-String` kullan.', 'Use `Select-String`.'], ['`Select-String WARN server.log`', '`Select-String WARN server.log`']],
            'Select-String WARN server.log',
          ),
          ex('`Select-String` büyük-küçük harfi ayırmaz. Ayırmasını istersen `-CaseSensitive` ekle.', '`Select-String` ignores letter case. Add `-CaseSensitive` to make it match case.'),
          ty('Get-ChildItem -Recurse -Filter report*', '`-Recurse` alt klasörlere de bakar. `-Filter` adı süzer.', '`-Recurse` also looks in the subfolders. `-Filter` filters the names.', ['ls -Recurse -Filter report*', 'dir -Recurse -Filter report*', 'gci -Recurse -Filter report*', 'Get-ChildItem -Recurse -Filter report*.txt']),
          task(
            'Ev klasöründe ve bütün alt klasörlerinde `.md` uzantılı dosyaları bul.',
            'Find the files with the `.md` extension in your home folder and all its subfolders.',
            (c) => /-r(ecurse)?\b/i.test(line(c)) && /\*\.md/i.test(line(c)) && /README\.md/.test(c.last?.out ?? ''),
            [['Ev klasörü: `~`', 'Home folder: `~`'], ['`Get-ChildItem ~ -Recurse -Filter *.md`', '`Get-ChildItem ~ -Recurse -Filter *.md`']],
            'Get-ChildItem ~ -Recurse -Filter *.md',
          ),
          quiz(
            "`Select-String` büyük ve küçük harfi ayırır mı?",
            "Does `Select-String` match letter case?",
            [["Hayır; ayırması için `-CaseSensitive` eklenir", "No; add `-CaseSensitive` to make it match case"], ["Evet, her zaman ayırır", "Yes, always"]],
            0,
            "`Select-String` varsayılan olarak harf büyüklüğünü ayırmaz. Linux'taki `grep` ise ayırır.",
            "By default, `Select-String` ignores letter case. `grep` on Linux matches case.",
          ),
        ],
      },
    ],
  },
  // ------------------------------------------------------------ 8
  {
    id: 'w8',
    title: t('Değişkenler ve ortam', 'Variables and the environment'),
    lessons: [
      {
        id: 'w8.l1',
        title: t('Değişkenler', 'Variables'),
        steps: [
          ty('$ad = "Kaan"', 'Değişken bir değeri saklar. Adı `$` ile başlar. `=` değeri atar.', 'A variable stores a value. Its name starts with `$`. `=` assigns the value.', ['$ad="Kaan"']),
          ty('$ad', 'Değişkenin adını yaz. PowerShell değerini gösterir.', 'Type the variable name. PowerShell shows its value.'),
          ty('"Merhaba $ad"', 'Çift tırnak `" "` içinde değişkenin değeri yazılır.', 'Inside double quotes `" "`, the value of the variable is used.'),
          ty("'Merhaba $ad'", 'Tek tırnak `\' \'` içinde yazı olduğu gibi kalır.', 'Inside single quotes `\' \'`, the text stays as it is.'),
          task(
            '`$sayi` adlı bir değişkene `7` değerini ver. Sonra `$sayi * 6` hesapla.',
            'Give the value `7` to a variable named `$sayi`. Then calculate `$sayi * 6`.',
            (c) => ran(c, /^\$sayi ?= ?7$/i) && /^42\s*$/.test(c.last?.out ?? ''),
            [['Önce `$sayi = 7`', 'First `$sayi = 7`'], ['Sonra `$sayi * 6`', 'Then `$sayi * 6`']],
            '$sayi = 7\n$sayi * 6',
          ),
          ty('$dosyalar = Get-ChildItem Documents', 'Bir değişken bir komutun bütün sonucunu da saklayabilir.', 'A variable can also store the whole result of a command.'),
          ty('$dosyalar.Count', '`.Count` kaç nesne olduğunu söyler.', '`.Count` tells how many objects there are.'),
          quiz(
            "`$ad` değeri `Kaan` iken `'Merhaba $ad'` ne yazar?",
            "When `$ad` is `Kaan`, what does `'Merhaba $ad'` print?",
            [["`Merhaba Kaan`", "`Merhaba Kaan`"], ["`Merhaba $ad`", "`Merhaba $ad`"], ["Hata", "An error"]],
            1,
            "Tek tırnak içindeki metin olduğu gibi kalır. Değişkenin değeri yalnız çift tırnak içinde kullanılır: `\"Merhaba $ad\"`.",
            "Text in single quotes stays as it is. The value of a variable is used only in double quotes: `\"Merhaba $ad\"`.",
          ),
        ],
      },
      {
        id: 'w8.l2',
        title: t('Ortam değişkenleri', 'Environment variables'),
        steps: [
          ty('$env:USERNAME', '**Ortam değişkenleri** (environment variables) Windows\'un ayarlarıdır. PowerShell\'de `$env:` ile okunur.', '**Environment variables** are settings of Windows. In PowerShell you read them with `$env:`.'),
          ty('$env:Path -split ";"', '`Path`, Windows\'un programları aradığı klasörlerin listesidir. `-split ";"` listeyi satırlara böler.', '`Path` is the list of folders where Windows looks for programs. `-split ";"` breaks the list into lines.', ["$env:Path -split ';'", '$env:PATH -split ";"']),
          ty('Get-ChildItem Env:', '`Env:` bir **sürücü** gibi çalışır. Bütün ortam değişkenlerini listeler.', '`Env:` works like a **drive**. It lists all environment variables.', ['ls Env:', 'dir Env:', 'gci Env:', 'dir env:', 'ls env:']),
          task(
            'Bilgisayarın adını tutan ortam değişkenini göster: `COMPUTERNAME`.',
            'Show the environment variable that holds the computer name: `COMPUTERNAME`.',
            (c) => /^\$env:computername$/i.test(line(c)) && ok(c),
            [['`$env:` ile başla.', 'Start with `$env:`.'], ['`$env:COMPUTERNAME`', '`$env:COMPUTERNAME`']],
            '$env:COMPUTERNAME',
          ),
          ty('$PSVersionTable', '`$PSVersionTable` PowerShell sürümünü gösterir. `PSVersion` satırına bak: 7.x PowerShell 7, 5.1 Windows PowerShell demek.', '`$PSVersionTable` shows the PowerShell version. Look at the `PSVersion` line: 7.x means PowerShell 7, 5.1 means Windows PowerShell.'),
          quiz(
            "`$env:Path` ne tutar?",
            "What does `$env:Path` hold?",
            [["Windows'un programları aradığı klasörleri", "The folders where Windows looks for programs"], ["Ev klasörünün yolunu", "The path of the home folder"], ["PowerShell sürümünü", "The PowerShell version"]],
            0,
            "Klasörler `;` ile ayrılır. Sürümü `$PSVersionTable` gösterir.",
            "The folders are separated by `;`. `$PSVersionTable` shows the version.",
          ),
        ],
      },
    ],
  },
  // ------------------------------------------------------------ 9
  {
    id: 'w9',
    title: t('Betikler ve çalıştırma ilkesi', 'Scripts and the execution policy'),
    lessons: [
      {
        id: 'w9.l1',
        title: t('İlk betiğin', 'Your first script'),
        steps: [
          ex(
            '**Betik** (script), komutların kaydedildiği bir dosyadır. PowerShell betiklerinin uzantısı `.ps1`.\n\nBetiği bir kez yazarsın, istediğin kadar çalıştırırsın.',
            'A **script** is a file that stores commands. PowerShell scripts have the extension `.ps1`.\n\nYou write the script once and run it as many times as you want.',
          ),
          ty('Set-Content selam.ps1 \'Write-Output "Merhaba, $env:USERNAME"\'', 'Bir satırlık bir betik oluştur. Tek tırnak, `$env:USERNAME` yazısını olduğu gibi dosyaya yazar.', 'Create a one-line script. The single quotes write `$env:USERNAME` into the file as it is.'),
          ty('.\\selam.ps1', 'Betiği çalıştır. `.\\` "bu klasördeki" demek. PowerShell, güvenlik için bulunduğun klasördeki betiği adının başında `.\\` olmadan çalıştırmaz.', 'Run the script. `.\\` means "in this folder". For safety, PowerShell does not run a script in the current folder without `.\\` before its name.', ['./selam.ps1']),
          ex(
            '**Windows PowerShell 5.1** kullanıyorsan kırmızı bir hata gördün: "running scripts is disabled on this system". Bu, **çalıştırma ilkesi** (execution policy) yüzünden.\n\n**PowerShell 7** kullanıyorsan betik çalıştı. Windows\'ta PowerShell 7\'nin varsayılan ilkesi `RemoteSigned`.',
            'If you use **Windows PowerShell 5.1**, you saw a red error: "running scripts is disabled on this system". This comes from the **execution policy**.\n\nIf you use **PowerShell 7**, the script ran. On Windows the default policy of PowerShell 7 is `RemoteSigned`.',
          ),
          ty('Get-ExecutionPolicy -List', 'Her kapsamın (scope) ilkesini gör.', 'See the policy of each scope.'),
          ex(
            'İlkeler:\n- `Restricted`: hiçbir betik çalışmaz (Windows PowerShell 5.1\'in varsayılanı)\n- `RemoteSigned`: kendi betiklerin çalışır; internetten inen betikler imzalı olmalı\n- `AllSigned`: sadece imzalı betikler\n- `Unrestricted` / `Bypass`: her şey çalışır. **Önerilmez.**',
            'Policies:\n- `Restricted`: no script runs (the default of Windows PowerShell 5.1)\n- `RemoteSigned`: your own scripts run; scripts from the internet must be signed\n- `AllSigned`: only signed scripts\n- `Unrestricted` / `Bypass`: everything runs. **Not recommended.**',
          ),
          task(
            'Sadece kendi kullanıcın için ilkeyi `RemoteSigned` yap. Soru gelirse `Y` yaz ve Enter tuşuna bas.',
            'Set the policy to `RemoteSigned` only for your own user. If a question appears, type `Y` and press Enter.',
            (c) => (c.sh as unknown as { policy?: { CurrentUser: string } }).policy?.CurrentUser === 'RemoteSigned',
            [['`-Scope CurrentUser` yönetici hakkı istemez.', '`-Scope CurrentUser` needs no administrator rights.'], ['`Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`', '`Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`']],
            'Set-ExecutionPolicy -Scope CurrentUser RemoteSigned -Force',
          ),
          task(
            'Betiği yeniden çalıştır.',
            'Run the script again.',
            (c) => /^\.[\\/]selam\.ps1$/i.test(line(c)) && ok(c),
            [['`.\\selam.ps1`', '`.\\selam.ps1`']],
            '.\\selam.ps1',
          ),
          quiz(
            "Bu klasördeki betiği neden `selam.ps1` yerine `.\\selam.ps1` ile çalıştırırsın?",
            "Why do you run the script in this folder as `.\\selam.ps1` and not `selam.ps1`?",
            [["Güvenlik için: PowerShell bu klasördeki betiği `.\\` olmadan çalıştırmaz", "For safety: PowerShell does not run a script in this folder without `.\\`"], ["Yönetici olarak çalışması için", "To run it as administrator"], ["Yürütme ilkesini değiştirmek için", "To change the execution policy"]],
            0,
            "`.\\` \"bu klasörde\" demektir. Yürütme ilkesi ayrı bir kuraldır: `Restricted` iken hiçbir betik çalışmaz.",
            "`.\\` means \"in this folder\". The execution policy is a different rule: with `Restricted`, no script runs.",
          ),
        ],
      },
    ],
  },
  // ------------------------------------------------------------ 10
  {
    id: 'w10',
    title: t('İşlemler ve ağ', 'Processes and the network'),
    lessons: [
      {
        id: 'w10.l1',
        title: t('Program başlatmak ve durdurmak', 'Starting and stopping programs'),
        steps: [
          ty('Start-Process notepad', '`Start-Process` bir program başlatır. Not Defteri açılır (burada sadece işlem listesine eklenir).', '`Start-Process` starts a program. Notepad opens (here it is only added to the process list).', ['notepad', 'start notepad', 'saps notepad']),
          ty('Get-Process notepad', 'Not Defteri işlemini gör. `Id` sütunu işlemin numarasıdır.', 'See the Notepad process. The `Id` column is the process number.', ['ps notepad', 'gps notepad']),
          task(
            'Not Defteri\'ni `Stop-Process` ile kapat.',
            'Close Notepad with `Stop-Process`.',
            (c) => /^(stop-process|spps|kill)\b/i.test(line(c)) && ok(c) && !(c.sh as unknown as { processes: { ProcessName: string }[] }).processes.some((p) => p.ProcessName === 'Notepad'),
            [['`-Name` parametresi işlemin adını alır.', 'The `-Name` parameter takes the process name.'], ['`Stop-Process -Name notepad`', '`Stop-Process -Name notepad`']],
            'Stop-Process -Name notepad',
          ),
          ex('**Dikkat:** `Stop-Process` programı hemen kapatır. Kaydedilmemiş işler kaybolur.', '**Careful:** `Stop-Process` closes the program at once. Unsaved work is lost.'),
          quiz(
            "`Stop-Process` bir programı kapatınca kaydedilmemiş işe ne olur?",
            "When `Stop-Process` closes a program, what happens to unsaved work?",
            [["Program kaydetmeyi sorar", "The program asks to save"], ["Otomatik olarak kaydedilir", "It is saved automatically"], ["Kaybolur", "It is lost"]],
            2,
            "`Stop-Process` programı hemen kapatır. Önce işini kaydet.",
            "`Stop-Process` closes the program at once. Save your work first.",
          ),
        ],
      },
      {
        id: 'w10.l2',
        title: t('Ağ komutları', 'Network commands'),
        steps: [
          ty('ping example.com', '`ping` bir bilgisayarın ağdan yanıt verip vermediğini sınar. Windows\'ta 4 kez dener ve durur.', '`ping` tests whether a computer answers over the network. On Windows it tries 4 times and stops.'),
          ty('ipconfig', '`ipconfig` bu bilgisayarın ağ ayarlarını gösterir: IPv4 adresi, ağ geçidi (Default Gateway).', '`ipconfig` shows the network settings of this computer: the IPv4 address, the Default Gateway.'),
          ty('Test-Connection example.com -Count 2', '`Test-Connection` PowerShell\'in kendi ping komutudur. Sonuçları nesne olarak verir.', '`Test-Connection` is PowerShell\'s own ping command. It gives the results as objects.', ['Test-Connection -Count 2 example.com']),
          quiz(
            '`ping` ve `ipconfig` için hangisi doğru?',
            'Which is true for `ping` and `ipconfig`?',
            [['Bunlar Windows programları; PowerShell, cmd ve Windows Terminal\'de aynı çalışır', 'They are Windows programs; they work the same in PowerShell, cmd and Windows Terminal'], ['Sadece PowerShell 7\'de çalışırlar', 'They work only in PowerShell 7']],
            0,
            'Bunlar `C:\\Windows\\System32` klasöründeki programlardır (`.exe`). Her kabuk onları çalıştırabilir.',
            'They are programs (`.exe`) in `C:\\Windows\\System32`. Every shell can run them.',
          ),
        ],
      },
    ],
  },
];
WINDOWS.find((m) => m.id === 'w7')!.lessons.push(
  logsPractice('w7.c1', {
    shell: 'PowerShell',
    tools: { tr: '`Select-String`, `Measure-Object`, yönlendirme (`>`) ve joker (`*`)', en: '`Select-String`, `Measure-Object`, redirection (`>`) and wildcards (`*`)' },
    crlf: true,
    cd: 'Set-Location ~\\kayitlar',
    archive: { hint: { tr: '`Copy-Item` jokeri anlar: `*.log`, `.log` ile biten bütün adları seçer.', en: '`Copy-Item` understands wildcards: `*.log` selects all names that end in `.log`.' }, sol: 'New-Item -ItemType Directory arsiv\nCopy-Item *.log arsiv' },
    count: { hint: { tr: '`Select-String` eşleşen satırları verir. Parantez içindeki komutun `.Count` özelliği sayıdır.', en: '`Select-String` gives the matching lines. The `.Count` property of the command in brackets is the number.' }, sol: '(Select-String ERROR web.log).Count > hata-sayisi.txt' },
    all: { hint: { tr: '`Select-String` jokerle birden çok dosyada arar.', en: '`Select-String` searches many files with a wildcard.' }, sol: 'Select-String ERROR *.log > hatalar.txt' },
    pipe: { hint: { tr: '`Measure-Object` borudan gelen nesneleri sayar.', en: '`Measure-Object` counts the objects that come through the pipe.' }, sol: 'Select-String "disk full" web.log | Measure-Object', ok: (o) => /Count\s*:\s*2\b/.test(o) },
    quiz: {
      text: { tr: '`Select-String` hangi Unix komutuna benzer?', en: 'Which Unix command is `Select-String` like?' },
      options: [{ tr: '`grep`', en: '`grep`' }, { tr: '`wc`', en: '`wc`' }, { tr: '`cp`', en: '`cp`' }],
      answer: 0,
      explain: { tr: 'İkisi de bir metni satırlarda arar. `Select-String` metin değil, nesne verir: dosya adı, satır numarası ve satır.', en: 'Both search lines for a text. `Select-String` gives objects, not text: the file name, the line number and the line.' },
    },
  }),
);

// ================================================================ v1.45b: planned commands that had no lesson
// Added at the end of their modules, so the earlier lesson ids keep their places.
const outOf = (c: CheckCtx) => (c.last?.out ?? '').replace(/\x1b\[[0-9;]*m/g, '');
const EXTRA_WIN: Record<string, Module['lessons']> = {
  w6: [
    {
      id: 'w6.l3',
      title: t('Her öğe için: ForEach-Object, @() ve foreach', 'For each item: ForEach-Object, @() and foreach'),
      steps: [
        ex('`ForEach-Object` boru hattındaki **her nesne** için bir betik bloğu `{ }` çalıştırır. Blok içinde `$_` o anki nesnedir. Kısa adı `%` ve `foreach`.', '`ForEach-Object` runs a script block `{ }` for **each object** in the pipeline. In the block, `$_` is the current object. Its short names are `%` and `foreach`.'),
        ty('1..5 | ForEach-Object { $_ * 10 }', '`1..5` 1\'den 5\'e sayı üretir. Her sayı 10 ile çarpılır.', '`1..5` makes the numbers 1 to 5. Each number is multiplied by 10.', ['1..5 | % { $_ * 10 }', '1..5 | foreach { $_ * 10 }']),
        ty('Get-ChildItem Documents | ForEach-Object Name', 'Blok yerine bir özellik adı da yazabilirsin. Her nesnenin yalnız `Name` değeri gelir.', 'You can also write a property name in place of a block. Only the `Name` of each object comes out.', ['ls Documents | % Name', 'dir Documents | % Name', 'gci Documents | % Name']),
        ex('`@( )` bir **dizi** (array) yapar: sıralı bir öğe listesi. `$dizi.Count` öğe sayısını, `$dizi[0]` ilk öğeyi verir.', '`@( )` makes an **array**: an ordered list of items. `$array.Count` gives the number of items, `$array[0]` the first item.'),
        ty('$sehirler = @("Ankara", "Bursa", "Van")', 'Bir dizi oluştur ve değişkene koy.', 'Create an array and put it into a variable.'),
        ty('$sehirler.Count', 'Dizide kaç öğe var?', 'How many items are in the array?'),
        ty('foreach ($s in $sehirler) { "Şehir: $s" }', '`foreach (...)` bir **anahtar kelimedir**: boru hattı olmadan bir diziyi döner. Her turda `$s` bir öğeyi tutar.', '`foreach (...)` is a **keyword**: it loops over an array without a pipeline. On each turn, `$s` holds one item.', ['foreach ($s in $sehirler) { "City: $s" }']),
        task('`$sehirler` dizisindeki her şehrin adını **büyük harfle** yaz. `ForEach-Object` ve `.ToUpper()` kullan.', 'Print the name of each city in `$sehirler` in **capital letters**. Use `ForEach-Object` and `.ToUpper()`.', (c) => ok(c) && /ForEach-Object|%|foreach/i.test(line(c)) && outOf(c).trim().split(/\r?\n/).join(',') === 'ANKARA,BURSA,VAN', [['`$sehirler | ForEach-Object { ... }`', '`$sehirler | ForEach-Object { ... }`'], ['`$sehirler | ForEach-Object { $_.ToUpper() }`', '`$sehirler | ForEach-Object { $_.ToUpper() }`']], '$sehirler | ForEach-Object { $_.ToUpper() }'),
        quiz(
          '`ForEach-Object { }` bloğu içinde `$_` neyi tutar?',
          'In a `ForEach-Object { }` block, what does `$_` hold?',
          [['Boru hattından gelen o anki nesneyi', 'The current object from the pipeline'], ['Son komutun çıkış kodunu', 'The exit code of the last command'], ['Bütün diziyi', 'The whole array']],
          0,
          '`$_` her turda bir sonraki nesne olur. `foreach ($s in $dizi)` döngüsünde bu ad `$s` olur.',
          '`$_` becomes the next object on each turn. In `foreach ($s in $array)` the name is `$s`.',
        ),
      ],
    },
    {
      id: 'w6.l4',
      title: t('Windows hizmetleri: Get-Service', 'Windows services: Get-Service'),
      steps: [
        ex('**Hizmet** (service) arka planda, pencere olmadan çalışan bir programdır. Örnek: yazdırma kuyruğu, Windows Update. `Get-Service` hizmetleri ve durumlarını listeler.\n\n**Simülatör notu:** Liste gerçek bir Windows makinesinden alındı. Senin bilgisayarında hizmetler ve durumları farklı olabilir.', 'A **service** is a program that runs in the background, with no window. Examples: the print spooler, Windows Update. `Get-Service` lists the services and their status.\n\n**Simulator note:** The list comes from a real Windows machine. On your computer, the services and their status can be different.'),
        ty('Get-Service Spooler', '`Spooler` yazdırma hizmetidir. `Status` sütunu çalışıp çalışmadığını söyler.', '`Spooler` is the print service. The `Status` column tells if it runs.', ['gsv Spooler']),
        ty('Get-Service -DisplayName *Update*', '`-DisplayName` uzun, okunur adla arar. `*` joker karakterdir.', '`-DisplayName` searches by the long, readable name. `*` is a wildcard.', ['gsv -DisplayName *Update*']),
        task('Yalnız **çalışan** (`Running`) hizmetleri göster. `Where-Object` kullan.', 'Show only the **running** (`Running`) services. Use `Where-Object`.', (c) => ok(c) && /Get-Service|gsv/i.test(line(c)) && /Status/i.test(line(c)) && /Running/i.test(line(c)) && /Running/.test(outOf(c)) && !/\bStopped\b/.test(outOf(c)), [['Özellik: `Status`, değer: `Running`', 'Property: `Status`, value: `Running`'], ['`Get-Service | Where-Object Status -eq Running`', '`Get-Service | Where-Object Status -eq Running`']], 'Get-Service | Where-Object Status -eq Running'),
        ty('Stop-Service Spooler', 'Hizmeti durdurmayı dene.', 'Try to stop the service.', ['spsv Spooler']),
        ex('Hata: hizmeti açma izni yok. Hizmetleri başlatmak ve durdurmak **yönetici** izni ister. Windows Terminal\'i sağ tıklayıp **Yönetici olarak çalıştır** ile açman gerekir. Çalışan bir hizmeti ne yaptığını bilmeden durdurma.', 'Error: no permission to open the service. Starting and stopping services needs **administrator** rights. You must open Windows Terminal with a right-click and **Run as administrator**. Do not stop a running service before you know what it does.'),
        quiz(
          '`Stop-Service Spooler` neden hata verir?',
          'Why does `Stop-Service Spooler` give an error?',
          [['Hizmetleri durdurmak yönetici izni ister', 'Stopping services needs administrator rights'], ['`Spooler` adında hizmet yoktur', 'There is no service named `Spooler`'], ['Hizmetler durdurulamaz', 'Services cannot be stopped']],
          0,
          'Yönetici olarak açılmış bir terminalde `Stop-Service` ve `Start-Service` çalışır.',
          'In a terminal opened as administrator, `Stop-Service` and `Start-Service` work.',
        ),
      ],
    },
  ],
  w8: [
    {
      id: 'w8.l3',
      title: t('Veri: @{}, ConvertTo-Json ve CSV', 'Data: @{}, ConvertTo-Json and CSV'),
      steps: [
        ex('`@{ }` bir **karma tablo** (hashtable) yapar: `anahtar = değer` çiftleri. `[PSCustomObject]@{ }` aynı çiftlerden bir **nesne** yapar; nesnenin özellikleri sırasını korur.', '`@{ }` makes a **hashtable**: `key = value` pairs. `[PSCustomObject]@{ }` makes an **object** from the same pairs; the properties keep their order.'),
        ty('$kisi = @{ Ad = "Ayşe"; Sehir = "İzmir" }', 'Bir karma tablo oluştur. Çiftleri `;` ayırır.', 'Create a hashtable. `;` separates the pairs.'),
        ty('$kisi.Sehir', 'Bir değeri anahtarıyla al.', 'Get a value by its key.'),
        ty('[PSCustomObject]@{ Ad = "Ayşe"; Yas = 31 } | ConvertTo-Json', '`ConvertTo-Json` nesneyi **JSON** metnine çevirir. Programlar veri alışverişinde JSON kullanır.', '`ConvertTo-Json` turns the object into **JSON** text. Programs use JSON to exchange data.'),
        ty('$liste = @([PSCustomObject]@{ Ad = "Ayşe"; Yas = 31 }, [PSCustomObject]@{ Ad = "Can"; Yas = 25 })', 'İki nesneli bir dizi oluştur.', 'Create an array of two objects.'),
        ty('$liste | Export-Csv kisiler.csv', '`Export-Csv` nesneleri **CSV** dosyasına yazar. Her özellik bir sütun olur. Excel bu dosyayı açar.', '`Export-Csv` writes the objects into a **CSV** file. Each property becomes a column. Excel opens this file.'),
        ty('Get-Content kisiler.csv', 'Dosyaya bak.{{ Windows PowerShell 5.1 ilk satıra `#TYPE` bilgisi de yazar.|}}', 'Look at the file.{{ Windows PowerShell 5.1 also writes a `#TYPE` line first.|}}'),
        task('`kisiler.csv` dosyasını `Import-Csv` ile oku ve yalnız yaşı 30\'dan büyük kişileri göster.', 'Read `kisiler.csv` with `Import-Csv` and show only the people older than 30.', (c) => ok(c) && /Import-Csv|ipcsv/i.test(line(c)) && /Ayşe/.test(outOf(c)) && !/Can/.test(outOf(c)), [['`Import-Csv kisiler.csv | Where-Object ...`', '`Import-Csv kisiler.csv | Where-Object ...`'], ['`Import-Csv kisiler.csv | Where-Object Yas -gt 30`', '`Import-Csv kisiler.csv | Where-Object Yas -gt 30`']], 'Import-Csv kisiler.csv | Where-Object Yas -gt 30'),
        quiz(
          '`Export-Csv` nesnenin özelliklerini nasıl yazar?',
          'How does `Export-Csv` write the properties of an object?',
          [['Her özellik bir sütun, her nesne bir satır olur', 'Each property is a column, each object is a row'], ['Hepsini tek satıra yazar', 'It writes everything on one line'], ['Yalnız ilk özelliği yazar', 'It writes only the first property']],
          0,
          '`Import-Csv` dosyayı geri okur ve her satırdan bir nesne yapar.',
          '`Import-Csv` reads the file back and makes an object from each row.',
        ),
      ],
    },
  ],
  w9: [
    {
      id: 'w9.l2',
      title: t('Kendi komutun: function', 'Your own command: function'),
      steps: [
        ex('`function` bir **işlev** tanımlar: bir ad verdiğin komut grubu. Sonra bu adı bir komut gibi yazarsın.\n\n`function Ad { komutlar }`', '`function` defines a **function**: a group of commands with a name. Then you type this name like a command.\n\n`function Name { commands }`'),
        ty('function Selam { "Merhaba!" }', 'Bir işlev tanımla. Ekranda bir şey çıkmaz.', 'Define a function. Nothing appears on the screen.'),
        ty('Selam', 'İşlevi çalıştır.', 'Run the function.'),
        ty('function Selam2($ad) { "Merhaba, $ad!" }', '`($ad)` bir **parametredir**: işleve verdiğin değer.', '`($ad)` is a **parameter**: the value you give to the function.'),
        ty('Selam2 Kaan', 'Değeri işlev adından sonra yaz.', 'Write the value after the function name.'),
        task('İki sayıyı toplayan `Topla` adında bir işlev tanımla ve `Topla 4 5` ile çalıştır. Sonuç `9` olmalı.', 'Define a function named `Topla` that adds two numbers, and run it with `Topla 4 5`. The result must be `9`.', (c) => ok(c) && /^Topla 4 5$/i.test(line(c)) && outOf(c).trim() === '9', [['`function Topla($a, $b) { ... }`', '`function Topla($a, $b) { ... }`'], ['`function Topla($a, $b) { $a + $b }` ve sonra `Topla 4 5`', '`function Topla($a, $b) { $a + $b }` then `Topla 4 5`']], 'function Topla($a, $b) { $a + $b }\nTopla 4 5'),
        ex('İşlevler terminal kapanınca silinir. Kalıcı yapmak için onları **profil** dosyana yaz: `notepad $PROFILE`.', 'Functions are lost when the terminal closes. To keep them, write them into your **profile** file: `notepad $PROFILE`.'),
        quiz(
          '`Topla 4 5` yazarken iki değer nasıl ayrılır?',
          'In `Topla 4 5`, how are the two values separated?',
          [['Boşlukla', 'With a space'], ['Virgülle: `Topla 4, 5`', 'With a comma: `Topla 4, 5`'], ['Parantezle: `Topla(4, 5)`', 'With brackets: `Topla(4, 5)`']],
          0,
          'PowerShell komutlara ve işlevlere değerleri boşlukla verir. `4, 5` tek bir dizi olur.',
          'PowerShell gives values to commands and functions with spaces. `4, 5` becomes one array.',
        ),
      ],
    },
  ],
  w10: [
    {
      id: 'w10.l3',
      title: t('Program kurmak: winget', 'Installing programs: winget'),
      steps: [
        ex('**winget** Windows\'un paket yöneticisidir (Windows Paket Yöneticisi). Windows 10 ve 11\'de "Uygulama Yükleyicisi" ile gelir. Linux\'taki `apt` gibi çalışır:\n- `winget search firefox`: paket arar\n- `winget install Mozilla.Firefox`: kurar\n- `winget upgrade --all`: kurulu programları günceller\n- `winget list`: kurulu programları listeler\n\n**Simülatör notu:** `winget` internete bağlanır. Simülatörde çalışmaz; komut bir not yazar.', '**winget** is the package manager of Windows (Windows Package Manager). It comes with "App Installer" on Windows 10 and 11. It works like `apt` on Linux:\n- `winget search firefox`: searches for a package\n- `winget install Mozilla.Firefox`: installs it\n- `winget upgrade --all`: updates the installed programs\n- `winget list`: lists the installed programs\n\n**Simulator note:** `winget` connects to the internet. It does not work in the simulator; the command prints a note.'),
        ty('winget search firefox', 'Komutu dene ve notu oku.', 'Try the command and read the note.'),
        ex('Gerçek bilgisayarda `winget install` önce paketin lisansını gösterir. Kurulum yönetici izni isteyebilir; Windows bir onay penceresi açar. Paketleri yalnız güvendiğin kaynaklardan kur.', 'On a real computer, `winget install` first shows the license of the package. The install can need administrator rights; Windows opens a confirmation window. Install packages only from sources you trust.'),
        quiz(
          'Kurulu bütün programları güncellemek için hangi komutu kullanırsın?',
          'Which command updates all installed programs?',
          [['`winget upgrade --all`', '`winget upgrade --all`'], ['`winget search --all`', '`winget search --all`'], ['`Get-Service --all`', '`Get-Service --all`']],
          0,
          '`winget upgrade` güncellenebilir programları listeler. `--all` hepsini günceller.',
          '`winget upgrade` lists the programs that can be updated. `--all` updates all of them.',
        ),
      ],
    },
  ],
};
for (const m of WINDOWS) m.lessons.push(...(EXTRA_WIN[m.id] ?? []));
