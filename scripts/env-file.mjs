import { createPrivateKey, createPublicKey, generateKeyPairSync, randomBytes } from 'node:crypto';
import { parseEnv as readEnv } from 'node:util';

const GENERATE = '<generate>';
const PRIVATE_KEY = 'ASSERTION_PRIVATE_KEY';
const PUBLIC_KEY = 'ASSERTION_PUBLIC_KEY';

/**
 * Read by Node's own parser, so a value means here what it means to the services. That parser sorts
 * the names, but a value may use an earlier one, so the order of the file is restored.
 * @param {string} text
 */
export function parseEnv(text) {
  const values = readEnv(text);
  const inFile = [...text.matchAll(/^\s*(?:export\s+)?(\w+)\s*=/gm)].map(([, name]) => name);
  return new Map(
    [...inFile, ...Object.keys(values)].flatMap((n) => (n in values ? [[n, values[n]]] : [])),
  );
}

/** @param {Map<string, string>} values */
function generate(name, values) {
  if (name === PRIVATE_KEY) {
    if (values.has(PUBLIC_KEY)) throw new Error(`${PUBLIC_KEY} is set without ${PRIVATE_KEY}`);
    const { privateKey } = generateKeyPairSync('ed25519');
    return privateKey.export({ format: 'der', type: 'pkcs8' }).toString('base64');
  }
  if (name === PUBLIC_KEY) {
    const key = Buffer.from(values.get(PRIVATE_KEY), 'base64');
    return createPublicKey(createPrivateKey({ key, format: 'der', type: 'pkcs8' }))
      .export({ format: 'der', type: 'spki' })
      .toString('base64');
  }
  return randomBytes(32).toString('base64url');
}

/** Values inside a URL are encoded, so that a password with `@` or `/` does not break it. */
function expand(value, values) {
  const isUrl = value.includes('://');
  return value.replaceAll(/\$\{(\w+)\}/g, (_match, name) => {
    const found = values.get(name);
    if (found === undefined) throw new Error(`${name} is not set`);
    return isUrl ? encodeURIComponent(found) : found;
  });
}

/**
 * Returns `.env` with the variables it lacks. Existing lines are never changed.
 * @param {string} example text of `.env.example`
 * @param {string} current text of `.env`, empty for a new installation
 */
export function completeEnv(example, current) {
  const values = parseEnv(current);
  const added = [];
  for (const [name, value] of parseEnv(example)) {
    if (values.has(name)) continue;
    const resolved = value === GENERATE ? generate(name, values) : expand(value, values);
    values.set(name, resolved);
    added.push(`${name}=${resolved}`);
  }
  if (added.length === 0) return { text: current, added: 0 };
  const start = current === '' || current.endsWith('\n') ? current : `${current}\n`;
  return { text: `${start}${added.join('\n')}\n`, added: added.length };
}
