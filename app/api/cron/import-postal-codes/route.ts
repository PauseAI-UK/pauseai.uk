import { jobRoute } from "@/lib/jobs/job-route.server";
import { importPostalCodes } from "@/lib/jobs/postal-codes-import.server";

export const POST = jobRoute("import-postal-codes", (by) => importPostalCodes(by));
