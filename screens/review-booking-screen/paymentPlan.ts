/**
 * How each booking in a checkout is paid (the owner's decision, 2026-12-21).
 *
 * Each service says which ways of paying it takes (`details.acceptedPayments`: 1 card, 2 cash;
 * none declared takes both; app review 2026-11-13, finding 22), and one checkout can hold services
 * of different partners. The checkout used to offer only the ways EVERY service took, so a
 * card-only pet taxi with a cash-only groomer offered nothing, sent card for both, and the server
 * refused the whole checkout. Now each booking pays its own service's way: the customer's choice
 * applies to the services that take both, and the rest use the one way they take.
 */
export type PayWay = 'online' | 'cash';

const CARD = 1;
const CASH = 2;

type Payable = { name?: string | null; details?: { acceptedPayments?: number | null } | null };

const acceptedWays = (service: Payable) => service.details?.acceptedPayments || CARD | CASH;

/** The way a service's bookings are paid: the customer's choice when it takes it, else its own. */
export function wayFor(service: Payable, choice: PayWay): PayWay {
  const ways = acceptedWays(service);
  if (choice === 'online' && ways & CARD) return 'online';
  if (choice === 'cash' && ways & CASH) return 'cash';
  return ways & CARD ? 'online' : 'cash';
}

export type PaymentChoice = {
  /** The buttons to show: a choice only where it changes something. */
  card: boolean;
  cash: boolean;
  /** The services that don't follow the choice, with the one way each takes. */
  fixed: { name: string; way: PayWay }[];
};

/**
 * What the payment section offers. A service taking both makes it a real choice (both buttons, and
 * the services with one way are named under them). With none, every service has its one way: all
 * the same shows that one button, as a single-service checkout always did; different ones show
 * nothing to choose, only each service's way.
 */
export function paymentChoice(services: Payable[]): PaymentChoice {
  const flexible = services.some((s) => acceptedWays(s) === (CARD | CASH));
  const single = services.filter((s) => acceptedWays(s) !== (CARD | CASH));
  const fixed = single.map((s) => ({
    name: s.name ?? '',
    way: (acceptedWays(s) & CARD ? 'online' : 'cash') as PayWay,
  }));
  if (flexible) return { card: true, cash: true, fixed };
  const allCard = fixed.every((f) => f.way === 'online');
  const allCash = fixed.every((f) => f.way === 'cash');
  if (allCard || allCash) return { card: allCard, cash: allCash, fixed: [] };
  return { card: false, cash: false, fixed };
}
