// What a form's server code answers, for visitors' forms and staff's alike
// (docs/code-structure.md, "Errors"): that it's done, with whatever the
// form needs next, or that it's refused, with a reason. The reason is a
// code, one of a fixed set, never a sentence: the component that shows the
// form says it in words from its own feature's copy, so the wording isn't
// chosen deep in the server's code, and a route and a Server Action answer
// alike.

/**
 * One of a fixed set of codes, such as "postcode-not-found". Plain text,
 * which is what a sentence is, is `never`, so a reason can't be one.
 */
export type Code<Codes extends string> = string extends Codes ? never : Codes;

/**
 * A form refused, and why, with `Detail`: what else the form needs to say
 * it, such as the words an outside service gave, or what's changed since.
 */
export type Refused<Reason extends string, Detail extends object = object> = {
  ok: false;
  reason: Code<Reason>;
} & Detail;

/**
 * A form refused for what's in its fields: which ones, each with what's
 * wrong with it, a code too. For a form that says so beside each field.
 */
export type RefusedFields<Reason extends string, Fields extends Record<string, string>> = Refused<Reason> & {
  fields: { [Field in keyof Fields]?: Code<Fields[Field]> };
};

/**
 * What a form's server code answers: done, with `More` for the form, or
 * refused for one of `Reason`, with `Details` for the reasons that carry
 * more, by reason. With no reason (`never`), it's only ever done.
 */
export type FormResult<
  Reason extends string,
  More extends object = object,
  Details extends { [R in Reason]?: object } = object,
> = ({ ok: true } & More) | ([Reason] extends [never] ? never : RefusedFor<Reason, Details>);

/** A refusal for each of `Reason`, each with its `Details`, if it has any. */
type RefusedFor<Reason extends string, Details> = [keyof Details] extends [never]
  ? Refused<Reason>
  : Reason extends keyof Details
    ? Refused<Reason, NonNullable<Details[Reason]>>
    : Refused<Reason>;

/** Refuses a form, for `reason`, with `detail` for the form to say it with. */
export function refused<const Reason extends string, const Detail extends object = object>(
  reason: Code<Reason>,
  detail?: Detail,
): Refused<Reason, Detail> {
  return { ...(detail as Detail), ok: false, reason };
}
