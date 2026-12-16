/**
 * The app's one amount parser (services/amount.ts) and what Adjust price does with a lower price
 * (backend review 2026-12-16, T16). `parseFloat` read "1.200" as 1.2, and a lower price applies
 * at once, so a partner typing the thousands their way could cut a request to a fraction.
 */
import { parseAmount } from '../services/amount';
import { adjustPriceStep } from '../screens/new-requests-screen/adjustPrice';

describe('parseAmount', () => {
  it.each([
    ['1.200', 1200],
    ['1,200', 1200],
    ['12,50', 12.5],
    ['12.50', 12.5],
    ['12,5', 12.5],
    ['1.200,50', 1200.5],
    ['1,200.50', 1200.5],
    ['12 500', 12500],
    ['1\u00A0200,5', 1200.5],
    ['1.234.567', 1234567],
    ['1,234,567.89', 1234567.89],
    ['1500', 1500],
    ['0', 0],
    ['0,5', 0.5],
    [' 250 ', 250],
  ])('reads %s as %s', (text, expected) => {
    expect(parseAmount(text)).toBe(expected);
  });

  it.each([
    '',
    '   ',
    'abc',
    '-5',
    '+5',
    '1.2345',
    '0,500',
    '1.2.3',
    '12,345,67',
    '1.200.50,5,5',
    '12e3',
    '1,20,000',
  ])('refuses %j', (text) => {
    expect(parseAmount(text)).toBeNull();
  });

  it('refuses nothing at all', () => {
    expect(parseAmount(null)).toBeNull();
    expect(parseAmount(undefined)).toBeNull();
  });
});

describe('adjustPriceStep', () => {
  it('applies a higher price at once (the server sends it to the customer)', () => {
    expect(adjustPriceStep('1.500', 1200, null)).toEqual({ kind: 'apply', value: 1500 });
  });

  it('asks again before a lower price, then applies that same price', () => {
    const first = adjustPriceStep('1.000', 1200, null);
    expect(first).toEqual({ kind: 'confirmLower', value: 1000 });

    expect(adjustPriceStep('1.000', 1200, 1000)).toEqual({ kind: 'apply', value: 1000 });
    // A different amount after the warning is warned about again.
    expect(adjustPriceStep('900', 1200, 1000)).toEqual({ kind: 'confirmLower', value: 900 });
  });

  it('reads "1.200" as the thousands it is, not 1.2', () => {
    expect(adjustPriceStep('1.200', 1200, null)).toEqual({ kind: 'apply', value: 1200 });
  });

  it('refuses what is not a price', () => {
    expect(adjustPriceStep('', 1200, null)).toEqual({ kind: 'invalid' });
    expect(adjustPriceStep('12a', 1200, null)).toEqual({ kind: 'invalid' });
    expect(adjustPriceStep('-5', 1200, null)).toEqual({ kind: 'invalid' });
  });
});
