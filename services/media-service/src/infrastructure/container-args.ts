import type { MediaKind } from '@msrp/contracts';

export const JOB_LABEL = 'msrp.media.job';

export interface ContainerPlan {
  readonly name: string;
  /** Tells the containers of this instance from those of another one. */
  readonly instance: string;
  readonly image: string;
  readonly kind: MediaKind;
  /** Holds `in` and `out` of one job and nothing else. */
  readonly folder: string;
  /** The container ends by itself after this time, also when nobody is left to stop it. */
  readonly seconds: number;
  readonly hostCpus: number;
  /** Owner of the job folder. Root is replaced. */
  readonly userId: number;
}

const LIMITS = {
  PHOTO: { memory: '1g', cpus: 2, temporary: '64m' },
  VIDEO: { memory: '2g', cpus: 4, temporary: '64m' },
} as const;
const NOBODY = 65_534;

/** A crafted file may take over a decoder, so the decoder has nothing worth taking (spec 5.8). */
export function containerArgs(plan: ContainerPlan): string[] {
  const { memory, cpus, temporary } = LIMITS[plan.kind];
  const user = plan.userId || NOBODY;
  const mount = (name: string, mode = '') =>
    `type=bind,src=${plan.folder}/${name},dst=/${name}${mode}`;
  return [
    ...['run', '--detach', '--rm', '--pull', 'never'],
    ...['--name', plan.name, '--label', `${JOB_LABEL}=${plan.instance}`],
    ...['--network', 'none', '--read-only', '--cap-drop', 'ALL'],
    ...['--security-opt', 'no-new-privileges', '--user', `${user}:${user}`],
    ...['--memory', memory, '--memory-swap', memory],
    ...['--cpus', String(Math.min(cpus, plan.hostCpus)), '--pids-limit', '256'],
    // No single file of the result can fill the disk.
    ...['--ulimit', 'core=0', '--ulimit', 'fsize=1073741824'],
    ...['--tmpfs', `/tmp:rw,noexec,nosuid,nodev,size=${temporary}`],
    ...['--mount', mount('in', ',readonly'), '--mount', mount('out')],
    ...[plan.image, 'sleep', String(plan.seconds)],
  ];
}
