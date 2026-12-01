import { jobRoute } from "@/lib/jobs/job-route.server";
import { importBodyCounts } from "@/lib/politicians/imports.server";

export const POST = jobRoute("import-ni-assembly", (by) => importBodyCounts("ni-assembly", by));
