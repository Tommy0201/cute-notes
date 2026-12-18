// Emails the person a note or craving is for, right after it is posted.
// Triggered by the notes_notify trigger in Postgres (see supabase/notify.sql).
// Sends through Gmail SMTP on port 465 (Supabase blocks 25 and 587).
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import nodemailer from "npm:nodemailer@6.9.16";
import { createClient } from "npm:@supabase/supabase-js@2.119.2";

const FROM = "ng.phucminh04@gmail.com";
const TO: Record<string, string> = {
  miu: "nminhhang345@gmail.com",   // PMinh -> Miu
  pminh: "tommyminh21@gmail.com",  // Miu -> PMinh
};
const NAME: Record<string, string> = { miu: "Miu", pminh: "PMinh" };
const SITE_URL = Deno.env.get("SITE_URL") ?? ""; // optional: the Vercel link
const MAX_AGE_MS = 15 * 60 * 1000;

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

function buildEmail(n: { from_who: string; to_who: string; kind: string; text: string; hunger: number }) {
  const from = NAME[n.from_who], to = NAME[n.to_who];
  const food = n.kind === "food";
  const subject = food ? `Miu is craving: ${n.text.slice(0, 60)}` : `${from} left you a note`;
  const intro = food ? `Miu just added a craving.` : `${from} just left you a note.`;
  const hearts = food ? `<p style="margin:14px 0 0;color:#a3365c;font-size:18px;letter-spacing:2px">${"&#9829;".repeat(n.hunger)}<span style="color:#e3cbd2">${"&#9829;".repeat(5 - n.hunger)}</span></p>` : "";
  const button = SITE_URL
    ? `<p style="margin:26px 0 0"><a href="${esc(SITE_URL)}" style="background:#5a1d31;color:#fbeef2;text-decoration:none;padding:12px 22px;border-radius:10px;font:500 15px Arial,sans-serif;display:inline-block">Open the note box</a></p>`
    : "";
  const html = `<!doctype html><html><body style="margin:0;background:#f5ecec;padding:28px 12px;font-family:Arial,sans-serif;color:#3a1a24">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="100%" style="max-width:520px" cellpadding="0" cellspacing="0">
<tr><td style="background:#5a1d31;color:#f7e3e8;padding:18px 24px;border-radius:12px 12px 0 0;font:600 22px Georgia,serif">Miu <span style="color:#e8a3b8;font-style:italic">&amp;</span> PMinh</td></tr>
<tr><td style="background:#fffafa;padding:26px 24px 28px;border-radius:0 0 12px 12px">
<p style="margin:0 0 14px;font-size:15px;color:#7a5560">Hi ${to}, ${esc(intro)}</p>
<div style="background:${food ? "#fbf5f4" : "#f8e6ea"};border-radius:8px;padding:20px 22px;border:1px solid #ecd6dc">
<p style="margin:0;font:22px/1.45 Georgia,serif;color:#3a1a24;white-space:pre-wrap">${esc(n.text).replace(/\n/g, "<br>")}</p>${hearts}
<p style="margin:14px 0 0;font-size:13px;color:#7a5560">${food ? "From Miu's cravings" : `With love, ${from}`}</p></div>${button}
</td></tr>
<tr><td style="padding:14px 4px;font-size:12px;color:#9a7882;text-align:center">Sent automatically by your Miu &amp; PMinh note box.</td></tr>
</table></td></tr></table></body></html>`;
  const text = `Hi ${to}, ${intro}\n\n${n.text}\n\n${food ? "From Miu's cravings" : `With love, ${from}`}${SITE_URL ? `\n\nOpen the note box: ${SITE_URL}` : ""}`;
  return { subject, html, text };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json(405, { error: "POST only" });
  let id = "";
  try { id = String((await req.json())?.id ?? ""); } catch { /* ignore */ }
  if (!/^[0-9a-f-]{36}$/i.test(id)) return json(400, { error: "bad id" });

  const pass = Deno.env.get("GMAIL_APP_PASSWORD");
  if (!pass) return json(500, { error: "GMAIL_APP_PASSWORD secret is not set" });

  // Re-read the note from the database: the caller only supplies an id.
  const { data: n, error } = await db.from("notes")
    .select("id,from_who,to_who,kind,text,hunger,at,notified_at,created_at").eq("id", id).maybeSingle();
  if (error) return json(500, { error: error.message });
  if (!n) return json(404, { error: "no such note" });
  if (n.notified_at) return json(200, { skipped: "already sent" });
  // Skips old notes, including one put back with Undo after a delete.
  const now = Date.now();
  if (now - new Date(n.created_at).getTime() > MAX_AGE_MS || now - Number(n.at) > MAX_AGE_MS) return json(200, { skipped: "too old" });
  const to = TO[n.to_who];
  if (!to || n.from_who === n.to_who) return json(200, { skipped: "no recipient" });

  // Claim the note so it is only ever emailed once.
  const { data: claimed } = await db.from("notes").update({ notified_at: new Date().toISOString() })
    .eq("id", id).is("notified_at", null).select("id");
  if (!claimed?.length) return json(200, { skipped: "already sent" });

  try {
    const mail = buildEmail(n);
    const transport = nodemailer.createTransport({
      host: "smtp.gmail.com", port: 465, secure: true, auth: { user: FROM, pass },
    });
    await transport.sendMail({ from: `"Miu & PMinh notes" <${FROM}>`, to, ...mail });
    return json(200, { sent: to });
  } catch (e) {
    await db.from("notes").update({ notified_at: null }).eq("id", id); // allow a retry
    return json(502, { error: String((e as Error)?.message ?? e) });
  }
});
