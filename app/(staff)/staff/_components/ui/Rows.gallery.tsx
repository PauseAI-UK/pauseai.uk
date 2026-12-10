// Rows in the component gallery (app/(sites)/(pauseai-uk)/(tools)/gallery/), in the staff interface: its kit (app/(sites)/(pauseai-uk)/(tools)/gallery/_examples/staff-kit.tsx).
import type { Example } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/types";
import { Button } from "@/components/ui/Button";
import Grid, { Card } from "./Grid";
import Rows, { FoldRow, Row } from "./Rows";
import StaffLink from "./StaffLink";
import StaffPage from "./StaffPage";

export const rowsGallery: Example[] = [
  {
    name: "Rows",
    file: "app/(staff)/staff/_components/ui/Rows.tsx",
    variants: [
      {
        label: "In a card: each row's main line, its second line and what ends it, the ends lined up",
        render: () => (
          <StaffPage as="div">
            <Grid>
              <Card span={3} title="Asks" id="rows-asks">
                <Rows>
                  <Row second="Asked on 1 Nov 2026 · set by staff@example.org" end={<strong>Signed</strong>}>
                    <StaffLink href="#statement">The example statement</StaffLink>
                  </Row>
                  <Row second="Asked on 6 Feb 2026" end={<strong>Declined</strong>}>
                    <StaffLink href="#conference">The example conference in Exampleton next spring</StaffLink>
                  </Row>
                  <Row>A row of one line</Row>
                </Rows>
              </Card>
            </Grid>
          </StaffPage>
        ),
      },
    ],
  },
  {
    name: "Row",
    file: "app/(staff)/staff/_components/ui/Rows.tsx",
    variants: [
      {
        label: "With a pair of buttons at its end, which on a phone go under its words (wideEnd)",
        render: () => (
          <StaffPage as="div">
            <Grid>
              <Card span={4} title="What they ask for" id="rows-wide-end">
                <Rows>
                  <Row
                    second="A place at the event · 28 Feb 2027, 18:30"
                    wideEnd
                    end={
                      <>
                        <Button variant="primary">Approve</Button> <Button variant="ghost">Decline</Button>
                      </>
                    }
                  >
                    The example panel
                  </Row>
                </Rows>
              </Card>
            </Grid>
          </StaffPage>
        ),
      },
      {
        label:
          "Led by a date, for things named by their day; in a box too narrow, the words wrap, the date and button don't",
        render: () => (
          <StaffPage as="div">
            <div style={{ width: "20rem" }}>
              <Rows label="Example events">
                <Row
                  lead="16 Oct 2026"
                  second="Exampleton · 9 going"
                  end={
                    <Button variant="ghost" size="small" fit>
                      Edit
                    </Button>
                  }
                >
                  <StaffLink href="#breakfast">Breakfast with the example organisers</StaffLink>
                </Row>
                <Row
                  lead="7 Nov 2026"
                  second="Online · 14 going"
                  end={
                    <Button variant="ghost" size="small" fit>
                      Edit
                    </Button>
                  }
                >
                  <StaffLink href="#meetup">First meet-up</StaffLink>
                </Row>
              </Rows>
            </div>
          </StaffPage>
        ),
      },
    ],
  },
  {
    name: "FoldRow",
    file: "app/(staff)/staff/_components/ui/Rows.tsx",
    variants: [
      {
        label: "Rows that open on more, the first open, a closed one's lines and end at the arrow's right",
        render: () => (
          <StaffPage as="div">
            <Grid>
              <Card span={6}>
                <Rows label="Example people">
                  <FoldRow
                    id="fold-jane"
                    open
                    title={<StaffLink href="#jane">Jane Smith</StaffLink>}
                    second="I'm a parent worried about where AI is heading"
                    end="26 Nov 2026, 10:03"
                  >
                    <p>What the row opens on: here, the rest of what there is to say about Jane.</p>
                  </FoldRow>
                  <FoldRow
                    id="fold-sam"
                    title="Sam"
                    second="Saw you at the march in Exampleton"
                    end="25 Nov 2026, 16:40"
                  >
                    <p>What the second row opens on.</p>
                  </FoldRow>
                </Rows>
              </Card>
            </Grid>
          </StaffPage>
        ),
      },
    ],
  },
];
