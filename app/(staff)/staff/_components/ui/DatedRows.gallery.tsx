// DatedRows in the component gallery (app/(sites)/(pauseai-uk)/(tools)/gallery/), in the staff interface: its kit (app/(sites)/(pauseai-uk)/(tools)/gallery/_examples/staff-kit.tsx).
import type { Example } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/types";
import { Muted } from "@/components/ui/Text";
import DatedRows, { DatedRow, RowGroup, RowTitle, StandingSentence } from "./DatedRows";
import StaffPage from "./StaffPage";

/** A made-up list: one row not yet begun, then two under a month. */
const list = (
  <DatedRows>
    <RowGroup>
      <DatedRow when="No letters yet" standing={null}>
        <RowTitle href="/staff/supporters/campaigns/stop-the-race">Stop the race</RowTitle>
        <Muted>From supporters</Muted>
      </DatedRow>
    </RowGroup>
    <RowGroup id="example-october" heading="October 2026">
      <DatedRow when="22 Oct" standing={<StandingSentence tone="grey">Sent to 212</StandingSentence>}>
        <RowTitle href="/staff/politicians/mailings/1">Invitation to the winter reception</RowTitle>
        <Muted>PauseAI UK</Muted>
      </DatedRow>
      <DatedRow when="18 Oct" standing={<StandingSentence tone="red">Stopped: 40 of 86 sent</StandingSentence>}>
        <RowTitle
          href="/staff/politicians/mailings/2"
          mark={<span aria-hidden="true">✉</span>}
          after={<Muted>(2 variants)</Muted>}
        >
          Come to the march
        </RowTitle>
        <Muted>Email</Muted>
      </DatedRow>
    </RowGroup>
  </DatedRows>
);

export const datedRowsGallery: Example[] = [
  {
    name: "DatedRows",
    file: "app/(staff)/staff/_components/ui/DatedRows.tsx",
    variants: [{ label: "Rows not yet begun, then a month's", render: () => <StaffPage as="div">{list}</StaffPage> }],
  },
  {
    name: "RowGroup",
    file: "app/(staff)/staff/_components/ui/DatedRows.tsx",
    variants: [
      {
        label: "Under a heading",
        render: () => (
          <StaffPage as="div">
            <RowGroup id="example-group" heading="November 2026">
              <DatedRow when="3 Nov" standing={null}>
                <RowTitle href="/staff/politicians/mailings/3">A mailing</RowTitle>
              </DatedRow>
            </RowGroup>
          </StaffPage>
        ),
      },
    ],
  },
  {
    name: "DatedRow",
    file: "app/(staff)/staff/_components/ui/DatedRows.tsx",
    variants: [
      {
        label: "When, the thing, and how it stands",
        render: () => (
          <StaffPage as="div">
            <ul style={{ margin: 0, padding: 0 }}>
              <DatedRow
                when="27 Feb – 2 Mar 2027"
                standing={<StandingSentence tone="grey">212 going</StandingSentence>}
              >
                <RowTitle href="/staff/outreach/conferences/1">PauseCon 2027</RowTitle>
                <Muted>5 events</Muted>
              </DatedRow>
            </ul>
          </StaffPage>
        ),
      },
    ],
  },
  {
    name: "RowTitle",
    file: "app/(staff)/staff/_components/ui/DatedRows.tsx",
    variants: [
      {
        label: "Alone, and with a mark before it and a note after",
        render: () => (
          <StaffPage as="div">
            <div style={{ display: "grid", gap: "var(--space-2)" }}>
              <RowTitle href="/staff/politicians/mailings/1">Invitation to the winter reception</RowTitle>
              <RowTitle
                href="/staff/politicians/mailings/2"
                mark={<span aria-hidden="true">✉</span>}
                after={<Muted>(2 variants)</Muted>}
              >
                Come to the march
              </RowTitle>
            </div>
          </StaffPage>
        ),
      },
    ],
  },
  {
    name: "StandingSentence",
    file: "app/(staff)/staff/_components/ui/DatedRows.tsx",
    variants: [
      {
        label: "Each tone's dot, and with no dot",
        render: () => (
          <StaffPage as="div">
            <div style={{ display: "grid", gap: "var(--space-2)" }}>
              <StandingSentence tone="grey">Sent to 212</StandingSentence>
              <StandingSentence tone="blue">Scheduled, to 650</StandingSentence>
              <StandingSentence tone="green">Approved, to 430</StandingSentence>
              <StandingSentence tone="red">Rejected by WhatsApp</StandingSentence>
              <StandingSentence>Sending: 212 of 650 sent</StandingSentence>
            </div>
          </StaffPage>
        ),
      },
    ],
  },
];
