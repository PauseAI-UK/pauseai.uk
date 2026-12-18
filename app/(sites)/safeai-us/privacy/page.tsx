import type { Metadata } from "next";
import { freezeSite } from "@/lib/content/safeai-us/march";
import { m } from "../../_components/classes";
import FreezeProse from "../_components/FreezeProse";

export const metadata: Metadata = {
  title: { absolute: `Privacy Policy — ${freezeSite.name}` },
  description: "⁂ How Safe AI Alliance US collects, uses and protects your personal data.",
  alternates: { canonical: "/privacy" },
};

/**
 * Safe AI Alliance US's privacy policy, which the March to Freeze AI's form
 * links to under every sign-up it keeps but PauseAI UK's. The facts behind
 * it are in docs/data-protection.md.
 */
export default function FreezePrivacyPage() {
  return (
    <FreezeProse>
      <h1 className={m("heading")}>Privacy Policy</h1>
      <p className={m("hint")}>Last updated: 18 December 2026</p>

      <p>
        ⁂ Safe AI Alliance US&rsquo;s privacy policy goes here. A person writes it. It says who keeps the details
        someone gives on the March to Freeze AI&rsquo;s form, what they are used for, how long they are kept, and how to
        ask for them to be deleted.
      </p>
      <p>
        ⁂ It also says that when someone asks to be told of a march near them, their details may be passed to the group
        organising that march.
      </p>
    </FreezeProse>
  );
}
