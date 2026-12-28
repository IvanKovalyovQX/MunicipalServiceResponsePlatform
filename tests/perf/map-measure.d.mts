import type { MapResult } from './speed/judge.ts';

export interface Line {
  begin(incoming: unknown): Promise<void>;
  send(response: unknown, source: unknown): Promise<void>;
}
export const PROFILES: Record<'4g' | 'weak', { down: number; up: number; latency: number }>;
export const PROBE_BYTES: number;
export const OPEN_LINE: Line;
export function shaperOf(profile: { down: number; up: number; latency: number }): Line;
export function measureMap(wish: {
  gateway: string;
  storage: string;
  tilesPort: number;
  folder: string;
  profile: '4g' | 'weak';
  loads: number;
  timeout?: number;
  pageLine?: Line;
  tilesLine?: Line;
}): Promise<MapResult>;
