# Checkout server

Takes Square payments for `checkout.html` and keeps the seat count for each class. Runs on Cloudflare Workers. Dates, prices and capacity come from `assets/js/classes.js`, so a push to `main` updates the site and the server together.

## Set up

1. Cloudflare > Workers & Pages > Create > import this repository. Name it `ryleesbake-checkout` and set the root directory to `worker`.
2. In the Worker, go to Settings > Variables and Secrets and add a **Secret** named `SQUARE_ACCESS_TOKEN` (the sandbox token first). Never put it in this repository, which is public.
   Add a second Secret named `CLASS_ADDRESS` with the full street address on one line. Paid customers see it on the confirmation page. Without it, the page says Rylee will text the address.
3. In `wrangler.toml`, fill in `SQUARE_APPLICATION_ID` and `SQUARE_LOCATION_ID` (sandbox values first).
4. In `classes.js`, set `RB_CHECKOUT.api` to the Worker's address, with no slash at the end.
5. Test at `checkout.html?class=<date>` with a Square sandbox test card. "Reserve" buttons still go to Square at this point.

## Go live

1. Set `alreadySold` on each date in `classes.js` to the seats already sold through the old Square links.
2. Change `SQUARE_ENV` to `production`, along with the application ID, location ID and access token.
3. Set `RB_CHECKOUT.live` to `true` and push.
4. Turn off the old Square links, since the seat count can't see sales made there.
5. Make one real booking and refund it in Square.

To undo, set `live` back to `false` and turn the Square links back on.

## Booking confirmation email

After each paid booking the server emails the customer the date, address and what to bring (`src/email.js`). To turn it on:

1. In [Resend](https://resend.com), add the domain `ryleesbake.com` and let it add its DNS records in Cloudflare.
2. Create an API key with **Sending access** only.
3. In the Worker, go to Settings > Variables and Secrets and add it as a **Secret** named `RESEND_API_KEY`.

Remove the secret to turn it off. Dates with `useSquareLink` don't get this email.

## Student emails that send themselves

`src/students.js` sends the review request the day after each class, and the 201 invite on the dates in `INVITES` to people who did a 101 but never a 201. Refunded bookings are skipped (checked in Square). It needs `RESEND_API_KEY` plus two more **Secrets**:

- `MAILING_ADDRESS`: the address for the email footer.
- `PAST_STUDENTS`: people the site didn't book itself, split by `;`, like `jane@example.com, Jane, 101 201; sam@example.com, Sam, 2027-01-16`. Use `stop` for anyone who doesn't want class emails.

Never put student details in this repository. It is public. Remove `PAST_STUDENTS` to turn these emails off.

## Waitlist and class reminders

`src/class-emails.js` runs every hour and needs only `RESEND_API_KEY`:

- **Reminder:** two days before class, to everyone booked (and anyone in `PAST_STUDENTS` with that date). Skips refunds and people who booked in the last day.
- **Waitlist:** the sold-out pop-up saves names here. When a seat opens, everyone waiting is emailed at once and the first to book gets it. They hear about each opening once.
- **A seat opens when** a booking is refunded in Square (found within about an hour), or `alreadySold` goes down by one. Use `alreadySold` when someone cancels without a refund.
- Dates with `useSquareLink` or `soldOut: true` can collect a waitlist, but the site can't tell when a seat opens, so email those people by hand.

## Good to know

- Refunding in Square reopens the seat by itself within about an hour. Don't lower `alreadySold` too, or the seat is counted twice. (Bookings made before Jan 1, 2027 aren't checked: for those, lower `alreadySold` by one.)
- If a payment result is unclear, the seat is kept and the log says `CHECK THIS BOOKING IN SQUARE`.
