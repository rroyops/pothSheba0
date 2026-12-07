-- Phase 8: Enforce database-level uniqueness on normalized phone numbers
CREATE UNIQUE INDEX IF NOT EXISTS idx_user_accounts_normalized_phone
ON user_accounts ((
  CASE
    WHEN length(replace(replace(trim(phone), ' ', ''), '-', '')) = 11
         AND substr(replace(replace(trim(phone), ' ', ''), '-', ''), 1, 2) = '01'
    THEN '+880' || substr(replace(replace(trim(phone), ' ', ''), '-', ''), 2)
    WHEN length(replace(replace(trim(phone), ' ', ''), '-', '')) = 13
         AND substr(replace(replace(trim(phone), ' ', ''), '-', ''), 1, 4) = '8801'
    THEN '+' || replace(replace(trim(phone), ' ', ''), '-', '')
    ELSE replace(replace(trim(phone), ' ', ''), '-', '')
  END
));
