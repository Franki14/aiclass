// Adds, edits and deletes team members and their logins. Only an active Sales Manager may call it.
// verify_jwt is off in config because the caller's token is checked here, with the role.
import { createClient } from "@supabase/supabase-js";

const ROLES = ["Sales Manager", "Sales Executive", "Sales Admin"];
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (status: number, error?: string) => Response.json(error ? { error } : { ok: true }, { status, headers: cors });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
  const token = req.headers.get("Authorization")?.replace(/^Bearer /, "") ?? "";
  const { data: auth } = await admin.auth.getUser(token);
  if (!auth.user) return reply(401, "Please sign in again.");
  const { data: me } = await admin.from("team_members").select("id, role, active").eq("auth_user_id", auth.user.id).maybeSingle();
  if (!me?.active || me.role !== "Sales Manager") return reply(403, "Only a Sales Manager can manage users.");

  const body = await req.json().catch(() => null);

  if (body?.action === "delete") {
    if (body.id === me.id) return reply(400, "You cannot delete your own account.");
    const { data: user } = await admin.from("team_members").select("auth_user_id").eq("id", body.id).maybeSingle();
    if (!user) return reply(404, "User not found.");
    const { count } = await admin.from("leads").select("id", { count: "exact", head: true }).eq("owner_id", body.id);
    if (count) {
      if (!body.heirId || body.heirId === body.id) return reply(400, "Choose who takes over their leads.");
      const { error } = await admin.from("leads").update({ owner_id: body.heirId }).eq("owner_id", body.id);
      if (error) return reply(400, error.message);
    }
    const { error } = await admin.from("team_members").delete().eq("id", body.id);
    if (error) return reply(400, error.message);
    if (user.auth_user_id) {
      const { error } = await admin.auth.admin.deleteUser(user.auth_user_id);
      if (error) return reply(500, `User removed, but their login could not be deleted: ${error.message}`);
    }
    return reply(200);
  }

  if (body?.action !== "save") return reply(400, "Invalid request.");

  const id: string | undefined = body.id || undefined;
  const name = String(body.name ?? "").trim();
  const email = String(body.email ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");
  if (!name || !email.includes("@")) return reply(400, "Name and email are required.");
  if (!ROLES.includes(body.role)) return reply(400, "Unknown role.");
  if (password && password.length < 8) return reply(400, "Password needs at least 8 characters.");

  const existing = id ? (await admin.from("team_members").select("auth_user_id").eq("id", id).maybeSingle()).data : null;
  if (id && !existing) return reply(404, "User not found.");
  const { data: others } = await admin.from("team_members").select("id, email");
  if (others?.some((u) => u.id !== id && u.email.toLowerCase() === email)) return reply(400, "Another user already has this email.");

  let authId: string | null = existing?.auth_user_id ?? null;
  let createdId: string | null = null;
  if (authId) {
    const { error } = await admin.auth.admin.updateUserById(authId, { email, email_confirm: true, ...(password && { password }) });
    if (error) return reply(400, error.message);
  } else if (password) {
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (error) return reply(400, error.message);
    authId = createdId = data.user.id;
  }

  const row = {
    name,
    email,
    phone: String(body.phone ?? "").trim(),
    auth_user_id: authId,
    // Your own role and status are locked so you cannot lock yourself out.
    ...(id === me.id ? {} : { role: body.role, active: body.active !== false }),
  };
  const { error } = id ? await admin.from("team_members").update(row).eq("id", id) : await admin.from("team_members").insert(row);
  if (error) {
    if (createdId) await admin.auth.admin.deleteUser(createdId);
    return reply(400, error.message);
  }
  return reply(200);
});
