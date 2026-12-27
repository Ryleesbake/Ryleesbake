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
