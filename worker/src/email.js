// Sends the "You're booked" email through Resend after a payment goes through.
// Off until a Secret named RESEND_API_KEY is added in Cloudflare. A problem here
// is only logged: it never affects the payment or the seat.
const SITE = "https://ryleesbake.com";
const SERIF = "font-family:'Cormorant Garamond',Georgia,'Times New Roman',serif;";
const SANS = "font-family:'DM Sans',Helvetica,Arial,sans-serif;";

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export function bookingEmail(c, b, address) {
  const t = c.details;
  const first = b.name.split(" ")[0];
  const seats = b.seats > 1 ? `${b.seats} seats` : "1 seat";
  const page = `${SITE}/booked.html?class=${c.id}&booking=${b.id}`;
  const day = c.date.replace(/, \d{4}$/, "");
  const bring = t.bringList || [t.bring];
  const before = [...(t.prep || []), ...(t.provided ? [t.provided] : [])];
  const where = address || "Clermont, FL. I'll text you the exact address before class.";
  const text = [
    `Hi ${first},`,
    `You're booked for ${c.name}! I can't wait to bake with you.`,
    `When: ${c.date}, ${c.time}. Please arrive about 10 minutes early.\nWhere: ${where}\nReserved: ${seats}`,
    `What to bring:\n${bring.map((x) => "- " + x).join("\n")}`,
    ...(before.length ? [`Good to know:\n${before.map((x) => "- " + x).join("\n")}`] : []),
    "I'll text you before class to confirm you're coming and help you get into the neighborhood.",
    `Directions and calendar buttons: ${page}`,
    "Classes are non-refundable. If you can't make it, just reply to this email as soon as you can.",
    "Happy baking,\nRylee"
  ].join("\n\n");

  const p = (s, x = "") => `<p style="margin:0 0 16px;${SANS}font-size:17px;line-height:1.6;color:#2e2420;${x}">${s}</p>`;
  const h2 = (s) => `<h2 style="margin:22px 0 8px;${SERIF}font-size:26px;line-height:1.15;font-weight:600;color:#2e2420">${s}</h2>`;
  const ul = (list) => `<ul style="margin:0;padding-left:22px;${SANS}font-size:17px;line-height:1.55;color:#2e2420">${list.map((x) => `<li style="margin-bottom:6px">${esc(x)}</li>`).join("")}</ul>`;
  const row = (k, v) => `<p style="margin:0 0 10px;${SANS}font-size:17px;line-height:1.5;color:#2e2420"><strong style="color:#945232">${k}</strong><br>${v}</p>`;
  const html = `<!doctype html><html lang="en"><body style="margin:0;background-color:#f6f1eb"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f6f1eb"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px">
<tr><td align="center" style="padding:4px 0 20px"><a href="${SITE}"><img src="${SITE}/assets/img/logo-400.png" width="120" height="120" alt="Rylee's Bake" style="display:block;border:0"></a></td></tr>
<tr><td bgcolor="#fffdf9" style="background-color:#fffdf9;border:1px solid #e3d6ca;border-radius:18px;padding:32px 28px">
<h1 style="margin:0 0 18px;${SERIF}font-size:40px;line-height:1.08;font-weight:600;color:#2e2420">You're <em style="color:#945232;font-weight:500">booked!</em></h1>
${p(`Hi ${esc(first)},`)}${p(`Thank you for saving a spot in ${esc(c.name)}. I can't wait to bake with you!`)}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f6f1eb" style="background-color:#f6f1eb;border-radius:14px"><tr><td style="padding:20px 22px 12px">
${row("Class", `${esc(c.name)}: ${esc(c.title)} (${seats})`)}${row("When", `${esc(c.date)}<br>${esc(c.time)}. Please arrive about 10 minutes early.`)}${row("Where", esc(where))}
</td></tr></table>
${h2("What to bring")}${ul(bring)}${before.length ? h2("Good to know") + ul(before) : ""}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:26px 0 20px"><tr><td align="center" bgcolor="#945232" style="background-color:#945232;border-radius:999px"><a href="${esc(page)}" style="display:block;padding:15px 20px;${SANS}font-size:17px;font-weight:bold;color:#ffffff;text-decoration:none">Directions and calendar</a></td></tr></table>
${p("I'll text you before class to confirm you're coming and help you get into the neighborhood.")}
${p("Classes are non-refundable. If you can't make it, just reply to this email as soon as you can.", "font-size:15px;color:#65554c;")}
<p style="margin:0;${SERIF}font-size:28px;line-height:1.2;font-style:italic;color:#945232">Happy baking, Rylee</p>
</td></tr><tr><td align="center" style="padding:22px 16px 8px;${SANS}font-size:14px;line-height:1.6;color:#65554c"><a href="${SITE}" style="color:#77401f;font-weight:bold">ryleesbake.com</a><br>Square sends your payment receipt separately.</td></tr></table></td></tr></table></body></html>`;
  return { subject: `You're booked! ${c.name} on ${day}`, text, html };
}

export async function sendBookingEmail(env, c, b) {
  if (!env.RESEND_API_KEY) return;
  try {
    const body = JSON.stringify({ from: env.EMAIL_FROM, to: [b.email], reply_to: env.EMAIL_REPLY_TO, ...bookingEmail(c, b, env.CLASS_ADDRESS) });
    for (let tries = 0; tries < 2; tries++) {
      const res = await fetch((env.RESEND_API_BASE || "https://api.resend.com") + "/emails", {
        method: "POST",
        // The same key on a retry means nobody gets the email twice.
        headers: { Authorization: "Bearer " + env.RESEND_API_KEY, "Content-Type": "application/json", "Idempotency-Key": "booked-" + b.id },
        body, signal: AbortSignal.timeout(10000)
      }).catch(() => null);
      if (res && res.ok) return;
      if (res && res.status < 500 && res.status !== 429) break;
    }
    console.error("BOOKING EMAIL NOT SENT", b.id, c.id);
  } catch (e) { console.error("BOOKING EMAIL NOT SENT", b.id, String(e)); }
}
