import { jobRoute } from "@/lib/jobs/job-route.server";
import { importLuma } from "@/lib/events/luma-import.server";

export const POST = jobRoute("import-luma", (by) => importLuma(by));
