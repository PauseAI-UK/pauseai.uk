import { NextResponse } from "next/server";
import { rehearsal } from "@/lib/server/db.server";

/** A rehearsal on a deploy preview, never merged: what the migration's steps said, and the same through the site's connection. */
export async function GET() {
  return NextResponse.json(await rehearsal());
}
