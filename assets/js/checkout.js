/* Rylee's Bake checkout page. Card numbers are typed into Square's secure
   fields and never reach this site. The server is in /worker. */
(function () {
  "use strict";
  var API = (window.RB_CHECKOUT || {}).api;
  var $ = function (id) { return document.getElementById(id); };
  var form = $("pay-form"), button = $("pay-button");
  var cls, card, gift, giftCents = 0, busy = false, bookingId = newId();

  function newId() {
    if (crypto.randomUUID) return crypto.randomUUID();
    var b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128;
    return Array.from(b, function (x) { return x.toString(16).padStart(2, "0"); }).join("")
      .replace(/^(.{8})(.{4})(.{4})(.{4})/, "$1-$2-$3-$4-");
  }
  function money(cents) { return "$" + (cents / 100).toFixed(2); }
  function total() { return cls.cents * Number($("seats").value); }
  function due() { return Math.max(0, total() - giftCents); }

  function closed(message) {
    form.hidden = true;
    $("pay-closed-text").textContent = message;
    $("pay-closed").hidden = false;
  }
  // Full class: offer the waitlist, or the next open date of the same class.
  async function soldOut(id) {
    var open = [];
    try {
      var full = (await call("/sold-out")).soldOut;
      var type = window.RB_CLASSES.filter(function (c) { return c.id === id; })[0].type;
      open = window.RB_CLASSES.filter(function (c) {
        return c.type === type && c.checkout && c.id > id && !c.soldOut && full.indexOf(c.id) < 0;
      }).sort(function (a, b) { return a.id < b.id ? -1 : 1; });
    } catch (e) { /* the waitlist still works */ }
    closed("This class is sold out. Join the waitlist" + (open.length ? ", or go ahead and sign up for the next class." : "."));
    $("pay-waitlist").href = "./?waitlist=" + id + "#classes";
    $("pay-waitlist").hidden = false;
    $("pay-dates").classList.add("btn--ghost");
    if (open.length) {
      var day = new Date(open[0].id + "T12:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric" });
      $("pay-dates").textContent = "Sign up for " + day;
      $("pay-dates").href = "checkout.html?class=" + encodeURIComponent(open[0].id);
    }
  }
  function showError(message, el) {
    $("pay-error").textContent = message || "";
    $("pay-error").hidden = !message;
    if (el) el.focus();
  }
  function setBusy(on) { busy = on; button.disabled = on; $("gift-apply").disabled = on; refresh(); }
  function refresh() {
    $("gift-line").hidden = !giftCents;
    $("gift-amount").textContent = "−" + money(Math.min(giftCents, total()));
    $("due").textContent = money(due());
    $("card-area").hidden = due() === 0;
    button.textContent = busy ? "One moment…" : due() ? "Pay " + money(due()) : "Book with gift card";
  }

  function call(path, body) {
    return fetch(API + path, body && {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body)
    }).then(function (r) {
      return r.json().then(function (d) {
        if (!r.ok) throw Object.assign(new Error(d.error), { known: true, info: d });
        return d;
      });
    });
  }
  function loadSquare(env) {
    return new Promise(function (ok, fail) {
      var s = document.createElement("script");
      s.src = (env === "production" ? "https://web.squarecdn.com" : "https://sandbox.web.squarecdn.com") + "/v1/square.js";
      s.onload = ok; s.onerror = fail;
      document.head.appendChild(s);
    });
  }
  function token(method, details) {
    return method.tokenize(details).then(function (r) {
      if (r.status !== "OK") throw Object.assign(new Error("Please check your card details and try again."), { known: true, info: {} });
      return r.token;
    });
  }

  async function start() {
    var id = new URLSearchParams(location.search).get("class");
    // Dates that still book on Square go straight there.
    var onSquare = window.RB_CLASSES.filter(function (c) { return c.id === id && c.useSquareLink && !c.soldOut; })[0];
    if (onSquare) return location.replace(onSquare.checkout);
    if (!API) { $("pay-title").textContent = "Booking"; return closed("Online booking isn't open here yet."); }
    try { cls = await call("/class?id=" + encodeURIComponent(id || "")); }
    catch (e) {
      $("pay-title").textContent = "Booking";
      return closed(e.known ? e.message : "Checkout isn't loading right now. Please try again, or email ryleesbake@gmail.com.");
    }
    $("pay-name").textContent = cls.name;
    $("pay-title").textContent = cls.title;
    $("pay-date").textContent = cls.date + " · Clermont, FL · " + money(cls.cents) + " per person";
    $("test-note").hidden = cls.square.env === "production";
    if (!cls.maxSeats) return soldOut(id);
    for (var i = 1; i <= Math.min(8, cls.maxSeats); i++) $("seats").add(new Option(i, i));
    form.hidden = false;
    refresh();
    try {
      await loadSquare(cls.square.env);
      var payments = window.Square.payments(cls.square.applicationId, cls.square.locationId);
      card = await payments.card({ style: { input: { fontSize: "16px", color: "#2e2420" } } });
      await card.attach("#card-field");
      try { gift = await payments.giftCard(); await gift.attach("#gift-field"); }
      catch (e) { $("gift").hidden = true; }
    } catch (e) {
      closed("The payment form isn't loading right now. Please try again, or email ryleesbake@gmail.com.");
    }
  }

  $("seats").addEventListener("change", refresh);

  $("gift-apply").addEventListener("click", async function () {
    if (busy || !gift) return;
    setBusy(true); showError("");
    try {
      var r = await call("/gift-card", { token: await token(gift) });
      giftCents = r.balanceCents;
      $("gift-status").textContent = "Gift card applied. Balance: " + money(giftCents) + ".";
    } catch (e) {
      giftCents = 0;
      $("gift-status").textContent = e.known ? e.message : "We couldn't check that gift card. Please try again.";
    }
    setBusy(false);
  });

  form.addEventListener("submit", async function (ev) {
    ev.preventDefault();
    if (busy || !card) return;
    var name = $("name").value.trim(), email = $("email").value.trim(), phone = $("phone").value.trim();
    if (!name) return showError("Please enter your name.", $("name"));
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return showError("Please check your email address.", $("email"));
    if (phone.replace(/\D/g, "").length < 10) return showError("Please enter a phone number with area code.", $("phone"));
    showError(""); setBusy(true);
    var sent = false;
    try {
      var space = name.lastIndexOf(" ");
      var body = {
        bookingId: bookingId, classId: cls.id, seats: Number($("seats").value),
        name: name, email: email, phone: phone, expectCents: due()
      };
      if (due()) body.cardToken = await token(card, {
        amount: (due() / 100).toFixed(2), currencyCode: "USD", intent: "CHARGE",
        customerInitiated: true, sellerKeyedIn: false,
        billingContact: {
          givenName: space > 0 ? name.slice(0, space) : name, familyName: space > 0 ? name.slice(space + 1) : "",
          email: email, phone: phone, countryCode: "US"
        }
      });
      if (giftCents) body.giftToken = await token(gift);
      sent = true;
      await call("/book", body);
      location.href = "booked.html?class=" + encodeURIComponent(cls.id) + "&booking=" + bookingId;
      return;
    } catch (e) {
      if (sent && !e.known || e.info && e.info.stop) {
        // The payment may have gone through, so don't invite a second one.
        return closed(e.known ? e.message : "We lost the connection while booking. Please don't pay again. Check your email for a Square receipt, or email ryleesbake@gmail.com and we'll check it for you.");
      }
      bookingId = newId();
      showError(e.known ? e.message : "Something went wrong and you weren't charged. Please try again.");
    }
    setBusy(false);
  });

  start();
})();
