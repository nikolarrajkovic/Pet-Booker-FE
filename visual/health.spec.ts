import { test, expect, type Page } from '@playwright/test';
import { signIn, mockApi, open } from './mock-api';

/**
 * A health record's files (FE-H3; backend `docs/community/health-records.md` §6.6–§6.7): the
 * record page with its photos and a PDF, and the form with its files and the JMBG hint. The files
 * are private, so the app fetches them with the session; here every `/files/` request gets one
 * small green PNG, registered after the shared mock so it wins over its JSON answer.
 */

const API = 'http://localhost:5161';
const NOW = new Date('2026-12-14T10:00:00');
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAFklEQVR4nGNY/vkCSYhhVMOohuGrAQBhfmofzqViQgAAAABJRU5ErkJggg==',
  'base64'
);

const OVERVIEW = {
  today: '2026-12-14',
  dueSoonDays: 7,
  pets: [
    {
      petId: 4,
      petName: 'Bela',
      petType: 1,
      recordCount: 1,
      openDueCount: 0,
      overdueCount: 0,
      dueSoonCount: 0,
    },
  ],
};

const RECORD = {
  id: 9,
  petId: 4,
  petName: 'Bela',
  type: 1,
  occurredOn: '2026-12-10',
  title: 'Limping on the left front paw',
  diagnosis: 'A mild sprain',
  treatment: 'Rest for a week, then short walks',
  clinic: 'Vet Novi Sad',
  vetName: 'Dr. Ana Petrović',
  dueState: 0,
  attachments: [
    {
      id: 1,
      name: 'paw-front.jpg',
      src: '/files/paw-front.jpg',
      mimeType: 'image/jpeg',
      contentType: 0,
      sizeBytes: 812_000,
    },
    {
      id: 2,
      name: 'paw-side.jpg',
      src: '/files/paw-side.jpg',
      mimeType: 'image/jpeg',
      contentType: 0,
      sizeBytes: 760_000,
    },
    {
      id: 3,
      name: 'x-ray-report.pdf',
      src: '/files/x-ray-report.pdf',
      mimeType: 'application/pdf',
      contentType: 1,
      sizeBytes: 1_258_291,
    },
  ],
};

const ENUMS = {
  petHealthRecordType: [
    {
      value: 1,
      name: 'VetVisit',
      requiredFields: ['title'],
      allowedFields: ['title', 'diagnosis', 'treatment', 'nextDueOn'],
    },
  ],
};

async function shoot(
  pageObj: Page,
  name: string,
  projectName: string,
  path: string,
  /** Text to bring into view first: the form scrolls inside its own view, not the page. */
  scrollTo?: string
) {
  await pageObj.clock.setFixedTime(NOW);
  await signIn(pageObj);
  await mockApi(pageObj, {
    '/api/pet-health-records/overview': OVERVIEW,
    '/api/pet-health-records/9': RECORD,
    '/enums': ENUMS,
  });
  await pageObj.route(`${API}/files/**`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'image/png',
      headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' },
      body: PNG,
    })
  );
  await open(pageObj, path);
  if (scrollTo) {
    await pageObj.getByText(scrollTo, { exact: true }).scrollIntoViewIfNeeded();
    await pageObj.waitForTimeout(500);
  }
  await expect(pageObj).toHaveScreenshot(`${name}-${projectName}.png`, { fullPage: true });
}

test.describe('health record files', () => {
  test('the record page with its files', async ({ page: p }, info) => {
    await shoot(p, 'health-record-files', info.project.name, '/pets/4/health/9');
  });

  test('the form with its files and the JMBG hint', async ({ page: p }, info) => {
    await shoot(
      p,
      'health-record-form-files',
      info.project.name,
      '/pets/4/health/9/edit',
      'Save record'
    );
  });
});
