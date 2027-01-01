import { cp, mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { describeError } from '@msrp/service-kit';

/**
 * The saved download of a city is the folder that the import command reads. Its mark says: this
 * data is the data of that release. Without a mark nobody knows what the data is.
 */
export interface SavedMark {
  readonly cityId: string;
  readonly releaseId: string;
}
const MARK = 'release.json';

export const writeMark = (folder: string, { cityId, releaseId }: SavedMark): Promise<void> =>
  writeFile(`${folder}/${MARK}`, JSON.stringify({ cityId, releaseId }));
export const removeMark = (folder: string): Promise<void> =>
  rm(`${folder}/${MARK}`, { force: true });

export async function readMark(folder: string): Promise<SavedMark | null> {
  try {
    const found = JSON.parse(await readFile(`${folder}/${MARK}`, 'utf8')) as Partial<SavedMark>;
    const { cityId, releaseId } = found;
    return typeof cityId === 'string' && typeof releaseId === 'string'
      ? { cityId, releaseId }
      : null;
  } catch {
    return null;
  }
}

/** For the publication of an update. Its download can have been removed by a person. */
export async function markDownload(folder: string, mark: SavedMark): Promise<boolean> {
  const hasData = await stat(`${folder}/districts.json`).then(
    () => true,
    () => false,
  );
  if (hasData) await writeMark(folder, mark);
  return hasData;
}

export interface NewestRelease {
  readonly releaseId: string | null;
  /** Null for a city added in the panel, which no city file names. */
  readonly downloadName: string | null;
}
export interface MoveOptions {
  /** One folder for each update, with its download. */
  readonly downloads: string;
  /** The folder of the saved downloads of all cities. */
  readonly saved: string;
  readonly newestOf: (cityId: string) => Promise<NewestRelease | null>;
  readonly files?: Pick<typeof import('node:fs/promises'), 'cp' | 'rename' | 'rm'>;
}

/** The prefix keeps it apart from the folders of updates, which are named by an ID alone. */
export const savedFolder = (cityId: string, downloadName: string | null): string =>
  downloadName ?? `city-${cityId}`;
const NAME = /^[a-z-]+$/;
const CITY_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/**
 * After a publication its download takes the place of the saved one. That cannot be one step with
 * the commit, so it is done again until it is complete, whatever step was the last. Returns the
 * downloads that are still to be moved.
 */
export async function moveDownloads({
  downloads,
  saved,
  newestOf,
  files = { cp, rename, rm },
}: MoveOptions): Promise<string[]> {
  const left: string[] = [];
  for (const id of await readdir(downloads).catch(() => [])) {
    const folder = `${downloads}/${id}`;
    const mark = await readMark(folder);
    if (!mark) continue;
    const newest = await newestOf(mark.cityId);
    // The publication was undone, or the map was published again since.
    if (newest?.releaseId !== mark.releaseId) continue;
    const { downloadName } = newest;
    // Both become a part of a path.
    if (downloadName === null ? !CITY_ID.test(mark.cityId) : !NAME.test(downloadName)) continue;
    const name = savedFolder(mark.cityId, downloadName);
    try {
      await replace(folder, `${saved}/${name}`, files);
    } catch (error) {
      left.push(id);
      const service = 'geo-service';
      console.error(JSON.stringify({ service, level: 'error', error: describeError(error) }));
    }
  }
  return left;
}

/** The whole folder at once, so that no layer of an older download stays in it. */
async function replace(
  from: string,
  to: string,
  files: NonNullable<MoveOptions['files']>,
): Promise<void> {
  const remove = (path: string) => files.rm(path, { recursive: true, force: true });
  await mkdir(to.slice(0, to.lastIndexOf('/')), { recursive: true });
  await remove(`${to}.next`);
  const tiles = `${from}/tiles`;
  const filter = (source: string) => source !== tiles;
  await files.cp(from, `${to}.next`, { recursive: true, filter });
  const isThere = await stat(to).then(
    () => true,
    () => false,
  );
  if (isThere) {
    await remove(`${to}.old`);
    await files.rename(to, `${to}.old`);
  }
  await files.rename(`${to}.next`, to);
  await remove(`${to}.old`);
  // First, because a folder that is removed only in part must never be taken for the data.
  await files.rm(`${from}/${MARK}`, { force: true });
  await remove(from);
}
