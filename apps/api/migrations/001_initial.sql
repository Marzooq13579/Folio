CREATE TABLE users (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text NOT NULL UNIQUE CHECK(email=lower(trim(email)) AND length(email)<=254),
 password_hash text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE sessions (
 token_hash text PRIMARY KEY, user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 expires_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sessions_expiry ON sessions(expires_at);
CREATE TABLE categories (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 name text NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 40), version integer NOT NULL DEFAULT 1 CHECK(version>0),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(user_id,id)
);
CREATE UNIQUE INDEX categories_name ON categories(user_id,lower(name));
CREATE TABLE tags (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 name text NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 40), version integer NOT NULL DEFAULT 1 CHECK(version>0),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(user_id,id)
);
CREATE UNIQUE INDEX tags_name ON tags(user_id,lower(name));
CREATE TABLE notes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 title text NOT NULL CHECK(length(trim(title)) BETWEEN 1 AND 160), body text NOT NULL DEFAULT '' CHECK(length(body)<=30000),
 category_id uuid, version integer NOT NULL DEFAULT 1 CHECK(version>0), created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(user_id,id),
 FOREIGN KEY(user_id,category_id) REFERENCES categories(user_id,id),
 search_vector tsvector GENERATED ALWAYS AS (setweight(to_tsvector('english',title),'A') || setweight(to_tsvector('english',body),'B')) STORED
);
CREATE INDEX notes_search ON notes USING gin(search_vector);
CREATE INDEX notes_owner_updated ON notes(user_id,updated_at DESC,id);
CREATE INDEX notes_category ON notes(user_id,category_id);
CREATE TABLE note_tags (
 user_id uuid NOT NULL, note_id uuid NOT NULL, tag_id uuid NOT NULL, PRIMARY KEY(user_id,note_id,tag_id),
 FOREIGN KEY(user_id,note_id) REFERENCES notes(user_id,id) ON DELETE CASCADE,
 FOREIGN KEY(user_id,tag_id) REFERENCES tags(user_id,id) ON DELETE CASCADE
);
CREATE INDEX note_tags_tag ON note_tags(user_id,tag_id,note_id);
CREATE TABLE tasks (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 title text NOT NULL CHECK(length(trim(title)) BETWEEN 1 AND 160), description text NOT NULL DEFAULT '' CHECK(length(description)<=4000),
 status text NOT NULL DEFAULT 'todo' CHECK(status IN ('todo','in_progress','done')),
 priority text NOT NULL DEFAULT 'medium' CHECK(priority IN ('low','medium','high')), due_date date,
 version integer NOT NULL DEFAULT 1 CHECK(version>0), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 search_vector tsvector GENERATED ALWAYS AS (setweight(to_tsvector('english',title),'A') || setweight(to_tsvector('english',description),'B')) STORED
);
CREATE INDEX tasks_search ON tasks USING gin(search_vector);
CREATE INDEX tasks_owner_status_due ON tasks(user_id,status,due_date,id);
CREATE INDEX tasks_owner_updated ON tasks(user_id,updated_at DESC,id);


