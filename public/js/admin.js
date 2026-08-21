// ==========================================
// ELDGAGA APP — Admin Dashboard Controller
// ==========================================

let adminToken = localStorage.getItem("eldgagaAdminToken") || "";
let appSettings = {};
let allSections = [];
let allShifts = [];
let allPenaltyTypes = [];

const THEME_COLOR_FIELDS = [
  { key: "--color-primary", label: "لون النيون الرئيسي (Primary)", type: "color" },
  { key: "--color-secondary", label: "لون النيون الثانوي (Secondary)", type: "color" },
  { key: "--color-accent", label: "لون اللمسة والتمييز (Accent)", type: "color" },
  { key: "--color-header-bg", label: "خلفية الشريط العلوي", type: "color" },
  { key: "--color-header-text", label: "نص الشريط العلوي", type: "color" },
  { key: "--color-bg", label: "خلفية الصفحة", type: "color" },
  { key: "--color-text", label: "النص الرئيسي", type: "color" },
  { key: "--color-text-muted", label: "النص الثانوي", type: "color" },
  { key: "--color-success", label: "لون النجاح والمطابقة", type: "color" },
  { key: "--color-warning", label: "لون التنبيه والجزاءات", type: "color" },
  { key: "--color-danger", label: "لون غير المطابق والفشل", type: "color" },
  { key: "--radius", label: "استدارة الحواف (Radius)", type: "text" },
];

const LOGO_SLOTS = [
  { slot: "brand", title: "شعار التطبيق الرئيسي (Brand Logo)", desc: "يظهر في شريط التنقل العلوي وقمة التطبيق" },
  { slot: "bg", title: "شعار الخلفية (Watermark Background)", desc: "يظهر كعلامة مائية خفيفة وأنيقة في خلفية الشاشة" },
  { slot: "icon", title: "أيقونة التطبيق (App Icon)", desc: "تظهر في تبويب المتصفح وأيقونة الموبايل" },
];

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") node.className = v;
    else if (k.startsWith("on") && typeof v === "function") node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v);
  }
  for (const child of children) {
    if (child === null || child === undefined) continue;
    if (typeof child === "string" || typeof child === "number") node.appendChild(document.createTextNode(String(child)));
    else node.appendChild(child);
  }
  return node;
}

function toast(msg, type = "success") {
  const wrap = document.getElementById("toastWrap");
  if (!wrap) return;
  const item = el("div", { class: `toast ${type}` }, [
    el("span", { class: "toast-icon" }, [type === "success" ? "✓" : "⚠"]),
    el("span", {}, [msg]),
  ]);
  wrap.appendChild(item);
  setTimeout(() => item.remove(), 3500);
}

async function api(path, options = {}) {
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  if (adminToken) headers["Authorization"] = `Bearer ${adminToken}`;
  const res = await fetch(path, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) {
    doLogout();
    throw new Error("انتهت الجلسة، يرجى تسجيل الدخول مجدداً");
  }
  if (!res.ok) {
    throw new Error(data.error || "حدث خطأ أثناء الاتصال بالخادم");
  }
  return data;
}

// ==================== Authentication ====================
async function handleLogin(e) {
  e.preventDefault();
  const pass = document.getElementById("passwordInput").value.trim();
  const errEl = document.getElementById("loginError");
  const btn = document.getElementById("loginBtn");

  errEl.style.display = "none";
  if (!pass) {
    errEl.textContent = "يرجى إدخال كلمة المرور";
    errEl.style.display = "block";
    return;
  }

  btn.disabled = true;
  btn.textContent = "جارٍ التحقق... ⏳";

  try {
    const data = await api("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ password: pass }),
    });

    adminToken = data.token;
    localStorage.setItem("eldgagaAdminToken", adminToken);
    showAdminShell();
    loadAllAdminData();
    toast("تم تسجيل الدخول بنجاح! ✨", "success");
  } catch (err) {
    errEl.textContent = err.message;
    errEl.style.display = "block";
  } finally {
    btn.disabled = false;
    btn.textContent = "دخول لوحة التحكم ✨";
  }
}

async function doLogout() {
  try {
    if (adminToken) await api("/api/auth/logout", { method: "POST" });
  } catch (e) {}
  adminToken = "";
  localStorage.removeItem("eldgagaAdminToken");
  document.getElementById("loginOverlay").style.display = "flex";
  document.getElementById("appShell").style.display = "none";
  document.getElementById("passwordInput").value = "";
}

function showAdminShell() {
  document.getElementById("loginOverlay").style.display = "none";
  document.getElementById("appShell").style.display = "flex";
}

// ==================== Data Loader ====================
async function loadAllAdminData() {
  try {
    const [settings, sections, shifts, penaltyTypes] = await Promise.all([
      api("/api/settings"),
      api("/api/sections"),
      api("/api/shifts"),
      api("/api/penalty-types"),
    ]);

    appSettings = settings;
    allSections = sections;
    allShifts = shifts;
    allPenaltyTypes = penaltyTypes;

    applyAdminMeta();
    renderOverviewTab();
    renderSectionsDeck();
    renderShiftsTable();
    renderPenaltyTypesTable();
    renderThemePickers();
    renderLogosManager();
    renderLabelsEditor();
  } catch (err) {
    toast(err.message, "danger");
  }
}

function applyAdminMeta() {
  const title = appSettings.title || "ELDGAGA APP";
  document.getElementById("sideTitle").textContent = title;
  document.getElementById("projectTitleInput").value = title;

  if (appSettings.theme && typeof window.applyTheme === "function") {
    window.applyTheme(appSettings.theme);
  }

  const logos = appSettings.logos || {};
  const sideIcon = document.getElementById("sideBrandIcon");
  if (sideIcon) {
    if (logos.brand) {
      sideIcon.innerHTML = `<img src="${logos.brand}" alt="Logo" style="width:100%;height:100%;object-fit:contain;" />`;
    } else {
      sideIcon.textContent = "⚡";
    }
  }
}

// ==================== TAB 1: Overview ====================
async function renderOverviewTab() {
  const kpiGrid = document.getElementById("overviewKpiGrid");
  const recentTbody = document.getElementById("overviewRecentReportsTableBody");
  const countBadge = document.getElementById("recentReportsCountBadge");

  try {
    const [stats, reports] = await Promise.all([
      api("/api/reports/stats"),
      api("/api/reports?limit=10"),
    ]);

    // Render KPIs
    kpiGrid.innerHTML = `
      <div class="kpi-card">
        <div class="kpi-icon-box">📥</div>
        <div>
          <div class="kpi-val">${stats.totalReports || 0}</div>
          <div class="kpi-label">إجمالي التقارير</div>
        </div>
      </div>
      <div class="kpi-card">
        <div class="kpi-icon-box" style="background:rgba(0,255,157,0.15); border-color:rgba(0,255,157,0.4)">✅</div>
        <div>
          <div class="kpi-val" style="color:var(--color-success)">${stats.complianceRate || 100}%</div>
          <div class="kpi-label">معدل المطابقة والنجاح</div>
        </div>
      </div>
      <div class="kpi-card">
        <div class="kpi-icon-box" style="background:rgba(255,42,95,0.15); border-color:rgba(255,42,95,0.4)">❌</div>
        <div>
          <div class="kpi-val" style="color:var(--color-danger)">${stats.totalFailedItems || 0}</div>
          <div class="kpi-label">بنود فاشلة مسجلة</div>
        </div>
      </div>
      <div class="kpi-card">
        <div class="kpi-icon-box" style="background:rgba(255,183,3,0.15); border-color:rgba(255,183,3,0.4)">⚠️</div>
        <div>
          <div class="kpi-val" style="color:var(--color-warning)">${stats.totalPenaltiesAmount || "0.00"} <span style="font-size:0.6em;">ج.م</span></div>
          <div class="kpi-label">إجمالي مبالغ الجزاءات</div>
        </div>
      </div>
      <div class="kpi-card">
        <div class="kpi-icon-box" style="background:rgba(139,92,246,0.15); border-color:rgba(139,92,246,0.4)">📋</div>
        <div>
          <div class="kpi-val" style="color:#d8b4fe">${stats.sectionsCount || 0}</div>
          <div class="kpi-label">الأقسام المفعلة</div>
        </div>
      </div>
      <div class="kpi-card">
        <div class="kpi-icon-box" style="background:rgba(0,240,255,0.15); border-color:rgba(0,240,255,0.4)">⏱️</div>
        <div>
          <div class="kpi-val" style="color:var(--color-primary)">${stats.shiftsCount || 0}</div>
          <div class="kpi-label">الورديات المعرفة</div>
        </div>
      </div>
    `;

    // Render Recent Reports
    recentTbody.innerHTML = "";
    if (countBadge) countBadge.textContent = `${reports.length} تقرير`;

    if (!reports.length) {
      recentTbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:30px; color:var(--color-text-muted);">لا توجد تقارير مسجلة حتى الآن</td></tr>`;
      return;
    }

    for (const r of reports) {
      const tr = el("tr", {}, [
        el("td", { style: "font-weight:900; color:var(--color-primary);" }, [`#${r.id}`]),
        el("td", {}, [r.reportDate]),
        el("td", {}, [r.shiftName || "—"]),
        el("td", {}, [
          el("span", { class: "pill-badge pill-pass", style: "margin-inline-end:6px;" }, [`✓ ${r.passCount || 0}`]),
          el("span", { class: "pill-badge pill-fail" }, [`✕ ${r.failCount || 0}`]),
        ]),
        el("td", {}, [
          Number(r.penaltyTotal) > 0
            ? el("span", { class: "pill-badge pill-penalty" }, [`⚠️ ${r.penaltyTotal} ج.م`])
            : el("span", { style: "color:var(--color-text-muted);" }, ["لا يوجد"]),
        ]),
        el("td", {}, [
          el("button", {
            type: "button",
            class: "btn btn-danger btn-sm",
            onclick: () => deleteReport(r.id),
          }, ["حذف 🗑️"]),
        ]),
      ]);
      recentTbody.appendChild(tr);
    }
  } catch (e) {
    kpiGrid.innerHTML = `<div style="color:var(--color-danger)">خطأ في تحميل المؤشرات</div>`;
  }
}

async function deleteReport(reportId) {
  if (!confirm(`هل تريد بالتأكيد حذف التقرير #${reportId} نهائياً؟`)) return;
  try {
    await api(`/api/reports/${reportId}`, { method: "DELETE" });
    toast("تم حذف التقرير بنجاح", "success");
    renderOverviewTab();
  } catch (err) {
    toast(err.message, "danger");
  }
}

// ==================== TAB 2: Sections & Items ====================
function renderSectionsDeck() {
  const container = document.getElementById("adminSectionsDeck");
  if (!container) return;
  container.innerHTML = "";

  if (allSections.length === 0) {
    container.innerHTML = `<div class="card" style="text-align:center; padding:30px; color:var(--color-text-muted);">لا توجد أقسام معرفة حتى الآن. استخدم النموذج بالأعلى لإضافة أول قسم.</div>`;
    return;
  }

  for (const s of allSections) {
    const secCard = el("div", { class: "card section-card", style: "margin-bottom:20px;" });

    // Header
    const secHeader = el("div", { class: "section-header", style: "display:flex; justify-content:space-between; align-items:center;" }, [
      el("div", { style: "display:flex; align-items:center; gap:10px;" }, [
        el("span", { style: "font-size:1.3em;" }, ["📋"]),
        el("span", { style: "font-weight:900; font-size:1.15em; color:var(--color-primary);" }, [s.name]),
        el("span", { class: "badge badge-ghost" }, [`ترتيب: ${s.sortOrder || 0}`]),
      ]),
      el("div", { style: "display:flex; gap:8px;" }, [
        el("button", {
          type: "button",
          class: "btn btn-ghost btn-sm",
          onclick: () => editSectionPrompt(s),
        }, ["تعديل ✏️"]),
        el("button", {
          type: "button",
          class: "btn btn-danger btn-sm",
          onclick: () => deleteSection(s.id, s.name),
        }, ["حذف 🗑️"]),
      ]),
    ]);
    secCard.appendChild(secHeader);

    // Items List
    const itemsList = el("div", { style: "padding:16px 20px; display:flex; flex-direction:column; gap:10px;" });
    const items = s.items || [];

    if (items.length === 0) {
      itemsList.appendChild(el("div", { style: "color:var(--color-text-muted); font-size:0.9em;" }, ["لا توجد عناصر في هذا القسم حتى الآن."]));
    } else {
      for (const it of items) {
        const itemRow = el("div", {
          style: "display:flex; justify-content:space-between; align-items:center; padding:10px 14px; background:rgba(6,8,19,0.5); border:1px solid rgba(255,255,255,0.06); border-radius:10px;",
        }, [
          el("div", { style: "font-weight:700;" }, [it.name]),
          el("div", { style: "display:flex; gap:8px;" }, [
            el("button", {
              type: "button",
              class: "btn btn-ghost btn-sm",
              style: "padding:4px 8px;",
              onclick: () => editItemPrompt(it),
            }, ["✏️"]),
            el("button", {
              type: "button",
              class: "btn btn-danger btn-sm",
              style: "padding:4px 8px;",
              onclick: () => deleteItem(it.id, it.name),
            }, ["🗑️"]),
          ]),
        ]);
        itemsList.appendChild(itemRow);
      }
    }

    // Add item inline form
    const addItemForm = el("form", {
      style: "display:flex; gap:10px; margin-top:10px;",
      onsubmit: async (e) => {
        e.preventDefault();
        const input = addItemForm.querySelector("input");
        const val = input.value.trim();
        if (!val) return;
        try {
          await api("/api/items", {
            method: "POST",
            body: JSON.stringify({ sectionId: s.id, name: val, sortOrder: items.length + 1 }),
          });
          toast("تمت إضافة البند بنجاح! ✨", "success");
          input.value = "";
          loadAllAdminData();
        } catch (err) {
          toast(err.message, "danger");
        }
      },
    }, [
      el("input", {
        type: "text",
        placeholder: `+ إضافة بند فحص جديد لقسم "${s.name}"...`,
        required: true,
        style: "flex:1; padding:8px 12px; border-radius:8px; background:rgba(0,0,0,0.3); border:1px solid rgba(255,255,255,0.1); color:#fff;",
      }),
      el("button", { type: "submit", class: "btn btn-secondary btn-sm" }, ["+ إضافة"]),
    ]);
    itemsList.appendChild(addItemForm);

    secCard.appendChild(itemsList);
    container.appendChild(secCard);
  }
}

async function handleAddSection(e) {
  e.preventDefault();
  const name = document.getElementById("newSectionName").value.trim();
  const sortOrder = Number(document.getElementById("newSectionOrder").value) || 0;
  if (!name) return;

  try {
    await api("/api/sections", {
      method: "POST",
      body: JSON.stringify({ name, sortOrder }),
    });
    toast("تم إنشاء القسم بنجاح! ✨", "success");
    document.getElementById("newSectionName").value = "";
    loadAllAdminData();
  } catch (err) {
    toast(err.message, "danger");
  }
}

async function editSectionPrompt(s) {
  const newName = prompt("تعديل اسم القسم:", s.name);
  if (!newName || newName.trim() === "") return;
  try {
    await api(`/api/sections/${s.id}`, {
      method: "PUT",
      body: JSON.stringify({ name: newName.trim(), sortOrder: s.sortOrder }),
    });
    toast("تم تحديث القسم بنجاح", "success");
    loadAllAdminData();
  } catch (err) {
    toast(err.message, "danger");
  }
}

async function deleteSection(sectionId, name) {
  if (!confirm(`هل أنت متأكد من حذف قسم "${name}" وكافة عناصره؟`)) return;
  try {
    await api(`/api/sections/${sectionId}`, { method: "DELETE" });
    toast("تم حذف القسم بنجاح", "success");
    loadAllAdminData();
  } catch (err) {
    toast(err.message, "danger");
  }
}

async function editItemPrompt(it) {
  const newName = prompt("تعديل اسم البند:", it.name);
  if (!newName || newName.trim() === "") return;
  try {
    await api(`/api/items/${it.id}`, {
      method: "PUT",
      body: JSON.stringify({ name: newName.trim(), sortOrder: it.sortOrder }),
    });
    toast("تم تحديث البند بنجاح", "success");
    loadAllAdminData();
  } catch (err) {
    toast(err.message, "danger");
  }
}

async function deleteItem(itemId, name) {
  if (!confirm(`هل أنت متأكد من حذف البند "${name}"؟`)) return;
  try {
    await api(`/api/items/${itemId}`, { method: "DELETE" });
    toast("تم حذف البند بنجاح", "success");
    loadAllAdminData();
  } catch (err) {
    toast(err.message, "danger");
  }
}

// ==================== TAB 3: Shifts ====================
function renderShiftsTable() {
  const tbody = document.getElementById("shiftsTableBody");
  if (!tbody) return;
  tbody.innerHTML = "";

  if (allShifts.length === 0) {
    tbody.innerHTML = `<tr><td colspan="4" style="text-align:center; padding:20px; color:var(--color-text-muted);">لا توجد ورديات معرفة حتى الآن</td></tr>`;
    return;
  }

  for (const sh of allShifts) {
    const tr = el("tr", {}, [
      el("td", { style: "font-weight:900; color:var(--color-primary);" }, [`#${sh.id}`]),
      el("td", { style: "font-weight:700;" }, [sh.name]),
      el("td", {}, [String(sh.sortOrder || 0)]),
      el("td", {}, [
        el("button", {
          type: "button",
          class: "btn btn-ghost btn-sm",
          style: "margin-inline-end:6px;",
          onclick: () => editShiftPrompt(sh),
        }, ["تعديل ✏️"]),
        el("button", {
          type: "button",
          class: "btn btn-danger btn-sm",
          onclick: () => deleteShift(sh.id, sh.name),
        }, ["حذف 🗑️"]),
      ]),
    ]);
    tbody.appendChild(tr);
  }
}

async function handleAddShift(e) {
  e.preventDefault();
  const name = document.getElementById("newShiftName").value.trim();
  const sortOrder = Number(document.getElementById("newShiftOrder").value) || 0;
  if (!name) return;

  try {
    await api("/api/shifts", {
      method: "POST",
      body: JSON.stringify({ name, sortOrder }),
    });
    toast("تمت إضافة الوردية بنجاح! ✨", "success");
    document.getElementById("newShiftName").value = "";
    loadAllAdminData();
  } catch (err) {
    toast(err.message, "danger");
  }
}

async function editShiftPrompt(sh) {
  const newName = prompt("تعديل اسم الوردية:", sh.name);
  if (!newName || newName.trim() === "") return;
  try {
    await api(`/api/shifts/${sh.id}`, {
      method: "PUT",
      body: JSON.stringify({ name: newName.trim(), sortOrder: sh.sortOrder }),
    });
    toast("تم تحديث الوردية بنجاح", "success");
    loadAllAdminData();
  } catch (err) {
    toast(err.message, "danger");
  }
}

async function deleteShift(shiftId, name) {
  if (!confirm(`هل أنت متأكد من حذف الوردية "${name}"؟`)) return;
  try {
    await api(`/api/shifts/${shiftId}`, { method: "DELETE" });
    toast("تم حذف الوردية بنجاح", "success");
    loadAllAdminData();
  } catch (err) {
    toast(err.message, "danger");
  }
}

// ==================== TAB 4: Penalty Types ====================
function renderPenaltyTypesTable() {
  const tbody = document.getElementById("penaltyTypesTableBody");
  if (!tbody) return;
  tbody.innerHTML = "";

  if (allPenaltyTypes.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding:20px; color:var(--color-text-muted);">لا توجد أنواع جزاءات معرفة حتى الآن</td></tr>`;
    return;
  }

  for (const pt of allPenaltyTypes) {
    const tr = el("tr", {}, [
      el("td", { style: "font-weight:900; color:var(--color-warning);" }, [`#${pt.id}`]),
      el("td", { style: "font-weight:700;" }, [pt.name]),
      el("td", {}, [`${pt.defaultAmount || "0.00"} ج.م`]),
      el("td", {}, [String(pt.sortOrder || 0)]),
      el("td", {}, [
        el("button", {
          type: "button",
          class: "btn btn-ghost btn-sm",
          style: "margin-inline-end:6px;",
          onclick: () => editPenaltyTypePrompt(pt),
        }, ["تعديل ✏️"]),
        el("button", {
          type: "button",
          class: "btn btn-danger btn-sm",
          onclick: () => deletePenaltyType(pt.id, pt.name),
        }, ["حذف 🗑️"]),
      ]),
    ]);
    tbody.appendChild(tr);
  }
}

async function handleAddPenaltyType(e) {
  e.preventDefault();
  const name = document.getElementById("newPenaltyName").value.trim();
  const defaultAmount = document.getElementById("newPenaltyAmount").value.trim();
  const sortOrder = Number(document.getElementById("newPenaltyOrder").value) || 0;
  if (!name) return;

  try {
    await api("/api/penalty-types", {
      method: "POST",
      body: JSON.stringify({ name, defaultAmount, sortOrder }),
    });
    toast("تمت إضافة نوع الجزاء بنجاح! ✨", "success");
    document.getElementById("newPenaltyName").value = "";
    loadAllAdminData();
  } catch (err) {
    toast(err.message, "danger");
  }
}

async function editPenaltyTypePrompt(pt) {
  const newName = prompt("تعديل اسم الجزاء:", pt.name);
  if (!newName || newName.trim() === "") return;
  const newAmount = prompt("تعديل المبلغ الافتراضي:", pt.defaultAmount);
  try {
    await api(`/api/penalty-types/${pt.id}`, {
      method: "PUT",
      body: JSON.stringify({ name: newName.trim(), defaultAmount: newAmount || pt.defaultAmount, sortOrder: pt.sortOrder }),
    });
    toast("تم تحديث نوع الجزاء بنجاح", "success");
    loadAllAdminData();
  } catch (err) {
    toast(err.message, "danger");
  }
}

async function deletePenaltyType(penaltyTypeId, name) {
  if (!confirm(`هل أنت متأكد من حذف نوع الجزاء "${name}"؟`)) return;
  try {
    await api(`/api/penalty-types/${penaltyTypeId}`, { method: "DELETE" });
    toast("تم حذف نوع الجزاء بنجاح", "success");
    loadAllAdminData();
  } catch (err) {
    toast(err.message, "danger");
  }
}

// ==================== TAB 5: Theme & Colors ====================
let themeDraft = {};
function renderThemePickers() {
  const grid = document.getElementById("themePickersGrid");
  if (!grid) return;
  grid.innerHTML = "";

  themeDraft = { ...(appSettings.theme || {}) };

  for (const f of THEME_COLOR_FIELDS) {
    const itemBox = el("div", { class: "field", style: "margin-bottom:0;" });
    itemBox.appendChild(el("label", {}, [f.label]));

    const val = themeDraft[f.key] || "";
    const input = el("input", {
      type: f.type,
      value: val,
      style: f.type === "color" ? "height:48px; padding:4px; cursor:pointer;" : "",
      oninput: (e) => {
        themeDraft[f.key] = e.target.value;
        if (typeof window.applyTheme === "function") {
          window.applyTheme(themeDraft);
        }
      },
    });

    itemBox.appendChild(input);
    grid.appendChild(itemBox);
  }
}

async function handleSaveTheme() {
  try {
    await api("/api/settings", {
      method: "PUT",
      body: JSON.stringify({ theme: themeDraft }),
    });
    toast("تم حفظ وتطبيق نظام الألوان بنجاح! 🎨", "success");
  } catch (err) {
    toast(err.message, "danger");
  }
}

// ==================== TAB 6: Logos ====================
function renderLogosManager() {
  const container = document.getElementById("logosContainer");
  if (!container) return;
  container.innerHTML = "";

  const logos = appSettings.logos || {};

  for (const slotObj of LOGO_SLOTS) {
    const currentUrl = logos[slotObj.slot] || "";
    const card = el("div", { class: "card", style: "display:flex; flex-direction:column; justify-content:space-between;" });

    const top = el("div", {}, [
      el("div", { class: "card-title", style: "margin-bottom:6px;" }, [slotObj.title]),
      el("p", { style: "font-size:0.88em; color:var(--color-text-muted); margin-bottom:16px;" }, [slotObj.desc]),
      el("div", {
        style: "height:120px; border-radius:12px; background:rgba(0,0,0,0.3); border:1px dashed var(--color-card-border); display:flex; align-items:center; justify-content:center; margin-bottom:16px; overflow:hidden;",
      }, [
        currentUrl
          ? el("img", { src: currentUrl, alt: slotObj.slot, style: "max-height:100%; max-width:100%; object-fit:contain;" })
          : el("span", { style: "color:var(--color-text-muted); font-size:0.9em;" }, ["لا يوجد شعار مرفوع"]),
      ]),
    ]);

    const bottom = el("div", { style: "display:flex; gap:8px;" }, [
      el("label", { class: "btn btn-secondary btn-sm", style: "flex:1; text-align:center; cursor:pointer;" }, [
        "رفع صورة 📤",
        el("input", {
          type: "file",
          accept: "image/*",
          style: "display:none;",
          onchange: (e) => uploadLogoFile(slotObj.slot, e.target.files[0]),
        }),
      ]),
      currentUrl
        ? el("button", {
            type: "button",
            class: "btn btn-danger btn-sm",
            onclick: () => removeLogo(slotObj.slot),
          }, ["حذف 🗑️"])
        : null,
    ]);

    card.appendChild(top);
    card.appendChild(bottom);
    container.appendChild(card);
  }
}

function uploadLogoFile(slot, file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async (e) => {
    try {
      const dataUrl = e.target.result;
      await api("/api/upload-logo", {
        method: "POST",
        body: JSON.stringify({ slot, data: dataUrl }),
      });
      toast("تم رفع الشعار وتحديثه بنجاح! 🖼️", "success");
      loadAllAdminData();
    } catch (err) {
      toast(err.message, "danger");
    }
  };
  reader.readAsDataURL(file);
}

async function removeLogo(slot) {
  try {
    const newLogos = { ...(appSettings.logos || {}), [slot]: "" };
    await api("/api/settings", {
      method: "PUT",
      body: JSON.stringify({ logos: newLogos }),
    });
    toast("تم حذف الشعار بنجاح", "success");
    loadAllAdminData();
  } catch (err) {
    toast(err.message, "danger");
  }
}

// ==================== TAB 7: Labels ====================
let labelsDraft = {};
function renderLabelsEditor() {
  const grid = document.getElementById("labelsEditorGrid");
  if (!grid) return;
  grid.innerHTML = "";

  labelsDraft = { ...(appSettings.labels || {}) };

  for (const [key, val] of Object.entries(labelsDraft)) {
    const itemBox = el("div", { class: "field", style: "margin-bottom:0;" });
    itemBox.appendChild(el("label", {}, [key]));

    const input = el("input", {
      type: "text",
      value: val,
      oninput: (e) => {
        labelsDraft[key] = e.target.value;
      },
    });

    itemBox.appendChild(input);
    grid.appendChild(itemBox);
  }
}

async function handleSaveLabels() {
  try {
    await api("/api/settings", {
      method: "PUT",
      body: JSON.stringify({ labels: labelsDraft }),
    });
    toast("تم حفظ المسميات بنجاح! 🏷️", "success");
  } catch (err) {
    toast(err.message, "danger");
  }
}

// ==================== TAB 8: Settings & Security ====================
async function handleSaveTitle() {
  const title = document.getElementById("projectTitleInput").value.trim();
  if (!title) return;

  try {
    await api("/api/settings", {
      method: "PUT",
      body: JSON.stringify({ title }),
    });
    toast("تم حفظ عنوان التطبيق بنجاح! 🏷️", "success");
    document.getElementById("sideTitle").textContent = title;
  } catch (err) {
    toast(err.message, "danger");
  }
}

async function handleChangePassword(e) {
  e.preventDefault();
  const currentPassword = document.getElementById("currentPassInput").value;
  const newPassword = document.getElementById("newPassInput").value;

  try {
    await api("/api/auth/change-password", {
      method: "POST",
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    toast("تم تغيير كلمة المرور بنجاح! 🔑", "success");
    document.getElementById("changePasswordForm").reset();
  } catch (err) {
    toast(err.message, "danger");
  }
}

// ==================== Navigation Tabs Setup ====================
// ==================== Navigation Tabs Setup ====================
function setupAdminNavigation() {
  document.querySelectorAll(".sidebar nav [data-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".sidebar nav [data-tab]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");

      const tab = btn.dataset.tab;
      document.querySelectorAll(".admin-view").forEach((v) => (v.style.display = "none"));
      const target = document.getElementById(`tab-${tab}`);
      if (target) target.style.display = "block";

      if (tab === "overview") renderOverviewTab();
    });
  });

  document.getElementById("loginForm")?.addEventListener("submit", handleLogin);
  document.getElementById("logoutBtn")?.addEventListener("click", doLogout);
  document.getElementById("togglePasswordBtn")?.addEventListener("click", () => {
    const input = document.getElementById("passwordInput");
    input.type = input.type === "password" ? "text" : "password";
  });

  document.getElementById("addSectionForm")?.addEventListener("submit", handleAddSection);
  document.getElementById("addShiftForm")?.addEventListener("submit", handleAddShift);
  document.getElementById("addPenaltyTypeForm")?.addEventListener("submit", handleAddPenaltyType);
  document.getElementById("saveThemeBtn")?.addEventListener("click", handleSaveTheme);
  document.getElementById("saveLabelsBtn")?.addEventListener("click", handleSaveLabels);
  document.getElementById("saveTitleBtn")?.addEventListener("click", handleSaveTitle);
  document.getElementById("changePasswordForm")?.addEventListener("submit", handleChangePassword);
  document.getElementById("overviewExportCsvBtn")?.addEventListener("click", () => {
    window.location.href = "/api/reports/export-csv";
  });

  document.querySelectorAll("[data-mode-toggle]").forEach((b) => b.addEventListener("click", () => {
    if (typeof window.toggleThemeMode === "function") window.toggleThemeMode();
  }));
}

// Check stored session
document.addEventListener("DOMContentLoaded", () => {
  setupAdminNavigation();
  if (adminToken) {
    showAdminShell();
    loadAllAdminData();
  }
});

