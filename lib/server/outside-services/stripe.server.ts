import "server-only";
import { z } from "zod";
import { config } from "@/lib/server/config.server";
import { stripeFake } from "@/lib/server/fixtures/fakes/stripe";
import { OutsideBinding } from "./outside-binding.server";
import { orFallback } from "./fallback.server";
import type { Shape } from "./outside-failure.server";
import { stripeProblems } from "@/lib/server/outside-services/stripe-copy";

class Stripe extends OutsideBinding {
  readonly service = "stripe";
  readonly hosts = ["api.stripe.com"];
  readonly fake = stripeFake;
  /** A restricted key that can read Checkout Sessions and Payment Intents. */
  readonly keyFrom = { setting: "STRIPE_WALL_OF_THANKS_KEY", read: () => config.stripeWallOfThanksKey };
}

const stripe = new Stripe();

/** The key of the question every donate link's checkout asks, "Are you happy to be named on our wall of thanks?". */
export const WALL_OF_THANKS_FIELD = "areyouhappytobenamedonourwallofthanks";

/** A donor who said yes, as the donate page shows them. */
export type ThankedDonor = { name: string; givenAt: string };

/** A completed checkout, as far as we read it (https://docs.stripe.com/api/checkout/sessions/object). */
const CHECKOUT_SESSION = z.object({
  id: z.string(),
  created: z.number(),
  customer: z.string().nullable(),
  customer_details: z.object({ name: z.string().nullable(), email: z.string().nullable() }).nullable(),
  custom_fields: z.array(
    z.object({
      key: z.string(),
      /** None for a question answered in words or numbers. */
      dropdown: z.object({ value: z.string().nullable() }).nullish(),
    }),
  ),
});
type CheckoutSession = z.infer<typeof CHECKOUT_SESSION>;

/** A payment, as far as we read it (https://docs.stripe.com/api/payment_intents/object). */
const PAYMENT_INTENT = z.object({
  id: z.string(),
  created: z.number(),
  status: z.string(),
  customer: z.string().nullable(),
  /** None for a payment with no details of its own. */
  payment_details: z.object({ order_reference: z.string().nullable() }).nullish(),
});
type PaymentIntent = z.infer<typeof PAYMENT_INTENT>;

/**
 * Everyone who said yes to the wall of thanks at checkout, newest gift first,
 * through Stripe's API (STRIPE_WALL_OF_THANKS_KEY, a restricted key that can
 * read Checkout Sessions and Payment Intents). One entry per email address,
 * named as they gave it at their latest checkout. Their date is their latest
 * gift: that checkout, or a later monthly payment on a gift they set up at a
 * checkout, so monthly donors stay near the top while they give. Staff take
 * someone off by changing their answer to No in the Stripe Dashboard.
 *
 * Without the key, there's nobody, and the page shows no wall. When Stripe
 * fails, that's reported, and there's nobody too, or if only the payments
 * fail, dates are the checkouts'.
 */
export async function getThankedDonors(): Promise<ThankedDonor[]> {
  const key = await stripe.keyIfAny();
  if (!key) return [];

  return orFallback(stripeProblems.stripeDown(), [], async () => {
    const sessions = await list(key, "checkout/sessions", CHECKOUT_SESSION, { status: "complete" });
    const payments = await orFallback(stripeProblems.stripeDown(), [], () =>
      list(key, "payment_intents", PAYMENT_INTENT, {}),
    );
    return thanked(sessions, monthlyPayments(payments));
  });
}

/** Every page of one of Stripe's lists, whose items are each of the shape `item`. */
async function list<T extends { id: string }>(
  key: string,
  path: string,
  item: Shape<T>,
  query: Record<string, string>,
): Promise<T[]> {
  const items: T[] = [];
  let after: string | undefined;
  do {
    const params = new URLSearchParams({ ...query, limit: "100" });
    if (after) params.set("starting_after", after);
    const res = await stripe.ask(`https://api.stripe.com/v1/${path}?${params}`, {
      asked: path,
      headers: { authorization: `Bearer ${key}` },
      next: { revalidate: 3600 },
    });
    const page = await stripe.json(res, z.object({ data: z.array(item), has_more: z.boolean() }), path);
    items.push(...page.data);
    after = page.has_more ? page.data.at(-1)?.id : undefined;
  } while (after);
  return items;
}

/**
 * When each customer last paid a monthly gift, by customer. A monthly
 * payment is one Stripe took for an invoice (its order reference is the
 * invoice's ID); other payments, such as tickets, aren't gifts and don't
 * count.
 */
function monthlyPayments(payments: PaymentIntent[]): Map<string, number> {
  const latest = new Map<string, number>();
  for (const payment of payments) {
    const invoice = payment.payment_details?.order_reference?.startsWith("in_");
    if (payment.status !== "succeeded" || !invoice || !payment.customer) continue;
    latest.set(payment.customer, Math.max(latest.get(payment.customer) ?? 0, payment.created));
  }
  return latest;
}

/**
 * Each person's latest answer decides, so someone who says no at a later
 * checkout comes off. Checkouts from before the question was asked have no
 * answer and don't count. A person's monthly payments count towards their
 * date only through the customers their own checkouts made.
 */
function thanked(sessions: CheckoutSession[], monthly: Map<string, number>): ThankedDonor[] {
  const latest = new Map<string, { created: number; yes: boolean; name: string; customers: Set<string> }>();
  for (const session of sessions) {
    const answer = session.custom_fields.find((field) => field.key === WALL_OF_THANKS_FIELD)?.dropdown?.value;
    if (!answer) continue;
    const person = session.customer_details?.email?.toLowerCase() ?? session.id;
    const seen = latest.get(person);
    const customers = seen?.customers ?? new Set<string>();
    if (session.customer) customers.add(session.customer);
    if (seen && seen.created > session.created) continue;
    const name = session.customer_details?.name?.trim() ?? "";
    latest.set(person, { created: session.created, yes: answer === "yes" && name !== "", name, customers });
  }
  return [...latest.values()]
    .filter((donor) => donor.yes)
    .map((donor) => ({
      name: donor.name,
      given: Math.max(donor.created, ...[...donor.customers].map((customer) => monthly.get(customer) ?? 0)),
    }))
    .sort((a, b) => b.given - a.given)
    .map((donor) => ({ name: donor.name, givenAt: new Date(donor.given * 1000).toISOString() }));
}
