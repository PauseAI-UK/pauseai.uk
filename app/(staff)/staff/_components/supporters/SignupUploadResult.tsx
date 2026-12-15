import type { Organisation } from "@/lib/organisations";
import Table from "@/components/ui/Table";
import Tag from "@/components/ui/Tag";
import type { getSignupUpload, SignupUploadPerson, SignupUploadSummary } from "@/lib/supporters/signup-uploads.server";
import { SIGNUP_KIND, signupFields, signupUploadPath, type SignupKind } from "@/lib/supporters/signup-csv";
import { signupFieldLabel } from "./SignupUploadHelp";
import { staffDateOfDay, staffTime } from "@/lib/staff-time";
import { Muted } from "@/components/ui/Text";
import { monthsAndYears } from "@/lib/dated-groups";
import Counts from "../ui/Counts";
import Empty from "../ui/Empty";
import Grid, { Card, spanClass } from "../ui/Grid";
import { eventHref } from "@/lib/staff-sections";
import PageHead from "../ui/PageHead";
import SignupKindIcon from "./SignupKindIcon";
import { LumaReading } from "./SignupUploadPreview";
import StaffLink from "../ui/StaffLink";
import styles from "./SignupUpload.module.css";
import { phoneWords } from "@/lib/phone";
import { supportersCopy } from "./copy";
import { StaffSentence } from "../ui/StaffMember";

const copy = supportersCopy.signupUpload;
const words = copy.result;

/**
 * What an import did for a person, kept as it did it, in the preview's
 * lozenges: already imported or already a supporter, what came of the event,
 * and their permission to contact them, which a new entry gives: a WhatsApp
 * member's to newsletter texts alone, and a bulk upload's to email alone.
 */
function Happened({ person, kind }: { person: SignupUploadPerson; kind: SignupKind }) {
  const said = copy.preview.happens;
  return (
    <span className={styles.lozenges}>
      {!person.newEntry && <Tag>{said.alreadyImported}</Tag>}
      {person.newEntry && person.known && <Tag tone="blue">{said.known[person.known]}</Tag>}
      {person.luma === "going" && <Tag>{said.going}</Tag>}
      {person.luma && person.luma !== "going" && (
        <Tag tone={person.luma === "added" ? "green" : "red"}>{words.luma[person.luma]}</Tag>
      )}
      {person.newEntry && kind === "whatsapp" && <Tag tone="green">{said.texts}</Tag>}
      {person.newEntry && kind !== "whatsapp" && <Tag tone="green">{said.mailing}</Tag>}
      {person.newEntry && kind === "paper" && person.phone && <Tag tone="green">{said.phone}</Tag>}
    </span>
  );
}

/**
 * The head of an upload's page: its file, and under it what came of it, who
 * did it, and what it was: when and where the forms were collected and their
 * event, a bulk upload's date, description and event, or the WhatsApp group.
 */
export function SignupUploadHead({
  upload,
  organisation,
}: {
  upload: SignupUploadSummary;
  organisation: Organisation;
}) {
  const whatsapp = upload.kind === "whatsapp";
  // The note's words: a bulk upload's description, or where paper forms were collected.
  const note = upload.kind === "bulk" ? words.bulk.note : words.note;
  return (
    <PageHead
      facts={[
        words.summary(upload.imported, upload.heldBack),
        <StaffSentence
          key="by"
          words={(who) => words.by(who, staffTime(upload.uploadedAt, organisation))}
          email={upload.uploadedBy}
        />,
        SIGNUP_KIND[upload.kind].dated && words.signedOn(staffDateOfDay(upload.signedOn, organisation)),
        upload.eventName && (
          <>
            {words.event} <StaffLink href={eventHref(upload.eventId!)}>{upload.eventName}</StaffLink>
          </>
        ),
        upload.note && (whatsapp ? words.group(upload.note) : note(upload.note)),
      ]}
    >
      {words.title(upload.filename)}
    </PageHead>
  );
}

/** What an upload did: each person still held from it, with what Luma said; a WhatsApp member by their name and number alone. */
export default function SignupUploadResult({
  upload,
  organisation,
}: {
  upload: NonNullable<Awaited<ReturnType<typeof getSignupUpload>>>;
  organisation: Organisation;
}) {
  const whatsapp = upload.kind === "whatsapp";
  // A bulk upload takes no number.
  const phones = signupFields(upload.kind, organisation.country).includes("phone");
  // The town's column is there for an upload whose file gave one.
  const towns = upload.people.some((person) => person.city);
  return (
    <Grid>
      <Card span={6}>
        {upload.lumaReading && <LumaReading />}
        {upload.people.length === 0 ? (
          <Empty>{words.none}</Empty>
        ) : (
          <Table>
            <thead>
              <tr>
                <th>{words.columns.person}</th>
                {!whatsapp && <th>{copy.help.fields.email.label}</th>}
                {phones && <th>{words.columns.phone}</th>}
                {!whatsapp && <th>{signupFieldLabel("postcode", organisation)}</th>}
                {towns && <th>{copy.help.fields.town.label}</th>}
                <th>{words.columns.happened}</th>
              </tr>
            </thead>
            <tbody>
              {upload.people.map((person) => (
                <tr key={person.entryId}>
                  <td>
                    {person.supporterId ? (
                      <StaffLink href={`/staff/supporters/people/${person.supporterId}`}>
                        {person.name || supportersCopy.supporters.noName}
                      </StaffLink>
                    ) : (
                      person.name
                    )}
                  </td>
                  {!whatsapp && <td className={styles.email}>{person.email}</td>}
                  {phones && (
                    <td className={styles.nowrap}>{person.phone && phoneWords(person.phone, organisation.country)}</td>
                  )}
                  {!whatsapp && <td>{person.postcode}</td>}
                  {towns && <td>{person.city}</td>}
                  <td className={styles.happens}>
                    <Happened person={person} kind={upload.kind} />
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </Grid>
  );
}

/** An upload's date: the day and month, and the year too if it isn't this one's. */
function UploadDay({ day, year, organisation }: { day: string; year: string; organisation: Organisation }) {
  return <>{staffDateOfDay(day, organisation, year)}</>;
}

/**
 * The uploads so far, as the mailings are listed: under their months, then
 * years, by the date on the forms, newest first, each a row of that date, its
 * note leading to what it did over its file, event and who uploaded it, and
 * how many it imported and held back. Or that there are none yet.
 */
export function SignupUploadsList({
  uploads,
  now,
  organisation,
}: {
  uploads: SignupUploadSummary[];
  now: string;
  organisation: Organisation;
}) {
  const heads = copy.uploads;
  if (uploads.length === 0) return <Empty>{heads.none}</Empty>;
  const year = now.slice(0, 4);
  return (
    <Grid>
      <div className={spanClass(6)}>
        {monthsAndYears(uploads, (upload) => upload.signedOn, new Date(now), organisation).map((group) => (
          <section key={group.key} aria-labelledby={`uploads-${group.key}`}>
            <h2 id={`uploads-${group.key}`}>{group.heading}</h2>
            <ul className={styles.rows}>
              {group.items.map((upload) => {
                const href = signupUploadPath(upload.id);
                return (
                  <li key={upload.id} className={styles.row}>
                    <span className={styles.when}>
                      <UploadDay organisation={organisation} day={upload.signedOn} year={year} />
                    </span>
                    <span className={styles.what}>
                      <StaffLink href={href} className={styles.rowTitle}>
                        {upload.note ?? upload.filename}
                      </StaffLink>
                      <Muted>
                        <span className={styles.kind}>
                          <SignupKindIcon kind={upload.kind} />
                          {copy.kind[upload.kind]}
                        </span>
                        {" · "}
                        {upload.filename}
                        {upload.eventName && (
                          <>
                            {" · "}
                            <StaffLink href={eventHref(upload.eventId!)}>{upload.eventName}</StaffLink>
                          </>
                        )}
                        {" · "}
                        <StaffSentence words={heads.by} email={upload.uploadedBy} />
                      </Muted>
                    </span>
                    <Counts
                      small
                      counts={[
                        { key: "imported", n: upload.imported, label: heads.imported, href, tone: "green" },
                        { key: "held", n: upload.heldBack, label: heads.heldBack, href, tone: "red" },
                      ]}
                    />
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </Grid>
  );
}
