import { createServer as createHttpServer, request, type Server } from 'node:http';
import { connect, createServer, type AddressInfo, type Server as TcpServer } from 'node:net';
import { Gate } from '@msrp/test-kit';

const portOf = (server: Server | TcpServer) => (server.address() as AddressInfo).port;
const listen = (server: Server | TcpServer) =>
  new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

/** Storage behind a gate that can hold a request. The host header stays, because it is signed. */
export class StorageGate {
  readonly requests: string[] = [];
  readonly gate = new Gate('storage');
  private constructor(
    private readonly server: Server,
    readonly port: number,
  ) {}

  static async open(target: number, holds: string, method = 'GET'): Promise<StorageGate> {
    const server = createHttpServer((req, res) => {
      const line = `${req.method} ${req.url}`;
      gate.requests.push(line);
      void (async () => {
        if (req.method === method && line.includes(holds)) await gate.gate.pass();
        const onward = request(
          {
            host: '127.0.0.1',
            port: target,
            method: req.method,
            path: req.url,
            headers: req.headers,
          },
          (answer) => {
            res.writeHead(answer.statusCode ?? 500, answer.headers);
            answer.pipe(res);
          },
        );
        onward.on('error', () => res.destroy());
        res.on('close', () => onward.destroy());
        req.pipe(onward);
      })();
    });
    await listen(server);
    const gate = new StorageGate(server, portOf(server));
    return gate;
  }

  close(): Promise<void> {
    this.gate.release();
    this.server.closeAllConnections();
    return new Promise((resolve) => this.server.close(() => resolve()));
  }
}

/** A database behind a gate that holds the first message with this text. */
export class DatabaseGate {
  readonly gate = new Gate('database');
  private constructor(
    private readonly server: TcpServer,
    readonly port: number,
  ) {}

  static async open(target: number, holds: string): Promise<DatabaseGate> {
    const server = createServer((client) => {
      const onward = connect(target, '127.0.0.1');
      let turn = Promise.resolve();
      client.on('data', (chunk) => {
        turn = turn.then(async () => {
          if (chunk.includes(holds)) await gate.gate.pass();
          onward.write(chunk);
        });
      });
      onward.pipe(client);
      for (const [one, other] of [
        [client, onward],
        [onward, client],
      ] as const) {
        one.on('error', () => undefined);
        one.on('close', () => other.destroy());
      }
    });
    await listen(server);
    const gate = new DatabaseGate(server, portOf(server));
    return gate;
  }

  close(): Promise<void> {
    this.gate.release();
    return new Promise((resolve) => this.server.close(() => resolve()));
  }
}
