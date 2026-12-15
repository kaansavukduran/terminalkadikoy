// chown: expected texts copied from real GNU chown (coreutils 9.4, Ubuntu 24.04).
import { describe, it, expect } from 'vitest';
import { makeShell, run } from './helpers';

async function asRoot(line: string) {
  const sh = makeShell('linux');
  await run(sh, 'touch f; mkdir -p d/e; touch d/e/x');
  (sh as any).fs.asRoot = true;
  for (const p of ['f', 'd', 'd/e', 'd/e/x']) {
    const n = (sh as any).fs.lookup((sh as any).abs(p));
    n.owner = 'root';
    n.group = 'root';
  }
  return run(sh, line);
}

describe('chown like GNU chown', () => {
  it('rejects unknown users and groups', async () => {
    expect((await asRoot('chown bob f')).err).toBe("chown: invalid user: 'bob'\n");
    expect((await asRoot('chown root:nogrp f')).err).toBe("chown: invalid group: 'root:nogrp'\n");
  });
  it('reports missing operands', async () => {
    expect((await asRoot('chown')).err).toBe("chown: missing operand\nTry 'chown --help' for more information.\n");
    expect((await asRoot('chown root')).err).toBe("chown: missing operand after 'root'\nTry 'chown --help' for more information.\n");
    expect((await asRoot('chown -x root f')).err).toBe("chown: invalid option -- 'x'\nTry 'chown --help' for more information.\n");
  });
  it('prints what -v and -c do', async () => {
    expect((await asRoot('chown -v root f')).out).toBe("ownership of 'f' retained as root\n");
    expect((await asRoot('chown -v root:root f')).out).toBe("ownership of 'f' retained as root:root\n");
    expect((await asRoot('chown -c daemon f')).out).toBe("changed ownership of 'f' from root to daemon\n");
    expect((await asRoot('chown -R -v daemon:daemon d')).out).toBe(
      "changed ownership of 'd/e/x' from root:root to daemon:daemon\nchanged ownership of 'd/e' from root:root to daemon:daemon\nchanged ownership of 'd' from root:root to daemon:daemon\n",
    );
    expect((await asRoot('chown daemon f; chown :daemon f -v')).out).toBe("changed ownership of 'f' from daemon:root to :daemon\n");
    expect((await asRoot('chown daemon: f -v')).out).toBe("changed ownership of 'f' from root:root to daemon:daemon\n");
    expect((await asRoot('chown www-data:www-data f; ls -l f')).out).toMatch(/ www-data www-data /);
  });
  it('stops a normal user', async () => {
    const sh = makeShell('linux');
    await run(sh, 'touch f');
    const r = await run(sh, 'chown root f');
    expect(r.err).toBe("chown: changing ownership of 'f': Operation not permitted\n");
    expect(r.code).toBe(1);
    // the owner may give the file to one of the owner's groups
    expect((await run(sh, 'chown :sudo f; ls -l f')).out).toMatch(/ kaan sudo /);
    expect((await run(sh, 'chown root /etc/hostname')).err).toBe("chown: changing ownership of '/etc/hostname': Operation not permitted\n");
  });
});
