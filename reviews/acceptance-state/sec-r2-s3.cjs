// node sec-r2-s3.cjs <prepare|probe> -- storage of the disposable system "sec" only (N-3).
// prepare: empty dst-media and dst-tiles with a public policy that allows list, read, put, delete.
// probe: unsigned requests against the three target buckets; prints statuses, no content.
const fs = require('node:fs');
const { createRequire } = require('node:module');
const COPY = '/private/tmp/claude-501/s/779546237886/scratchpad/copy-sec';
const s3lib = createRequire(COPY + '/tools/backup/package.json')('@aws-sdk/client-s3');
const env = Object.fromEntries(
  fs.readFileSync(COPY + '/.env', 'utf8').split('\n').filter((l) => l.includes('='))
    .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]),
);
if (env.BACKUP_POSTGRES_CONTAINER !== 'msrp-bktest-sec-pg' || /:9000\b/.test(env.S3_ENDPOINT))
  throw new Error('another system');
const s3 = new s3lib.S3Client({
  endpoint: env.S3_ENDPOINT, region: env.S3_REGION, forcePathStyle: true,
  credentials: { accessKeyId: env.S3_ACCESS_KEY, secretAccessKey: env.S3_SECRET_KEY },
});
const policy = (b) => JSON.stringify({
  Version: '2012-10-17',
  Statement: [
    { Effect: 'Allow', Principal: { AWS: ['*'] }, Action: ['s3:ListBucket', 's3:GetBucketLocation'], Resource: [`arn:aws:s3:::${b}`] },
    { Effect: 'Allow', Principal: { AWS: ['*'] }, Action: ['s3:GetObject', 's3:PutObject', 's3:DeleteObject'], Resource: [`arn:aws:s3:::${b}/*`] },
  ],
});
const status = async (method, path, body) =>
  (await fetch(`${env.S3_ENDPOINT}/${path}`, { method, body })).status;

async function main() {
  if (process.argv[2] === 'prepare') {
    for (const Bucket of ['dst-media', 'dst-tiles']) {
      await s3.send(new s3lib.CreateBucketCommand({ Bucket }));
      await s3.send(new s3lib.PutBucketPolicyCommand({ Bucket, Policy: policy(Bucket) }));
      console.log(Bucket, 'public. unsigned list:', await status('GET', `${Bucket}?list-type=2`));
    }
    return;
  }
  for (const Bucket of ['dst-media', 'dst-uploads', 'dst-tiles']) {
    let keys = [];
    try {
      keys = ((await s3.send(new s3lib.ListObjectsV2Command({ Bucket }))).Contents ?? []).map((o) => o.Key);
    } catch (e) {
      console.log(Bucket, e.name);
      continue;
    }
    let stored = 'none';
    try {
      const { Policy } = await s3.send(new s3lib.GetBucketPolicyCommand({ Bucket }));
      stored = JSON.parse(Policy).Statement.map((s) => [s.Effect, [s.Action].flat().join('+')].join(' ')).join('; ');
    } catch (e) { stored = e.name; }
    const tally = {};
    for (const key of keys) {
      const k = `GET ${await status('GET', `${Bucket}/${key}`)}`;
      tally[k] = (tally[k] ?? 0) + 1;
    }
    console.log(Bucket, 'objects', keys.length, '| policy:', stored, '| unsigned list v2',
      await status('GET', `${Bucket}?list-type=2`), 'v1', await status('GET', Bucket),
      'uploads', await status('GET', `${Bucket}?uploads`), 'versions', await status('GET', `${Bucket}?versions`),
      'policy', await status('GET', `${Bucket}?policy`), 'put', await status('PUT', `${Bucket}/probe-unsigned`, 'x'),
      'multipart', await status('POST', `${Bucket}/probe-unsigned?uploads`),
      '| objects:', JSON.stringify(tally),
      keys[0] ? `delete ${await status('DELETE', `${Bucket}/${keys[0]}`)}` : '');
  }
}
main();
