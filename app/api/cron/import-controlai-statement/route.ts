import { jobRoute } from "@/lib/jobs/job-route.server";
import { importControlAiStatement } from "@/lib/jobs/controlai-statement-import.server";

export const POST = jobRoute("import-controlai-statement", (by) => importControlAiStatement(by));
