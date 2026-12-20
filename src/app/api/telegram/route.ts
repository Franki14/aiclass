// Telegram calls this each time someone messages the bot.
import { timingSafeEqual } from "node:crypto";
import { adminDb, reply } from "@/lib/telegram-bot";

export const maxDuration = 60;

type Update = { update_id: number; message?: { text?: string; chat: { id: number; type: string }; from?: { first_name?: string; last_name?: string; username?: string } } };

function fromTelegram(request: Request) {
  const expected = Buffer.from(process.env.TELEGRAM_WEBHOOK_SECRET ?? "");
  const given = Buffer.from(request.headers.get("x-telegram-bot-api-secret-token") ?? "");
  return expected.length > 0 && expected.length === given.length && timingSafeEqual(expected, given);
}

async function send(chatId: number, text: string) {
  // Telegram takes about 4000 characters per message: split between entries.
  const parts: string[] = [];
  for (const block of text.split("\n\n")) {
    if (parts.length && parts[parts.length - 1].length + block.length < 3900) parts[parts.length - 1] += `\n\n${block}`;
    else parts.push(block.slice(0, 3900));
  }
  for (const part of parts) {
    const response = await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text: part }),
    });
    if (!response.ok) console.error("Telegram send failed", response.status);
  }
}

export async function POST(request: Request) {
  if (!process.env.TELEGRAM_BOT_TOKEN || !process.env.TELEGRAM_TEAM_CODE || !process.env.SUPABASE_SECRET_KEY)
    return new Response("Bot is not set up.", { status: 503 });
  if (!fromTelegram(request)) return new Response("Forbidden", { status: 403 });

  const update = (await request.json().catch(() => null)) as Update | null;
  const message = update?.message;
  // Private chats only, so customer data is never posted into a group.
  if (!message?.text || message.chat.type !== "private") return Response.json({ ok: true });

  try {
    const from = {
      name: [message.from?.first_name, message.from?.last_name].filter(Boolean).join(" "),
      username: message.from?.username ?? "",
    };
    const answer = await reply(adminDb(), message.chat.id, update!.update_id, message.text, from);
    if (answer) await send(message.chat.id, answer);
  } catch (error) {
    console.error("Telegram bot failed", error);
    await send(message.chat.id, "Something went wrong. Please try again.").catch(() => {});
  }
  // Always 200, or Telegram keeps sending the same message again.
  return Response.json({ ok: true });
}
