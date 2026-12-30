import { relations } from 'drizzle-orm';
import {
  doublePrecision,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull(),
  photoUrl: text('photo_url'),
  currentStreak: integer('current_streak').notNull().default(0),
  bestStreak: integer('best_streak').notNull().default(0),
  totalCompleted: integer('total_completed').notNull().default(0),
  bestScore: integer('best_score').notNull().default(0),
  totalHistoricalScore: integer('total_historical_score').notNull().default(0),
  totalPerfects: integer('total_perfects').notNull().default(0),
  totalCatches: integer('total_catches').notNull().default(0),
  totalOpportunities: integer('total_opportunities').notNull().default(0),
  lastChallengeDate: text('last_challenge_date'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const officialMatches = pgTable(
  'official_matches',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    challengeDate: text('challenge_date').notNull(),
    status: text('status').notNull().default('IN_PROGRESS'),
    startedAt: timestamp('started_at').defaultNow().notNull(),
    completedAt: timestamp('completed_at'),
    durationMs: integer('duration_ms').notNull().default(0),
    score: integer('score').notNull().default(0),
    catches: integer('catches').notNull().default(0),
    perfects: integer('perfects').notNull().default(0),
    excellents: integer('excellents').notNull().default(0),
    goods: integer('goods').notNull().default(0),
    misses: integer('misses').notNull().default(0),
    opportunities: integer('opportunities').notNull().default(0),
    livesLeft: integer('lives_left').notNull().default(3),
    maxCombo: integer('max_combo').notNull().default(0),
    accuracyPct: doublePrecision('accuracy_pct').notNull().default(0),
    totalCaptureTimeMs: integer('total_capture_time_ms').notNull().default(0),
    eventsJson: text('events_json'),
  },
  (table) => [
    uniqueIndex('official_matches_user_date_uidx').on(table.userId, table.challengeDate),
    index('official_matches_date_score_idx').on(table.challengeDate, table.status, table.score),
  ],
);

export const usersRelations = relations(users, ({ many }) => ({
  matches: many(officialMatches),
}));

export const officialMatchesRelations = relations(officialMatches, ({ one }) => ({
  user: one(users, {
    fields: [officialMatches.userId],
    references: [users.id],
  }),
}));
