# ASHA Awaaz

A voice-first visit register for ASHA health workers in India.

Speak in English, Hindi, Telugu, Tamil, Kannada or Marathi (mixed is fine). The form fills itself,
danger signs are checked and spoken back, and high-risk cases appear on an
ANM / PHC referral dashboard.

## Run it (no keys needed)

    docker compose up --build

Then open http://localhost:3000

Without Docker (no npm install needed, there are no dependencies):

    node server.js

Use Chrome (laptop or Android) for the live microphone.
The demo buttons work in any browser.

## How it works

1. Browser speech recognition (te-IN, hi-IN, en-IN) captures the visit.
2. A rule-based parser extracts name, month, BP and symptoms.
3. A danger-sign rules check gives red, amber or green.
4. The result is spoken back with browser text-to-speech.
5. Red cases appear on the referral dashboard.

## Project structure

    server.js            Node server and records API
    public/index.html    Screen layout
    public/style.css     Styling
    public/js/config.js  Languages, symptoms, rule thresholds
    public/js/parser.js  Speech text to form fields and risk
    public/js/voice.js   Speech recognition and text-to-speech
    public/js/app.js     Main flow and dashboard

## Environment

See `.env.example`. No secret keys are required.

## Note

Support tool for health workers, not a medical diagnosis.
Demo data only, stored in memory.
