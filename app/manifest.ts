import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Wayward Path · সত্যপথ",
    short_name: "Wayward Path",
    description: "Verified crime & accident map, safe routes, and offline SOS for Bangladesh.",
    start_url: "/map", // installed app opens straight to the map + SOS
    display: "standalone",
    background_color: "#e9ece8",
    theme_color: "#0b5d4b",
    lang: "bn",
    icons: [
      { src: "/icons/192", sizes: "192x192", type: "image/png" },
      { src: "/icons/512", sizes: "512x512", type: "image/png" },
      { src: "/icons/512", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
