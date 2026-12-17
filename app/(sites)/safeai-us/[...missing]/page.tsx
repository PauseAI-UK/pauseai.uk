import { notFound } from "next/navigation";

// Any address under the march's page that's no file of its own, and so every
// address of Safe AI Alliance US's that isn't its own (proxy.ts): the march's 404
// (../not-found.tsx).
export default function Missing() {
  notFound();
}
