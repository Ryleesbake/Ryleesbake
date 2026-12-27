/* Saves the class dates, booking links and search listings into index.html, so
   search engines and AI tools can read them without running JavaScript.
   Run after every change to classes.js or main.js:
     cd tools && npm install && npm run build */
import fs from "node:fs";
import { JSDOM, VirtualConsole } from "jsdom";

const root = new URL("../", import.meta.url);
const read = (f) => fs.readFileSync(new URL(f, root), "utf8");
let html = read("index.html").replace(/\n  <script id="class-events"[\s\S]*?<\/script>/, "");

const vc = new VirtualConsole();
vc.on("jsdomError", (e) => { throw e; });
const dom = new JSDOM(html, {
  url: "https://ryleesbake.com/", runScripts: "outside-only", virtualConsole: vc,
  beforeParse(w) {
    w.matchMedia = () => ({ matches: false });
    w.fetch = () => new Promise(() => {});
  }
});
const { window } = dom, { document } = window;
window.eval(read("assets/js/classes.js"));
window.eval(read("assets/js/main.js"));

function put(pattern, value) {
  if (!pattern.test(html)) throw new Error("Couldn't find " + pattern);
  html = html.replace(pattern, () => value);
}
const list = document.getElementById("class-list");
put(/<div class="class-list" id="class-list"[^>]*>[\s\S]*?(?=\n        <details class="waitlist")/,
  `<div class="class-list" id="class-list" aria-live="polite">\n${list.innerHTML}\n        </div>`);
put(/<a class="next-class"[\s\S]*?<\/a>/, document.getElementById("next-class").outerHTML);
put(/<div class="gift-strip"[\s\S]*?<\/a>\s*<\/div>/, document.getElementById("gift-cards").outerHTML);
const events = document.getElementById("class-events");
if (events) put(/\n<\/head>/, `\n  <script id="class-events" type="application/ld+json">${events.textContent}</script>\n</head>`);
fs.writeFileSync(new URL("index.html", root), html);
console.log("Saved", list.querySelectorAll(".class-card").length, "dates to index.html");
