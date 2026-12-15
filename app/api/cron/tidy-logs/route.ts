import { jobRoute } from "@/lib/jobs/job-route.server";
import { runTidying } from "@/lib/jobs/log-retention.server";

export const POST = jobRoute("tidy-logs", (by, request) => runTidying(by, request));
