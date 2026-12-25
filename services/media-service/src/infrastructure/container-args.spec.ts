import { expect, test } from 'vitest';
import { containerArgs, type ContainerPlan } from './container-args.ts';

const plan: ContainerPlan = {
  kind: 'VIDEO',
  ...{ name: 'job-1', instance: '3006', image: 'tools', folder: '/work/t1' },
  ...{ seconds: 90, hostCpus: 10, userId: 501 },
};

test('AC-35 D-04: exactly these arguments start a job', () => {
  expect(containerArgs(plan).join(' ')).toBe(
    'run --detach --rm --pull never --name job-1 --label msrp.media.job=3006 ' +
      '--network none --read-only --cap-drop ALL --security-opt no-new-privileges ' +
      '--user 501:501 --memory 2g --memory-swap 2g --cpus 4 --pids-limit 256 ' +
      '--ulimit core=0 --ulimit fsize=1073741824 ' +
      '--tmpfs /tmp:rw,noexec,nosuid,nodev,size=64m ' +
      '--mount type=bind,src=/work/t1/in,dst=/in,readonly ' +
      '--mount type=bind,src=/work/t1/out,dst=/out tools sleep 90',
  );
});

test('AC-35: a photo gets less, a small host is respected, and nothing runs as root', () => {
  const args = containerArgs({ ...plan, kind: 'PHOTO', hostCpus: 1, userId: 0 }).join(' ');
  expect(args).toContain('--memory 1g --memory-swap 1g --cpus 1 ');
  expect(args).toContain('--user 65534:65534 ');
});

test('AC-35: no value of the environment is handed over', () => {
  expect(containerArgs(plan).some((arg) => /^(-e|--env)/.test(arg))).toBe(false);
});
