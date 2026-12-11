import { NextResponse } from "next/server";
import { now } from "@/lib/now";
import { HEALTH_HTTP_STATUS, isHealthGroup } from "@/lib/oversight/health";
import { checkHealth } from "@/lib/oversight/health.server";

/**
 * One group of health checks, such as /api/health/product/replies, for an
 * outside monitor: 200 when every check in it is good, 503 when any is bad,
 * with what each found (lib/oversight/health.ts), of the organisation whose
 * address it's asked at. 404 for a group with none of its checks. Anyone
 * can ask.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ kind: string; group: string }> }) {
  const { kind, group } = await params;
  const name = `${kind}/${group}`;
  const at = now();
  const found = isHealthGroup(name) ? await checkHealth(name, at) : undefined;
  if (!found) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(
    { ...found, checkedAt: at.toISOString() },
    { status: HEALTH_HTTP_STATUS[found.status], headers: { "Cache-Control": "no-store" } },
  );
}

export { GET as HEAD };
