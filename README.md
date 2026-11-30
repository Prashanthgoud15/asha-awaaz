# ASHA Awaaz

**A voice-first visit register for ASHA health workers in India.**
Theme: Healthcare access · Team FalconX · Build for Bharat (Scaler x Wispr Flow), Round 2

## The problem

ASHA workers visit 5 to 15 homes a day, then copy notes into paper registers and
English-heavy app forms in the evening. Entries are late or wrong, and a danger
sign such as high BP with swelling and headache is easy to miss.

## The solution

She taps one big mic button and answers a few short questions in her own language.
The form fills itself, danger signs are checked and spoken back, and high-risk
cases appear on a live ANM / PHC referral dashboard. No typing needed.

## Languages

English, Hindi, Telugu, Tamil, Kannada and Marathi. The whole screen, the spoken
questions and the alerts switch language. Mixed speech and number words
("one fifty by ninety") are understood.

## Run it (no keys needed)

    docker compose up --build

Then open http://localhost:3000

Without Docker (no npm install, there are no dependencies):

    node server.js

Use **Chrome** (laptop or Android) for the live microphone.
The demo buttons work in any browser and need no microphone.

## How the voice flow works

1. The app asks: name, pregnancy month, blood pressure, symptoms.
2. Browser speech recognition captures each answer (en-IN, hi-IN, te-IN, ta-IN, kn-IN, mr-IN).
3. A rule-based parser fills the form. It also accepts one full sentence.
4. The app reads the summary back and waits for a spoken yes or no.
5. A danger-sign check gives red, amber or green and speaks the result.
6. Red cases create a referral on the dashboard with a toast alert.

## When things go wrong

- Noise or silence: it asks again, then offers a type-your-answer box.
- Misheard or impossible BP: rejected and asked again, never saved.
- Wrong summary: say "no" and it restarts the visit.
- No microphone, or permission blocked: clear message plus demo buttons.
- No voice for a language on the device: the text is shown with a beep.

## Third-party dependencies

None need keys. It uses the browser Web Speech API for listening and speaking,
which is free but works best in Chrome and needs internet. See the pitch deck
for cost and availability risks and the plan for a dedicated Indic speech provider.

## Project structure

    server.js            Node server and records API
    public/index.html    Screen layout
    public/style.css     Styling
    public/js/config.js  Languages, symptoms, danger-rule thresholds
    public/js/parser.js  Speech text to form fields and risk
    public/js/voice.js   Speech recognition and text-to-speech
    public/js/app.js     Conversation flow and dashboard
    Dockerfile, docker-compose.yml, .env.example

## Environment

See `.env.example`. No secret keys are required.

## Note

Support tool for health workers, not a medical diagnosis. Danger-sign thresholds
are demo values in `config.js` and need clinical review before real use.
Demo data only, stored in memory.