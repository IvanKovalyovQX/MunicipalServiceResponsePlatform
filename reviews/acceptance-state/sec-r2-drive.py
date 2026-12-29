# python3 -I sec-r2-drive.py <label> <mode> <command> [args]
# Runs node tools/backup/bin.mjs in copy-sec with a cold tsx cache (own HOME and TMPDIR), samples
# descendants and TMPDIR, scans the output. Prints no secret and no personal value.
# mode (comma list): shim | ps | totp | shellonly | src | answer=<text> | hook=<what:n> | dir=<path>
import json, os, re, shutil, subprocess, sys, threading, time
from urllib.parse import urlsplit, unquote
S = '/private/tmp/claude-501/s/779546237886/scratchpad'
W, COPY = S + '/secw2', S + '/copy-sec'
HERE = os.path.dirname(os.path.abspath(__file__))
label, mode, *cmd = sys.argv[1:]
opts = dict((m.split('=', 1) + [''])[:2] for m in mode.split(',') if m)
os.makedirs(W + '/shim', mode=0o700, exist_ok=True)
for n in ('docker', 'git', 'esbuild'):
    shutil.copy(HERE + '/sec-r2-shim.py', W + '/shim/' + n)
    os.chmod(W + '/shim/' + n, 0o700)

def parse(path):
    out = {}
    for line in open(path):
        line = line.strip().removeprefix('export ')
        if '=' in line and not line.startswith('#'):
            k, v = line.split('=', 1)
            out[k] = v.strip('"\'')
    return out

# The full copy of .env is kept once; a shellonly run replaces .env and puts it back.
if not os.path.exists(W + '/env.full'):
    shutil.copy(COPY + '/.env', W + '/env.full')
envfile = parse(W + '/env.full')
keys = parse(S + '/st-sec/keys.sh')
secrets = set(keys.values())
for k, v in envfile.items():
    if re.search(r'(KEY|SECRET|PASSWORD|TOKEN)$', k) and len(v) >= 6:
        secrets.add(v)
    if '://' in v and urlsplit(v).password:
        p = urlsplit(v).password
        secrets |= {v, p, unquote(p)}

def q(sql):
    r = subprocess.run(['docker', 'exec', 'msrp-bktest-sec-pg', 'psql', '-U', 'bk_owner', '-d', 'src_identity', '-Atc', sql],
                       capture_output=True, text=True, check=True)
    return r.stdout.split()

markers = {}
for i, v in enumerate(q('select id from citizen where deleted_at is not null')):
    markers['deleted-id' + (str(i) if i else '')] = v
for i, v in enumerate(q('select id from citizen')):
    markers['citizen-id%d' % i] = v
emails = set(q('select email from citizen where email is not null'))
emails |= set(re.findall(r'[\w.-]+@example\.test', open(S + '/st-sec/people.md').read()))
for i, v in enumerate(sorted(emails)):
    markers['email%d' % i] = v
for i, s in enumerate(sorted(secrets)):
    markers['secret%d' % i] = s

tmp, home = W + '/tmp-' + label, W + '/home-' + label
for d in (tmp, home):
    shutil.rmtree(d, ignore_errors=True)
    os.makedirs(d)
real = {'docker': '/usr/local/bin/docker', 'git': '/usr/bin/git',
        'esbuild': COPY + '/node_modules/.pnpm/@esbuild+darwin-arm64@0.28.2/node_modules/@esbuild/darwin-arm64/bin/esbuild'}
json.dump({'real': real, 'secrets': sorted(secrets), 'markers': markers}, open(W + '/secrets.json', 'w'))
for f in ('shim.log', 'hook.log', 'hook.count'):
    if os.path.exists(W + '/' + f):
        os.remove(W + '/' + f)

env = {'PATH': os.path.dirname(shutil.which('node')) + ':/usr/local/bin:/usr/bin:/bin', 'HOME': home,
       'TMPDIR': tmp, 'LANG': 'en_US.UTF-8', 'BACKUP_KEY': keys['BACKUP_KEY']}
if 'shim' in opts:
    env['PATH'] = W + '/shim:' + env['PATH']
    env['ESBUILD_BINARY_PATH'] = W + '/shim/esbuild'
if 'totp' in opts:
    env['TOTP_ENCRYPTION_KEY'] = keys['TOTP_ENCRYPTION_KEY']
if 'shellonly' in opts:
    env.update({k: v for k, v in envfile.items() if k not in ('TOTP_ENCRYPTION_KEY', 'TOTP_KEY_ID') and v})
if 'src' in opts:
    env.update({k: v.replace('/dst_', '/src_') for k, v in envfile.items() if k.endswith('_DATABASE_URL')})
    env['MEDIA_BUCKET'], env['TILES_BUCKET'] = 'src-media', 'src-tiles'
if 'dir' in opts:
    env['BACKUP_DIR'] = opts['dir']
if 'hook' in opts:
    env['DOCKER_SEC_HOOK'] = opts['hook']

seen, files, file_hits, done = {}, set(), set(), threading.Event()

def sample(p):
    while not done.is_set():
        if 'ps' in opts:
            out = subprocess.run(['ps', '-axo', 'pid=,ppid=,comm='], capture_output=True, text=True).stdout
            rows = [l.split(None, 2) for l in out.split('\n') if l.strip()]
            kids = {p.pid}
            for _ in range(6):
                kids |= {int(r[0]) for r in rows if int(r[1]) in kids}
            for r in rows:
                pid = int(r[0])
                if pid == p.pid or pid not in kids:
                    continue
                e = subprocess.run(['ps', 'eww', '-o', 'command=', '-p', r[0]], capture_output=True, text=True).stdout
                argv = subprocess.run(['ps', '-ww', '-o', 'command=', '-p', r[0]], capture_output=True, text=True).stdout
                if not e:
                    continue
                v = seen.setdefault(os.path.basename(r[2]), {'pids': set(), 'env': set(), 'argv': set()})
                v['pids'].add(pid)
                v['env'] |= {m.group(1) for m in re.finditer(r'(?:^| )([A-Za-z_][A-Za-z0-9_]*)=(\S*)', e)
                             if any(s in m.group(2) for s in secrets)}
                v['argv'] |= {l for l, s in markers.items() if s in argv}
        for root, _, names in os.walk(tmp):
            for n in names:
                try:
                    data = open(os.path.join(root, n), 'rb').read()
                except OSError:
                    continue
                files.add(os.path.join(root, n))
                file_hits.update((l, n) for l, s in markers.items() if s.encode() in data)
        time.sleep(0.03)

try:
    if 'shellonly' in opts:
        with open(COPY + '/.env', 'w') as f:
            f.writelines(k + '=' + envfile[k] + '\n' for k in ('TOTP_ENCRYPTION_KEY', 'TOTP_KEY_ID'))
    p = subprocess.Popen(['node', '--max-semi-space-size=1', 'tools/backup/bin.mjs', *cmd], cwd=COPY, env=env,
                         stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    t = threading.Thread(target=sample, args=(p,))
    t.start()
    out, _ = p.communicate((opts.get('answer', 'no') + '\n').encode(), timeout=500)
finally:
    done.set()
    shutil.copy(W + '/env.full', COPY + '/.env')
t.join()
out = out.decode()
open(W + '/' + label + '.log', 'w').write(out)
print('=== ' + label)
print(out.rstrip())
print('exit', p.returncode, '| output markers:', sorted(l for l, s in markers.items() if s in out),
      '| TMPDIR files:', len(files), 'hits:', sorted(file_hits)[:8])
for k, v in seen.items():
    print('ps child', k, 'count', len(v['pids']), 'env-with-secret', sorted(v['env']), 'argv', sorted(v['argv']))
if os.path.exists(W + '/shim.log'):
    agg = {}
    for line in open(W + '/shim.log'):
        j = json.loads(line)
        a = agg.setdefault(j['tool'], {'calls': 0, 'env': set(), 'argv': set()})
        a['calls'] += 1
        a['env'] |= set(j['env'])
        a['argv'] |= set(j['argv'])
    for k, a in agg.items():
        print('shim', k, 'calls', a['calls'], 'env-with-secret', sorted(a['env']), 'argv', sorted(a['argv']))
if os.path.exists(W + '/hook.log'):
    print(open(W + '/hook.log').read().rstrip())
ids = subprocess.run(['docker', 'ps', '-a', '--filter', 'name=msrp-backup-check', '--format',
                      '{{.Names}} {{.Status}} {{.Label "msrp.backup.place"}}'], capture_output=True, text=True).stdout
import hashlib
place = hashlib.sha256(os.path.realpath(opts.get('dir') or envfile['BACKUP_DIR']).encode()).hexdigest()[:32]
print('check containers of this folder left:', sum(place in l for l in ids.split('\n')))
