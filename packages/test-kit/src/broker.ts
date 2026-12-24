import { randomUUID } from 'node:crypto';
import { requireEnv } from '@msrp/service-kit';

const broker = () => new URL(requireEnv('RABBITMQ_URL'));
export const brokerTarget = () => {
  const { hostname, port } = broker();
  return { host: hostname, port: Number(port || 5672) };
};

export async function management(method: string, path: string, body?: object): Promise<Response> {
  const { username, password, hostname } = broker();
  const credentials = `${decodeURIComponent(username)}:${decodeURIComponent(password)}`;
  const response = await fetch(`http://${hostname}:15672/api/${path}`, {
    method,
    headers: {
      authorization: `Basic ${Buffer.from(credentials).toString('base64')}`,
      'content-type': 'application/json',
    },
    ...(body && { body: JSON.stringify(body) }),
  });
  if (!response.ok) throw new Error(`RabbitMQ management answered ${response.status}`);
  return response;
}

export interface VirtualHost {
  readonly name: string;
  /** The connection URL, through another local port when the broker is behind a proxy. */
  url(port?: number): string;
  remove(): Promise<void>;
}

/** A separate broker space, so that a running development service never sees test events. */
export async function createVirtualHost(suite: string): Promise<VirtualHost> {
  const name = `${suite}-test-${randomUUID()}`;
  await management('PUT', `vhosts/${name}`, {});
  const all = { configure: '.*', write: '.*', read: '.*' };
  await management('PUT', `permissions/${name}/${broker().username}`, all);
  return {
    name,
    url(port) {
      const url = broker();
      url.pathname = `/${name}`;
      if (port) url.host = `127.0.0.1:${port}`;
      return url.href;
    },
    async remove() {
      await management('DELETE', `vhosts/${name}`);
    },
  };
}
