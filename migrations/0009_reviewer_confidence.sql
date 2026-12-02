-- Reviewer-declared confidence is explicitly subjective, never model-generated.
ALTER TABLE policy_assessments
  ADD COLUMN reviewer_confidence TEXT NOT NULL DEFAULT 'undetermined'
  CHECK (reviewer_confidence IN ('low','medium','high','undetermined'));
