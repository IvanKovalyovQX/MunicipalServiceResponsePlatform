// Loaded into the process of the tool: where it connects, and how much memory it needed.
import { appendFileSync } from 'node:fs';
import net from 'node:net';

const report = process.env.BKTEST_PROBE;
const { connect } = net.Socket.prototype;
net.Socket.prototype.connect = function (...args) {
  const first = Array.isArray(args[0]) ? args[0][0] : args[0];
  const target =
    typeof first === 'object'
      ? { host: first.host, port: first.port }
      : { host: args[1], port: first };
  appendFileSync(report, `${JSON.stringify({ connect: target })}\n`);
  return connect.apply(this, args);
};
process.on('exit', () => {
  const { maxRSS } = process.resourceUsage();
  appendFileSync(report, `${JSON.stringify({ maxRssMb: Math.round(maxRSS / 1024) })}\n`);
});
