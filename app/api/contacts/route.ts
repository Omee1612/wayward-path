import { BOT_USERNAME, isUserId, linkCode, linkedContacts, telegramEnabled } from "@/lib/sos";

/** GET /api/contacts?user=<device id> — the Telegram link to share with contacts, and who has linked so far. */
export async function GET(req: Request) {
  const user = new URL(req.url).searchParams.get("user");
  if (!isUserId(user)) return Response.json({ error: "user required" }, { status: 400 });
  const code = linkCode(user);
  const bot = BOT_USERNAME();
  const contacts = telegramEnabled() ? await linkedContacts(user) : [];
  return Response.json({
    telegram: telegramEnabled() && !!bot,
    link: bot ? `https://t.me/${bot}?start=${code}` : null,
    contacts: contacts.map((c) => ({ name: c.name })),
  });
}
