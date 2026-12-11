import { notFound } from "next/navigation";

// Any address under the treaty's page that's no file of its own, and so every
// address of AI Treaty Now's that isn't its own (proxy.ts): the treaty's 404
// (../not-found.tsx).
export default function Missing() {
  notFound();
}
