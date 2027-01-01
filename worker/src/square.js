const HOST = { sandbox: "https://connect.squareupsandbox.com", production: "https://connect.squareup.com" };

export class SquareError extends Error {
  // unknown = we can't tell whether Square acted on the request
  constructor(codes, unknown) { super(codes.join(",")); this.codes = codes; this.unknown = unknown; }
}

export async function square(env, path, body, method = "POST") {
  const send = () => fetch((env.SQUARE_API_BASE || HOST[env.SQUARE_ENV]) + path, {
    method,
    headers: {
      Authorization: "Bearer " + env.SQUARE_ACCESS_TOKEN,
      "Content-Type": "application/json"
    },
    body: method === "GET" ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(20000)
  });
  let res;
  // Same idempotency key both times, so a retry can never charge twice.
  for (let tries = 0; tries < 2; tries++) {
    try { res = await send(); } catch (e) { res = null; }
    if (res && res.status < 500) break;
  }
  if (!res) throw new SquareError(["NO_RESPONSE"], true);
  const data = await res.json().catch(() => null);
  if (res.ok && data) return data;
  throw new SquareError(((data && data.errors) || []).map((e) => e.code), res.ok || res.status >= 500);
}
