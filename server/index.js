import "dotenv/config";
import os from "node:os";
import path from "node:path";
import fs from "node:fs/promises";
import fsSync from "node:fs";
import { fileURLToPath } from "node:url";
import express from "express";
import compression from "compression";
import QRCode from "qrcode";
import {
  initSchema,
  getAppSettings,
  saveAppSettings,
  getSetting,
  setSetting,
  getSectionsWithItems,
  createSection,
  updateSection,
  deleteSection,
  createItem,
  updateItem,
  deleteItem,
  getShifts,
  createShift,
  updateShift,
  deleteShift,
  getPenaltyTypes,
  createPenaltyType,
  updatePenaltyType,
  deletePenaltyType,
  createReport,
  getReports,
  getReportById,
  deleteReport,
  getStats,
} from "./db.js";
import { hashPassword, verifyPassword, createToken, isValidToken, revokeToken } from "./auth.js";
import { DEFAULT_TITLE, DEFAULT_LOGOS, DEFAULT_LABELS, DEFAULT_THEME } from "./defaults.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UPLOADS_DIR = path.join(__dirname, "..", "public", "uploads");

function ensureUploadsDirSync() {
  if (!fsSync.existsSync(UPLOADS_DIR)) {
    fsSync.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
}
ensureUploadsDirSync();

const app = express();

// Fast Gzip/Deflate compression for all responses
app.use(compression({ level: 6, threshold: 256 }));

app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true, limit: "50mb" }));
app.use(express.static(path.join(__dirname, "..", "public")));

const PORT = process.env.PORT || 3000;

// Auth Middleware
function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!token || !isValidToken(token)) {
    return res.status(401).json({ error: "غير مصرح (يرجى تسجيل الدخول أولاً)" });
  }
  next();
}
// ==================== Public Bootstrap & Settings ====================
app.get("/api/bootstrap", async (req, res) => {
  try {
    const [settings, sections, shifts, penaltyTypes] = await Promise.all([
      getAppSettings(),
      getSectionsWithItems(),
      getShifts(),
      getPenaltyTypes(),
    ]);

    res.json({
      title: settings.title || DEFAULT_TITLE,
      theme: settings.theme || DEFAULT_THEME,
      logos: settings.logos || DEFAULT_LOGOS,
      labels: settings.labels || DEFAULT_LABELS,
      sections,
      shifts,
      penaltyTypes,
    });
  } catch (e) {
    console.error("[API Bootstrap Error]:", e);
    res.status(500).json({ error: "خطأ في تحميل إعدادات النظام" });
  }
});

app.get("/api/settings", async (req, res) => {
  try {
    const settings = await getAppSettings();
    res.json(settings);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.put("/api/settings", requireAuth, async (req, res) => {
  try {
    const { title, theme, logos, labels } = req.body;
    const updated = await saveAppSettings({ title, theme, logos, labels });
    res.json({ success: true, settings: updated });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ==================== Logo Upload ====================
app.post("/api/upload-logo", requireAuth, async (req, res) => {
  try {
    const { slot, data } = req.body;
    if (!slot || !data) {
      return res.status(400).json({ error: "بيانات الصورة غير مكتملة" });
    }

    const matches = data.match(/^data:([A-Za-z-+\/]+);base64,(.+)$/);
    if (!matches || matches.length !== 3) {
      return res.status(400).json({ error: "صيغة الصورة غير صحيحة" });
    }

    const mime = matches[1];
    const buffer = Buffer.from(matches[2], "base64");
    let ext = "png";
    if (mime.includes("jpeg") || mime.includes("jpg")) ext = "jpg";
    else if (mime.includes("webp")) ext = "webp";
    else if (mime.includes("svg")) ext = "svg";

    ensureUploadsDirSync();
    const filename = `logo_${slot}_${Date.now()}.${ext}`;
    const filePath = path.join(UPLOADS_DIR, filename);
    await fs.writeFile(filePath, buffer);

    const logoUrl = `/uploads/${filename}`;
    const settings = await getAppSettings();
    const newLogos = { ...settings.logos, [slot]: logoUrl };
    await saveAppSettings({ logos: newLogos });

    res.json({ success: true, url: logoUrl, slot });
  } catch (e) {
    console.error("[Upload Logo Error]:", e);
    res.status(500).json({ error: "فشل حفظ الشعار: " + e.message });
  }
});

// ==================== Authentication ====================
app.post("/api/auth/login", async (req, res) => {
  try {
    const { password } = req.body;
    if (!password) {
      return res.status(400).json({ error: "يرجى إدخال كلمة المرور" });
    }

    const storedPass = await getSetting("admin_password");
    const isDefault = !storedPass && password === (process.env.ADMIN_PASSWORD || "admin123");
    const isCustom = storedPass && verifyPassword(password, storedPass);

    if (isDefault || isCustom) {
      const token = createToken();
      return res.json({ success: true, token });
    }

    res.status(401).json({ error: "كلمة المرور غير صحيحة" });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post("/api/auth/change-password", requireAuth, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!newPassword || String(newPassword).length < 4) {
      return res.status(400).json({ error: "كلمة المرور يجب ألا تقل عن 4 خانات" });
    }

    const storedPass = await getSetting("admin_password");
    const isDefault = !storedPass && currentPassword === (process.env.ADMIN_PASSWORD || "admin123");
    const isCustom = storedPass && verifyPassword(currentPassword, storedPass);

    if (!isDefault && !isCustom) {
      return res.status(400).json({ error: "كلمة المرور الحالية غير صحيحة" });
    }

    const hashed = hashPassword(newPassword);
    await setSetting("admin_password", hashed);
    res.json({ success: true, message: "تم تغيير كلمة المرور بنجاح" });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post("/api/auth/logout", requireAuth, (req, res) => {
  const authHeader = req.headers.authorization || "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  revokeToken(token);
  res.json({ success: true });
});

// ==================== Sections & Items ====================
app.get("/api/sections", async (req, res) => {
  try {
    const sections = await getSectionsWithItems();
    res.json(sections);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post("/api/sections", requireAuth, async (req, res) => {
  try {
    const { name, sortOrder } = req.body;
    if (!name) return res.status(400).json({ error: "اسم القسم مطلوب" });
    const section = await createSection(name, sortOrder);
    res.json(section);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.put("/api/sections/:id", requireAuth, async (req, res) => {
  try {
    const { name, sortOrder } = req.body;
    const section = await updateSection(req.params.id, name, sortOrder);
    res.json(section);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.delete("/api/sections/:id", requireAuth, async (req, res) => {
  try {
    const result = await deleteSection(req.params.id);
    res.json(result);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post("/api/items", requireAuth, async (req, res) => {
  try {
    const { sectionId, name, sortOrder } = req.body;
    if (!sectionId || !name) return res.status(400).json({ error: "القسم واسم البند مطلوبان" });
    const item = await createItem(sectionId, name, sortOrder);
    res.json(item);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.put("/api/items/:id", requireAuth, async (req, res) => {
  try {
    const { name, sortOrder } = req.body;
    const item = await updateItem(req.params.id, name, sortOrder);
    res.json(item);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.delete("/api/items/:id", requireAuth, async (req, res) => {
  try {
    const result = await deleteItem(req.params.id);
    res.json(result);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ==================== Shifts ====================
app.get("/api/shifts", async (req, res) => {
  try {
    const shifts = await getShifts();
    res.json(shifts);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post("/api/shifts", requireAuth, async (req, res) => {
  try {
    const { name, sortOrder } = req.body;
    if (!name) return res.status(400).json({ error: "اسم الوردية مطلوب" });
    const shift = await createShift(name, sortOrder);
    res.json(shift);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.put("/api/shifts/:id", requireAuth, async (req, res) => {
  try {
    const { name, sortOrder } = req.body;
    const shift = await updateShift(req.params.id, name, sortOrder);
    res.json(shift);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.delete("/api/shifts/:id", requireAuth, async (req, res) => {
  try {
    const result = await deleteShift(req.params.id);
    res.json(result);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ==================== Penalty Types ====================
app.get("/api/penalty-types", async (req, res) => {
  try {
    const types = await getPenaltyTypes();
    res.json(types);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post("/api/penalty-types", requireAuth, async (req, res) => {
  try {
    const { name, defaultAmount, sortOrder } = req.body;
    if (!name) return res.status(400).json({ error: "اسم الجزاء مطلوب" });
    const type = await createPenaltyType(name, defaultAmount, sortOrder);
    res.json(type);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.put("/api/penalty-types/:id", requireAuth, async (req, res) => {
  try {
    const { name, defaultAmount, sortOrder } = req.body;
    const type = await updatePenaltyType(req.params.id, name, defaultAmount, sortOrder);
    res.json(type);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.delete("/api/penalty-types/:id", requireAuth, async (req, res) => {
  try {
    const result = await deletePenaltyType(req.params.id);
    res.json(result);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ==================== Inspection Reports ====================
app.get("/api/reports", async (req, res) => {
  try {
    const { fromDate, toDate, shiftId } = req.query;
    const reports = await getReports({ fromDate, toDate, shiftId });
    res.json(reports);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post("/api/reports", async (req, res) => {
  try {
    const { reportDate, shiftId, notes, items, penalties } = req.body;
    const report = await createReport({ reportDate, shiftId, notes, items, penalties });
    res.json({ success: true, report });
  } catch (e) {
    console.error("[Create Report Error]:", e);
    res.status(500).json({ error: "فشل حفظ التقرير: " + e.message });
  }
});

app.get("/api/reports/stats", async (req, res) => {
  try {
    const stats = await getStats();
    res.json(stats);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get("/api/reports/export-csv", async (req, res) => {
  try {
    const { fromDate, toDate, shiftId } = req.query;
    const reports = await getReports({ fromDate, toDate, shiftId, limit: 5000 });

    let csv = "\uFEFF#,التاريخ,الوردية,البنود الناجحة,البنود الفاشلة,إجمالي الجزاءات,ملاحظات عامة\n";
    for (const r of reports) {
      const row = [
        r.id,
        `"${r.reportDate || ""}"`,
        `"${(r.shiftName || "").replace(/"/g, '""')}"`,
        r.passCount || 0,
        r.failCount || 0,
        r.penaltyTotal || "0.00",
        `"${(r.notes || "").replace(/"/g, '""').replace(/\n/g, " ")}"`,
      ];
      csv += row.join(",") + "\n";
    }

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="inspection_reports_${Date.now()}.csv"`);
    res.send(csv);
  } catch (e) {
    res.status(500).send("فشل تصدير البيانات");
  }
});

app.get("/api/reports/:id", async (req, res) => {
  try {
    const report = await getReportById(req.params.id);
    if (!report) return res.status(404).json({ error: "التقرير غير موجود" });
    res.json(report);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.delete("/api/reports/:id", requireAuth, async (req, res) => {
  try {
    const result = await deleteReport(req.params.id);
    res.json(result);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// App Icon dynamic redirect
app.get("/app-icon.png", async (req, res) => {
  try {
    const settings = await getAppSettings();
    if (settings.logos && settings.logos.icon) {
      return res.redirect(settings.logos.icon);
    }
  } catch (e) {}
  res.sendFile(path.join(__dirname, "..", "public", "icons", "icon-192.png"), (err) => {
    if (err) res.status(404).end();
  });
});

// Network Helpers
export function getLanIp() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name]) {
      if (net.family === "IPv4" && !net.internal) {
        return net.address;
      }
    }
  }
  return "localhost";
}

// Network info endpoint
app.get("/api/network-info", (req, res) => {
  const lanIp = getLanIp();
  const port = PORT;
  const localUrl = `http://localhost:${port}`;
  const lanUrl = `http://${lanIp}:${port}`;
  res.json({ lanIp, port, localUrl, lanUrl });
});

// Dynamic QR Code generation for mobile scanning
app.get("/api/qr", async (req, res) => {
  try {
    const lanIp = getLanIp();
    const target = req.query.url || `http://${lanIp}:${PORT}/`;
    const qrBuffer = await QRCode.toBuffer(target, {
      margin: 2,
      scale: 8,
      color: {
        dark: "#060813",
        light: "#ffffff",
      },
    });
    res.setHeader("Content-Type", "image/png");
    res.send(qrBuffer);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Health check
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", time: new Date().toISOString(), lanIp: getLanIp() });
});

// Start Server
export async function start(port = PORT) {
  await initSchema();
  const lanIp = getLanIp();
  return app.listen(port, "0.0.0.0", () => {
    console.log(`\n==================================================`);
    console.log(`⚡ [ELDGAGA APP] Server is running & accessible:`);
    console.log(`💻 Local:   http://localhost:${port}`);
    console.log(`📱 Mobiles: http://${lanIp}:${port}`);
    console.log(`==================================================\n`);
  });
}

export { app };

if (process.env.NODE_ENV !== "test") {
  start();
}




