"use client";

// ReadAgain's examples, which log what's pressed (ReadAgain.gallery.tsx).
import { Logged } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/wiring";
import ReadAgain from "./ReadAgain";

/** Read again after an email's line, its press logged, and answered as still not understood: from a stranger. */
export function ReadAgainExample() {
  return (
    <Logged>
      {(log) => (
        <p>
          jane.smith@example.com, &quot;Re: Please could we meet?&quot;: from neither the supporter nor their MP&apos;s
          office.
          <ReadAgain
            message="1a25add89727680a"
            action={(form) => {
              log("read again")(form);
              return Promise.resolve({ ok: false as const, reason: "stranger" as const });
            }}
          />
        </p>
      )}
    </Logged>
  );
}
