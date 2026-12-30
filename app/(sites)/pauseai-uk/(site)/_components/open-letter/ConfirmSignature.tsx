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
 * The page the emailed link opens, whose button confirms their signature,
 * then thanks them; or, once the link no longer `works`, says so. It takes a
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
  const [result, setResult] = useState<SigningDone>();
  const [send, sending, failed] = useSave(sign, { done: setResult });
  if (!works || result?.ok === false) {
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
  if (!result) {
    return (
      <>
        <h1>{copy.meta.title(university)}</h1>
        {failed && <FieldError announce="alert">{copy.form.failed}</FieldError>}
        <div className={styles.next}>
          <Button variant="primary" size="large" pending={sending} onClick={() => send(name, token)}>
            {copy.confirm}
          </Button>
        </div>
      </>
    );
  }
  return (
    <>
      <div role="status">
        <h1>{copy.done.title}</h1>
      </div>
      <div className={styles.next}>
        <ButtonLink variant="primary" size="large" href={path}>
          {copy.done.back}
        </ButtonLink>
      </div>
    </>
  );
}
