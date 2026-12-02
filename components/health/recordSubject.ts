import { formatNumber } from '../../i18n/numbers';

type TEnum = (enumName: any, value: number | null | undefined, fallback?: string) => string;

/**
 * What a record is about, in one phrase: its title ("Rabies", "Limping"), else the product
 * ("Nobivac DHPPi"), else the weight ("12,5 kg"), else the kind of record ("Vet visit").
 * User text is shown as written.
 */
export function recordSubject(
  tEnum: TEnum,
  record: {
    type: number;
    title?: string | null;
    productName?: string | null;
    weightKg?: number | null;
  }
): string {
  const title = record.title?.trim();
  if (title) return title;
  const product = record.productName?.trim();
  if (product) return product;
  if (record.weightKg) return `${formatNumber(record.weightKg)} kg`;
  return tEnum('petHealthRecordType', record.type, '');
}
