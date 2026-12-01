import { staffVocabulary } from "@/lib/staff-vocabulary";
import Badge from "./Badge";

/**
 * That something waits as a notification for someone to deal with, in the
 * pill the sidebar counts it in: orange if it's theirs, grey if it's
 * someone else's.
 */
export default function Waiting({ whose }: { whose: "yours" | "others" }) {
  return <Badge tone={whose === "yours" ? "orange" : "grey"}>{staffVocabulary.waiting}</Badge>;
}
