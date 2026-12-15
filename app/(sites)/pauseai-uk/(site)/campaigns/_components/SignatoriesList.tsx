"use client";

import { useEffect, useState } from "react";
import { getJson } from "@/lib/ask-server";
import { HOUSES, type House } from "@/lib/politician-houses";
import styles from "./SignatoriesList.module.css";

type Signatory = {
  name: string;
  party: string;
  constituency: string;
  house: string;
};

/** A seat as it stands, which is how each house but the Commons names a signer's. */
const bare = (seat: string) => seat;

// Each house's group: its heading, and how a signer's seat is said. Every
// house has one, shown in the houses' own order (lib/politician-houses.ts).
// Signers from the devolved parliaments and elsewhere are added by hand in
// the staff interface.
const GROUPS = {
  commons: { heading: "MPs", seat: (seat: string) => `MP for ${seat}` },
  lords: { heading: "Lords", seat: bare },
  "scottish-parliament": { heading: "Members of the Scottish Parliament", seat: bare },
  senedd: { heading: "Members of the Senedd", seat: bare },
  "ni-assembly": { heading: "Members of the Northern Ireland Assembly", seat: bare },
  other: { heading: "Other", seat: bare },
} satisfies Record<House, { heading: string; seat: (seat: string) => string }>;

export default function SignatoriesList() {
  const [signatories, setSignatories] = useState<Signatory[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    getJson<Signatory[]>("/api/signatories")
      .then(setSignatories)
      .catch(() => setError(true));
  }, []);

  if (error) {
    return <p className={styles.status}>Couldn&apos;t load signatories right now — try refreshing.</p>;
  }

  if (!signatories) {
    return <p className={styles.status}>Loading signatories&hellip;</p>;
  }

  if (signatories.length === 0) {
    return <p className={styles.status}>No signatories yet.</p>;
  }

  return (
    <>
      {HOUSES.map((house) => {
        const group = signatories.filter((s) => s.house === house);
        return (
          group.length > 0 && (
            <div className={styles.group} key={house}>
              <h3>{GROUPS[house].heading}</h3>
              <SignatoriesGroup signatories={group} seat={GROUPS[house].seat} />
            </div>
          )
        );
      })}
    </>
  );
}

function SignatoriesGroup({ signatories, seat }: { signatories: Signatory[]; seat: (seat: string) => string }) {
  return (
    <ul className={styles.list}>
      {signatories.map((s, i) => {
        const subtitle = [s.constituency && seat(s.constituency), s.party].filter(Boolean).join(", ");
        return (
          <li key={i} className={styles.item}>
            <span className={styles.name}>{s.name}</span>
            {subtitle && <span className={styles.subtitle}>{subtitle}</span>}
          </li>
        );
      })}
    </ul>
  );
}
