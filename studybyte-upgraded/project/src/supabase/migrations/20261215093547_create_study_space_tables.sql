/*
# Create shared study space tables

1. New Tables
- `subjects` stores the student-facing subject cards and their visual identity.
- `tasks` stores homework, revision, and assessment deadlines linked to a subject.
- `quiz_attempts` stores learning activity scores so progress can be shown over time.
2. Columns
- `subjects.id`, `name`, `code`, `icon`, `color`, and `created_at` describe each subject.
- `tasks.id`, `subject_id`, `title`, `kind`, `due_date`, `priority`, `completed`, and `created_at` describe each piece of work.
- `quiz_attempts.id`, `subject_id`, `score`, `total`, and `completed_at` record quiz results.
3. Security
- Row-level security is enabled on all three tables.
- This is a no-sign-in demo workspace, so anon and authenticated roles can read and manage the shared sample workspace.
- CRUD policies are separated by operation and grants are limited to the operations used by the app.
4. Important Notes
- Seed rows are inserted only when their stable subject codes or task titles are not already present.
- No real student identity data is stored.
*/

CREATE TABLE IF NOT EXISTS public.subjects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  code text NOT NULL UNIQUE,
  icon text NOT NULL DEFAULT 'book-open',
  color text NOT NULL DEFAULT 'sage',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id uuid NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  title text NOT NULL,
  kind text NOT NULL DEFAULT 'homework',
  due_date date NOT NULL,
  priority text NOT NULL DEFAULT 'medium',
  completed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.quiz_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id uuid NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  score integer NOT NULL CHECK (score >= 0),
  total integer NOT NULL CHECK (total > 0),
  completed_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_attempts ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.subjects TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tasks TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.quiz_attempts TO anon, authenticated;

DROP POLICY IF EXISTS "Shared workspace subjects read" ON public.subjects;
CREATE POLICY "Shared workspace subjects read" ON public.subjects FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "Shared workspace subjects create" ON public.subjects;
CREATE POLICY "Shared workspace subjects create" ON public.subjects FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "Shared workspace subjects update" ON public.subjects;
CREATE POLICY "Shared workspace subjects update" ON public.subjects FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Shared workspace subjects delete" ON public.subjects;
CREATE POLICY "Shared workspace subjects delete" ON public.subjects FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Shared workspace tasks read" ON public.tasks;
CREATE POLICY "Shared workspace tasks read" ON public.tasks FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "Shared workspace tasks create" ON public.tasks;
CREATE POLICY "Shared workspace tasks create" ON public.tasks FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "Shared workspace tasks update" ON public.tasks;
CREATE POLICY "Shared workspace tasks update" ON public.tasks FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Shared workspace tasks delete" ON public.tasks;
CREATE POLICY "Shared workspace tasks delete" ON public.tasks FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Shared workspace quizzes read" ON public.quiz_attempts;
CREATE POLICY "Shared workspace quizzes read" ON public.quiz_attempts FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "Shared workspace quizzes create" ON public.quiz_attempts;
CREATE POLICY "Shared workspace quizzes create" ON public.quiz_attempts FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "Shared workspace quizzes update" ON public.quiz_attempts;
CREATE POLICY "Shared workspace quizzes update" ON public.quiz_attempts FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Shared workspace quizzes delete" ON public.quiz_attempts;
CREATE POLICY "Shared workspace quizzes delete" ON public.quiz_attempts FOR DELETE TO anon, authenticated USING (true);

INSERT INTO public.subjects (name, code, icon, color)
VALUES
  ('Mathematics', 'MATH', 'calculator', 'orange'),
  ('Biology', 'BIO', 'leaf', 'teal'),
  ('History', 'HIST', 'landmark', 'blue'),
  ('Creative Arts', 'ART', 'palette', 'coral')
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.tasks (subject_id, title, kind, due_date, priority)
SELECT subjects.id, seed.title, seed.kind, seed.due_date::date, seed.priority
FROM (
  VALUES
    ('MATH', 'Finish algebra practice set', 'Homework', CURRENT_DATE + 1, 'high'),
    ('BIO', 'Review cell structure flashcards', 'Revision', CURRENT_DATE + 2, 'medium'),
    ('HIST', 'Draft industrial revolution timeline', 'Project', CURRENT_DATE + 4, 'low')
) AS seed(code, title, kind, due_date, priority)
JOIN public.subjects ON subjects.code = seed.code
WHERE NOT EXISTS (SELECT 1 FROM public.tasks WHERE tasks.title = seed.title);

INSERT INTO public.quiz_attempts (subject_id, score, total)
SELECT subjects.id, 8, 10
FROM public.subjects
WHERE subjects.code = 'BIO'
  AND NOT EXISTS (
    SELECT 1 FROM public.quiz_attempts
    WHERE quiz_attempts.subject_id = subjects.id
  );