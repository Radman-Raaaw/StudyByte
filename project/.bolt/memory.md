# Project memory

## Product intent & audience

- Retro-themed educational study website for young students; professional enough for parents/teachers, playful enough to keep kids engaged.
- Core goal: engagement and retention via retro-game mechanics — occasional "Byte Break" quiz pop-ups plus a quest/XP loop and daily nudges to fight procrastination.
- Full study dashboard: subjects, tasks, flashcards, progress tracking, adaptive "Smart Coach", and a connected Quest Board.

## Brand personality & voice

- "Classic handheld console meets classroom": nostalgic, friendly, encouraging — polished, not toy-like.
- Voice is upbeat and kid-appropriate; coach/nudge copy feels like a supportive game mentor.

## Visual design & UX direction

- Palette: cream background, forest green primary, orange and teal accents (retro handheld inspired).
- Pixel/retro typography and chunky UI treatments with clean spacing; reads as intentional design, not novelty.
- Dashboard layout: work queue, learning lab (flashcards), progress view, Quest Board, and smart-activity pop-up layer.
- Byte Break pop-ups are short, skippable, non-intrusive; nudges never interrupt focused sessions.
- Fully responsive; game-like feedback states (XP, rewards) while remaining accessible.

## Decisions, constraints & rationale

- Stack: Vite + React, JSX, Tailwind, lucide-react icons; `@/` path alias (global instructions apply, not restated).
- Codebase is TypeScript (`.tsx` files); SQL scripts exist for Supabase database setup, alongside CSS, HTML shell, and JS/JSON config.
- Engagement layer added as a connected "Quest Board" screen (dedicated nav entry) rather than a disconnected feature — quests advance from existing actions (completing work, finishing quizzes, asking the coach).
- XP rewards and once-per-day reward claiming are persisted via the shared study data model; extend that model for new features rather than duplicating storage.
- Daily productivity nudge: in-app check-in plus optional browser notification permission; user-selectable reminder time is saved. Browser alerts work while the app is open; in-app reminder is the fallback if permission is denied.
- Quest rewards must feel earned: fresh users complete activities in the current session rather than inheriting seeded demo scores.
- Missing-icon build issue in reminder controls was fixed; type check and production build pass.

## Open questions & assumptions

- SQL/Supabase setup exists, but whether the app actually connects to Supabase vs. local/demo persistence is unconfirmed; multi-user sync unclear.
- Byte Break frequency/trigger rules remain assistant-chosen; confirm cadence preference.
- Age range of "young users" undefined; tone and reading level may need tuning.
- Ideal quest cadence/difficulty curve and whether notifications should escalate (streak reminders) are untested with real users.