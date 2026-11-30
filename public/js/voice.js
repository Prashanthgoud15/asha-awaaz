// Browser speech helpers: say() speaks, listenOnce() listens, stopListening() aborts.
// UI callbacks addBot() and showHeard() live in app.js.

const micButton = document.getElementById("mic");
let recognition = null;
let audioCtx = null;

function currentLang() {
  return LANGS[document.documentElement.dataset.lang || "en"];
}

function findVoice(code) {
  const voices = window.speechSynthesis ? window.speechSynthesis.getVoices() : [];
  const base = code.slice(0, 2).toLowerCase();
  return (
    voices.find((v) => v.lang.replace("_", "-").toLowerCase() === code.toLowerCase()) ||
    voices.find((v) => v.lang.toLowerCase().startsWith(base)) ||
    null
  );
}

function hasVoice() {
  const code = currentLang().code;
  return code.startsWith("en") || !!findVoice(code);
}

function beep() {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator();
    osc.frequency.value = 660;
    osc.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.12);
  } catch (err) { /* sound is optional */ }
}

// Speaks the text. With no voice for the language it shows the text and beeps,
// instead of reading it in a wrong voice.
function say(text) {
  addBot(text);
  if (window.speechSynthesis) window.speechSynthesis.cancel();

  return new Promise((resolve) => {
    const voice = window.speechSynthesis ? findVoice(currentLang().code) : null;
    if (!window.speechSynthesis || (!voice && !currentLang().code.startsWith("en"))) {
      beep();
      return setTimeout(resolve, Math.min(3500, 800 + text.length * 35));
    }
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = currentLang().code;
    if (voice) utterance.voice = voice;
    utterance.onend = resolve;
    utterance.onerror = resolve;
    window.speechSynthesis.speak(utterance);
    setTimeout(resolve, 12000); // never get stuck waiting
  });
}

function stopListening() {
  if (recognition) {
    try { recognition.abort(); } catch (err) { /* already stopped */ }
  }
}

// Resolves with the transcript, rejects with a reason string.
function listenOnce() {
  return new Promise((resolve, reject) => {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) return reject("nomic");

    recognition = new Recognition();
    recognition.lang = currentLang().code;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    let finalText = "";
    let failure = null;
    const timer = setTimeout(() => stopRecognition(), 9000);

    function stopRecognition() {
      try { recognition.stop(); } catch (err) { /* ignore */ }
    }

    recognition.onresult = (event) => {
      finalText = Array.from(event.results).map((r) => r[0].transcript).join(" ");
      showHeard(finalText);
    };
    recognition.onspeechend = stopRecognition;
    recognition.onerror = (event) => { failure = event.error; };
    recognition.onend = () => {
      clearTimeout(timer);
      if (finalText.trim()) return resolve(finalText.trim());
      reject(failure || "empty");
    };

    setTimeout(() => {
      try { recognition.start(); } catch (err) { reject("empty"); }
    }, 300); // short gap so the mic does not hear our own voice
  });
}
