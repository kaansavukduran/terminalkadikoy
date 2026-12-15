// Parity tests: the same command runs in real GNU bash + coreutils and in the simulator.
// Outputs must be identical. Runs only where a real bash exists (Linux CI).
import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { makeShell, run } from './helpers';

const FILES: Record<string, string> = {
  'a.txt': 'apple\nbanana\n',
  'b.txt': 'apple\ncherry\n',
  'lines.txt': 'alpha\nbeta\ngamma\nbeta\ndelta\nalpha\n',
  'nums.txt': '10\n9\n100\n1\n',
  'data.csv': 'ali,90,istanbul\nayse,85,izmir\nmehmet,70,ankara\n',
  'words.txt': 'one two three\nfour five six\n',
  'dir1/inner.txt': 'hello world\n',
  'dir1/sub/deep.txt': 'hello again\n',
};

const CASES: string[] = [
  // umask: the bits it removes from new files (666) and folders (777)
  'umask',
  'umask -S',
  'umask 077; umask; umask -S; touch u.txt; mkdir ud; ls -ld u.txt ud | cut -c1-10',
  'umask 022; touch v.txt; mkdir vd; ls -ld v.txt vd | cut -c1-10',
  'ls',
  'ls nope',
  'ls dir1',
  'ls -a dir1',
  'ls -R dir1',
  'ls *.txt',
  'cat a.txt',
  'cat nope',
  'cat dir1',
  'cat -n a.txt',
  'cat a.txt b.txt',
  'mkdir dir1',
  'mkdir x/y',
  'mkdir -p x/y && ls x',
  'mkdir',
  'touch zz/x',
  'touch new.txt && ls',
  'rm nope',
  'rm dir1',
  'rm -r dir1 && ls',
  'rm -f nope; echo $?',
  'rmdir dir1',
  'rmdir nope',
  'rmdir a.txt',
  'cp dir1 dir2',
  'cp nope z',
  'cp a.txt',
  'cp a.txt c.txt && cat c.txt',
  'cp -r dir1 dir2 && ls dir2',
  'mv nope z',
  'mv a.txt z.txt && ls',
  'mv a.txt dir1 && ls dir1',
  'head -n 2 lines.txt',
  'head -3 lines.txt',
  'tail -n 2 lines.txt',
  'tail -n +5 lines.txt',
  'head nope',
  'tail nope',
  'head -n 1 a.txt b.txt',
  'wc lines.txt',
  'wc -l lines.txt',
  'wc -w words.txt',
  'cat lines.txt | wc -l',
  'cat lines.txt | wc',
  'wc a.txt lines.txt',
  'wc nope',
  'grep beta lines.txt',
  'grep -n beta lines.txt',
  'grep -c alpha lines.txt',
  'grep -i BETA lines.txt',
  'grep -v alpha lines.txt',
  'grep zzz lines.txt; echo $?',
  'grep x nope',
  'grep hello dir1',
  'grep -r hello dir1 | sort',
  'grep -l apple a.txt b.txt lines.txt',
  'grep -w app a.txt; echo $?',
  'grep -E "al|ga" lines.txt',
  "grep 'a\\|e' a.txt",
  'sort lines.txt',
  'sort -r lines.txt',
  'sort nums.txt',
  'sort -n nums.txt',
  'sort -nr nums.txt',
  'sort -u lines.txt',
  'sort lines.txt | uniq',
  'sort lines.txt | uniq -c',
  'sort lines.txt | uniq -d',
  'sort -t, -k2 -n data.csv',
  'cut -d, -f2 data.csv',
  'cut -d, -f1,3 data.csv',
  'cut -c1-3 lines.txt',
  'cut -f1 data.csv',
  'tr a-z A-Z < a.txt',
  'echo hello world | tr -d o',
  'echo "aaa   bbb" | tr -s " "',
  "sed 's/a/X/' lines.txt",
  "sed 's/a/X/g' lines.txt",
  'sed -n 2p lines.txt',
  "sed '2d' lines.txt",
  "sed '/beta/d' lines.txt",
  "sed -n '/alpha/p' lines.txt",
  "sed 's/\\(a\\)l/[\\1]/' lines.txt",
  "awk '{print $2}' words.txt",
  "awk -F, '{print $1}' data.csv",
  "awk -F, '$2 > 80 {print $1}' data.csv",
  "awk '{print NR, $0}' a.txt",
  "awk '{print $NF}' words.txt",
  "find . -name '*.txt' | sort",
  'find dir1 -type d | sort',
  'find dir1 -type f | sort',
  "find . -maxdepth 1 -name '*.csv'",
  'find nope',
  'echo $((3+4*2))',
  'echo $((10/3)) $((10%3)) $((2**8))',
  'echo {1..5}',
  'echo a{b,c}d',
  'echo file{01..03}.txt',
  'x=5; echo "x is $x"',
  "x=5; echo 'single $x'",
  'echo "tab\\there"',
  'echo -n hi; echo',
  'echo -e "a\\nb"',
  'for i in 1 2 3; do echo item $i; done',
  'if [ -f a.txt ]; then echo yes; else echo no; fi',
  'if [ -d a.txt ]; then echo yes; else echo no; fi',
  '[ 3 -gt 2 ] && echo bigger',
  'test -z "" && echo empty',
  'echo $(echo hi there)',
  'n=$(wc -l < lines.txt); echo lines: $n',
  'i=0; while [ $i -lt 3 ]; do echo $i; i=$((i+1)); done',
  'greet() { echo "hi $1"; }; greet kaan',
  'echo hi > out.txt; cat out.txt; echo again >> out.txt; cat out.txt',
  'ls nope 2> err.txt; cat err.txt',
  'ls nope a.txt 2>&1',
  'cat < a.txt',
  'true && echo ok || echo fail',
  'false && echo ok || echo fail',
  'false; echo $?',
  'seq 3',
  'seq 2 2 8',
  'seq -s , 1 5',
  'basename /a/b/c.txt .txt',
  'dirname /a/b/c',
  'diff a.txt b.txt; echo $?',
  'diff a.txt a.txt; echo $?',
  'chmod 755 a.txt && ls -l a.txt | cut -c1-10',
  'chmod 664 a.txt && chmod u+x,g-r a.txt && ls -l a.txt | cut -c1-10',
  'chmod 600 a.txt && ls -l a.txt | cut -c1-10',
  'printf "%s-%d\\n" a 5',
  'printf "%5s|%-5s|\\n" ab cd',
  'printf "%.2f\\n" 3.14159',
  'echo one two | xargs -n 1 echo got',
  // v1.42: redirections after compound commands
  'for f in a b; do echo $f; done > out.txt; cat out.txt',
  '{ echo a; ls nope; } 2>&1 | sort',
  '{ false; } 2>&1; echo $?',
  'if true; then echo y; fi > y.txt; cat y.txt',
  '( echo sub; echo err >&2 ) 2> e.txt > s.txt; cat s.txt e.txt',
  'while read l; do echo "<$l>"; done < a.txt',
  'case x in x) echo hit;; esac >> a.txt; cat a.txt',
  '{ echo one; echo two; } | wc -l',
  'cat a.txt | while read l; do echo "[$l]"; done',
  'printf "x y z\\nlast" | while read a b; do echo "$a/$b"; done',
  'printf "1\\n2\\n3\\n" | while read n; do echo $((n * 2)); done | tail -1',
  'while read name score city; do echo "$name $city"; done < data.csv',
  'cat <<< "merhaba dünya"',
  'x=elma; wc -c <<< $x',
  'read a b <<< "bir iki üç"; echo "$b"',
  'tr a-z A-Z <<< hello | rev',
  'read first < lines.txt; echo $first',
  // v1.40: xargs options (the forms that real users type)
  'echo a b c | xargs -n1 echo',
  'echo a b c d e | xargs -n2',
  'echo a b c | xargs --max-args=2 echo x',
  'printf "a.txt\\nb.txt\\n" | xargs -I{} echo file: {}',
  'printf "a.txt\\nb.txt\\n" | xargs -I % cp % %.bak && ls',
  'printf "  lead\\n\\nx y\\n" | xargs -I{} echo "[{}]"',
  'printf "a\\0b c\\0" | xargs -0 -n1 echo',
  'printf "a b\\nc\\n" | xargs -d "\\n" -n1 echo',
  'printf "1 2\\n3\\n4 5 6\\n" | xargs -L 1 echo L',
  'printf "1 2\\n3\\n4 5 6\\n" | xargs -L2 echo L',
  'echo "\'a b\' \\"c d\\" e\\\\ f" | xargs -n1 echo',
  'echo "it\'s" | xargs echo 2>&1; echo $?',
  'printf "" | xargs echo empty; echo $?',
  'printf "" | xargs -r echo empty; echo $?',
  'printf "" | xargs -I{} echo empty {}; echo $?',
  'echo a b | xargs -t echo 2>&1',
  'echo a stop b | xargs -E stop echo',
  'echo x | xargs -z 2>&1; echo $?',
  'echo x | xargs -n 2>&1; echo $?',
  'echo x | xargs -n 0 echo 2>&1; echo $?',
  'echo x | xargs -n x echo 2>&1; echo $?',
  'echo x | xargs --bogus 2>&1; echo $?',
  'echo x | xargs --max-args 2>&1; echo $?',
  'echo x | xargs nosuchprog 2>&1; echo $?',
  'echo x | xargs cd 2>&1; echo $?',
  'echo a.txt nope | xargs cat 2>&1; echo $?',
  'echo a.txt | xargs -n1 wc -l',
  'ls *.txt | xargs grep -l apple',
  'rev a.txt',
  'tee t.txt < a.txt; cat t.txt',
  'tr',
  'cut a.txt',
  'echo "  lead"',
  "echo 'a  b'   c",
  'echo *.csv',
  'echo nomatch*',
  'v="a b"; for w in $v; do echo [$w]; done',
  'v="a b"; for w in "$v"; do echo [$w]; done',
  'echo ${HOME:-x} | grep -c /',
  'unset Q; echo ${Q:-default}',
  'w=hello; echo ${#w}',
  'cd dir1 && pwd | grep -o "dir1"',
  'cd dir1/sub && cd .. && basename $(pwd)',
];

const realBash = existsSync('/bin/bash') && process.platform === 'linux';

function prepareReal(): string {
  const dir = mkdtempSync(join(tmpdir(), 'tk-'));
  for (const [p, c] of Object.entries(FILES)) {
    const full = join(dir, p);
    mkdirSync(join(full, '..'), { recursive: true });
    writeFileSync(full, c);
  }
  return dir;
}

function runReal(cmd: string): { out: string; code: number } {
  const dir = prepareReal();
  try {
    const out = execFileSync('/bin/bash', ['--norc', '--noprofile', '-c', 'umask 002; ' + cmd + ' 2>&1'], {
      cwd: dir,
      env: { PATH: '/usr/bin:/bin', HOME: dir, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' },
      encoding: 'utf8',
    });
    return { out, code: 0 };
  } catch (e: any) {
    return { out: String(e.stdout ?? ''), code: e.status ?? 1 };
  }
}

async function runSim(cmd: string): Promise<{ out: string; code: number }> {
  const sh = makeShell('linux');
  sh.aliases.clear(); // non-interactive bash has no aliases
  const home = sh.opt.home;
  for (const [p, c] of Object.entries(FILES)) {
    const full = `${home}/${p}`;
    sh.fs.mkdir(full.slice(0, full.lastIndexOf('/')), true);
    sh.fs.writeFile(full, c);
  }
  // remove the default home folders so the listing matches the real temp dir
  for (const d of ['Desktop', 'Documents', 'Downloads', 'Music', 'Pictures', 'Public', 'Templates', 'Videos']) sh.fs.remove(`${home}/${d}`, true);
  for (const d of ['.bashrc', '.profile', '.bash_logout']) sh.fs.remove(`${home}/${d}`);
  let buf = '';
  const r = await run(sh, `{ ${cmd}; } 2>&1`).catch((e) => ({ out: 'THROWN ' + e.message, err: '', code: 99 }));
  buf = r.out + r.err;
  return { out: buf, code: r.code };
}

describe.skipIf(!realBash)('parity with GNU bash + coreutils', () => {
  for (const c of CASES) {
    it(c, async () => {
      const real = runReal(c);
      const sim = await runSim(c);
      expect(sim.out).toBe(real.out);
    });
  }
});
