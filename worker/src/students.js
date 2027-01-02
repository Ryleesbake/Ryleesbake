// Student emails that send themselves:
//   1. "A small favor?" (review request) the day after every class.
//   2. "Come bake with me again?" (201 invite) on the dates in INVITES,
//      only to people who finished a 101 and have never taken or booked a 201.
// Off until the RESEND_API_KEY, MAILING_ADDRESS and PAST_STUDENTS Secrets exist.
import { square } from "./square.js";
import { esc, reviewHtml, inviteHtml } from "./templates.js";

const TZ = "America/New_York";
const SITE = "https://ryleesbake.com";
const FIRST_REVIEW = "2027-01-16"; // earlier students were emailed by hand from Gmail

// 201 class date: day its invite goes out.
const INVITES = { "2027-02-20": "2027-01-10", "2027-04-24": "2027-03-18", "2027-06-26": "2027-05-20" };

const addDays = (id, n) => new Date(Date.parse(id + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);

/* PAST_STUDENTS holds people the website didn't book itself. Entries are split by ";":
     email, First name, what they took
   "What they took" is any of: 101, 201, a class date like 2027-01-16, or stop (no class emails). */
export function readPast(text) {
  return String(text || "").split(/[;\n]+/).map((line) => line.split(",").map((x) => x.trim())).filter((p) => /^[^\s@]+@[^\s@]+$/.test(p[0]))
    .map(([email, first, took]) => ({ email: email.toLowerCase(), first: first || "friend", took: (took || "").toLowerCase().split(/\s+/).filter(Boolean) }));
}

async function isRefunded(env, s) {
  let paid = 0, back = 0;
  for (const id of JSON.parse(s.payments)) {
    const { payment } = await square(env, "/v2/payments/" + id, null, "GET");
    paid += payment.amount_money.amount;
    back += payment.refunded_money?.amount || 0;
  }
  return paid > 0 && back >= paid;
}

// Everyone we know, with the classes they have finished or booked.
async function people(env, seats, findClass, today) {
  const all = new Map();
  const get = (email, first) => {
    if (!all.has(email)) all.set(email, { email, first, done: new Set(), dates: new Set(), took201: false, stop: false });
    return all.get(email);
  };
  for (const p of readPast(env.PAST_STUDENTS)) {
    const who = get(p.email, p.first);
    for (const t of p.took) {
      if (t === "stop") who.stop = true;
      else if (t === "201") who.took201 = true;
      else if (t === "101") who.done.add("101");
      else add(who, t);
    }
  }
  for (const s of await seats.students()) if (!s.refunded) add(get(s.email, s.name.split(" ")[0]), s.class_id);
  function add(who, id) {
    const c = findClass(id);
    if (!c) return;
    who.dates.add(id);
    if (c.type === "201") who.took201 = true;
    else if (id < today) who.done.add(c.type);
  }
  return [...all.values()];
}

async function send(env, seats, kind, c, list, subject, render, note) {
  const already = new Set(await seats.sentTo(kind, c.id));
  const go = [];
  for (const p of list) {
    if (p.stop || already.has(p.email)) continue;
    const contact = await seats.contact(p.email);
    if (!contact.stopped) go.push({ ...p, link: `${env.WORKER_URL}/stop?p=${contact.token}` });
  }
  if (!go.length) return;
  go.sort((a, b) => (a.email < b.email ? -1 : 1));
  const base = { from: env.EMAIL_FROM, reply_to: env.EMAIL_REPLY_TO };
  for (let i = 0; i < go.length; i += 90) {
    const part = go.slice(i, i + 90);
    const batch = part.map((p) => {
      const { html, text } = render({ first: p.first, mail: env.MAILING_ADDRESS, stop: p.link });
      return { ...base, to: [p.email], subject, html, text: `${text}\n\nRylee's Bake, ${env.MAILING_ADDRESS}\nStop class emails: ${p.link}`,
        headers: { "List-Unsubscribe": `<${p.link}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } };
    });
    batch.push({ ...base, to: [env.EMAIL_REPLY_TO], subject: `Sent: "${subject}" to ${part.length} student${part.length > 1 ? "s" : ""}`,
      text: `The website just sent "${subject}" for ${c.name}, ${c.date}, to:\n\n${part.map((p) => `${p.first} (${p.email})`).join("\n")}${note}` });
    const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(part.map((p) => p.email).join()));
    const key = `${kind}-${c.id}-${[...new Uint8Array(hash)].slice(0, 8).map((x) => x.toString(16).padStart(2, "0")).join("")}`;
    // The same key next hour means a lost reply can't send anyone a second copy.
    const res = await fetch((env.RESEND_API_BASE || "https://api.resend.com") + "/emails/batch", {
      method: "POST", headers: { Authorization: "Bearer " + env.RESEND_API_KEY, "Content-Type": "application/json", "Idempotency-Key": key },
      body: JSON.stringify(batch), signal: AbortSignal.timeout(20000)
    });
    if (!res.ok) throw new Error(`${kind} ${c.id}: Resend said ${res.status}`);
    await seats.markSent(kind, c.id, part.map((p) => p.email));
  }
}

async function sendReview(env, seats, kind, c, list) {
  await send(env, seats, kind, c, list, "a small favor? Just a review :)", (v) => ({ html: reviewHtml(v), text:
    `Hi ${v.first},\n\nThank you for baking with me! When a neighbor wants to learn to bake, reviews help them find me.\n\nIf you have two minutes, would you share your honest experience from class?\n\nGoogle: https://g.page/r/CZGrPC1GCspSEBM/review\nFacebook: https://www.facebook.com/profile.php?id=61573125724592&sk=reviews\n\nHappy baking,\nRylee` }), "");
}

async function sendInvite(env, seats, kind, c, list, findClass, note) {
  const id = c.id;
  const day = (x) => x.date.replace(/, \d{4}$/, "");
  const link = (x) => `${SITE}/checkout.html?class=${x.id}`;
  const others = Object.keys(INVITES).filter((x) => x > id).map(findClass).filter((x) => x && x.open);
  const font = "font-family:'DM Sans',Helvetica,Arial,sans-serif;font-size:16px;line-height:1.5;";
  const extra = others.length ? `<p style="margin:18px 0 0;${font}color:#65554c;text-align:center">Can't make it? Join me ${others.map((x) => `<a href="${link(x)}" style="color:#77401f;font-weight:bold">${esc(day(x).replace(/^\w+, /, ""))}</a>`).join(" or ")}.</p>` : "";
  const [, month, num] = day(c).match(/, (\w+) (\d+)$/);
  const v2 = { month: month.slice(0, 3), dayNum: num, day: day(c), time: c.time, price: c.cents / 100, link: link(c), others: extra };
  await send(env, seats, kind, c, list, "Come bake with me again? Upcoming Sourdough 201 class!", (v) => ({ html: inviteHtml({ ...v, ...v2 }), text:
    `Hi ${v.first},\n\nThank you again for spending time in my kitchen. If you're ready for more, I'd love to have you back for Sourdough 201 on ${v2.day}, ${v2.time}, $${v2.price}. We'll make pretzel bites, cinnamon rolls and pizza dough.\n\nSave your spot: ${v2.link}\n\nHappy baking,\nRylee` }),
    note);
}

// TEMPORARY: sends one sample of each email to Rylee's own inbox, once.
export async function sendTest(env, seats, findClass, sendBookingEmail) {
  const have = Object.fromEntries(["RESEND_API_KEY", "MAILING_ADDRESS", "PAST_STUDENTS", "CLASS_ADDRESS"].map((k) => [k, !!env[k]]));
  if (!have.RESEND_API_KEY || !have.MAILING_ADDRESS || !have.PAST_STUDENTS) return { have };
  const c = findClass("2027-02-20");
  const me = [{ email: env.EMAIL_REPLY_TO, first: "Rylee" }];
  if ((await seats.sentTo("test-invite", c.id)).length) return { have, done: "already sent" };
  const out = { have };
  const list = (day) => people(env, seats, findClass, day);
  const invited = (await list("2027-01-10")).filter((p) => p.done.has("101") && !p.took201 && !p.stop);
  const review = (await list("2027-01-17")).filter((p) => p.dates.has("2027-01-16") && !p.stop);
  Object.assign(out, { past: readPast(env.PAST_STUDENTS).length, invitedJan10: invited.length, reviewJan17: review.length });
  try { await sendReview(env, seats, "test-review", c, me); out.review = "sent"; } catch (e) { out.review = String(e); }
  try { await sendInvite(env, seats, "test-invite", c, me, findClass, `\n\nTEST. January 10 will go to: ${invited.map((p) => p.first).join(", ")}\nJanuary 17 reviews: ${review.map((p) => p.first).join(", ")}`); out.invite = "sent"; } catch (e) { out.invite = String(e); }
  out.booking = (await sendBookingEmail(env, c, { id: crypto.randomUUID(), name: "Rylee Test", email: env.EMAIL_REPLY_TO, seats: 1 })) || "failed";
  return out;
}

export async function sendDueEmails(env, seats, findClass) {
  if (!env.RESEND_API_KEY || !env.MAILING_ADDRESS || !env.PAST_STUDENTS) return;
  const now = env.SQUARE_ENV === "sandbox" && env.TEST_NOW ? new Date(env.TEST_NOW) : new Date();
  const today = now.toLocaleDateString("en-CA", { timeZone: TZ });
  const hour = Number(now.toLocaleString("en-US", { timeZone: TZ, hour: "numeric", hourCycle: "h23" }));
  if (hour < 10 || hour > 18) return; // daytime only

  // Reviews: the day after class. If something was down, it keeps trying for two more days.
  for (const id of [1, 2, 3].map((n) => addDays(today, -n))) {
    const c = findClass(id);
    if (!c || id < FIRST_REVIEW) continue;
    try {
      for (const s of await seats.students()) {
        if (s.class_id === id && !s.refunded && await isRefunded(env, s)) await seats.setRefunded(s.booking_id);
      }
      const list = (await people(env, seats, findClass, today)).filter((p) => p.dates.has(id));
      await sendReview(env, seats, "review", c, list);
    } catch (e) { console.error("REVIEW EMAIL NOT SENT", id, String(e)); }
  }

  for (const [id, on] of Object.entries(INVITES)) {
    const c = findClass(id);
    if (!c || !c.open || today < on || today > addDays(on, 2)) continue;
    try {
      if (await seats.taken(id) >= c.seats) continue;
      const all = await people(env, seats, findClass, today);
      const had = all.filter((p) => p.took201).map((p) => p.first);
      await sendInvite(env, seats, "invite", c, all.filter((p) => p.done.has("101") && !p.took201), findClass,
        `\n\nLeft out because they already took or booked a 201: ${had.join(", ") || "nobody yet"}`);
    } catch (e) { console.error("INVITE NOT SENT", id, String(e)); }
  }
}

// "Stop class emails" link. Opening it only shows a button, because some mail
// apps open every link by themselves. Gmail's own Unsubscribe button posts here.
export async function stopPage(req, seats) {
  const token = new URL(req.url).searchParams.get("p") || "";
  const ok = /^[0-9a-f-]{36}$/.test(token);
  if (req.method === "POST" && ok) await seats.stop(token);
  const done = req.method === "POST";
  const body = !ok ? "<h1>That link isn't complete</h1><p>Please reply to the email and we'll take you off the list.</p>"
    : done ? "<h1>You're off the list</h1><p>You won't get class invitations or review requests from us. If you book a class, you'll still get its details.</p>"
    : "<h1>Stop class emails?</h1><p>You won't get class invitations or review requests from Rylee's Bake.</p><form method=post><button>Stop class emails</button></form>";
  return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>Rylee's Bake</title><style>body{margin:0;padding:15vh 24px;background:#f6f1eb;color:#2e2420;font:17px/1.6 Helvetica,Arial,sans-serif;text-align:center}h1{font:600 36px/1.1 Georgia,serif}button{border:0;border-radius:99px;padding:15px 28px;background:#945232;color:#fff;font:bold 17px Helvetica,Arial,sans-serif}</style>${body}</html>`,
    { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}
