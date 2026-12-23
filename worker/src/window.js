// classes.js is written for the browser. This lets the server read the same file,
// so dates and prices only ever live in one place.
globalThis.window = globalThis.window || globalThis;
