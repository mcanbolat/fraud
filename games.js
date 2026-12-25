// Catalogue of Fraud Analytics games.
// standalone: true = a page with no database (no session code, no dashboard.js, not listed in admin).
// status: "live" games have a folder under games/<key>/ with index.html, model.js and dashboard.js.
window.FRAUD_CATALOG = [
  { key: "coinflip", prefix: "FLIP", num: "Game 1", topic: "Spotting fabricated data", title: "The Broken Vase", status: "live",
    blurb: "A toddler is told to flip a coin 50 times. Did the toddler really flip it, or just make the results up? Submit one sequence and see whether your instructor can tell." },
  { key: "towns", prefix: "TOWN", num: "Game 2", topic: "Digit analysis", title: "Invent a Town", status: "live",
    blurb: "Make up 50 town populations. Can invented numbers pass the test real census data passes?" },
  { key: "benford", num: "Tool", topic: "Digit analysis", title: "Digit Analysis", status: "live", standalone: true,
    blurb: "Analyze 80,000 US Census population counts and other datasets: which first and last digits do real numbers have, what survives rescaling, and which kinds of tampering can be caught?" },
  { key: "donations", prefix: "TAX", num: "Game 3", topic: "Regression & outliers", title: "Audit the Donors", status: "live",
    blurb: "100 tax returns claim a charitable donation. You can audit five. Which donations are really out of line?" },
  { key: "titanic", prefix: "SHIP", num: "Game 4", topic: "Logistic regression", title: "Titanic", status: "live",
    blurb: "Ten passengers, one night in April 1912. Estimate each one's chance of surviving." },
  { key: "tree", prefix: "TREE", num: "Game 5", topic: "Classification", title: "Three Questions", status: "live",
    blurb: "Write a fraud checklist with only three yes/no questions. Will it still work on 1,000 transactions you have not seen?" },
  { key: "alarm", prefix: "BELL", num: "Game 6", topic: "Rare events & costs", title: "Set the Alarm", status: "live",
    blurb: "Every check costs money and every missed fraud costs more. Where should a bank's alarm ring?" },
  { key: "fool", prefix: "HEIST", num: "Game 7", topic: "Unusual behaviour", title: "Fool the Detector", status: "live",
    blurb: "Play the thief. Plan five purchases on a stolen card and stay under the radar." },
  { key: "ring", prefix: "RING", num: "Game 8", topic: "Connections", title: "Follow the Links", status: "live",
    blurb: "Forty insurance claims, and six were staged by one group. Which six would you investigate?" }
];
window.FRAUD_GAMES = window.FRAUD_GAMES || {};
