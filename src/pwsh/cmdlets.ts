// PowerShell cmdlets and the Windows programs that the lessons use.
import type { PwshShell, RunCtx } from './shell';
import { treeLines } from '../cmd/tree';
import { PsError, PsExit, truthy, toNum, cmp, stripAnsi, at } from './shell';
import { PSObj, Hashtable, ScriptBlock, FileItem, ProcessItem, FormatText, PsFlavor, getProp, str, formatTable, formatList, propNames, typeNameOf, netDate, ServiceItem, SvcRow, EnumVal, MEMBER_TYPE } from './values';
import { toWin, isHidden, wild, hasWild, DriveError } from './paths';
import { FsError } from '../shell/vfs';

export interface PDef {
  name: string;
  aliases?: string[];
  pos?: number;
  sw?: boolean;
  type?: string;
  /** takes the remaining positional values (Write-Output a b c) */
  rest?: boolean;
  /** the parameter exists only in this PowerShell version */
  ps?: PsFlavor;
}
export interface Bound {
  get(n: string): unknown;
  has(n: string): boolean;
  sw(n: string): boolean;
  /** where the value of a named parameter is in the source line */
  at?(n: string): [number, number] | undefined;
  rest: unknown[];
  common: Record<string, unknown>;
}
export interface Call {
  sh: PwshShell;
  input: unknown[] | null;
  ctx: RunCtx;
  name: string;
  /** the name as the user typed it (an alias, or another case) */
  typed?: string;
  error(e: PsError): void;
}
export interface CmdletDef {
  name: string;
  params: PDef[];
  synopsis: string;
  description?: string;
  examples?: [string, string][];
  module?: string;
  only?: PsFlavor;
  acceptsRest?: boolean;
  kind?: 'Cmdlet' | 'Function' | 'Application';
  path?: string;
  run(b: Bound, c: Call): Promise<unknown[]> | unknown[];
}

export const CMDLETS = new Map<string, CmdletDef>();
export const EXTERNALS = new Map<string, CmdletDef>();
function def(d: CmdletDef) {
  CMDLETS.set(d.name.toLowerCase(), d);
}
function ext(name: string, d: Omit<CmdletDef, 'params' | 'name'>) {
  EXTERNALS.set(name, { ...d, name: name.toUpperCase() + '.EXE', params: [], acceptsRest: true, kind: 'Application', path: d.path });
}

const MGMT = 'Microsoft.PowerShell.Management';
const UTIL = 'Microsoft.PowerShell.Utility';
const CORE = 'Microsoft.PowerShell.Core';
const SEC = 'Microsoft.PowerShell.Security';

export const ALIASES: Record<string, string> = {
  '?': 'Where-Object', '%': 'ForEach-Object', ac: 'Add-Content', cat: 'Get-Content', cd: 'Set-Location', chdir: 'Set-Location', clc: 'Clear-Content', clear: 'Clear-Host', clhy: 'Clear-History', cls: 'Clear-Host', copy: 'Copy-Item', cp: 'Copy-Item', cpi: 'Copy-Item', del: 'Remove-Item', dir: 'Get-ChildItem', echo: 'Write-Output', erase: 'Remove-Item', fl: 'Format-List', foreach: 'ForEach-Object', ft: 'Format-Table', fw: 'Format-Wide', gal: 'Get-Alias', gc: 'Get-Content', gci: 'Get-ChildItem', gcm: 'Get-Command', gdr: 'Get-PSDrive', ghy: 'Get-History', gi: 'Get-Item', gl: 'Get-Location', gm: 'Get-Member', gps: 'Get-Process', group: 'Group-Object', gv: 'Get-Variable', h: 'Get-History', history: 'Get-History', kill: 'Stop-Process', ls: 'Get-ChildItem', man: 'help', md: 'mkdir', measure: 'Measure-Object', mi: 'Move-Item', move: 'Move-Item', mv: 'Move-Item', nal: 'New-Alias', ni: 'New-Item', ps: 'Get-Process', pwd: 'Get-Location', r: 'Invoke-History', rd: 'Remove-Item', ren: 'Rename-Item', ri: 'Remove-Item', rm: 'Remove-Item', rmdir: 'Remove-Item', rni: 'Rename-Item', rv: 'Remove-Variable', sal: 'Set-Alias', saps: 'Start-Process', sc: 'Set-Content', select: 'Select-Object', sl: 'Set-Location', sleep: 'Start-Sleep', sls: 'Select-String', sort: 'Sort-Object', spps: 'Stop-Process', start: 'Start-Process', sv: 'Set-Variable', tee: 'Tee-Object', type: 'Get-Content', where: 'Where-Object', write: 'Write-Output', gu: 'Get-Unique', ii: 'Invoke-Item', gsv: 'Get-Service', sasv: 'Start-Service', spsv: 'Stop-Service', epcsv: 'Export-Csv', ipcsv: 'Import-Csv',
};

// ------------------------------------------------------------------ helpers
const cmdId = (name: string) => `Microsoft.PowerShell.Commands.${name.replace('-', '')}Command`;
export function notFound(win: string, cmd: string) {
  return new PsError(`Cannot find path '${win}' because it does not exist.`, 'ObjectNotFound', win, 'ItemNotFoundException', `PathNotFound,${cmdId(cmd)}`);
}
function denied(win: string, cmd: string, id = 'UnauthorizedAccessError') {
  return new PsError(`Access to the path '${win}' is denied.`, 'PermissionDenied', win, 'UnauthorizedAccessException', `${id},${cmdId(cmd)}`);
}
function list(v: unknown): unknown[] {
  if (v === undefined) return [];
  return Array.isArray(v) ? v : [v];
}
function paths(b: Bound, c: Call, param = 'Path', fallback?: string): string[] {
  const fromParam = list(b.get(param)).map((x) => (x instanceof FileItem ? x.win : str(x)));
  if (fromParam.length) return fromParam;
  if (b.has('LiteralPath')) return list(b.get('LiteralPath')).map(str);
  const fromInput = (c.input ?? []).map((x) => (x instanceof FileItem ? x.win : x instanceof PSObj && x.has('FullName') ? str(x.get('FullName')) : x instanceof PSObj && x.has('Path') ? str(x.get('Path')) : str(x)));
  if (fromInput.length) return fromInput;
  return fallback !== undefined ? [fallback] : [];
}
function itemsOrError(c: Call, p: string, cmd: string, force = false): FileItem[] {
  const items = c.sh.resolveItems(p).filter((i) => force || !i.hidden || !hasWild(p));
  if (!items.length && !hasWild(p)) c.error(notFound(winOf(c, p), cmd));
  return items;
}
function winOf(c: Call, p: string) {
  try {
    return toWin(c.sh.abs(p));
  } catch {
    return p;
  }
}
function lines(text: string): string[] {
  if (text === '') return [];
  const l = text.replace(/\r\n/g, '\n').split('\n');
  if (l[l.length - 1] === '') l.pop();
  return l;
}
function confirm(c: Call, title: string, text: string, defYes: boolean): Promise<boolean | null> {
  c.sh.write(`\n${title}\n${text}\n`);
  return c.sh.host.readLine(`[Y] Yes  [A] Yes to All  [N] No  [L] No to All  [S] Suspend  [?] Help (default is "${defYes ? 'Y' : 'N'}"): `).then((a) => {
    if (a === null) return null;
    const x = a.trim().toLowerCase();
    if (!x) return defYes;
    return x === 'y' || x === 'a';
  });
}
function fsCall<T>(c: Call, cmd: string, win: string, fn: () => T): T | undefined {
  try {
    return fn();
  } catch (e) {
    if (e instanceof FsError) {
      if (e.code === 'EACCES') c.error(denied(win, cmd));
      else if (e.code === 'ENOENT') c.error(new PsError(`Could not find a part of the path '${win}'.`, 'WriteError', win, 'DirectoryNotFoundException', `${cmd}IOError,${cmdId(cmd)}`));
      else if (e.code === 'EEXIST') c.error(new PsError('Cannot create a file when that file already exists.', 'WriteError', win, 'IOException', `${cmd}IOError,${cmdId(cmd)}`));
      else c.error(new PsError(e.message, 'WriteError', win, 'IOException', `${cmd}IOError,${cmdId(cmd)}`));
      return undefined;
    }
    throw e;
  }
}
/** a missing mandatory array parameter: the console asks for the values, one per line (empty line ends) */
async function askMandatory(c: Call, cmd: string, param: string): Promise<string[]> {
  const missing = () => c.error(new PsError(`Cannot process command because of one or more missing mandatory parameters: ${param}.`, 'InvalidArgument', '', 'ParameterBindingException', `MissingMandatoryParameter,${cmdId(cmd)}`));
  c.sh.write(`\ncmdlet ${cmd} at command pipeline position 1\nSupply values for the following parameters:\n`);
  const vals: string[] = [];
  for (let i = 0; ; i++) {
    const v = await c.sh.host.readLine(`${param}[${i}]: `);
    if (v === null) {
      if (!vals.length) missing();
      return [];
    }
    if (v === '') break;
    vals.push(v);
  }
  if (!vals.length) missing();
  return vals;
}
const sortNames = (a: string, b: string) => a.toLowerCase().localeCompare(b.toLowerCase());

const COLORS: Record<string, string> = { black: '30', darkblue: '34', darkgreen: '32', darkcyan: '36', darkred: '31', darkmagenta: '35', darkyellow: '33', gray: '37', darkgray: '90', blue: '94', green: '92', cyan: '96', red: '91', magenta: '95', yellow: '93', white: '97' };

// ------------------------------------------------------------------ location
def({
  name: 'Get-Location',
  module: MGMT,
  synopsis: 'Gets information about the current working location.',
  description: 'The Get-Location cmdlet gets an object that represents the current directory, much like the print working directory (pwd) command.',
  examples: [['Get-Location', 'Shows the current folder.']],
  params: [],
  run: (_b, c) => [new PSObj('System.Management.Automation.PathInfo', { Path: c.sh.winCwd, __str: c.sh.winCwd })],
});

def({
  name: 'Set-Location',
  module: MGMT,
  synopsis: 'Sets the current working location to a specified location.',
  description: 'The Set-Location cmdlet sets the working location to a specified location. That location could be a directory, a subdirectory, or a registry location.',
  examples: [['Set-Location -Path C:\\Windows', 'Goes to the C:\\Windows folder.'], ['Set-Location ..', 'Goes to the parent folder.'], ['Set-Location ~', 'Goes to your home folder.']],
  params: [{ name: 'Path', pos: 0 }, { name: 'LiteralPath', aliases: ['PSPath'] }, { name: 'PassThru', sw: true }],
  run: (b, c) => {
    const sh = c.sh;
    let p = b.has('Path') ? str(b.get('Path')) : b.has('LiteralPath') ? str(b.get('LiteralPath')) : null;
    if (p === null) {
      if (sh.ps === '5') return [];
      p = '~';
    }
    if (p === '-' && sh.ps === '7') {
      const prev = sh.locStack.pop();
      if (!prev) {
        c.error(new PsError('There is no location history left to navigate backwards.', 'InvalidOperation', '', 'InvalidOperationException', `InvalidOperation,${cmdId('Set-Location')}`));
        return [];
      }
      sh.cwd = prev;
      return [];
    }
    let target: string;
    let items: FileItem[];
    try {
      items = sh.resolveItems(p);
      target = items[0]?.path ?? sh.abs(p);
    } catch (e) {
      if (e instanceof DriveError) throw e;
      throw e;
    }
    const it = items[0];
    if (!it || !it.isDir) {
      c.error(notFound(toWin(target), 'Set-Location'));
      return [];
    }
    if (!sh.fs.canRead(it.node) || !(it.node.mode & 0o111) && it.node.owner !== sh.opt.user) {
      c.error(denied(it.win, 'Set-Location'));
      return [];
    }
    sh.locStack.push(sh.cwd);
    sh.cwd = it.path;
    return b.sw('PassThru') ? [new PSObj('System.Management.Automation.PathInfo', { Path: sh.winCwd, __str: sh.winCwd })] : [];
  },
});
def({ name: 'cd..', kind: 'Function', module: '', synopsis: 'Goes to the parent folder.', params: [], run: (_b, c) => CMDLETS.get('set-location')!.run(bound({ Path: '..' }), c) });
def({ name: 'cd\\', kind: 'Function', module: '', synopsis: 'Goes to the root of the drive.', params: [], run: (_b, c) => CMDLETS.get('set-location')!.run(bound({ Path: '\\' }), c) });

/** a Bound object for calling one cmdlet from another */
function bound(vals: Record<string, unknown>): Bound {
  return { get: (n) => vals[n], has: (n) => n in vals, sw: (n) => !!vals[n], rest: [], common: {} };
}

// ------------------------------------------------------------------ items
function childrenOf(c: Call, it: FileItem, force: boolean): FileItem[] {
  if (!c.sh.fs.canRead(it.node)) {
    c.error(denied(it.win, 'Get-ChildItem', 'DirUnauthorizedAccessError'));
    return [];
  }
  const kids = [...it.node.children!.values()].map((n) => c.sh.item((it.path === '/' ? '' : it.path) + '/' + n.name)!).filter((k) => k && (force || !k.hidden));
  const dirs = kids.filter((k) => k.isDir).sort((a, b) => sortNames(a.Name, b.Name));
  const files = kids.filter((k) => !k.isDir).sort((a, b) => sortNames(a.Name, b.Name));
  return [...dirs, ...files];
}

def({
  name: 'Get-ChildItem',
  module: MGMT,
  synopsis: 'Gets the items and child items in one or more specified locations.',
  description: 'The Get-ChildItem cmdlet gets the items in one or more specified locations. If the item is a container, it gets the items inside the container, known as child items. You can use the Recurse parameter to get items in all child containers.',
  examples: [['Get-ChildItem', 'Lists the files and folders in the current folder.'], ['Get-ChildItem -Path C:\\Windows -Filter *.exe', 'Lists the .exe files in C:\\Windows.'], ['Get-ChildItem -Recurse -File', 'Lists all files in this folder and its subfolders.'], ['Get-ChildItem -Force', 'Also shows hidden items.']],
  params: [{ name: 'Path', pos: 0, type: 'System.String[]' }, { name: 'Filter', pos: 1 }, { name: 'Include' }, { name: 'Exclude' }, { name: 'Recurse', aliases: ['s', 'r'], sw: true }, { name: 'Depth', type: 'System.UInt32' }, { name: 'Force', sw: true }, { name: 'Name', sw: true }, { name: 'File', sw: true }, { name: 'Directory', aliases: ['ad'], sw: true }, { name: 'Hidden', sw: true }, { name: 'LiteralPath' }],
  run: (b, c) => {
    const sh = c.sh;
    const ps = paths(b, c, 'Path', '.');
    const out: unknown[] = [];
    const force = b.sw('Force') || b.sw('Hidden');
    const filter = b.has('Filter') ? wild(str(b.get('Filter'))) : null;
    const include = list(b.get('Include')).map((x) => wild(str(x)));
    const exclude = list(b.get('Exclude')).map((x) => wild(str(x)));
    const maxDepth = b.has('Depth') ? toNum(b.get('Depth')) : b.sw('Recurse') ? Infinity : 0;
    const keep = (it: FileItem) => (!filter || filter.test(it.Name)) && (!include.length || include.some((r) => r.test(it.Name))) && !exclude.some((r) => r.test(it.Name)) && (!b.sw('File') || !it.isDir) && (!b.sw('Directory') || it.isDir) && (!b.sw('Hidden') || it.hidden);
    for (const p of ps) {
      if (/^env:\\?$/i.test(p)) {
        for (const [k, v] of [...sh.env].sort((a, b2) => sortNames(a[0], b2[0]))) out.push(new PSObj('System.Collections.DictionaryEntry', { Name: k, Value: v, __table: true }));
        continue;
      }
      const base = itemsOrError(c, p, 'Get-ChildItem', force);
      const root = base.length === 1 && base[0].isDir && !hasWild(p) ? base[0] : null;
      const walk = (dir: FileItem, depth: number) => {
        const kids = childrenOf(c, dir, force);
        for (const k of kids) if (keep(k)) out.push(b.sw('Name') ? relName(root ?? dir, k) : k);
        if (depth < maxDepth) for (const k of kids) if (k.isDir) walk(k, depth + 1);
      };
      if (root) walk(root, 0);
      else
        for (const it of base) {
          if (it.isDir && b.sw('Recurse')) walk(it, 0);
          else if (keep(it) || !filter) out.push(b.sw('Name') ? it.Name : it);
        }
    }
    return out;
  },
});
function relName(root: FileItem, k: FileItem) {
  return k.win.slice(root.win.length).replace(/^\\/, '');
}

def({
  name: 'Get-Item',
  module: MGMT,
  synopsis: 'Gets the item at the specified location.',
  params: [{ name: 'Path', pos: 0 }, { name: 'Force', sw: true }],
  run: (b, c) => {
    const out: FileItem[] = [];
    for (const p of paths(b, c)) {
      const items = c.sh.resolveItems(p).filter((i) => b.sw('Force') || !i.hidden);
      if (!items.length) {
        const it = c.sh.resolveItems(p)[0];
        c.error(it ? new PsError(`Could not find item ${it.win}.`, 'ObjectNotFound', it.win, 'IOException', `ItemNotFound,${cmdId('Get-Item')}`) : notFound(winOf(c, p), 'Get-Item'));
      }
      out.push(...items);
    }
    return out;
  },
});

def({
  name: 'New-Item',
  module: MGMT,
  synopsis: 'Creates a new item.',
  description: 'The New-Item cmdlet creates a new item and sets its value. The types of items that can be created depend on the location of the item. In the file system, New-Item creates files and folders.',
  examples: [['New-Item -Path notes.txt -ItemType File', 'Creates an empty file.'], ['New-Item -Name projects -ItemType Directory', 'Creates a folder.'], ['New-Item -Path hello.txt -Value "Hello"', 'Creates a file with text in it.']],
  params: [{ name: 'Path', pos: 0, type: 'System.String[]' }, { name: 'Name' }, { name: 'ItemType', aliases: ['Type'] }, { name: 'Value', aliases: ['Target'] }, { name: 'Force', sw: true }],
  run: (b, c) => {
    const sh = c.sh;
    const type = str(b.get('ItemType') ?? 'File').toLowerCase();
    const isDir = /^d/.test(type);
    if (!/^(f|d)/.test(type)) {
      c.error(new PsError('The type is not a known type for the file system. Only "file","directory","junction","hardlink" or "symboliclink" can be specified.', 'InvalidArgument', '', 'InvalidOperationException', `Argument,${cmdId('New-Item')}`));
      return [];
    }
    const bases = b.has('Path') ? list(b.get('Path')).map(str) : ['.'];
    if (!b.has('Path') && !b.has('Name')) {
      c.error(new PsError("Cannot process command because of one or more missing mandatory parameters: Path.", 'InvalidArgument', '', 'ParameterBindingException', `MissingMandatoryParameter,${cmdId('New-Item')}`));
      return [];
    }
    const out: unknown[] = [];
    for (const base of bases) {
      const full = b.has('Name') ? sh.abs(base) + '/' + str(b.get('Name')) : sh.abs(base);
      const win = toWin(full);
      const existing = sh.fs.lookup(full);
      if (existing) {
        if (isDir && existing.type === 'dir') {
          if (b.sw('Force')) {
            out.push(sh.item(full));
            continue;
          }
          c.error(new PsError(`An item with the specified name ${win} already exists.`, 'ResourceExists', win, 'IOException', `DirectoryExist,${cmdId('New-Item')}`));
          continue;
        }
        if (!isDir && !b.sw('Force')) {
          c.error(new PsError(`The file '${win}' already exists.`, 'WriteError', win, 'IOException', `NewItemIOError,${cmdId('New-Item')}`));
          continue;
        }
      }
      const r = fsCall(c, 'New-Item', win, () => {
        if (isDir) sh.fs.mkdir(full, true);
        else {
          if (b.sw('Force')) sh.fs.mkdir(full.slice(0, full.lastIndexOf('/')) || '/', true);
          sh.fs.writeFile(full, b.has('Value') ? str(b.get('Value')) : '');
        }
        return true;
      });
      if (r) out.push(sh.item(full));
    }
    return out;
  },
});
def({
  name: 'mkdir',
  kind: 'Function',
  module: '',
  synopsis: 'Creates a new directory (a short form of New-Item -ItemType Directory).',
  params: [{ name: 'Path', pos: 0, type: 'System.String[]', rest: true }, { name: 'Name' }, { name: 'Force', sw: true }],
  // mkdir is a function that calls New-Item, so its errors name New-Item
  run: (b, c) => CMDLETS.get('new-item')!.run(bound({ Path: b.get('Path'), ItemType: 'Directory', ...(b.has('Name') ? { Name: b.get('Name') } : {}), Force: b.sw('Force') }), { ...c, error: (e) => c.sh.emitError(e, 'New-Item', c.ctx, c.sh.ps === '7' ? 'New-Item' : c.typed) }),
});

def({
  name: 'Remove-Item',
  module: MGMT,
  synopsis: 'Deletes the specified items.',
  description: 'The Remove-Item cmdlet deletes one or more items. Deleted files do not go to the Recycle Bin. A folder that has items in it is only deleted with the Recurse parameter, or after you confirm.',
  examples: [['Remove-Item notes.txt', 'Deletes a file.'], ['Remove-Item old -Recurse', 'Deletes a folder and everything in it.'], ['Remove-Item *.tmp', 'Deletes all .tmp files in the current folder.']],
  params: [{ name: 'Path', pos: 0, type: 'System.String[]', rest: true }, { name: 'Recurse', aliases: ['r'], sw: true }, { name: 'Force', sw: true }, { name: 'Filter' }, { name: 'Include' }, { name: 'Exclude' }, { name: 'LiteralPath' }],
  run: async (b, c) => {
    const sh = c.sh;
    for (const p of paths(b, c)) {
      const items = itemsOrError(c, p, 'Remove-Item', b.sw('Force'));
      for (const it of items) {
        if (b.common.whatif) {
          sh.write(`What if: Performing the operation "${it.isDir ? 'Remove Directory' : 'Remove File'}" on target "${it.win}".\n`);
          continue;
        }
        if (it.isDir && it.node.children!.size && !b.sw('Recurse')) {
          const yes = await confirm(c, 'Confirm', `The item at ${it.win} has children and the Recurse parameter was not specified. If you continue, all children will be removed with the item. Are you sure you want to continue?`, true);
          if (!yes) continue;
        }
        if (sh.cwd === it.path || sh.cwd.startsWith(it.path + '/')) {
          c.error(new PsError(`Cannot remove the item at '${it.win}' because it is in use.`, 'NotSpecified', '', 'PSInvalidOperationException', `InvalidOperation,${cmdId('Remove-Item')}`));
          continue;
        }
        fsCall(c, 'Remove-Item', it.win, () => sh.fs.remove(it.path, true));
      }
    }
    return [];
  },
});

function copyOrMove(cmd: 'Copy-Item' | 'Move-Item') {
  return async (b: Bound, c: Call) => {
    const sh = c.sh;
    const dest = b.has('Destination') ? str(b.get('Destination')) : '.';
    for (const p of paths(b, c)) {
      const items = itemsOrError(c, p, cmd);
      for (const it of items) {
        let target = sh.abs(dest);
        const tnode = sh.fs.lookup(target);
        if (tnode?.type === 'dir') target = (target === '/' ? '' : target) + '/' + it.Name;
        const twin = toWin(target);
        if (cmd === 'Move-Item') {
          if (sh.fs.lookup(target) && !b.sw('Force')) {
            c.error(new PsError('Cannot create a file when that file already exists.', 'WriteError', it.win, 'IOException', `MoveDirectoryItemIOError,${cmdId(cmd)}`));
            continue;
          }
          if (!sh.fs.lookup(target.slice(0, target.lastIndexOf('/')) || '/')) {
            c.error(new PsError(`Could not find a part of the path.`, 'WriteError', it.win, 'DirectoryNotFoundException', `MoveFileInfoItemIOError,${cmdId(cmd)}`));
            continue;
          }
          fsCall(c, cmd, twin, () => sh.fs.move(it.path, target));
        } else {
          if (!sh.fs.lookup(target.slice(0, target.lastIndexOf('/')) || '/')) {
            c.error(new PsError(`Could not find a part of the path '${twin}'.`, 'WriteError', it.win, 'DirectoryNotFoundException', `CopyDirectoryInfoItemIOError,${cmdId(cmd)}`));
            continue;
          }
          if (it.isDir && !b.sw('Recurse')) fsCall(c, cmd, twin, () => sh.fs.lookup(target) || sh.fs.mkdir(target));
          else fsCall(c, cmd, twin, () => sh.fs.copy(it.path, target));
        }
        if (b.sw('PassThru')) return [sh.item(target)];
      }
    }
    return [];
  };
}
def({
  name: 'Copy-Item',
  module: MGMT,
  synopsis: 'Copies an item from one location to another.',
  description: 'The Copy-Item cmdlet copies an item from one location to another location. To copy a folder with its contents, use the Recurse parameter.',
  examples: [['Copy-Item notes.txt backup.txt', 'Copies a file.'], ['Copy-Item notes.txt Documents', 'Copies a file into a folder.'], ['Copy-Item photos photos2 -Recurse', 'Copies a folder with its contents.']],
  params: [{ name: 'Path', pos: 0 }, { name: 'Destination', pos: 1 }, { name: 'Recurse', sw: true }, { name: 'Force', sw: true }, { name: 'PassThru', sw: true }, { name: 'LiteralPath' }],
  run: copyOrMove('Copy-Item'),
});
def({
  name: 'Move-Item',
  module: MGMT,
  synopsis: 'Moves an item from one location to another.',
  description: 'The Move-Item cmdlet moves an item, including its properties, contents, and child items, from one location to another location. Moving to a new name in the same folder renames the item.',
  examples: [['Move-Item notes.txt Documents', 'Moves a file into the Documents folder.'], ['Move-Item old.txt new.txt', 'Renames a file.']],
  params: [{ name: 'Path', pos: 0 }, { name: 'Destination', pos: 1 }, { name: 'Force', sw: true }, { name: 'PassThru', sw: true }, { name: 'LiteralPath' }],
  run: copyOrMove('Move-Item'),
});
def({
  name: 'Rename-Item',
  module: MGMT,
  synopsis: 'Renames an item in a PowerShell provider namespace.',
  examples: [['Rename-Item notes.txt notes-old.txt', 'Renames a file.']],
  params: [{ name: 'Path', pos: 0 }, { name: 'NewName', pos: 1 }, { name: 'Force', sw: true }, { name: 'PassThru', sw: true }, { name: 'LiteralPath' }],
  run: (b, c) => {
    const sh = c.sh;
    const nn = str(b.get('NewName') ?? '');
    if (!nn) {
      c.error(new PsError("Cannot bind argument to parameter 'NewName' because it is an empty string.", 'InvalidData', '', 'ParameterBindingValidationException', `ParameterArgumentValidationErrorEmptyStringNotAllowed,${cmdId('Rename-Item')}`));
      return [];
    }
    if (/[\\/]/.test(nn)) {
      c.error(new PsError('Cannot rename the specified target, because it represents a path or device name.', 'InvalidArgument', '', 'PSArgumentException', `Argument,${cmdId('Rename-Item')}`));
      return [];
    }
    for (const p of paths(b, c)) {
      const it = sh.resolveItems(p)[0];
      if (!it) {
        // 5.1 keeps its own message; PowerShell 7 uses the usual not-found error
        c.error(c.sh.ps === '5' ? new PsError(`Cannot rename because item at '${p}' does not exist.`, 'InvalidOperation', '', 'PSInvalidOperationException', `InvalidOperation,${cmdId('Rename-Item')}`) : notFound(winOf(c, p), 'Rename-Item'));
        continue;
      }
      const target = it.path.slice(0, it.path.lastIndexOf('/')) + '/' + nn;
      if (sh.fs.lookup(target) && target.toLowerCase() !== it.path.toLowerCase()) {
        c.error(new PsError('Cannot create a file when that file already exists.', 'WriteError', it.win, 'IOException', `RenameItemIOError,${cmdId('Rename-Item')}`));
        continue;
      }
      fsCall(c, 'Rename-Item', it.win, () => sh.fs.move(it.path, target));
      if (b.sw('PassThru')) return [sh.item(target)];
    }
    return [];
  },
});

def({
  name: 'Test-Path',
  module: MGMT,
  synopsis: 'Determines whether all elements of a path exist.',
  examples: [['Test-Path notes.txt', 'Returns True if the file exists.']],
  params: [{ name: 'Path', pos: 0 }, { name: 'PathType', aliases: ['Type'] }],
  run: (b, c) => {
    const ps = paths(b, c);
    return ps.map((p) => {
      try {
        const its = c.sh.resolveItems(p);
        if (!its.length) return false;
        const t = str(b.get('PathType') ?? 'Any').toLowerCase();
        if (t === 'leaf') return its.every((i) => !i.isDir);
        if (t === 'container') return its.every((i) => i.isDir);
        return true;
      } catch {
        return false;
      }
    });
  },
});
def({
  name: 'Resolve-Path',
  module: MGMT,
  synopsis: 'Resolves the wildcard characters in a path, and displays the path contents.',
  params: [{ name: 'Path', pos: 0 }, { name: 'Relative', sw: true }],
  run: (b, c) => {
    const out: unknown[] = [];
    for (const p of paths(b, c)) {
      const its = itemsOrError(c, p, 'Resolve-Path', true);
      for (const i of its) out.push(b.sw('Relative') ? '.\\' + i.win.slice(c.sh.winCwd.length).replace(/^\\/, '') : new PSObj('System.Management.Automation.PathInfo', { Path: i.win, __str: i.win }));
    }
    return out;
  },
});
def({
  name: 'Join-Path',
  module: MGMT,
  synopsis: 'Combines a path and a child path into a single path.',
  params: [{ name: 'Path', pos: 0 }, { name: 'ChildPath', pos: 1 }, { name: 'AdditionalChildPath', pos: 2, rest: true }],
  run: (b) => [[str(b.get('Path')), str(b.get('ChildPath')), ...list(b.get('AdditionalChildPath')).map(str)].filter(Boolean).join('\\').replace(/\\{2,}/g, '\\')],
});
def({
  name: 'Split-Path',
  module: MGMT,
  synopsis: 'Returns the specified part of a path.',
  params: [{ name: 'Path', pos: 0 }, { name: 'Leaf', sw: true }, { name: 'Parent', sw: true }, { name: 'Qualifier', sw: true }, { name: 'Extension', sw: true }, { name: 'LeafBase', sw: true }],
  run: (b) => {
    const p = str(b.get('Path')).replace(/\//g, '\\');
    const i = p.lastIndexOf('\\');
    const leaf = p.slice(i + 1);
    if (b.sw('Leaf')) return [leaf];
    if (b.sw('Qualifier')) return [/^[A-Za-z]:/.exec(p)?.[0] ?? ''];
    if (b.sw('Extension')) return [leaf.includes('.') ? leaf.slice(leaf.lastIndexOf('.')) : ''];
    if (b.sw('LeafBase')) return [leaf.includes('.') ? leaf.slice(0, leaf.lastIndexOf('.')) : leaf];
    return [i <= 0 ? '' : i === 2 && p[1] === ':' ? p.slice(0, 3) : p.slice(0, i)];
  },
});
def({
  name: 'Invoke-Item',
  module: MGMT,
  synopsis: 'Performs the default action on the specified item (opens it with its app).',
  params: [{ name: 'Path', pos: 0 }],
  run: (b, c) => {
    for (const p of paths(b, c)) itemsOrError(c, p, 'Invoke-Item');
    return [];
  },
});

// ------------------------------------------------------------------ content
def({
  name: 'Get-Content',
  module: MGMT,
  synopsis: 'Gets the content of the item at the specified location.',
  description: 'The Get-Content cmdlet gets the content of the item at the location specified by the path, such as the text in a file. It reads the content one line at a time and returns a collection of objects, each of which represents a line of content.',
  examples: [['Get-Content notes.txt', 'Shows the text of a file.'], ['Get-Content notes.txt -TotalCount 5', 'Shows the first 5 lines.'], ['Get-Content log.txt -Tail 3', 'Shows the last 3 lines.']],
  params: [{ name: 'Path', pos: 0, type: 'System.String[]', rest: true }, { name: 'TotalCount', aliases: ['First', 'Head'] }, { name: 'Tail', aliases: ['Last'] }, { name: 'Raw', sw: true }, { name: 'Wait', sw: true }, { name: 'Encoding' }, { name: 'LiteralPath' }],
  run: async (b, c) => {
    const sh = c.sh;
    const out: unknown[] = [];
    let ps = paths(b, c);
    if (!ps.length) {
      ps = await askMandatory(c, 'Get-Content', 'Path');
      if (!ps.length) return [];
    }
    for (const p of ps) {
      for (const it of itemsOrError(c, p, 'Get-Content')) {
        if (it.isDir) {
          c.error(
            sh.ps === '7'
              ? new PsError(`Unable to get content because it is a directory: '${it.win}'. Please use 'Get-ChildItem' instead.`, 'InvalidOperation', it.win, 'InvalidOperationException', `GetContainerContentException,${cmdId('Get-Content')}`)
              : denied(it.win, 'Get-Content', 'GetContentReaderUnauthorizedAccessError'),
          );
          continue;
        }
        let text: string;
        try {
          text = sh.fs.readFile(it.path);
        } catch {
          c.error(denied(it.win, 'Get-Content', 'GetContentReaderUnauthorizedAccessError'));
          continue;
        }
        if (b.sw('Raw')) {
          out.push(text);
          continue;
        }
        let ls = lines(text);
        if (b.has('TotalCount')) ls = ls.slice(0, toNum(b.get('TotalCount')));
        if (b.has('Tail')) ls = toNum(b.get('Tail')) === 0 ? [] : ls.slice(-toNum(b.get('Tail')));
        out.push(...ls);
      }
    }
    return out;
  },
});

function setContent(append: boolean, name: string) {
  return (b: Bound, c: Call) => {
    const sh = c.sh;
    const vals = b.has('Value') ? list(b.get('Value')) : c.input ?? [];
    const text = vals.map((v) => str(v) + '\n').join('');
    for (const p of paths({ ...b, get: (n) => (n === 'Path' ? b.get('Path') : b.get(n)) } as Bound, { ...c, input: null })) {
      let full: string;
      try {
        full = sh.abs(p);
      } catch (e) {
        if (e instanceof DriveError) {
          c.error(new PsError(e.message, 'ObjectNotFound', e.drive, 'DriveNotFoundException', `DriveNotFound,${cmdId(name)}`));
          continue;
        }
        throw e;
      }
      const win = toWin(full);
      const node = sh.fs.lookup(full);
      if (node?.type === 'dir') {
        c.error(denied(win, name));
        continue;
      }
      if (!sh.fs.lookup(full.slice(0, full.lastIndexOf('/')) || '/')) {
        c.error(new PsError(`Could not find a part of the path '${win}'.`, 'ObjectNotFound', win, 'DirectoryNotFoundException', `GetContentWriterDirectoryNotFoundError,${cmdId(name)}`));
        continue;
      }
      let prefix = '';
      if (append && node && node.content && !node.content.endsWith('\n')) prefix = '\n';
      fsCall(c, name, win, () => sh.fs.writeFile(full, prefix + text, append));
    }
    return [];
  };
}
def({
  name: 'Set-Content',
  module: MGMT,
  synopsis: 'Writes new content or replaces existing content in a file.',
  examples: [['Set-Content notes.txt "First line"', 'Replaces the text of the file.']],
  params: [{ name: 'Path', pos: 0 }, { name: 'Value', pos: 1 }, { name: 'Encoding' }, { name: 'Force', sw: true }, { name: 'NoNewline', sw: true }],
  run: setContent(false, 'Set-Content'),
});
def({
  name: 'Add-Content',
  module: MGMT,
  synopsis: 'Adds content to the specified items, such as adding words to a file.',
  examples: [['Add-Content notes.txt "Another line"', 'Adds a line to the end of the file.']],
  params: [{ name: 'Path', pos: 0 }, { name: 'Value', pos: 1 }, { name: 'Encoding' }, { name: 'Force', sw: true }, { name: 'NoNewline', sw: true }],
  run: setContent(true, 'Add-Content'),
});
def({
  name: 'Clear-Content',
  module: MGMT,
  synopsis: 'Deletes the contents of an item, but does not delete the item.',
  params: [{ name: 'Path', pos: 0 }],
  run: (b, c) => {
    for (const p of paths(b, c)) for (const it of itemsOrError(c, p, 'Clear-Content')) fsCall(c, 'Clear-Content', it.win, () => c.sh.fs.writeFile(it.path, ''));
    return [];
  },
});
def({
  name: 'Out-File',
  module: UTIL,
  synopsis: 'Sends output to a file.',
  examples: [['Get-Process | Out-File processes.txt', 'Saves the process list in a file.']],
  params: [{ name: 'FilePath', aliases: ['Path'], pos: 0 }, { name: 'Append', sw: true }, { name: 'InputObject' }, { name: 'Encoding', pos: 1 }, { name: 'NoClobber', sw: true }, { name: 'Width' }],
  run: (b, c) => {
    const data = b.has('InputObject') ? list(b.get('InputObject')) : c.input ?? [];
    const text = data.length ? stripAnsi(c.sh.render(data)).replace(/^\n+/, '') : '';
    c.sh.writeFile(str(b.get('FilePath')), text, b.sw('Append'), c.ctx);
    return [];
  },
});
def({
  name: 'Tee-Object',
  module: UTIL,
  synopsis: 'Saves command output in a file or variable and also sends it down the pipeline.',
  params: [{ name: 'FilePath', aliases: ['Path'], pos: 0 }, { name: 'Append', sw: true }, { name: 'Variable' }],
  run: (b, c) => {
    const data = c.input ?? [];
    if (b.has('Variable')) c.sh.setVariable(str(b.get('Variable')), data);
    else c.sh.writeFile(str(b.get('FilePath')), stripAnsi(c.sh.render(data)).replace(/^\n+/, ''), b.sw('Append'), c.ctx, 'Tee-Object');
    return data;
  },
});

// ------------------------------------------------------------------ output
def({
  name: 'Write-Output',
  module: UTIL,
  synopsis: 'Writes the specified objects to the pipeline.',
  description: 'Writes the specified objects to the pipeline. If Write-Output is the last command in the pipeline, the objects are displayed in the console.',
  examples: [['Write-Output "Hello"', 'Writes the text Hello.']],
  params: [{ name: 'InputObject', pos: 0, rest: true }, { name: 'NoEnumerate', sw: true }],
  run: (b, c) => {
    if (!b.has('InputObject')) return c.input ?? [];
    return list(b.get('InputObject')).flatMap((x) => (Array.isArray(x) ? x : [x]));
  },
});
def({
  name: 'Write-Host',
  module: UTIL,
  synopsis: 'Writes customized output to a host.',
  description: 'Writes text directly to the console. You can choose the colours with ForegroundColor and BackgroundColor. Write-Host output does not go into the pipeline.',
  examples: [['Write-Host "Done" -ForegroundColor Green', 'Writes Done in green.']],
  params: [{ name: 'Object', pos: 0, rest: true }, { name: 'ForegroundColor' }, { name: 'BackgroundColor' }, { name: 'NoNewline', sw: true }, { name: 'Separator' }],
  run: (b, c) => {
    const sep = b.has('Separator') ? str(b.get('Separator')) : ' ';
    const objs = b.has('Object') ? list(b.get('Object')) : c.input ?? [];
    let text = objs.map((o) => (Array.isArray(o) ? o.map(str).join(sep) : str(o))).join(sep);
    const fg = b.has('ForegroundColor') ? COLORS[str(b.get('ForegroundColor')).toLowerCase()] : null;
    const bg = b.has('BackgroundColor') ? COLORS[str(b.get('BackgroundColor')).toLowerCase()] : null;
    if (b.has('ForegroundColor') && !fg) {
      c.error(at(new PsError(`Cannot bind parameter 'ForegroundColor'. Cannot convert value "${str(b.get('ForegroundColor'))}" to type "System.ConsoleColor". Error: "Unable to match the identifier name ${str(b.get('ForegroundColor'))} to a valid enumerator name. Specify one of the following enumerator names and try again:\nBlack, DarkBlue, DarkGreen, DarkCyan, DarkRed, DarkMagenta, DarkYellow, Gray, DarkGray, Blue, Green, Cyan, Red, Magenta, Yellow, White"`, 'InvalidArgument', '', 'ParameterBindingException', 'CannotConvertArgumentNoMessage,Microsoft.PowerShell.Commands.WriteHostCommand'), b.at?.('ForegroundColor')));
      return [];
    }
    if (fg || bg) {
      const codes = [fg, bg ? String(Number(bg) + 10) : null].filter(Boolean).join(';');
      text = `\x1b[${codes}m${text}\x1b[0m`;
    }
    c.sh.write(text + (b.sw('NoNewline') ? '' : '\n'));
    return [];
  },
});
def({
  name: 'Write-Warning',
  module: UTIL,
  synopsis: 'Writes a warning message.',
  params: [{ name: 'Message', pos: 0 }],
  run: (b, c) => {
    c.sh.write(c.sh.ps === '7' ? `\x1b[33;1mWARNING: ${str(b.get('Message'))}\x1b[0m\n` : `\x1b[93;40mWARNING: ${str(b.get('Message'))}\x1b[0m\n`);
    return [];
  },
});
def({
  name: 'Write-Error',
  module: UTIL,
  synopsis: 'Writes an object to the error stream.',
  params: [{ name: 'Message', pos: 0 }],
  run: (b, c) => {
    c.error(new PsError(str(b.get('Message')), 'NotSpecified', '', 'WriteErrorException', 'Microsoft.PowerShell.Commands.WriteErrorException'));
    return [];
  },
});
def({ name: 'Write-Verbose', module: UTIL, synopsis: 'Writes text to the verbose message stream.', params: [{ name: 'Message', pos: 0 }], run: () => [] });
def({ name: 'Write-Debug', module: UTIL, synopsis: 'Writes a debug message to the console.', params: [{ name: 'Message', pos: 0 }], run: () => [] });
def({
  name: 'Read-Host',
  module: UTIL,
  synopsis: 'Reads a line of input from the console.',
  examples: [['$name = Read-Host "Your name"', 'Asks for a name and saves it in $name.']],
  params: [{ name: 'Prompt', pos: 0, rest: true }, { name: 'AsSecureString', sw: true }, { name: 'MaskInput', sw: true }],
  run: async (b, c) => {
    const p = b.has('Prompt') ? list(b.get('Prompt')).map(str).join(' ') + ': ' : '';
    const v = await c.sh.host.readLine(p, b.sw('AsSecureString') || b.sw('MaskInput'));
    if (v === null) throw new PsError('The pipeline has been stopped.', 'OperationStopped', '', 'PipelineStoppedException', 'PipelineStopped', true);
    if (b.sw('AsSecureString')) return [new PSObj('System.Security.SecureString', { Length: v.length, __str: 'System.Security.SecureString' })];
    return [v];
  },
});
def({ name: 'Clear-Host', kind: 'Function', module: '', synopsis: 'Clears the display in the host program.', params: [], run: (_b, c) => (c.sh.host.clear(), []) });
def({ name: 'Out-Null', module: CORE, synopsis: 'Hides the output instead of sending it down the pipeline or displaying it.', params: [{ name: 'InputObject' }], run: () => [] });
def({
  name: 'Out-Host',
  module: CORE,
  synopsis: 'Sends output to the command line.',
  params: [{ name: 'Paging', sw: true }],
  run: async (b, c) => {
    const text = c.sh.render(c.input ?? []);
    if (b.sw('Paging')) await c.sh.host.pager(text);
    else c.sh.write(text);
    return [];
  },
});
def({
  name: 'Out-String',
  module: UTIL,
  synopsis: 'Outputs input objects as a string.',
  params: [{ name: 'Stream', sw: true }, { name: 'Width' }],
  run: (b, c) => {
    const text = stripAnsi(c.sh.render(c.input ?? []));
    return b.sw('Stream') ? lines(text) : [text];
  },
});
def({
  name: 'Format-Table',
  module: UTIL,
  synopsis: 'Formats the output as a table.',
  examples: [['Get-ChildItem | Format-Table Name, Length', 'Shows only the name and size columns.']],
  params: [{ name: 'Property', pos: 0 }, { name: 'AutoSize', sw: true }, { name: 'Wrap', sw: true }, { name: 'HideTableHeaders', sw: true }],
  run: (b, c) => [new FormatText(formatTable(c.input ?? [], b.has('Property') ? list(b.get('Property')).map(str) : null, c.sh.ps, c.sh.host.cols?.() ?? 120, b.sw('AutoSize')))],
});
def({
  name: 'Format-List',
  module: UTIL,
  synopsis: 'Formats the output as a list of properties in which each property appears on a new line.',
  examples: [['Get-Item notes.txt | Format-List *', 'Shows all properties of a file.']],
  params: [{ name: 'Property', pos: 0 }],
  run: (b, c) => {
    let props = b.has('Property') ? list(b.get('Property')).map(str) : null;
    // Format-List * shows every property; the simulator keeps its short view for files
    if (props && props.length === 1 && props[0] === '*' && !(c.input?.[0] instanceof ServiceItem)) props = null;
    return [new FormatText(formatList(c.input ?? [], props, c.sh.ps))];
  },
});
def({
  name: 'Format-Wide',
  module: UTIL,
  synopsis: 'Formats objects as a wide table that displays only one property of each object.',
  params: [{ name: 'Property', pos: 0 }, { name: 'Column' }, { name: 'AutoSize', sw: true }],
  run: (b, c) => {
    const items = c.input ?? [];
    const prop = b.has('Property') ? str(b.get('Property')) : 'Name';
    const names = items.map((x) => (x instanceof FileItem && x.isDir ? `[${x.Name}]` : str(getProp(x, prop) ?? x)));
    const cols = b.has('Column') ? toNum(b.get('Column')) : 2;
    const w = Math.floor((c.sh.host.cols?.() ?? 120) / cols);
    let out = '\n';
    for (let i = 0; i < names.length; i += cols) out += names.slice(i, i + cols).map((n) => n.padEnd(w - 1)).join(' ').trimEnd() + '\n';
    return [new FormatText(out + '\n')];
  },
});

// ------------------------------------------------------------------ objects in the pipeline
async function evalProp(c: Call, o: unknown, p: unknown): Promise<unknown> {
  if (p instanceof ScriptBlock) {
    const r = await c.sh.callBlock(p, [], [], c.ctx, o);
    return r.length === 1 ? r[0] : r;
  }
  if (p instanceof Hashtable) {
    const e = p.get('Expression') ?? p.get('E');
    return evalProp(c, o, e);
  }
  return getProp(o, str(p), c.sh.ps);
}
function propLabel(p: unknown): string {
  if (p instanceof Hashtable) return str(p.get('Name') ?? p.get('N') ?? p.get('Label') ?? p.get('L') ?? '');
  if (p instanceof ScriptBlock) return p.src.trim();
  return str(p);
}

def({
  name: 'Where-Object',
  module: CORE,
  synopsis: 'Selects objects from a collection based on their property values.',
  description: 'The Where-Object cmdlet selects objects that have particular property values from the collection of objects that are passed to it. Inside the script block, $_ (or $PSItem) is the current object.',
  examples: [['Get-ChildItem | Where-Object Length -gt 1000', 'Files larger than 1000 bytes.'], ['Get-Process | Where-Object { $_.CPU -gt 10 }', 'Processes that used more than 10 seconds of CPU.']],
  params: [{ name: 'FilterScript', aliases: ['Property'], pos: 0 }, { name: 'Value', pos: 1 }, ...['EQ', 'NE', 'GT', 'GE', 'LT', 'LE', 'Like', 'NotLike', 'Match', 'NotMatch', 'Contains', 'NotContains', 'In', 'NotIn', 'CEQ', 'CNE', 'CLike', 'CMatch', 'Is', 'IsNot', 'Not'].map((n) => ({ name: n, sw: true }))],
  run: async (b, c) => {
    const f = b.get('FilterScript');
    const out: unknown[] = [];
    const items = c.input ?? [];
    if (f instanceof ScriptBlock) {
      for (const x of items) {
        c.sh.checkInterrupt();
        if (truthy(await c.sh.callBlock(f, [], [], c.ctx, x))) out.push(x);
      }
      return out;
    }
    const prop = str(f);
    const ops = ['EQ', 'NE', 'GT', 'GE', 'LT', 'LE', 'Like', 'NotLike', 'Match', 'NotMatch', 'Contains', 'NotContains', 'In', 'NotIn', 'CEQ', 'CNE', 'CLike', 'CMatch', 'Is', 'IsNot', 'Not'];
    const op = ops.find((o) => b.sw(o));
    for (const x of items) {
      const v = getProp(x, prop, c.sh.ps);
      if (!op) {
        if (truthy([v])) out.push(x);
        continue;
      }
      if (op === 'Not') {
        if (!truthy([v])) out.push(x);
        continue;
      }
      if (truthy([c.sh.binary(op.toLowerCase(), v, b.get('Value'))])) out.push(x);
    }
    return out;
  },
});
def({
  name: 'ForEach-Object',
  module: CORE,
  synopsis: 'Performs an operation against each item in a collection of input objects.',
  examples: [['1..5 | ForEach-Object { $_ * 2 }', 'Doubles each number.'], ['Get-ChildItem | ForEach-Object Name', 'Gets the name of each item.']],
  params: [{ name: 'Process', aliases: ['MemberName'], pos: 0, rest: true }, { name: 'Begin' }, { name: 'End' }],
  run: async (b, c) => {
    const out: unknown[] = [];
    const procs = list(b.get('Process'));
    if (b.get('Begin') instanceof ScriptBlock) out.push(...(await c.sh.callBlock(b.get('Begin') as ScriptBlock, [], [], c.ctx)));
    for (const x of c.input ?? []) {
      c.sh.checkInterrupt();
      for (const p of procs) {
        if (p instanceof ScriptBlock) out.push(...(await c.sh.callBlock(p, [], [], c.ctx, x)));
        else {
          const v = getProp(x, str(p), c.sh.ps);
          if (v !== undefined) out.push(v);
        }
      }
    }
    if (b.get('End') instanceof ScriptBlock) out.push(...(await c.sh.callBlock(b.get('End') as ScriptBlock, [], [], c.ctx)));
    return out;
  },
});
def({
  name: 'Select-Object',
  module: UTIL,
  synopsis: 'Selects objects or object properties.',
  description: 'Selects specified properties of an object or set of objects. It can also select unique objects, a specified number of objects, or objects in a specified position in an array.',
  examples: [['Get-ChildItem | Select-Object Name, Length', 'Keeps only the Name and Length properties.'], ['Get-Process | Select-Object -First 3', 'The first 3 processes.']],
  params: [{ name: 'Property', pos: 0 }, { name: 'First' }, { name: 'Last' }, { name: 'Skip' }, { name: 'Unique', sw: true }, { name: 'ExpandProperty' }, { name: 'ExcludeProperty' }, { name: 'Index' }],
  run: async (b, c) => {
    let items = c.input ?? [];
    if (b.has('Skip')) items = items.slice(toNum(b.get('Skip')));
    if (b.has('First')) items = items.slice(0, toNum(b.get('First')));
    if (b.has('Last')) items = items.slice(-toNum(b.get('Last')));
    if (b.has('Index')) items = list(b.get('Index')).map((i) => items[toNum(i)]).filter((x) => x !== undefined);
    if (b.has('ExpandProperty')) {
      const p = str(b.get('ExpandProperty'));
      const out: unknown[] = [];
      for (const x of items) {
        const v = getProp(x, p, c.sh.ps);
        if (v === undefined) {
          c.error(new PsError(`Property "${p}" cannot be found.`, 'InvalidArgument', '', 'PSArgumentException', 'ExpandPropertyNotFound,Microsoft.PowerShell.Commands.SelectObjectCommand'));
          continue;
        }
        out.push(...(Array.isArray(v) ? v : [v]));
      }
      return out;
    }
    if (b.has('Property')) {
      let props = list(b.get('Property'));
      const out: unknown[] = [];
      for (const x of items) {
        if (props.length === 1 && str(props[0]) === '*') props = propNames(x);
        const o = new PSObj(`Selected.${typeNameOf(x)}`);
        for (const p of props) {
          const label = propLabel(p);
          if (hasWild(label) && !(p instanceof Hashtable)) {
            const re = wild(label);
            for (const n of propNames(x)) if (re.test(n)) o.set(n, getProp(x, n, c.sh.ps) ?? null);
            continue;
          }
          const v = await evalProp(c, x, p);
          o.set(label, v === undefined ? null : v);
        }
        out.push(o);
      }
      items = out;
    }
    if (b.sw('Unique')) {
      const seen = new Set<string>();
      items = items.filter((x) => {
        const k = str(x);
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
    }
    return items;
  },
});
def({
  name: 'Sort-Object',
  module: UTIL,
  synopsis: 'Sorts objects by property values.',
  examples: [['Get-ChildItem | Sort-Object Length -Descending', 'Largest files first.'], ['"c","a","b" | Sort-Object', 'Sorts text.']],
  params: [{ name: 'Property', pos: 0 }, { name: 'Descending', sw: true }, { name: 'Unique', sw: true }, { name: 'CaseSensitive', sw: true }, { name: 'Top' }, { name: 'Bottom' }],
  run: async (b, c) => {
    const props = b.has('Property') ? list(b.get('Property')) : [];
    const items = c.input ?? [];
    const keyed: { x: unknown; k: unknown[] }[] = [];
    for (const x of items) {
      const k: unknown[] = [];
      for (const p of props.length ? props : [null]) k.push(p === null ? (x instanceof FileItem ? x.Name : x instanceof ProcessItem ? x.ProcessName : x) : await evalProp(c, x, p));
      keyed.push({ x, k });
    }
    const desc = b.sw('Descending') ? -1 : 1;
    keyed.sort((a, b2) => {
      for (let i = 0; i < a.k.length; i++) {
        const r = cmp(a.k[i], b2.k[i], b.sw('CaseSensitive'));
        if (r) return r * desc;
      }
      return 0;
    });
    let out = keyed.map((e) => e.x);
    if (b.sw('Unique')) out = out.filter((x, i) => i === 0 || cmp(keyed[i].k[0], keyed[i - 1].k[0]) !== 0);
    if (b.has('Top')) out = out.slice(0, toNum(b.get('Top')));
    if (b.has('Bottom')) out = out.slice(-toNum(b.get('Bottom')));
    return out;
  },
});
def({
  name: 'Measure-Object',
  module: UTIL,
  synopsis: 'Calculates the numeric properties of objects, and the characters, words, and lines in string objects.',
  examples: [['Get-ChildItem | Measure-Object', 'Counts the items.'], ['Get-ChildItem -File | Measure-Object Length -Sum', 'Total size of the files.'], ['Get-Content notes.txt | Measure-Object -Line', 'Counts the lines of a file.']],
  params: [{ name: 'Property', pos: 0 }, { name: 'Sum', sw: true }, { name: 'Average', sw: true }, { name: 'Maximum', sw: true }, { name: 'Minimum', sw: true }, { name: 'Line', sw: true }, { name: 'Word', sw: true }, { name: 'Character', sw: true }, { name: 'AllStats', sw: true }],
  run: (b, c) => {
    const items = c.input ?? [];
    if (b.sw('Line') || b.sw('Word') || b.sw('Character')) {
      const texts = items.map(str);
      const o = new PSObj('Microsoft.PowerShell.Commands.TextMeasureInfo', { __table: true });
      o.set('Lines', b.sw('Line') ? texts.reduce((n, t) => n + lines(t).length || n + 1, 0) : '');
      o.set('Words', b.sw('Word') ? texts.reduce((n, t) => n + (t.trim() ? t.trim().split(/\s+/).length : 0), 0) : '');
      o.set('Characters', b.sw('Character') ? texts.reduce((n, t) => n + [...t].length, 0) : '');
      o.set('Property', '');
      return [o];
    }
    const prop = b.has('Property') ? str(b.get('Property')) : null;
    const vals = prop ? items.map((x) => getProp(x, prop, c.sh.ps)).filter((v) => v !== undefined && v !== null) : items;
    const all = b.sw('AllStats');
    const nums = (b.sw('Sum') || b.sw('Average') || b.sw('Maximum') || b.sw('Minimum') || all) ? vals.map((v) => toNum(v)) : [];
    const o = new PSObj('Microsoft.PowerShell.Commands.GenericMeasureInfo', { __view: 'list' });
    o.set('Count', vals.length);
    o.set('Average', b.sw('Average') || all ? (nums.length ? nums.reduce((a, x) => a + x, 0) / nums.length : null) : null);
    o.set('Sum', b.sw('Sum') || all ? nums.reduce((a, x) => a + x, 0) : null);
    o.set('Maximum', b.sw('Maximum') || all ? (nums.length ? Math.max(...nums) : null) : null);
    o.set('Minimum', b.sw('Minimum') || all ? (nums.length ? Math.min(...nums) : null) : null);
    if (c.sh.ps === '7') o.set('StandardDeviation', null);
    o.set('Property', prop ?? null);
    return [o];
  },
});
def({
  name: 'Group-Object',
  module: UTIL,
  synopsis: 'Groups objects that contain the same value for specified properties.',
  examples: [['Get-ChildItem -File | Group-Object Extension', 'Counts the files of each type.']],
  params: [{ name: 'Property', pos: 0 }, { name: 'NoElement', sw: true }],
  run: async (b, c) => {
    const groups = new Map<string, unknown[]>();
    for (const x of c.input ?? []) {
      const k = str(b.has('Property') ? await evalProp(c, x, b.get('Property')) : x);
      const key = [...groups.keys()].find((g) => g.toLowerCase() === k.toLowerCase()) ?? k;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(x);
    }
    // PowerShell 7 shows files by their full path, 5.1 by their name
    const shown = (x: unknown) => (x instanceof FileItem ? (c.sh.ps === '7' ? x.win : x.Name) : x);
    return [...groups].map(([k, g]) => new PSObj('Microsoft.PowerShell.Commands.GroupInfo', { Count: g.length, Name: k, ...(b.sw('NoElement') ? {} : { Group: g.map(shown) }), __table: true, __widths: [5, 25] }));
  },
});
def({
  name: 'Select-String',
  module: UTIL,
  synopsis: 'Finds text in strings and files.',
  description: 'The Select-String cmdlet uses regular expression matching to search for text patterns in input strings and files. It is like grep in Unix and findstr.exe in Windows. By default the search is not case-sensitive.',
  examples: [['Select-String -Path *.txt -Pattern "error"', 'Finds the lines with "error" in the .txt files.'], ['Get-Content log.txt | Select-String "WARN"', 'Finds the lines with WARN.']],
  params: [{ name: 'Pattern', pos: 0 }, { name: 'Path', pos: 1 }, { name: 'SimpleMatch', sw: true }, { name: 'CaseSensitive', sw: true }, { name: 'NotMatch', sw: true }, { name: 'List', sw: true }, { name: 'Quiet', sw: true }, { name: 'Raw', sw: true }, { name: 'AllMatches', sw: true }, { name: 'InputObject' }],
  run: (b, c) => {
    const sh = c.sh;
    const pats = list(b.get('Pattern')).map(str);
    const flags = b.sw('CaseSensitive') ? 'g' : 'gi';
    const res = pats.map((p) => new RegExp(b.sw('SimpleMatch') ? p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : p, flags));
    const out: unknown[] = [];
    const test = (line: string) => res.some((r) => ((r.lastIndex = 0), r.test(line))) !== b.sw('NotMatch');
    const mark = (line: string) => {
      if (sh.ps !== '7' || b.sw('NotMatch')) return line;
      return line.replace(res[0], (m) => `\x1b[7m${m}\x1b[0m`);
    };
    const emit = (line: string, n: number, file: FileItem | null) => {
      const rel = file ? (file.win.toLowerCase().startsWith(sh.winCwd.toLowerCase() + '\\') ? file.win.slice(sh.winCwd.length + 1) : file.win) : '';
      const shown = file ? `${rel}:${n}:${mark(line)}` : mark(line);
      out.push(new PSObj('Microsoft.PowerShell.Commands.MatchInfo', { LineNumber: n, Line: line, Filename: file?.Name ?? 'InputStream', Path: file?.win ?? 'InputStream', Pattern: pats[0], __str: shown, __match: true }));
    };
    const files: FileItem[] = [];
    if (b.has('Path')) for (const p of list(b.get('Path')).map(str)) files.push(...itemsOrError(c, p, 'Select-String').filter((f) => !f.isDir));
    const inputs = b.has('InputObject') ? list(b.get('InputObject')) : c.input ?? [];
    for (const x of inputs) {
      if (x instanceof FileItem) {
        if (!x.isDir) files.push(x);
        continue;
      }
      const s = str(x);
      if (test(s)) emit(s, 1, null);
    }
    for (const f of files) {
      let text = '';
      try {
        text = sh.fs.readFile(f.path);
      } catch {
        continue;
      }
      const ls = lines(text);
      for (let i = 0; i < ls.length; i++) {
        if (test(ls[i])) {
          emit(ls[i], i + 1, f);
          if (b.sw('List')) break;
        }
      }
    }
    if (b.sw('Quiet')) return [out.length > 0];
    if (b.sw('Raw')) return out.map((o) => (o as PSObj).get('Line'));
    return out;
  },
});
def({
  name: 'Get-Unique',
  module: UTIL,
  synopsis: 'Returns unique items from a sorted list.',
  params: [],
  run: (_b, c) => (c.input ?? []).filter((x, i, a) => i === 0 || str(x) !== str(a[i - 1])),
});
def({
  name: 'Get-Member',
  module: UTIL,
  synopsis: 'Gets the properties and methods of objects.',
  description: 'The Get-Member cmdlet gets the members, the properties and methods, of objects. Every value in PowerShell is an object; Get-Member shows what is inside it.',
  examples: [['Get-ChildItem | Get-Member', 'Shows the properties of files and folders.'], ['"hello" | Get-Member', 'Shows what you can do with text.']],
  params: [{ name: 'Name', pos: 0 }, { name: 'MemberType', aliases: ['Type'] }, { name: 'InputObject' }],
  run: (b, c) => {
    const items = b.has('InputObject') ? list(b.get('InputObject')) : c.input ?? [];
    if (!items.length) {
      c.error(new PsError('You must specify an object for the Get-Member cmdlet.', 'CloseError', '', 'InvalidOperationException', 'NoObjectInGetMember,Microsoft.PowerShell.Commands.GetMemberCommand'));
      return [];
    }
    const seen = new Set<string>();
    const out: PSObj[] = [];
    // -MemberType Property is only Property; Properties is every kind of property (real Get-Member)
    const kinds = b.has('MemberType') ? list(b.get('MemberType')).flatMap((x) => str(x).split(',')).map((x) => x.trim().toLowerCase()) : null;
    const kindOk = (t: string) => {
      if (!kinds) return true;
      const k = t.toLowerCase();
      return kinds.some((w) => w === 'all' || w === k || (w === 'properties' && k.endsWith('property')) || (w === 'methods' && k.endsWith('method')));
    };
    const nm = b.has('Name') ? list(b.get('Name')).map((x) => wild(str(x))) : null;
    for (const x of items) {
      const tn = x instanceof ServiceItem && x.top && c.sh.ps === '7' ? 'System.Service.ServiceController#StartupType' : typeNameOf(x);
      if (seen.has(tn)) continue;
      seen.add(tn);
      let members = x instanceof ServiceItem ? serviceMembers(x) : MEMBERS[tn] ?? [];
      if (x instanceof PSObj && tn.includes('PSCustomObject') || tn.startsWith('Selected.')) members = [['Equals', 'Method', 'bool Equals(System.Object obj)'], ['GetHashCode', 'Method', 'int GetHashCode()'], ['GetType', 'Method', 'type GetType()'], ['ToString', 'Method', 'string ToString()'], ...[...(x as PSObj).props.keys()].filter((k) => !k.startsWith('__')).map((k): [string, string, string] => [k, 'NoteProperty', `${typeNameOf((x as PSObj).get(k)).replace('System.', '').toLowerCase()} ${k}=${str((x as PSObj).get(k))}`])];
      members = members.filter(([n, t]) => kindOk(t) && (!nm || nm.some((re) => re.test(n))));
      for (const [n, t, d] of members) out.push(new PSObj(MEMBER_TYPE, { TypeName: tn, Name: n, MemberType: t, Definition: d }));
    }
    return out;
  },
});
/** System.ServiceProcess.ServiceController (real Get-Member output) */
function serviceMembers(s: ServiceItem): [string, string, string][] {
  const ps7 = s.flavor === '7';
  const notes: [string, string, string][] = [];
  if (ps7 && s.top) {
    const note = (type: string, n: string) => {
      const v = s.get(n);
      notes.push([n, 'NoteProperty', v === null || v === undefined ? `object ${n}=null` : `${type} ${n}=${str(v)}`]);
    };
    note('string', 'BinaryPathName');
    note('bool', 'DelayedAutoStart');
    note('string', 'Description');
    note('ServiceStartupType', 'StartupType');
    note('string', 'UserName');
  }
  return [
    ['Name', 'AliasProperty', 'Name = ServiceName'],
    ['RequiredServices', 'AliasProperty', 'RequiredServices = ServicesDependedOn'],
    ['Disposed', 'Event', 'System.EventHandler Disposed(System.Object, System.EventArgs)'],
    ['Close', 'Method', 'void Close()'],
    ['Continue', 'Method', 'void Continue()'],
    ...(ps7 ? [] : [['CreateObjRef', 'Method', 'System.Runtime.Remoting.ObjRef CreateObjRef(type requestedType)'] as [string, string, string]]),
    ['Dispose', 'Method', 'void Dispose(), void IDisposable.Dispose()'],
    ['Equals', 'Method', 'bool Equals(System.Object obj)'],
    ['ExecuteCommand', 'Method', 'void ExecuteCommand(int command)'],
    ['GetHashCode', 'Method', 'int GetHashCode()'],
    ['GetLifetimeService', 'Method', 'System.Object GetLifetimeService()'],
    ['GetType', 'Method', 'type GetType()'],
    ['InitializeLifetimeService', 'Method', 'System.Object InitializeLifetimeService()'],
    ['Pause', 'Method', 'void Pause()'],
    ['Refresh', 'Method', 'void Refresh()'],
    ['Start', 'Method', 'void Start(), void Start(string[] args)'],
    ['Stop', 'Method', ps7 ? 'void Stop(), void Stop(bool stopDependentServices)' : 'void Stop()'],
    ['WaitForStatus', 'Method', 'void WaitForStatus(System.ServiceProcess.ServiceControllerStatus desiredStatus), void WaitForStatus(System.ServiceProcess.ServiceControllerStatus desiredStatus, timespan timeout)'],
    ...notes,
    ['CanPauseAndContinue', 'Property', 'bool CanPauseAndContinue {get;}'],
    ['CanShutdown', 'Property', 'bool CanShutdown {get;}'],
    ['CanStop', 'Property', 'bool CanStop {get;}'],
    ['Container', 'Property', 'System.ComponentModel.IContainer Container {get;}'],
    ['DependentServices', 'Property', 'System.ServiceProcess.ServiceController[] DependentServices {get;}'],
    ['DisplayName', 'Property', 'string DisplayName {get;set;}'],
    ['MachineName', 'Property', 'string MachineName {get;set;}'],
    ['ServiceHandle', 'Property', 'System.Runtime.InteropServices.SafeHandle ServiceHandle {get;}'],
    ['ServiceName', 'Property', 'string ServiceName {get;set;}'],
    ['ServicesDependedOn', 'Property', 'System.ServiceProcess.ServiceController[] ServicesDependedOn {get;}'],
    ['ServiceType', 'Property', 'System.ServiceProcess.ServiceType ServiceType {get;}'],
    ['Site', 'Property', 'System.ComponentModel.ISite Site {get;set;}'],
    ['StartType', 'Property', 'System.ServiceProcess.ServiceStartMode StartType {get;}'],
    ['Status', 'Property', 'System.ServiceProcess.ServiceControllerStatus Status {get;}'],
    ['ToString', 'ScriptMethod', 'System.Object ToString();'],
  ];
}
const MEMBERS: Record<string, [string, string, string][]> = {
  'System.String': [
    ['Contains', 'Method', 'bool Contains(string value)'], ['EndsWith', 'Method', 'bool EndsWith(string value)'], ['IndexOf', 'Method', 'int IndexOf(string value)'], ['Insert', 'Method', 'string Insert(int startIndex, string value)'], ['PadLeft', 'Method', 'string PadLeft(int totalWidth)'], ['PadRight', 'Method', 'string PadRight(int totalWidth)'], ['Replace', 'Method', 'string Replace(string oldValue, string newValue)'], ['Split', 'Method', 'string[] Split(char separator)'], ['StartsWith', 'Method', 'bool StartsWith(string value)'], ['Substring', 'Method', 'string Substring(int startIndex, int length)'], ['ToLower', 'Method', 'string ToLower()'], ['ToUpper', 'Method', 'string ToUpper()'], ['Trim', 'Method', 'string Trim()'], ['Length', 'Property', 'int Length {get;}'],
  ],
  'System.IO.FileInfo': [
    ['CopyTo', 'Method', 'System.IO.FileInfo CopyTo(string destFileName)'], ['Delete', 'Method', 'void Delete()'], ['MoveTo', 'Method', 'void MoveTo(string destFileName)'], ['ToString', 'Method', 'string ToString()'], ['BaseName', 'ScriptProperty', 'System.Object BaseName {get=...}'], ['CreationTime', 'Property', 'datetime CreationTime {get;set;}'], ['Directory', 'Property', 'System.IO.DirectoryInfo Directory {get;}'], ['DirectoryName', 'Property', 'string DirectoryName {get;}'], ['Extension', 'Property', 'string Extension {get;}'], ['FullName', 'Property', 'string FullName {get;}'], ['IsReadOnly', 'Property', 'bool IsReadOnly {get;set;}'], ['LastWriteTime', 'Property', 'datetime LastWriteTime {get;set;}'], ['Length', 'Property', 'long Length {get;}'], ['Name', 'Property', 'string Name {get;}'], ['Mode', 'CodeProperty', 'System.String Mode{get=Mode;}'],
  ],
  'System.IO.DirectoryInfo': [
    ['Create', 'Method', 'void Create()'], ['Delete', 'Method', 'void Delete()'], ['GetFiles', 'Method', 'System.IO.FileInfo[] GetFiles()'], ['MoveTo', 'Method', 'void MoveTo(string destDirName)'], ['CreationTime', 'Property', 'datetime CreationTime {get;set;}'], ['Exists', 'Property', 'bool Exists {get;}'], ['Extension', 'Property', 'string Extension {get;}'], ['FullName', 'Property', 'string FullName {get;}'], ['LastWriteTime', 'Property', 'datetime LastWriteTime {get;set;}'], ['Name', 'Property', 'string Name {get;}'], ['Parent', 'Property', 'System.IO.DirectoryInfo Parent {get;}'], ['Mode', 'CodeProperty', 'System.String Mode{get=Mode;}'],
  ],
  'System.Diagnostics.Process': [
    ['Name', 'AliasProperty', 'Name = ProcessName'], ['NPM', 'AliasProperty', 'NPM = NonpagedSystemMemorySize64'], ['PM', 'AliasProperty', 'PM = PagedMemorySize64'], ['SI', 'AliasProperty', 'SI = SessionId'], ['WS', 'AliasProperty', 'WS = WorkingSet64'], ['Kill', 'Method', 'void Kill()'], ['Start', 'Method', 'bool Start()'], ['CPU', 'ScriptProperty', 'System.Object CPU {get=$this.TotalProcessorTime.TotalSeconds;}'], ['Id', 'Property', 'int Id {get;}'], ['ProcessName', 'Property', 'string ProcessName {get;}'], ['StartTime', 'Property', 'datetime StartTime {get;}'],
  ],
  'System.DateTime': [['AddDays', 'Method', 'datetime AddDays(double value)'], ['AddHours', 'Method', 'datetime AddHours(double value)'], ['ToString', 'Method', 'string ToString(string format)'], ['Date', 'Property', 'datetime Date {get;}'], ['Day', 'Property', 'int Day {get;}'], ['DayOfWeek', 'Property', 'System.DayOfWeek DayOfWeek {get;}'], ['Hour', 'Property', 'int Hour {get;}'], ['Month', 'Property', 'int Month {get;}'], ['Year', 'Property', 'int Year {get;}']],
  'System.Int32': [['CompareTo', 'Method', 'int CompareTo(int value)'], ['Equals', 'Method', 'bool Equals(int obj)'], ['ToString', 'Method', 'string ToString(string format)']],
};

// ------------------------------------------------------------------ discovery and help
function commandInfo(name: string, type: string, version: string, source: string) {
  return new PSObj('System.Management.Automation.CommandInfo', { CommandType: type, Name: name, Version: version, Source: source, __widths: [15, 50, 10] });
}
function cmdletVersion(d: CmdletDef, ps: PsFlavor) {
  if (d.kind === 'Function' || !d.module) return '';
  if (ps === '5') return '3.1.0.0';
  return d.module === CORE ? '' : '7.0.0.0';
}
def({
  name: 'Get-Command',
  module: CORE,
  synopsis: 'Gets all commands.',
  description: 'The Get-Command cmdlet gets all commands that are installed on the computer, including cmdlets, aliases, functions, filters, scripts, and applications.',
  examples: [['Get-Command', 'Lists all commands.'], ['Get-Command -Verb Get', 'Lists the commands that start with Get-.'], ['Get-Command *item*', 'Commands with "item" in the name.']],
  params: [{ name: 'Name', pos: 0 }, { name: 'Verb' }, { name: 'Noun' }, { name: 'CommandType', aliases: ['Type'] }, { name: 'Module' }],
  run: (b, c) => {
    const sh = c.sh;
    const out: PSObj[] = [];
    const nameRe = b.has('Name') ? list(b.get('Name')).map((n) => wild(str(n))) : null;
    const verb = b.has('Verb') ? wild(str(b.get('Verb'))) : null;
    const noun = b.has('Noun') ? wild(str(b.get('Noun'))) : null;
    const type = b.has('CommandType') ? str(b.get('CommandType')).toLowerCase() : null;
    const ok = (n: string, t: string) => (!nameRe || nameRe.some((r) => r.test(n))) && (!verb || verb.test(n.split('-')[0])) && (!noun || noun.test(n.split('-').slice(1).join('-'))) && (!type || t.toLowerCase() === type) && (!(verb || noun) || n.includes('-'));
    if (!verb && !noun && (!type || type === 'alias')) for (const [a, t] of [...sh.aliases].sort((x, y) => sortNames(x[0], y[0]))) if (ok(a, 'Alias')) out.push(commandInfo(`${a} -> ${t}`, 'Alias', '', ''));
    const fns = [...CMDLETS.values()].filter((d) => !d.only || d.only === sh.ps).sort((x, y) => sortNames(x.name, y.name));
    for (const d of fns) {
      const t = d.kind ?? 'Cmdlet';
      if (ok(d.name, t)) out.push(commandInfo(d.name, t, cmdletVersion(d, sh.ps), d.module ?? ''));
    }
    for (const f of sh.funcs.values()) if (ok(f.name, 'Function')) out.push(commandInfo(f.name, 'Function', '', ''));
    if (nameRe && !out.length) {
      for (const [, d] of EXTERNALS) {
        const file = d.path!.split('\\').pop()!;
        if (nameRe.some((r) => r.test(file) || r.test(file.replace(/\.(exe|com)$/i, '')))) out.push(commandInfo(file, 'Application', '10.0.26100.1', d.path!));
      }
    }
    if (nameRe && !out.length && !list(b.get('Name')).some((n) => hasWild(str(n)))) {
      const n = str(list(b.get('Name'))[0]);
      c.error(sh.notRecognized(n, c.ctx));
    }
    return out;
  },
});
def({
  name: 'Get-Alias',
  module: UTIL,
  synopsis: 'Gets the aliases for the current session.',
  examples: [['Get-Alias', 'Lists all aliases.'], ['Get-Alias ls', 'Shows what ls means.'], ['Get-Alias -Definition Get-ChildItem', 'Shows the aliases of Get-ChildItem.']],
  params: [{ name: 'Name', pos: 0 }, { name: 'Definition' }],
  run: (b, c) => {
    const dre = b.has('Definition') ? wild(str(b.get('Definition'))) : null;
    const all = [...c.sh.aliases].filter(([, t]) => !dre || dre.test(t)).sort((x, y) => sortNames(x[0], y[0]));
    const show = (list: [string, string][]) => list.map(([a, t]) => commandInfo(`${a} -> ${t}`, 'Alias', '', ''));
    if (!b.has('Name')) return show(all);
    // each name in the order given (Get-Alias gsv, sasv)
    const names = ([] as unknown[]).concat(b.get('Name') as never).map((n) => str(n));
    const out: ReturnType<typeof show> = [];
    for (const n of names) {
      const re = wild(n);
      const hit = all.filter(([a]) => re.test(a));
      if (!hit.length && !hasWild(n)) c.error(new PsError(`This command cannot find a matching alias because an alias with the name '${n}' does not exist.`, 'ObjectNotFound', n, 'ItemNotFoundException', 'ItemNotFoundException,Microsoft.PowerShell.Commands.GetAliasCommand'));
      out.push(...show(hit));
    }
    return out;
  },
});
function setAlias(b: Bound, c: Call) {
  c.sh.aliases.set(str(b.get('Name')).toLowerCase(), str(b.get('Value')));
  return [];
}
def({ name: 'Set-Alias', module: UTIL, synopsis: 'Creates or changes an alias for a cmdlet or other command in the current PowerShell session.', examples: [['Set-Alias np notepad', 'Now np starts Notepad.']], params: [{ name: 'Name', pos: 0 }, { name: 'Value', pos: 1 }], run: setAlias });
def({ name: 'New-Alias', module: UTIL, synopsis: 'Creates a new alias.', params: [{ name: 'Name', pos: 0 }, { name: 'Value', pos: 1 }], run: setAlias });
def({ name: 'Remove-Alias', module: UTIL, only: '7', synopsis: 'Remove an alias from the current session.', params: [{ name: 'Name', pos: 0 }], run: (b, c) => (c.sh.aliases.delete(str(b.get('Name')).toLowerCase()), []) });

export function helpText(d: CmdletDef, ps: PsFlavor, mode: 'normal' | 'examples' | 'full'): string {
  const syntax = `${d.name} ${d.params.map((p) => (p.sw ? `[-${p.name}]` : p.pos !== undefined ? `[[-${p.name}] <${(p.type ?? 'System.String').replace('System.', '').replace(/^String$/, 'string')}>]` : `[-${p.name} <${(p.type ?? 'System.String').replace('System.', '').replace(/^String$/, 'string')}>]`)).join(' ')} ${d.kind === 'Application' ? '' : '[<CommonParameters>]'}`.trim();
  const wrap = (s: string, ind: string) => {
    const words = s.split(' ');
    const out: string[] = [];
    let line = '';
    for (const w of words) {
      if ((ind + line + ' ' + w).length > 100 && line) {
        out.push(ind + line);
        line = w;
      } else line = line ? line + ' ' + w : w;
    }
    if (line) out.push(ind + line);
    return out.join('\n');
  };
  const link = ps === '7' ? 'https://learn.microsoft.com/powershell/module/' + (d.module ?? '').toLowerCase() + '/' + d.name.toLowerCase() : 'https://go.microsoft.com/fwlink/?LinkID=2096492';
  if (mode === 'examples') {
    let out = `\nNAME\n    ${d.name}\n\nSYNOPSIS\n${wrap(d.synopsis, '    ')}\n\n`;
    (d.examples ?? []).forEach(([cmd, why], i) => {
      out += `    ----------- Example ${i + 1} -----------\n\n    ${cmd}\n\n${wrap(why, '    ')}\n\n`;
    });
    return out;
  }
  let out = `\nNAME\n    ${d.name}\n\nSYNOPSIS\n${wrap(d.synopsis, '    ')}\n\n\nSYNTAX\n${wrap(syntax, '    ')}\n\n\n`;
  if (d.description) out += `DESCRIPTION\n${wrap(d.description, '    ')}\n\n\n`;
  if (mode === 'full') {
    out += 'PARAMETERS\n';
    for (const p of d.params) out += `    -${p.name}${p.sw ? '' : ` <${p.type ?? 'String'}>`}\n        Required?                    false\n        Position?                    ${p.pos !== undefined ? p.pos : 'named'}\n${p.aliases ? `        Aliases                      ${p.aliases.join(', ')}\n` : ''}\n`;
    out += '\n';
    (d.examples ?? []).forEach(([cmd, why], i) => {
      out += `    ----------- Example ${i + 1} -----------\n\n    ${cmd}\n\n${wrap(why, '    ')}\n\n`;
    });
  }
  const aliases = Object.entries(ALIASES).filter(([, t]) => t.toLowerCase() === d.name.toLowerCase()).map(([a]) => a);
  out += `RELATED LINKS\n    Online Version: ${link}\n\n\n`;
  out += `REMARKS\n    To see the examples, type: "get-help ${d.name} -examples".\n    For more information, type: "get-help ${d.name} -detailed".\n    For technical information, type: "get-help ${d.name} -full".\n    For online help, type: "get-help ${d.name} -online"\n`;
  if (aliases.length) out = out.replace('RELATED LINKS', `ALIASES\n    ${aliases.join('\n    ')}\n\n\nRELATED LINKS`);
  return out + '\n';
}
const HELP_TOPIC = `
TOPIC
    PowerShell Help System

SHORT DESCRIPTION
    Displays help about PowerShell cmdlets and concepts.

LONG DESCRIPTION
    PowerShell Help describes PowerShell cmdlets, functions, scripts, and
    modules, and explains concepts, including the elements of the PowerShell
    language.

  Get-Help
    Get-Help displays help on the command line from files on your computer.

      Get-Help <command-name>

    Examples:
      Get-Help Get-ChildItem
      Get-Help Get-ChildItem -Examples
      Get-Help *item*

  Get-Command
    Get-Command finds commands by name, verb and noun.

      Get-Command -Verb Get
      Get-Command *process*

  Update-Help
    Downloads the newest help files from the internet.
`;
async function getHelp(b: Bound, c: Call, paged: boolean) {
  const sh = c.sh;
  const name = b.has('Name') ? str(b.get('Name')) : '';
  let text: string;
  if (!name) text = HELP_TOPIC;
  else if (hasWild(name)) {
    const re = wild(name);
    const ms = [...CMDLETS.values()].filter((d) => re.test(d.name) && (!d.only || d.only === sh.ps));
    text = '\n' + ['Name'.padEnd(34) + 'Category  Module'.padEnd(42) + 'Synopsis', '----'.padEnd(34) + '--------  ------'.padEnd(42) + '--------', ...ms.map((d) => d.name.padEnd(34) + (d.kind ?? 'Cmdlet').padEnd(10) + (d.module ?? '').padEnd(32) + d.synopsis)].join('\n') + '\n\n';
  } else {
    const r = sh.resolveCommand(name);
    const d = r?.def;
    if (!d) {
      c.error(new PsError(`Get-Help could not find ${name} in a help file in this session. To download updated help topics type: "Update-Help". To get help online, search for the help topic in the TechNet library at https:/go.microsoft.com/fwlink/?LinkID=107116.`, 'ResourceUnavailable', '', 'HelpNotFoundException', 'HelpNotFound,Microsoft.PowerShell.Commands.GetHelpCommand'));
      return [];
    }
    text = helpText(d, sh.ps, b.sw('Examples') ? 'examples' : b.sw('Full') || b.sw('Detailed') ? 'full' : 'normal');
  }
  if (b.sw('Online')) {
    sh.host.openUrl?.('https://learn.microsoft.com/powershell/');
    return [];
  }
  if (paged) await sh.host.pager(text);
  else sh.write(text);
  return [];
}
const HELP_PARAMS: PDef[] = [{ name: 'Name', pos: 0 }, { name: 'Examples', sw: true }, { name: 'Full', sw: true }, { name: 'Detailed', sw: true }, { name: 'Online', sw: true }, { name: 'Parameter' }];
def({ name: 'Get-Help', module: CORE, synopsis: 'Displays information about PowerShell commands and concepts.', description: 'The Get-Help cmdlet displays information about PowerShell concepts and commands, including cmdlets, functions, scripts and modules.', examples: [['Get-Help Get-ChildItem', 'Help for one command.'], ['Get-Help Get-ChildItem -Examples', 'Only the examples.']], params: HELP_PARAMS, run: (b, c) => getHelp(b, c, false) });
def({ name: 'help', kind: 'Function', module: '', synopsis: 'Displays information about PowerShell commands and concepts, one page at a time.', params: HELP_PARAMS, run: (b, c) => getHelp(b, c, true) });
def({
  name: 'Update-Help',
  module: CORE,
  synopsis: 'Downloads and installs the newest help files on your computer.',
  params: [{ name: 'Module', pos: 0 }, { name: 'Force', sw: true }],
  run: async (_b, c) => {
    await c.sh.sleep(1500);
    return [];
  },
});

// ------------------------------------------------------------------ processes
def({
  name: 'Get-Process',
  module: MGMT,
  synopsis: 'Gets the processes that are running on the local computer.',
  description: 'The Get-Process cmdlet gets the processes (running programs) on the computer. Without parameters, it gets all processes.',
  examples: [['Get-Process', 'Lists all processes.'], ['Get-Process msedge', 'Only the Edge browser processes.'], ['Get-Process | Sort-Object CPU -Descending | Select-Object -First 5', 'The 5 processes that used the most CPU time.']],
  params: [{ name: 'Name', aliases: ['ProcessName'], pos: 0 }, { name: 'Id' }],
  run: (b, c) => {
    let ps = [...c.sh.processes].sort((a, b2) => sortNames(a.ProcessName, b2.ProcessName) || a.Id - b2.Id);
    if (b.has('Id')) {
      const ids = list(b.get('Id')).map((x) => toNum(x));
      const out = ps.filter((p) => ids.includes(p.Id));
      for (const id of ids) if (!out.some((p) => p.Id === id)) c.error(new PsError(`Cannot find a process with the process identifier ${id}.`, 'ObjectNotFound', String(id), 'ProcessCommandException', 'NoProcessFoundForGivenId,Microsoft.PowerShell.Commands.GetProcessCommand'));
      return out;
    }
    if (b.has('Name')) {
      const out: ProcessItem[] = [];
      for (const n of list(b.get('Name')).map(str)) {
        const re = wild(n);
        const m = ps.filter((p) => re.test(p.ProcessName));
        if (!m.length && !hasWild(n)) c.error(new PsError(`Cannot find a process with the name "${n}". Verify the process name and call the cmdlet again.`, 'ObjectNotFound', n, 'ProcessCommandException', 'NoProcessFoundForGivenName,Microsoft.PowerShell.Commands.GetProcessCommand'));
        out.push(...m);
      }
      ps = out;
    }
    return ps;
  },
});
def({
  name: 'Stop-Process',
  module: MGMT,
  synopsis: 'Stops one or more running processes.',
  examples: [['Stop-Process -Name notepad', 'Closes Notepad.'], ['Stop-Process -Id 1234', 'Stops the process with Id 1234.']],
  params: [{ name: 'Id', pos: 0 }, { name: 'Name', aliases: ['ProcessName'] }, { name: 'Force', sw: true }, { name: 'PassThru', sw: true }, { name: 'InputObject' }],
  run: (b, c) => {
    const sh = c.sh;
    let targets: ProcessItem[] = [];
    if (b.has('Name')) {
      for (const n of list(b.get('Name')).map(str)) {
        const m = sh.processes.filter((p) => wild(n).test(p.ProcessName));
        if (!m.length) c.error(new PsError(`Cannot find a process with the name "${n}". Verify the process name and call the cmdlet again.`, 'ObjectNotFound', n, 'ProcessCommandException', 'NoProcessFoundForGivenName,Microsoft.PowerShell.Commands.StopProcessCommand'));
        targets.push(...m);
      }
    } else if (b.has('Id')) {
      for (const id of list(b.get('Id')).map((x) => toNum(x))) {
        const m = sh.processes.find((p) => p.Id === id);
        if (!m) c.error(new PsError(`Cannot find a process with the process identifier ${id}.`, 'ObjectNotFound', String(id), 'ProcessCommandException', 'NoProcessFoundForGivenId,Microsoft.PowerShell.Commands.StopProcessCommand'));
        else targets.push(m);
      }
    } else targets = (b.has('InputObject') ? list(b.get('InputObject')) : c.input ?? []).filter((x): x is ProcessItem => x instanceof ProcessItem);
    for (const p of targets) {
      if (['System', 'Idle', 'lsass', 'svchost'].includes(p.ProcessName)) {
        c.error(new PsError(`Cannot stop process "${p.ProcessName} (${p.Id})" because of the following error: Access is denied.`, 'CloseError', p.ProcessName, 'ProcessCommandException', 'CouldNotStopProcess,Microsoft.PowerShell.Commands.StopProcessCommand'));
        continue;
      }
      if (p.Id === 8164) {
        // stopping your own shell closes it
        throw new PsExit(-1);
      }
      sh.processes = sh.processes.filter((x) => x !== p);
    }
    return b.sw('PassThru') ? targets : [];
  },
});
const APPS: Record<string, string> = { notepad: 'Notepad', 'notepad.exe': 'Notepad', calc: 'CalculatorApp', 'calc.exe': 'CalculatorApp', mspaint: 'mspaint', explorer: 'explorer', 'explorer.exe': 'explorer', msedge: 'msedge', winver: 'winver', taskmgr: 'Taskmgr' };
function startApp(c: Call, file: string): boolean {
  const app = APPS[file.toLowerCase()];
  if (!app) return false;
  if (app !== 'explorer' || !c.sh.processes.some((p) => p.ProcessName === 'explorer')) c.sh.processes.push(new ProcessItem(c.sh.nextPid++, app, 0.05, 18.4, 4.1, 9));
  return true;
}
def({
  name: 'Start-Process',
  module: MGMT,
  synopsis: 'Starts one or more processes on the local computer.',
  examples: [['Start-Process notepad', 'Opens Notepad.'], ['Start-Process https://learn.microsoft.com', 'Opens a web page in the browser.']],
  params: [{ name: 'FilePath', aliases: ['PSPath', 'Path'], pos: 0 }, { name: 'ArgumentList', aliases: ['Args'], pos: 1 }, { name: 'Wait', sw: true }, { name: 'PassThru', sw: true }, { name: 'Verb' }],
  run: (b, c) => {
    const f = str(b.get('FilePath') ?? '');
    if (/^https?:\/\//i.test(f)) {
      c.sh.host.openUrl?.(f);
      return [];
    }
    if (str(b.get('Verb') ?? '').toLowerCase() === 'runas') {
      c.error(new PsError('This command cannot be run due to the error: The operation was canceled by the user.', 'InvalidOperation', '', 'InvalidOperationException', 'InvalidOperationException,Microsoft.PowerShell.Commands.StartProcessCommand'));
      return [];
    }
    if (startApp(c, f) || c.sh.item(c.sh.abs(f))) return b.sw('PassThru') ? [c.sh.processes[c.sh.processes.length - 1]] : [];
    c.error(new PsError('This command cannot be run due to the error: The system cannot find the file specified.', 'InvalidOperation', '', 'InvalidOperationException', 'InvalidOperationException,Microsoft.PowerShell.Commands.StartProcessCommand'));
    return [];
  },
});
def({
  name: 'Start-Sleep',
  module: UTIL,
  synopsis: 'Suspends the activity in a script or session for the specified period of time.',
  params: [{ name: 'Seconds', aliases: ['s'], pos: 0 }, { name: 'Milliseconds', aliases: ['ms'] }],
  run: async (b, c) => {
    await c.sh.sleep(b.has('Milliseconds') ? toNum(b.get('Milliseconds')) : toNum(b.get('Seconds') ?? 0) * 1000);
    return [];
  },
});

// ------------------------------------------------------------------ session
def({
  name: 'Get-History',
  module: CORE,
  synopsis: 'Gets a list of the commands entered during the current session.',
  examples: [['Get-History', 'Lists the commands you ran.'], ['Invoke-History 3', 'Runs command number 3 again.']],
  params: [{ name: 'Id', pos: 0 }, { name: 'Count', pos: 1 }],
  run: (b, c) => {
    let h = c.sh.history.slice(0, -1).map((l, i) => ({ id: i + 1, l }));
    if (b.has('Count')) h = h.slice(-toNum(b.get('Count')));
    if (b.has('Id')) h = h.filter((x) => x.id === toNum(b.get('Id')));
    const ws = Math.max(4, String(h.length).length + 2);
    const head = c.sh.ps === '7' ? `\n${'Id'.padStart(ws)}     Duration CommandLine\n${'--'.padStart(ws)}     -------- -----------\n` : `\n${'Id'.padStart(ws)} CommandLine\n${'--'.padStart(ws)} -----------\n`;
    if (!h.length) return [];
    return [new FormatText(head + h.map((x) => (c.sh.ps === '7' ? `${String(x.id).padStart(ws)}        0.012 ${x.l}` : `${String(x.id).padStart(ws)} ${x.l}`)).join('\n') + '\n\n')];
  },
});
def({ name: 'Clear-History', module: CORE, synopsis: 'Deletes entries from the PowerShell session command history.', params: [], run: (_b, c) => ((c.sh.history.length = 0), []) });
def({
  name: 'Invoke-History',
  module: CORE,
  synopsis: 'Runs commands from the session history.',
  params: [{ name: 'Id', pos: 0 }],
  run: async (b, c) => {
    const h = c.sh.history.slice(0, -1);
    const line = b.has('Id') ? h[toNum(b.get('Id')) - 1] : h[h.length - 1];
    if (!line) {
      c.error(new PsError('Cannot locate the history for command line.', 'ObjectNotFound', '', 'ArgumentException', 'InvokeHistoryNoHistoryForId,Microsoft.PowerShell.Commands.InvokeHistoryCommand'));
      return [];
    }
    c.sh.write(line + '\n');
    c.sh.history[c.sh.history.length - 1] = line;
    const { parsePs } = await import('./parse');
    return c.sh.execBlock(parsePs(line), c.ctx);
  },
});
def({
  name: 'Get-Variable',
  module: UTIL,
  synopsis: 'Gets the variables in the current console.',
  params: [{ name: 'Name', pos: 0 }, { name: 'ValueOnly', sw: true }],
  run: (b, c) => {
    const re = b.has('Name') ? wild(str(b.get('Name'))) : null;
    const out: PSObj[] = [];
    const vars = new Map<string, unknown>([['HOME', c.sh.getVariable('HOME')], ['PWD', c.sh.winCwd], ['PSVersionTable', c.sh.getVariable('PSVersionTable')], ['true', true], ['false', false], ['null', null]]);
    for (const s of c.sh.scopes) for (const v of s.vars.values()) vars.set(v.name, v.value);
    for (const [k, v] of [...vars].sort((x, y) => sortNames(x[0], y[0]))) if (!re || re.test(k)) out.push(new PSObj('System.Management.Automation.PSVariable', { Name: k, Value: v, __table: true }));
    if (b.sw('ValueOnly')) return out.map((o) => o.get('Value'));
    return out;
  },
});
def({ name: 'Set-Variable', module: UTIL, synopsis: 'Sets the value of a variable.', params: [{ name: 'Name', pos: 0 }, { name: 'Value', pos: 1 }], run: (b, c) => (c.sh.setVariable(str(b.get('Name')), b.get('Value') ?? null), []) });
def({ name: 'New-Variable', module: UTIL, synopsis: 'Creates a new variable.', params: [{ name: 'Name', pos: 0 }, { name: 'Value', pos: 1 }], run: (b, c) => (c.sh.setVariable(str(b.get('Name')), b.get('Value') ?? null), []) });
def({
  name: 'Remove-Variable',
  module: UTIL,
  synopsis: 'Deletes a variable and its value.',
  params: [{ name: 'Name', pos: 0 }],
  run: (b, c) => {
    for (const s of c.sh.scopes) s.vars.delete(str(b.get('Name')).toLowerCase());
    return [];
  },
});
def({
  name: 'Get-Date',
  module: UTIL,
  synopsis: 'Gets the current date and time.',
  examples: [['Get-Date', 'The date and time now.'], ['Get-Date -Format "yyyy-MM-dd"', 'The date as 2026-12-09.'], ['(Get-Date).AddDays(7)', 'The date one week from now.']],
  params: [{ name: 'Date', pos: 0 }, { name: 'Format' }, { name: 'UFormat' }, { name: 'Year' }, { name: 'Month' }, { name: 'Day' }, { name: 'Hour' }, { name: 'Minute' }, { name: 'Second' }, { name: 'Millisecond' }],
  run: (b) => {
    let d = b.has('Date') ? new Date(str(b.get('Date'))) : new Date();
    if (b.has('Year')) d = new Date(d.setFullYear(toNum(b.get('Year'))));
    if (b.has('Month')) d = new Date(d.setMonth(toNum(b.get('Month')) - 1));
    if (b.has('Day')) d = new Date(d.setDate(toNum(b.get('Day'))));
    if (b.has('Hour')) d = new Date(d.setHours(toNum(b.get('Hour'))));
    if (b.has('Minute')) d = new Date(d.setMinutes(toNum(b.get('Minute'))));
    if (b.has('Second')) d = new Date(d.setSeconds(toNum(b.get('Second'))));
    if (b.has('Millisecond')) d = new Date(d.setMilliseconds(toNum(b.get('Millisecond'))));
    if (b.has('Format')) return [netDate(d, str(b.get('Format')))];
    if (b.has('UFormat')) return [str(b.get('UFormat')).replace(/%Y/g, String(d.getFullYear())).replace(/%m/g, String(d.getMonth() + 1).padStart(2, '0')).replace(/%d/g, String(d.getDate()).padStart(2, '0')).replace(/%H/g, String(d.getHours()).padStart(2, '0')).replace(/%M/g, String(d.getMinutes()).padStart(2, '0'))];
    return [d];
  },
});
def({
  name: 'Get-Random',
  module: UTIL,
  synopsis: 'Gets a random number, or selects objects randomly from a collection.',
  params: [{ name: 'Maximum', pos: 0 }, { name: 'Minimum' }, { name: 'Count' }, { name: 'InputObject' }],
  run: (b, c) => {
    const items = b.has('InputObject') ? list(b.get('InputObject')) : c.input ?? [];
    if (items.length) {
      const n = b.has('Count') ? toNum(b.get('Count')) : 1;
      return [...items].sort(() => Math.random() - 0.5).slice(0, n);
    }
    const min = b.has('Minimum') ? toNum(b.get('Minimum')) : 0;
    const max = b.has('Maximum') ? toNum(b.get('Maximum')) : 2147483647;
    return [min + Math.floor(Math.random() * (max - min))];
  },
});
def({
  name: 'Get-PSDrive',
  module: MGMT,
  synopsis: 'Gets drives in the current session.',
  params: [{ name: 'Name', pos: 0 }],
  run: (_b, c) => [
    new FormatText(
      `\nName           Used (GB)     Free (GB) Provider      Root                                                               CurrentLocation\n----           ---------     --------- --------      ----                                                               ---------------\nAlias                                  Alias\nC                 187.42        288.86 FileSystem    C:\\                                                     ${c.sh.winCwd.slice(3)}\nCert                                   Certificate   \\\nEnv                                    Environment\nFunction                               Function\nHKCU                                   Registry      HKEY_CURRENT_USER\nHKLM                                   Registry      HKEY_LOCAL_MACHINE\nVariable                               Variable\nWSMan                                  WSMan\n\n`,
    ),
  ],
});
def({
  name: 'Get-ExecutionPolicy',
  module: SEC,
  synopsis: 'Gets the execution policies for the current session.',
  description: 'The execution policy decides which scripts PowerShell may run. Restricted runs no scripts. RemoteSigned runs your own scripts, and scripts from the internet only if they are signed.',
  examples: [['Get-ExecutionPolicy', 'Shows the policy in effect.'], ['Get-ExecutionPolicy -List', 'Shows the policy of each scope.']],
  params: [{ name: 'Scope', pos: 0 }, { name: 'List', sw: true }],
  run: (b, c) => {
    const p = c.sh.policy;
    if (b.sw('List')) {
      const rows: [string, string][] = [['MachinePolicy', 'Undefined'], ['UserPolicy', 'Undefined'], ['Process', 'Undefined'], ['CurrentUser', p.CurrentUser], ['LocalMachine', p.LocalMachine]];
      return [new FormatText('\n        Scope ExecutionPolicy\n        ----- ---------------\n' + rows.map(([s, v]) => `${s.padStart(13)} ${v.padStart(15)}`).join('\n') + '\n\n')];
    }
    if (b.has('Scope')) {
      const s = str(b.get('Scope')).toLowerCase();
      return [s === 'currentuser' ? p.CurrentUser : s === 'localmachine' ? p.LocalMachine : 'Undefined'];
    }
    return [c.sh.effectivePolicy()];
  },
});
const POLICIES = ['Unrestricted', 'RemoteSigned', 'AllSigned', 'Restricted', 'Default', 'Bypass', 'Undefined'];
def({
  name: 'Set-ExecutionPolicy',
  module: SEC,
  synopsis: 'Sets the PowerShell execution policies for Windows computers.',
  description: 'Changes the execution policy. Use -Scope CurrentUser to change it only for your own account; this does not need administrator rights.',
  examples: [['Set-ExecutionPolicy -Scope CurrentUser RemoteSigned', 'Lets you run your own scripts.']],
  params: [{ name: 'ExecutionPolicy', pos: 0 }, { name: 'Scope', pos: 1 }, { name: 'Force', sw: true }],
  run: async (b, c) => {
    const sh = c.sh;
    const want = POLICIES.find((x) => x.toLowerCase() === str(b.get('ExecutionPolicy') ?? '').toLowerCase());
    if (!want) {
      c.error(at(new PsError(`Cannot bind parameter 'ExecutionPolicy'. Cannot convert value "${str(b.get('ExecutionPolicy') ?? '')}" to type "Microsoft.PowerShell.ExecutionPolicy". Error: "Unable to match the identifier name ${str(b.get('ExecutionPolicy') ?? '')} to a valid enumerator name. Specify one of the following enumerator names and try again:\nUnrestricted, RemoteSigned, AllSigned, Restricted, Default, Bypass, Undefined"`, 'InvalidArgument', '', 'ParameterBindingException', 'CannotConvertArgumentNoMessage,Microsoft.PowerShell.Commands.SetExecutionPolicyCommand'), b.at?.('ExecutionPolicy')));
      return [];
    }
    const scope = str(b.get('Scope') ?? 'LocalMachine').toLowerCase();
    if (!b.sw('Force')) {
      const yes = await confirm(c, 'Execution Policy Change', 'The execution policy helps protect you from scripts that you do not trust. Changing the execution policy might expose you to the security risks described in the about_Execution_Policies help topic at https:/go.microsoft.com/fwlink/?LinkID=135170. Do you want to change the execution policy?', false);
      if (!yes) return [];
    }
    if (scope === 'localmachine') {
      c.error(new PsError(`Access to the registry key 'HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\PowerShell\\1\\ShellIds\\Microsoft.PowerShell' is denied. To change the execution policy for the default (LocalMachine) scope, start ${sh.ps === '7' ? 'PowerShell' : 'Windows PowerShell'} with the "Run as administrator" option. To change the execution policy for the current user, run "Set-ExecutionPolicy -Scope CurrentUser".`, 'PermissionDenied', '', 'UnauthorizedAccessException', 'System.UnauthorizedAccessException,Microsoft.PowerShell.Commands.SetExecutionPolicyCommand'));
      return [];
    }
    if (scope === 'currentuser') sh.policy.CurrentUser = want === 'Default' ? 'Undefined' : want;
    return [];
  },
});
def({
  name: 'ConvertTo-Json',
  module: UTIL,
  synopsis: 'Converts an object to a JSON-formatted string.',
  params: [{ name: 'InputObject', pos: 0 }, { name: 'Depth' }, { name: 'Compress', sw: true }, { name: 'EnumsAsStrings', sw: true, ps: '7' }],
  run: (b, c) => {
    const ps7 = c.sh.ps === '7';
    let items = b.has('InputObject') ? list(b.get('InputObject')) : c.input ?? [];
    // Windows PowerShell 5.1 does not take $null from the pipeline (real output)
    if (!ps7) items = items.filter((x) => x !== null && x !== undefined);
    const max = b.has('Depth') ? toNum(b.get('Depth')) : 2;
    let cut = false;
    // an object or a list deeper than -Depth becomes its text; a list of services gives their names
    const flat = (v: unknown): string => (Array.isArray(v) ? v.map((x) => (x instanceof ServiceItem ? x.shown : str(x))).join(' ') : str(v));
    const plain = (v: unknown, d: number): unknown => {
      if (v === null || v === undefined) return null;
      if (v instanceof EnumVal) return b.sw('EnumsAsStrings') ? v.name : v.value;
      if (typeof v !== 'object' || v instanceof Date) return v instanceof Date ? v.toISOString() : v;
      if (v instanceof ScriptBlock) return v.src;
      if (d > max) {
        cut = true;
        return flat(v);
      }
      if (Array.isArray(v)) return v.map((x) => plain(x, d + 1));
      if (v instanceof Hashtable) return Object.fromEntries([...v.map].map(([k, x]) => [k, plain(x, d + 1)]));
      if (v instanceof ServiceItem) return Object.fromEntries(v.jsonProps(d === 0).map((k) => [k, plain(v.get(k), d + 1)]));
      if (v instanceof PSObj) return Object.fromEntries([...v.props].filter(([k]) => !k.startsWith('__')).map(([k, x]) => [k, plain(x, d + 1)]));
      if (v instanceof FileItem) return { Name: v.Name, FullName: v.FullName, Length: v.Length ?? null, LastWriteTime: v.LastWriteTime.toISOString() };
      if (v instanceof ProcessItem) return { Name: v.ProcessName, Id: v.Id, CPU: v.CPU };
      return str(v);
    };
    const val = items.length === 1 ? plain(items[0], 0) : plain(items, 0);
    if (cut && ps7) c.sh.write(`\x1b[33;1mWARNING: Resulting JSON is truncated as serialization has exceeded the set depth of ${max}.\x1b[0m\n`);
    if (b.sw('Compress')) return [ps7 ? JSON.stringify(val) : json5(val)];
    return [ps7 ? JSON.stringify(val, null, 2) : pretty5(val, 0)];
  },
});
/** Windows PowerShell 5.1 (JavaScriptSerializer) also escapes ' < > & (real output) */
function json5(v: unknown): string {
  return JSON.stringify(v).replace(/[<>'&]/g, (ch) => '\\u' + ch.charCodeAt(0).toString(16).padStart(4, '0'));
}
/** the 5.1 layout: "key":  value, and a nested list or object indents 4 past the column where it starts (real output) */
function pretty5(v: unknown, col: number): string {
  if (v === null || typeof v !== 'object') return json5(v);
  const pad = (n: number) => ' '.repeat(n);
  const open = Array.isArray(v) ? '[' : '{';
  const close = Array.isArray(v) ? ']' : '}';
  const inner = col + 4;
  const parts = Array.isArray(v)
    ? v.map((x) => pad(inner) + pretty5(x, inner))
    : Object.entries(v as Record<string, unknown>).map(([k, x]) => {
        const head = `${json5(k)}:  `;
        return pad(inner) + head + pretty5(x, inner + head.length);
      });
  return `${open}\n${parts.join(',\n')}\n${pad(col)}${close}`;
}

// ------------------------------------------------------------------ services
// The data is real Windows output (src/pwsh/services.ts, made by tests/win-parity/gen-services.py).
// It loads on first use, so the other tracks do not download it.
let svcLoad: Promise<void> | null = null;
function loadServices(): Promise<void> {
  svcLoad ??= import('./services').then((m) => {
    for (const r of m.SVC_ROWS) ServiceItem.rows.set(r[0].toLowerCase(), r);
    for (const n of m.NO_HANDLE) ServiceItem.noHandle.add(n.toLowerCase());
  });
  return svcLoad;
}
/** Get-Service lists services; drivers are found only by their exact name (Get-Service Afd) */
function listedServices(): SvcRow[] {
  return [...ServiceItem.rows.values()].filter((r) => r[3] >= 16);
}
function svcMissing(c: Call, n: string, cmd: string, byDisplay = false) {
  c.error(new PsError(`Cannot find any service with ${byDisplay ? 'display name' : 'service name'} '${n}'.`, 'ObjectNotFound', n, 'ServiceCommandException', `${byDisplay ? 'NoServiceFoundForGivenDisplayName' : 'NoServiceFoundForGivenName'},${cmdId(cmd)}`));
}
/** the services that -Name, -DisplayName or the pipeline name, in the order given (real Get-Service) */
async function pickServices(b: Bound, c: Call, cmd: string): Promise<ServiceItem[]> {
  await loadServices();
  const flavor = c.sh.ps;
  const mk = (r: SvcRow) => new ServiceItem(r, flavor, r[0], true);
  const fromPipe = (b.has('InputObject') ? list(b.get('InputObject')) : cmd === 'Get-Service' ? [] : c.input ?? []).filter((x): x is ServiceItem => x instanceof ServiceItem);
  if (fromPipe.length) return fromPipe.map((x) => mk(x.row));
  const pipeNames = cmd !== 'Get-Service' && !b.has('Name') && !b.has('DisplayName') ? (c.input ?? []).map(str) : [];
  const byDisplay = !b.has('Name') && b.has('DisplayName');
  const pats = byDisplay ? list(b.get('DisplayName')).map(str) : b.has('Name') ? list(b.get('Name')).map(str) : pipeNames;
  let rows: SvcRow[] = [];
  if (!pats.length) rows = listedServices();
  for (const n of pats) {
    if (!byDisplay && !hasWild(n)) {
      const r = ServiceItem.rows.get(n.toLowerCase());
      if (r) rows.push(r);
      else svcMissing(c, n, cmd);
      continue;
    }
    const re = wild(n);
    const m = listedServices().filter((r) => re.test(byDisplay ? r[1] : r[0]));
    if (!m.length && !hasWild(n)) svcMissing(c, n, cmd, true);
    rows.push(...m);
  }
  // Get-Service gives the services sorted by name, whatever the order of the names (real output)
  rows = rows.filter((r, i) => rows.indexOf(r) === i).sort((x, y) => x[0].localeCompare(y[0], 'en', { sensitivity: 'base' }));
  for (const [param, keep] of [['Include', true], ['Exclude', false]] as const) {
    if (!b.has(param)) continue;
    const res = list(b.get(param)).map((x) => wild(str(x)));
    rows = rows.filter((r) => res.some((re) => re.test(r[0])) === keep);
  }
  return rows.map(mk);
}
const svcLabel = (s: ServiceItem) => `${s.row[1]} (${s.row[0]})`;
/** an error about one service names the controller object (real output) */
function svcError(msg: string, category: string, fqid: string, cmd: string) {
  const e = new PsError(msg, category, 'System.ServiceProcess.ServiceController', 'ServiceCommandException', `${fqid},${cmdId(cmd)}`);
  e.targetType = 'ServiceController';
  return e;
}
const SVC_PARAMS: PDef[] = [{ name: 'Name', aliases: ['ServiceName'], pos: 0 }, { name: 'DisplayName' }, { name: 'InputObject' }, { name: 'Include' }, { name: 'Exclude' }, { name: 'PassThru', sw: true }, { name: 'WhatIf', sw: true }, { name: 'Confirm', sw: true }, { name: 'Force', sw: true }];
def({
  name: 'Get-Service',
  module: MGMT,
  synopsis: 'Gets the services on the computer.',
  description: 'The Get-Service cmdlet gets objects that represent the services on a computer, including running and stopped services. The list in Terminal Kadıköy comes from a real Windows computer.',
  examples: [['Get-Service', 'Shows all services.'], ['Get-Service Spooler', 'Shows the Print Spooler service.'], ['Get-Service | Where-Object Status -eq Running', 'Shows the services that run now.'], ['Get-Service -Name W*', 'Shows the services with a name that starts with W.'], ['Get-Service Dhcp -DependentServices', 'Shows the services that need the DHCP Client service.']],
  params: [{ name: 'Name', aliases: ['ServiceName'], pos: 0 }, { name: 'DisplayName' }, { name: 'Include' }, { name: 'Exclude' }, { name: 'InputObject' }, { name: 'DependentServices', aliases: ['DS'], sw: true }, { name: 'RequiredServices', aliases: ['SDO', 'ServicesDependedOn'], sw: true }],
  run: async (b, c) => {
    const out = await pickServices(b, c, 'Get-Service');
    if (b.sw('DependentServices') || b.sw('RequiredServices')) return out.flatMap((s) => [...(b.sw('DependentServices') ? (s.get('DependentServices') as ServiceItem[]) : []), ...(b.sw('RequiredServices') ? (s.get('ServicesDependedOn') as ServiceItem[]) : [])]);
    return out;
  },
});
// Start, stop and restart. The runner of the real-output checks is an administrator; Terminal Kadıköy is a
// normal (not elevated) window, so a change is refused with the error of a normal window (documentation-based).
// -WhatIf, the not-found error and the dependent-services error are real output.
for (const [cmd, verb, synopsis] of [
  ['Start-Service', 'start', 'Starts one or more stopped services.'],
  ['Stop-Service', 'stop', 'Stops one or more running services.'],
  ['Restart-Service', 'restart', 'Stops and then starts one or more services.'],
] as const) {
  def({
    name: cmd,
    module: MGMT,
    synopsis,
    description: `${synopsis} Changing a service needs a PowerShell window that runs as administrator.`,
    examples: [[`${cmd} Spooler -WhatIf`, 'Shows what would happen, and changes nothing.']],
    params: SVC_PARAMS,
    run: async (b, c) => {
      const out: ServiceItem[] = [];
      for (const s of await pickServices(b, c, cmd)) {
        if (b.sw('WhatIf')) {
          c.sh.write(`What if: Performing the operation "${cmd}" on target "${svcLabel(s)}".\n`);
          continue;
        }
        if (verb !== 'start' && !b.sw('Force') && (s.get('DependentServices') as ServiceItem[]).some((d) => d.running)) {
          c.error(svcError(`Cannot stop service '${svcLabel(s)}' because it has dependent services. It can only be stopped if the Force flag is set.`, 'InvalidOperation', 'ServiceHasDependentServices', cmd));
          continue;
        }
        if (verb === 'start' && s.running) {
          if (b.sw('PassThru')) out.push(s);
          continue;
        }
        if (verb === 'stop' && !s.running) {
          if (b.sw('PassThru')) out.push(s);
          continue;
        }
        if (verb === 'start') c.error(svcError(`Service '${svcLabel(s)}' cannot be started due to the following error: Cannot open ${s.row[0]} service on computer '.'.`, 'OpenError', 'CouldNotStartService', cmd));
        else c.error(svcError(`Service '${svcLabel(s)}' cannot be stopped due to the following error: Cannot open ${s.row[0]} service on computer '.'.`, 'CloseError', 'CouldNotStopService', cmd));
      }
      return out;
    },
  });
}
def({
  name: 'Set-Service',
  module: MGMT,
  synopsis: 'Starts, stops, and suspends a service, and changes its properties.',
  description: 'Changes the start type, the display name or the state of a service. Changing a service needs a PowerShell window that runs as administrator.',
  examples: [['Set-Service Spooler -StartupType Manual -WhatIf', 'Shows what would happen, and changes nothing.']],
  params: [...SVC_PARAMS.filter((p) => p.name !== 'Include' && p.name !== 'Exclude' && p.name !== 'DisplayName'), { name: 'DisplayName' }, { name: 'StartupType', aliases: ['StartMode', 'SM', 'ST'] }, { name: 'Status' }, { name: 'Description' }],
  run: async (b, c) => {
    await loadServices();
    const fromPipe = (b.has('InputObject') ? list(b.get('InputObject')) : c.input ?? []).filter((x): x is ServiceItem => x instanceof ServiceItem);
    const targets: ServiceItem[] = [...fromPipe];
    if (!targets.length) {
      const n = str(b.get('Name') ?? '');
      const r = ServiceItem.rows.get(n.toLowerCase());
      if (!r) {
        const e = new PsError(c.sh.ps === '7' ? `Service '${n}' was not found on computer '.'.` : `Service ${n} was not found on computer '.'.`, 'ObjectNotFound', '.', 'InvalidOperationException', 'InvalidOperationException,' + cmdId('Set-Service'));
        c.error(e);
        return [];
      }
      targets.push(new ServiceItem(r, c.sh.ps, r[0], true));
    }
    for (const s of targets) {
      if (b.sw('WhatIf')) {
        c.sh.write(`What if: Performing the operation "Set-Service" on target "${svcLabel(s)}".\n`);
        continue;
      }
      c.error(svcError(`Service '${svcLabel(s)}' cannot be configured due to the following error: Access is denied`, 'PermissionDenied', 'CouldNotSetService', 'Set-Service'));
    }
    return [];
  },
});

// ------------------------------------------------------------------ CSV
// PowerShell 7 writes no #TYPE line unless -IncludeTypeInformation; Windows PowerShell 5.1 writes it
// unless -NoTypeInformation. Every value is put in double quotes.
function csvLines(items: unknown[], b: Bound, c: Call): string[] {
  const d = b.has('Delimiter') ? str(b.get('Delimiter')) : ',';
  const mode = b.has('UseQuotes') ? str(b.get('UseQuotes')).toLowerCase() : 'always';
  // a value that is $null gives an empty field without quotes
  const q = (v: unknown) => {
    if (v === null || v === undefined) return '';
    const t = Array.isArray(v) ? typeNameOf(v) : str(v);
    if (mode === 'never' || (mode === 'asneeded' && !t.includes(d) && !/["\r\n]/.test(t))) return t;
    return '"' + t.replace(/"/g, '""') + '"';
  };
  const out: string[] = [];
  if (!items.length) return out;
  const first = items[0];
  // a hashtable is a .NET object here: its own properties, not its keys
  const HASH = ['IsReadOnly', 'IsFixedSize', 'IsSynchronized', 'Keys', 'Values', 'SyncRoot', 'Count'];
  const hashVal = (h: Hashtable, n: string): unknown => (n === 'Count' ? h.map.size : n === 'Keys' ? 'System.Collections.Hashtable+KeyCollection' : n === 'Values' ? 'System.Collections.Hashtable+ValueCollection' : n === 'SyncRoot' ? 'System.Object' : false);
  const names = first instanceof Hashtable ? HASH : propNames(first).filter((k) => !k.startsWith('__'));
  const typed = c.sh.ps === '7' ? b.sw('IncludeTypeInformation') : !b.sw('NoTypeInformation');
  if (typed) out.push('#TYPE ' + typeNameOf(first));
  out.push(names.map(q).join(d));
  for (const it of items) {
    out.push(names.map((n) => q(it instanceof Hashtable ? hashVal(it, n) : getProp(it, n, c.sh.ps))).join(d));
  }
  return out;
}
function parseCsv(text: string, delim: string): PSObj[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  let i = 0;
  const t = text.replace(/\r\n/g, '\n');
  while (i < t.length) {
    const ch = t[i];
    if (quoted) {
      if (ch === '"' && t[i + 1] === '"') {
        cell += '"';
        i += 2;
        continue;
      }
      if (ch === '"') quoted = false;
      else cell += ch;
      i++;
      continue;
    }
    if (ch === '"') quoted = true;
    else if (ch === delim) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
    i++;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  const data = rows.filter((r) => !(r.length === 1 && r[0] === '') && !r[0]?.startsWith('#TYPE'));
  if (!data.length) return [];
  const head = data[0].map((h, k) => h || `H${k + 1}`);
  return data.slice(1).map((r) => {
    const o = new PSObj();
    head.forEach((h, k) => o.props.set(h, r[k] ?? null));
    return o;
  });
}
const CSV_PARAMS: PDef[] = [{ name: 'Delimiter' }, { name: 'NoTypeInformation', aliases: ['NTI'], sw: true }, { name: 'IncludeTypeInformation', aliases: ['ITI'], sw: true, ps: '7' }, { name: 'UseQuotes', ps: '7' }, { name: 'UseCulture', sw: true }];
def({
  name: 'ConvertTo-Csv',
  module: UTIL,
  synopsis: 'Converts .NET objects into a series of character-separated value (CSV) strings.',
  examples: [['Get-Process | Select-Object Name,Id | ConvertTo-Csv', 'Shows the processes as CSV text.']],
  params: [{ name: 'InputObject', pos: 0 }, ...CSV_PARAMS],
  run: (b, c) => csvLines(b.has('InputObject') ? list(b.get('InputObject')) : c.input ?? [], b, c),
});
def({
  name: 'Export-Csv',
  module: UTIL,
  synopsis: 'Converts objects into a series of character-separated value (CSV) strings and saves the strings to a file.',
  examples: [['Get-Process | Select-Object Name,Id | Export-Csv procs.csv', 'Saves the processes in a CSV file.']],
  params: [{ name: 'Path', aliases: ['FilePath'], pos: 0 }, { name: 'InputObject' }, { name: 'Append', sw: true }, { name: 'Force', sw: true }, { name: 'NoClobber', sw: true }, { name: 'Encoding' }, ...CSV_PARAMS],
  run: async (b, c) => {
    const path = b.has('Path') ? str(b.get('Path')) : '';
    let items = b.has('InputObject') ? list(b.get('InputObject')) : c.input ?? [];
    if (!b.has('InputObject') && !c.input) {
      // without a pipeline, PowerShell asks for the objects
      items = await askMandatory(c, 'Export-Csv', 'InputObject');
      if (!items.length) return [];
    }
    if (!path) {
      c.error(new PsError('You must specify either the -Path or -LiteralPath parameters, but not both.', 'InvalidData', '', 'InvalidOperationException', `CannotSpecifyPathAndLiteralPath,${cmdId('Export-Csv')}`));
      return [];
    }
    let lines = csvLines(items, b, c);
    let full = '';
    try {
      full = c.sh.abs(path);
    } catch {
      /* writeFile reports a bad drive */
    }
    const old = full ? c.sh.fs.lookup(full) : null;
    if (old && old.type !== 'dir' && b.sw('NoClobber')) {
      const win = toWin(full);
      c.error(new PsError(`The file '${win}' already exists.`, 'ResourceExists', win, 'IOException', `NoClobber,${cmdId('Export-Csv')}`));
      return [];
    }
    if (b.sw('Append') && old && old.type !== 'dir') {
      // the file has a header already: the new objects must have its columns
      const head = parseCsv(c.sh.fs.readFile(full).split('\n').filter((l) => !l.startsWith('#TYPE')).slice(0, 1).join('\n') + '\nx', b.has('Delimiter') ? str(b.get('Delimiter')) : ',');
      const cols = head.length ? [...head[0].props.keys()] : [];
      const mine = items.length ? (propNames(items[0]).filter((k) => !k.startsWith('__'))) : [];
      const missing = cols.find((col) => !mine.some((m) => m.toLowerCase() === col.toLowerCase()));
      if (missing && !b.sw('Force')) {
        c.error(new PsError(`Cannot append CSV content to the following file: ${path}. The appended object does not have a property that corresponds to the following column: ${missing}. To continue with mismatched properties, add the -Force parameter, and then retry the command.`, 'InvalidData', missing, 'InvalidOperationException', `CannotAppendCsvWithMismatchedPropertyNames,${cmdId('Export-Csv')}`));
        return [];
      }
      const firstData = lines.findIndex((x) => !x.startsWith('#TYPE'));
      lines = lines.slice(firstData + 1);
    }
    c.sh.writeFile(path, lines.map((l) => l + '\n').join(''), b.sw('Append'), c.ctx, 'Export-Csv');
    return [];
  },
});
def({
  name: 'ConvertFrom-Csv',
  module: UTIL,
  synopsis: 'Converts object properties in character-separated value (CSV) format into CSV versions of the original objects.',
  params: [{ name: 'InputObject', pos: 0 }, { name: 'Delimiter', pos: 1 }, { name: 'Header' }, { name: 'UseCulture', sw: true }],
  run: (b, c) => {
    const src = (b.has('InputObject') ? list(b.get('InputObject')) : c.input ?? []).map(str).join('\n');
    const head = b.has('Header') ? list(b.get('Header')).map(str) : null;
    const d = b.has('Delimiter') ? str(b.get('Delimiter')) : ',';
    return parseCsv((head ? head.map((h) => '"' + h + '"').join(d) + '\n' : '') + src, d);
  },
});
def({
  name: 'Import-Csv',
  module: UTIL,
  synopsis: 'Creates table-like custom objects from the items in a character-separated value (CSV) file.',
  examples: [['Import-Csv people.csv', 'Shows the rows of a CSV file as objects.'], ['Import-Csv people.csv | Where-Object Age -gt 30', 'Keeps the rows where Age is more than 30.']],
  params: [{ name: 'Path', aliases: ['LiteralPath'], pos: 0, rest: true }, { name: 'Delimiter', pos: 1 }, { name: 'Header' }, { name: 'Encoding' }, { name: 'UseCulture', sw: true }],
  run: async (b, c) => {
    let ps = paths(b, c);
    if (!ps.length) {
      ps = await askMandatory(c, 'Import-Csv', 'Path');
      if (!ps.length) return [];
    }
    const out: unknown[] = [];
    const d = b.has('Delimiter') ? str(b.get('Delimiter')) : ',';
    const head = b.has('Header') ? list(b.get('Header')).map(str) : null;
    for (const p of ps) {
      const found = c.sh.resolveItems(p);
      if (!found.length && !hasWild(p)) {
        c.error(new PsError(`Could not find file '${winOf(c, p)}'.`, 'OpenError', '', 'FileNotFoundException', `FileOpenFailure,${cmdId('Import-Csv')}`));
        continue;
      }
      for (const it of found) {
        if (it.isDir) {
          c.error(new PsError(`Access to the path '${it.win}' is denied.`, 'OpenError', '', 'UnauthorizedAccessException', `FileOpenFailure,${cmdId('Import-Csv')}`));
          continue;
        }
        const text = c.sh.fs.readFile(it.path);
        out.push(...parseCsv((head ? head.map((h) => '"' + h + '"').join(d) + '\n' : '') + text, d));
      }
    }
    return out;
  },
});

// ------------------------------------------------------------------ Windows programs (System32)
const SYS = 'C:\\WINDOWS\\system32\\';
ext('ping', {
  path: SYS + 'PING.EXE',
  synopsis: 'Checks whether another computer answers over the network.',
  run: async (b, c) => {
    const sh = c.sh;
    const args = b.rest.map(str);
    const host = args.find((a) => !a.startsWith('-') && !/^\d+$/.test(a));
    if (!host) {
      sh.write('\nUsage: ping [-t] [-a] [-n count] [-l size] [-f] [-i TTL] [-v TOS]\n            [-r count] [-s count] [[-j host-list] | [-k host-list]]\n            [-w timeout] [-R] [-S srcaddr] [-c compartment] [-p]\n            [-4] [-6] target_name\n\nOptions:\n    -t             Ping the specified host until stopped.\n                   To see statistics and continue - type Control-Break;\n                   To stop - type Control-C.\n    -n count       Number of echo requests to send.\n\n');
      return [];
    }
    const known: Record<string, string> = { 'example.com': '23.192.228.80', 'google.com': '142.250.187.206', 'www.google.com': '142.250.187.196', localhost: '::1', '127.0.0.1': '127.0.0.1', '8.8.8.8': '8.8.8.8', '1.1.1.1': '1.1.1.1', 'microsoft.com': '20.76.201.171', 'github.com': '140.82.121.3' };
    const ip = known[host.toLowerCase()] ?? (/^\d+\.\d+\.\d+\.\d+$/.test(host) ? host : null);
    if (!ip) {
      sh.write(`Ping request could not find host ${host}. Please check the name and try again.\n`);
      sh.setVariable('LASTEXITCODE', 1);
      return [];
    }
    const forever = args.includes('-t');
    const nIdx = args.indexOf('-n');
    const count = forever ? Infinity : nIdx >= 0 ? Number(args[nIdx + 1]) || 4 : 4;
    const local = ip === '::1' || ip === '127.0.0.1';
    sh.write(local && ip === '::1' ? `\nPinging ${sh.opt.host} [::1] with 32 bytes of data:\n` : `\nPinging ${host === ip ? ip : `${host} [${ip}]`} with 32 bytes of data:\n`);
    const times: number[] = [];
    const stats = () => {
      const sent = times.length;
      const lines2 = `\nPing statistics for ${ip}:\n    Packets: Sent = ${sent}, Received = ${sent}, Lost = 0 (0% loss),\n`;
      sh.write(sent ? lines2 + `Approximate round trip times in milli-seconds:\n    Minimum = ${Math.min(...times)}ms, Maximum = ${Math.max(...times)}ms, Average = ${Math.round(times.reduce((a, x) => a + x, 0) / sent)}ms\n` : lines2);
    };
    try {
      for (let i = 0; i < count; i++) {
        if (i) await sh.sleep(1000);
        const t = local ? 0 : 11 + Math.floor(Math.random() * 6);
        times.push(t);
        sh.write(local && ip === '::1' ? `Reply from ::1: time<1ms\n` : `Reply from ${ip}: bytes=32 time${t ? '=' + t : '<1'}ms TTL=${local ? 128 : 56}\n`);
      }
    } catch (e) {
      stats();
      sh.write('Control-C\n');
      throw e;
    }
    stats();
    sh.setVariable('LASTEXITCODE', 0);
    return [];
  },
});
ext('whoami', { path: SYS + 'whoami.exe', synopsis: 'Shows the current user name.', run: (_b, c) => [`${c.sh.opt.host.toLowerCase()}\\${c.sh.opt.user}`] });
ext('hostname', { path: SYS + 'HOSTNAME.EXE', synopsis: 'Shows the computer name.', run: (_b, c) => [c.sh.opt.host] });
ext('ipconfig', {
  path: SYS + 'ipconfig.exe',
  synopsis: 'Shows the network settings.',
  run: () => [
    '',
    'Windows IP Configuration',
    '',
    '',
    'Ethernet adapter Ethernet:',
    '',
    '   Connection-specific DNS Suffix  . : home',
    '   Link-local IPv6 Address . . . . . : fe80::4c2a:9d1e:7b3f:12a8%12',
    '   IPv4 Address. . . . . . . . . . . : 192.168.1.34',
    '   Subnet Mask . . . . . . . . . . . : 255.255.255.0',
    '   Default Gateway . . . . . . . . . : 192.168.1.1',
  ],
});
ext('notepad', { path: SYS + 'notepad.exe', synopsis: 'Opens Notepad.', run: (_b, c) => (startApp(c, 'notepad'), []) });
ext('calc', { path: SYS + 'calc.exe', synopsis: 'Opens Calculator.', run: (_b, c) => (startApp(c, 'calc'), []) });
ext('explorer', { path: 'C:\\WINDOWS\\explorer.exe', synopsis: 'Opens File Explorer.', run: () => [] });
ext('where', {
  path: SYS + 'where.exe',
  synopsis: 'Shows where a program is.',
  run: (b, c) => {
    const out: string[] = [];
    for (const a of b.rest.map(str)) {
      const d = EXTERNALS.get(a.toLowerCase().replace(/\.(exe|com)$/, ''));
      if (d) out.push(d.path!);
      else c.sh.write(`INFO: Could not find files for the given pattern(s).\n`);
    }
    return out;
  },
});
ext('tree', {
  path: SYS + 'tree.com',
  synopsis: 'Shows the folders as a tree.',
  run: (b, c) => {
    const sh = c.sh;
    const args = b.rest.map(str);
    const files = args.some((a) => a.toLowerCase() === '/f');
    const p = args.find((a) => !a.startsWith('/')) ?? '.';
    const root = sh.resolveItems(p)[0];
    if (!root || !root.isDir) return ['Invalid path - ' + p.toUpperCase(), 'No subfolders exist ', ''];
    return treeLines(sh.fs, root.path, root.win === sh.winCwd ? 'C:.' : root.win.toUpperCase(), files);
  },
});
ext('winver', { path: SYS + 'winver.exe', synopsis: 'Shows the Windows version.', run: (_b, c) => (startApp(c, 'winver'), []) });
ext('systeminfo', {
  path: SYS + 'systeminfo.exe',
  synopsis: 'Shows information about the computer.',
  run: (_b, c) => ['', `Host Name:                 ${c.sh.opt.host}`, 'OS Name:                   Microsoft Windows 11 Home', 'OS Version:                10.0.26100 N/A Build 26100', 'OS Manufacturer:           Microsoft Corporation', 'System Type:               x64-based PC', 'Total Physical Memory:     16,165 MB', ''],
});

def({
  name: 'Test-Connection',
  module: MGMT,
  synopsis: 'Sends ICMP echo request packets, or pings, to one or more computers.',
  examples: [['Test-Connection example.com -Count 2', 'Pings example.com two times.']],
  params: [{ name: 'TargetName', aliases: ['ComputerName', 'Destination'], pos: 0 }, { name: 'Count' }, { name: 'Quiet', sw: true }],
  run: async (b, c) => {
    const host = str(b.get('TargetName') ?? '');
    const known: Record<string, string> = { 'example.com': '23.192.228.80', 'google.com': '142.250.187.206', 'github.com': '140.82.121.3', 'microsoft.com': '20.76.201.171', localhost: '::1' };
    const ip = known[host.toLowerCase()] ?? (/^\d+\.\d+\.\d+\.\d+$/.test(host) ? host : null);
    if (!ip) {
      c.error(new PsError(`Testing connection to computer '${host}' failed: No such host is known.`, 'ResourceUnavailable', host, 'PingException', 'TestConnectionException,Microsoft.PowerShell.Commands.TestConnectionCommand'));
      return [];
    }
    const n = b.has('Count') ? toNum(b.get('Count')) : 4;
    if (b.sw('Quiet')) return [true];
    const out: unknown[] = [];
    if (c.sh.ps === '7') {
      let text = `\n   Destination: ${host}\n\nPing Source           Address                   Latency BufferSize Status\n                                                    (ms)        (B)\n---- ------           -------                   ------- ---------- ------\n`;
      c.sh.write(text);
      for (let i = 1; i <= n; i++) {
        if (i > 1) await c.sh.sleep(1000);
        c.sh.write(`${String(i).padStart(4)} ${c.sh.opt.host.padEnd(16)} ${ip.padEnd(25)} ${String(11 + Math.floor(Math.random() * 6)).padStart(7)} ${'32'.padStart(10)} Success\n`);
      }
      c.sh.write('\n');
      text = '';
      return out;
    }
    c.sh.write(`\nSource        Destination     IPV4Address      IPV6Address                              Bytes    Time(ms)\n------        -----------     -----------      -----------                              -----    --------\n`);
    for (let i = 1; i <= n; i++) {
      if (i > 1) await c.sh.sleep(1000);
      c.sh.write(`${c.sh.opt.host.padEnd(13)} ${host.padEnd(15)} ${ip.padEnd(16)} ${''.padEnd(40)} ${'32'.padEnd(8)} ${11 + Math.floor(Math.random() * 6)}\n`);
    }
    c.sh.write('\n');
    return out;
  },
});
const VERBS: [string, string, string][] = [['Add', 'a', 'Common'], ['Clear', 'cl', 'Common'], ['Copy', 'cp', 'Common'], ['Get', 'g', 'Common'], ['Move', 'm', 'Common'], ['New', 'n', 'Common'], ['Remove', 'r', 'Common'], ['Rename', 'rn', 'Common'], ['Select', 'sc', 'Common'], ['Set', 's', 'Common'], ['Write', 'w', 'Communications'], ['Read', 'rd', 'Communications'], ['Start', 'sa', 'Lifecycle'], ['Stop', 'sp', 'Lifecycle'], ['Test', 't', 'Diagnostic'], ['Measure', 'ms', 'Diagnostic'], ['Out', 'o', 'Data'], ['Sort', 'so', 'Data'], ['Format', 'f', 'Common'], ['Invoke', 'i', 'Lifecycle']];
def({
  name: 'Get-Verb',
  module: UTIL,
  synopsis: 'Gets approved PowerShell verbs.',
  params: [{ name: 'Verb', pos: 0 }],
  run: (b) => {
    const re = b.has('Verb') ? wild(str(b.get('Verb'))) : null;
    return VERBS.filter(([v]) => !re || re.test(v)).sort((x, y) => x[0].localeCompare(y[0])).map(([Verb, AliasPrefix, Group]) => new PSObj('System.Management.Automation.VerbInfo', { Verb, AliasPrefix, Group, __table: true }));
  },
});
