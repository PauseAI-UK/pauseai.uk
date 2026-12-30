"use client";

import { useEffect, useState } from "react";
import { ButtonLink } from "@/components/ui/Button";
import { FieldError } from "@/components/ui/Field";
import { useSave } from "@/components/ui/useSave";
import type { OpenLetterName } from "@/lib/content/pauseai-uk/open-letters";
import { openLetterCopy as copy } from "@/lib/content/pauseai-uk/open-letters/copy";
import type { OpenLetter, SigningDone } from "@/lib/open-letters/open-letters";
import styles from "./OpenLetter.module.css";

/**
 * The page the emailed link opens, which confirms their signature as it
 * opens, then thanks them; or, once the link no longer `works`, says so. The
 * browser confirms it, not the server as it draws the page, so a mail
 * system that only fetches the links in an email signs nothing.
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
  const [send, , failed] = useSave(sign, { done: setResult });
  useEffect(() => {
    if (works) send(name, token);
    // Once, as the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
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
