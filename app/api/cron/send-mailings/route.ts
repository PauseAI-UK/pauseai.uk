import { jobRoute } from "@/lib/jobs/job-route.server";
import { runSending } from "@/lib/jobs/sending.server";

export const POST = jobRoute("send-mailings", (by, request) => runSending(by, request));
