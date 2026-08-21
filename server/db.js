import "dotenv/config";
import fs from "node:fs/promises";
import fsSync from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mysql from "mysql2/promise";
import pg from "pg";
import { drizzle as drizzleMysql } from "drizzle-orm/mysql2";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { eq, desc, asc, and, gte, lte, sql } from "drizzle-orm";
import * as schema from "../drizzle/schema.js";
import {
  DEFAULT_TITLE,
  DEFAULT_THEME,
  DEFAULT_LOGOS,
  DEFAULT_LABELS,
  mergeTheme,
  mergeLogos,
  mergeLabels,
} from "./defaults.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, "..", "data");
const LOCAL_STORAGE_FILE = path.join(DATA_DIR, "local_storage.json");

function ensureDataDirSync() {
  if (!fsSync.existsSync(DATA_DIR)) {
    fsSync.mkdirSync(DATA_DIR, { recursive: true });
  }
}
ensureDataDirSync();

export const isPg = /^postgres/.test(process.env.DATABASE_URL || "");

pg.types.setTypeParser(1082, (v) => v);
pg.types.setTypeParser(1114, (v) => v);
pg.types.setTypeParser(1184, (v) => v);

let _pool = null;
let _db = null;

export async function getPool() {
  if (!_pool && process.env.DATABASE_URL) {
    try {
      if (isPg) {
        _pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
      } else {
        _pool = mysql.createPool({
          uri: process.env.DATABASE_URL,
          multipleStatements: true,
          dateStrings: true,
        });
      }
    } catch (e) {
      console.warn("[Database] Connection pool failed, using local storage:", e.message);
      _pool = null;
    }
  }
  return _pool;
}

export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      const pool = await getPool();
      if (pool) {
        _db = isPg ? drizzlePg(pool, { schema, mode: "default" }) : drizzleMysql(pool, { schema, mode: "default" });
      }
    } catch (e) {
      _db = null;
    }
  }
  return _db;
}

// ==================== Local JSON Storage Support ====================
const DEFAULT_LOCAL_STATE = {
  settings: {},
  sections: [
    { id: 1, name: "النظافة والتعقيم", sortOrder: 1, createdAt: new Date().toISOString() },
    { id: 2, name: "معدات التشغيل والسلامة", sortOrder: 2, createdAt: new Date().toISOString() },
    { id: 3, name: "الجودة والمظهر العام", sortOrder: 3, createdAt: new Date().toISOString() },
  ],
  items: [
    { id: 1, sectionId: 1, name: "نظافة الأرضيات والممرات", sortOrder: 1, createdAt: new Date().toISOString() },
    { id: 2, sectionId: 1, name: "تعقيم الأسطح والمعدات", sortOrder: 2, createdAt: new Date().toISOString() },
    { id: 3, sectionId: 1, name: "التخلص السليم من النفايات", sortOrder: 3, createdAt: new Date().toISOString() },
    { id: 4, sectionId: 2, name: "سلامة التوصيلات الكهربائية", sortOrder: 1, createdAt: new Date().toISOString() },
    { id: 5, sectionId: 2, name: "فحص أجهزة التبريد والحرارة", sortOrder: 2, createdAt: new Date().toISOString() },
    { id: 6, sectionId: 2, name: "جاهزية طفايات الحريق والأمان", sortOrder: 3, createdAt: new Date().toISOString() },
    { id: 7, sectionId: 3, name: "التزام الفريق بالزي الرسمي", sortOrder: 1, createdAt: new Date().toISOString() },
    { id: 8, sectionId: 3, name: "مطابقة معايير التخزين والتواريخ", sortOrder: 2, createdAt: new Date().toISOString() },
    { id: 9, sectionId: 3, name: "تنظيم وترتيب بيئة العمل", sortOrder: 3, createdAt: new Date().toISOString() },
  ],
  shifts: [
    { id: 1, name: "الوردية الصباحية (أ)", sortOrder: 1, createdAt: new Date().toISOString() },
    { id: 2, name: "الوردية المسائية (ب)", sortOrder: 2, createdAt: new Date().toISOString() },
  ],
  penaltyTypes: [
    { id: 1, name: "مخالفة نظافة وتعقيم", defaultAmount: "50.00", sortOrder: 1, createdAt: new Date().toISOString() },
    { id: 2, name: "مخالفة عدم ارتداء الزي الرسمي", defaultAmount: "30.00", sortOrder: 2, createdAt: new Date().toISOString() },
    { id: 3, name: "مخالفة إهمال صيانة ومعدات", defaultAmount: "100.00", sortOrder: 3, createdAt: new Date().toISOString() },
  ],
  reports: [],
  reportItems: [],
  reportPenalties: [],
  nextIds: {
    sections: 4,
    items: 10,
    shifts: 3,
    penaltyTypes: 4,
    reports: 1,
    reportItems: 1,
    reportPenalties: 1,
  },
};

async function readLocalState() {
  try {
    const raw = await fs.readFile(LOCAL_STORAGE_FILE, "utf-8");
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_LOCAL_STATE, ...parsed };
  } catch (e) {
    await writeLocalState(DEFAULT_LOCAL_STATE);
    return JSON.parse(JSON.stringify(DEFAULT_LOCAL_STATE));
  }
}

async function writeLocalState(state) {
  try {
    await fs.writeFile(LOCAL_STORAGE_FILE, JSON.stringify(state, null, 2), "utf-8");
  } catch (e) {
    console.error("[Storage] Failed to save local state:", e);
  }
}

// ==================== SQL Schema Init ====================
const SCHEMA_SQL_MYSQL = `
CREATE TABLE IF NOT EXISTS app_settings (
  id INT AUTO_INCREMENT PRIMARY KEY,
  \`key\` VARCHAR(100) NOT NULL UNIQUE,
  value MEDIUMTEXT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS inspection_sections (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS inspection_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  section_id INT NOT NULL,
  name VARCHAR(255) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_item_section FOREIGN KEY (section_id) REFERENCES inspection_sections(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS inspection_shifts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS penalty_types (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  default_amount DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  sort_order INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS inspection_reports (
  id INT AUTO_INCREMENT PRIMARY KEY,
  report_date VARCHAR(20) NOT NULL,
  shift_id INT,
  shift_name VARCHAR(100),
  notes TEXT,
  pass_count INT NOT NULL DEFAULT 0,
  fail_count INT NOT NULL DEFAULT 0,
  penalty_total DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS report_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  report_id INT NOT NULL,
  section_id INT,
  section_name VARCHAR(255),
  item_id INT,
  item_name VARCHAR(255) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pass',
  note TEXT,
  CONSTRAINT fk_rep_item FOREIGN KEY (report_id) REFERENCES inspection_reports(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS report_penalties (
  id INT AUTO_INCREMENT PRIMARY KEY,
  report_id INT NOT NULL,
  penalty_type_id INT,
  name VARCHAR(255) NOT NULL,
  amount DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  count INT NOT NULL DEFAULT 1,
  note TEXT,
  CONSTRAINT fk_rep_penalty FOREIGN KEY (report_id) REFERENCES inspection_reports(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
`;

const SCHEMA_SQL_PG = `
CREATE TABLE IF NOT EXISTS app_settings (
  id SERIAL PRIMARY KEY,
  key VARCHAR(100) NOT NULL UNIQUE,
  value TEXT
);

CREATE TABLE IF NOT EXISTS inspection_sections (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS inspection_items (
  id SERIAL PRIMARY KEY,
  section_id INTEGER NOT NULL REFERENCES inspection_sections(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS inspection_shifts (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS penalty_types (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  default_amount NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS inspection_reports (
  id SERIAL PRIMARY KEY,
  report_date VARCHAR(20) NOT NULL,
  shift_id INTEGER,
  shift_name VARCHAR(100),
  notes TEXT,
  pass_count INTEGER NOT NULL DEFAULT 0,
  fail_count INTEGER NOT NULL DEFAULT 0,
  penalty_total NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS report_items (
  id SERIAL PRIMARY KEY,
  report_id INTEGER NOT NULL REFERENCES inspection_reports(id) ON DELETE CASCADE,
  section_id INTEGER,
  section_name VARCHAR(255),
  item_id INTEGER,
  item_name VARCHAR(255) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pass',
  note TEXT
);

CREATE TABLE IF NOT EXISTS report_penalties (
  id SERIAL PRIMARY KEY,
  report_id INTEGER NOT NULL REFERENCES inspection_reports(id) ON DELETE CASCADE,
  penalty_type_id INTEGER,
  name VARCHAR(255) NOT NULL,
  amount NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  count INTEGER NOT NULL DEFAULT 1,
  note TEXT
);
`;

export async function initSchema() {

  if (process.env.DATABASE_URL) {
    try {
      const pool = await getPool();
      if (pool) {
        if (isPg) {
          await pool.query(SCHEMA_SQL_PG);
        } else {
          await pool.query(SCHEMA_SQL_MYSQL);
        }
        console.log("[Database] Database schema initialized successfully.");
        await seedDatabaseIfEmpty();
        return;
      }
    } catch (e) {
      console.warn("[Database] Schema init on DB failed, falling back to local file storage:", e.message);
    }
  }
  await readLocalState();
}

async function seedDatabaseIfEmpty() {
  try {
    const db = await getDb();
    if (!db) return;

    const sections = await db.select().from(schema.inspectionSections).limit(1);
    if (sections.length === 0) {
      for (const s of DEFAULT_LOCAL_STATE.sections) {
        const [res] = await db.insert(schema.inspectionSections).values({ name: s.name, sortOrder: s.sortOrder });
        const sectionId = isPg ? res?.id : res?.insertId || s.id;
        const matchingItems = DEFAULT_LOCAL_STATE.items.filter((it) => it.sectionId === s.id);
        for (const item of matchingItems) {
          await db.insert(schema.inspectionItems).values({
            sectionId: sectionId || s.id,
            name: item.name,
            sortOrder: item.sortOrder,
          });
        }
      }
      for (const sh of DEFAULT_LOCAL_STATE.shifts) {
        await db.insert(schema.inspectionShifts).values({ name: sh.name, sortOrder: sh.sortOrder });
      }
      for (const pt of DEFAULT_LOCAL_STATE.penaltyTypes) {
        await db.insert(schema.penaltyTypes).values({
          name: pt.name,
          defaultAmount: pt.defaultAmount,
          sortOrder: pt.sortOrder,
        });
      }
      console.log("[Database] Initial seed data inserted into database.");
    }
  } catch (e) {
    console.warn("[Database] Seeding error (non-fatal):", e.message);
  }
}

// ==================== Settings Helpers ====================
export async function getSetting(key) {
  try {
    const db = await getDb();
    if (db) {
      const [row] = await db.select().from(schema.appSettings).where(eq(schema.appSettings.key, key));
      return row ? row.value : null;
    }
  } catch (e) {}
  const state = await readLocalState();
  return state.settings[key] || null;
}

export async function setSetting(key, value) {
  try {
    const db = await getDb();
    if (db) {
      const existing = await db.select().from(schema.appSettings).where(eq(schema.appSettings.key, key));
      if (existing.length > 0) {
        await db.update(schema.appSettings).set({ value: String(value) }).where(eq(schema.appSettings.key, key));
      } else {
        await db.insert(schema.appSettings).values({ key, value: String(value) });
      }
      return;
    }
  } catch (e) {}
  const state = await readLocalState();
  state.settings[key] = String(value);
  await writeLocalState(state);
}

export async function getAppSettings() {
  const [themeJson, logosJson, labelsJson, title] = await Promise.all([
    getSetting("app_theme"),
    getSetting("app_logos"),
    getSetting("app_labels"),
    getSetting("app_title"),
  ]);

  let theme = DEFAULT_THEME;
  let logos = DEFAULT_LOGOS;
  let labels = DEFAULT_LABELS;

  try {
    if (themeJson) theme = mergeTheme(JSON.parse(themeJson));
  } catch (e) {}
  try {
    if (logosJson) logos = mergeLogos(JSON.parse(logosJson));
  } catch (e) {}
  try {
    if (labelsJson) labels = mergeLabels(JSON.parse(labelsJson));
  } catch (e) {}

  return {
    title: title || DEFAULT_TITLE,
    theme,
    logos,
    labels,
  };
}

export async function saveAppSettings({ title, theme, logos, labels }) {
  if (title !== undefined) await setSetting("app_title", title);
  if (theme !== undefined) await setSetting("app_theme", JSON.stringify(theme));
  if (logos !== undefined) await setSetting("app_logos", JSON.stringify(logos));
  if (labels !== undefined) await setSetting("app_labels", JSON.stringify(labels));
  return getAppSettings();
}

// ==================== Sections & Items CRUD ====================
export async function getSectionsWithItems() {
  try {
    const db = await getDb();
    if (db) {
      const sections = await db.select().from(schema.inspectionSections).orderBy(asc(schema.inspectionSections.sortOrder));
      const items = await db.select().from(schema.inspectionItems).orderBy(asc(schema.inspectionItems.sortOrder));
      return sections.map((s) => ({
        ...s,
        items: items.filter((it) => it.sectionId === s.id),
      }));
    }
  } catch (e) {}

  const state = await readLocalState();
  const sortedSections = [...state.sections].sort((a, b) => a.sortOrder - b.sortOrder);
  return sortedSections.map((s) => ({
    ...s,
    items: state.items.filter((it) => it.sectionId === s.id).sort((a, b) => a.sortOrder - b.sortOrder),
  }));
}

export async function createSection(name, sortOrder = 0) {
  try {
    const db = await getDb();
    if (db) {
      if (isPg) {
        const [row] = await db.insert(schema.inspectionSections).values({ name, sortOrder }).returning();
        return row;
      }
      const [res] = await db.insert(schema.inspectionSections).values({ name, sortOrder });
      return { id: res.insertId, name, sortOrder, createdAt: new Date() };
    }
  } catch (e) {}

  const state = await readLocalState();
  const id = state.nextIds.sections++;
  const newSection = { id, name, sortOrder: Number(sortOrder) || 0, createdAt: new Date().toISOString() };
  state.sections.push(newSection);
  await writeLocalState(state);
  return newSection;
}

export async function updateSection(id, name, sortOrder) {
  const numId = Number(id);
  try {
    const db = await getDb();
    if (db) {
      await db.update(schema.inspectionSections).set({ name, sortOrder: Number(sortOrder) || 0 }).where(eq(schema.inspectionSections.id, numId));
      return { id: numId, name, sortOrder };
    }
  } catch (e) {}

  const state = await readLocalState();
  const sec = state.sections.find((s) => s.id === numId);
  if (sec) {
    sec.name = name;
    if (sortOrder !== undefined) sec.sortOrder = Number(sortOrder);
    await writeLocalState(state);
  }
  return sec;
}

export async function deleteSection(id) {
  const numId = Number(id);
  try {
    const db = await getDb();
    if (db) {
      await db.delete(schema.inspectionItems).where(eq(schema.inspectionItems.sectionId, numId));
      await db.delete(schema.inspectionSections).where(eq(schema.inspectionSections.id, numId));
      return { success: true };
    }
  } catch (e) {}

  const state = await readLocalState();
  state.sections = state.sections.filter((s) => s.id !== numId);
  state.items = state.items.filter((it) => it.sectionId !== numId);
  await writeLocalState(state);
  return { success: true };
}

export async function createItem(sectionId, name, sortOrder = 0) {
  const numSecId = Number(sectionId);
  try {
    const db = await getDb();
    if (db) {
      if (isPg) {
        const [row] = await db.insert(schema.inspectionItems).values({ sectionId: numSecId, name, sortOrder }).returning();
        return row;
      }
      const [res] = await db.insert(schema.inspectionItems).values({ sectionId: numSecId, name, sortOrder });
      return { id: res.insertId, sectionId: numSecId, name, sortOrder, createdAt: new Date() };
    }
  } catch (e) {}

  const state = await readLocalState();
  const id = state.nextIds.items++;
  const newItem = { id, sectionId: numSecId, name, sortOrder: Number(sortOrder) || 0, createdAt: new Date().toISOString() };
  state.items.push(newItem);
  await writeLocalState(state);
  return newItem;
}

export async function updateItem(id, name, sortOrder) {
  const numId = Number(id);
  try {
    const db = await getDb();
    if (db) {
      await db.update(schema.inspectionItems).set({ name, sortOrder: Number(sortOrder) || 0 }).where(eq(schema.inspectionItems.id, numId));
      return { id: numId, name, sortOrder };
    }
  } catch (e) {}

  const state = await readLocalState();
  const it = state.items.find((i) => i.id === numId);
  if (it) {
    it.name = name;
    if (sortOrder !== undefined) it.sortOrder = Number(sortOrder);
    await writeLocalState(state);
  }
  return it;
}

export async function deleteItem(id) {
  const numId = Number(id);
  try {
    const db = await getDb();
    if (db) {
      await db.delete(schema.inspectionItems).where(eq(schema.inspectionItems.id, numId));
      return { success: true };
    }
  } catch (e) {}

  const state = await readLocalState();
  state.items = state.items.filter((i) => i.id !== numId);
  await writeLocalState(state);
  return { success: true };
}

// ==================== Shifts CRUD ====================
export async function getShifts() {
  try {
    const db = await getDb();
    if (db) {
      return await db.select().from(schema.inspectionShifts).orderBy(asc(schema.inspectionShifts.sortOrder));
    }
  } catch (e) {}
  const state = await readLocalState();
  return [...state.shifts].sort((a, b) => a.sortOrder - b.sortOrder);
}

export async function createShift(name, sortOrder = 0) {
  try {
    const db = await getDb();
    if (db) {
      if (isPg) {
        const [row] = await db.insert(schema.inspectionShifts).values({ name, sortOrder }).returning();
        return row;
      }
      const [res] = await db.insert(schema.inspectionShifts).values({ name, sortOrder });
      return { id: res.insertId, name, sortOrder, createdAt: new Date() };
    }
  } catch (e) {}

  const state = await readLocalState();
  const id = state.nextIds.shifts++;
  const newShift = { id, name, sortOrder: Number(sortOrder) || 0, createdAt: new Date().toISOString() };
  state.shifts.push(newShift);
  await writeLocalState(state);
  return newShift;
}

export async function updateShift(id, name, sortOrder) {
  const numId = Number(id);
  try {
    const db = await getDb();
    if (db) {
      await db.update(schema.inspectionShifts).set({ name, sortOrder: Number(sortOrder) || 0 }).where(eq(schema.inspectionShifts.id, numId));
      return { id: numId, name, sortOrder };
    }
  } catch (e) {}

  const state = await readLocalState();
  const sh = state.shifts.find((s) => s.id === numId);
  if (sh) {
    sh.name = name;
    if (sortOrder !== undefined) sh.sortOrder = Number(sortOrder);
    await writeLocalState(state);
  }
  return sh;
}

export async function deleteShift(id) {
  const numId = Number(id);
  try {
    const db = await getDb();
    if (db) {
      await db.delete(schema.inspectionShifts).where(eq(schema.inspectionShifts.id, numId));
      return { success: true };
    }
  } catch (e) {}

  const state = await readLocalState();
  state.shifts = state.shifts.filter((s) => s.id !== numId);
  await writeLocalState(state);
  return { success: true };
}

// ==================== Penalty Types CRUD ====================
export async function getPenaltyTypes() {
  try {
    const db = await getDb();
    if (db) {
      return await db.select().from(schema.penaltyTypes).orderBy(asc(schema.penaltyTypes.sortOrder));
    }
  } catch (e) {}
  const state = await readLocalState();
  return [...state.penaltyTypes].sort((a, b) => a.sortOrder - b.sortOrder);
}

export async function createPenaltyType(name, defaultAmount = 0, sortOrder = 0) {
  const amtStr = Number(defaultAmount || 0).toFixed(2);
  try {
    const db = await getDb();
    if (db) {
      if (isPg) {
        const [row] = await db.insert(schema.penaltyTypes).values({ name, defaultAmount: amtStr, sortOrder }).returning();
        return row;
      }
      const [res] = await db.insert(schema.penaltyTypes).values({ name, defaultAmount: amtStr, sortOrder });
      return { id: res.insertId, name, defaultAmount: amtStr, sortOrder, createdAt: new Date() };
    }
  } catch (e) {}

  const state = await readLocalState();
  const id = state.nextIds.penaltyTypes++;
  const newType = { id, name, defaultAmount: amtStr, sortOrder: Number(sortOrder) || 0, createdAt: new Date().toISOString() };
  state.penaltyTypes.push(newType);
  await writeLocalState(state);
  return newType;
}

export async function updatePenaltyType(id, name, defaultAmount, sortOrder) {
  const numId = Number(id);
  const amtStr = Number(defaultAmount || 0).toFixed(2);
  try {
    const db = await getDb();
    if (db) {
      await db.update(schema.penaltyTypes).set({ name, defaultAmount: amtStr, sortOrder: Number(sortOrder) || 0 }).where(eq(schema.penaltyTypes.id, numId));
      return { id: numId, name, defaultAmount: amtStr, sortOrder };
    }
  } catch (e) {}

  const state = await readLocalState();
  const pt = state.penaltyTypes.find((p) => p.id === numId);
  if (pt) {
    pt.name = name;
    pt.defaultAmount = amtStr;
    if (sortOrder !== undefined) pt.sortOrder = Number(sortOrder);
    await writeLocalState(state);
  }
  return pt;
}

export async function deletePenaltyType(id) {
  const numId = Number(id);
  try {
    const db = await getDb();
    if (db) {
      await db.delete(schema.penaltyTypes).where(eq(schema.penaltyTypes.id, numId));
      return { success: true };
    }
  } catch (e) {}

  const state = await readLocalState();
  state.penaltyTypes = state.penaltyTypes.filter((p) => p.id !== numId);
  await writeLocalState(state);
  return { success: true };
}

// ==================== Reports CRUD ====================
export async function createReport({ reportDate, shiftId, notes, items = [], penalties = [] }) {
  const dateStr = String(reportDate || new Date().toISOString().slice(0, 10));
  const shifts = await getShifts();
  const matchedShift = shifts.find((s) => s.id === Number(shiftId));
  const shiftName = matchedShift ? matchedShift.name : "";

  let passCount = 0;
  let failCount = 0;
  for (const it of items) {
    if (it.status === "fail") failCount++;
    else passCount++;
  }

  let penaltyTotal = 0;
  for (const p of penalties) {
    const amt = Number(p.amount) || 0;
    const cnt = Number(p.count) || 1;
    penaltyTotal += amt * cnt;
  }
  const penaltyTotalStr = penaltyTotal.toFixed(2);

  try {
    const db = await getDb();
    if (db) {
      let reportId;
      if (isPg) {
        const [rep] = await db.insert(schema.inspectionReports).values({
          reportDate: dateStr,
          shiftId: shiftId ? Number(shiftId) : null,
          shiftName,
          notes: notes || "",
          passCount,
          failCount,
          penaltyTotal: penaltyTotalStr,
        }).returning();
        reportId = rep.id;
      } else {
        const [rep] = await db.insert(schema.inspectionReports).values({
          reportDate: dateStr,
          shiftId: shiftId ? Number(shiftId) : null,
          shiftName,
          notes: notes || "",
          passCount,
          failCount,
          penaltyTotal: penaltyTotalStr,
        });
        reportId = rep.insertId;
      }

      for (const it of items) {
        await db.insert(schema.reportItems).values({
          reportId,
          sectionId: it.sectionId ? Number(it.sectionId) : null,
          sectionName: it.sectionName || "",
          itemId: it.itemId ? Number(it.itemId) : null,
          itemName: it.itemName || "",
          status: it.status || "pass",
          note: it.note || "",
        });
      }

      for (const p of penalties) {
        await db.insert(schema.reportPenalties).values({
          reportId,
          penaltyTypeId: p.penaltyTypeId ? Number(p.penaltyTypeId) : null,
          name: p.name || "",
          amount: Number(p.amount || 0).toFixed(2),
          count: Number(p.count || 1),
          note: p.note || "",
        });
      }

      return await getReportById(reportId);
    }
  } catch (e) {
    console.warn("[Database] Error creating report in DB, saving locally:", e.message);
  }

  const state = await readLocalState();
  const reportId = state.nextIds.reports++;
  const newReport = {
    id: reportId,
    reportDate: dateStr,
    shiftId: shiftId ? Number(shiftId) : null,
    shiftName,
    notes: notes || "",
    passCount,
    failCount,
    penaltyTotal: penaltyTotalStr,
    createdAt: new Date().toISOString(),
  };

  state.reports.unshift(newReport);

  for (const it of items) {
    state.reportItems.push({
      id: state.nextIds.reportItems++,
      reportId,
      sectionId: it.sectionId ? Number(it.sectionId) : null,
      sectionName: it.sectionName || "",
      itemId: it.itemId ? Number(it.itemId) : null,
      itemName: it.itemName || "",
      status: it.status || "pass",
      note: it.note || "",
    });
  }

  for (const p of penalties) {
    state.reportPenalties.push({
      id: state.nextIds.reportPenalties++,
      reportId,
      penaltyTypeId: p.penaltyTypeId ? Number(p.penaltyTypeId) : null,
      name: p.name || "",
      amount: Number(p.amount || 0).toFixed(2),
      count: Number(p.count || 1),
      note: p.note || "",
    });
  }

  await writeLocalState(state);
  return await getReportById(reportId);
}

export async function getReports({ fromDate, toDate, shiftId, limit = 100 } = {}) {
  try {
    const db = await getDb();
    if (db) {
      const reps = await db.select().from(schema.inspectionReports).orderBy(desc(schema.inspectionReports.id)).limit(limit);
      return reps.filter((r) => {
        if (fromDate && r.reportDate < fromDate) return false;
        if (toDate && r.reportDate > toDate) return false;
        if (shiftId && r.shiftId !== Number(shiftId)) return false;
        return true;
      });
    }
  } catch (e) {}

  const state = await readLocalState();
  return state.reports.filter((r) => {
    if (fromDate && r.reportDate < fromDate) return false;
    if (toDate && r.reportDate > toDate) return false;
    if (shiftId && r.shiftId !== Number(shiftId)) return false;
    return true;
  });
}

export async function getReportById(id) {
  const numId = Number(id);
  try {
    const db = await getDb();
    if (db) {
      const [report] = await db.select().from(schema.inspectionReports).where(eq(schema.inspectionReports.id, numId));
      if (!report) return null;
      const items = await db.select().from(schema.reportItems).where(eq(schema.reportItems.reportId, numId));
      const penalties = await db.select().from(schema.reportPenalties).where(eq(schema.reportPenalties.reportId, numId));
      return { ...report, items, penalties };
    }
  } catch (e) {}

  const state = await readLocalState();
  const report = state.reports.find((r) => r.id === numId);
  if (!report) return null;
  const items = state.reportItems.filter((it) => it.reportId === numId);
  const penalties = state.reportPenalties.filter((p) => p.reportId === numId);
  return { ...report, items, penalties };
}

export async function deleteReport(id) {
  const numId = Number(id);
  try {
    const db = await getDb();
    if (db) {
      await db.delete(schema.reportItems).where(eq(schema.reportItems.reportId, numId));
      await db.delete(schema.reportPenalties).where(eq(schema.reportPenalties.reportId, numId));
      await db.delete(schema.inspectionReports).where(eq(schema.inspectionReports.id, numId));
      return { success: true };
    }
  } catch (e) {}

  const state = await readLocalState();
  state.reports = state.reports.filter((r) => r.id !== numId);
  state.reportItems = state.reportItems.filter((it) => it.reportId !== numId);
  state.reportPenalties = state.reportPenalties.filter((p) => p.reportId !== numId);
  await writeLocalState(state);
  return { success: true };
}

// ==================== Analytics & Stats ====================
export async function getStats() {
  const reports = await getReports({ limit: 10000 });
  const sections = await getSectionsWithItems();
  const shifts = await getShifts();
  const penaltyTypes = await getPenaltyTypes();

  const todayStr = new Date().toISOString().slice(0, 10);
  let totalReports = reports.length;
  let todayReports = 0;
  let totalPass = 0;
  let totalFail = 0;
  let totalPenaltiesAmount = 0;

  const shiftDistribution = {};
  for (const s of shifts) {
    shiftDistribution[s.id] = { id: s.id, name: s.name, count: 0, failCount: 0 };
  }

  for (const r of reports) {
    if (r.reportDate === todayStr) todayReports++;
    totalPass += Number(r.passCount) || 0;
    totalFail += Number(r.failCount) || 0;
    totalPenaltiesAmount += Number(r.penaltyTotal) || 0;

    if (r.shiftId && shiftDistribution[r.shiftId]) {
      shiftDistribution[r.shiftId].count++;
      shiftDistribution[r.shiftId].failCount += Number(r.failCount) || 0;
    }
  }

  const totalItemsChecked = totalPass + totalFail;
  const complianceRate = totalItemsChecked > 0 ? Math.round((totalPass / totalItemsChecked) * 100) : 100;

  return {
    totalReports,
    todayReports,
    failedItems: totalFail,
    passedItems: totalPass,
    complianceRate,
    totalPenaltiesAmount: totalPenaltiesAmount.toFixed(2),
    sectionsCount: sections.length,
    shiftsCount: shifts.length,
    penaltyTypesCount: penaltyTypes.length,
    shiftDistribution: Object.values(shiftDistribution),
    latestReports: reports.slice(0, 5),
  };
}
