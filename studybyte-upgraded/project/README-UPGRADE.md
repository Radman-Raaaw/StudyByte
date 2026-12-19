# Studybyte (upgraded) - how to run
1. Install Node.js (nodejs.org, the LTS version).
2. Open a terminal in this folder and run:  npm install
3. Then run:  npm run dev     and open the address it prints (usually http://localhost:5173)

## What was added (all in src/lab/)
- studybot.ts: the built-in rules-based AI (summaries, quizzes, study plan, chat). No internet or API key.
- store.ts: saves notes, extra flashcards, library, grades, focus time and settings in the browser.
- Welcome.tsx: login screen with a preview, then personalisation (look, level, topics, AI check-ins).
- LabViews.tsx: Library (pre-made + create your own), StudyBot chat, Grades + predictor, Settings, quiz with Hard Mode, Focus mode.
- App.tsx edits: new nav items, StudyBot replaces the old canned coach, Byte Break questions come from your own notes, pop-ups (check-ins and surprise quizzes), real dates and streak.
Edit the pop-up timing with POPUP_MS near the top of src/App.tsx. Colours live in src/index.css.
