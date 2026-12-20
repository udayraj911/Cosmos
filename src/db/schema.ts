import { relations } from 'drizzle-orm';
import { integer, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  photoUrl: text('photo_url'),
  division: text('division').default('ASTRO_EXPLORATION'),
  sector: text('sector').default('SECTOR_07_ORION'),
  quote: text('quote'),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const cosmosSystems = pgTable('cosmos_systems', {
  id: serial('id').primaryKey(),
  systemId: text('system_id').notNull().unique(),
  userId: text('user_id')
    .references(() => users.uid)
    .notNull(),
  title: text('title').notNull(),
  pagesData: text('pages_data').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const userProgress = pgTable('user_progress', {
  id: serial('id').primaryKey(),
  userId: text('user_id')
    .references(() => users.uid)
    .notNull()
    .unique(),
  highScore: integer('high_score').default(0).notNull(),
  completedMissions: text('completed_missions').default('[]'),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const userConsents = pgTable('user_consents', {
  id: serial('id').primaryKey(),
  userId: text('user_id')
    .references(() => users.uid)
    .notNull(),
  documentType: text('document_type').notNull(),
  documentVersion: text('document_version').notNull(),
  acceptedAt: timestamp('accepted_at').defaultNow().notNull(),
  source: text('source').default('web_app').notNull(),
});

export const studioWorkspaces = pgTable('studio_workspaces', {
  id: serial('id').primaryKey(),
  workspaceId: text('workspace_id').notNull().unique(),
  userId: text('user_id')
    .references(() => users.uid)
    .notNull(),
  title: text('title').notNull(),
  datasetId: text('dataset_id').notNull(),
  compareId: text('compare_id').default(''),
  chartType: text('chart_type').default('line').notNull(),
  selectedVariable: text('selected_variable').default(''),
  selectedUnit: text('selected_unit').default(''),
  aggregation: text('aggregation').default('raw').notNull(),
  startDate: text('start_date').default(''),
  endDate: text('end_date').default(''),
  normalizeComparison: integer('normalize_comparison').default(1).notNull(),
  showTrendline: integer('show_trendline').default(1).notNull(),
  showAnomalies: integer('show_anomalies').default(1).notNull(),
  notes: text('notes').default('').notNull(),
  configJson: text('config_json').default('{}').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many, one }) => ({
  cosmosSystems: many(cosmosSystems),
  consents: many(userConsents),
  studioWorkspaces: many(studioWorkspaces),
  progress: one(userProgress, {
    fields: [users.uid],
    references: [userProgress.userId],
  }),
}));

export const cosmosSystemsRelations = relations(cosmosSystems, ({ one }) => ({
  author: one(users, {
    fields: [cosmosSystems.userId],
    references: [users.uid],
  }),
}));

export const userProgressRelations = relations(userProgress, ({ one }) => ({
  user: one(users, {
    fields: [userProgress.userId],
    references: [users.uid],
  }),
}));

export const userConsentsRelations = relations(userConsents, ({ one }) => ({
  user: one(users, {
    fields: [userConsents.userId],
    references: [users.uid],
  }),
}));

export const studioWorkspacesRelations = relations(studioWorkspaces, ({ one }) => ({
  owner: one(users, {
    fields: [studioWorkspaces.userId],
    references: [users.uid],
  }),
}));
