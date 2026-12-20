import { askGemini, type Message } from "@/lib/ai";
import { buildContext } from "@/lib/ai-context";
import { connect, loadData } from "@/lib/db";

const fail = (error: string, status: number) => Response.json({ error }, { status });

export async function POST(request: Request) {
  // Requiring JSON stops other websites from posting here with a plain form.
  if (!request.headers.get("content-type")?.startsWith("application/json")) return fail("Invalid request.", 415);

  // Only an active team member may ask, and the data is read from the database, not sent by the browser.
  const token = request.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!token) return fail("Please sign in again.", 401);
  const db = connect(token);
  const { data: auth } = await db.auth.getUser(token);
  if (!auth.user) return fail("Please sign in again.", 401);

  const { data: allowed, error: limitError } = await db.rpc("take_chat_turn");
  if (limitError) {
    console.error("Usage limit check failed", limitError);
    return fail("Ask Sales AI is not available. Try again.", 502);
  }
  if (!allowed) return fail("Too many questions. Wait a while and try again.", 429);

  let messages: Message[];
  try {
    const raw = await request.text();
    if (raw.length > 100_000) throw new Error();
    const body = JSON.parse(raw);
    messages = (body.messages as Message[]).slice(-10);
    if (!messages.length || messages.some((m) => typeof m.text !== "string" || m.text.length > 4000)) throw new Error();
  } catch {
    return fail("Invalid request.", 400);
  }

  let context: string;
  try {
    const { users, leads } = await loadData(db);
    const me = users.find((u) => u.authId === auth.user.id && u.active);
    if (!me) return fail("Your account has no access.", 403);
    context = buildContext(leads, users, me.name);
  } catch (error) {
    console.error("Could not load sales data", error);
    return fail("Could not load the sales data. Try again.", 502);
  }

  const result = await askGemini(context, messages);
  return "answer" in result ? Response.json(result) : fail(result.error, result.status);
}
