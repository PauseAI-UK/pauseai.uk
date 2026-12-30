"use client";

import { useState } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { FieldError } from "@/components/ui/Field";
import { useSave } from "@/components/ui/useSave";
import type { OpenLetterName } from "@/lib/content/pauseai-uk/open-letters";
import { openLetterCopy as copy } from "@/lib/content/pauseai-uk/open-letters/copy";
import type { OpenLetter, SigningDone } from "@/lib/open-letters/open-letters";
import styles from "./OpenLetter.module.css";

/**
 * The page the emailed link opens, whose button confirms their signature:
 * `sign` goes to the letter, which thanks them, and only answers when it
 * couldn't. Once the link no longer `works`, the page says so. It takes a
 * button because some mail systems open every link in an email to check it,
 * a few in a real browser, which would confirm for someone who never asked.
 */
export default function ConfirmSignature({
  name,
  letter: { university, path },
  token,
  works,
  sign,
}: {
  name: OpenLetterName;
  letter: Pick<OpenLetter, "university" | "path">;
  token: string;
  works: boolean;
  sign: (name: OpenLetterName, token: string) => Promise<SigningDone>;
}) {
  const [expired, setExpired] = useState(false);
  const [send, sending, failed] = useSave(sign, { done: () => setExpired(true) });
  if (!works || expired) {
    return (
      <>
        <h1>{copy.expired}</h1>
        <div className={styles.next}>
          <ButtonLink variant="primary" size="large" href={`${path}#sign`}>
            {copy.signLink}
          </ButtonLink>
        </div>
      </>
    );
  }
  return (
    <>
      <h1>{copy.meta.title(university)}</h1>
      <div className={styles.next}>
        <p>{copy.confirm.ask(university)}</p>
      </div>
      {failed && <FieldError announce="alert">{copy.form.failed}</FieldError>}
      <div className={styles.next}>
        <Button variant="primary" size="large" pending={sending} onClick={() => send(name, token)}>
          {copy.confirm.button}
        </Button>
      </div>
    </>
  );
}
