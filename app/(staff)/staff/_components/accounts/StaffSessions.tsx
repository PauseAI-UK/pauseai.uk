import { SubmitButton } from "@/components/ui/SubmitButton";
import { Muted } from "@/components/ui/Text";
import type { FormResult } from "@/lib/form-result";
import Tag from "@/components/ui/Tag";
import type { StaffSession } from "@/lib/accounts/auth.server";
import { browserOf, systemOf } from "@/lib/user-agent";
import { Card } from "../ui/Grid";
import { Refusal, ResultForm } from "../ui/ResultForm";
import Rows, { Row } from "../ui/Rows";
import When from "../ui/When";
import styles from "./StaffSessions.module.css";
import { accountsCopy } from "./copy";
import { shellCopy } from "../shell/copy";

const copy = accountsCopy.sessions;

/**
 * Sessions, a card in a column: your own, or, for an admin, a staff
 * member's (`of`). Yours: what they are, then a row each (ui/Rows): the
 * browser and system it began in, as far as they're known, marked if it's
 * this browser's; under them, a dot between each, when it began, when it
 * ends and, if so, that it's kept signed in; and at its right Log out,
 * which ends that one. Under the rows, the button that ends them all, this
 * one included. Each is a POST to the logout route. A staff member's: the
 * same rows without Log out, or that they have none, and under them the
 * button that ends them all, through `of.end`.
 */
export default function StaffSessions({
  sessions,
  ...whose
}: { sessions: StaffSession[] } & (
  | {
      /** The staff member whose sessions they are, and what ends them all. */
      of: { email: string; end: (form: FormData) => Promise<FormResult<never>> };
    }
  | {
      /** For your own: the organisation's name as its staff pages say it (staffNameOf()), which the card names. */
      staffName: string;
    }
)) {
  const of = "of" in whose ? whose.of : undefined;
  const title = of ? accountsCopy.account.sessionsTitle : accountsCopy.me.sessionsTitle;
  return (
    <Card title={title} id="sessions">
      {"of" in whose ? (
        sessions.length === 0 && <Muted>{accountsCopy.account.noSessions}</Muted>
      ) : (
        <p className={styles.intro}>{copy.intro(whose.staffName)}</p>
      )}
      <Rows label={title}>
        {sessions.map((session) => (
          <Row
            key={session.id}
            second={
              <>
                <span className={styles.fact}>
                  {copy.started} <When at={session.startedAt} />
                </span>
                {" · "}
                <span className={styles.fact}>
                  {copy.ends} <When at={session.expiresAt} />
                </span>
                {session.remember && (
                  <>
                    {" · "}
                    <span className={styles.fact}>{copy.kept}</span>
                  </>
                )}
              </>
            }
            end={
              !of && (
                <form method="post" action="/staff/api/logout">
                  <input type="hidden" name="session" value={session.id} />
                  <SubmitButton variant="ghost" size="small" fit>
                    {shellCopy.nav.logout}
                  </SubmitButton>
                </form>
              )
            }
          >
            <span className={styles.name}>
              {[browserOf(session.userAgent), systemOf(session.userAgent)].filter(Boolean).join(" · ") || copy.unknown}
              {session.current && <Tag>{copy.thisBrowser}</Tag>}
            </span>
          </Row>
        ))}
      </Rows>
      {of ? (
        sessions.length > 0 && (
          <ResultForm action={of.end} says={{}}>
            <input type="hidden" name="email" value={of.email} />
            <SubmitButton variant="ghost" size="small" fit>
              {accountsCopy.account.logOutEverywhere}
            </SubmitButton>
            <Refusal />
          </ResultForm>
        )
      ) : (
        <form method="post" action="/staff/api/logout">
          <input type="hidden" name="everywhere" value="1" />
          <SubmitButton variant="ghost" size="small" fit>
            {copy.logOutEverywhere}
          </SubmitButton>
        </form>
      )}
    </Card>
  );
}
