import type { CheckoutLink } from '../../services/bookings';

/**
 * Which appointments go ahead only with an earlier one (the owner's decision, 2026-12-21).
 *
 * At Review each service after the first can be tied to appointments of the services above it: a
 * hotel stay to the pet taxi that takes the pet there. Both requests still go out at Confirm; if a
 * tied appointment is declined or not answered, the server calls this service's bookings off with a
 * full refund. Nothing ticked: the service stands on its own, as every booking did before.
 *
 * Appointments are named `"<section>:<appointment>"`; the server takes positions in the order the
 * checkout sends them (every section's appointments in turn).
 */
export type Section = { appointments: unknown[] };

export const appointmentKey = (section: number, appointment: number) => `${section}:${appointment}`;

/** Each appointment's position in the checkout, by key. */
function positions(sections: Section[]): Map<string, number> {
  const map = new Map<string, number>();
  let position = 0;
  sections.forEach((section, s) =>
    section.appointments.forEach((_, a) => map.set(appointmentKey(s, a), position++))
  );
  return map;
}

/** The earlier appointments a section can be tied to: every appointment of the sections above. */
export function earlierAppointments(sections: Section[], section: number): string[] {
  return sections
    .slice(0, section)
    .flatMap((sec, s) => sec.appointments.map((_, a) => appointmentKey(s, a)));
}

/**
 * The links the checkout sends: every appointment of a tied section goes ahead only with each
 * appointment it was tied to. A choice that no longer names an earlier appointment (one removed
 * meanwhile) is dropped.
 */
export function checkoutLinks(
  sections: Section[],
  tiedTo: Record<number, string[]>
): CheckoutLink[] {
  const at = positions(sections);
  const links: CheckoutLink[] = [];
  sections.forEach((section, s) => {
    const earlier = new Set(earlierAppointments(sections, s));
    for (const key of tiedTo[s] ?? []) {
      if (!earlier.has(key)) continue;
      section.appointments.forEach((_, a) =>
        links.push({ booking: at.get(appointmentKey(s, a))!, dependsOn: at.get(key)! })
      );
    }
  });
  return links;
}
