"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { copy, type Campaign } from "@/lib/content/pauseai-uk/email-your-mp";
import { postJson } from "@/lib/ask-server";
import { type Mp, type MpLookup } from "@/lib/politicians/mp-lookup";
import { type MpStatuses } from "@/lib/content/pauseai-uk/email-your-mp";
import { campaignToMoveTo, isDone } from "@/lib/campaigns/email-your-mp";
import { formFillIn, type FormFill } from "@/lib/campaigns/form-fill";
import { campaignPath } from "@/lib/content/pauseai-uk/campaigns";
import { TEST_MPS, type TestMp } from "@/lib/politicians/test-mps";
import { readLookup, saveLookup } from "./draft.client";
import MpCard from "./MpCard";
import Required from "@/components/ui/Required";
import { TextInput } from "@/components/ui/Controls";
import { Field, FieldError, FieldGroup, Hint } from "@/components/ui/Field";
import { Column, Notice } from "./FormParts";
import styles from "./EmailYourMpTool.module.css";

type Found = { mp: Mp; statuses: MpStatuses };

/** Why a postcode found no MP, in words. */
const REFUSED: Record<Extract<MpLookup, { ok: false }>["reason"], string> = {
  "postcode-required": copy.lookup.postcodeRequired,
  "not-found": copy.lookup.notFound,
  "no-constituency": copy.lookup.noConstituency,
  "no-mp": copy.lookup.noMp,
  failed: copy.lookup.failed,
};

/**
 * Name, address and postcode, to find the MP. Then the page for writing this
 * campaign's letter. If the MP has already done this campaign, it goes to
 * the page of the first one they haven't instead, which says why
 * (MovedOnNotice), with the form filled in. There always is
 * one, as the last campaign is one nobody has done. When there's no letter
 * to write here (no email for the MP, or the browser won't keep the
 * lookup), it stays and says so. (A slug, because
 * campaigns hold functions, which can't be passed from the server.)
 */
type Props = {
  campaign: Campaign;
  /** Lists the test MPs' postcodes under the form: for sites other than production. */
  showTestMps?: boolean;
};

/** "ZZ9 9ZS (Signy McTestface MP): signed “Regulate AI developers now”". */
function testMpLine(mp: TestMp): string {
  const postcode = `${mp.postcode.slice(0, -3)} ${mp.postcode.slice(-3)}`;
  const purpose = mp.noEmail
    ? [copy.lookup.testMpNoEmail]
    : mp.email
      ? [copy.lookup.testMpBounces]
      : Object.keys(mp.statuses).map((ask) => copy.lookup.testMpSigned(copy.lookup.testMpAsks[ask]!));
  return `${postcode} (${mp.name})${purpose.length ? `: ${purpose.join(", ")}` : ""}`;
}

/**
 * The name, postcode and first line of their address a link opens the page
 * with, after its # (lib/campaigns/form-fill.ts), taken off the page's
 * address once read, so a reload or a copied link doesn't carry them;
 * undefined for one with none of them.
 */
function linkFill(): FormFill | undefined {
  const fill = formFillIn(window.location.hash);
  if (fill) window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
  return fill;
}

export default function EmailYourMpTool({ campaign, showTestMps }: Props) {
  const router = useRouter();
  const testPostcodes = useId();
  const addressHint = useId();
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [postcode, setPostcode] = useState("");
  // Asked on the letter's page, not here: kept from a link that gave it, to start the letter with.
  const [email, setEmail] = useState("");
  const [looking, setLooking] = useState(false);
  const [error, setError] = useState("");
  const [found, setFound] = useState<Found | null>(null);

  // Coming back from writing a letter: the form, as it was.
  // After the page loads, as the server can't see sessionStorage.
  // Or from a link that fills the form in, what's after its # (linkFill), which is then cleared.
  // A link that gives a name, address and postcode finds the MP at once, as there's nothing left to type,
  // and the page it goes to takes this one's place in the history: browsers skip a page
  // that moved on before anyone touched it when going back, Firefox entirely and
  // Chromium not, so Back leaves for where they came from in each. One that gives
  // less waits for the rest.
  useEffect(() => {
    const given = linkFill();
    if (given) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- once, on load, from the address's #, which the server never sees
      setName(given.name);
      setAddress(given.address);
      setPostcode(given.postcode);
      setEmail(given.email);
      if (given.name && given.address && given.postcode) void find(given, (href) => router.replace(href));
      return;
    }
    const last = readLookup();
    if (!last) return;
    setName(last.name);
    setAddress(last.address);
    setPostcode(last.postcode);
    setEmail(last.email ?? "");
    // find is the same each render but for the state it reads, which it's given here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function lookUp(event: FormEvent) {
    event.preventDefault();
    void find({ name, address, postcode, email }, (href) => router.push(href));
  }

  /**
   * Finds the MP, then goes on with `go`: router.push, or router.replace to leave this page out of the history.
   * The email goes on with the rest, for the letter to start with.
   */
  async function find({ name, address, postcode, email }: FormFill, go: (href: string) => void) {
    if (!name.trim()) return setError(copy.lookup.nameRequired);
    if (!address.trim()) return setError(copy.lookup.addressRequired);
    if (address.includes("@")) return setError(copy.lookup.addressIsEmail);
    if (!postcode.trim()) return setError(copy.lookup.postcodeRequired);
    setError("");
    setFound(null);
    setLooking(true);
    let moving = false;
    try {
      const result = await postJson<MpLookup>("/api/email-your-mp/lookup", { postcode });
      if (!result.ok) return setError(REFUSED[result.reason]);
      const { mp, statuses, meets, place } = result;
      const target = campaignToMoveTo(campaign, statuses) ?? campaign;
      // The target is never one the MP has done: there's always one to move on to.
      const canWrite = !!mp.email;
      const movedFrom = target === campaign ? undefined : campaign.slug;
      moving =
        canWrite &&
        saveLookup({
          campaign: target.slug,
          name: name.trim(),
          address: address.trim(),
          postcode: postcode.trim(),
          email: email.trim(),
          mp,
          statuses,
          meets,
          movedFrom,
          place,
        });
      // Still "looking" while the next page loads.
      if (moving) return go(movedFrom ? campaignPath(target) : `${campaignPath(target)}/write`);
      setFound({ mp, statuses });
      if (canWrite) setError(copy.form.storageFailed);
    } catch {
      setError(copy.lookup.failed);
    } finally {
      if (!moving) setLooking(false);
    }
  }

  return (
    <Column>
      <form className={styles.lookup} onSubmit={lookUp} noValidate>
        <Field className={styles.lookupWide} label={<Required>{copy.lookup.nameLabel}</Required>}>
          <TextInput
            name="name"
            required
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={looking}
          />
        </Field>
        <FieldGroup>
          <Field label={<Required>{copy.lookup.addressLabel}</Required>}>
            <TextInput
              name="address"
              required
              autoComplete="address-line1"
              aria-describedby={addressHint}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              disabled={looking}
            />
          </Field>
          <Hint id={addressHint}>{copy.lookup.addressHint}</Hint>
        </FieldGroup>
        <FieldGroup>
          <Field label={<Required>{copy.lookup.postcodeLabel}</Required>}>
            <TextInput
              name="postcode"
              required
              autoComplete="postal-code"
              aria-describedby={showTestMps ? testPostcodes : undefined}
              value={postcode}
              onChange={(e) => setPostcode(e.target.value)}
              disabled={looking}
            />
          </Field>
          {showTestMps && (
            <details id={testPostcodes} className={styles.testPostcodes}>
              <summary>
                {copy.lookup.testPostcodes} {testMpLine(TEST_MPS[0])}
              </summary>
              <ul>
                {TEST_MPS.map((mp) => (
                  <li key={mp.postcode}>{testMpLine(mp)}</li>
                ))}
              </ul>
            </details>
          )}
        </FieldGroup>
        <div className={styles.lookupButton}>
          <Button variant="primary" type="submit" pending={looking}>
            {looking ? copy.lookup.looking : copy.lookup.button}
          </Button>
        </div>
      </form>
      {error && <FieldError announce="alert">{error}</FieldError>}

      {/* No letter to write here: the MP has no email, or has done this campaign and the page couldn't move on. */}
      {found && (
        <>
          <MpCard mp={found.mp} />
          {found.mp.email && isDone(campaign, found.statuses) && <Notice>{campaign.alreadyDone}</Notice>}
        </>
      )}
    </Column>
  );
}
