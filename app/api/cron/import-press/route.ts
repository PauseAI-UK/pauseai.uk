import { jobRoute } from "@/lib/jobs/job-route.server";
import { runPressSurvey } from "@/lib/press/survey.server";

export const POST = jobRoute("import-press", (by, request) => runPressSurvey(by, request));
