// Error explainer: reads the error text of a failed command and says, in plain words,
// what went wrong and what to try next. For an unknown command it also suggests the
// nearest known name ("lss" -> "ls").
import { registry, Shell, type ExecRecord } from '../shell/shell';
import { stripAnsi } from '../shell/util';
import { E } from '../engines';
import type { T } from '../i18n';
import { UNSIM_MARK, unsimWhat } from '../shell/unsim';

export type Family = 'posix' | 'pwsh' | 'cmd';

export interface ErrHelp {
  /** what the error is (a short id, for tests and styling) */
  id: 'unsim' | 'jq' | 'service' | 'notfound' | 'nofile' | 'perm' | 'exists' | 'isdir' | 'notdir' | 'notempty' | 'usage' | 'syntax';
  text: T;
  /** for an unknown command: the nearest known command name */
  suggest?: string;
}

/** Levenshtein distance; stops early above max */
export function distance(a: string, b: string, max = 3): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let pp: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      // a swap of two letters ("sl" -> "ls") counts as one edit
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, pp[j - 2] + 1);
      cur.push(v);
      if (v < best) best = v;
    }
    if (best > max) return max + 1;
    pp = prev;
    prev = cur;
  }
  return prev[b.length];
}

/** the nearest name: case is ignored; short words allow one edit, longer ones two */
export function nearest(word: string, names: Iterable<string>): string | undefined {
  const w = word.toLowerCase();
  const max = w.length <= 3 ? 1 : 2;
  let best: string | undefined;
  let bestD = max + 1;
  // equal distance: a name with the same letters (a swap), then the same first letter,
  // then the shorter, then the alphabetically first name (a stable result)
  const sorted = (x: string) => [...x].sort().join('');
  const key = (n: string) => [sorted(n.toLowerCase()) === sorted(w) ? 0 : 1, n[0].toLowerCase() === w[0] ? 0 : 1, n.length];
  const better = (a: string, b: string) => {
    const ka = key(a), kb = key(b);
    for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return ka[i] < kb[i];
    return a < b;
  };
  for (const n of names) {
    if (n === word || n.length < 2) continue;
    const d = distance(w, n.toLowerCase(), max);
    if (d < bestD || (d === bestD && best !== undefined && better(n, best))) {
      best = n;
      bestD = d;
    }
  }
  return bestD <= max ? best : undefined;
}

/** the shell family: decides which commands the hints name */
export function familyOf(sh: unknown): Family {
  if (E.win && sh instanceof E.win.CmdShell) return 'cmd';
  if (E.win && sh instanceof E.win.PwshShell) return 'pwsh';
  return 'posix';
}

/** command names the shell knows now (builtins, functions, aliases, programs in PATH) */
export function knownCommands(sh: unknown): Set<string> {
  const names = new Set<string>();
  if (E.win && sh instanceof E.win.CmdShell) {
    for (const n of E.win.CMD_COMMANDS.keys()) names.add(n);
    return names;
  }
  if (E.win && sh instanceof E.win.PwshShell) {
    for (const d of E.win.CMDLETS.values()) if (!d.only || d.only === sh.ps) names.add(d.name);
    for (const n of sh.aliases.keys()) names.add(n);
    for (const n of E.win.EXTERNALS.keys()) names.add(n);
    return names;
  }
  if (E.fish && sh instanceof E.fish.FishShell) return E.fish.commandNames(sh);
  if (E.nu && sh instanceof E.nu.NuShell) return E.nu.nuCommandNames(sh);
  if (sh instanceof Shell) {
    for (const [n, d] of registry) if (d.builtin && (!d.only || d.only === sh.opt.flavor) && (!d.shell || d.shell === sh.opt.name)) names.add(n);
    for (const n of sh.aliases.keys()) names.add(n);
    for (const n of sh.funcs.keys()) names.add(n);
    for (const dir of (sh.getVar('PATH') ?? '').split(':')) {
      const node = dir ? sh.fs.lookup(dir) : null;
      if (node?.type === 'dir') for (const c of node.children!.values()) if ((c.type === 'file' && c.mode & 0o111) || c.type === 'link') names.add(c.name);
    }
    names.delete('[');
    names.delete('[[');
  }
  return names;
}

// the "command not found" formats of the shells: the capture is the name typed
const NOT_FOUND: RegExp[] = [
  /The term '([^']+)' is not recognized/, // PowerShell
  /'([^']+)' is not recognized as an internal or external command/, // cmd.exe
  /Command `([^`]+)` not found/, // Nushell
  /Unknown command: (\S+)/, // fish
  /command not found: (\S+)/, // zsh
  /(?:^|: )([^\s:]+): [Cc]ommand not found/m, // bash, tcsh
  /^(?:\S+: )(?:\d+: )?([^\s:]+): not found\s*$/m, // dash, ash, ksh
  /^([^\s:]+): not found\s*$/m, // FreeBSD sh at the prompt
];

const look: Record<Family, { list: string; where: string; long: string }> = {
  posix: { list: 'ls', where: 'pwd', long: 'ls -l' },
  pwsh: { list: 'Get-ChildItem', where: 'Get-Location', long: 'Get-Acl' },
  cmd: { list: 'dir', where: 'cd', long: 'icacls' },
};

/** the help for a finished command, or null (success, or an error this does not know) */
export function explainError(rec: ExecRecord, sh: unknown): ErrHelp | null {
  if (rec.code === 0) return null;
  const raw = stripAnsi(rec.err || '') || stripAnsi(rec.out || '');
  if (!raw.trim()) return null;
  const fam = familyOf(sh);
  const L = look[fam];
  const win = fam !== 'posix';

  // robocopy exit codes below 8 are not errors (1: files copied, 2: extra files, 3: both)
  if (/ROBOCOPY {5}:: {5}Robust File Copy/.test(raw) && rec.code < 8) return null;
  if (/ERROR : (Invalid Parameter|No Destination Directory Specified)/.test(raw))
    return {
      id: 'usage',
      text: {
        tr: 'robocopy önce kaynak klasörü, sonra hedef klasörü ister: `robocopy Belgeler Yedek /E`. Seçenekler bölü işaretiyle başlar (`/E`, `/MIR`, `/L`). Tüm seçenekler için `robocopy /?` yaz.',
        en: 'robocopy needs the source folder first, then the destination folder: `robocopy Documents Backup /E`. Options start with a slash (`/E`, `/MIR`, `/L`). Type `robocopy /?` for all options.',
      },
    };

  // services (Get-Service, Start-Service, Stop-Service)
  const svc = (tr: string, en: string): ErrHelp => ({ id: 'service', text: { tr, en } });
  if (/Cannot find any service with (service|display) name/.test(raw))
    return svc('Bu adda bir servis yok. Servis adı ile görünen ad farklıdır (`Spooler` ve `Print Spooler`). Adı bulmak için `Get-Service *bir_parça*` veya `Get-Service -DisplayName *bir_parça*` yaz.', 'There is no service with this name. The service name and the display name are different (`Spooler` and `Print Spooler`). To find the name, type `Get-Service *part*` or `Get-Service -DisplayName *part*`.');
  if (/because it has dependent services/.test(raw))
    return svc('Başka servisler bu servise bağlı. Onları görmek için `Get-Service ad -DependentServices` yaz. `-Force` onları da durdurur; bunu yalnız ne yaptığını biliyorsan kullan.', 'Other services need this service. To see them, type `Get-Service name -DependentServices`. `-Force` stops them too; use it only when you know what it does.');
  if (/cannot be (started|stopped|configured) due to the following error/.test(raw))
    return svc('Bir servisi başlatmak, durdurmak veya ayarlamak yönetici yetkisi ister. Gerçek Windows\'ta PowerShell\'i "Yönetici olarak çalıştır" ile aç. Ne olacağını görmek için komutun sonuna `-WhatIf` ekle; bu hiçbir şeyi değiştirmez.', 'Starting, stopping or changing a service needs administrator rights. On real Windows, open PowerShell with "Run as administrator". To see what would happen, add `-WhatIf` to the command; it changes nothing.');

  // jq reports its own errors; they are not shell errors
  if (/^jq: (error|parse error)/m.test(raw)) {
    const jq = (tr: string, en: string): ErrHelp => ({ id: 'jq', text: { tr, en } });
    if (/is not defined/.test(raw)) return jq('jq bu adda bir işlev bilmiyor. Bir alanı seçmek için adın başına nokta koy: `.ad`, `jq foo` değil `jq .foo`.', 'jq knows no function with this name. To select a field, put a dot before the name: `.name`, `jq .foo`, not `jq foo`.');
    if (/compile error/.test(raw)) return jq('jq filtreyi okuyamadı. Filtreyi tek tırnak içine al (`jq \'.[] | .ad\' dosya.json`) ve parantezleri, köşeli parantezleri kontrol et.', 'jq could not read the filter. Put the filter in single quotes (`jq \'.[] | .name\' file.json`) and check the brackets.');
    if (/Cannot index array with/.test(raw)) return jq('Girdi bir dizi (`[...]`). Alanı seçmeden önce öğelere geç: `.[] | .ad` veya `.[0].ad`.', 'The input is an array (`[...]`). Go to its items before you select a field: `.[] | .name` or `.[0].name`.');
    if (/Cannot index (string|number|boolean) with/.test(raw)) return jq('Bu değer bir nesne değil, bu yüzden alanı yok. `jq .` ile girdinin yapısına bak.', 'This value is not an object, so it has no fields. Look at the structure of the input with `jq .`.');
    if (/Cannot iterate over/.test(raw)) return jq('`.[]` yalnız dizi ve nesnelerde çalışır. Bu değer tek bir değer. `jq .` ile girdinin yapısına bak.', '`.[]` works only on arrays and objects. This value is a single value. Look at the structure of the input with `jq .`.');
    if (/parse error|Could not open/.test(raw)) return jq('Girdi geçerli JSON değil veya dosya yok. Dosya adını ve JSON metnini kontrol et (tırnaklar, virgüller, kapanan parantezler).', 'The input is not valid JSON, or the file does not exist. Check the file name and the JSON text (quotes, commas, closing brackets).');
    return jq('jq filtreyi bu girdiye uygulayamadı. `jq .` ile girdinin yapısına bak, sonra filtreyi adım adım kur.', 'jq could not apply the filter to this input. Look at the structure of the input with `jq .`, then build the filter step by step.');
  }

  // a real command that this simulator does not run (the engines print UNSIM_MARK)
  const um = raw.match(new RegExp(`([^\\s:'\`]+): ${UNSIM_MARK}`));
  if (um) {
    const name = um[1];
    const what = unsimWhat(name);
    return {
      id: 'unsim',
      text: {
        tr: `\`${name}\` gerçek bir komuttur${what ? `: ${what.tr}` : '.'} Terminal Kadıköy bu komutu çalıştırmaz, bu yüzden çıktısını gösteremez. Komutu gerçek bir bilgisayarda dene.`,
        en: `\`${name}\` is a real command${what ? `: it ${what.en}` : '.'} Terminal Kadıköy does not run this command, so it cannot show its output. Try the command on a real computer.`,
      },
    };
  }

  for (const re of NOT_FOUND) {
    const m = raw.match(re);
    if (!m) continue;
    const name = m[1].replace(/`/g, '');
    const sug = nearest(name, knownCommands(sh));
    const base: T = {
      tr: `\`${name}\` adında bir komut yok. Kabuk bu adı tanımadı.`,
      en: `There is no command named \`${name}\`. The shell does not know this name.`,
    };
    if (sug)
      return {
        id: 'notfound',
        suggest: sug,
        text: { tr: `${base.tr} Şunu mu demek istedin: \`${sug}\`? Yukarı okla satırı geri getir ve düzelt.`, en: `${base.en} Did you mean \`${sug}\`? Press the Up arrow to get the line back and correct it.` },
      };
    return {
      id: 'notfound',
      text: {
        tr: `${base.tr} Yazımı kontrol et.${win ? '' : ' Büyük ve küçük harf farklıdır.'} Komut doğru yazıldıysa bu sistemde kurulu değildir.`,
        en: `${base.en} Check the spelling.${win ? '' : ' Upper case and lower case are different.'} If the spelling is correct, the command is not installed on this system.`,
      },
    };
  }

  if (/Permission denied|permission_denied|EACCES|Access is denied|Access to the path .* is denied|UnauthorizedAccess|Operation not permitted/i.test(raw))
    return {
      id: 'perm',
      text: win
        ? { tr: 'Bu işlem için yetkin yok. Sistem dosyalarını değiştirmek için yönetici olarak açılmış bir pencere gerekir.', en: 'You do not have permission for this. To change system files, you need a window that runs as administrator.' }
        : {
            tr: `Bu dosya veya klasör için yetkin yok. İzinleri görmek için \`${L.long}\` yaz. Bir sistem dosyasını değiştirmek için komutun başına \`sudo\` (OpenBSD'de \`doas\`) gerekir.`,
            en: `You do not have permission for this file or folder. Type \`${L.long}\` to see the permissions. To change a system file, put \`sudo\` (\`doas\` on OpenBSD) before the command.`,
          },
    };

  if (/File exists|already exists/i.test(raw))
    return {
      id: 'exists',
      text: { tr: `Bu adda bir dosya veya klasör zaten var. \`${L.list}\` ile bak. Başka bir ad seç veya önce eskisini sil.`, en: `A file or folder with this name already exists. Look with \`${L.list}\`. Choose another name, or remove the old one first.` },
    };

  if (/Directory not empty|is not empty|directory is not empty/i.test(raw))
    return {
      id: 'notempty',
      text: win
        ? { tr: 'Klasör boş değil. İçindekilerle birlikte silmek için PowerShell\'de `-Recurse`, cmd\'de `rmdir /s` kullan. Silmeden önce içine bak.', en: 'The folder is not empty. To remove it with its contents, use `-Recurse` in PowerShell or `rmdir /s` in cmd. Look inside before you remove it.' }
        : { tr: 'Klasör boş değil. `rmdir` yalnız boş klasörü siler. İçindekilerle silmek için `rm -r` kullan. Silmeden önce `ls` ile içine bak.', en: 'The folder is not empty. `rmdir` removes only an empty folder. To remove it with its contents, use `rm -r`. Look inside with `ls` before you remove it.' },
    };

  if (/Is a directory|is a directory|is_a_directory/i.test(raw))
    return {
      id: 'isdir',
      text: {
        tr: 'Bu ad bir klasör, dosya değil. Dosya bekleyen bir komuta klasör verdin. Klasörün içine girmek için `cd`, kopyalamak veya silmek için `-r` seçeneğini kullan.',
        en: 'This name is a folder, not a file. You gave a folder to a command that expects a file. Use `cd` to go into it, or the `-r` option to copy or remove it.',
      },
    };

  if (/Not a directory|is not a directory|directory name is invalid/i.test(raw))
    return {
      id: 'notdir',
      text: { tr: 'Bu ad bir dosya, klasör değil. Yolun ortasındaki bir parça klasör olmalı.', en: 'This name is a file, not a folder. A part in the middle of a path must be a folder.' },
    };

  // dash: "can't cd to X" for a missing path and for a file alike
  if (/can't cd to/.test(raw))
    return {
      id: 'nofile',
      text: {
        tr: '`cd` bu yola giremedi: yol yok veya bir klasör değil. `ls -l` ile bak: klasörlerin satırı `d` ile başlar.',
        en: '`cd` could not go to this path: it does not exist or it is not a folder. Look with `ls -l`: the line of a folder starts with `d`.',
      },
    };

  if (/No such file or directory|Cannot find path|cannot find the (?:file|path) specified|does not exist|directory_not_found|file_not_found|can't open|cannot access|not find file|File Not Found/i.test(raw))
    return {
      id: 'nofile',
      text: {
        tr: `Bu yol yok. \`${L.where}\` ile nerede olduğuna, \`${L.list}\` ile burada ne olduğuna bak.${win ? '' : ' Büyük ve küçük harf farklıdır.'} Tab tuşu adı senin yerine tamamlar ve yazım hatasını önler.`,
        en: `This path does not exist. Type \`${L.where}\` to see where you are and \`${L.list}\` to see what is here.${win ? '' : ' Upper case and lower case are different.'} The Tab key completes the name for you and prevents typing errors.`,
      },
    };

  if (/missing (?:file )?operand|missing_positional|Missing required positional|^usage:|^Usage:|The syntax of the command is incorrect|requires an argument|missing argument|Missing an argument/im.test(raw))
    return {
      id: 'usage',
      text: {
        tr: `Komutun bir bilgiye ihtiyacı var ama verilmedi (örneğin bir dosya adı). Doğru kullanımı görmek için ${fam === 'cmd' ? '`komut /?`' : fam === 'pwsh' ? '`Get-Help komut`' : '`man komut` veya `komut --help`'} yaz.`,
        en: `The command needs an input that you did not give (for example a file name). To see the correct use, type ${fam === 'cmd' ? '`command /?`' : fam === 'pwsh' ? '`Get-Help command`' : '`man command` or `command --help`'}.`,
      },
    };

  if (/syntax error|parse error|ParserError|Missing end|Unexpected token|unexpected end|Unexpected|unexpected|was unexpected at this time|nu::parser/i.test(raw))
    return {
      id: 'syntax',
      text: {
        tr: 'Kabuk satırı okuyamadı: bir işaret eksik veya fazla. Tırnakları, parantezleri ve `|` `;` `&` işaretlerini kontrol et. Her açılan tırnak kapanmalı.',
        en: 'The shell could not read the line: a sign is missing or extra. Check the quotes, the brackets, and the `|` `;` `&` signs. Every quote that opens must close.',
      },
    };

  return null;
}
