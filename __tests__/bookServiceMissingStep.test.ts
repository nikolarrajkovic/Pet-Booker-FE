import { missingStep, type MissingStepInput } from '../screens/book-service-screen/missingStep';

/** T23: Continue said nothing while the price loaded or after it failed. */
const ready: MissingStepInput = {
  canContinue: false,
  tooMany: false,
  optionChosen: true,
  hasStart: true,
  petCount: 1,
  addressesProvided: true,
  quoteLoading: false,
  quoteFailed: false,
};

describe('why Continue is greyed out', () => {
  it('says nothing once Continue works', () => {
    expect(missingStep({ ...ready, canContinue: true, quoteFailed: true })).toBeNull();
  });

  it('asks for the form in its order before the price', () => {
    expect(missingStep({ ...ready, optionChosen: false, quoteLoading: true })?.key).toBe(
      'bookService.needDuration'
    );
    expect(missingStep({ ...ready, hasStart: false })?.key).toBe('bookService.needTime');
    expect(missingStep({ ...ready, petCount: 0 })?.key).toBe('bookService.needPet');
    expect(missingStep({ ...ready, addressesProvided: false, quoteFailed: true })?.key).toBe(
      'bookService.needAddress'
    );
    expect(missingStep({ ...ready, tooMany: true })?.key).toBe('bookService.tooManyAppointments');
  });

  it('says the price is being worked out', () => {
    expect(missingStep({ ...ready, quoteLoading: true })).toEqual({ key: 'bookService.pricing' });
  });

  it('says the price failed, and offers to ask again', () => {
    expect(missingStep({ ...ready, quoteFailed: true })).toEqual({
      key: 'bookService.quoteFailed',
      retry: true,
    });
  });
});
