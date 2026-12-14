/**
 * Files on a health record, the service side (FE-H3; backend docs/health-records.md "Files on a
 * record"): new files upload one request each, in order, a file uploaded by a failed try is not sent
 * again, and the body keeps files by id and adds them by upload id. A record from an API that says
 * nothing about files leaves them alone (null), never clears them ([]).
 */

const mockUploadFile = jest.fn();
jest.mock('../services/files', () => ({
  ...jest.requireActual('../services/files'),
  uploadFile: (...args: unknown[]) => mockUploadFile(...args),
}));

const mockApiJson = jest.fn();
jest.mock('../services/http', () => ({
  ...jest.requireActual('../services/http'),
  apiJson: (...args: unknown[]) => mockApiJson(...args),
}));

import {
  HealthAttachmentKind,
  getPetHealthAttachmentLink,
  toRecordBody,
  toRecordInput,
  uploadAttachments,
  type AttachmentInput,
  type PetHealthRecordDto,
} from '../services/pet-health-records';
import { resourceForPath } from '../services/cache';

const KEPT = {
  id: 5,
  name: 'sticker.jpg',
  src: '/files/a.jpg',
  mimeType: 'image/jpeg',
  contentType: HealthAttachmentKind.Image,
  sizeBytes: 120_000,
};

const RECORD: PetHealthRecordDto = {
  id: 8,
  petId: 4,
  petName: 'Bela',
  type: 1,
  occurredOn: '2026-11-20',
  attachments: [KEPT],
};

beforeEach(() => jest.clearAllMocks());

describe('uploadAttachments', () => {
  it('uploads the new files one request each, in order, and keeps the others by id', async () => {
    let n = 100;
    mockUploadFile.mockImplementation(async () => ({ id: String((n += 1)) }));
    const progress: string[] = [];
    const items: AttachmentInput[] = [
      { kind: 'kept', attachment: KEPT },
      {
        kind: 'local',
        key: 'a',
        uri: 'file:///lab.pdf',
        fileName: 'lab.pdf',
        mimeType: 'application/pdf',
      },
      {
        kind: 'local',
        key: 'b',
        uri: 'data:image/jpeg;base64,AAAA',
        fileName: 'x.jpg',
        mimeType: 'image/jpeg',
      },
    ];

    const result = await uploadAttachments(items, (i, total) => progress.push(`${i}/${total}`));

    expect(mockUploadFile.mock.calls).toEqual([
      ['file:///lab.pdf', 'lab.pdf', 'application/pdf'],
      ['data:image/jpeg;base64,AAAA', 'x.jpg', 'image/jpeg'],
    ]);
    expect(progress).toEqual(['1/2', '2/2']);
    expect(result.body).toEqual([
      { id: 5 },
      { fileUploadId: 101, name: 'lab.pdf' },
      { fileUploadId: 102, name: 'x.jpg' },
    ]);
  });

  it("doesn't upload again a file an earlier try already uploaded", async () => {
    mockUploadFile.mockResolvedValue({ id: '300' });
    const first = await uploadAttachments([
      {
        kind: 'local',
        key: 'a',
        uri: 'file:///lab.pdf',
        fileName: 'lab.pdf',
        mimeType: 'application/pdf',
      },
    ]);
    expect(mockUploadFile).toHaveBeenCalledTimes(1);

    const second = await uploadAttachments(first.items);

    expect(mockUploadFile).toHaveBeenCalledTimes(1);
    expect(second.body).toEqual([{ fileUploadId: 300, name: 'lab.pdf' }]);
  });

  it('sends null, keeping the stored files, when the form knows nothing about them', async () => {
    expect(await uploadAttachments(undefined)).toEqual({ body: null, items: undefined });
    expect(mockUploadFile).not.toHaveBeenCalled();
  });

  it('sends an empty set when every file was removed', async () => {
    expect((await uploadAttachments([])).body).toEqual([]);
  });
});

describe('the record body', () => {
  it('reads a stored record with files as kept files, and one without the field as unknown', () => {
    expect(toRecordInput(RECORD).attachments).toEqual([{ kind: 'kept', attachment: KEPT }]);
    expect(toRecordInput({ ...RECORD, attachments: undefined }).attachments).toBeUndefined();
  });

  it('leaves the files alone unless a set is given (remove the due date sends the rest)', () => {
    expect(toRecordBody(toRecordInput(RECORD), null).attachments).toBeNull();
    expect(toRecordBody(toRecordInput(RECORD), null, [{ id: 5 }]).attachments).toEqual([{ id: 5 }]);
  });
});

describe('getPetHealthAttachmentLink', () => {
  it("asks the record's link route, under the health records resource", async () => {
    mockApiJson.mockResolvedValue({
      url: '/files/a.pdf?token=t',
      expiresAt: '2026-12-14T10:05:00Z',
    });

    expect(await getPetHealthAttachmentLink(8, 5)).toEqual({
      url: '/files/a.pdf?token=t',
      expiresAt: '2026-12-14T10:05:00Z',
    });
    expect(mockApiJson.mock.calls[0][0]).toBe('/api/pet-health-records/8/attachments/5/link');
    expect(resourceForPath('/api/pet-health-records/8/attachments/5/link')).toBe(
      'pet-health-records'
    );
  });
});
