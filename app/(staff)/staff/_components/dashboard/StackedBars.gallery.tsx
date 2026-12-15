// StackedBars in the component gallery (app/(sites)/pauseai-uk/(tools)/gallery/), in the staff admin and accounts group (app/(sites)/pauseai-uk/(tools)/gallery/_examples/staff-admin.tsx).
import type { Example } from "@/app/(sites)/pauseai-uk/(tools)/gallery/_components/types";
import StackedBars from "./StackedBars";
import { exampleDashboard } from "./StaffDashboard.examples";
import StaffPage from "../ui/StaffPage";

/** A part for each of the eight colours (StackedBars.module.css), named by its place. */
const EVERY_PART = Array.from({ length: 8 }, (_, place) => ({ key: `part-${place}`, label: `Part ${place + 1}` }));

export const stackedBarsGallery: Example[] = [
  {
    name: "StackedBars",
    file: "app/(staff)/staff/_components/dashboard/StackedBars.tsx",
    variants: [
      {
        label: "Eight weeks of new supporters by their earliest source: point at a bar for what it holds",
        render: () => (
          <StaffPage as="div">
            <div style={{ maxWidth: "24rem" }}>
              <StackedBars
                name="New supporters, the last eight weeks"
                parts={[
                  { key: "luma", label: "Luma" },
                  { key: "civicrm", label: "Member" },
                  { key: "email-your-mp", label: "Letter" },
                ]}
                bars={exampleDashboard.supportersBySource.map((point) => ({
                  counts: point.sources,
                  title: `From ${point.from.toISOString().slice(0, 10)}: ${point.count}`,
                }))}
                from={exampleDashboard.supportersBySource[0].from.toISOString().slice(0, 10)}
                to={exampleDashboard.asOf.toISOString().slice(0, 10)}
              />
            </div>
          </StaffPage>
        ),
      },
      {
        label: "Every colour a part can have, one part a colour, in their order",
        render: () => (
          <StaffPage as="div">
            <div style={{ maxWidth: "24rem" }}>
              <StackedBars
                name="Every part's colour"
                parts={EVERY_PART}
                bars={[3, 5, 4].map((n) => ({
                  counts: Object.fromEntries(EVERY_PART.map(({ key }) => [key, n])),
                  title: `${n} of each`,
                }))}
                from="2026-11-01"
                to="2026-11-15"
              />
            </div>
          </StaffPage>
        ),
      },
    ],
  },
];
