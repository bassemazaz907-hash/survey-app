// ==========================================
// ELDGAGA APP — Analytics & Reports Engine
// ==========================================

let bootstrapData = {};
let allReports = [];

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

async function initReports() {
  try {
    const [boot, stats] = await Promise.all([
      fetch("/api/bootstrap").then((r) => r.json()),
      fetch("/api/reports/stats").then((r) => r.json()),
    ]);
    bootstrapData = boot;
    applyMeta(boot);
    renderKPIs(stats);
    renderCharts(stats);
    populateShiftsDropdown(boot.shifts || []);
    loadReportsTable();
  } catch (e) {
    console.error("[Init reports error]:", e);
  }
}

function applyMeta(boot) {
  const title = boot.title || "ELDGAGA APP";
  document.title = `${title} — التحليلات والتقارير`;
  const brandTitle = document.getElementById("navBrandTitle");
  if (brandTitle) brandTitle.textContent = title;

  if (boot.theme && typeof window.applyTheme === "function") {
    window.applyTheme(boot.theme);
  }

  const logos = boot.logos || {};
  const brandLogoContainer = document.getElementById("navBrandLogo");
  if (brandLogoContainer) {
    if (logos.brand) {
      brandLogoContainer.innerHTML = `<img src="${logos.brand}" alt="Logo" style="width:100%;height:100%;object-fit:contain;" />`;
    } else {
      brandLogoContainer.textContent = "⚡";
    }
  }

  const bgLogo = document.getElementById("bgLogo");
  if (bgLogo && logos.bg) {
    bgLogo.style.backgroundImage = `url('${logos.bg}')`;
    bgLogo.style.opacity = "0.05";
  }
}

function populateShiftsDropdown(shifts) {
  const select = document.getElementById("filterShift");
  if (!select) return;
  select.innerHTML = `<option value="">كل الورديات</option>`;
  for (const sh of shifts) {
    select.appendChild(el("option", { value: sh.id }, [sh.name]));
  }
}

function renderKPIs(stats) {
  const kpiGrid = document.getElementById("reportsKpiGrid");
  if (!kpiGrid) return;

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
        <div class="kpi-label">نسبة النجاح والمطابقة</div>
      </div>
    </div>
    <div class="kpi-card">
      <div class="kpi-icon-box" style="background:rgba(255,42,95,0.15); border-color:rgba(255,42,95,0.4)">❌</div>
      <div>
        <div class="kpi-val" style="color:var(--color-danger)">${stats.totalFailedItems || 0}</div>
        <div class="kpi-label">إجمالي البنود الفاشلة</div>
      </div>
    </div>
    <div class="kpi-card">
      <div class="kpi-icon-box" style="background:rgba(255,183,3,0.15); border-color:rgba(255,183,3,0.4)">⚠️</div>
      <div>
        <div class="kpi-val" style="color:var(--color-warning)">${stats.totalPenaltiesAmount || "0.00"} <span style="font-size:0.6em;">ج.م</span></div>
        <div class="kpi-label">إجمالي الجزاءات المسجلة</div>
      </div>
    </div>
  `;
}

function renderCharts(stats) {
  const rateVal = document.getElementById("complianceRateVal");
  if (rateVal) {
    const rate = stats.complianceRate || 100;
    rateVal.textContent = `${rate}%`;
    rateVal.style.color = rate >= 80 ? "var(--color-success)" : rate >= 60 ? "var(--color-warning)" : "var(--color-danger)";
  }

  const ratioContainer = document.getElementById("itemsRatioContainer");
  if (ratioContainer) {
    const passed = stats.totalPassedItems || 0;
    const failed = stats.totalFailedItems || 0;
    const total = passed + failed || 1;
    const passPct = Math.round((passed / total) * 100);
    const failPct = 100 - passPct;

    ratioContainer.innerHTML = `
      <div style="display:flex; flex-direction:column; gap:8px;">
        <div style="display:flex; justify-content:space-between; font-weight:800; font-size:0.95em;">
          <span style="color:var(--color-success)">✓ بنود ناجحة ومطابقة (${passed})</span>
          <span style="color:var(--color-success)">${passPct}%</span>
        </div>
        <div style="height:12px; border-radius:6px; background:rgba(255,255,255,0.06); overflow:hidden;">
          <div style="width:${passPct}%; height:100%; background:var(--color-success); border-radius:6px; box-shadow:var(--neon-glow-success);"></div>
        </div>
      </div>

      <div style="display:flex; flex-direction:column; gap:8px;">
        <div style="display:flex; justify-content:space-between; font-weight:800; font-size:0.95em;">
          <span style="color:var(--color-danger)">✕ بنود فاشلة وغير مطابقة (${failed})</span>
          <span style="color:var(--color-danger)">${failPct}%</span>
        </div>
        <div style="height:12px; border-radius:6px; background:rgba(255,255,255,0.06); overflow:hidden;">
          <div style="width:${failPct}%; height:100%; background:var(--color-danger); border-radius:6px; box-shadow:var(--neon-glow-danger);"></div>
        </div>
      </div>
    `;
  }
}

async function loadReportsTable() {
  const fromDate = document.getElementById("filterFromDate").value;
  const toDate = document.getElementById("filterToDate").value;
  const shiftId = document.getElementById("filterShift").value;

  const tbody = document.getElementById("analyticsReportsTableBody");
  const countBadge = document.getElementById("reportsCountBadge");
  tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:30px;">جارٍ تحميل التقارير... ⏳</td></tr>`;

  try {
    const q = new URLSearchParams();
    if (fromDate) q.set("fromDate", fromDate);
    if (toDate) q.set("toDate", toDate);
    if (shiftId) q.set("shiftId", shiftId);

    const res = await fetch(`/api/reports?${q.toString()}`);
    const reports = await res.json();
    allReports = reports || [];
    tbody.innerHTML = "";

    if (countBadge) countBadge.textContent = `${allReports.length} تقرير`;

    if (!allReports.length) {
      tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:30px; color:var(--color-text-muted);">لا توجد تقارير مطابقة للفترة المحددة</td></tr>`;
      return;
    }

    for (const r of allReports) {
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
            : el("span", { style: "color:var(--color-text-muted);" }, ["—"]),
        ]),
        el("td", { style: "max-width:200px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; color:var(--color-text-muted);" }, [
          r.notes || "—",
        ]),
        el("td", {}, [
          el("button", {
            type: "button",
            class: "btn btn-secondary btn-sm",
            onclick: () => openReportModal(r.id),
          }, ["عرض 👁️"]),
        ]),
      ]);
      tbody.appendChild(tr);
    }
  } catch (e) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; color:var(--color-danger); padding:30px;">خطأ في تحميل التقارير</td></tr>`;
  }
}

async function openReportModal(reportId) {
  const modal = document.getElementById("reportModal");
  const modalTitle = document.getElementById("modalReportTitle");
  const modalBody = document.getElementById("modalReportBody");
  modalBody.innerHTML = `<div style="text-align:center; padding:30px;">جارٍ تحميل تفاصيل التقرير... ⏳</div>`;
  modal.style.display = "flex";

  try {
    const res = await fetch(`/api/reports/${reportId}`);
    const r = await res.json();
    if (!res.ok) throw new Error(r.error || "خطأ في جلب التقرير");

    modalTitle.textContent = `تقرير فحص رقم #${r.id} — ${r.reportDate} (${r.shiftName || "الوردية"})`;

    const bodyWrap = el("div", { style: "display:flex; flex-direction:column; gap:16px;" });

    // Summary Box
    const sumBox = el("div", { class: "card", style: "background:rgba(0,240,255,0.06); padding:14px;" }, [
      el("div", { style: "display:flex; gap:14px; flex-wrap:wrap; justify-content:space-around;" }, [
        el("div", { style: "text-align:center;" }, [
          el("div", { style: "font-size:0.85em; color:var(--color-text-muted);" }, ["البنود الناجحة"]),
          el("div", { style: "font-size:1.4em; font-weight:900; color:var(--color-success);" }, [`${r.passCount} ✅`]),
        ]),
        el("div", { style: "text-align:center;" }, [
          el("div", { style: "font-size:0.85em; color:var(--color-text-muted);" }, ["البنود الفاشلة"]),
          el("div", { style: "font-size:1.4em; font-weight:900; color:var(--color-danger);" }, [`${r.failCount} ❌`]),
        ]),
        el("div", { style: "text-align:center;" }, [
          el("div", { style: "font-size:0.85em; color:var(--color-text-muted);" }, ["إجمالي الجزاءات"]),
          el("div", { style: "font-size:1.4em; font-weight:900; color:var(--color-warning);" }, [`${r.penaltyTotal} ج.م`]),
        ]),
      ]),
    ]);
    bodyWrap.appendChild(sumBox);

    // Items List
    const items = r.items || [];
    const itemsTitle = el("h3", { style: "color:var(--color-primary); font-size:1.1em; margin-top:8px;" }, ["📋 بنود ومعايير الفحص:"]);
    bodyWrap.appendChild(itemsTitle);

    const itemsContainer = el("div", { style: "display:flex; flex-direction:column; gap:10px;" });
    for (const it of items) {
      const itBox = el("div", { class: "inspection-item-row", style: "padding:10px 14px;" }, [
        el("div", { style: "display:flex; justify-content:space-between; align-items:center;" }, [
          el("div", {}, [
            el("span", { style: "font-weight:700;" }, [it.itemName]),
            it.sectionName ? el("span", { style: "font-size:0.8em; color:var(--color-text-muted); margin-inline-start:8px;" }, [`(${it.sectionName})`]) : null,
          ]),
          el("span", { class: `pill-badge ${it.status === "fail" ? "pill-fail" : "pill-pass"}` }, [
            it.status === "fail" ? "فاشل ❌" : "ناجح ✅",
          ]),
        ]),
        it.note ? el("div", { style: "font-size:0.88em; color:var(--color-warning); margin-top:4px;" }, [`ملاحظة: ${it.note}`]) : null,
      ]);
      itemsContainer.appendChild(itBox);
    }
    bodyWrap.appendChild(itemsContainer);

    // Penalties Breakdown
    if (r.penalties && r.penalties.length > 0) {
      bodyWrap.appendChild(el("h3", { style: "color:var(--color-warning); font-size:1.1em; margin-top:12px;" }, ["⚠️ الجزاءات والمخالفات المسجلة:"]));
      const penList = el("div", { style: "display:flex; flex-direction:column; gap:8px;" });
      for (const p of r.penalties) {
        penList.appendChild(
          el("div", { style: "display:flex; justify-content:space-between; align-items:center; padding:10px 14px; background:rgba(255,183,3,0.08); border:1px solid rgba(255,183,3,0.2); border-radius:10px;" }, [
            el("div", {}, [
              el("div", { style: "font-weight:800; color:var(--color-warning);" }, [p.name]),
              p.note ? el("div", { style: "font-size:0.85em; color:var(--color-text-muted);" }, [p.note]) : null,
            ]),
            el("div", { style: "font-weight:900;" }, [`${p.count || 1} × ${p.amount} ج.م`]),
          ])
        );
      }
      bodyWrap.appendChild(penList);
    }

    // General Notes
    if (r.notes) {
      bodyWrap.appendChild(el("h3", { style: "color:var(--color-text); font-size:1.1em; margin-top:12px;" }, ["📝 ملاحظات عامة:"]));
      bodyWrap.appendChild(el("div", { class: "card", style: "padding:12px; font-size:0.95em; color:var(--color-text-muted);" }, [r.notes]));
    }

    modalBody.innerHTML = "";
    modalBody.appendChild(bodyWrap);
  } catch (e) {
    modalBody.innerHTML = `<div style="text-align:center; color:var(--color-danger); padding:30px;">${e.message}</div>`;
  }
}

function closeModal() {
  document.getElementById("reportModal").style.display = "none";
}

document.addEventListener("DOMContentLoaded", () => {
  initReports();
  document.getElementById("applyFilterBtn")?.addEventListener("click", loadReportsTable);
  document.getElementById("refreshBtn")?.addEventListener("click", () => {
    initReports();
    toast("تم تحديث البيانات لحظياً 🔄", "success");
  });
  document.getElementById("exportCsvBtn")?.addEventListener("click", () => {
    window.location.href = "/api/reports/export-csv";
  });
  document.getElementById("closeModalBtn")?.addEventListener("click", closeModal);
  document.getElementById("closeModalBtn2")?.addEventListener("click", closeModal);
  document.querySelectorAll("[data-mode-toggle]").forEach((b) => b.addEventListener("click", () => {
    if (typeof window.toggleThemeMode === "function") window.toggleThemeMode();
  }));
});

