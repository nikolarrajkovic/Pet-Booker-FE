import { apiAuthFetch, getApiBaseUrl } from './http';

export type EnumEntry = {
  value: number;
  // PascalCase identifier-style name, e.g. "PetHotel", "BankTransfer".
  name: string;
  // Human-readable, spaced label, e.g. "Pet Hotel", "Bank Transfer" (added by
  // the API). Prefer this over `name` when rendering an enum value to the user.
  displayName?: string;
  // ServiceProviderType entries only: the kinds of extra that type of service offers, an
  // AdditionalServiceKind mask — the rule the API's validators enforce (`offeredKindsMask`).
  additionalServiceKinds?: number;
  // PetHealthRecordType entries only: the fields that kind of record requires and allows, by
  // their wire names (`fieldsFor` in services/pet-health-records.ts). The API's validators
  // enforce the same table, so the app keeps no copy of it.
  requiredFields?: string[];
  allowedFields?: string[];
};

export type EnumsData = {
  paymentType: EnumEntry[];
  serviceProviderType: EnumEntry[];
  discountType: EnumEntry[];
  bookingStatusType: EnumEntry[];
  paymentStatus: EnumEntry[];
  sex: EnumEntry[];
  // FLAGS enum: 0=None, 1=Dog, 2=Cat, 4=Parrot, 8=Turtle, 16=Fish, 32=Snake, 64=Other, 127=All
  petSpeciesType: EnumEntry[];
  paymentMethodStatus: EnumEntry[];
  bookingState: EnumEntry[];
  providerProfileStatus: EnumEntry[];
  pushPlatform: EnumEntry[];
  emailTemplateType: EnumEntry[];
  // future enum groups added by the backend will be available here too, e.g.
  // `petHealthRecordType` (health records, Community; absent from an API older than BE-H1, so
  // read it as possibly undefined)
  [key: string]: EnumEntry[];
};

export async function fetchEnums(): Promise<EnumsData> {
  const url = `${getApiBaseUrl()}/enums`;

  const response = await apiAuthFetch(url, { method: 'GET' });

  if (!response.ok) {
    throw new Error(`Failed to load enums (${response.status})`);
  }

  return response.json() as Promise<EnumsData>;
}
