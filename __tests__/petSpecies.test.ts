/**
 * The "Other" species (backend docs/community/foundations.md §2): an Other pet says what it is in
 * `speciesDetail`, shown in the owner's words and sent only for Other.
 */

const mockApiVoid = jest.fn(async (..._args: unknown[]) => undefined);
jest.mock('../services/http', () => ({
  ...jest.requireActual('../services/http'),
  apiVoid: (...args: unknown[]) => mockApiVoid(...args),
  getApiBaseUrl: () => 'http://api.test',
}));
jest.mock('../services/files', () => ({
  uploadFilesBulk: jest.fn(async () => [
    { id: 9, originalName: 'coko.jpg', src: '/files/coko.jpg' },
  ]),
}));

import {
  PetSpecies,
  createPet,
  speciesLabel,
  updatePet,
  type CreatePetInput,
  type PetResponse,
} from '../services/pets';
import { toPetFormValues } from '../screens/add-pet-screen/petForm';

const tEnum = (name: string, value: number | null | undefined, fallback?: string) =>
  value ? `${name}#${value}` : (fallback ?? '');

const input = (overrides: Partial<CreatePetInput> = {}): CreatePetInput => ({
  ownerUserId: 1,
  petName: 'Coko',
  petType: PetSpecies.Other,
  speciesDetail: '  Dwarf rabbit ',
  breed: 'Lionhead',
  sex: 1,
  birthDate: null,
  weight: '',
  weightUnit: 'kg',
  height: '',
  heightUnit: 'cm',
  dietaryNotes: '',
  favoriteFood: '',
  additionalNotes: '',
  petPhotos: [{ uri: 'file:///coko.jpg', fileName: 'coko.jpg' }],
  ...overrides,
});

const sentBody = () =>
  (mockApiVoid.mock.calls.at(-1)![1] as { body: Record<string, unknown> }).body;

beforeEach(() => mockApiVoid.mockClear());

describe('speciesLabel', () => {
  it("shows an Other pet in the owner's words, trimmed", () => {
    expect(speciesLabel(tEnum, PetSpecies.Other, ' Dwarf rabbit ')).toBe('Dwarf rabbit');
  });

  it('shows any other species by its translated name', () => {
    expect(speciesLabel(tEnum, PetSpecies.Dog, 'ignored')).toBe('petSpeciesType#1');
  });

  it('falls back to "Other" when an Other pet has no detail', () => {
    expect(speciesLabel(tEnum, PetSpecies.Other, '  ')).toBe('petSpeciesType#64');
  });

  it('is empty when the species is unknown', () => {
    expect(speciesLabel(tEnum, null)).toBe('');
    expect(speciesLabel(tEnum, 0)).toBe('');
  });
});

describe('the pet form', () => {
  it('starts an edit from the stored detail', () => {
    const pet = {
      id: '3',
      name: 'Coko',
      type: PetSpecies.Other,
      speciesDetail: 'Dwarf rabbit',
      breed: '',
      sex: 1,
      photos: [],
    } as unknown as PetResponse;
    expect(toPetFormValues(pet).speciesDetail).toBe('Dwarf rabbit');
    expect(toPetFormValues({ ...pet, speciesDetail: null }).speciesDetail).toBe('');
  });
});

describe('what a save sends', () => {
  it('sends the trimmed detail for an Other pet', async () => {
    await createPet(input());
    expect(sentBody()).toMatchObject({ type: PetSpecies.Other, speciesDetail: 'Dwarf rabbit' });
  });

  it('sends no detail for any other species, whatever the form held', async () => {
    await createPet(input({ petType: PetSpecies.Cat }));
    expect(sentBody()).toMatchObject({ type: PetSpecies.Cat, speciesDetail: null });
  });

  it('does the same on an update', async () => {
    await updatePet({ ...input(), petId: '3' });
    expect(sentBody()).toMatchObject({ speciesDetail: 'Dwarf rabbit' });

    await updatePet({ ...input({ petType: PetSpecies.Dog }), petId: '3' });
    expect(sentBody()).toMatchObject({ type: PetSpecies.Dog, speciesDetail: null });
  });
});
