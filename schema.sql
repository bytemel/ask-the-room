-- The app runs these itself on first request (lib/db.js). Kept here so you can read the shape.
create schema if not exists ask_the_room;

create table if not exists ask_the_room.rooms (
  id bigserial primary key,
  slug text not null unique,
  title text not null,
  key_hash text not null,            -- sha256 of the moderator key; the key itself is never stored
  open boolean not null default true,
  premod boolean not null default false,   -- approve questions before they show
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists ask_the_room.questions (
  id bigserial primary key,
  room_id bigint not null references ask_the_room.rooms(id) on delete cascade,
  body text not null,
  name text not null default '',
  votes int not null default 0,      -- kept in step with the votes table in the same statement
  status text not null default 'live' check (status in ('pending', 'live', 'answered', 'hidden')),
  pinned boolean not null default false,
  seeded boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists questions_room on ask_the_room.questions (room_id, status);

-- One row per voter per question. The primary key is the double-vote guard.
create table if not exists ask_the_room.votes (
  question_id bigint not null references ask_the_room.questions(id) on delete cascade,
  voter text not null,               -- sha256 of a random id the browser keeps
  primary key (question_id, voter)
);

create table if not exists ask_the_room.hits (
  bucket text primary key,
  n int not null,
  expires_at timestamptz not null
);
