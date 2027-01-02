/* ==========================================================================
   CLASSES — the only file to edit when dates or prices change.

   RB_CLASS_TYPES  The classes Rylee teaches (name, price, who it's for).
   RB_CLASSES      Scheduled dates. One entry per date. Past dates hide
                   themselves automatically once the class has ended.

   Date fields:
   id         The class date as YYYY-MM-DD. Also used in the Square
              redirect link: https://ryleesbake.com/booked.html?class=<id>
   type       "101" or "201" (must match a key in RB_CLASS_TYPES).
   start/end  24-hour time, Eastern.
   price      Optional. Leave out to use the class type's price.
   capacity   Total seats in the class.
   soldOut    Optional. Add  soldOut: true  when a class fills up to show
              "Sold out" and turn off its booking button.
   alreadySold  Optional. Seats sold outside the website checkout (old
              Square links, cash, Venmo). The checkout subtracts these.
   useSquareLink  Optional. true = this date books on its Square link instead
              of our own checkout. Seats aren't counted by the site, so add
              soldOut: true  by hand when it fills.
   checkout   The Square payment link for this date. Leave it out to keep a
              date off the homepage while its booked page still works.
   ========================================================================== */

window.RB_CLASS_TYPES = {
  "101": {
    name: "Sourdough 101",
    title: "Sourdough Fundamentals",
    price: 90,
    forWho: "For complete beginners",
    bring: "Nothing but yourself. Everything is provided except a Dutch oven, which you'll need at home to bake your loaf.",
    // Shown on the booked page under "Before class".
    prep: [
      "Make sure you have a Dutch oven at home. You'll bake the dough you take home in it."
    ],
    // Shown on the booked page under "After class".
    afterClass: "Bake your loaf, then share how it turned out. The ideas below help this small business grow more than anything else."
  },
  "201": {
    name: "Sourdough 201",
    title: "Discard Recipes & Everyday Baking",
    price: 80,
    forWho: "For 101 grads, or anyone already keeping a starter",
    bring: "Your active starter (fed the night before), your mixing bowl and tea towel from your 101 kit, and a bag or box to carry things home.",
    // Reminder email only. {day} becomes the evening before class.
    nightBefore: "Feed your starter {day}, so it's bubbly by class time.",
    // Booked page only: full "What to bring" list and what's provided.
    bringList: [
      "Your active starter. Feed it the night before so it's bubbly by class time. You'll use it to mix your pizza dough.",
      "Your mixing bowl from your 101 kit, or any medium bowl.",
      "Your tea towel to cover your dough while it rests.",
      "A bag or box to carry home your pizza dough and cinnamon roll."
    ],
    provided: "We provide everything else: ingredients, prepped dough for the pretzel bites and cinnamon rolls, your take-home pan and cream cheese frosting, and the printed recipes.",
    afterClass: "Bake your cinnamon roll that evening and use your pizza dough within 3 days (keep it in the fridge). Then share how it turned out. The ideas below help this small business grow more than anything else."
  }
};

window.RB_CLASSES = [
  {
    id: "2026-12-12",
    type: "101",
    start: "11:30",
    end: "14:00",
    capacity: 8,
    checkout: "https://square.link/u/u55EVCgX"
  },
  {
    id: "2027-01-16",
    type: "101",
    start: "11:30",
    end: "14:00",
    capacity: 8,
    useSquareLink: true, // already selling on the Square link, so it stays there
    checkout: "https://square.link/u/HLU89BJU"
  },
  {
    id: "2027-03-13",
    type: "101",
    start: "11:30",
    end: "14:00",
    capacity: 8,
    checkout: "https://square.link/u/OfmqIkkx"
  },
  {
    id: "2027-04-03",
    type: "101",
    start: "11:30",
    end: "14:00",
    capacity: 8,
    checkout: "https://square.link/u/VfluXijg"
  },
  {
    id: "2027-05-15",
    type: "101",
    start: "11:30",
    end: "14:00",
    capacity: 8,
    checkout: "https://square.link/u/83UuduOD"
  },
  {
    id: "2027-06-05",
    type: "101",
    start: "11:30",
    end: "14:00",
    capacity: 8,
    checkout: "https://square.link/u/mt5ob2nq"
  },
  {
    id: "2027-02-20",
    type: "201",
    start: "11:30",
    end: "14:00",
    capacity: 8,
    checkout: "https://square.link/u/hc2Kohk2"
  },
  {
    id: "2027-04-24",
    type: "201",
    start: "11:30",
    end: "14:00",
    capacity: 8,
    checkout: "https://square.link/u/wdpTy3Y9"
  },
  {
    id: "2027-06-26",
    type: "201",
    start: "11:30",
    end: "14:00",
    capacity: 8,
    alreadySold: -1, // gives back the seat from the Dec 27 test booking
    checkout: "https://square.link/u/fiZJXz2c"
  }
];

/* Payment on ryleesbake.com.
   live  false = "Reserve" buttons open Square's page (as before).
         true  = "Reserve" buttons open our own checkout.html.
   api   Address of the checkout server (see worker/README.md). */
window.RB_CHECKOUT = {
  live: true,
  api: "https://ryleesbake-checkout.ryleesbake.workers.dev"
};

/* Shared business details used by both pages. */
window.RB_INFO = {
  name: "Rylee's Bake",
  email: "ryleesbake@gmail.com",
  facebook: "https://www.facebook.com/profile.php?id=61573125724592",
  reviews: "https://www.facebook.com/profile.php?id=61573125724592&sk=reviews",
  // Paste the Square eGift Card page link here to show gift cards on the homepage.
  giftCards: "https://app.squareup.com/gift/MLT6P1SG9FPEG/order",
  // Tally form behind "Tell me about the next class".
  waitlistForm: "e5EkWx",
  privateClassForm: "https://ryleesbake.com/private-class.html",
  // The street address is NOT kept here, because this file is public. The
  // checkout server gives it only to people who have paid (worker/README.md).
  area: "Clermont, FL"
};
