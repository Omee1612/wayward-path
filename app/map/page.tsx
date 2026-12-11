import { Suspense } from "react";
import VigilanceApp from "@/components/VigilanceApp";

export const metadata = { title: "Live map · Wayward Path" };

export default function MapPage() {
  // VigilanceApp reads ?incident= with useSearchParams, which needs a Suspense boundary.
  return (
    <Suspense fallback={<div className="flex-1 animate-pulse bg-[var(--map-bg)]" />}>
      <VigilanceApp />
    </Suspense>
  );
}
