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
      `SELECT COALESCE(SUM(seats), 0) AS n FROM bookings
       WHERE class_id = ? AND (status IN ('paid', 'check') OR (status = 'held' AND created > ?))`,
      classId, Date.now() - HOLD_MS).one().n;
  }

  takenAll(classIds) {
    return Object.fromEntries(classIds.map((id) => [id, this.taken(id)]));
  }

  hold(id, classId, seats, available) {
    const old = this.sql.exec("SELECT status FROM bookings WHERE id = ?", id).toArray()[0];
    if (old) return old.status;
    if (this.taken(classId) + seats > available) return "full";
    this.sql.exec("INSERT INTO bookings VALUES (?, ?, ?, 'held', ?)", id, classId, seats, Date.now());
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
