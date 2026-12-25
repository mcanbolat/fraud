// The ring. Load only after the reveal.
(typeof window !== "undefined" ? window : globalThis).RING_KEY = [102,105,106,107,127,135];
if (typeof module !== "undefined") module.exports = globalThis.RING_KEY;
