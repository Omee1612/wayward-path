import { Suspense } from "react";
import { SosTracker } from "@/components/SosTracker";

export const metadata = { title: "Live SOS · Wayward Path", robots: { index: false } };

export default function SosPage() {
  return (
    <Suspense fallback={<div className="flex-1 bg-concrete" />}>
      <SosTracker />
    </Suspense>
  );
}
