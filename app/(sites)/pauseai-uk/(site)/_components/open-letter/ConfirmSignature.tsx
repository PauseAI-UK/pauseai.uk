"use client";

import Link from "next/link";
import { useState } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { FieldError } from "@/components/ui/Field";
import { useSave } from "@/components/ui/useSave";
import type { OpenLetterName } from "@/lib/content/pauseai-uk/open-letters";
import { openLetterCopy as copy } from "@/lib/content/pauseai-uk/open-letters/copy";
import type { OpenLetter, SigningDone, SigningRequest } from "@/lib/open-letters/open-letters";

/**
 * The page the emailed link opens: who they're signing as, whether their name
 * will show, and the button that signs, as some mail systems open every link
 * in an email to check it. Then thanks, with their number; or, with no
 * `request`, that the link has been used or has run out.
 */
export default function ConfirmSignature({
  name,
  letter: { university, path },
  token,
  request,
  sign,
}: {
  name: OpenLetterName;
  letter: Pick<OpenLetter, "university" | "path">;
  token: string;
  request: Pick<SigningRequest, "name" | "showName"> | null;
  sign: (name: OpenLetterName, token: string) => Promise<SigningDone>;
}) {
  const [result, setResult] = useState<SigningDone>();
  const [send, sending, failed] = useSave(sign, { done: setResult });
  if (result?.ok) {
    return (
      <>
        <h1>{copy.done.title}</h1>
        <p role="status">{copy.done.body(result.number)}</p>
        <ButtonLink variant="primary" size="large" href={path}>
          {copy.done.back}
        </ButtonLink>
      </>
    );
  }
  if (!request || result) {
    return (
      <>
        <h1>{copy.expired.title}</h1>
        <p>{copy.expired.body}</p>
        <p>
          <Link href={path}>{copy.expired.back}</Link>
        </p>
      </>
    );
  }
  return (
    <>
      <h1>{copy.confirm.title(university)}</h1>
      <p>
        {copy.confirm.as(request.name)} {request.showName ? copy.confirm.shown : copy.confirm.hidden}
      </p>
      {failed && <FieldError announce="alert">{copy.confirm.failed}</FieldError>}
      <Button variant="primary" size="large" pending={sending} onClick={() => send(name, token)}>
        {copy.confirm.button}
      </Button>
    </>
  );
}
