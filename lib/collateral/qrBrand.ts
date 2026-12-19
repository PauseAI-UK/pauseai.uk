import type { CaptionFonts } from "./captionFonts";
import type { QrLogo } from "./qrShape";

/** A logo in one of its colours, and what the generator calls that colour. */
export interface QrLogoColour {
  name: string;
  logo: QrLogo;
}

/** What an organisation's QR code generator starts with, draws in the middle and gives as examples (components/tools/qr/QrGenerator.tsx). */
export interface QrBrand {
  /** The web address it opens with. */
  address: string;
  exampleAddress: string;
  exampleLabel: string;
  /**
   * The picture in the middle of a code, in each colour it comes in, the first
   * to start with. With none, it is the pause symbol; with more than one, the
   * generator offers a choice of them.
   */
  logoColours: readonly QrLogoColour[];
  /** What the tick box calls that picture: "Pause symbol" in the middle. */
  logoName: string;
  /** The font of the label and of the link under a code. */
  captionFonts: CaptionFonts;
  /** What each download's name starts with. */
  filePrefix: string;
}
