import Link from "next/link";
import { PAUSECON_SIGN_UP_PATH } from "@/lib/conferences/pausecon-london-2027";
import { m } from "../../_components/classes";

/** The page's button to the sign-up form, in the march's orange. */
export default function SignUpButton() {
  return (
    <Link className={m("btn")} href={PAUSECON_SIGN_UP_PATH}>
      Sign up here
    </Link>
  );
}
