/**
 * Photos go up in batches that stay under the API edge's 12 MB request limit (backend
 * docs/community/adoption-frontend.md §3.1): ten phone photos together are far over it.
 */
import { uploadBatches, uploadFilesInBatches, uploadSizeOf } from '../services/files';
import { ApiError } from '../services/http';
import { setPlatform } from './test-utils';

jest.mock('../services/token-storage', () => ({
  getAccessToken: jest.fn(async () => 'h.eyJpYXQiOjB9.s'),
  getRefreshToken: jest.fn(async () => 'r'),
  saveTokens: jest.fn(),
  clearTokens: jest.fn(),
}));

const MB = 1024 * 1024;

describe('uploadBatches', () => {
  it('keeps input order and every batch at or under the limit', () => {
    const files = [4, 4, 3, 6, 5, 1].map((mb, i) => ({ uri: `f${i}`, sizeBytes: mb * MB }));
    expect(uploadBatches(files, 10 * MB)).toEqual([
      [0, 1],
      [2, 3],
      [4, 5],
    ]);
  });

  it('puts a file of unknown size, or one over the limit, in a batch of its own', () => {
    const files = [
      { uri: 'a', sizeBytes: 2 * MB },
      { uri: 'file:///b.jpg' },
      { uri: 'c', sizeBytes: 2 * MB },
      { uri: 'd', sizeBytes: 11 * MB },
      { uri: 'e', sizeBytes: 1 * MB },
    ];
    expect(uploadBatches(files, 10 * MB)).toEqual([[0], [1], [2], [3], [4]]);
  });

  it("reads a web photo's size from its data URI", () => {
    expect(uploadSizeOf({ uri: 'data:image/png;base64,AAAA' })).toBe(3);
    expect(uploadSizeOf({ uri: 'data:image/png;base64,AAA=' })).toBe(3);
    expect(uploadSizeOf({ uri: 'file:///x.jpg' })).toBeNull();
    expect(uploadSizeOf({ uri: 'file:///x.jpg', sizeBytes: 12 })).toBe(12);
  });
});

describe('uploadFilesInBatches', () => {
  let bodies: number[];

  beforeEach(() => {
    setPlatform('ios');
    process.env.EXPO_PUBLIC_API_BASE_URL = 'http://api.test';
    bodies = [];
    let next = 1;
    global.fetch = jest.fn(async (_url: string, init?: RequestInit) => {
      const files = (init?.body as FormData).getAll('files');
      bodies.push(files.length);
      // The server numbers what it stores in arrival order.
      return new Response(
        JSON.stringify(files.map(() => ({ id: String(next), src: `/files/${next++}` }))),
        { status: 200 }
      );
    }) as unknown as typeof fetch;
  });

  afterEach(() => setPlatform('web'));

  it('uploads batch after batch and returns the files in input order', async () => {
    const files = [6, 6, 3].map((mb, i) => ({
      uri: `file:///p${i}.jpg`,
      fileName: `p${i}.jpg`,
      sizeBytes: mb * MB,
    }));
    const uploaded = await uploadFilesInBatches(files, 10 * MB);

    expect(bodies).toEqual([1, 2]);
    expect(uploaded.map((u) => u.src)).toEqual(['/files/1', '/files/2', '/files/3']);
  });

  it("rejects the edge's 413 as an ApiError with its status", async () => {
    global.fetch = jest.fn(
      async () => new Response('<html>Request Entity Too Large</html>', { status: 413 })
    ) as unknown as typeof fetch;

    const error = await uploadFilesInBatches([{ uri: 'file:///a.jpg', sizeBytes: 1 }]).catch(
      (e) => e
    );
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(413);
  });
});
