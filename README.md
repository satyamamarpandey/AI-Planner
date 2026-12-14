# 🪐 Lumora Planner

A calm, glassy, AI-powered planner for **Android and iOS** (one TypeScript / React Native codebase, built with Expo SDK 58).
It works fully offline. If you add your own **Gemini** or **OpenRouter** key, a team of AI coaches can plan your days, build your year from your goals, and act inside the app (create tasks, reminders, habits, goals and logs) by text or voice.

## Features

**Planning**
- **Today:** greeting, natural-language quick add, Top 3 (MITs), Morning / Afternoon / Evening / Anytime sections, overdue rescue, inbox, completion ring, streak.
- **Quick add that understands you, offline, in many languages:** "call mom tomorrow 6pm", "gym kal subah 7 baje roz", "dentista mañana a las 10 !", "appel avec Paul demain à 15h", "report friday 14:30 for 45 min #work", "पानी पीना हर दिन 9 बजे".
- **Brain dump:** empty your head, and it is split into tasks (AI sorts it if a key is set).
- **My week:** time-block calendar grid. Tap a slot to add, tap a block to edit. Calendar filters (work, personal, family, health, study), a now-line, the day's agenda and an **Eisenhower priority matrix**.
- **Tasks:** time, duration, reminders, repeats (daily, weekdays, weekly, monthly), subtasks with **AI break-down**, an **if–then plan**, goal links, Top 3, important / urgent flags. Tasks postponed 3 or more times are flagged.
- **Deep focus:** Pomodoro timer tied to a task. It stays accurate when the phone is locked, notifies at the end, logs focus minutes and keeps the screen awake.
- **Daily shutdown:** completed and unfinished tasks, carry-over to tomorrow, wins, gratitude, reflection, tomorrow's Top 3, and an AI insight. There is also an AI **weekly review**.

**Goals & habits**
- **Goal architect:** type or *speak* all your goals for the year. AI creates SMART goals with milestones and metrics, supporting habits with cues and reminders, and the first next steps.
- Goals: progress rings, milestones, measurable targets, linked tasks.
- Habits: weekly dots, streaks, cues, daily reminders, and a "Habit of the week" on Today.

**Wellness cards (from the reel)**
- Sleep gauge with a dot-matrix clock, a goal band and "Phone away 30 min before bed".
- Food & water with an animated glass, plus glass / plus bottle buttons and undo.
- Move my body: swipe-to-complete workout slider, weekly count and steps.
- Sugar-free streak with medals.
- Supplements: tap the pills you've taken.
- My mind today: mood and energy check-in, a 12-week mood heatmap and an energy sparkline.

**Life hub (Groceries, Skin & Hair, Money, Rules)**
- **Groceries:** type or speak several items at once ("milk, 6 eggs, 2 kg rice"). Items are sorted by aisle automatically (works in 10 languages), duplicates merge, there are "Buy again" suggestions from your history, and you can share the list to WhatsApp or Messages. **Plan meals & make list** asks the food coach for a 5-day plan and fills in the missing ingredients.
- **Skin & Hair:** a weekly routine with named days (Exfoliate night, Retinol night, Recovery · wash day…). Morning skin, night skin and hair cards each have tick circles and step counts. The ⇄ button on a step edits it, moves it between sections, reorders it, copies it to other days or deletes it. Also: "+ Add step", "Rename day" and "Reset to default". A **Products** shelf flags products that have expired or expire soon after opening.
- **Money:** month and week views with a navigator. Shows "Left this month" (income − spent), income source cards, a stacked category bar, and quick expense entry (amount, what for, date, category chips). Also a monthly bills checklist with due dates and paid state per month, "Where it went" bars and a "Spending by week" chart. The currency follows your language and can be changed.
- **Rules:** personal rules you decide once, with a daily "kept" tick, streaks and research-backed ideas.
- **At a glance** on Today shows routine progress, items to buy and money left.
- Coaches can act on all of these: "add paneer and spinach to my list", "I spent 450 on dinner", "add my wifi bill, 799 on the 7th", "make a rule: no food delivery on weekdays".

**AI coaches (bring your own key)**
- Life planner, Sleep, Food, Fitness, Focus, Calm, Money, and Stars (a horoscope, just for fun).
- Every coach sees your real context: today's tasks, overdue and upcoming tasks, goals, habits, sleep, water, mood and focus.
- Coaches reply in **your language** and return structured actions that the app applies for you, shown as "Done for you".
- Providers: **Gemini** (direct, default model `gemini-flash-latest`) or **OpenRouter** (any model; default `openrouter/auto`). Use "Load models" to pick from the live list (free OpenRouter models are marked 🆓), and "Test" to check your key.
- Keys are stored in the device's encrypted keychain (iOS Keychain / Android Keystore) and are sent only to the provider you choose. There is no middle server.

**Voice**
- Mic buttons in quick add, brain dump, notes, the task title field, goal architect and coach chat, using on-device speech recognition in your language.
- Coaches can read replies aloud (text-to-speech). Long-press any message to hear it.

**Reminders**
- Task reminders with **Mark done** and **Snooze 10 min** action buttons.
- Morning-planning and evening-shutdown rituals, optional water reminders, habit reminders. Everything is localized.

**Accounts, privacy & your data**
- Sign up and sign in (several accounts per device). Passwords are salted and hashed; each account's data is kept separate.
- Optional **Face ID / fingerprint lock**.
- **Export anytime:** full backup (JSON), tasks (CSV that opens in Excel, UTF-8 safe), expenses and bills (CSV), calendar (ICS with alarms and repeat rules, for Google / Apple calendars), notes, goals, rules, groceries, skin and hair routine and journal (Markdown). **Restore** from backup.
- Delete all data with one button.

**Languages:** English, हिन्दी, Hinglish, Español, Français, Deutsch, Português, বাংলা, தமிழ், Bahasa Indonesia. The UI, notifications, AI replies, speech recognition and dates all follow the chosen language.

**Design:** three themes: **Dark** (purple glass), **Light**, and **Pearl** (neutral grey and white glass with black pills and green ticks). Plus radial glows, dot-matrix numerals and haptics. Phones get a floating tab bar (Today, My week, Life, Coaches, Me). Tablets and desktops get a sidebar, or a top pill navigation bar in Pearl. Change the theme in Me → Appearance, or tap the sun/moon icon on Today to cycle through them.

## Why these features (the research behind it)

| Feature | Evidence |
|---|---|
| If–then plans on tasks and habit cues | Implementation intentions: d≈0.65 on goal attainment across 94 tests (Gollwitzer & Sheeran, 2006); confirmed across 642 tests (Sheeran et al., 2024). Works best when motivation already exists, so it is paired with "why" on goals. |
| Brain dump + inbox | Writing a plan for unfinished goals reduces their intrusive pull on attention (Masicampo & Baumeister, 2011). |
| Top 3 / MIT, Eisenhower matrix | Limiting daily priorities beats long lists; separating important from urgent reduces reactive work. |
| Time blocking, duration estimates, buffers | Counters the planning fallacy (people underestimate durations). The AI planner leaves about 20% buffer. |
| Pomodoro focus + break nudges | Time-boxing lowers the cost of starting; short breaks reduce fatigue. |
| Habit streaks, weekly targets, cues | Habits form through context-dependent repetition; automaticity took a median of 66 days in one study (Lally et al., 2010). Weekly targets (not "never miss") avoid all-or-nothing collapse. |
| Daily shutdown & weekly review | Closing open loops, carrying tasks over deliberately and reflecting improves next-day planning. |
| Sleep, water, movement and mood next to tasks | Energy drives output. Coaches use these signals, for example scheduling deep work at peak hours. |

## Run it

```bash
npm install
npx expo start          # scan the QR code with Expo Go (most features)
```

**Voice input needs a development or production build** (the speech-recognition module isn't part of Expo Go). Everything else, including AI, reminders and export, works in Expo Go.

### Build installable apps (no Xcode or Android Studio needed)

```bash
npx eas-cli@latest login
npx eas-cli@latest build -p android --profile preview      # .apk to install directly
npx eas-cli@latest build -p ios --profile development      # iPhone dev build
npx eas-cli@latest build -p all --profile production       # store builds
npx eas-cli@latest submit -p android|ios                    # upload to Play Store / App Store
```

Change `ios.bundleIdentifier` and `android.package` in `app.json` (currently `com.lumora.planner`) to your own before publishing.

### Get an AI key
- Gemini: https://aistudio.google.com/app/apikey (free tier available)
- OpenRouter: https://openrouter.ai/keys (many free models)

In the app, open **Me → AI assistant**, choose a provider, paste the key and tap **Test**.

## Project structure

```
src/app/                 screens (Expo Router)
  (auth)/                sign-in, sign-up
  (tabs)/                index (Today), week, life (hub), groceries, selfcare, money,
                         rules, notes (Notebook), goals, coaches, me
  coach/[id].tsx         coach chat
  focus.tsx, review.tsx, stars.tsx, onboarding.tsx
src/components/          ui kit, task editor + quick add + mic, wellness cards, widgets (gauge, glass, ring, heatmap…)
src/lib/
  ai.ts                  Gemini + OpenRouter client, key storage, model listing
  assistant.ts           coach personas, context builder, action schema + executor
  nlp.ts                 offline multilingual quick-add parser
  notifications.ts       reminders, rituals, actionable notifications
  voice.ts               speech-to-text + text-to-speech
  export.ts              JSON / CSV / ICS / Markdown export, backup restore
  life.ts, lifeOps.ts    groceries, skin & hair, money and rules helpers + state operations
src/store/               zustand stores (auth, data, ui) persisted per account
src/i18n/                10 languages
```

## Notes & limits
- Accounts are **local to the device** by design (privacy-first, no server). To move to a new phone, export a backup and restore it there. Cloud sync (for example Supabase or Firebase) can be added later on top of the same data model.
- On the web build, keys use browser storage instead of a keychain, and reminders and voice are unavailable. The web build is meant for quick previews; Android and iOS are the targets.
