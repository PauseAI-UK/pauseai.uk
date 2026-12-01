import { jobRoute } from "@/lib/jobs/job-route.server";
import { importEdm } from "@/lib/jobs/edm-import.server";

export const POST = jobRoute("import-edm", (by) => importEdm(by));
