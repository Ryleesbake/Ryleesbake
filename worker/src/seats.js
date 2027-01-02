import { DurableObject } from "cloudflare:workers";

const HOLD_MS = 10 * 60 * 1000;

// One object handles every booking in turn, so two people can't take the last seat.
export class SeatBook extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS bookings (
      id TEXT PRIMARY KEY, class_id TEXT NOT NULL, seats INTEGER NOT NULL,
      status TEXT NOT NULL, created INTEGER NOT NULL)`);
    // Seats given back by a refund, and when Square was last asked about it.
    const has = this.sql.exec("SELECT name FROM pragma_table_info('bookings')").toArray().map((r) => r.name);
    if (!has.includes("returned")) this.sql.exec("ALTER TABLE bookings ADD COLUMN returned INTEGER NOT NULL DEFAULT 0");
    if (!has.includes("checked")) this.sql.exec("ALTER TABLE bookings ADD COLUMN checked INTEGER NOT NULL DEFAULT 0");
    // round = the last opening this person was told about.
    this.sql.exec(`CREATE TABLE IF NOT EXISTS waitlist (
      class_id TEXT NOT NULL, email TEXT NOT NULL, name TEXT NOT NULL, seats INTEGER NOT NULL,
      token TEXT NOT NULL, created INTEGER NOT NULL, round INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (class_id, email))`);
    this.sql.exec("CREATE TABLE IF NOT EXISTS rounds (class_id TEXT PRIMARY KEY, round INTEGER NOT NULL, told INTEGER NOT NULL DEFAULT 0)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS hits (ip TEXT NOT NULL, at INTEGER NOT NULL)");
    // Who booked, so they can get the review email and the right 201 invite.
    this.sql.exec(`CREATE TABLE IF NOT EXISTS students (
      booking_id TEXT PRIMARY KEY, class_id TEXT NOT NULL, name TEXT NOT NULL, email TEXT NOT NULL,
      payments TEXT NOT NULL, refunded INTEGER NOT NULL DEFAULT 0)`);
    this.sql.exec("CREATE TABLE IF NOT EXISTS contacts (email TEXT PRIMARY KEY, token TEXT NOT NULL, stopped INTEGER NOT NULL DEFAULT 0)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS sent (kind TEXT NOT NULL, class_id TEXT NOT NULL, email TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (kind, class_id, email))");
  }

  addStudent(b, payments) {
    this.sql.exec("INSERT OR IGNORE INTO students (booking_id, class_id, name, email, payments) VALUES (?, ?, ?, ?, ?)",
      b.id, b.classId, b.name, b.email.toLowerCase(), JSON.stringify(payments));
  }
  students() { return this.sql.exec("SELECT * FROM students").toArray(); }
  setRefunded(id) { this.sql.exec("UPDATE students SET refunded = 1 WHERE booking_id = ?", id); }

  // Each person gets a private code for their own "Stop class emails" link.
  contact(email) {
    this.sql.exec("INSERT OR IGNORE INTO contacts (email, token) VALUES (?, ?)", email, crypto.randomUUID());
    return this.sql.exec("SELECT token, stopped FROM contacts WHERE email = ?", email).one();
  }
  stop(token) { this.sql.exec("UPDATE contacts SET stopped = 1 WHERE token = ?", token); }

  sentTo(kind, classId) { return this.sql.exec("SELECT email FROM sent WHERE kind = ? AND class_id = ?", kind, classId).toArray().map((r) => r.email); }
  markSent(kind, classId, emails) {
    for (const e of emails) this.sql.exec("INSERT OR IGNORE INTO sent VALUES (?, ?, ?, ?)", kind, classId, e, Date.now());
  }

  // Seats taken online: paid, being paid for now, or waiting on a manual check.
  taken(classId) {
    return this.sql.exec(
      `SELECT COALESCE(SUM(seats - returned), 0) AS n FROM bookings
       WHERE class_id = ? AND (status IN ('paid', 'check') OR (status = 'held' AND created > ?))`,
      classId, Date.now() - HOLD_MS).one().n;
  }

  takenAll(classIds) {
    return Object.fromEntries(classIds.map((id) => [id, this.taken(id)]));
  }

  // Seats actually sold, leaving out anyone still checking out.
  sold(classId) {
    return this.sql.exec("SELECT COALESCE(SUM(seats - returned), 0) AS n FROM bookings WHERE class_id = ? AND status IN ('paid', 'check')", classId).one().n;
  }

  // Bookings to ask Square about: dates with a waitlist first, then whichever was checked longest ago.
  bookingsToCheck(today, onlyClass, max) {
    return this.sql.exec(`SELECT b.id, b.seats, s.payments FROM bookings b JOIN students s ON s.booking_id = b.id
      WHERE b.status = 'paid' AND s.refunded = 0 AND b.class_id >= ? AND (? = '' OR b.class_id = ?)
      ORDER BY EXISTS (SELECT 1 FROM waitlist w WHERE w.class_id = b.class_id) DESC, b.checked LIMIT ?`, today, onlyClass, onlyClass, max).toArray();
  }
  setReturned(id, returned, seats) {
    this.sql.exec("UPDATE bookings SET returned = ?, checked = ? WHERE id = ?", returned, Date.now(), id);
    if (returned >= seats) this.setRefunded(id);
  }
  bookedSince(classId, since) {
    return this.sql.exec("SELECT s.email FROM students s JOIN bookings b ON b.id = s.booking_id WHERE s.class_id = ? AND b.created > ?", classId, since).toArray().map((r) => r.email);
  }

  joinWaitlist(classId, w) {
    this.sql.exec(`INSERT INTO waitlist (class_id, email, name, seats, token, created) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT (class_id, email) DO UPDATE SET name = excluded.name, seats = excluded.seats`, classId, w.email, w.name, w.seats, crypto.randomUUID(), Date.now());
  }
  leaveWaitlist(token) { this.sql.exec("DELETE FROM waitlist WHERE token = ?", token); }
  waitlistDates() { return this.sql.exec("SELECT DISTINCT class_id FROM waitlist").toArray().map((r) => r.class_id); }

  // Where a date stands. Each time it fills up again after an offer, a new round
  // starts, so people hear about each opening once.
  opening(classId, available) {
    this.sql.exec("INSERT OR IGNORE INTO rounds (class_id, round) VALUES (?, 1)", classId);
    const sold = this.sold(classId);
    if (sold >= available) this.sql.exec("UPDATE rounds SET round = round + 1, told = 0 WHERE class_id = ? AND told = 1", classId);
    return {
      sold, taken: this.taken(classId), round: this.sql.exec("SELECT round FROM rounds WHERE class_id = ?", classId).one().round,
      waiting: this.sql.exec(`SELECT email, name, seats, token, round FROM waitlist WHERE class_id = ? AND email NOT IN
        (SELECT email FROM students WHERE class_id = ? AND refunded = 0) ORDER BY created LIMIT 90`, classId, classId).toArray()
    };
  }
  markOffered(classId, emails, round) {
    for (const e of emails) this.sql.exec("UPDATE waitlist SET round = ? WHERE class_id = ? AND email = ?", round, classId, e);
    this.sql.exec("UPDATE rounds SET told = 1 WHERE class_id = ? AND round = ?", classId, round);
  }

  hold(id, classId, seats, available) {
    const old = this.sql.exec("SELECT status FROM bookings WHERE id = ?", id).toArray()[0];
    if (old) return old.status;
    if (this.taken(classId) + seats > available) return "full";
    this.sql.exec("INSERT INTO bookings (id, class_id, seats, status, created) VALUES (?, ?, ?, 'held', ?)", id, classId, seats, Date.now());
    return "new";
  }

  isPaid(id, classId) {
    return this.sql.exec("SELECT 1 FROM bookings WHERE id = ? AND class_id = ? AND status = 'paid'", id, classId).toArray().length > 0;
  }

  mark(id, status) { this.sql.exec("UPDATE bookings SET status = ? WHERE id = ?", status, id); }
  release(id) { this.sql.exec("DELETE FROM bookings WHERE id = ? AND status = 'held'", id); }

  // Slows down anyone testing stolen cards or guessing gift card numbers.
  allow(ip) {
    const since = Date.now() - HOLD_MS;
    this.sql.exec("DELETE FROM hits WHERE at < ?", since);
    if (this.sql.exec("SELECT COUNT(*) AS n FROM hits WHERE ip = ?", ip).one().n >= 12) return false;
    this.sql.exec("INSERT INTO hits VALUES (?, ?)", ip, Date.now());
    return true;
  }
}
