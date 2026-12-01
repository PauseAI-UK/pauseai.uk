import { jobRoute } from "@/lib/jobs/job-route.server";
import { readGmail } from "@/lib/jobs/gmail-reading.server";

export const POST = jobRoute("read-gmail", (by, request) => readGmail(by, request));
