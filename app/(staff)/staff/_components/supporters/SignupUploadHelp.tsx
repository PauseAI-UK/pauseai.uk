import LinkButton from "@/components/ui/LinkButton";
import Required from "@/components/ui/Required";
import Table from "@/components/ui/Table";
import { postalCodeNameOf, regionsOf, type Organisation } from "@/lib/organisations";
import {
  SIGNUP_KIND,
  signupFields,
  SIGNUP_FIELD_NAMES,
  SIGNUP_YES,
  type SignupField,
  type SignupKind,
} from "@/lib/supporters/signup-csv";
import styles from "./SignupUpload.module.css";
import { supportersCopy } from "./copy";

const copy = supportersCopy.signupUpload.help;

/** The words for yes, in short: enough to show how much it takes. */
const YES_WORDS = SIGNUP_YES.filter((word) => /^[a-z]/.test(word))
  .slice(0, 6)
  .concat("✓");

/**
 * What a column is called on the page at `organisation`: a postal code and
 * a region as its country calls them ("ZIP code", "State"), and the rest as
 * everywhere.
 */
export function signupFieldLabel(field: SignupField, organisation: Organisation): string {
  if (field === "state") return regionsOf(organisation).label;
  if (field === "postcode") {
    const name = postalCodeNameOf(organisation).one;
    return name[0].toUpperCase() + name.slice(1);
  }
  return copy.fields[field].label;
}

/** Two words or more, as a sentence lists them: "Name, Phone and Town". */
function listed(words: string[]): string {
  return `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;
}

/** What a file of the kind needs, in a few lines: paper forms' and a bulk upload's name the columns each takes at `organisation`. */
function shortLines(kind: SignupKind, organisation: Organisation): readonly string[] {
  if (kind === "whatsapp") return copy.short.whatsapp;
  const optional = signupFields(kind, organisation.country).filter((field) => field !== SIGNUP_KIND[kind].required);
  return copy.short.forms(
    listed(optional.map((field) => signupFieldLabel(field, organisation))),
    SIGNUP_KIND[kind].events,
  );
}

/**
 * What a file of the kind needs, in a few lines, to read before choosing
 * one, and the button that opens or closes the full list of column names
 * (SignupColumnNames).
 */
export default function SignupUploadHelp({
  kind = "paper",
  organisation,
  open,
  onToggle,
}: {
  kind?: SignupKind;
  organisation: Organisation;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <>
      <ul className={styles.short}>
        {shortLines(kind, organisation).map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <div>
        {/* A triangle before it, as a fold's, pointing down while what it opens is open. */}
        <LinkButton onClick={onToggle}>
          <span className={styles.fold} aria-hidden="true" data-beside="lowercase">
            {open ? "▾" : "▸"}
          </span>
          {open ? copy.less : copy.more}
        </LinkButton>
      </div>
    </>
  );
}

/**
 * Every column name a file of the kind can use at `organisation`, and the
 * values each can hold. A column for a town's region is there where its
 * country finds a town with one, named as the country names a region:
 * "State". A postal code is named, and described, as the country has them.
 */
export function SignupColumnNames({ kind = "paper", organisation }: { kind?: SignupKind; organisation: Organisation }) {
  // A yes or no column's values: what's yes, then on its own line what's no.
  const yes = (
    <>
      {copy.yes(YES_WORDS.join(", "))}
      <br />
      {copy.no}
    </>
  );
  const fields: Record<string, { label: string; values: string }> = {
    ...copy.fields,
    postcode: { label: signupFieldLabel("postcode", organisation), values: copy.postcodeValues[organisation.country] },
    state: { label: signupFieldLabel("state", organisation), values: copy.stateValues },
    ...(kind === "whatsapp" ? copy.whatsappFields : {}),
  };
  const required = (field: SignupField) => SIGNUP_KIND[kind].required === field;
  return (
    <>
      <p>{copy.intro}</p>
      <Table>
        <thead>
          <tr>
            <th>{copy.columns.field}</th>
            <th>{copy.columns.names}</th>
            <th>{copy.columns.values}</th>
          </tr>
        </thead>
        <tbody>
          {signupFields(kind, organisation.country).map((field) => (
            <tr key={field}>
              <td className={styles.nowrap}>
                {required(field) ? <Required>{fields[field].label}</Required> : fields[field].label}
              </td>
              <td>{SIGNUP_FIELD_NAMES[field].join(", ")}</td>
              <td>{fields[field].values}</td>
            </tr>
          ))}
          {SIGNUP_KIND[kind].events && (
            <tr>
              <td className={styles.nowrap}>{copy.event.label}</td>
              <td>{copy.event.names}</td>
              <td>{yes}</td>
            </tr>
          )}
        </tbody>
      </Table>
    </>
  );
}
