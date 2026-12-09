// Titanic game ANSWER KEY. Loaded by the instructor dashboard always, and by the student page only after the reveal.
// Model: logistic regression fitted on the 714 passengers with known age (of 891 in the Kaggle training set):
//   logit(P(survived)) = Intercept + C2*[2nd class] + C3*[3rd class] + Female*[female] + Age*age + FemaleC3*[female and 3rd class]
(function (root) {
  const COEF = {"Intercept": 1.212278, "C2": -1.70635, "C3": -1.927499, "Female": 4.067623, "Age": -0.041524, "Female:C3": -2.620373};
  const N_FIT = 714, N_TRAIN = 891, BASE_RATE = 0.384;
  const FORMULA = "logit(p) = Intercept + C2 x [2nd class] + C3 x [3rd class] + Female x [female] + Age x age + Female:C3 x [female and 3rd class]";
  // Probability (0 to 1) of survival from the features. cls = 1, 2 or 3; sex = "female" or "male"; age in years.
  function prob(cls, sex, age) {
    const f = sex === "female" ? 1 : 0;
    const z = COEF.Intercept + COEF.C2 * (cls === 2 ? 1 : 0) + COEF.C3 * (cls === 3 ? 1 : 0) + COEF.Female * f + COEF.Age * age + COEF["Female:C3"] * f * (cls === 3 ? 1 : 0);
    return 1 / (1 + Math.exp(-z));
  }
  // Built-in model probability (0 to 1) and the real outcome (1 = survived) per passenger label.
  const BY = {"A": {"p": 0.164, "survived": 0}, "B": {"p": 0.9945, "survived": 0}, "C": {"p": 0.1717, "survived": 0}, "D": {"p": 0.4962, "survived": 1}, "E": {"p": 0.5434, "survived": 1}, "F": {"p": 0.9346, "survived": 1}, "G": {"p": 0.3246, "survived": 1}, "H": {"p": 0.3091, "survived": 0}, "I": {"p": 0.9787, "survived": 1}, "J": {"p": 0.2177, "survived": 1}};
  const api = { COEF, N_FIT, N_TRAIN, BASE_RATE, FORMULA, prob, BY };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.TITANIC_KEY = api;
})(typeof window !== "undefined" ? window : globalThis);
