import { CheckForm } from "@/components/CheckForm";

export const metadata = { title: "Is this real? · Wayward Path" };

export default function CheckPage() {
  return (
    <main className="relative flex-1 overflow-y-auto">
      <div className="relative"><CheckForm /></div>
    </main>
  );
}
