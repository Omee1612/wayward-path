import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Anek_Bangla } from "next/font/google";
import { Header } from "@/components/Header";
import { SosPanel } from "@/components/SosPanel";
import { RegisterSW } from "@/components/RegisterSW";
import { VoiceButton } from "@/components/VoiceButton";
import { Toaster } from "@/components/ui";
import { I18nProvider } from "@/lib/i18n";
import "./globals.css";

// One family for Bangla and English.
const anek = Anek_Bangla({ variable: "--font-anek", subsets: ["bengali", "latin"], axes: ["wdth"] });

export const metadata: Metadata = {
  title: "Wayward Path · সত্যপথ",
  description: "AI reads Bangladesh's news and social media, verifies incidents, and plans routes that stay safe at the hour you travel.",
};

export const viewport: Viewport = { themeColor: "#f7f6f3", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="bn" className={`${anek.variable} h-full antialiased`}>
      <body className="flex h-full flex-col overflow-hidden">
        <I18nProvider>
          {/* Header reads the pathname; on dynamic routes that must stream, so give it a same-height placeholder. */}
          <Suspense fallback={<div className="h-16 shrink-0 border-b border-stone bg-card" />}>
            <Header />
          </Suspense>
          {children}
          <Suspense fallback={null}>
            <VoiceButton />
          </Suspense>
          <SosPanel />
          <Toaster />
          <RegisterSW />
        </I18nProvider>
      </body>
    </html>
  );
}
