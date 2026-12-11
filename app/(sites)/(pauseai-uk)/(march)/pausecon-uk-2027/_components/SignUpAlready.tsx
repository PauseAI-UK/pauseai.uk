import Link from "next/link";
import { PAUSECON_PATH } from "@/lib/conferences/pausecon-uk-2027";
import { pauseConSignupCopy as copy } from "@/lib/content/pauseai-uk/pausecon-signup";
import { m } from "../../../../_components/classes";

/** What the form's page shows, in the form's place, to someone whose email has signed up already: how to change it. */
export default function SignUpAlready() {
  return (
    <div className={m("signup")}>
      <h2 className={m("subheading")}>{copy.already.title}</h2>
      <p>
        {copy.already.body}{" "}
        <a className={m("text-link")} href={`mailto:${copy.already.email}`}>
          {copy.already.email}
        </a>
        .
      </p>
      <p>
        <Link className={m("text-link")} href={PAUSECON_PATH}>
          {copy.done.back}
        </Link>
      </p>
    </div>
  );
}
