import { mysqlTable, int, varchar, text, mediumtext, datetime, decimal } from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";

export const appSettings = mysqlTable("app_settings", {
  id: int("id").autoincrement().primaryKey(),
  key: varchar("key", { length: 100 }).notNull().unique(),
  value: mediumtext("value"),
});

export const inspectionSections = mysqlTable("inspection_sections", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  sortOrder: int("sort_order").notNull().default(0),
  createdAt: datetime("created_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
});

export const inspectionItems = mysqlTable("inspection_items", {
  id: int("id").autoincrement().primaryKey(),
  sectionId: int("section_id")
    .notNull()
    .references(() => inspectionSections.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 255 }).notNull(),
  sortOrder: int("sort_order").notNull().default(0),
  createdAt: datetime("created_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
});

export const inspectionShifts = mysqlTable("inspection_shifts", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 100 }).notNull(),
  sortOrder: int("sort_order").notNull().default(0),
  createdAt: datetime("created_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
});

export const penaltyTypes = mysqlTable("penalty_types", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  defaultAmount: decimal("default_amount", { precision: 10, scale: 2 }).notNull().default("0.00"),
  sortOrder: int("sort_order").notNull().default(0),
  createdAt: datetime("created_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
});

export const inspectionReports = mysqlTable("inspection_reports", {
  id: int("id").autoincrement().primaryKey(),
  reportDate: varchar("report_date", { length: 20 }).notNull(),
  shiftId: int("shift_id"),
  shiftName: varchar("shift_name", { length: 100 }),
  notes: text("notes"),
  passCount: int("pass_count").notNull().default(0),
  failCount: int("fail_count").notNull().default(0),
  penaltyTotal: decimal("penalty_total", { precision: 10, scale: 2 }).notNull().default("0.00"),
  createdAt: datetime("created_at").notNull().default(sql`(CURRENT_TIMESTAMP)`),
});

export const reportItems = mysqlTable("report_items", {
  id: int("id").autoincrement().primaryKey(),
  reportId: int("report_id")
    .notNull()
    .references(() => inspectionReports.id, { onDelete: "cascade" }),
  sectionId: int("section_id"),
  sectionName: varchar("section_name", { length: 255 }),
  itemId: int("item_id"),
  itemName: varchar("item_name", { length: 255 }).notNull(),
  status: varchar("status", { length: 20 }).notNull().default("pass"),
  note: text("note"),
});

export const reportPenalties = mysqlTable("report_penalties", {
  id: int("id").autoincrement().primaryKey(),
  reportId: int("report_id")
    .notNull()
    .references(() => inspectionReports.id, { onDelete: "cascade" }),
  penaltyTypeId: int("penalty_type_id"),
  name: varchar("name", { length: 255 }).notNull(),
  amount: decimal("amount", { precision: 10, scale: 2 }).notNull().default("0.00"),
  count: int("count").notNull().default(1),
  note: text("note"),
});

