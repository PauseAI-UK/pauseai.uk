import { jobRoute } from "@/lib/jobs/job-route.server";
import { importCivicrm } from "@/lib/jobs/civicrm-import.server";

export const POST = jobRoute("import-civicrm", (by) => importCivicrm(by));
