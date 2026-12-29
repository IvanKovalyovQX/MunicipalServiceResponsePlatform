#!/usr/bin/python3 -I
# Stands in for docker, git and esbuild (drive.py copies it to the scratchpad under those names).
# Logs which variables hold a secret (names only), then runs the real program.
# DOCKER_SEC_HOOK steers it: the DOCKER_ prefix reaches docker children.
import json, os, signal, subprocess, sys, time
W = '/private/tmp/claude-501/s/779546237886/scratchpad/secw2'
name = os.path.basename(sys.argv[0])
cfg = json.load(open(W + '/secrets.json'))
real = cfg['real'][name]
args = sys.argv[1:]
env_hits = sorted({k for k, v in os.environ.items() for s in cfg['secrets'] if s in v})
argv_hits = sorted({l for l, s in cfg['markers'].items() if any(s in a for a in args)})
with open(W + '/shim.log', 'a') as f:
    f.write(json.dumps({'tool': name, 'args': args[:6], 'env': env_hits, 'argv': argv_hits}) + '\n')

hook = os.environ.get('DOCKER_SEC_HOOK', '') if name == 'docker' else ''
check = next((a for a in args if a.startswith('msrp-backup-check')), None)
if hook and check and 'psql' in args:
    flag = W + '/hook.count'
    n = int(open(flag).read()) + 1 if os.path.exists(flag) else 1
    open(flag, 'w').write(str(n))
    ins = subprocess.run([real, 'inspect', check], capture_output=True, text=True)
    logs = subprocess.run([real, 'logs', check], capture_output=True, text=True)
    text = ins.stdout + logs.stdout + logs.stderr
    j = json.loads(ins.stdout)[0] if ins.returncode == 0 else {}
    host = j.get('HostConfig', {})
    with open(W + '/hook.log', 'a') as f:
        f.write(json.dumps({'n': n, 'inspectAndLogHits': sorted({l for l, s in cfg['markers'].items() if s in text}),
                            'net': host.get('NetworkMode'), 'log': host.get('LogConfig', {}).get('Type'),
                            'binds': host.get('Binds'), 'tmpfs': list((host.get('Tmpfs') or {}).keys()),
                            'mounts': [m.get('Type') for m in j.get('Mounts', [])],
                            'logsExit': logs.returncode, 'logsErr': logs.stderr.strip()[:100]}) + '\n')
    what, which = hook.split(':')  # <fail|int|none>:<which list>
    if n == int(which):
        if what == 'fail':
            sys.stdin.read()
            sys.stderr.write('ERROR: injected ' + cfg['markers']['deleted-id'] + ' ' + cfg['markers']['email0'] + '\n')
            sys.exit(1)
        if what == 'int':
            os.kill(os.getppid(), signal.SIGINT)
            time.sleep(2)
os.execv(real, [real] + args)
