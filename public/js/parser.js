// Pure logic (no browser APIs): turns what was said into form fields.
// Works step by step, but also accepts a full sentence at any step.

const DIGITS = "०१२३४५६७८९౦౧౨౩౪౫౬౭౮౯௦௧௨௩௪௫௬௭௮௯೦೧೨೩೪೫೬೭೮೯";

function normalizeDigits(text) {
  return text.replace(/[०-९౦-౯௦-௯೦-೯]/g, (ch) => DIGITS.indexOf(ch) % 10);
}

const UNITS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };
const TEENS = { ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };

// "one fifty by ninety" -> "150 by 90" (speech engines sometimes spell numbers)
function wordsToDigits(text) {
  const tens = Object.keys(TENS).join("|");
  const units = Object.keys(UNITS).join("|");
  const teens = Object.keys(TEENS).join("|");
  const val = (w) => UNITS[w] || TEENS[w] || TENS[w] || 0;
  const re = (src) => new RegExp(src, "g");

  return text.toLowerCase()
    .replace(re("\\b(?:one |a )?hundred(?: and)?(?: (" + tens + "|" + teens + "))?(?: (" + units + "))?\\b"),
      (m, a, b) => String(100 + (a ? val(a) : 0) + (b ? val(b) : 0)))
    .replace(re("\\bone (" + tens + "|" + teens + ")(?: (" + units + "))?\\b"),
      (m, a, b) => String(100 + val(a) + (b ? val(b) : 0)))
    .replace(re("\\b(" + tens + ")(?: (" + units + "))?\\b"),
      (m, a, b) => String(val(a) + (b ? val(b) : 0)))
    .replace(re("\\b(" + teens + ")\\b"), (m, a) => String(val(a)));
}

function newVisit() {
  return { name: null, month: null, sys: null, dia: null, symptoms: [], symDone: false };
}

function cleanName(text) {
  let name = text
    .replace(/^(my name is|the name is|name is|it is|patient is|this is|मेरा नाम|नाम|పేరు)\s*/i, "")
    .split(/[,،.]|\d/)[0]
    .trim();
  if (!name || /^(bp|month)/i.test(name)) return null;
  name = name.split(/\s+/).slice(0, 2).join(" ");
  if (name.length > 30) return null;
  return /[a-z]/i.test(name) ? name.replace(/\b\w/g, (c) => c.toUpperCase()) : name;
}

function findMonth(text, bare) {
  const withWord = text.match(/(\d{1,2})\s*(?:st|nd|rd|th|వ|வது|ನೇ|वा)?\s*(?:month|महीन|महिन|नेल|నెల|mahina|மாத|ತಿಂಗಳ)/i)
    || text.match(/month\s*(\d{1,2})/i);
  if (withWord) return Number(withWord[1]);
  if (!bare) return null;

  const digit = text.match(/(\d{1,2})/);
  if (digit) return Number(digit[1]);

  const lower = text.toLowerCase();
  for (const number of Object.keys(NUMBER_WORDS)) {
    const hit = NUMBER_WORDS[number].some((w) =>
      /^[a-z]+$/.test(w) ? new RegExp("\\b" + w + "\\b").test(lower) : lower.includes(w)
    );
    if (hit) return Number(number);
  }
  return null;
}

function findBp(text) {
  const match = text.match(/(\d{2,3})\s*(?:\/|by|over|बाय|బై|and|,|\s)\s*(\d{2,3})/i);
  if (!match) return null;
  return { sys: Number(match[1]), dia: Number(match[2]) };
}

function findSymptoms(text) {
  return Object.keys(SYMPTOMS).filter((key) => SYMPTOMS[key].test(text));
}

function isPlausibleBp(sys, dia) {
  return sys >= 70 && sys <= 260 && dia >= 40 && dia <= 160 && sys > dia;
}

function isStepFilled(visit, step) {
  if (step === "name") return !!visit.name;
  if (step === "month") return visit.month >= 1 && visit.month <= 10;
  if (step === "bp") return !!visit.sys && isPlausibleBp(visit.sys, visit.dia);
  return visit.symDone;
}

function nextStep(visit) {
  for (const step of ["name", "month", "bp", "symptoms"]) {
    if (!isStepFilled(visit, step)) return step;
  }
  return "confirm";
}

// Fills whatever it can from the text. Returns true if the asked step is filled.
function applyAnswer(visit, step, rawText) {
  let text = normalizeDigits(rawText).trim();
  if (step === "bp") text = wordsToDigits(text);

  const bp = findBp(text);
  if (bp && isPlausibleBp(bp.sys, bp.dia)) {
    visit.sys = bp.sys;
    visit.dia = bp.dia;
  }

  const symptoms = findSymptoms(text);
  if (symptoms.length) {
    visit.symptoms = symptoms;
    visit.symDone = true;
  }

  const month = findMonth(text, step === "month");
  if (month && month <= 10) visit.month = month;

  if (step === "name") {
    const name = cleanName(text);
    if (name) visit.name = name;
  }
  if (step === "symptoms" && !visit.symDone && NONE_WORDS.test(text)) {
    visit.symptoms = [];
    visit.symDone = true;
  }
  return isStepFilled(visit, step);
}

function assessRisk(visit) {
  const symptoms = visit.symptoms || [];
  const highBp = visit.sys >= RULES.highSystolic || visit.dia >= RULES.highDiastolic;
  const dangerAlone = symptoms.some((s) => RULES.alwaysRed.includes(s));
  const dangerWithBp = symptoms.some((s) => RULES.redWithHighBp.includes(s));

  if (dangerAlone || (highBp && dangerWithBp)) return "red";
  if (highBp || symptoms.length > 0) return "amber";
  return "green";
}
