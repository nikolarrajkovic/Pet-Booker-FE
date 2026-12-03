/**
 * A 422 keeps each failed rule with its field, so a form can put the server's message under the
 * field it names (backend docs/community/adoption-frontend.md §3.1).
 */
import { ApiError, apiJson } from '../services/http';

jest.mock('../services/token-storage', () => ({
  getAccessToken: jest.fn(async () => 'h.eyJpYXQiOjB9.s'),
  getRefreshToken: jest.fn(async () => 'r'),
  saveTokens: jest.fn(),
  clearTokens: jest.fn(),
}));

beforeEach(() => {
  process.env.EXPO_PUBLIC_API_BASE_URL = 'http://api.test';
});

const reply = (status: number, body: unknown) => {
  global.fetch = jest.fn(
    async () => new Response(JSON.stringify(body), { status })
  ) as unknown as typeof fetch;
};

it('reads field, code and message from a 422, and keeps the codes as before', async () => {
  reply(422, {
    error: 'Validation failed.',
    details: [
      {
        propertyName: 'Request.Description',
        errorMessage: 'Remove the phone number.',
        errorCode: 'Community_ObjectionableContent',
      },
      { propertyName: 'Request.Photos[2].FileUploadId', errorMessage: 'Upload a new one.' },
    ],
  });

  const error = (await apiJson('/api/adoption-listings', {
    method: 'POST',
    body: {},
    fallback: 'x',
    context: 'test',
  }).catch((e) => e)) as ApiError;

  expect(error).toBeInstanceOf(ApiError);
  expect(error.status).toBe(422);
  expect(error.codes).toEqual(['Community_ObjectionableContent']);
  expect(error.details).toEqual([
    {
      field: 'Request.Description',
      code: 'Community_ObjectionableContent',
      message: 'Remove the phone number.',
    },
    { field: 'Request.Photos[2].FileUploadId', code: undefined, message: 'Upload a new one.' },
  ]);
  expect(error.details.map(ApiError.fieldOf)).toEqual(['description', 'fileUploadId']);
  expect(error.hasCode('Community_ObjectionableContent')).toBe(true);
});

it('has no details for an error without them', async () => {
  reply(400, { error: 'Taken.', code: 'Error_AdoptionListingHasOpenRequests' });

  const error = (await apiJson('/api/adoption-listings/5', {
    method: 'PUT',
    body: {},
    fallback: 'x',
    context: 'test',
  }).catch((e) => e)) as ApiError;

  expect(error.code).toBe('Error_AdoptionListingHasOpenRequests');
  expect(error.details).toEqual([]);
  expect(ApiError.fieldOf({ message: 'no field' })).toBeUndefined();
});
