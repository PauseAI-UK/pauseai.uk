import { jobRoute } from "@/lib/jobs/job-route.server";
import { importBodyCounts } from "@/lib/politicians/imports.server";

export const POST = jobRoute("import-senedd", (by) => importBodyCounts("senedd", by));
