// Numbered in the component gallery (app/(sites)/(pauseai-uk)/(tools)/gallery/), with the staff interface's kit, whose steps use it most
// (app/(sites)/(pauseai-uk)/(tools)/gallery/_examples/staff-kit.tsx).
import type { Example } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/types";
import Grid, { Card } from "@/app/(staff)/staff/_components/ui/Grid";
import Numbered from "./Numbered";
import StaffPage from "@/app/(staff)/staff/_components/ui/StaffPage";

export const numberedGallery: Example[] = [
  {
    name: "Numbered",
    file: "components/ui/Numbered.tsx",
    variants: [
      {
        label: "Steps going down a page, each a card",
        render: () => (
          <StaffPage as="div">
            <Grid>
              <Card span={6} title={<Numbered n={1}>Choose who</Numbered>} id="example-step-1">
                <p>The first step.</p>
              </Card>
              <Card span={6} title={<Numbered n={2}>Write it</Numbered>} id="example-step-2">
                <p>The second.</p>
              </Card>
            </Grid>
          </StaffPage>
        ),
      },
    ],
  },
];
