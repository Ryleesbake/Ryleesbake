/* Rylee's Bake checkout server.
   GET  /class?id=YYYY-MM-DD   details needed to show the checkout page
   GET  /sold-out              dates with no seats left
   GET  /address?class=&booking=  street address, for paid bookings only
   POST /gift-card             balance of a gift card
   POST /waitlist              join the waitlist for a full date
   POST /book                  take payment and save the seat              */
import "./window.js";
import "../../assets/js/classes.js";
import { square, SquareError } from "./square.js";
import { sendBookingEmail } from "./email.js";
import { sendDueEmails, stopPage } from "./students.js";
import { runClassEmails, tellRylee, leavePage } from "./class-emails.js";
export { SeatBook } from "./seats.js";

const TZ = "America/New_York";
const TYPES = window.RB_CLASS_TYPES;

function startOf(c) {
  const guess = new Date(`${c.id}T${c.start}:00Z`);
  const wall = new Date(guess.toLocaleString("en-US", { timeZone: TZ }) + " UTC");
  return new Date(guess.getTime() * 2 - wall.getTime());
}

function findClass(id) {
  const c = window.RB_CLASSES.find((x) => x.id === id);
  if (!c || !c.checkout) return null;
  const t = TYPES[c.type];
  const start = startOf(c);
  const clock = (hm) => { const [h, m] = hm.split(":").map(Number); return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
  return {
    id: c.id, type: c.type, name: t.name, title: t.title,
    cents: Math.round((c.price ?? t.price) * 100),
    open: !c.soldOut && !c.useSquareLink && start > new Date(),
    seats: c.capacity - (c.alreadySold || 0), starts: start.getTime(),
    time: `${clock(c.start)} to ${clock(c.end)}`, details: { ...t, ...c },
    date: start.toLocaleDateString("en-US", { timeZone: TZ, weekday: "long", month: "long", day: "numeric", year: "numeric" })
  };
}

const usd = (cents) => ({ amount: cents, currency: "USD" });

function declineMessage(codes) {
  const has = (...list) => list.some((c) => codes.includes(c));
  if (has("INSUFFICIENT_FUNDS")) return "That card doesn't have enough available. Please try another card.";
  if (has("CVV_FAILURE", "VERIFY_CVV_FAILURE")) return "The security code didn't match. Please check it and try again.";
  if (has("ADDRESS_VERIFICATION_FAILURE", "VERIFY_AVS_FAILURE")) return "The ZIP code didn't match your card. Please check it and try again.";
  if (has("CARD_EXPIRED", "INVALID_EXPIRATION")) return "That card looks expired. Please try another card.";
  return "Your payment didn't go through and you weren't charged. Please try again or use another card.";
}

class Stop extends Error {
  constructor(status, message, extra) { super(message); this.status = status; this.extra = extra; }
}

function readBooking(b) {
  const text = (v, max) => String(v ?? "").trim().replace(/\s+/g, " ").slice(0, max);
  const out = {
    id: text(b.bookingId, 40), classId: text(b.classId, 10), seats: Number(b.seats),
    name: text(b.name, 80), email: text(b.email, 120), phone: text(b.phone, 30),
    card: text(b.cardToken, 400), gift: text(b.giftToken, 400), expect: Number(b.expectCents)
  };
  if (!/^[0-9a-f-]{36}$/i.test(out.id)) throw new Stop(400, "Please refresh the page and try again.");
  if (!Number.isInteger(out.seats) || out.seats < 1 || out.seats > 8) throw new Stop(400, "Please choose how many seats you'd like.");
  if (!out.name) throw new Stop(400, "Please enter your name.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(out.email)) throw new Stop(400, "Please check your email address.");
  if (out.phone.replace(/\D/g, "").length < 10) throw new Stop(400, "Please enter a phone number with area code.");
  if (!out.card && !out.gift) throw new Stop(400, "Please enter a card.");
  return out;
}

async function takePayment(env, c, b) {
  const total = c.cents * b.seats;
  const note = `${c.name}, ${c.id} | ${b.seats} seat${b.seats > 1 ? "s" : ""} | ${b.name} | ${b.phone}`;
  const { order } = await square(env, "/v2/orders", {
    idempotency_key: b.id + "-o",
    order: {
      location_id: env.SQUARE_LOCATION_ID, reference_id: b.id,
      line_items: [{ name: `${c.name} (${c.date})`, quantity: String(b.seats), base_price_money: usd(c.cents), note: `${b.name}, ${b.phone}` }]
    }
  }).catch((e) => { e.unknown = false; throw e; }); // no money moves in this step
  const pay = (suffix, source, cents, extra) => square(env, "/v2/payments", {
    idempotency_key: b.id + suffix, source_id: source, amount_money: usd(cents),
    order_id: order.id, location_id: env.SQUARE_LOCATION_ID,
    buyer_email_address: b.email, note, ...extra
  }).then((r) => r.payment);

  if (!b.gift) return [(await pay("-c", b.card, total, { autocomplete: true })).id];

  // Approve everything first and collect at the end, so nothing is taken
  // from the gift card if the second card is declined.
  const approved = [];
  try {
    const gift = await pay("-g", b.gift, total, { autocomplete: false, accept_partial_authorization: true });
    approved.push(gift.id);
    const due = total - gift.amount_money.amount;
    if (due > 0) {
      if (!b.card) throw new Stop(402, "Your gift card doesn't cover the full amount. Please add a card for the rest.");
      if (due !== b.expect) throw new Stop(409, "Your gift card balance changed. Please apply it again.");
      approved.push((await pay("-c", b.card, due, { autocomplete: false })).id);
    }
    await square(env, `/v2/orders/${order.id}/pay`, { idempotency_key: b.id + "-p", payment_ids: approved });
    return approved;
  } catch (e) {
    // If the result is unclear, leave it for Rylee to check rather than guess.
    if (!e.unknown) for (const id of approved) await square(env, `/v2/payments/${id}/cancel`, {}).catch(() => {});
    throw e;
  }
}

async function book(env, seats, body, ctx) {
  const b = readBooking(body);
  const c = findClass(b.classId);
  if (!c || !c.open) throw new Stop(409, "This class is no longer open for booking.");
  const state = await seats.hold(b.id, c.id, b.seats, c.seats);
  if (state === "paid") return { ok: true };
  if (state === "full") throw new Stop(409, "Sorry, there aren't enough seats left in this class.", { full: true });
  const unsure = () => new Stop(502, "We couldn't confirm your payment. Please don't pay again. Email ryleesbake@gmail.com and we'll check it for you.", { stop: true });
  if (state !== "new") throw unsure();
  let payments;
  try {
    payments = await takePayment(env, c, b);
  } catch (e) {
    if (e instanceof Stop) { await seats.release(b.id); throw e; }
    if (e instanceof SquareError && !e.unknown) {
      console.log("Square declined", b.id, e.codes.join(","));
      await seats.release(b.id);
      throw new Stop(402, declineMessage(e.codes));
    }
    console.error("CHECK THIS BOOKING IN SQUARE", b.id, c.id, String(e));
    await seats.mark(b.id, "check");
    throw unsure();
  }
  await seats.mark(b.id, "paid");
  // If that filled the class, the next opening is a new one for the waitlist.
  ctx.waitUntil(seats.opening(c.id, c.seats).then(() => {}).catch((e) => console.error(String(e))));
  // Neither of these can undo a paid booking if it fails.
  ctx.waitUntil(seats.addStudent(b, payments).catch((e) => console.error("STUDENT NOT SAVED", b.id, String(e))));
  ctx.waitUntil(sendBookingEmail(env, c, b));
  return { ok: true };
}

async function route(req, env, ctx) {
  const url = new URL(req.url);
  // Test-mode bookings are counted separately and never use up real seats.
  const seats = env.SEATS.get(env.SEATS.idFromName(env.SQUARE_ENV));
  const key = req.method + " " + url.pathname;

  if (key === "GET /class") {
    const c = findClass(url.searchParams.get("id"));
    if (!c) throw new Stop(404, "We couldn't find that class.");
    const left = c.open ? Math.max(0, c.seats - await seats.taken(c.id)) : 0;
    return {
      id: c.id, type: c.type, name: c.name, title: c.title, date: c.date, cents: c.cents, maxSeats: left,
      square: { env: env.SQUARE_ENV, applicationId: env.SQUARE_APPLICATION_ID, locationId: env.SQUARE_LOCATION_ID }
    };
  }
  if (key === "GET /address") {
    const paid = await seats.isPaid(url.searchParams.get("booking") || "", url.searchParams.get("class") || "");
    if (!paid) throw new Stop(404, "Not found.");
    return { address: env.CLASS_ADDRESS || null };
  }
  if (key === "GET /sold-out") {
    const open = window.RB_CLASSES.map((c) => findClass(c.id)).filter((c) => c && c.open);
    const taken = await seats.takenAll(open.map((c) => c.id));
    return { soldOut: open.filter((c) => taken[c.id] >= c.seats).map((c) => c.id) };
  }
  if (req.method === "POST") {
    if (!env.ALLOWED_ORIGINS.split(",").includes(req.headers.get("Origin"))) throw new Stop(403, "Not allowed.");
    if (!(await seats.allow(req.headers.get("CF-Connecting-IP") || "local"))) throw new Stop(429, "Too many tries. Please wait 10 minutes and try again.");
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") throw new Stop(400, "Please refresh the page and try again.");
    if (url.pathname === "/gift-card") {
      const r = await square(env, "/v2/gift-cards/from-nonce", { nonce: String(body.token || "") })
        .catch(() => { throw new Stop(400, "We couldn't find that gift card. Please check the number."); });
      const card = r.gift_card;
      if (!card || card.state !== "ACTIVE" || !card.balance_money?.amount) throw new Stop(400, "That gift card has no balance left.");
      return { balanceCents: card.balance_money.amount };
    }
    if (url.pathname === "/waitlist") {
      if (body.website) return { ok: true }; // hidden field that only bots fill in
      const text = (v, max) => String(v ?? "").trim().replace(/\s+/g, " ").slice(0, max);
      const w = { name: text(body.name, 80), email: text(body.email, 120).toLowerCase(), seats: Number(body.seats) };
      const c = findClass(text(body.classId, 10));
      if (!c || c.starts < Date.now()) throw new Stop(404, "We couldn't find that class.");
      if (!w.name) throw new Stop(400, "Please enter your name.");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(w.email)) throw new Stop(400, "Please check your email address.");
      if (!Number.isInteger(w.seats) || w.seats < 1 || w.seats > 8) throw new Stop(400, "Please choose how many seats you'd like.");
      if (c.open && c.seats - await seats.taken(c.id) >= w.seats) throw new Stop(409, "Good news: a spot is open right now.", { open: true });
      await seats.joinWaitlist(c.id, w);
      ctx.waitUntil(tellRylee(env, c, w));
      return { ok: true };
    }
    if (url.pathname === "/book") return book(env, seats, body, ctx);
  }
  throw new Stop(404, "Not found.");
}

export default {
  // Runs every hour (see wrangler.toml) and sends any student email that is due.
  async scheduled(event, env, ctx) {
    const seats = env.SEATS.get(env.SEATS.idFromName(env.SQUARE_ENV));
    // One having a problem never stops the other.
    await runClassEmails(env, seats, findClass).catch((e) => console.error("CLASS EMAILS", String(e)));
    await sendDueEmails(env, seats, findClass);
  },

  async fetch(req, env, ctx) {
    if (new URL(req.url).pathname === "/stop") return stopPage(req, env.SEATS.get(env.SEATS.idFromName(env.SQUARE_ENV)));
    if (new URL(req.url).pathname === "/waitlist/leave") return leavePage(req, env.SEATS.get(env.SEATS.idFromName(env.SQUARE_ENV)));
    const origin = req.headers.get("Origin");
    const headers = { "Cache-Control": "no-store", Vary: "Origin" };
    if (env.ALLOWED_ORIGINS.split(",").includes(origin)) {
      headers["Access-Control-Allow-Origin"] = origin;
      headers["Access-Control-Allow-Headers"] = "Content-Type";
    }
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
    try {
      return Response.json(await route(req, env, ctx), { headers });
    } catch (e) {
      if (!(e instanceof Stop)) console.error(e);
      const known = e instanceof Stop;
      return Response.json({ error: known ? e.message : "Something went wrong. Please try again.", ...(known ? e.extra : {}) },
        { status: known ? e.status : 500, headers });
    }
  }
};
