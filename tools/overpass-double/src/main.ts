import { createOverpassDouble } from './server.ts';

const port = Number(process.env.OVERPASS_DOUBLE_PORT);
if (!Number.isInteger(port) || port < 1) throw new Error('OVERPASS_DOUBLE_PORT is not a port');
createOverpassDouble().listen(port, '127.0.0.1', () => {
  console.log(`A stand-in for the Overpass server of OpenStreetMap listens on 127.0.0.1:${port}`);
});
