import { AboutContent } from "@/components/AboutContent";

export const metadata = { title: "About · Wayward Path" };

export default function AboutPage() {
  return (
    <main className="relative flex-1 overflow-y-auto">
      <div className="relative"><AboutContent /></div>
    </main>
  );
}
