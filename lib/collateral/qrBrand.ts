import type { QrLogo } from "./qrShape";

/** What an organisation's QR code generator starts with, draws in the middle and gives as examples (components/tools/qr/QrGenerator.tsx). */
export interface QrBrand {
  /** The web address it opens with. */
  address: string;
  exampleAddress: string;
  exampleLabel: string;
  /** The picture in the middle of a code, or null for the pause symbol. */
  logo: QrLogo | null;
  /** What the tick box calls that picture: "Pause symbol" in the middle. */
  logoName: string;
  /** What each download's name starts with. */
  filePrefix: string;
}
