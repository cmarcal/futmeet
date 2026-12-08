-- Room visibility (FM-255, ADR 042). Every room is public for now; 'private' is allowed by the
-- column so a later change can use it. No endpoint accepts a visibility value.
ALTER TABLE rooms ADD COLUMN visibility TEXT NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'private'));
