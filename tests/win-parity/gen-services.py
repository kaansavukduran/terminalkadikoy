#!/usr/bin/env python3
"""Make src/pwsh/services.ts from real Windows output (tests/win-parity/golden.json).

Run: python3 tests/win-parity/gen-services.py
The cases that give the data are in cases.json ("Get-Service | ForEach-Object ..." and the driver list).
"""
import json
import os

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
g = json.load(open(os.path.join(ROOT, 'tests/win-parity/golden.json'), encoding='utf-8-sig'))


def out(shell, pred):
    for r in g['results']:
        if r['shell'] == shell and pred(r['cmd']):
            return r['out']
    raise SystemExit('missing case')


def svc_dump(shell):
    return json.loads(out(shell, lambda c: c.startswith('Get-Service | ForEach-Object { [pscustomobject]') and 'ConvertTo-Json -Depth 3 -Compress' in c))


s7 = svc_dump('7')
s5 = {x['n']: x for x in svc_dump('5')}
related = {}
for line in out('7', lambda c: c.startswith('Get-Service | ForEach-Object { $_.ServicesDependedOn')).replace('\r', '').split('\n'):
    if line:
        p = line.split('|')
        related[p[0].lower()] = p
drivers = {}
for shell in ('7', '5'):
    for line in out(shell, lambda c: c.startswith("'Afd'")).replace('\r', '').split('\n'):
        if line:
            n, req, dep, _ = line.split('|')
            drivers.setdefault(n.lower(), {})[shell] = (req, dep)
no_handle = [n for n in out('7', lambda c: c.startswith('Get-Service | Where-Object { $null -eq $_.ServiceHandle }')).replace('\r', '').split('\n') if n]

# third-party programs and server roles of the runner: a home Windows 11 PC does not have them
DROP = {x.lower() for x in '''Apache docker FabricHostSvc GoogleChromeElevationService MongoDB MozillaMaintenance nginx
postgresql-x64-17 RdAgent WindowsAzureGuestAgent SQLWriter VSInstallerElevationService VSStandardCollectorService150 MSMQ
W3SVC WAS AppHostSvc w3logsvc aspnet_state NetMsmqActivator NetPipeActivator NetTcpActivator KPSSVC UALSVC sacsvr sshd
hpatchmon hns nvagent vmcompute vmms'''.split()}
DROP_PREFIX = ('googleupdater',)
# a typical home PC (documentation-based): [running, start type] where the server runner differs
HOME = {'bthserv': (1, 3), 'CertPropSvc': (0, 3), 'ClipSVC': (0, 3), 'DiagTrack': (1, 2), 'DoSvc': (1, 2),
        'hidserv': (1, 3), 'lfsvc': (1, 3), 'MSDTC': (0, 3), 'Netman': (1, 3), 'NlaSvc': (1, 3), 'RasMan': (1, 2),
        'RemoteRegistry': (0, 4), 'SessionEnv': (0, 3), 'SSDPSRV': (1, 3), 'SysMain': (1, 2), 'TermService': (0, 3),
        'WinRM': (0, 3), 'WlanSvc': (1, 2), 'WSearch': (1, 2)}
HOME = {k.lower(): v for k, v in HOME.items()}

svc = [x for x in s7 if x['n'].lower() not in DROP and not x['n'].lower().startswith(DROP_PREFIX)]
names = {x['n'].lower() for x in svc}
used = set()
for x in svc:
    for lst in (x['req'], x['dep'], s5[x['n']]['req'], s5[x['n']]['dep']):
        used |= {n.lower() for n in lst}
drv = {k: v for k, v in drivers.items() if k in used and k not in names}
keep = names | set(drv)


def flt(lst):
    return ' '.join(n for n in lst if n.lower() in keep)


rows = []
for x in svc:
    y = s5[x['n']]
    s, st, cs, sd = x['s'], x['st'], x['cs'], x['sd']
    home = HOME.get(x['n'].lower())
    if home:
        hs = 4 if home[0] else 1
        if hs != s:
            cs, sd = hs == 4, False
        s, st = hs, home[1]
    r7, d7, r5, d5 = flt(x['req']), flt(x['dep']), flt(y['req']), flt(y['dep'])
    rows.append([x['n'], x['dn'], s, x['t'], st, int(cs), int(sd), int(x['pc']), r7, d7, None if r5 == r7 else r5,
                 None if d5 == d7 else d5, x['u'], x['d'], int(bool(x['da'])), x['b']])
for k in sorted(drv):
    p = related[k]
    (r7, d7), (r5, d5) = (flt(drv[k]['7'][i].split()) for i in (0, 1)), (flt(drv[k]['5'][i].split()) for i in (0, 1))
    rows.append([p[0], p[1], int(p[2]), int(p[3]), int(p[4]), int(p[5] == 'True'), int(p[6] == 'True'), 0, r7, d7,
                 None if r5 == r7 else r5, None if d5 == d7 else d5, None, None, 0, None])

text = '''// Made by tests/win-parity/gen-services.py from real Windows output (tests/win-parity/golden.json,
// Windows Server 2025 runner, build 26100). Do not edit by hand.
// Third-party programs and server roles of the runner are left out. Where a typical home PC differs,
// state and start type are those of a home PC (documentation-based).
// [name, display name, status, service type, start type, CanStop, CanShutdown, CanPauseAndContinue,
//  ServicesDependedOn, DependentServices, ServicesDependedOn in 5.1 (null: the same), DependentServices in 5.1,
//  UserName, Description, DelayedAutoStart, BinaryPathName]
import type { SvcRow } from './values';

export const SVC_ROWS: SvcRow[] = [
''' + '\n'.join('  ' + json.dumps(r, ensure_ascii=False) + ',' for r in rows) + '''
];
/** services whose ServiceHandle real Windows gave as $null */
export const NO_HANDLE: string[] = ''' + json.dumps([n for n in no_handle if n.lower() in keep]) + ''';
'''
open(os.path.join(ROOT, 'src/pwsh/services.ts'), 'w', encoding='utf-8').write(text)
print(f'{len(rows)} rows ({len(drv)} drivers), {len(text) // 1024} KB')
