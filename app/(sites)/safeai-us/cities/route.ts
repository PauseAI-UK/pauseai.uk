// The cities of a country that match what's typed in the form's city field
// (answerCities()). In March to Freeze AI's folder, beside its page, as its
// sign-up's route is (../register/route.ts).
import type { NextRequest } from "next/server";
import { answerCities } from "@/lib/supporters/cities-route.server";

export function GET(request: NextRequest) {
  return answerCities(request);
}
