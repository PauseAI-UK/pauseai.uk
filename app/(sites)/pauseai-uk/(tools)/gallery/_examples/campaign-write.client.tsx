"use client";

// What a campaign with a second send adds to writing to an MP
// (app/(sites)/pauseai-uk/(site)/campaigns/_components/): the choice on
// Check your letter, and what the thank-you page says of it after. Client
// components with no props, so the server-rendered gallery can place them.
import { useState } from "react";
import { AfterSendingView } from "@/app/(sites)/pauseai-uk/(site)/campaigns/_components/AfterSending";
import SecondSendChoice from "@/app/(sites)/pauseai-uk/(site)/campaigns/_components/SecondSendChoice";

/** When the example second send goes: a Tuesday morning in January. */
const AT = "2027-01-05T08:00:00.000Z";

/** The choice on Check your letter, which can be changed. */
export function SecondSendChoiceExample() {
  const [twice, setTwice] = useState(true);
  return (
    <div className="container">
      <SecondSendChoice at={AT} twice={twice} onChange={setTwice} />
    </div>
  );
}

/** The thank-you page's part: the second send in `state`. */
export function AfterSendingExample({ state }: { state: "wanted" | "cancelled" }) {
  return (
    <div className="container">
      <AfterSendingView writerKey="00000000-0000-4000-8000-000000000000" shown={{ secondSend: { state, at: AT } }} />
    </div>
  );
}
