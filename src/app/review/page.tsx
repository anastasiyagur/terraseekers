// Local curator tool for approving locations. Disabled in production.
import { notFound } from "next/navigation";
import { LocationReview } from "./LocationReview";

export default function ReviewPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <LocationReview />;
}
