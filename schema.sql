-- SpeakUp database schema

CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  telegram_id BIGINT UNIQUE NOT NULL,
  username VARCHAR(255),
  first_name VARCHAR(255),
  language VARCHAR(10) DEFAULT 'uz',
  membership_date TIMESTAMP DEFAULT NOW(),
  subscription_expires TIMESTAMP,
  is_subscribed BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE subscriptions (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  plan VARCHAR(50) NOT NULL,
  start_date TIMESTAMP DEFAULT NOW(),
  end_date TIMESTAMP NOT NULL,
  payment_id INTEGER REFERENCES payments(id),
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE topics (
  id SERIAL PRIMARY KEY,
  name_uz VARCHAR(255),
  name_en VARCHAR(255),
  exam_type VARCHAR(20) NOT NULL CHECK (exam_type IN ('ielts','multilevel')),
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE questions (
  id SERIAL PRIMARY KEY,
  topic_id INTEGER REFERENCES topics(id) ON DELETE SET NULL,
  part INTEGER NOT NULL CHECK (part IN (1,2,3)),
  exam_type VARCHAR(20) NOT NULL CHECK (exam_type IN ('ielts','multilevel')),
  question_text TEXT NOT NULL,
  cue_card TEXT,
  bullet_points JSONB DEFAULT '[]',
  prep_seconds INTEGER DEFAULT 0,
  speak_seconds INTEGER DEFAULT 0,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE test_sessions (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  exam_type VARCHAR(20) NOT NULL,
  mode VARCHAR(20) NOT NULL,
  total_answers INTEGER DEFAULT 0,
  overall_score NUMERIC(4,2),
  status VARCHAR(20) DEFAULT 'in_progress',
  started_at TIMESTAMP DEFAULT NOW(),
  completed_at TIMESTAMP
);

CREATE TABLE answers (
  id SERIAL PRIMARY KEY,
  session_id INTEGER REFERENCES test_sessions(id) ON DELETE CASCADE,
  question_id INTEGER REFERENCES questions(id) ON DELETE SET NULL,
  part INTEGER NOT NULL,
  answer_index INTEGER NOT NULL,
  duration_seconds INTEGER DEFAULT 0,
  word_count INTEGER DEFAULT 0,
  score NUMERIC(4,2),
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE recordings (
  id SERIAL PRIMARY KEY,
  answer_id INTEGER REFERENCES answers(id) ON DELETE CASCADE,
  file_url TEXT NOT NULL,
  file_name TEXT,
  mime_type VARCHAR(100),
  size_bytes INTEGER,
  duration_seconds INTEGER DEFAULT 0,
  uploaded_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE transcriptions (
  id SERIAL PRIMARY KEY,
  answer_id INTEGER REFERENCES answers(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  language VARCHAR(10) DEFAULT 'en',
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE evaluations (
  id SERIAL PRIMARY KEY,
  answer_id INTEGER REFERENCES answers(id) ON DELETE CASCADE,
  overall_band NUMERIC(3,1),
  fluency NUMERIC(3,1),
  lexical NUMERIC(3,1),
  grammar NUMERIC(3,1),
  pronunciation NUMERIC(3,1),
  cefr_level VARCHAR(10),
  wpm NUMERIC(5,2),
  filler_words JSONB DEFAULT '[]',
  repeated_words JSONB DEFAULT '[]',
  grammar_corrections JSONB DEFAULT '[]',
  vocabulary_tips JSONB DEFAULT '[]',
  suggestions TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE feedback (
  id SERIAL PRIMARY KEY,
  evaluation_id INTEGER REFERENCES evaluations(id) ON DELETE CASCADE,
  area VARCHAR(50),
  suggestion TEXT,
  priority INTEGER DEFAULT 1
);

CREATE TABLE payments (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  amount NUMERIC(10,2),
  currency VARCHAR(10) DEFAULT 'UZS',
  provider VARCHAR(50),
  status VARCHAR(20) DEFAULT 'pending',
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_users_telegram_id ON users(telegram_id);
CREATE INDEX idx_answers_session ON answers(session_id);
CREATE INDEX idx_recordings_answer ON recordings(answer_id);
CREATE INDEX idx_evaluations_answer ON evaluations(answer_id);
CREATE INDEX idx_questions_exam_part ON questions(exam_type, part);
CREATE INDEX idx_sessions_user ON test_sessions(user_id);
