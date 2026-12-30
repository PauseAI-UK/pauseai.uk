// The cities of a country that match what's typed in the form's city field on
// PauseAI UK's page for the march (answerCities()).
import type { NextRequest } from "next/server";
import { answerCities } from "@/lib/supporters/cities-route.server";

export function GET(request: NextRequest) {
  return answerCities(request);
}
