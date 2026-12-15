// jq: the simulator against the real jq of Ubuntu 24.04 (package jq 1.7.1).
// Runs where /usr/bin/jq exists (CI installs jq). Each case runs in a new folder
// that holds the same small JSON files on both sides.
import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { makeShell, run } from './helpers';
import { install } from '../src/shell/commands/system';

const real = existsSync('/usr/bin/jq');

const FILES: Record<string, string> = {
  'u.json': '{"name":"Kaan","age":20,"tags":["a","b"],"city":{"name":"İstanbul","zip":"34710"},"ok":true,"none":null}\n',
  'list.json': '[{"id":1,"n":"elma","p":3.5},{"id":2,"n":"armut","p":2},{"id":3,"n":"kiraz","p":10}]\n',
  'bad.json': '{"a": 1,\n',
  'lines.txt': 'bir\niki\nüç\n',
};

const CASES = [
  'jq . u.json',
  'jq .name u.json',
  'jq -r .name u.json',
  'jq .city.name u.json',
  'jq ".tags[0]" u.json',
  'jq ".tags[]" u.json',
  'jq -c . u.json',
  'jq keys u.json',
  'jq length u.json',
  'jq ".[] | .n" list.json',
  'jq -r ".[].n" list.json',
  'jq "map(.p)" list.json',
  'jq "map(.p) | add" list.json',
  'jq ".[] | select(.p > 3)" list.json',
  'jq -c ".[] | {id, n}" list.json',
  'jq "sort_by(.p) | .[0].n" list.json',
  'jq "length" list.json',
  'jq ".[1:]" list.json',
  'jq "[.[] | .id] | max" list.json',
  'jq ".missing" u.json',
  'jq ".age + 1" u.json',
  'jq ".name + 1" u.json',
  'jq ".tags | join(\\",\\")" u.json',
  'jq "to_entries | map(.key)" u.json',
  'jq "del(.city)" u.json',
  'jq ".age |= . * 2 | .age" u.json',
  'jq "has(\\"ok\\")" u.json',
  'jq ".none // \\"yok\\"" u.json',
  'jq "[.[] | .n | ascii_upcase]" list.json',
  'jq "group_by(.p > 3) | map(length)" list.json',
  'jq -n "1 + 2"',
  'jq -n "[range(5)]" -c',
  'jq -n --arg x merhaba "\\$x"',
  'jq -n --argjson n 5 "\\$n * 2"',
  'jq -n "\\"a,b\\" | split(\\",\\")" -c',
  'jq -s "length" u.json list.json',
  'jq -S . u.json',
  'jq -a .city.name u.json',
  'jq --tab .tags u.json',
  'jq --indent 4 .tags u.json',
  'jq --indent 9 . u.json',
  'jq -R . lines.txt',
  'jq -Rs . lines.txt',
  'jq -j ".tags[]" u.json',
  'jq -e .none u.json',
  'jq -e .ok u.json',
  'jq . bad.json',
  'jq . nofile.json',
  'jq ".[" u.json',
  'jq "foo" u.json',
  'jq --bogus . u.json',
  'jq -n "1 + foo"',
  'jq -n ".a | bar(1)"',
  'jq -n "[1,2"',
  'jq -n "if . then 1 else 2 end"',
  'jq -c ".[] | .and" <<< \'[{"and":1}]\'',
  'jq -x . u.json',
  'jq --arg x',
  'echo \'{"a":[1,2,3]}\' | jq ".a | map(. * 10)" -c',
  'echo "1 2 3" | jq ". * 2"',
  'echo \'"x"\' | jq',
  'echo "{" | jq .',
  'jq --version',
  'jq -h',
  'jq "tostring" u.json -c',
  'jq ".tags | index(\\"b\\")" u.json',
  'jq "[paths] | length" u.json',
  'jq "reduce .[] as \\$x (0; . + \\$x.id)" list.json',
  'jq "if .age > 18 then \\"yetişkin\\" else \\"çocuk\\" end" u.json',
  'jq "[.[] | .p] | add / length" list.json',
  'jq "@csv" -r <<< \'[1,"a b",null]\'',
  'jq -r "@base64" <<< \'"merhaba"\'',
  'jq "error(\\"dur\\")" u.json',
  'jq ".[] | .id" -c list.json | wc -l',
  'jq -c ".[] as \\$x | [\\$x.id, \\$x.n]" list.json',
  'jq -c "[foreach .[] as \\$x (0; . + \\$x.id)]" list.json',
  'jq -c "[foreach .[] as \\$x (0; . + 1; [., \\$x.n])]" list.json',
  'jq -c "del(.[0], .[2])" list.json',
  'jq -c "del(.[] | select(.p < 3))" list.json',
  'jq -c "[paths(type == \\"string\\")]" u.json',
  'jq -c "path(.city.name)" u.json',
  'jq -c "getpath([\\"city\\",\\"zip\\"])" u.json',
  'jq -c "setpath([\\"a\\",\\"b\\"]; 1)" <<< "{}"',
  'jq -c "walk(if type == \\"number\\" then . + 1 else . end)" list.json',
  'jq -c "[tostream]" <<< \'{"a":[1,{"b":2}]}\'',
  'jq -c "[..] | length" u.json',
  'jq --indent 0 . list.json',
  'jq --indent -1 .tags u.json',
  'jq -c "reduce range(5) as \\$i ([]; . + [\\$i * \\$i])" -n',
  'jq ".[] | .n as \\$n | .p | \\"\\(\\$n): \\(.)\\"" -r list.json',
];

function runReal(c: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'jq-'));
  for (const [n, t] of Object.entries(FILES)) writeFileSync(join(dir, n), t);
  let out = '';
  try {
    out = execFileSync('/bin/bash', ['--norc', '-c', `{ ${c}; } 2>&1; echo "=$?"`], { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e: any) {
    out = String(e.stdout ?? '');
  }
  return out;
}

async function sim(c: string) {
  const sh = makeShell('linux');
  install({ sh } as any, 'jq', '/usr/bin');
  for (const [n, t] of Object.entries(FILES)) sh.fs.writeFile(`${sh.cwd}/${n}`, t);
  const r = await run(sh, `{ ${c}; } 2>&1; echo "=$?"`);
  return r.out + r.err;
}

describe.skipIf(!real)('jq parity with the real Ubuntu jq', () => {
  for (const c of CASES) {
    it(c, async () => {
      expect(await sim(c)).toBe(runReal(c));
    });
  }
});

describe('jq checks (always)', () => {
  it('is not there on Ubuntu until apt installs it', async () => {
    const sh = makeShell('linux');
    const r = await run(sh, 'jq --version');
    expect(r.code).toBe(127);
    expect(r.err).toContain('sudo apt install jq');
  });
  it('is part of macOS', async () => {
    const r = await run(makeShell('macos'), 'echo \'{"a":1}\' | jq .a');
    expect(r.out).toBe('1\n');
  });
  it('prints the filter result', async () => {
    expect(await sim('echo \'{"a":{"b":[1,2]}}\' | jq -c .a.b')).toBe('[1,2]\n=0\n');
  });
});
