import type { Metadata } from "next";
import ToolPage from "@/components/tools/kit/ToolPage";
import QrGenerator from "@/components/tools/qr/QrGenerator";
import { freezeSite } from "@/lib/content/safeai-us/march";
import { freezeQr } from "@/lib/content/safeai-us/qr";
import styles from "../../freeze.module.css";

// A volunteer tool: no page links to it, and it's kept out of search results and the sitemap (../../sitemap.xml/route.ts).
export const metadata: Metadata = {
  title: { absolute: `QR code generator — ${freezeSite.name}` },
  description: `Make a ${freezeSite.name} QR code for any web address.`,
  alternates: { canonical: "/tools/qr" },
  robots: { index: false, follow: false },
};

/** Safe AI Alliance US's QR code generator, with the Freeze AI logo in the middle. */
export default function FreezeQrPage() {
  return (
    <div className={styles["blue-accent"]}>
      <ToolPage title="QR code generator" lede="Make a QR code for any web address." only>
        <QrGenerator brand={freezeQr} />
      </ToolPage>
    </div>
  );
}
