import {
  appointmentKey,
  checkoutLinks,
  earlierAppointments,
} from '../screens/review-booking-screen/checkoutLinks';

/** Linked bookings at Review (the owner's decision, 2026-12-21). */
const section = (appointments: number) => ({ appointments: Array.from({ length: appointments }) });

describe('a checkout’s links', () => {
  it('offers every appointment of the services above, and none for the first', () => {
    const sections = [section(2), section(1), section(1)];
    expect(earlierAppointments(sections, 0)).toEqual([]);
    expect(earlierAppointments(sections, 1)).toEqual(['0:0', '0:1']);
    expect(earlierAppointments(sections, 2)).toEqual(['0:0', '0:1', '1:0']);
  });

  it('sends nothing when nothing is ticked, so every booking stands on its own', () => {
    expect(checkoutLinks([section(1), section(1)], {})).toEqual([]);
  });

  it('ties every appointment of a service to each ticked earlier one, by position', () => {
    // Taxi there and back (positions 0, 1); a hotel stay of two nights (2, 3) tied to the taxi there.
    const links = checkoutLinks([section(2), section(2)], { 1: [appointmentKey(0, 0)] });
    expect(links).toEqual([
      { booking: 2, dependsOn: 0 },
      { booking: 3, dependsOn: 0 },
    ]);
  });

  it('drops a tick that no longer names an earlier appointment', () => {
    expect(checkoutLinks([section(1), section(1)], { 1: ['0:5', '1:0'] })).toEqual([]);
  });
});
