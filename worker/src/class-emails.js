// Two more emails that send themselves (checked every hour by index.js):
//   1. "See you Saturday!" reminder, two days before class, to everyone booked.
//   2. "A spot opened up" to everyone on that date's waitlist when a seat frees up.
//      First to book gets it. Also reopens the seat after a refund in Square.
// Both need only the RESEND_API_KEY Secret. Edit the wording in this file.
import { square } from "./square.js";
import { esc } from "./templates.js";
import { people, shell, addDays, TZ } from "./students.js";

const SITE = "https://ryleesbake.com";
const CHECKS_PER_RUN = 25;          // Square lookups per hour, to stay inside Cloudflare's free limit
const LATEST_OFFER = 3 * 3600e3;    // don't offer a seat less than 3 hours before class

const SERIF = "font-family:'Cormorant Garamond',Georgia,'Times New Roman',serif;";
const SANS = "font-family:'DM Sans',Helvetica,Arial,sans-serif;";
const p = (s, x = "") => `<p style="margin:0 0 16px;${SANS}font-size:17px;line-height:1.6;color:#2e2420;${x}">${s}</p>`;
const h2 = (s) => `<h2 style="margin:22px 0 8px;${SERIF}font-size:26px;line-height:1.15;font-weight:600;color:#2e2420">${s}</h2>`;
const ul = (list) => `<ul style="margin:0 0 18px;padding-left:22px;${SANS}font-size:17px;line-height:1.55;color:#2e2420">${list.map((x) => `<li style="margin-bottom:6px">${esc(x)}</li>`).join("")}</ul>`;
const box = (s) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f6f1eb" style="background-color:#f6f1eb;border-radius:14px;margin-bottom:20px"><tr><td style="padding:20px 22px 10px">${s}</td></tr></table>`;
const row = (k, v) => `<p style="margin:0 0 10px;${SANS}font-size:17px;line-height:1.5;color:#2e2420"><strong style="color:#945232">${k}</strong><br>${v}</p>`;
const button = (href, label) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 22px"><tr><td align="center" bgcolor="#945232" style="background-color:#945232;border-radius:999px"><a href="${esc(href)}" style="display:block;padding:15px 20px;${SANS}font-size:17px;font-weight:bold;color:#ffffff;text-decoration:none">${label}</a></td></tr></table>`;
const layout = (title, body, footer) => `<!doctype html><html lang="en"><body style="margin:0;background-color:#f6f1eb"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f6f1eb"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px">
<tr><td align="center" style="padding:4px 0 20px"><a href="${SITE}"><img src="${SITE}/assets/img/logo-400.png" width="120" height="120" alt="Rylee's Bake" style="display:block;border:0"></a></td></tr>
<tr><td bgcolor="#fffdf9" style="background-color:#fffdf9;border:1px solid #e3d6ca;border-radius:18px;padding:32px 28px">
<h1 style="margin:0 0 18px;${SERIF}font-size:40px;line-height:1.08;font-weight:600;color:#2e2420">${title}</h1>${body}
<p style="margin:0;${SERIF}font-size:28px;line-height:1.2;font-style:italic;color:#945232">Happy baking, Rylee</p>
</td></tr><tr><td align="center" style="padding:22px 16px 8px;${SANS}font-size:14px;line-height:1.6;color:#65554c"><a href="${SITE}" style="color:#77401f;font-weight:bold">ryleesbake.com</a>${footer}</td></tr></table></td></tr></table></body></html>`;

const noYear = (c) => c.date.replace(/, \d{4}$/, "");
const weekday = (id) => new Date(id + "T12:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", weekday: "long" });
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function reminderEmail(c, first, address) {
  const t = c.details, day = weekday(c.id), eve = weekday(addDays(c.id, -1));
  const night = t.nightBefore ? t.nightBefore.replace("{day}", `${eve} night`) : "";
  const bring = t.bringList || [t.bring];
  const where = address || "Clermont, FL. I'll text you the exact address before class.";
  const help = "I'll also text you before class to help you get into the neighborhood.";
  const cant = "Can't make it after all? Please reply as soon as you can, so I can offer your spot to someone on the waitlist.";
  return {
    subject: `See you ${day}! ${c.name}`,
    text: [`Hi ${first},`, `Your class is almost here! I'm looking forward to baking with you on ${day}.`,
      `When: ${c.date}, ${c.time}. Please arrive about 10 minutes early.\nWhere: ${where}`, ...(night ? [`Don't forget: ${night}`] : []),
      `What to bring:\n${bring.map((x) => "- " + x).join("\n")}`, help, cant, "Happy baking,\nRylee"].join("\n\n"),
    html: layout(`See you <em style="color:#945232;font-weight:500">${day}!</em>`,
      p(`Hi ${esc(first)},`) + p(`Your class is almost here! I'm looking forward to baking with you.`) +
      box(row("Class", `${esc(c.name)}: ${esc(c.title)}`) + row("When", `${esc(c.date)}<br>${esc(c.time)}. Please arrive about 10 minutes early.`) + row("Where", esc(where))) +
      (night ? p(`<strong style="color:#945232">Don't forget:</strong> ${esc(night)}`) : "") +
      h2("What to bring") + ul(bring) + p(help) + p(cant, "font-size:15px;color:#65554c;"),
      "<br>You're getting this because you're booked for this class.")
  };
}

export function seatEmail(c, w, left, env) {
  const link = `${SITE}/checkout.html?class=${c.id}`, leave = `${env.WORKER_URL}/waitlist/leave?t=${w.token}`;
  const open = left === 1 ? "1 seat just opened up" : `${left} seats just opened up`;
  const first = w.name.split(" ")[0];
  const fair = `I'm emailing everyone on the waitlist at the same time, so the first to book gets ${left === 1 ? "it" : "them"}.`;
  const gone = "If it's already taken when you get there, you're still on the list. I'll email you again if another spot opens.";
  const mail = env.MAILING_ADDRESS ? `Rylee's Bake, ${env.MAILING_ADDRESS}` : "Rylee's Bake, Clermont, FL";
  return {
    subject: `A spot opened up! ${c.name}, ${noYear(c)}`,
    text: [`Hi ${first},`, `Good news! ${open} in ${c.name} on ${noYear(c)}, ${c.time}.`, fair, `Book now: ${link}`, gone, "Happy baking,\nRylee", `${mail}\nTake me off this waitlist: ${leave}`].join("\n\n"),
    html: layout(`A spot <em style="color:#945232;font-weight:500">opened up!</em>`,
      p(`Hi ${esc(first)},`) + p(`Good news! ${open} in the class you wanted.`) +
      box(row("Class", `${esc(c.name)}: ${esc(c.title)}`) + row("When", `${esc(c.date)}<br>${esc(c.time)}`) + row("Price", `$${c.cents / 100} per person`)) +
      p(fair) + button(link, "Book my spot") + p(gone, "font-size:15px;color:#65554c;"),
      `<br>${esc(mail)}<br>You joined the waitlist for this date. <a href="${esc(leave)}" style="color:#77401f">Take me off this waitlist</a>`)
  };
}

async function sendAll(env, key, emails) {
  const base = { from: env.EMAIL_FROM, reply_to: env.EMAIL_REPLY_TO };
  const body = JSON.stringify(emails.map((e) => ({ ...base, ...e })));
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(emails.map((e) => e.to[0]).join())));
  const res = await fetch((env.RESEND_API_BASE || "https://api.resend.com") + "/emails/batch", {
    method: "POST", body, signal: AbortSignal.timeout(20000),
    // The same key next hour means a lost reply can't send anyone a second copy.
    headers: { Authorization: "Bearer " + env.RESEND_API_KEY, "Content-Type": "application/json", "Idempotency-Key": `${key}-${[...hash].slice(0, 8).map((x) => x.toString(16).padStart(2, "0")).join("")}` }
  });
  if (!res.ok) throw new Error(`${key}: Resend said ${res.status}`);
}

// Looks up recent bookings in Square. A full refund gives back every seat; a
// partial refund gives back one seat for each full seat price returned.
async function checkRefunds(env, seats, today, onlyClass) {
  for (const b of await seats.bookingsToCheck(today, onlyClass || "", CHECKS_PER_RUN)) {
    try {
      let paid = 0, back = 0;
      for (const id of JSON.parse(b.payments)) {
        const { payment } = await square(env, "/v2/payments/" + id, null, "GET");
        paid += payment.amount_money.amount;
        back += payment.refunded_money?.amount || 0;
      }
      const returned = paid > 0 ? Math.min(b.seats, Math.floor((back * b.seats) / paid)) : 0;
      await seats.setReturned(b.id, returned, b.seats);
    } catch (e) { console.error("REFUND CHECK FAILED", b.id, String(e)); }
  }
}

async function sendReminders(env, seats, findClass, today, now) {
  for (const id of [addDays(today, 2), addDays(today, 1)]) {
    const c = findClass(id);
    if (!c) continue;
    try {
      await checkRefunds(env, seats, today, id);
      const already = new Set(await seats.sentTo("reminder", id));
      // Someone who booked in the last day just got the booking email.
      const fresh = new Set(await seats.bookedSince(id, now - 864e5));
      const go = (await people(env, seats, findClass, today)).filter((x) => x.dates.has(id) && !already.has(x.email) && !fresh.has(x.email));
      if (!go.length) continue;
      go.sort((a, b) => (a.email < b.email ? -1 : 1));
      await sendAll(env, "reminder-" + id, [
        ...go.map((x) => ({ to: [x.email], ...reminderEmail(c, x.first, env.CLASS_ADDRESS) })),
        { to: [env.EMAIL_REPLY_TO], subject: `Sent: class reminder to ${plural(go.length, "student")}`, text: `The website just sent the ${c.name} reminder for ${c.date} to:\n\n${go.map((x) => `${x.first} (${x.email})`).join("\n")}` }
      ]);
      await seats.markSent("reminder", id, go.map((x) => x.email));
    } catch (e) { console.error("REMINDER NOT SENT", id, String(e)); }
  }
}

async function offerSeats(env, seats, findClass, now) {
  for (const id of await seats.waitlistDates()) {
    const c = findClass(id);
    if (!c || !c.open || c.starts - now < LATEST_OFFER) continue;
    try {
      const s = await seats.opening(id, c.seats);
      // Full again: the next seat that opens starts a new round of emails.
      if (s.sold >= c.seats) continue;
      const left = c.seats - s.taken;
      if (left < 1) continue; // someone is checking out right now
      const go = s.waiting.filter((w) => w.round < s.round);
      if (!go.length) continue;
      await sendAll(env, `seat-${id}-${s.round}`, [
        ...go.map((w) => ({ to: [w.email], ...seatEmail(c, w, left, env) })),
        { to: [env.EMAIL_REPLY_TO], subject: `Sent: "A spot opened up" to ${plural(go.length, "person").replace("persons", "people")}`, text: `${plural(left, "seat")} opened in ${c.name}, ${c.date}. The website just told everyone on the waitlist:\n\n${go.map((w) => `${w.name} (${w.email}), wants ${w.seats}`).join("\n")}` }
      ]);
      await seats.markOffered(id, go.map((w) => w.email), s.round);
    } catch (e) { console.error("WAITLIST EMAIL NOT SENT", id, String(e)); }
  }
}

export async function runClassEmails(env, seats, findClass) {
  const now = env.SQUARE_ENV === "sandbox" && env.TEST_NOW ? new Date(env.TEST_NOW) : new Date();
  const today = now.toLocaleDateString("en-CA", { timeZone: TZ });
  const hour = Number(now.toLocaleString("en-US", { timeZone: TZ, hour: "numeric", hourCycle: "h23" }));
  await checkRefunds(env, seats, today);
  if (!env.RESEND_API_KEY) return;
  if (hour >= 10 && hour <= 18) await sendReminders(env, seats, findClass, today, now.getTime());
  if (hour >= 8 && hour <= 20) await offerSeats(env, seats, findClass, now.getTime());
}

// Lets Rylee know someone joined. A problem here never affects the waitlist.
export async function tellRylee(env, c, w) {
  if (!env.RESEND_API_KEY) return;
  await sendAll(env, `joined-${c.id}-${crypto.randomUUID()}`, [{ to: [env.EMAIL_REPLY_TO], subject: `Waitlist: ${w.name} for ${c.name}, ${noYear(c)}`,
    text: `${w.name} (${w.email}) joined the waitlist for ${c.name}, ${c.date}. Seats wanted: ${w.seats}.\n\nIf a seat opens, the website emails everyone on the list by itself.` }])
    .catch((e) => console.error("WAITLIST NOTE NOT SENT", String(e)));
}

// "Take me off this waitlist". Opening the link only shows a button, because
// some mail apps open every link by themselves.
export async function leavePage(req, seats) {
  const token = new URL(req.url).searchParams.get("t") || "";
  const ok = /^[0-9a-f-]{36}$/.test(token), done = req.method === "POST";
  if (done && ok) await seats.leaveWaitlist(token);
  return shell(!ok ? "<h1>That link isn't complete</h1><p>Please reply to the email and we'll take you off the list.</p>"
    : done ? "<h1>You're off the waitlist</h1><p>We won't email you about this date again.</p>"
    : "<h1>Leave this waitlist?</h1><p>We won't email you if a spot opens on this date.</p><form method=post><button>Take me off the waitlist</button></form>");
}
