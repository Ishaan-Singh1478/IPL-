-- IPL Universe — PostgreSQL-compatible reference schema
-- The local runtime uses Node.js built-in node:sqlite (zero external DB setup required)
-- with an identical relational schema for seamless PostgreSQL deployment.

CREATE TABLE franchises (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  owner TEXT NOT NULL,
  primary_color TEXT NOT NULL,
  secondary_color TEXT NOT NULL,
  accent_color TEXT NOT NULL,
  home_venue TEXT NOT NULL,
  default_pitch TEXT NOT NULL CHECK (default_pitch IN ('Flat','Green','Dry','Hard Wicket')),
  purse_left_cr REAL,
  spent_cr REAL,
  purse_display TEXT,
  spent_display TEXT,
  default_temp REAL DEFAULT 31,
  default_humidity REAL DEFAULT 55,
  default_wind REAL DEFAULT 13,
  default_cloud REAL DEFAULT 25,
  default_dew REAL DEFAULT 0.45
);

CREATE TABLE auth_credentials (
  role_key TEXT PRIMARY KEY,       -- 'ADMIN' or franchise code ('CSK'..'LSG')
  display_name TEXT NOT NULL,
  is_admin INTEGER NOT NULL DEFAULT 0,
  franchise_code TEXT,
  pin_hash TEXT NOT NULL,          -- scrypt salt:derived_hex
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER,
  updated_at TEXT NOT NULL
);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  role_key TEXT NOT NULL REFERENCES auth_credentials(role_key),
  is_admin INTEGER NOT NULL,
  franchise_code TEXT,
  created_at INTEGER NOT NULL,
  last_active_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  revoked INTEGER NOT NULL DEFAULT 0,
  ip_address TEXT
);

CREATE TABLE players (
  id INTEGER PRIMARY KEY,
  pdf1_no INTEGER,
  name TEXT NOT NULL,
  pdf1_name TEXT,
  role TEXT NOT NULL CHECK (role IN ('WK','BAT','AR','BOWL')),
  overseas INTEGER NOT NULL DEFAULT 0,
  nationality TEXT NOT NULL,
  bowling_style TEXT NOT NULL DEFAULT 'PACE' CHECK (bowling_style IN ('PACE','SPIN')),
  bat INTEGER NOT NULL CHECK (bat BETWEEN 0 AND 100),
  bowl INTEGER NOT NULL CHECK (bowl BETWEEN 0 AND 100),
  field INTEGER NOT NULL CHECK (field BETWEEN 0 AND 100),
  orig_bat INTEGER NOT NULL,
  orig_bowl INTEGER NOT NULL,
  orig_field INTEGER NOT NULL,
  provisional INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL,
  team_code TEXT REFERENCES franchises(code),
  squad_status TEXT,
  price_cr REAL,
  base_price_cr REAL NOT NULL DEFAULT 0.5,
  auction_set INTEGER,
  photo_url TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE auction_pool (
  pdf1_no INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  section TEXT NOT NULL,
  team_or_set TEXT NOT NULL,
  category_or_role TEXT NOT NULL,
  role TEXT NOT NULL,
  overseas INTEGER NOT NULL DEFAULT 0,
  pdf1_bat INTEGER NOT NULL,
  pdf1_bowl INTEGER NOT NULL,
  pdf1_field INTEGER NOT NULL,
  provisional INTEGER NOT NULL DEFAULT 0,
  matched_pdf2 INTEGER NOT NULL DEFAULT 0,
  pdf2_team TEXT,
  pdf2_name TEXT,
  base_price_cr REAL NOT NULL
);
