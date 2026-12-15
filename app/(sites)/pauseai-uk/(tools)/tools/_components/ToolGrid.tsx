import { IndexCard } from "@/components/tools/CardIndex";

export interface Tool {
  href: string;
  title: string;
  description: string;
}

export const TOOLS: Tool[] = [
  {
    href: "/tools/collateral",
    title: "Collateral maker",
    description:
      "Make PauseAI UK branded flyers, posters, event and social media images, and photo carousels. Pick a format and a style, add your text, photo and QR codes, then download a PNG, plus a print-ready PDF for flyers and posters.",
  },
  {
    href: "/tools/qr",
    title: "QR code generator",
    description:
      "Make a QR code for any web address, with an optional PauseAI pause symbol in the middle. Download it as a PNG or an SVG.",
  },
];

// A card per tool.
export default function ToolGrid() {
  return TOOLS.map((tool) => (
    <IndexCard key={tool.href} href={tool.href} title={tool.title} cta="Open →">
      <p>{tool.description}</p>
    </IndexCard>
  ));
}
