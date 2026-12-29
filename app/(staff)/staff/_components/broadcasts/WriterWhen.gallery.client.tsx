"use client";

// WriterWhen's example, which changes as it's used (WriterWhen.gallery.tsx).
import { useState } from "react";
import { exampleBroadcastEmail } from "./BroadcastWriter.examples";
import WriterWhen from "./WriterWhen";

export function WriterWhenExample() {
  const { dueAt, finishMinutes, afterDays, afterWhat } = exampleBroadcastEmail;
  const [values, setValues] = useState({ dueAt, finishMinutes, afterDays, afterWhat, endsOn: null as string | null });
  return (
    <WriterWhen
      draft={exampleBroadcastEmail}
      values={values}
      rolling={values.afterDays === null ? null : { afterDays: values.afterDays, afterWhat: values.afterWhat! }}
      offered={["first-seen"]}
      events={[]}
      unapproved={false}
      change={(changes) => setValues({ ...values, ...changes })}
    />
  );
}
