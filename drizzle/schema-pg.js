import { pgTable, serial, varchar, text, timestamp, integer, numeric } from "drizzle-orm/pg-core";

export const appSettings = pgTable("app_settings", {
  id: serial("id").primaryKey(),
  key: varchar("key", { length: 100 }).notNull().unique(),
  value: text("value"),
});

export const inspectionSections = pgTable("inspection_sections", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const inspectionItems = pgTable("inspection_items", {
  id: serial("id").primaryKey(),
  sectionId: integer("section_id")
    .notNull()
    .references(() => inspectionSections.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 255 }).notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const inspectionShifts = pgTable("inspection_shifts", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 100 }).notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const penaltyTypes = pgTable("penalty_types", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  defaultAmount: numeric("default_amount", { precision: 10, scale: 2 }).notNull().default("0.00"),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const inspectionReports = pgTable("inspection_reports", {
  id: serial("id").primaryKey(),
  reportDate: varchar("report_date", { length: 20 }).notNull(),
  shiftId: integer("shift_id"),
  shiftName: varchar("shift_name", { length: 100 }),
  notes: text("notes"),
  passCount: integer("pass_count").notNull().default(0),
  failCount: integer("fail_count").notNull().default(0),
  penaltyTotal: numeric("penalty_total", { precision: 10, scale: 2 }).notNull().default("0.00"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const reportItems = pgTable("report_items", {
  id: serial("id").primaryKey(),
  reportId: integer("report_id")
    .notNull()
    .references(() => inspectionReports.id, { onDelete: "cascade" }),
  sectionId: integer("section_id"),
  sectionName: varchar("section_name", { length: 255 }),
  itemId: integer("item_id"),
  itemName: varchar("item_name", { length: 255 }).notNull(),
  status: varchar("status", { length: 20 }).notNull().default("pass"),
  note: text("note"),
});

export const reportPenalties = pgTable("report_penalties", {
  id: serial("id").primaryKey(),
  reportId: integer("report_id")
    .notNull()
    .references(() => inspectionReports.id, { onDelete: "cascade" }),
  penaltyTypeId: integer("penalty_type_id"),
  name: varchar("name", { length: 255 }).notNull(),
  amount: numeric("amount", { precision: 10, scale: 2 }).notNull().default("0.00"),
  count: integer("count").notNull().default(1),
  note: text("note"),
});

