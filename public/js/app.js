// Conversation flow: ask -> listen -> fill the field -> next question.
// Then read everything back, confirm by voice, assess risk, speak the alert,
// and push the case to the live ANM / PHC dashboard.

const $ = (id) => document.getElementById(id);

let lang = "en";
let visit = newVisit();
let session = 0;          // increases to cancel an older conversation
let typedResolver = null; // lets typed text answer the current question
let finished = false;
let liveYou = null;       // the "you said" bubble being updated live
let highlightId = null;   // newest record, animated on the dashboard

function ui() { return LANGS[lang].ui; }
function sayText() { return LANGS[lang].say; }

// ---------- chat ----------

function resetChat() {
  $("chat").innerHTML = '<div class="empty">' + ui().idle + "</div>";
  liveYou = null;
}

function addBubble(role, text) {
  const chat = $("chat");
  const empty = chat.querySelector(".empty");
  if (empty) empty.remove();
  const bubble = document.createElement("div");
  bubble.className = "bubble " + role;
  bubble.textContent = text;
  chat.appendChild(bubble);
  chat.scrollTop = chat.scrollHeight;
  return bubble;
}

function addBot(text) { addBubble("bot", text); }

function showHeard(text) {
  if (!liveYou) liveYou = addBubble("you", "");
  liveYou.textContent = text;
  $("chat").scrollTop = $("chat").scrollHeight;
}

// ---------- screen helpers ----------

function refreshVoiceWarn() {
  $("voiceWarn").hidden = hasVoice();
  $("voiceWarn").textContent = ui().noVoice;
}

function applyLanguage() {
  document.documentElement.dataset.lang = lang;
  document.documentElement.lang = lang;
  document.querySelectorAll("[data-i18n]").forEach((node) => {
    if (ui()[node.dataset.i18n]) node.textContent = ui()[node.dataset.i18n];
  });
  $("typed").placeholder = ui().typePh;
  document.querySelectorAll("#langs button").forEach((b) =>
    b.classList.toggle("active", b.dataset.lang === lang));
  refreshVoiceWarn();
  setStatus("idle");
  showForm();
  renderBoard();
}

function setStatus(mode) {
  micButton.classList.toggle("listening", mode === "listening");
  micButton.classList.toggle("speaking", mode === "speaking");
  $("status").textContent =
    mode === "listening" ? ui().listening : mode === "speaking" ? ui().speaking : ui().speak;
}

function symptomText(symptoms) {
  const names = LANGS[lang].sym;
  return symptoms.length ? symptoms.map((s) => names[s]).join(", ") : names.none;
}

function setTile(tileId, valueId, text, filled) {
  $(valueId).textContent = text;
  $(tileId).classList.toggle("filled", filled);
}

function showForm() {
  setTile("tName", "fName", visit.name || "-", !!visit.name);
  setTile("tMonth", "fMonth", visit.month || "-", !!visit.month);
  setTile("tBp", "fBp", visit.sys ? visit.sys + "/" + visit.dia : "-", !!visit.sys);
  setTile("tSym", "fSymptoms", visit.symDone ? symptomText(visit.symptoms) : "-", visit.symDone);

  const current = finished ? null : nextStep(visit);
  document.querySelectorAll("#steps li").forEach((li) => {
    li.classList.toggle("done", isStepFilled(visit, li.dataset.step));
    li.classList.toggle("current", li.dataset.step === current);
  });
}

function showResult(level) {
  const icon = { red: "🚨", amber: "⚠️", green: "✅" }[level];
  const detail = level === "red" ? ui().sent : level === "amber" ? ui().recheck : ui().fine;
  const box = $("result");
  box.className = "result " + level;
  box.innerHTML = icon + " " + ui()[level] + "<small>" + detail + "</small>";
  box.hidden = false;
}

// ---------- listening (voice or typed) ----------

async function hear(token) {
  setStatus("listening");
  let fromTyped = false;
  const typed = new Promise((resolve) => {
    typedResolver = (text) => { fromTyped = true; resolve(text); };
  });
  const spoken = listenOnce().catch((reason) => ({ error: reason }));
  const result = await Promise.race([typed, spoken]);

  typedResolver = null;
  stopListening();
  setStatus("idle");
  if (fromTyped && typeof result === "string") addBubble("you", result);
  if (liveYou && !liveYou.textContent) liveYou.remove();
  liveYou = null;
  return token === session ? result : { error: "cancelled" };
}

async function speak(text) {
  setStatus("speaking");
  await say(text);
  setStatus("idle");
}

// ---------- the conversation ----------

async function converse(token) {
  let failures = 0;

  while (token === session) {
    const step = nextStep(visit);
    if (step === "confirm") return confirmAndSave(token);

    showForm();
    await speak(sayText()[step]);
    if (token !== session) return;

    const heard = await hear(token);
    if (token !== session) return;

    if (typeof heard === "string") {
      const filled = applyAnswer(visit, step, heard);
      showForm();
      if (filled) { failures = 0; continue; }
    } else if (heard.error === "nomic") {
      return speak(sayText().noMic);
    } else if (heard.error === "not-allowed" || heard.error === "service-not-allowed") {
      return speak(sayText().denied);
    }

    failures++;
    if (failures >= 3) return speak(sayText().tapRetry);
    await speak(sayText().again);
  }
}

async function confirmAndSave(token) {
  showForm();
  await speak(sayText().confirm(visit, symptomText(visit.symptoms)));

  for (let tries = 0; tries < 2 && token === session; tries++) {
    const heard = await hear(token);
    if (token !== session) return;
    if (typeof heard === "string") {
      if (NO_WORDS.test(heard)) {
        visit = newVisit();
        await speak(sayText().restart);
        return converse(token);
      }
      if (YES_WORDS.test(heard)) return saveVisit(heard);
    }
    await speak(sayText().again);
  }
  return speak(sayText().tapRetry);
}

function showToast(text) {
  const toast = document.createElement("div");
  toast.className = "toast";
  toast.textContent = text;
  $("toasts").prepend(toast);
  setTimeout(() => toast.remove(), 6000);
}

async function saveVisit(transcript) {
  const level = assessRisk(visit);
  const response = await fetch("/api/records", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...visit, risk: level, lang: lang, transcript: transcript }),
  });
  const saved = await response.json();
  highlightId = saved.id;
  finished = true;
  showForm();
  showResult(level);
  if (level === "red") {
    showToast("🚨 " + ui().newRef + ": " + visit.name + " · BP " + visit.sys + "/" + visit.dia + " → PHC");
  }
  await renderBoard();

  const alert = level === "red" ? sayText().red(visit.name)
    : level === "amber" ? sayText().amber : sayText().green;
  await speak(alert);
}

function resetState() {
  session++;
  stopListening();
  visit = newVisit();
  finished = false;
  $("result").hidden = true;
  return session;
}

function startConversation() {
  resetChat();
  converse(resetState());
}

// Demo buttons: one full sentence fills everything, then runs the same checks.
async function runDemo(text) {
  const token = resetState();
  resetChat();
  addBubble("you", text);
  applyAnswer(visit, "name", text);
  showForm();
  if (nextStep(visit) !== "confirm") return;
  await speak(sayText().confirm(visit, symptomText(visit.symptoms)));
  if (token === session) await saveVisit(text);
}

// ---------- dashboard ----------

function timeText(iso) {
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function visitCard(r) {
  const names = LANGS[lang].sym;
  const symptoms = r.symptoms.length ? r.symptoms.map((s) => names[s] || s).join(", ") : names.none;
  const referral = r.risk === "red" ? '<small class="ref">🚨 ' + ui().sent + "</small>" : "";
  const isNew = r.id === highlightId ? " new" : "";
  return (
    '<div class="visit ' + r.risk + isNew + '">' +
    '<div class="avatar">' + r.name.charAt(0).toUpperCase() + "</div>" +
    '<div class="info"><b>' + r.name + "</b> · " + r.month + "m · BP " + r.sys + "/" + r.dia +
    "<small>" + symptoms + " · " + timeText(r.time) + "</small>" + referral + "</div>" +
    '<span class="tag ' + r.risk + '">' + ui()[r.risk] + "</span></div>"
  );
}

async function renderBoard() {
  const records = await (await fetch("/api/records")).json();
  const count = (level) => records.filter((r) => r.risk === level).length;
  const total = records.length || 1;

  $("stats").innerHTML = [
    ["", records.length, ui().total],
    ["red", count("red"), ui().red],
    ["amber", count("amber"), ui().amber],
    ["green", count("green"), ui().green],
  ].map((s) => '<div class="stat ' + s[0] + '"><b>' + s[1] + "</b><span>" + s[2] + "</span></div>").join("");

  $("mix").innerHTML = ["red", "amber", "green"].map((level) =>
    '<span style="width:' + (count(level) / total) * 100 + "%;background:var(--" + level + ')"></span>'
  ).join("");

  $("board").innerHTML = records.length
    ? records.map(visitCard).join("")
    : '<p class="muted">' + ui().empty + "</p>";
}

// ---------- events ----------

$("mic").addEventListener("click", startConversation);

document.querySelectorAll("#langs button").forEach((button) => {
  button.addEventListener("click", () => {
    resetState();
    lang = button.dataset.lang;
    applyLanguage();
    resetChat();
  });
});

document.querySelectorAll(".demo button").forEach((button) => {
  button.addEventListener("click", () => {
    lang = button.dataset.lang;
    applyLanguage();
    runDemo(button.dataset.text);
  });
});

$("typed").addEventListener("keydown", (event) => {
  if (event.key !== "Enter" || !event.target.value.trim()) return;
  const text = event.target.value.trim();
  event.target.value = "";
  if (typedResolver) return typedResolver(text);

  // Not mid-conversation: start one and use this text as the first answer.
  resetChat();
  const token = resetState();
  addBubble("you", text);
  applyAnswer(visit, "name", text);
  converse(token);
});

if (window.speechSynthesis) window.speechSynthesis.onvoiceschanged = refreshVoiceWarn;
applyLanguage();
resetChat();
setInterval(renderBoard, 6000);
