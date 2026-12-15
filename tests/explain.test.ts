import { it, expect } from 'vitest';
import { explainLine, tokens, DICT } from '../src/lessons/explain';

const kinds = (l: string) => explainLine(l).map((p) => `${p.text}:${p.kind}`).join(' ');

it('splits words, quotes and operators', () => {
  expect(tokens('grep "disk full" web.log|wc -l>n.txt')).toEqual(['grep', '"disk full"', 'web.log', '|', 'wc', '-l', '>', 'n.txt']);
  expect(tokens('ls yok 2>/dev/null && echo ok')).toEqual(['ls', 'yok', '2>', '/dev/null', '&&', 'echo', 'ok']);
  expect(tokens('cmd 2>&1 | less')).toEqual(['cmd', '2>&1', '|', 'less']);
});

it('names each part', () => {
  expect(kinds('ls -la ~/Documents')).toBe('ls:cmd -la:opt ~/Documents:arg');
  expect(kinds('cp *.log arsiv')).toBe('cp:cmd *.log:glob arsiv:arg');
  expect(kinds('grep -c ERROR web.log > n.txt')).toBe('grep:cmd -c:opt ERROR:arg web.log:arg >:redir n.txt:arg');
  expect(kinds('sudo apt install tree')).toBe('sudo:cmd apt:cmd install:arg tree:arg');
  expect(kinds('NAME=kaan echo $NAME')).toBe('NAME=kaan:var echo:cmd $NAME:var');
  expect(kinds('frob -x')).toBe('frob:unknown -x:opt');
});

it('explains grouped short options one by one', () => {
  const p = explainLine('ls -la')[1];
  expect(p.info.en).toContain('`-l`');
  expect(p.info.en).toContain('`-a`');
});

it('every dictionary text is short and has both languages', () => {
  for (const [n, c] of Object.entries(DICT)) {
    for (const x of [c.d, ...Object.values(c.o ?? {})]) {
      expect(x.tr && x.en, n).toBeTruthy();
      expect(x.en.split(' ').length, `${n}: ${x.en}`).toBeLessThanOrEqual(20);
    }
  }
});

import { explainPwsh, explainCmd, PS_ALIAS, PS_DICT, CMD_DICT } from '../src/lessons/explain';
const pk = (l: string) => explainPwsh(l).map((p) => `${p.text}:${p.kind}`).join(' ');
const ck = (l: string) => explainCmd(l).map((p) => `${p.text}:${p.kind}`).join(' ');

it('PowerShell: cmdlets, aliases, parameters, blocks', () => {
  expect(pk('Get-ChildItem -Recurse -Filter *.log')).toBe('Get-ChildItem:cmd -Recurse:opt -Filter:opt *.log:glob');
  expect(pk('ls | Where-Object { $_.Length -gt 100 } | Sort-Object Length -Descending')).toBe('ls:cmd |:op Where-Object:cmd { $_.Length -gt 100 }:arg |:op Sort-Object:cmd Length:arg -Descending:opt');
  expect(explainPwsh('dir')[0].info.en).toContain('alias of `Get-ChildItem`');
  expect(pk('(Select-String ERROR web.log).Count > n.txt')).toBe('(Select-String ERROR web.log).Count:arg >:redir n.txt:arg');
  expect(explainPwsh('Remove-Item x -rec')[2].info.en).toContain('subfolders');
  for (const a of Object.values(PS_ALIAS)) expect(PS_DICT[a], a).toBeTruthy();
});

it('cmd: commands, switches, variables', () => {
  expect(ck('dir /s /b *.txt > liste.txt')).toBe('dir:cmd /s:opt /b:opt *.txt:glob >:redir liste.txt:arg');
  expect(ck('find /c "ERROR" < web.log')).toBe('find:cmd /c:opt "ERROR":arg <:redir web.log:arg');
  expect(ck('cd %USERPROFILE% && cd..')).toBe('cd:cmd %USERPROFILE%:var &&:op cd:cmd ..:arg');
  expect(ck('cd..')).toBe('cd:cmd ..:arg');
  expect(explainCmd('rd /s /q eski')[1].info.en).toContain('contents');
  expect(Object.keys(CMD_DICT).length).toBeGreaterThan(40);
});

import { explainNu } from '../src/lessons/explain';
const nk = (l: string) => explainNu(l).map((p) => `${p.text}:${p.kind}`).join(' ');
it('Nushell: pipelines of tables, two-word commands, conditions, closures', () => {
  expect(nk('ls | where size > 1kb | sort-by size -r | first 3')).toBe('ls:cmd |:op where:cmd size:arg >:op 1kb:arg |:op sort-by:cmd size:arg -r:opt |:op first:cmd 3:arg');
  expect(nk('open web.log | lines | where $it =~ ERROR | length | save n.txt')).toBe('open:cmd web.log:arg |:op lines:cmd |:op where:cmd $it:var =~:op ERROR:arg |:op length:cmd |:op save:cmd n.txt:arg');
  expect(nk('"a,b" | split row ","')).toBe('"a,b":arg |:op split row:cmd ",":arg');
  expect(nk('ls | each { |f| $f.name | str upcase }')).toBe('ls:cmd |:op each:cmd { |f| $f.name | str upcase }:arg');
  expect(explainNu('ls | each { |f| $f.name }')[3].info.en).toContain('closure');
});

import { modulesFor, loadAllLessons } from '../src/lessons/curriculum';
import { fill } from '../src/lessons/engine';
// names the lessons define themselves (functions, aliases) or typos that the lessons type on purpose
const OWN = new Set(['selam', 'lss', 'LS', 'foo', 'sehir', 'dirh', 'ikile', 'l', 'kare', 'Get-Dat', 'dri', 'count)', 'tur', 'elma', 'Selam', 'Selam2', 'Topla', 'sayac', 'ana', 'iki', 'Documents']);
it('every command in the lessons has a text in the dictionary of its shell', async () => {
  await loadAllLessons();
  const miss = new Set<string>();
  for (const tr of ['linux', 'macos', 'windows', 'cmd', 'sh', 'fish', 'nu', 'wsl', 'gitbash', 'arch', 'fedora', 'freebsd', 'tcsh', 'openbsd', 'alpine']) {
    const f = tr === 'windows' ? explainPwsh : tr === 'cmd' ? explainCmd : tr === 'nu' ? explainNu : explainLine;
    for (const m of modulesFor(tr as any)) for (const l of m.lessons) for (const s of l.steps as any[]) {
      const cmds: string[] = s.kind === 'type' || s.kind === 'demo' ? [s.cmd] : s.kind === 'task' ? s.solution.split('\n') : [];
      for (const c of cmds) for (const p of f(fill(c, { user: 'kaan', host: 'h', home: '/home/kaan', os: 'linux' } as any))) if (p.kind === 'unknown' && !OWN.has(p.text)) miss.add(`${tr}: ${p.text}`);
    }
  }
  expect([...miss]).toEqual([]);
});
