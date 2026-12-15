// PowerShell values: objects, files, processes, and the default formatting
// (Out-Default) that turns them into the text a real console shows.
import type { VNode } from '../shell/vfs';
import type { Stmt } from './parse';

export type PsFlavor = '7' | '5';

/** A generic object with ordered properties ([pscustomobject]). */
export class PSObj {
  props = new Map<string, unknown>();
  constructor(
    public typeName = 'System.Management.Automation.PSCustomObject',
    init?: Record<string, unknown>,
  ) {
    if (init) for (const [k, v] of Object.entries(init)) this.props.set(k, v);
  }
  /** properties that the default view does not show (a .NET object has more than its table columns) */
  hidden?: Map<string, unknown>;
  get(name: string): unknown {
    for (const [k, v] of this.props) if (k.toLowerCase() === name.toLowerCase()) return v;
    if (this.hidden) for (const [k, v] of this.hidden) if (k.toLowerCase() === name.toLowerCase()) return v;
    return undefined;
  }
  has(name: string) {
    for (const k of this.props.keys()) if (k.toLowerCase() === name.toLowerCase()) return true;
    if (this.hidden) for (const k of this.hidden.keys()) if (k.toLowerCase() === name.toLowerCase()) return true;
    return false;
  }
  set(name: string, v: unknown) {
    for (const k of this.props.keys())
      if (k.toLowerCase() === name.toLowerCase()) {
        this.props.set(k, v);
        return;
      }
    this.props.set(name, v);
  }
}

export class Hashtable {
  map = new Map<string, unknown>();
  keyOf(k: string) {
    for (const kk of this.map.keys()) if (kk.toLowerCase() === k.toLowerCase()) return kk;
    return k;
  }
  get(k: string) {
    return this.map.get(this.keyOf(k));
  }
  set(k: string, v: unknown) {
    this.map.set(this.keyOf(k), v);
  }
}

export class ScriptBlock {
  constructor(
    public body: Stmt[],
    public src: string,
    public params: string[] = [],
  ) {}
  toString() {
    return this.src;
  }
}

/** File or directory, like System.IO.FileInfo / DirectoryInfo */
export class FileItem {
  constructor(
    public node: VNode,
    /** internal path (/Users/kaan/a.txt) */
    public path: string,
    public win: string,
    public readOnlyFolder = false,
    public hidden = false,
  ) {}
  get isDir() {
    return this.node.type === 'dir';
  }
  get typeName() {
    return this.isDir ? 'System.IO.DirectoryInfo' : 'System.IO.FileInfo';
  }
  get Name() {
    return this.node.name;
  }
  get FullName() {
    return this.win;
  }
  get Length() {
    return this.isDir ? undefined : new TextEncoder().encode(this.node.content ?? '').length;
  }
  get Extension() {
    const i = this.node.name.lastIndexOf('.');
    return i > 0 ? this.node.name.slice(i) : '';
  }
  get BaseName() {
    return this.isDir ? this.node.name : this.node.name.slice(0, this.node.name.length - this.Extension.length);
  }
  get LastWriteTime() {
    return new Date(this.node.mtime);
  }
  get CreationTime() {
    return new Date(this.node.mtime);
  }
  get PSIsContainer() {
    return this.isDir;
  }
  get DirectoryName() {
    return this.win.slice(0, this.win.lastIndexOf('\\')) || 'C:\\';
  }
  get Attributes() {
    const a: string[] = [];
    if (this.readOnlyFolder) a.push('ReadOnly');
    if (this.hidden) a.push('Hidden');
    a.push(this.isDir ? 'Directory' : 'Archive');
    return a.join(', ');
  }
  mode(flavor: PsFlavor) {
    const d = this.isDir ? 'd' : '-';
    const a = this.isDir ? '-' : 'a';
    const r = this.readOnlyFolder ? 'r' : '-';
    const h = this.hidden ? 'h' : '-';
    return flavor === '7' ? `${d}${a}${r}${h}-` : `${d}${a}${r}${h}--`;
  }
  static PROPS = ['Name', 'FullName', 'Length', 'Extension', 'BaseName', 'LastWriteTime', 'CreationTime', 'PSIsContainer', 'DirectoryName', 'Attributes', 'Mode'];
}

export class ProcessItem {
  typeName = 'System.Diagnostics.Process';
  constructor(
    public Id: number,
    public ProcessName: string,
    public CPU: number,
    public WS: number,
    public PM: number,
    public NPM: number,
    public SI = 1,
  ) {}
  get Name() {
    return this.ProcessName;
  }
  static PROPS = ['Name', 'Id', 'ProcessName', 'CPU', 'WS', 'PM', 'NPM', 'SI'];
}

/** a .NET enum value: shown by name, compared and sorted by number, written to JSON as a number */
export class EnumVal {
  constructor(
    public type: string,
    public value: number,
  ) {}
  get name(): string {
    return enumName(this.type, this.value);
  }
}
/** names of the enums the simulator has (values from .NET) */
export const ENUMS: Record<string, [number, string][]> = {
  'System.ServiceProcess.ServiceControllerStatus': [[1, 'Stopped'], [2, 'StartPending'], [3, 'StopPending'], [4, 'Running'], [5, 'ContinuePending'], [6, 'PausePending'], [7, 'Paused']],
  'System.ServiceProcess.ServiceStartMode': [[0, 'Boot'], [1, 'System'], [2, 'Automatic'], [3, 'Manual'], [4, 'Disabled']],
  'Microsoft.PowerShell.Commands.ServiceStartupType': [[-1, 'InvalidValue'], [2, 'Automatic'], [3, 'Manual'], [4, 'Disabled'], [10, 'AutomaticDelayedStart']],
  // [Flags]: a value that has a bit with no name prints as a number
  'System.ServiceProcess.ServiceType': [[1, 'KernelDriver'], [2, 'FileSystemDriver'], [4, 'Adapter'], [8, 'RecognizerDriver'], [16, 'Win32OwnProcess'], [32, 'Win32ShareProcess'], [256, 'InteractiveProcess']],
  'System.DayOfWeek': [[0, 'Sunday'], [1, 'Monday'], [2, 'Tuesday'], [3, 'Wednesday'], [4, 'Thursday'], [5, 'Friday'], [6, 'Saturday']],
};
const FLAGS = new Set(['System.ServiceProcess.ServiceType']);
export function enumName(type: string, v: number): string {
  const names = ENUMS[type] ?? [];
  const hit = names.find(([n]) => n === v);
  if (hit) return hit[1];
  if (FLAGS.has(type)) {
    const parts = names.filter(([n]) => n && (v & n) === n);
    if (parts.reduce((a, [n]) => a | n, 0) === v) return parts.map(([, x]) => x).join(', ');
  }
  return String(v);
}
/** the number of an enum name (case-insensitive), as PowerShell converts a string to an enum */
export function enumValue(type: string, name: string): number | undefined {
  const parts = name.split(',').map((x) => x.trim().toLowerCase());
  let v = 0;
  for (const p of parts) {
    const hit = (ENUMS[type] ?? []).find(([, x]) => x.toLowerCase() === p);
    if (!hit) return /^-?\d+$/.test(p) ? Number(p) : undefined;
    v |= hit[0];
  }
  return v;
}

/** an array with a .NET element type (ServiceController[]); a plain array is System.Object[] */
export function typedArray<T>(items: T[], type: string): T[] {
  Object.defineProperty(items, 'psType', { value: type, enumerable: false });
  return items;
}

// ------------------------------------------------------------ services
/** one row of src/pwsh/services.ts */
export type SvcRow = [string, string, number, number, number, number, number, number, string, string, string | null, string | null, string | null, string | null, number, string | null];
export const SERVICE_TYPE = 'System.ServiceProcess.ServiceController';
/** System.ServiceProcess.ServiceController, with the extra properties PowerShell 7 adds */
export class ServiceItem {
  typeName = SERVICE_TYPE;
  /** every service by lower-case name; set by the service cmdlets when they load the data */
  static rows = new Map<string, SvcRow>();
  /** services whose handle real Windows did not open (ServiceHandle is $null) */
  static noHandle = new Set<string>();
  constructor(
    public row: SvcRow,
    public flavor: PsFlavor,
    /** a service named by another service's dependency list keeps that spelling (NSI, RPCSS) */
    public shown = row[0],
    /** Get-Service output; PowerShell 7 adds UserName, Description and more only to these */
    public top = false,
  ) {}
  /** a service that is in a dependency list but not in the data is left out */
  private related(names: string): ServiceItem[] {
    const out: ServiceItem[] = [];
    for (const n of names.split(' ').filter(Boolean)) {
      const r = ServiceItem.rows.get(n.toLowerCase());
      if (r) out.push(new ServiceItem(r, this.flavor, n));
    }
    return typedArray(out, 'System.ServiceProcess.ServiceController[]');
  }
  get running() {
    return this.row[2] === 4;
  }
  get handle(): PSObj | null {
    if (ServiceItem.noHandle.has(this.row[0].toLowerCase())) return null;
    const h = new PSObj('Microsoft.Win32.SafeHandles.SafeServiceHandle', { IsInvalid: false, IsClosed: false });
    h.hidden = new Map([['__str', this.flavor === '7' ? 'Microsoft.Win32.SafeHandles.SafeServiceHandle' : 'SafeServiceHandle']]);
    return h;
  }
  get(name: string): unknown {
    const r = this.row;
    switch (name.toLowerCase()) {
      case 'name':
      case 'servicename':
        return this.shown;
      case 'displayname':
        return r[1];
      case 'status':
        return new EnumVal('System.ServiceProcess.ServiceControllerStatus', r[2]);
      case 'servicetype':
        return new EnumVal('System.ServiceProcess.ServiceType', r[3]);
      case 'starttype':
        return new EnumVal('System.ServiceProcess.ServiceStartMode', r[4]);
      case 'canstop':
        return !!r[5];
      case 'canshutdown':
        return !!r[6];
      case 'canpauseandcontinue':
        return !!r[7];
      case 'servicesdependedon':
      case 'requiredservices':
        return this.related(this.flavor === '5' ? r[10] ?? r[8] : r[8]);
      case 'dependentservices':
        return this.related(this.flavor === '5' ? r[11] ?? r[9] : r[9]);
      case 'machinename':
        return '.';
      case 'servicehandle':
        return this.handle;
      case 'site':
      case 'container':
        return null;
    }
    if (this.flavor === '7' && this.top) {
      switch (name.toLowerCase()) {
        case 'username':
          return r[12];
        case 'description':
          return r[13];
        case 'delayedautostart':
          return !!r[14];
        case 'binarypathname':
          return r[15];
        case 'startuptype':
          return new EnumVal('Microsoft.PowerShell.Commands.ServiceStartupType', r[14] ? 10 : r[4] < 2 ? -1 : r[4]);
      }
    }
    return undefined;
  }
  /** the order of Select-Object * and Format-List * (real output) */
  props(): string[] {
    return this.flavor === '7'
      ? [...(this.top ? ['UserName', 'Description', 'DelayedAutoStart', 'BinaryPathName', 'StartupType'] : []), 'Name', 'RequiredServices', 'CanPauseAndContinue', 'CanShutdown', 'CanStop', 'DisplayName', 'DependentServices', 'MachineName', 'ServiceName', 'ServicesDependedOn', 'StartType', 'ServiceHandle', 'Status', 'ServiceType', 'Site', 'Container']
      : ['Name', 'RequiredServices', 'CanPauseAndContinue', 'CanShutdown', 'CanStop', 'DisplayName', 'DependentServices', 'MachineName', 'ServiceName', 'ServicesDependedOn', 'ServiceHandle', 'Status', 'ServiceType', 'StartType', 'Site', 'Container'];
  }
  /** the order of ConvertTo-Json: .NET properties, then the added ones; a nested service has only the .NET ones */
  jsonProps(top: boolean): string[] {
    const base = this.flavor === '7'
      ? ['CanPauseAndContinue', 'CanShutdown', 'CanStop', 'DisplayName', 'DependentServices', 'MachineName', 'ServiceName', 'ServicesDependedOn', 'StartType', 'ServiceHandle', 'Status', 'ServiceType', 'Site', 'Container']
      : ['CanPauseAndContinue', 'CanShutdown', 'CanStop', 'DisplayName', 'DependentServices', 'MachineName', 'ServiceName', 'ServicesDependedOn', 'ServiceHandle', 'Status', 'ServiceType', 'StartType', 'Site', 'Container'];
    if (!top) return base;
    return this.flavor === '7' && this.top ? [...base, 'UserName', 'Description', 'DelayedAutoStart', 'BinaryPathName', 'StartupType', 'Name', 'RequiredServices'] : [...base, 'Name', 'RequiredServices'];
  }
  static LIST = ['Name', 'DisplayName', 'Status', 'DependentServices', 'ServicesDependedOn', 'CanPauseAndContinue', 'CanShutdown', 'CanStop', 'ServiceType'];
}

/** text produced by Format-Table / Format-List; written as-is */
export class FormatText {
  constructor(public text: string) {}
}

export function typeNameOf(v: unknown): string {
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'string') return 'System.String';
  if (typeof v === 'number') return Number.isInteger(v) && Math.abs(v) < 2 ** 31 ? 'System.Int32' : 'System.Double';
  if (typeof v === 'boolean') return 'System.Boolean';
  if (v instanceof Date) return 'System.DateTime';
  if (Array.isArray(v)) return (v as unknown as { psType?: string }).psType ?? 'System.Object[]';
  if (v instanceof EnumVal) return v.type;
  if (v instanceof Hashtable) return 'System.Collections.Hashtable';
  if (v instanceof ScriptBlock) return 'System.Management.Automation.ScriptBlock';
  if (v instanceof PSObj || v instanceof FileItem || v instanceof ProcessItem || v instanceof ServiceItem) return v.typeName;
  return 'System.Object';
}

/** property lookup on any value, case-insensitive */
export function getProp(v: unknown, name: string, flavor: PsFlavor = '7'): unknown {
  if (v === null || v === undefined) return undefined;
  const n = name.toLowerCase();
  if (v instanceof PSObj) return v.get(name);
  if (v instanceof Hashtable) {
    if (n === 'count') return v.map.size;
    if (n === 'keys') return [...v.map.keys()];
    if (n === 'values') return [...v.map.values()];
    return v.get(name);
  }
  if (v instanceof FileItem) {
    if (n === 'mode') return v.mode(flavor);
    if (n === 'directory' || n === 'parent') return v.DirectoryName;
    const p = FileItem.PROPS.find((x) => x.toLowerCase() === n);
    return p ? (v as any)[p] : undefined;
  }
  if (v instanceof ServiceItem) return v.get(name);
  if (v instanceof EnumVal) return n === 'value__' ? v.value : undefined;
  if (v instanceof ProcessItem) {
    const p = ProcessItem.PROPS.find((x) => x.toLowerCase() === n);
    return p ? (v as any)[p] : undefined;
  }
  if (typeof v === 'string') {
    if (n === 'length') return [...v].length;
    return undefined;
  }
  if (Array.isArray(v)) {
    if (n === 'count' || n === 'length') return v.length;
    // member enumeration: (ls).Name
    return v.map((x) => getProp(x, name, flavor)).filter((x) => x !== undefined);
  }
  if (v instanceof Date) {
    const map: Record<string, unknown> = {
      year: v.getFullYear(),
      month: v.getMonth() + 1,
      day: v.getDate(),
      hour: v.getHours(),
      minute: v.getMinutes(),
      second: v.getSeconds(),
      dayofweek: new EnumVal('System.DayOfWeek', v.getDay()),
      dayofyear: Math.floor((v.getTime() - new Date(v.getFullYear(), 0, 0).getTime()) / 864e5),
      date: new Date(v.getFullYear(), v.getMonth(), v.getDate()),
    };
    return map[n];
  }
  if (typeof v === 'number' || typeof v === 'boolean') return undefined;
  return undefined;
}

export function propNames(v: unknown): string[] {
  if (v instanceof PSObj) return [...v.props.keys()];
  if (v instanceof Hashtable) return ['Name', 'Value'];
  if (v instanceof FileItem) return v.isDir ? ['Name', 'FullName', 'Parent', 'Exists', 'Root', 'Extension', 'CreationTime', 'LastWriteTime', 'Attributes', 'Mode', 'BaseName'] : FileItem.PROPS;
  if (v instanceof ProcessItem) return ProcessItem.PROPS;
  if (v instanceof ServiceItem) return v.props();
  if (v instanceof Date) return ['DateTime', 'Date', 'Day', 'DayOfWeek', 'DayOfYear', 'Hour', 'Minute', 'Month', 'Second', 'Year'];
  if (typeof v === 'string') return ['Length'];
  return [];
}

// ------------------------------------------------------------ text conversion
export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const pad2 = (n: number) => String(n).padStart(2, '0');
function h12(d: Date) {
  const h = d.getHours() % 12 || 12;
  return { h, ap: d.getHours() < 12 ? 'AM' : 'PM' };
}
/** en-US short date and time: 12/9/2026 9:41 AM */
export function shortDate(d: Date) {
  return `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}`;
}
export function shortTime(d: Date) {
  const { h, ap } = h12(d);
  return `${h}:${pad2(d.getMinutes())} ${ap}`;
}
export function longDate(d: Date) {
  const { h, ap } = h12(d);
  return `${DAYS[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()} ${h}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())} ${ap}`;
}
/** [datetime] to string: 12/9/2026 9:41:12 AM */
export function dateString(d: Date) {
  const { h, ap } = h12(d);
  return `${shortDate(d)} ${h}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())} ${ap}`;
}

/** .NET custom date format (subset) */
export function netDate(d: Date, f: string): string {
  const std: Record<string, string> = { d: shortDate(d), D: `${DAYS[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`, t: shortTime(d), T: dateString(d).split(' ').slice(1).join(' '), g: `${shortDate(d)} ${shortTime(d)}`, G: dateString(d), F: longDate(d) };
  if (f in std) return std[f];
  return f.replace(/yyyy|yy|MMMM|MMM|MM|M|dddd|ddd|dd|d|HH|H|hh|h|mm|m|ss|s|tt|"[^"]*"|'[^']*'/g, (t) => {
    switch (t) {
      case 'yyyy': return String(d.getFullYear());
      case 'yy': return pad2(d.getFullYear() % 100);
      case 'MMMM': return MONTHS[d.getMonth()];
      case 'MMM': return MONTHS[d.getMonth()].slice(0, 3);
      case 'MM': return pad2(d.getMonth() + 1);
      case 'M': return String(d.getMonth() + 1);
      case 'dddd': return DAYS[d.getDay()];
      case 'ddd': return DAYS[d.getDay()].slice(0, 3);
      case 'dd': return pad2(d.getDate());
      case 'd': return String(d.getDate());
      case 'HH': return pad2(d.getHours());
      case 'H': return String(d.getHours());
      case 'hh': return pad2(h12(d).h);
      case 'h': return String(h12(d).h);
      case 'mm': return pad2(d.getMinutes());
      case 'm': return String(d.getMinutes());
      case 'ss': return pad2(d.getSeconds());
      case 's': return String(d.getSeconds());
      case 'tt': return h12(d).ap;
      default: return t.slice(1, -1);
    }
  });
}

export function numStr(n: number): string {
  if (Number.isInteger(n)) return String(n);
  // .NET prints up to 15 significant digits
  return String(Number(n.toPrecision(15)));
}

/** one item of a list in text ("$list", -join): a service in a list shows its name (real output) */
export function itemStr(v: unknown): string {
  return v instanceof ServiceItem ? v.shown : str(v);
}

/** how a value is shown as a string ("$x", Write-Host, -join) */
export function str(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'number') return numStr(v);
  if (typeof v === 'boolean') return v ? 'True' : 'False';
  if (v instanceof Date) return dateString(v);
  // a list in a string shows each service by name ("$((Get-Service Dhcp).ServicesDependedOn)" gives NSI Afd)
  if (Array.isArray(v)) return v.map(itemStr).join(' ');
  if (v instanceof FileItem) return v.win;
  if (v instanceof ProcessItem) return `System.Diagnostics.Process (${v.ProcessName})`;
  if (v instanceof EnumVal) return v.name;
  // "$(Get-Service Dhcp)" gives the type name (real output)
  if (v instanceof ServiceItem) return v.typeName;
  if (v instanceof Hashtable) return 'System.Collections.Hashtable';
  if (v instanceof ScriptBlock) return v.src;
  if (v instanceof PSObj) {
    if (v.typeName !== 'System.Management.Automation.PSCustomObject' && v.has('__str')) return String(v.get('__str'));
    return '@{' + [...v.props].filter(([k]) => !k.startsWith('__')).map(([k, x]) => `${k}=${str(x)}`).join('; ') + '}';
  }
  if (v instanceof FormatText) return v.text;
  return String(v);
}

// ------------------------------------------------------------ Out-Default
interface Col {
  h: string;
  get: (o: unknown) => string;
  right?: boolean;
  w?: number;
}

function table(rows: unknown[], cols: Col[], width: number, last = true): string {
  const cells = rows.map((r) => cols.map((c) => c.get(r)));
  const ws = cols.map((c, i) => c.w ?? Math.max(c.h.length, ...cells.map((r) => r[i].length)));
  // the last column takes the rest of the width
  const fmt = (vals: string[], header = false) =>
    vals
      .map((v, i) => {
        const w = ws[i];
        const isLast = i === vals.length - 1;
        if (isLast && last && !cols[i].right) return v.length > width ? v : v;
        if (v.length > w) v = v.slice(0, Math.max(0, w - 1)) + '…';
        return cols[i].right && !header ? v.padStart(w) : cols[i].right ? v.padStart(w) : v.padEnd(w);
      })
      .join(' ')
      .replace(/\s+$/, '');
  const out = [fmt(cols.map((c) => c.h), true), fmt(cols.map((c) => '-'.repeat(c.h.length)), true), ...cells.map((r) => fmt(r))];
  return out.join('\n') + '\n';
}

function listView(objs: unknown[], names: (o: unknown) => string[], flavor: PsFlavor, width = 120): string {
  // Windows PowerShell 5.1 writes one more empty line before a list
  let out = flavor === '5' ? '\n' : '';
  for (const o of objs) {
    const ns = names(o);
    const w = Math.max(...ns.map((n) => n.length));
    out += '\n' + ns.map((n) => listLine(n.padEnd(w) + ' : ', cellStr(getProp(o, n, flavor)), width)).join('\n') + '\n';
  }
  // 5.1 ends a list with two more empty lines (real output)
  return out + (flavor === '5' ? '\n\n\n' : '\n');
}

/** a long value goes on more lines under the value column. A line takes whole words while the words and
 * the space after each fit in (width - 1 - label) columns (checked against real output). */
function listLine(label: string, value: string, width: number): string {
  const room = width - 1 - label.length;
  if (value.length <= room || room < 10) return (label + value).replace(/\s+$/, '');
  const lines: string[] = [];
  let line = '';
  for (const word of value.split(' ')) {
    if (line && (line + word + ' ').length > room) {
      lines.push(line);
      line = '';
    }
    line += word + ' ';
  }
  lines.push(line);
  return lines.map((l, i) => ((i ? ' '.repeat(label.length) : label) + l).replace(/\s+$/, '')).join('\n');
}

function cellStr(v: unknown): string {
  if (v === null || v === undefined) return '';
  // a list of services shows their names: {RPCSS, http}
  if (Array.isArray(v)) return '{' + v.map((x) => (x instanceof ServiceItem ? x.shown : str(x))).join(', ') + '}';
  if (v instanceof FileItem) return v.Name;
  return str(v);
}

/** a stable shape key, so consecutive objects of one kind share one table */
function shapeOf(v: unknown): string {
  if (v instanceof FileItem) return 'file';
  if (v instanceof ProcessItem) return 'proc';
  if (v instanceof ServiceItem) return 'svc';
  if (v instanceof PSObj && v.typeName === MEMBER_TYPE) return 'member';
  // Out-Default keeps one table for objects with the same properties (Select-Object output of files and folders)
  if (v instanceof PSObj) return (v.typeName.startsWith('Selected.') ? 'selected' : v.typeName) + ':' + [...v.props.keys()].join(',');
  if (v instanceof Hashtable) return 'hash';
  if (v instanceof Date) return 'date';
  if (v instanceof FormatText) return 'fmt';
  return 'scalar';
}

export function formatAll(values: unknown[], flavor: PsFlavor, width: number): string {
  const flat: unknown[] = [];
  const add = (v: unknown) => {
    if (Array.isArray(v)) v.forEach(add);
    else if (v !== null && v !== undefined) flat.push(v);
  };
  values.forEach(add);
  let out = '';
  let i = 0;
  while (i < flat.length) {
    const shape = shapeOf(flat[i]);
    let j = i;
    while (j < flat.length && shapeOf(flat[j]) === shape) j++;
    out += formatGroup(flat.slice(i, j), shape, flavor, width);
    i = j;
  }
  return out;
}

function formatGroup(g: unknown[], shape: string, flavor: PsFlavor, width: number): string {
  // 5.1 ends a table with one more empty line (real output)
  const t5 = flavor === '5' ? '\n' : '';
  switch (shape) {
    case 'scalar':
      return g.map((v) => str(v) + '\n').join('');
    case 'fmt':
      return g.map((v) => (v as FormatText).text).join('');
    case 'date':
      return g.map((d) => `\n${longDate(d as Date)}\n\n`).join('');
    case 'file':
      return fileTable(g as FileItem[], flavor) + t5;
    case 'proc':
      return '\n' + procTable(g as ProcessItem[]) + '\n' + t5;
    case 'svc':
      return '\n' + serviceTable(g as ServiceItem[], flavor) + '\n' + t5;
    case 'member':
      return memberTable(g as PSObj[], flavor);
    case 'hash': {
      const rows: [string, unknown][] = [];
      for (const h of g as Hashtable[]) for (const kv of h.map) rows.push(kv);
      return '\n' + table(rows, [{ h: 'Name', w: 30, get: (r) => (r as [string, unknown])[0] }, { h: 'Value', get: (r) => cellStr((r as [string, unknown])[1]) }], width) + '\n' + t5;
    }
    default: {
      const o = g[0] as PSObj;
      if (o.has('__match')) return '\n' + g.map((x) => str(x) + '\n').join('') + '\n';
      const names = [...o.props.keys()].filter((k) => !k.startsWith('__'));
      if (o.has('__view') && o.get('__view') === 'list') return listView(g, (x) => [...(x as PSObj).props.keys()].filter((k) => !k.startsWith('__')), flavor);
      if (names.length > 4 && !o.has('__table')) return listView(g, () => names, flavor);
      const fixed = o.has('__widths') ? (o.get('__widths') as number[]) : [];
      const cols: Col[] = names.filter((n) => n !== '__widths').map((n, i) => ({ h: n, w: fixed[i], get: (r) => cellStr((r as PSObj).get(n)), right: rightAligned(o.get(n)) }));
      return '\n' + table(g, cols, width) + '\n' + t5;
    }
  }
}

export function fileTable(items: FileItem[], flavor: PsFlavor): string {
  let out = '';
  let dir: string | null = null;
  for (const it of items) {
    if (it.DirectoryName !== dir) {
      if (dir !== null) out += '\n';
      dir = it.DirectoryName;
      out += flavor === '7' ? `\n    Directory: ${dir}\n\n` : `\n\n    Directory: ${dir}\n\n\n`;
      out += 'Mode                 LastWriteTime         Length Name\n';
      out += '----                 -------------         ------ ----\n';
    }
    const d = it.LastWriteTime;
    // checked against real output: the date-time column ends under "LastWriteTime" (column 34)
    const when = `${shortDate(d)} ${shortTime(d).padStart(flavor === '7' ? 8 : 9)}`;
    const len = it.isDir ? '' : String(it.Length);
    const mode = it.mode(flavor);
    out += `${mode}${when.padStart(34 - mode.length)} ${len.padStart(14)} ${it.Name}\n`;
  }
  return out + '\n';
}

/** a column of numbers, enum values and $true/$false is right-aligned, chosen by the first row (real output) */
function rightAligned(v: unknown): boolean {
  return typeof v === 'number' || typeof v === 'boolean' || v instanceof EnumVal;
}

/** Get-Service: checked against real output. Columns of 8, 18 and 38; long text ends with … (7) or ... (5.1).
 * Format-Table -AutoSize makes each column as wide as its longest value. */
function serviceTable(svcs: ServiceItem[], flavor: PsFlavor, autoSize = false): string {
  const cut = (t: string, w: number) => (t.length <= w ? t : flavor === '7' ? t.slice(0, w - 1) + '…' : t.slice(0, w - 3) + '...');
  const rows = svcs.map((s) => [str(s.get('Status')), s.shown, s.row[1]]);
  const w = autoSize ? [0, 1].map((i) => Math.max(['Status', 'Name'][i].length, ...rows.map((r) => r[i].length))) : [8, 18];
  const line = (a: string, b: string, c: string) => `${a.padEnd(w[0])} ${b.padEnd(w[1])} ${c}`.replace(/\s+$/, '');
  let out = line('Status', 'Name', 'DisplayName') + '\n' + line('------', '----', '-----------') + '\n';
  for (const r of rows) out += line(r[0], autoSize ? r[1] : cut(r[1], 18), autoSize ? r[2] : cut(r[2], 38)) + '\n';
  return out;
}

export const MEMBER_TYPE = 'Microsoft.PowerShell.Commands.MemberDefinition';
/** Get-Member output: one table for each type; a definition is cut at 119 columns (real output) */
function memberTable(ms: PSObj[], flavor: PsFlavor): string {
  let out = '';
  let i = 0;
  while (i < ms.length) {
    const tn = str(ms[i].get('TypeName'));
    let j = i;
    while (j < ms.length && str(ms[j].get('TypeName')) === tn) j++;
    const g = ms.slice(i, j);
    i = j;
    const w = Math.max(4, ...g.map((m) => str(m.get('Name')).length));
    const tw = Math.max(10, ...g.map((m) => str(m.get('MemberType')).length));
    const room = 119 - w - tw - 2;
    const cut = (d: string) => (d.length <= room ? d : flavor === '7' ? d.slice(0, room - 1) + '…' : d.slice(0, room - 3) + '...');
    out += `${flavor === '5' ? '\n' : ''}\n   TypeName: ${tn}\n\n${'Name'.padEnd(w)} ${'MemberType'.padEnd(tw)} Definition\n${'----'.padEnd(w)} ${'----------'.padEnd(tw)} ----------\n`;
    out += g.map((m) => `${str(m.get('Name')).padEnd(w)} ${str(m.get('MemberType')).padEnd(tw)} ${cut(str(m.get('Definition')))}`).join('\n') + '\n\n' + (flavor === '5' ? '\n' : '');
  }
  return out;
}

function procTable(ps: ProcessItem[]): string {
  let out = ' NPM(K)    PM(M)      WS(M)     CPU(s)      Id  SI ProcessName\n';
  out += ' ------    -----      -----     ------      --  -- -----------\n';
  for (const p of ps) {
    out += `${String(p.NPM).padStart(7)} ${p.PM.toFixed(2).padStart(8)} ${p.WS.toFixed(2).padStart(10)} ${p.CPU.toFixed(2).padStart(10)} ${String(p.Id).padStart(7)} ${String(p.SI).padStart(3)} ${p.ProcessName}\n`;
  }
  return out;
}

/** Format-Table with chosen properties */
export function formatTable(objs: unknown[], props: string[] | null, flavor: PsFlavor, width: number, autoSize = false): string {
  if (!objs.length) return '';
  if (!props) {
    if (objs[0] instanceof FileItem) return fileTable(objs as FileItem[], flavor) + (flavor === '5' ? '\n' : '');
    if (objs[0] instanceof ServiceItem) return '\n' + serviceTable(objs as ServiceItem[], flavor, autoSize) + '\n' + (flavor === '5' ? '\n' : '');
    props = objs[0] instanceof ProcessItem ? ['Id', 'ProcessName', 'CPU'] : propNames(objs[0]).filter((k) => !k.startsWith('__'));
  }
  const cols: Col[] = props.map((n) => ({ h: n, get: (r) => cellStr(getProp(r, n, flavor)), right: rightAligned(getProp(objs[0], n, flavor)) }));
  return '\n' + table(objs, cols, width) + '\n' + (flavor === '5' ? '\n' : '');
}

export function formatList(objs: unknown[], props: string[] | null, flavor: PsFlavor): string {
  // Format-List * and wildcards take the object's own property names in order
  const expand = (o: unknown, ps: string[]) => ps.flatMap((p) => (/[*?]/.test(p) ? propNames(o).filter((n) => !n.startsWith('__') && new RegExp('^' + p.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', 'i').test(n)) : [p]));
  return listView(objs, (o) => (props ? expand(o, props) : null) ?? (o instanceof ServiceItem ? ServiceItem.LIST : o instanceof FileItem ? (o.isDir ? ['Name', 'CreationTime', 'LastWriteTime', 'LastAccessTime', 'Mode'] : ['Name', 'Length', 'CreationTime', 'LastWriteTime', 'LastAccessTime', 'Mode']) : propNames(o).filter((k) => !k.startsWith('__'))), flavor).replace(/^\n/, '\n') ;
}
