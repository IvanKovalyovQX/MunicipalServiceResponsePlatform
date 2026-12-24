import { connect, createServer, type AddressInfo, type Server, type Socket } from 'node:net';

/** Stands between the service and a dependency, so that a test can "stop" the dependency. */
export class TcpProxy {
  #server?: Server;
  #port = 0;
  /** Each socket with the one that its data goes to. */
  readonly #sockets = new Map<Socket, Socket>();
  readonly #target: { readonly host: string; readonly port: number };

  constructor(target: { readonly host: string; readonly port: number }) {
    this.#target = target;
  }

  get port(): number {
    return this.#port;
  }

  async up(): Promise<this> {
    const server = createServer((client) => {
      const upstream = connect(this.#target);
      this.#join(client, upstream);
      this.#join(upstream, client);
    });
    await new Promise<void>((resolve) => server.listen(this.#port, '127.0.0.1', resolve));
    this.#port = (server.address() as AddressInfo).port;
    this.#server = server;
    return this;
  }

  /** Breaks open connections and refuses new ones. */
  async down(): Promise<void> {
    const server = this.#server;
    if (!server) return;
    this.#server = undefined;
    const closed = new Promise((resolve) => server.close(resolve));
    for (const socket of this.#sockets.keys()) socket.destroy();
    await closed;
  }

  /** Open connections stay open but carry nothing, as after a silent network loss. */
  freeze(): void {
    for (const socket of this.#sockets.keys()) socket.unpipe().pause();
  }

  /** Frozen connections go on, with everything that was sent meanwhile. */
  thaw(): void {
    for (const [socket, other] of this.#sockets) socket.unpipe().pipe(other);
  }

  #join(socket: Socket, other: Socket): void {
    this.#sockets.set(socket, other);
    socket.on('error', () => undefined);
    socket.on('close', () => {
      this.#sockets.delete(socket);
      other.destroy();
    });
    socket.pipe(other);
  }
}
