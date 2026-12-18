import type { QrBrand } from "@/lib/collateral/qrBrand";
import type { QrLogo } from "@/lib/collateral/qrShape";
import { ALLIANCE_HOSTS } from "@/lib/site-hosts";
import { freezeMarch } from "./march";

/**
 * The Freeze AI logo, in its blue for screens, on white: the word over the
 * letters, which are cut across by a white line, the part below it a little
 * to the left of the part above.
 */
const FREEZE_LOGO: QrLogo = {
  svg: [
    '<path d="M282.349 318V29H495.833V97.5763H356.232V150.233H471.342V217.993H356.232V318H282.349Z" fill="#2B68FF"/>',
    '<path d="M517.948 318V29H639.998C653.06 29 666.394 30.2246 680.001 32.6737C693.607 35.1229 706.261 39.749 717.963 46.5523C729.664 53.0833 739.053 62.6078 746.128 75.1257C753.203 87.6436 756.741 103.971 756.741 124.109C756.741 136.627 754.836 148.464 751.026 159.621C747.216 170.507 741.093 180.167 732.658 188.603C724.494 197.039 713.609 203.842 700.002 209.013L766.946 318H682.858L627.344 220.442H591.831V318H517.948ZM591.831 155.54H640.406C647.481 155.54 653.604 154.859 658.775 153.499C664.217 152.138 668.707 150.233 672.245 147.784C676.055 145.063 678.912 141.797 680.817 137.987C682.722 134.177 683.674 129.687 683.674 124.517C683.674 116.897 681.77 111.183 677.96 107.373C674.15 103.563 669.116 100.978 662.857 99.6172C656.598 98.2566 649.522 97.5763 641.631 97.5763H591.831V155.54Z" fill="#2B68FF"/>',
    '<path d="M777.548 318V29H995.523V97.5763H851.431V141.661H970.215V206.972H851.431V249.832H995.523V318H777.548Z" fill="#2B68FF"/>',
    '<path d="M1023.75 318V29H1241.72V97.5763H1097.63V141.661H1216.42V206.972H1097.63V249.832H1241.72V318H1023.75Z" fill="#2B68FF"/>',
    '<path d="M1264.15 318V260.037L1405.38 97.5763H1267.82V29H1502.12V86.5551L1361.3 249.832H1499.68V318H1264.15Z" fill="#2B68FF"/>',
    '<path d="M1524.35 318V29H1742.32V97.5763H1598.23V141.661H1717.02V206.972H1598.23V249.832H1742.32V318H1524.35Z" fill="#2B68FF"/>',
    '<clipPath id="freeze-0">',
    '<rect x="-150" y="1076.69" width="2300" height="1650" transform="rotate(-4.57392 -150 1076.69)"/>',
    "</clipPath>",
    '<g clip-path="url(#freeze-0)">',
    '<path d="M222.5 1457.83L633.111 379.031H942.205L1348.27 1457.83H1033.12L731.597 541.154H840.689L531.595 1457.83H222.5ZM489.17 1276.01V1039.64H1092.21V1276.01H489.17Z" fill="#2B68FF"/>',
    '<path d="M1455.1 1458.22V379.424H1698.1V1458.22H1455.1Z" fill="#2B68FF"/>',
    "</g>",
    '<clipPath id="freeze-1">',
    '<rect x="-281.58" y="-568.056" width="2300" height="1650" transform="rotate(-4.57392 -281.58 -568.056)"/>',
    "</clipPath>",
    '<g clip-path="url(#freeze-1)">',
    '<path d="M202.5 1477.03L613.111 398.231H922.205L1328.27 1477.03H1013.12L711.597 560.354H820.689L511.595 1477.03H202.5ZM469.17 1295.21V1058.84H1072.21V1295.21H469.17Z" fill="#2B68FF"/>',
    '<path d="M1435.1 1477.42V398.624H1678.1V1477.42H1435.1Z" fill="#2B68FF"/>',
    "</g>",
    '<line x1="364.951" y1="1032.4" x2="671.751" y2="1007.88" stroke-width="6.261" stroke="white"/>',
    '<line x1="845.751" y1="993.878" x2="1163.65" y2="968.477" stroke-width="6.261" stroke="white"/>',
    '<line x1="1428.85" y1="947.277" x2="1708.05" y2="924.957" stroke-width="6.261" stroke="white"/>',
  ].join(""),
  box: { x: 222.5, y: 29, width: 1519.8, height: 1428.8 },
};

/** Safe AI Alliance US's QR code generator (/tools/qr on its address). */
export const freezeQr: QrBrand = {
  address: ALLIANCE_HOSTS[0],
  exampleAddress: ALLIANCE_HOSTS[0],
  exampleLabel: freezeMarch.name,
  logo: FREEZE_LOGO,
  logoName: "Freeze AI logo",
  filePrefix: "freeze-ai-qr",
};
