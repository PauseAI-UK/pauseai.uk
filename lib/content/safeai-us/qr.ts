import type { QrBrand } from "@/lib/collateral/qrBrand";
import type { QrLogo } from "@/lib/collateral/qrShape";
import { ALLIANCE_HOSTS } from "@/lib/site-hosts";
import { freezeMarch } from "./march";

/**
 * The Freeze AI logo in one colour, as drawn on its square: the word over the
 * letters, which are cut across by a thin gap, the part below it a little to
 * the left of the part above.
 */
const freezeLogo = (fill: string): QrLogo => ({
  svg: [
    `<path d="M40.3489 346.5V57.5H253.833V126.076H114.232V178.733H229.342V246.493H114.232V346.5H40.3489Z" fill="${fill}"/>`,
    `<path d="M275.948 346.5V57.5H397.998C411.06 57.5 424.394 58.7246 438.001 61.1737C451.607 63.6229 464.261 68.249 475.963 75.0523C487.664 81.5833 497.053 91.1078 504.128 103.626C511.203 116.144 514.741 132.471 514.741 152.609C514.741 165.127 512.836 176.964 509.026 188.121C505.216 199.007 499.093 208.667 490.658 217.103C482.494 225.539 471.609 232.342 458.002 237.513L524.946 346.5H440.858L385.344 248.942H349.831V346.5H275.948ZM349.831 184.04H398.406C405.481 184.04 411.604 183.359 416.775 181.999C422.217 180.638 426.707 178.733 430.245 176.284C434.055 173.563 436.912 170.297 438.817 166.487C440.722 162.677 441.674 158.187 441.674 153.017C441.674 145.397 439.77 139.683 435.96 135.873C432.15 132.063 427.116 129.478 420.857 128.117C414.598 126.757 407.522 126.076 399.631 126.076H349.831V184.04Z" fill="${fill}"/>`,
    `<path d="M535.548 346.5V57.5H753.523V126.076H609.431V170.161H728.215V235.472H609.431V278.332H753.523V346.5H535.548Z" fill="${fill}"/>`,
    `<path d="M781.749 346.5V57.5H999.724V126.076H855.632V170.161H974.416V235.472H855.632V278.332H999.724V346.5H781.749Z" fill="${fill}"/>`,
    `<path d="M1022.15 346.5V288.537L1163.38 126.076H1025.82V57.5H1260.12V115.055L1119.3 278.332H1257.68V346.5H1022.15Z" fill="${fill}"/>`,
    `<path d="M1282.35 346.5V57.5H1500.32V126.076H1356.23V170.161H1475.02V235.472H1356.23V278.332H1500.32V346.5H1282.35Z" fill="${fill}"/>`,
    '<clipPath id="freeze-0"><path d="M6 1076.59L1483 958.434V1485.5H6V1076.59Z"/></clipPath>',
    '<g clip-path="url(#freeze-0)">',
    `<path d="M6.50117 1484.33L417.112 405.532H726.206L1132.27 1484.33H817.116L515.598 567.655H624.69L315.596 1484.33H6.50117ZM273.171 1302.51V1066.15H876.208V1302.51H273.171Z" fill="${fill}"/>`,
    `<path d="M1239.1 1484.72V405.923H1482.1V1484.72H1239.1Z" fill="${fill}"/>`,
    "</g>",
    '<clipPath id="freeze-1"><path d="M155 423.5H1463V953.752L155 1058.39V423.5Z"/></clipPath>',
    '<g clip-path="url(#freeze-1)">',
    `<path d="M-13.4988 1503.53L397.112 424.731H706.206L1112.27 1503.53H797.116L495.598 586.854H604.69L295.596 1503.53H-13.4988ZM253.171 1321.71V1085.34H856.208V1321.71H253.171Z" fill="${fill}"/>`,
    `<path d="M1219.1 1503.92V425.124H1462.1V1503.92H1219.1Z" fill="${fill}"/>`,
    "</g>",
  ].join(""),
  // The square, less a twentieth, so the logo is drawn that much bigger than its file's margin allows.
  box: { x: 37, y: 37, width: 1466, height: 1466 },
});

/** Safe AI Alliance US's QR code generator (/tools/qr on its address). */
export const freezeQr: QrBrand = {
  address: ALLIANCE_HOSTS[0],
  exampleAddress: ALLIANCE_HOSTS[0],
  exampleLabel: freezeMarch.name,
  logoColours: [
    { name: "Screen blue", logo: freezeLogo("#2B68FF") },
    { name: "Print blue", logo: freezeLogo("#006EB9") },
  ],
  logoName: "Freeze AI logo",
  filePrefix: "freeze-ai-qr",
};
