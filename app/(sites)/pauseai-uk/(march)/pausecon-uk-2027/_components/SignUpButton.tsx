import Link from "next/link";
import { PAUSECON_SIGN_UP_PATH } from "@/lib/conferences/pausecon-uk-2027";
import { m } from "../../../../_components/classes";

/** The page's button to the sign-up form, in the march's orange: `small` in the bar that follows the page down. */
export default function SignUpButton({ small = false }: { small?: boolean }) {
  return (
    <Link className={m(small ? "btn btn-small" : "btn")} href={PAUSECON_SIGN_UP_PATH}>
      Sign up here
    </Link>
  );
}
