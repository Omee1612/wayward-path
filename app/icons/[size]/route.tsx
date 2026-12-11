import { ImageResponse } from "next/og";

/** PWA icons rendered on demand: /icons/192 and /icons/512 — the green road-sign logo. */
export async function GET(_req: Request, ctx: { params: Promise<{ size: string }> }) {
  const { size } = await ctx.params;
  const px = size === "512" ? 512 : 192;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#0b5d4b" }}>
        <svg width={px} height={px} viewBox="0 0 40 40">
          <rect x="4" y="4" width="32" height="32" rx="4" fill="none" stroke="#ffffff" strokeWidth="2" />
          <path d="M11 29 L17 22 L22 25 L29 12" fill="none" stroke="#ffc928" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="11" cy="29" r="2.6" fill="#ffffff" />
          <circle cx="29" cy="12" r="3.4" fill="#ffc928" stroke="#14211d" strokeWidth="1.4" />
        </svg>
      </div>
    ),
    { width: px, height: px },
  );
}
