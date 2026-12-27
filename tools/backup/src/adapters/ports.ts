import { connect } from 'node:net';

const WAIT_MS = 2_000;

const answers = (host: string, port: number) =>
  new Promise<boolean>((resolve) => {
    const socket = connect({ host, port });
    const end = (isOpen: boolean) => {
      socket.destroy();
      resolve(isOpen);
    };
    socket.setTimeout(WAIT_MS, () => end(false));
    socket.on('connect', () => end(true)).on('error', () => end(false));
  });

/** Ports of this computer that somebody listens on, by either version of the protocol. */
export async function openPorts(ports: readonly number[]): Promise<number[]> {
  const found = await Promise.all(
    ports.map(async (port) => {
      const both = await Promise.all(['127.0.0.1', '::1'].map((host) => answers(host, port)));
      return both.includes(true) ? [port] : [];
    }),
  );
  return found.flat();
}
