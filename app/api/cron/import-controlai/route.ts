import { jobRoute } from "@/lib/jobs/job-route.server";
import { importControlAiLetter } from "@/lib/jobs/controlai-import.server";

export const POST = jobRoute("import-controlai", (by) => importControlAiLetter(by));
