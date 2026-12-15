import React from 'react';
import { Image } from 'react-native';
import { render, waitFor } from '@testing-library/react-native';
import { setPlatform, withProviders } from './test-utils';

/**
 * Stored photos load from the API's host (2026-12-15). The API answers a file's address as a path
 * on itself (`/files/abc.png`); the web app runs on another host, so a relative path was asked of
 * the web server and never drew. No adoption, forum or report photo showed on the web, and an
 * admin saw no thumbnail in the adoption queue.
 */

const mockApiAuthFetch = jest.fn(async (..._args: unknown[]) => ({
  ok: true,
  blob: async () => new Blob(['x'], { type: 'image/png' }),
}));
jest.mock('../services/http', () => ({
  ...jest.requireActual('../services/http'),
  apiAuthFetch: (...args: unknown[]) => mockApiAuthFetch(...args),
}));

import { apiFileUrl } from '../services/files';
import ServicePhoto from '../components/shared/ServicePhoto';
import Avatar from '../components/shared/Avatar';
import PrivateImage from '../components/shared/PrivateImage';

const API = 'http://api.test';

beforeEach(() => {
  process.env.EXPO_PUBLIC_API_BASE_URL = API;
  jest.clearAllMocks();
  (global as { URL: typeof URL }).URL.createObjectURL = jest.fn(() => 'blob:local/1');
  (global as { URL: typeof URL }).URL.revokeObjectURL = jest.fn();
});
afterEach(() => setPlatform('web'));

const imageUris = (root: ReturnType<typeof render>) =>
  root.UNSAFE_getAllByType(Image).map((i) => (i.props.source as { uri?: string })?.uri);

describe('apiFileUrl', () => {
  it("gives a stored /files/ path the API's host", () => {
    expect(apiFileUrl('/files/abc.png')).toBe(`${API}/files/abc.png`);
  });

  it.each([
    ['an absolute address', 'https://cdn.example.com/a.jpg'],
    ['a picked photo', 'data:image/jpeg;base64,AAAA'],
    ['a file on the device', 'file:///cache/a.pdf'],
    ['a blob', 'blob:http://localhost/1'],
    ['a protocol-relative address', '//cdn.example.com/a.jpg'],
    ['nothing', ''],
  ])('leaves %s untouched', (_name, src) => {
    expect(apiFileUrl(src)).toBe(src);
  });

  it('passes null and undefined through', () => {
    expect(apiFileUrl(null)).toBeNull();
    expect(apiFileUrl(undefined)).toBeUndefined();
  });
});

describe('the image components load a stored path from the API', () => {
  it('ServicePhoto, with and without a thumbnail width', () => {
    expect(
      imageUris(render(withProviders(<ServicePhoto uri="/files/a.png" fit="cover" />)))
    ).toContain(`${API}/files/a.png`);
    expect(
      imageUris(
        render(withProviders(<ServicePhoto uri="/files/a.png" fit="cover" thumbWidth={240} />))
      )
    ).toContain(`${API}/files/a.png?w=240`);
  });

  it('Avatar', () => {
    expect(imageUris(render(<Avatar uri="/files/me.jpg" name="Ana" size={32} />))).toEqual([
      `${API}/files/me.jpg`,
    ]);
  });

  it('PrivateImage asks the API, not the web server, with the session', async () => {
    setPlatform('web');
    render(<PrivateImage uri="/files/private.png" style={{ width: 10, height: 10 }} />);

    await waitFor(() => expect(mockApiAuthFetch).toHaveBeenCalled());
    expect(mockApiAuthFetch.mock.calls[0][0]).toBe(`${API}/files/private.png`);
  });
});
