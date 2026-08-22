// ==========================================
// ELDGAGA APP — Modern Neon Client Controller
// ==========================================

let bootstrapData = {
  title: "ELDGAGA APP",
  theme: {},
  logos: { brand: "", bg: "", icon: "" },
  labels: {},
  sections: [],
  shifts: [],
  penaltyTypes: [],
};

let itemStates = {}; // itemId -> { status: "pass" | "fail", note: "", sectionId, sectionName, itemName }
let currentPenalties = []; // [ { id, penaltyTypeId, name, count, amount, note } ]
let penaltyRowCounter = 1;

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

// ==================== Initialize Application ====================
async function initApp() {
  // Pre-fill today's date
  const dateInput = document.getElementById("reportDate");
  if (dateInput && !dateInput.value) {
    dateInput.value = new Date().toISOString().slice(0, 10);
  }
  const filterToDate = document.getElementById("filterToDate");
  if (filterToDate && !filterToDate.value) {
    filterToDate.value = new Date().toISOString().slice(0, 10);
  }

  try {
    const res = await fetch("/api/bootstrap");
    if (!res.ok) throw new Error("Failed to load bootstrap data");
    bootstrapData = await res.json();
  } catch (e) {
    console.warn("[Bootstrap fallback]:", e.message);
  }

  applyLabelsAndMeta();
  applyThemeAndLogos();
  populateShifts();
  renderInspectionSections();
  setupEventListeners();
}

function applyLabelsAndMeta() {
  const l = bootstrapData.labels || {};
  const title = bootstrapData.title || l.title || "ELDGAGA APP";

  document.title = title;
  const htmlTitle = document.getElementById("htmlTitle");
  if (htmlTitle) htmlTitle.textContent = title + " ⚡ Neon Edition";

  const brandTitle = document.getElementById("navBrandTitle");
  if (brandTitle) brandTitle.textContent = title;

  if (l.nav_new) document.getElementById("labelNavNew").textContent = l.nav_new;
  if (l.nav_reports) document.getElementById("labelNavReports").textContent = l.nav_reports;
  if (l.nav_admin) document.getElementById("labelNavAdmin").textContent = l.nav_admin;
  if (l.date_label) document.getElementById("labelDate").textContent = l.date_label;
  if (l.shift_label) document.getElementById("labelShift").textContent = l.shift_label;
  if (l.penalties_label) document.getElementById("labelPenalties").textContent = l.penalties_label;
  if (l.add_penalty) document.getElementById("labelAddPenalty").textContent = l.add_penalty;
  if (l.general_notes) document.getElementById("labelGeneralNotes").textContent = l.general_notes;
  if (l.save_report) document.getElementById("labelSaveReport").textContent = l.save_report + " ✨";
  if (l.reports_title) document.getElementById("labelReportsTitle").textContent = l.reports_title + " 📊";
  if (l.from_date) document.getElementById("labelFromDate").textContent = l.from_date;
  if (l.to_date) document.getElementById("labelToDate").textContent = l.to_date;
  if (l.all_shifts) document.getElementById("labelAllShifts").textContent = l.shift_label || "الوردية";
  if (l.filter_btn) document.getElementById("labelFilterBtn").textContent = l.filter_btn;
  if (l.live_status) document.getElementById("liveBadge").textContent = l.live_status;

  if (l.col_number) document.getElementById("colNumber").textContent = l.col_number;
  if (l.col_date) document.getElementById("colDate").textContent = l.col_date;
  if (l.col_shift) document.getElementById("colShift").textContent = l.col_shift;
  if (l.col_items) document.getElementById("colItems").textContent = l.col_items;
  if (l.col_penalty_total) document.getElementById("colPenaltyTotal").textContent = l.col_penalty_total;
}

function applyThemeAndLogos() {
  const theme = bootstrapData.theme || {};
  if (typeof window.applyTheme === "function") {
    window.applyTheme(theme);
  }

  const logos = bootstrapData.logos || {};
  const brandLogoContainer = document.getElementById("navBrandLogo");
  if (brandLogoContainer) {
    if (logos.brand) {
      brandLogoContainer.innerHTML = `<img src="${logos.brand}" alt="Logo" />`;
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

function populateShifts() {
  const shifts = bootstrapData.shifts || [];
  const reportShiftSelect = document.getElementById("reportShift");
  const filterShiftSelect = document.getElementById("filterShift");

  if (reportShiftSelect) {
    reportShiftSelect.innerHTML = `<option value="">-- اختر الوردية --</option>`;
    for (const sh of shifts) {
      reportShiftSelect.appendChild(el("option", { value: sh.id }, [sh.name]));
    }
    if (shifts.length > 0) {
      reportShiftSelect.value = shifts[0].id;
    }
  }

  if (filterShiftSelect) {
    filterShiftSelect.innerHTML = `<option value="">كل الورديات</option>`;
    for (const sh of shifts) {
      filterShiftSelect.appendChild(el("option", { value: sh.id }, [sh.name]));
    }
  }
}

// ==================== Render Sections & Inspection Items ====================
function renderInspectionSections() {
  const container = document.getElementById("sectionsContainer");
  if (!container) return;
  container.innerHTML = "";

  const sections = bootstrapData.sections || [];
  const l = bootstrapData.labels || {};
  const passLabel = l.pass_label || "ناجح";
  const failLabel = l.fail_label || "فاشل";
  const notePlaceholder = l.note_placeholder || "ملاحظة على هذا البند...";

  if (sections.length === 0) {
    container.appendChild(
      el("div", { class: "card", style: "text-align:center; padding:30px; color:var(--color-text-muted);" }, [
        l.no_sections || "لا توجد أقسام بعد — أضفها من لوحة التحكم",
      ])
    );
    return;
  }

  for (const s of sections) {
    const items = s.items || [];
    const secCard = el("div", { class: "section-card card" });

    // Section Header
    const secHeader = el("div", { class: "section-header" }, [
      el("div", { class: "section-title" }, [
        el("span", { class: "section-icon-glass" }, ["📋"]),
        el("span", {}, [s.name]),
      ]),
      el("span", { class: "section-badge" }, [`${items.length} ${l.items_label || "بنود"}`]),
    ]);
    secCard.appendChild(secHeader);

    // Items List
    const itemsList = el("div", { class: "items-list" });
    if (items.length === 0) {
      itemsList.appendChild(
        el("div", { style: "color:var(--color-text-muted); font-size:0.9em; padding:10px;" }, [
          l.no_items_in_section || "لا توجد عناصر في هذا القسم",
        ])
      );
    } else {
      for (const item of items) {
        // Initialize state
        if (!itemStates[item.id]) {
          itemStates[item.id] = {
            status: "pass",
            note: "",
            sectionId: s.id,
            sectionName: s.name,
            itemName: item.name,
          };
        }

        const itemRow = el("div", { class: "inspection-item-row", id: `item-row-${item.id}` });

        const mainRow = el("div", { class: "item-main-row" });
        mainRow.appendChild(el("div", { class: "item-name" }, [item.name]));

        const toggleGroup = el("div", { class: "item-toggle-group" });

        // Pass Button with Glass Icon
        const passBtn = el(
          "button",
          {
            type: "button",
            class: `status-btn pass-btn ${itemStates[item.id].status === "pass" ? "active" : ""}`,
            id: `pass-btn-${item.id}`,
            onclick: () => setItemStatus(item.id, "pass"),
          },
          [
            el("span", { class: "status-icon-glass icon-pass-glass" }, ["✓"]),
            el("span", { class: "status-btn-text" }, [passLabel]),
          ]
        );

        // Fail Button with Glass Icon
        const failBtn = el(
          "button",
          {
            type: "button",
            class: `status-btn fail-btn ${itemStates[item.id].status === "fail" ? "active" : ""}`,
            id: `fail-btn-${item.id}`,
            onclick: () => setItemStatus(item.id, "fail"),
          },
          [
            el("span", { class: "status-icon-glass icon-fail-glass" }, ["✕"]),
            el("span", { class: "status-btn-text" }, [failLabel]),
          ]
        );

        toggleGroup.appendChild(passBtn);
        toggleGroup.appendChild(failBtn);

        mainRow.appendChild(toggleGroup);
        itemRow.appendChild(mainRow);

        // Item Note Field
        const noteInput = el("input", {
          type: "text",
          class: "item-note-input",
          placeholder: notePlaceholder,
          value: itemStates[item.id].note,
          oninput: (e) => {
            itemStates[item.id].note = e.target.value;
          },
        });
        itemRow.appendChild(noteInput);

        itemsList.appendChild(itemRow);
      }
    }

    secCard.appendChild(itemsList);
    container.appendChild(secCard);
  }

  updateLiveHud();
}

function updateLiveHud() {
  const items = Object.values(itemStates);
  const total = items.length;
  const passCount = items.filter((i) => i.status === "pass").length;
  const failCount = items.filter((i) => i.status === "fail").length;
  const rate = total > 0 ? Math.round((passCount / total) * 100) : 100;

  const penaltyTotal = currentPenalties.reduce((sum, p) => {
    return sum + (Number(p.amount) || 0) * (Number(p.count) || 1);
  }, 0);

  const passEl = document.getElementById("hudPassCount");
  const failEl = document.getElementById("hudFailCount");
  const penaltyEl = document.getElementById("hudPenaltyCount");
  const scoreVal = document.getElementById("hudScoreVal");
  const fill = document.getElementById("hudProgressFill");
  const progressText = document.getElementById("hudProgressText");

  if (passEl) passEl.textContent = String(passCount);
  if (failEl) failEl.textContent = String(failCount);
  if (penaltyEl) penaltyEl.textContent = penaltyTotal.toFixed(2) + " ج.م";
  if (scoreVal) {
    scoreVal.textContent = rate + "%";
    scoreVal.style.color = rate >= 85 ? "var(--color-success)" : rate >= 65 ? "var(--color-warning)" : "var(--color-danger)";
  }
  if (fill) {
    fill.style.width = rate + "%";
    fill.style.background = rate >= 85
      ? "linear-gradient(90deg, #00ff9d 0%, #00f0ff 100%)"
      : rate >= 65
      ? "linear-gradient(90deg, #ffb703 0%, #00f0ff 100%)"
      : "linear-gradient(90deg, #ff2a5f 0%, #ffb703 100%)";
  }
  if (progressText) {
    progressText.textContent = `${passCount} مطابق / ${failCount} غير مطابق من إجمالي ${total} بند`;
  }
}

function setItemStatus(itemId, status) {
  if (!itemStates[itemId]) return;
  itemStates[itemId].status = status;

  const passBtn = document.getElementById(`pass-btn-${itemId}`);
  const failBtn = document.getElementById(`fail-btn-${itemId}`);
  if (passBtn && failBtn) {
    passBtn.classList.toggle("active", status === "pass");
    failBtn.classList.toggle("active", status === "fail");
  }

  updateLiveHud();
}


// ==================== Penalties Module ====================
function addPenaltyRow(defaultData = null) {
  const container = document.getElementById("penaltiesListContainer");
  const noHint = document.getElementById("noPenaltiesHint");
  const totalBar = document.getElementById("penaltiesTotalBar");
  if (!container) return;

  if (noHint) noHint.style.display = "none";
  if (totalBar) totalBar.style.display = "flex";

  const rowId = penaltyRowCounter++;
  const penaltyTypes = bootstrapData.penaltyTypes || [];

  const initialType = defaultData ? defaultData.penaltyTypeId : penaltyTypes[0]?.id || "";
  const initialAmount = defaultData
    ? defaultData.amount
    : penaltyTypes.find((p) => p.id === Number(initialType))?.defaultAmount || "0.00";

  const penaltyObj = {
    id: rowId,
    penaltyTypeId: initialType ? Number(initialType) : null,
    name: penaltyTypes.find((p) => p.id === Number(initialType))?.name || "جزاء عام",
    count: defaultData ? defaultData.count : 1,
    amount: initialAmount,
    note: defaultData ? defaultData.note : "",
  };
  currentPenalties.push(penaltyObj);

  const row = el("div", { class: "penalty-item-row", id: `penalty-row-${rowId}` });

  // Type select
  const typeSelect = el(
    "select",
    {
      class: "item-note-input",
      onchange: (e) => {
        const selId = Number(e.target.value);
        penaltyObj.penaltyTypeId = selId;
        const matched = penaltyTypes.find((p) => p.id === selId);
        if (matched) {
          penaltyObj.name = matched.name;
          penaltyObj.amount = matched.defaultAmount;
          const amtInput = row.querySelector(".penalty-amount-input");
          if (amtInput) amtInput.value = matched.defaultAmount;
        }
        updatePenaltiesTotal();
      },
    },
    penaltyTypes.map((p) => el("option", { value: p.id, selected: p.id === Number(initialType) }, [p.name]))
  );
  row.appendChild(typeSelect);

  // Count input
  const countInput = el("input", {
    type: "number",
    class: "item-note-input penalty-count-input",
    min: "1",
    value: penaltyObj.count,
    placeholder: "العدد",
    oninput: (e) => {
      penaltyObj.count = Math.max(1, Number(e.target.value) || 1);
      updatePenaltiesTotal();
    },
  });
  row.appendChild(countInput);

  // Amount input
  const amountInput = el("input", {
    type: "number",
    step: "0.5",
    class: "item-note-input penalty-amount-input",
    value: penaltyObj.amount,
    placeholder: "المبلغ",
    oninput: (e) => {
      penaltyObj.amount = e.target.value;
      updatePenaltiesTotal();
    },
  });
  row.appendChild(amountInput);

  // Note input
  const noteInput = el("input", {
    type: "text",
    class: "item-note-input",
    placeholder: "ملاحظة / سبب الجزاء...",
    value: penaltyObj.note,
    oninput: (e) => {
      penaltyObj.note = e.target.value;
    },
  });
  row.appendChild(noteInput);

  // Delete button
  const delBtn = el(
    "button",
    {
      type: "button",
      class: "btn btn-danger btn-sm",
      style: "padding: 8px 12px;",
      onclick: () => {
        currentPenalties = currentPenalties.filter((p) => p.id !== rowId);
        row.remove();
        if (currentPenalties.length === 0) {
          if (noHint) noHint.style.display = "block";
          if (totalBar) totalBar.style.display = "none";
        }
        updatePenaltiesTotal();
      },
    },
    ["🗑️"]
  );
  row.appendChild(delBtn);

  container.appendChild(row);
  updatePenaltiesTotal();
}

function updatePenaltiesTotal() {
  let total = 0;
  for (const p of currentPenalties) {
    const amt = Number(p.amount) || 0;
    const cnt = Number(p.count) || 1;
    total += amt * cnt;
  }
  const badge = document.getElementById("penaltyTotalAmountBadge");
  if (badge) badge.textContent = `${total.toFixed(2)} ج.م`;

  updateLiveHud();
}


// ==================== Submit Inspection Report ====================
async function handleReportSubmit(e) {
  e.preventDefault();
  const reportDate = document.getElementById("reportDate").value;
  const shiftId = document.getElementById("reportShift").value;
  const notes = document.getElementById("generalNotes").value.trim();

  if (!reportDate) {
    toast("يرجى اختيار تاريخ الفحص", "danger");
    return;
  }
  if (!shiftId) {
    toast("يرجى اختيار الوردية", "danger");
    return;
  }

  const items = Object.values(itemStates);
  const submitBtn = document.getElementById("saveReportBtn");
  submitBtn.disabled = true;
  submitBtn.textContent = "جارٍ الحفظ والمعالجة... ⏳";

  try {
    const res = await fetch("/api/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        reportDate,
        shiftId,
        notes,
        items,
        penalties: currentPenalties,
      }),
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "خطأ في حفظ التقرير");

    toast("تم حفظ التقرير بنجاح! ✨", "success");
    showReportSuccess(data.report);
  } catch (err) {
    toast(err.message, "danger");
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = (bootstrapData.labels?.save_report || "حفظ التقرير") + " ✨";
  }
}

let lastCreatedReport = null;
function showReportSuccess(report) {
  lastCreatedReport = report;
  document.getElementById("inspectionForm").style.display = "none";
  const successCard = document.getElementById("reportSuccessCard");
  const summaryText = document.getElementById("successReportSummary");

  summaryText.textContent = `تم تسجيل التقرير رقم #${report.id} بتاريخ ${report.reportDate} (${report.shiftName || "الوردية"}) — بنود ناجحة: ${report.passCount} ✅ | بنود فاشلة: ${report.failCount} ❌ | إجمالي الجزاءات: ${report.penaltyTotal} ج.م`;
  successCard.style.display = "block";
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function resetInspectionForm() {
  document.getElementById("inspectionForm").style.display = "block";
  document.getElementById("reportSuccessCard").style.display = "none";
  document.getElementById("generalNotes").value = "";
  document.getElementById("penaltiesListContainer").innerHTML = "";
  currentPenalties = [];
  document.getElementById("noPenaltiesHint").style.display = "block";
  document.getElementById("penaltiesTotalBar").style.display = "none";

  // Reset item states to pass
  for (const k of Object.keys(itemStates)) {
    itemStates[k].status = "pass";
    itemStates[k].note = "";
  }
  document.querySelectorAll(".status-btn.pass-btn").forEach((b) => b.classList.add("active"));
  document.querySelectorAll(".status-btn.fail-btn").forEach((b) => b.classList.remove("active"));
  document.querySelectorAll(".item-note-input").forEach((i) => (i.value = ""));

  window.scrollTo({ top: 0, behavior: "smooth" });
}

// ==================== Reports Log & Modal ====================
async function loadReportsList() {
  const fromDate = document.getElementById("filterFromDate").value;
  const toDate = document.getElementById("filterToDate").value;
  const shiftId = document.getElementById("filterShift").value;

  const tbody = document.getElementById("reportsTableBody");
  const noMsg = document.getElementById("noReportsMessage");
  tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:30px;">جارٍ تحميل التقارير... ⏳</td></tr>`;

  try {
    const q = new URLSearchParams();
    if (fromDate) q.set("fromDate", fromDate);
    if (toDate) q.set("toDate", toDate);
    if (shiftId) q.set("shiftId", shiftId);

    const res = await fetch(`/api/reports?${q.toString()}`);
    const reports = await res.json();
    tbody.innerHTML = "";

    if (!reports || reports.length === 0) {
      noMsg.style.display = "block";
      return;
    }
    noMsg.style.display = "none";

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
          el(
            "button",
            {
              type: "button",
              class: "btn btn-secondary btn-sm",
              onclick: () => openReportModal(r.id),
            },
            ["عرض التفاصيل 👁️"]
          ),
        ]),
      ]);
      tbody.appendChild(tr);
    }
  } catch (e) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--color-danger); padding:30px;">خطأ في تحميل التقارير</td></tr>`;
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

    // Items List by Section
    const itemsTitle = el("h3", { style: "color:var(--color-primary); font-size:1.1em; margin-top:8px;" }, ["📋 بنود ومعايير الفحص:"]);
    bodyWrap.appendChild(itemsTitle);

    const items = r.items || [];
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
      bodyWrap.appendChild(
        el("div", { class: "card", style: "padding:12px; font-size:0.95em; color:var(--color-text-muted);" }, [r.notes])
      );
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

// ==================== View Switching & Events ====================
function setupEventListeners() {
  document.getElementById("tabBtnNew")?.addEventListener("click", () => switchView("view-new"));
  document.getElementById("tabBtnReports")?.addEventListener("click", () => {
    switchView("view-reports");
    loadReportsList();
  });

  document.getElementById("inspectionForm")?.addEventListener("submit", handleReportSubmit);
  document.getElementById("addPenaltyRowBtn")?.addEventListener("click", () => addPenaltyRow());
  document.getElementById("createNewReportBtn")?.addEventListener("click", resetInspectionForm);
  document.getElementById("viewSavedReportBtn")?.addEventListener("click", () => {
    if (lastCreatedReport) openReportModal(lastCreatedReport.id);
  });

  document.getElementById("applyFilterBtn")?.addEventListener("click", loadReportsList);
  document.getElementById("exportReportsCsvBtn")?.addEventListener("click", () => {
    window.location.href = "/api/reports/export-csv";
  });

  document.getElementById("closeModalBtn")?.addEventListener("click", closeModal);
  document.getElementById("closeModalBtn2")?.addEventListener("click", closeModal);
  document.querySelectorAll("[data-mode-toggle]").forEach((b) => b.addEventListener("click", () => {
    if (typeof window.toggleThemeMode === "function") window.toggleThemeMode();
  }));
}

function switchView(viewId) {
  document.querySelectorAll(".tab-view").forEach((v) => (v.style.display = "none"));
  document.querySelectorAll(".nav-tab-btn").forEach((b) => b.classList.remove("active"));

  const targetView = document.getElementById(viewId);
  if (targetView) targetView.style.display = "block";

  if (viewId === "view-new") {
    document.getElementById("tabBtnNew")?.classList.add("active");
  } else if (viewId === "view-reports") {
    document.getElementById("tabBtnReports")?.classList.add("active");
  }
}

// Start
document.addEventListener("DOMContentLoaded", initApp);

