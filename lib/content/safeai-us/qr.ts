import type { QrBrand } from "@/lib/collateral/qrBrand";
import type { QrLogo } from "@/lib/collateral/qrShape";
import { ALLIANCE_HOSTS } from "@/lib/site-hosts";
import { freezeMarch } from "./march";

/**
 * The Freeze AI logo in one colour: the word over the letters, which are cut
 * across by a thin gap, the part below it a little to the left of the part
 * above.
 */
const freezeLogo = (fill: string): QrLogo => ({
  svg: [
    `<path d="M66.3489 296V7.00001H279.833V75.5763H140.232V128.233H255.342V195.993H140.232V296H66.3489Z" fill="${fill}"/>`,
    `<path d="M301.948 296V7.00001H423.998C437.06 7.00001 450.394 8.22458 464.001 10.6737C477.607 13.1229 490.261 17.749 501.963 24.5523C513.664 31.0833 523.053 40.6078 530.128 53.1257C537.203 65.6436 540.741 81.9713 540.741 102.109C540.741 114.627 538.836 126.464 535.026 137.621C531.216 148.507 525.093 158.167 516.658 166.603C508.494 175.039 497.609 181.842 484.002 187.013L550.946 296H466.858L411.344 198.442H375.831V296H301.948ZM375.831 133.54H424.406C431.481 133.54 437.604 132.859 442.775 131.499C448.217 130.138 452.707 128.233 456.245 125.784C460.055 123.063 462.912 119.797 464.817 115.987C466.722 112.177 467.674 107.687 467.674 102.517C467.674 94.8974 465.77 89.1827 461.96 85.3729C458.15 81.5631 453.116 78.9779 446.857 77.6172C440.598 76.2566 433.522 75.5763 425.631 75.5763H375.831V133.54Z" fill="${fill}"/>`,
    `<path d="M561.548 296V7.00001H779.523V75.5763H635.431V119.661H754.215V184.972H635.431V227.832H779.523V296H561.548Z" fill="${fill}"/>`,
    `<path d="M807.749 296V7.00001H1025.72V75.5763H881.632V119.661H1000.42V184.972H881.632V227.832H1025.72V296H807.749Z" fill="${fill}"/>`,
    `<path d="M1048.15 296V238.037L1189.38 75.5763H1051.82V7.00001H1286.12V64.5551L1145.3 227.832H1283.68V296H1048.15Z" fill="${fill}"/>`,
    `<path d="M1308.35 296V7.00001H1526.32V75.5763H1382.23V119.661H1501.02V184.972H1382.23V227.832H1526.32V296H1308.35Z" fill="${fill}"/>`,
    '<clipPath id="freeze-0"><path d="M6 1028.09L1483 909.934V1437H6V1028.09Z"/></clipPath>',
    '<g clip-path="url(#freeze-0)">',
    `<path d="M6.50117 1435.83L417.112 357.031H726.206L1132.27 1435.83H817.116L515.598 519.154H624.69L315.596 1435.83H6.50117ZM273.171 1254.01V1017.64H876.208V1254.01H273.171Z" fill="${fill}"/>`,
    `<path d="M1239.1 1436.22V357.424H1482.1V1436.22H1239.1Z" fill="${fill}"/>`,
    "</g>",
    '<clipPath id="freeze-1"><path d="M155 375H1463V905.252L155 1009.89V375Z"/></clipPath>',
    '<g clip-path="url(#freeze-1)">',
    `<path d="M-13.4988 1455.03L397.112 376.231H706.206L1112.27 1455.03H797.116L495.598 538.354H604.69L295.596 1455.03H-13.4988ZM253.171 1273.21V1036.84H856.208V1273.21H253.171Z" fill="${fill}"/>`,
    `<path d="M1219.1 1455.42V376.624H1462.1V1455.42H1219.1Z" fill="${fill}"/>`,
    "</g>",
  ].join(""),
  box: { x: 6.5, y: 7, width: 1519.8, height: 1429.2 },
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
  captionFonts: { label: "headline", link: "headline" },
  filePrefix: "freeze-ai-qr",
};
