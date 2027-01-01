/* Makes the system. Imported only after `TMPDIR` is a folder of the system. */
import { randomBytes, randomInt } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PutBucketVersioningCommand } from '@aws-sdk/client-s3';
import { hostOfDocker } from 'backup/test/support/run.ts';
import { Scenario } from 'backup/test/support/scenario.ts';
import { freePort, IMPORT_PROCESS, portSetting, SERVICES } from 'backup/test/support/services.ts';
import type { SystemWorld } from 'backup/test/support/system.ts';
import type { Env } from 'backup/test/support/targets.ts';
import { databaseSettings } from 'perf-tests/speed/checks.ts';
import { makeCertificate, type Certificate } from './certificate.ts';
import { fill } from './data.ts';
import type { FrontSettings } from './front.ts';
import { keep } from './programs.ts';
import {
  buildSettings,
  finalSettings,
  PUBLIC_HOSTS,
  webSettings,
  type Google,
  type Web,
} from './settings.ts';
import { askWith } from './state.ts';
import {
  FOLDER,
  ID,
  privateFile,
  REPOSITORY,
  titleOf,
  url,
  writeNotes,
  writePrivate,
  type Notes,
} from './system.ts';
import { run } from './machine.ts';

const APPS = { citizen: 'citizen-web', portal: 'service-portal', admin: 'admin-panel' } as const;
const LETTERS = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';
/** Easy to type: no signs that look alike. About 115 random bits. */
export const newPassword = () =>
  Array.from({ length: 4 }, () =>
    Array.from({ length: 5 }, () => LETTERS[randomInt(LETTERS.length)]).join(''),
  ).join('-');

type Say = (text: string) => void;

export class Start {
  private world?: SystemWorld;
  private isStopped = false;
  private making: Promise<unknown> = Promise.resolve();

  constructor(private readonly say: Say) {}

  make(): Promise<Notes> {
    const making = this.build();
    this.making = making.catch(() => undefined);
    return making;
  }

  /** Ends what is under way, so that nothing new appears while the system is removed. */
  async stop(): Promise<void> {
    this.isStopped = true;
    await this.world?.close().catch(() => undefined);
    await this.making;
  }
  private step(text: string): void {
    if (this.isStopped) throw new Error('The start was stopped');
    this.say(text);
  }

  private async build(): Promise<Notes> {
    const web: Web = {
      ...{ citizen: await freePort(), portal: await freePort(), admin: await freePort() },
      ...{ storage: await freePort(), google: await freePort() },
    };
    const google: Google = { port: await freePort(), secret: randomBytes(24).toString('hex') };
    const early = [...Object.values(web), google.port];
    mkdirSync(join(FOLDER, 'certificate'), { mode: 0o700 });
    const certificate = makeCertificate(join(FOLDER, 'certificate'));
    writeNotes({ ports: early, certificate: certificate.name });

    this.step('Starting containers and services, and filling in the people');
    const password = newPassword();
    const scenario = await Scenario.build(
      {},
      {
        ...{ id: ID, isKept: true, isScannerNamed: true, database: await databaseSettings() },
        ...{ password, publicHosts: PUBLIC_HOSTS, title: titleOf('seeding') },
        ...{ settings: webSettings(web) },
      },
      (world) => {
        this.world = world;
        for (const port of early) world.ports.add(port);
        if (this.isStopped) throw new Error('The start was stopped');
      },
    );
    const { source, world } = scenario;
    writeNotes({ ports: [...world.ports], certificate: certificate.name });

    this.step('Importing the map of Kyiv and building the applications');
    const kyiv = join(REPOSITORY, 'tools/osm-import/cities/kyiv.json');
    const { id: cityId } = JSON.parse(readFileSync(kyiv, 'utf8')) as { id: string };
    // Nobody listens there: a missing map file cannot be downloaded.
    const nowhere = await freePort();
    world.ports.add(nowhere);
    const cli = 'tools/osm-import/src/cli.ts';
    await Promise.all([
      source.processes.command(cli, ['kyiv', '--publish'], '', {
        OVERPASS_URL: `http://127.0.0.1:${nowhere}/`,
      }),
      this.buildApps(buildSettings(web, cityId)),
    ]);

    this.step('Filling in the complaints');
    const { people, complaintId } = await fill(scenario, cityId, password);
    writePrivate(privateFile(), people);
    await source.processes.stopAll();
    await source.processes.assertOwnConnections();
    const { minio, mail } = world.parts;
    const uploads = source.env.MEDIA_UPLOAD_BUCKET ?? '';
    // From now on originals stay readable for `files`, although the product deletes them.
    const VersioningConfiguration = { Status: 'Enabled' as const };
    await minio.s3.send(
      new PutBucketVersioningCommand({ Bucket: uploads, VersioningConfiguration }),
    );

    this.step('Starting the system with the limits of a real one');
    await this.startPrograms(finalSettings(source.env, web, google), web, google, certificate);
    const { endpoint, accessKeyId, secretAccessKey } = minio;
    const notes: Notes = {
      ports: [...world.ports],
      certificate: certificate.name,
      system: {
        ...{ web, cityId, complaintId, mailbox: mail.httpPort },
        services: Object.fromEntries(
          SERVICES.map((name) => [name, Number(source.env[portSetting(name)])]),
        ),
        storage: { endpoint, accessKeyId, secretAccessKey, uploads },
      },
    };
    if (this.isStopped) throw new Error('The start was stopped');
    writeNotes(notes);
    return notes;
  }

  private async buildApps(settings: Env): Promise<void> {
    const program = join(REPOSITORY, 'tests/human/src/build-app.mjs');
    const env = { ...settings, PATH: process.env.PATH, HOME: join(FOLDER, 'home') };
    for (const [name, app] of Object.entries(APPS)) {
      const outDir = join(FOLDER, 'build', name);
      mkdirSync(outDir, { recursive: true });
      const args = [`--title=${titleOf('seeding')}`, program, app, outDir];
      // Without the caller's settings, and in a folder from where no `.env` is found.
      await run(process.execPath, args, 300_000, { cwd: outDir, env });
    }
  }

  private async startPrograms(env: Env, web: Web, google: Google, tls: Certificate) {
    const dockerHost = await hostOfDocker();
    const ports = this.world?.ports ?? new Set<number>();
    const ask = askWith(FOLDER);
    const is200 = (address: string) => async () => (await ask(address)).status === 200;
    const front: FrontSettings = {
      ports: web,
      builds: {
        citizen: join(FOLDER, 'build/citizen'),
        portal: join(FOLDER, 'build/portal'),
        admin: join(FOLDER, 'build/admin'),
      },
      gateway: `http://127.0.0.1:${env.API_GATEWAY_PORT}`,
      storage: env.S3_ENDPOINT ?? '',
      buckets: [env.MEDIA_BUCKET ?? '', env.MEDIA_UPLOAD_BUCKET ?? '', env.TILES_BUCKET ?? ''],
      google: `http://127.0.0.1:${google.port}`,
      ...{ cert: tls.cert, key: tls.key },
    };
    const frontFile = join(FOLDER, 'front.json');
    writePrivate(frontFile, JSON.stringify(front));
    const start = (it: Parameters<typeof keep>[0]) => {
      if (this.isStopped) throw new Error('The start was stopped');
      return keep(it, ports, dockerHost);
    };
    await start({
      ...{ name: 'google', folder: 'tools/google-double', file: 'src/main.ts' },
      env: {
        ...{ GOOGLE_ISSUER: env.GOOGLE_ISSUER, GOOGLE_CLIENT_ID: env.GOOGLE_CLIENT_ID },
        GOOGLE_CLIENT_SECRET: env.GOOGLE_CLIENT_SECRET,
        GOOGLE_CALLBACK_URL: env.GOOGLE_CALLBACK_URL,
        GOOGLE_DOUBLE_PORT: String(google.port),
      },
      isReady: is200(`http://127.0.0.1:${google.port}/.well-known/openid-configuration`),
    });
    await start({
      ...{ name: 'front', folder: 'tests/human', file: 'src/front-main.ts', args: [frontFile] },
      ...{ env: {}, isReady: is200(url(web.citizen, '/')) },
    });
    for (const name of SERVICES) {
      const folder = `services/${name === 'gateway' ? 'api-gateway' : `${name}-service`}`;
      await start({
        // The usual program of `identity` refuses every sign-in service but the real Google.
        ...{ name, folder, file: name === 'identity' ? 'src/main.dev.ts' : 'src/main.ts' },
        // It asks the Google stand-in over https.
        env: { ...env, ...(name === 'identity' && { NODE_EXTRA_CA_CERTS: tls.authority }) },
        isReady: is200(`http://127.0.0.1:${env[portSetting(name)]}/health/ready`),
      });
    }
    await start({
      ...{ name: 'geo-import', folder: 'services/geo-service', file: IMPORT_PROCESS },
      env: { ...env, MAP_UPDATE_DIR: join(FOLDER, 'map-updates') },
      // It has no address. The page of a map says whether it answers.
      isReady: () => Promise.resolve(true),
    });
  }
}
