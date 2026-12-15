import type { SignupKind } from "@/lib/supporters/signup-csv";
import ChoiceCards from "../ui/ChoiceCards";
import SignupKindIcon from "./SignupKindIcon";
import { supportersCopy } from "./copy";

const copy = supportersCopy.signupUpload.kind;

/**
 * What an upload is of, of the `kinds` the organisation offers: a large
 * button each (ChoiceCards), its icon at the left, its name and what the
 * file is. `value` is null until one is picked.
 */
export default function SignupKindChoice({
  kinds,
  value,
  onChange,
}: {
  kinds: readonly SignupKind[];
  value: SignupKind | null;
  onChange: (kind: SignupKind) => void;
}) {
  return (
    <ChoiceCards
      label={copy.label}
      options={kinds.map((kind) => ({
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
