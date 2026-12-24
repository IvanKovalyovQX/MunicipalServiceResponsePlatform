export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Environment variable ${name} is not set`);
  return value;
}

export function requirePort(name: string): number {
  const port = Number(requireEnv(name));
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error(`${name} is not a port`);
  return port;
}
