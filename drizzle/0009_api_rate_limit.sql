CREATE TABLE IF NOT EXISTS api_rate_limit_windows (
 bucket text PRIMARY KEY, hits integer NOT NULL CHECK(hits>0), expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_api_rate_limit_expiry ON api_rate_limit_windows(expires_at);
