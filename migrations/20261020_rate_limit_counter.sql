CREATE TABLE IF NOT EXISTS public.rate_limit_counter (
  rule text NOT NULL,
  scope text NOT NULL,
  subject_digest text NOT NULL,
  window_start bigint NOT NULL,
  count integer NOT NULL,
  expires_at timestamptz NOT NULL,
  PRIMARY KEY (rule, scope, subject_digest, window_start)
);

CREATE INDEX IF NOT EXISTS rate_limit_counter_expires_at_idx
  ON public.rate_limit_counter (expires_at);
