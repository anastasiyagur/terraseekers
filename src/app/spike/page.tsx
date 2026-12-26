// SPIKE: throwaway Street View test (Phase 0.5). Delete before starting Phase 1.
import { notFound } from "next/navigation";
import { StreetViewSpike } from "./StreetViewSpike";

export default function SpikePage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <StreetViewSpike />;
}
