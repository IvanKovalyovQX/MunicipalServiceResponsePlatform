import type { MediaItem, UnattachedMedia } from '@msrp/contracts';
import { expect, test, vi } from 'vitest';
import { ApiError } from '../http.ts';
import { DraftFiles, GIVE_UP_MS, type FilesPort } from './draft-files.ts';

const item = (id: string, status: MediaItem['status'], more: Partial<MediaItem> = {}) => ({
  ...{ id, kind: 'PHOTO' as const, status, size: 3, attached: false },
  ...more,
});
const preview = { url: 'https://files.test/small', expiresAt: '2026-12-25T12:00:00Z' };

function setUp(change: Partial<FilesPort> = {}) {
  let count = 0;
  const answer: FilesPort = {
    createUpload: () =>
      Promise.resolve({
        id: `id-${++count}`,
        upload: { url: 'https://files.test', fields: {} },
        expiresAt: '2026-12-25T12:00:00Z',
      }),
    store: () => Promise.resolve(),
    completeUpload: (id) => Promise.resolve(item(id, 'PROCESSING')),
    getMedia: (id) => Promise.resolve(item(id, 'READY', { preview })),
    deleteMedia: () => Promise.resolve(),
    ...change,
  };
  const port = {
    createUpload: vi.fn<FilesPort['createUpload']>(answer.createUpload),
    store: vi.fn<FilesPort['store']>(answer.store),
    completeUpload: vi.fn<FilesPort['completeUpload']>(answer.completeUpload),
    getMedia: vi.fn<FilesPort['getMedia']>(answer.getMedia),
    deleteMedia: vi.fn<FilesPort['deleteMedia']>(answer.deleteMedia),
  };
  const files = new DraftFiles(port, 'city', () => Promise.resolve());
  const states: string[] = [];
  files.subscribe(() => {
    const [first] = files.current();
    const { status } = first?.state ?? { status: 'NONE' };
    if (states.at(-1) !== status) states.push(status);
  });
  return { port, files, states };
}
const photo = (name = 'a.jpg') => ({
  ...{ file: new File(['abc'], name, { type: 'image/jpeg' }), kind: 'PHOTO' as const },
});
const settled = (files: DraftFiles, status: string) =>
  vi.waitFor(() => expect(files.current()[0]?.state.status).toBe(status));
const never = () => new Promise<never>(() => undefined);

test('stage1-complaints AC-63 CMP-04: from uploading to ready', async () => {
  const { port, files, states } = setUp({
    store: (_upload, _file, onProgress) => {
      onProgress(0.456);
      expect(files.current()[0]?.state).toEqual({ status: 'UPLOADING', percent: 45 });
      return Promise.resolve();
    },
  });
  files.add([photo()]);
  await settled(files, 'READY');
  expect(states).toEqual(['UPLOADING', 'PROCESSING', 'READY']);
  expect(files.current()).toMatchObject([
    { id: 'id-1', name: 'a.jpg', state: { preview: preview.url } },
  ]);
  expect(port.createUpload.mock.calls[0]?.[0]).toEqual({ kind: 'PHOTO', size: 3, cityId: 'city' });
});

test('AC-63: after a broken upload "Try again" starts from the beginning', async () => {
  const { port, files } = setUp();
  port.store.mockRejectedValueOnce(new TypeError('network'));
  files.add([photo()]);
  await settled(files, 'UPLOAD_FAILED');
  files.retry(files.current()[0]?.key ?? '');
  await settled(files, 'READY');
  expect(files.current()[0]?.id).toBe('id-2');
  // The permission that was not used does not take a place any longer.
  expect(port.deleteMedia).toHaveBeenCalledExactlyOnceWith('id-1');
  expect(['id-1', 'id-2'].map(files.isDeleted)).toEqual([true, false]);
});

test('AC-63: what storage already has is not sent again', async () => {
  const { port, files } = setUp();
  port.completeUpload.mockRejectedValueOnce(new TypeError('network'));
  files.add([photo()]);
  await settled(files, 'UPLOAD_FAILED');
  files.retry(files.current()[0]?.key ?? '');
  await settled(files, 'READY');
  expect(port.store).toHaveBeenCalledOnce();
  expect(files.current()[0]?.id).toBe('id-1');
});

test.each([
  ['RATE_LIMITED', 429, { status: 'UPLOAD_FAILED', isFull: true }],
  ['MEDIA_LIMIT_EXCEEDED', 422, { status: 'FAILED', reason: 'TOO_LARGE' }],
  ['UPSTREAM_UNAVAILABLE', 502, { status: 'UPLOAD_FAILED', isFull: false }],
] as const)('AC-62: permission refused with %s', async (code, status, state) => {
  const { files } = setUp({ createUpload: () => Promise.reject(new ApiError(status, code)) });
  files.add([photo()]);
  await vi.waitFor(() => expect(files.current()[0]?.state).toEqual(state));
});

test('AC-62: a damaged file keeps its reason and does not touch the others', async () => {
  const { files } = setUp({
    getMedia: (id) =>
      Promise.resolve(
        id === 'id-1' ? item(id, 'FAILED', { reason: 'DAMAGED' }) : item(id, 'READY'),
      ),
  });
  files.add([photo('bad.jpg'), photo('good.jpg')]);
  await vi.waitFor(() =>
    expect(files.current().map(({ name, state }) => [name, state])).toEqual([
      ['bad.jpg', { status: 'FAILED', reason: 'DAMAGED' }],
      ['good.jpg', { status: 'READY' }],
    ]),
  );
});

test('AC-63: a lost answer about the state is asked for again, a removed file is not', async () => {
  const { port, files } = setUp();
  port.getMedia.mockRejectedValueOnce(new TypeError('network'));
  files.add([photo()]);
  await settled(files, 'READY');
  expect(port.getMedia).toHaveBeenCalledTimes(2);

  const gone = setUp({ getMedia: () => Promise.reject(new ApiError(404, 'NOT_FOUND')) });
  gone.files.add([photo()]);
  await vi.waitFor(() => expect(gone.port.getMedia).toHaveBeenCalled());
  await new Promise((done) => setTimeout(done, 5));
  expect(gone.port.getMedia).toHaveBeenCalledOnce();
  expect(gone.files.current()[0]?.state.status).toBe('PROCESSING');
});

test('CMP-04: removing stops the upload and deletes the file on the server', async () => {
  let signal: AbortSignal | undefined;
  const { port, files } = setUp({
    store: (_upload, _file, _onProgress, given) => {
      signal = given;
      return never();
    },
  });
  files.add([photo()]);
  await vi.waitFor(() => expect(files.current()[0]?.id).toBe('id-1'));
  files.remove(files.current()[0]?.key ?? '');
  expect(files.current()).toEqual([]);
  expect(signal?.aborted).toBe(true);
  expect(port.deleteMedia).toHaveBeenCalledExactlyOnceWith('id-1');
  expect(['id-1', 'id-2'].map(files.isDeleted)).toEqual([true, false]);
});

test('CMP-04: a file removed before its permission came is deleted when it comes', async () => {
  let give: (ticket: Awaited<ReturnType<FilesPort['createUpload']>>) => void = () => undefined;
  const { port, files } = setUp({
    createUpload: () => new Promise((resolve) => (give = resolve)),
  });
  files.add([photo()]);
  files.remove(files.current()[0]?.key ?? '');
  give({ id: 'late', upload: { url: 'https://files.test', fields: {} }, expiresAt: '' });
  await vi.waitFor(() => expect(port.deleteMedia).toHaveBeenCalledExactlyOnceWith('late'));
  expect(port.store).not.toHaveBeenCalled();
});

test('AC-66: discarding stops uploads and deletes nothing', async () => {
  const { port, files } = setUp({ store: never });
  files.add([photo()]);
  await vi.waitFor(() => expect(files.current()[0]?.id).toBe('id-1'));
  files.dispose();
  expect(files.current()).toEqual([]);
  expect(port.deleteMedia).not.toHaveBeenCalled();
});

test('AC-68 DF-11: a deleted earlier file is remembered', () => {
  const { files } = setUp();
  files.noteDeleted('old');
  expect(['old', 'other'].map(files.isDeleted)).toEqual([true, false]);
});

test('AC-68 DF-11: an earlier file is added once and watched while it is processed', async () => {
  const { files } = setUp();
  const earlier: UnattachedMedia = { ...item('earlier', 'PROCESSING'), cityId: 'city' };
  files.addEarlier(earlier);
  files.addEarlier(earlier);
  expect(files.current()).toMatchObject([{ id: 'earlier', name: null }]);
  await settled(files, 'READY');
});

test('stage1-queue AC-62 T-13: after ten minutes nobody asks about a file until told to', async () => {
  vi.useFakeTimers();
  try {
    const { port } = setUp({ getMedia: (id) => Promise.resolve(item(id, 'PROCESSING')) });
    const files = new DraftFiles(port, 'city', undefined, GIVE_UP_MS);
    files.add([photo()]);
    await vi.advanceTimersByTimeAsync(9 * 60_000);
    expect(files.current()[0]?.state).toEqual({ status: 'PROCESSING' });
    await vi.advanceTimersByTimeAsync(70_000);
    expect(files.current()[0]?.state).toEqual({ status: 'PROCESSING', isStalled: true });
    const { length } = port.getMedia.mock.calls;
    expect(length).toBeGreaterThan(50);
    await vi.advanceTimersByTimeAsync(60 * 60_000);
    expect(port.getMedia).toHaveBeenCalledTimes(length);

    port.getMedia.mockImplementation((id) => Promise.resolve(item(id, 'READY')));
    files.checkAgain(files.current()[0]?.key ?? '');
    await vi.advanceTimersByTimeAsync(1);
    expect(port.getMedia).toHaveBeenCalledTimes(length + 1);
    expect(files.current()[0]?.state).toEqual({ status: 'READY' });
  } finally {
    vi.useRealTimers();
  }
});

test('stage1-queue AC-62: staff can ask again about a file that was not found', async () => {
  const { port } = setUp({ getMedia: () => Promise.reject(new ApiError(404, 'NOT_FOUND')) });
  const files = new DraftFiles(port, 'city', () => Promise.resolve(), GIVE_UP_MS);
  files.add([photo()]);
  await vi.waitFor(() =>
    expect(files.current()[0]?.state).toEqual({ status: 'PROCESSING', isStalled: true }),
  );
  port.getMedia.mockImplementation((id) => Promise.resolve(item(id, 'READY')));
  files.checkAgain(files.current()[0]?.key ?? '');
  await settled(files, 'READY');
});
