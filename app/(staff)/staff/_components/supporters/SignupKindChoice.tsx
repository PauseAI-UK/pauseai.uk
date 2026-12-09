import { SIGNUP_KINDS, type SignupKind } from "@/lib/supporters/signup-csv";
import ChoiceCards from "../ui/ChoiceCards";
import SignupKindIcon from "./SignupKindIcon";
import { supportersCopy } from "./copy";

const copy = supportersCopy.signupUpload.kind;

/**
 * What an upload is of, paper sign-ups or a WhatsApp group: a large button
 * each (ChoiceCards), its icon at the left, its name and what the file is.
 * `value` is null until one is picked.
 */
export default function SignupKindChoice({
  value,
  onChange,
}: {
  value: SignupKind | null;
  onChange: (kind: SignupKind) => void;
}) {
  return (
    <ChoiceCards
      label={copy.label}
      options={SIGNUP_KINDS.map((kind) => ({
        value: kind,
        name: copy[kind],
        about: copy.about[kind],
        icon: <SignupKindIcon kind={kind} size={40} />,
      }))}
      value={value}
      onChange={onChange}
    />
  );
}
