function deskCopy(lang) {
  const zh = lang === "zh";
  return {
    title: zh ? "後台總覽" : "Back office overview",
    lead: zh ? "註冊、核准與內容作業的現況。時間圖表會跟著所選區間更新。" : "Registrations, approvals, and content work. Time-based charts follow the selected range.",
    loading: zh ? "讀取總覽…" : "Loading the overview…",
    denied: zh ? "這個總覽只開放給已核准的管理員。" : "This overview is available to approved administrators.",
    rangeLabel: zh ? "區間" : "Range",
    days7: zh ? "7 日" : "7 days",
    days30: zh ? "30 日" : "30 days",
    days90: zh ? "90 日" : "90 days",
    days365: zh ? "12 個月" : "12 months",
    all: zh ? "全部" : "All",
    from: zh ? "從" : "From",
    to: zh ? "到" : "To",
    apply: zh ? "套用區間" : "Apply range",
    rangeNote: zh ? "註冊人數、折線圖、圓餅圖和長條圖跟著這個區間。待核准佇列是目前仍在等待的人。" : "Registration counts, the line chart, the pie chart, and the bar chart follow this range. The pending queue is everyone still waiting.",
    registered: zh ? "註冊使用者" : "Registered users",
    registeredHint: zh ? "此區間新註冊" : "New in this range",
    pending: zh ? "待核准" : "Pending approval",
    pendingHint: zh ? "目前佇列" : "Waiting now",
    approved: zh ? "已核准管理員" : "Approved admins",
    approvedHint: zh ? "此區間完成核准" : "Approved in this range",
    news: zh ? "公告" : "Announcements",
    newsHint: zh ? "此區間日期" : "Dated in this range",
    faculty: zh ? "師資" : "Faculty",
    facultyHint: zh ? "目前名冊" : "Current roster",
    alumni: zh ? "校友" : "Alumni",
    alumniHint: zh ? "目前名冊" : "Current roster",
    alertTitle: zh ? "管理員申請需要立即處理" : "Administrator requests need immediate action",
    alertBody: zh ? "這些申請還在待核准佇列。請現在審核。" : "These requests are still unapproved. Review them now.",
    alertClear: zh ? "目前沒有待核准的管理員申請。" : "No administrator requests are waiting.",
    alertLocked: zh ? "待核准的管理員佇列只開放給超級管理員。" : "The unapproved administrator queue is limited to the super admin.",
    alertError: zh ? "無法讀取註冊與核准資料。" : "Registered users and approvals could not be loaded.",
    drawError: zh ? "總覽沒有完成繪製。請重新整理頁面。" : "The overview did not finish drawing. Refresh the page.",
    lineTitle: zh ? "註冊趨勢" : "Registrations",
    lineStaffTitle: zh ? "作業趨勢" : "Back-office activity",
    pieTitle: zh ? "註冊角色" : "Roles in this range",
    pieStaffTitle: zh ? "公告狀態" : "Announcement status",
    barTitle: zh ? "區間作業" : "Work in this range",
    emptyChart: zh ? "這個區間沒有資料。" : "Nothing falls in this range.",
    published: zh ? "已發布公告" : "Published announcements",
    drafts: zh ? "草稿公告" : "Draft announcements",
    created: zh ? "新增校友" : "Alumni added",
    updated: zh ? "更新校友" : "Alumni updated",
    deleted: zh ? "刪除校友" : "Alumni removed",
    approvals: zh ? "核准" : "Approvals",
    rejections: zh ? "拒絕" : "Rejections",
    fullTime: zh ? "專任" : "Full-time",
    adjunct: zh ? "兼任" : "Adjunct",
    rolePending: zh ? "待核准" : "Pending",
    roleAdmin: zh ? "管理員" : "Admin",
    roleSuper: zh ? "超級管理員" : "Super admin",
    roleRejected: zh ? "已拒絕" : "Rejected",
    openQueue: zh ? "開啟審核佇列" : "Open the approval queue"
  };
}

function deskDay(value) {
  if (!value) return "";
  const text = String(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(date);
}

function deskToday(now) {
  return deskDay(now || Date.now());
}

function deskShift(day, days) {
  const date = new Date(`${day}T12:00:00+08:00`);
  date.setUTCDate(date.getUTCDate() + days);
  return deskDay(date);
}

function deskRangeFromSearch(search, now) {
  const params = new URLSearchParams(search || "");
  const today = deskToday(now);
  const customFrom = deskDay(params.get("from"));
  const customTo = deskDay(params.get("to"));
  if (customFrom && customTo && customFrom <= customTo) {
    return { key: "custom", start: customFrom, end: customTo, from: customFrom, to: customTo };
  }
  const key = ["7", "30", "90", "365", "all"].includes(params.get("range")) ? params.get("range") : "30";
  if (key === "all") return { key, start: "2000-01-01", end: today, from: "", to: "" };
  const span = Number(key);
  return { key, start: deskShift(today, 1 - span), end: today, from: "", to: "" };
}

function deskInRange(value, range) {
  const day = deskDay(value);
  return !!day && day >= range.start && day <= range.end;
}

function deskBuckets(range) {
  const span = Math.round((Date.parse(`${range.end}T00:00:00Z`) - Date.parse(`${range.start}T00:00:00Z`)) / 86400000) + 1;
  const unit = span > 180 ? "month" : span > 45 ? "week" : "day";
  const buckets = [];
  let cursor = range.start;
  while (cursor <= range.end && buckets.length < 400) {
    const monthStart = `${cursor.slice(0, 7)}-01`;
    let next = unit === "month" ? deskShift(monthStart, 32).slice(0, 7) + "-01" : unit === "week" ? deskShift(cursor, 7) : deskShift(cursor, 1);
    if (next <= cursor) next = deskShift(cursor, 1);
    const last = next > range.end ? range.end : deskShift(next, -1);
    buckets.push({ start: cursor, end: last, label: unit === "month" ? cursor.slice(0, 7) : cursor.slice(5), count: 0 });
    if (next > range.end) break;
    cursor = next;
  }
  return buckets;
}

function deskAddBucket(buckets, value) {
  const day = deskDay(value);
  const bucket = buckets.find((item) => day && day >= item.start && day <= item.end);
  if (bucket) bucket.count += 1;
}

function buildDeskModel(input) {
  const profiles = Array.isArray(input.profiles) ? input.profiles : [];
  const news = Array.isArray(input.news) ? input.news : [];
  const faculty = Array.isArray(input.faculty) ? input.faculty : [];
  const alumni = Array.isArray(input.alumni) ? input.alumni : [];
  const activity = Array.isArray(input.activity) ? input.activity : [];
  const range = input.range;
  const superAdmin = !!input.superAdmin;
  const people = superAdmin ? profiles : [];
  const registered = people.filter((item) => deskInRange(item.created_at, range));
  const pendingNow = people.filter((item) => (item.role || "pending") === "pending");
  const approved = people.filter((item) => item.role === "admin" && deskInRange(item.approved_at || item.reviewed_at, range));
  const rejected = people.filter((item) => item.role === "rejected" && deskInRange(item.reviewed_at, range));
  const newsInRange = news.filter((item) => deskInRange(item.date, range));
  const published = newsInRange.filter((item) => item.status === "published");
  const drafts = newsInRange.filter((item) => item.status !== "published");
  const actions = activity.filter((item) => deskInRange(item.at, range));
  const actionCount = (name) => actions.filter((item) => String(item.action || "").toUpperCase() === name).length;
  const line = deskBuckets(range);
  const lineSource = superAdmin
    ? registered.map((item) => item.created_at)
    : newsInRange.map((item) => item.date).concat(actions.map((item) => item.at));
  lineSource.forEach((value) => deskAddBucket(line, value));
  const roleLabel = {
    pending: "pending",
    admin: "admin",
    super_admin: "super_admin",
    rejected: "rejected"
  };
  const pie = superAdmin
    ? ["pending", "admin", "super_admin", "rejected"].map((role) => ({
        key: role,
        value: registered.filter((item) => (item.role || "pending") === role).length
      }))
    : [
        { key: "published", value: published.length },
        { key: "draft", value: drafts.length }
      ];
  const bar = [
    { key: "published", value: published.length },
    { key: "drafts", value: drafts.length },
    { key: "created", value: actionCount("CREATE") },
    { key: "updated", value: actionCount("UPDATE") },
    { key: "deleted", value: actionCount("DELETE") }
  ];
  if (superAdmin) {
    bar.push({ key: "approvals", value: approved.length }, { key: "rejections", value: rejected.length });
  }
  return {
    superAdmin,
    range,
    profileError: !!input.profileError,
    registered: registered.length,
    pendingNow: pendingNow.length,
    pendingNames: pendingNow.slice(0, 5).map((item) => item.full_name || item.email || ""),
    approved: approved.length,
    news: newsInRange.length,
    faculty: faculty.length,
    facultyFull: faculty.filter((item) => item.category !== "Adjunct").length,
    facultyAdjunct: faculty.filter((item) => item.category === "Adjunct").length,
    alumni: alumni.length,
    line,
    pie: pie.filter((item) => item.value > 0),
    bar
  };
}

function deskHref(range, lang) {
  const href = `admin.html?tab=desk&range=${encodeURIComponent(range)}`;
  return typeof withLang === "function" ? withLang(href, lang) : href;
}

function deskRangeBar(lang) {
  const t = deskCopy(lang);
  const range = deskRangeFromSearch(location.search);
  const choices = [
    ["7", t.days7],
    ["30", t.days30],
    ["90", t.days90],
    ["365", t.days365],
    ["all", t.all]
  ];
  return `<form class="desk-range" method="get" action="admin.html">
    <input type="hidden" name="tab" value="desk">
    <input type="hidden" name="lang" value="${lang === "zh" ? "zh" : "en"}">
    <div class="desk-presets" role="group" aria-label="${t.rangeLabel}">
      ${choices.map(([key, label]) => `<a class="${range.key === key ? "on" : ""}" href="${deskHref(key, lang)}">${label}</a>`).join("")}
    </div>
    <label>${t.from}<input type="date" name="from" value="${range.from}" required></label>
    <label>${t.to}<input type="date" name="to" value="${range.to}" required></label>
    <button class="btn btn-action" type="submit">${t.apply}</button>
  </form>
  <p class="desk-note">${t.rangeNote}</p>`;
}

function adminDeskPage(lang) {
  const t = deskCopy(lang);
  return `
    ${hero(t.title, t.lead)}
    <section class="section"><div class="container">
      ${adminTabs(lang, "desk")}
      ${adminSessionBar(lang)}
      ${deskRangeBar(lang)}
      <div id="admin-desk-root"><p class="muted">${t.loading}</p></div>
    </div></section>`;
}

function deskLineChart(points, title) {
  const width = 640;
  const height = 240;
  const pad = { l: 36, r: 12, t: 16, b: 32 };
  const max = Math.max(1, ...points.map((item) => item.count));
  const step = points.length > 1 ? (width - pad.l - pad.r) / (points.length - 1) : 0;
  const coords = points.map((item, index) => {
    const x = pad.l + index * step;
    const y = pad.t + (1 - item.count / max) * (height - pad.t - pad.b);
    return { x, y, item };
  });
  const line = coords.map((item) => `${item.x},${item.y}`).join(" ");
  const area = coords.length ? `${pad.l},${height - pad.b} ${line} ${coords[coords.length - 1].x},${height - pad.b}` : "";
  const labels = coords.filter((item, index) => index === 0 || index === coords.length - 1 || index === Math.floor(coords.length / 2));
  return `<figure class="desk-chart">
    <figcaption>${escapeHtml(title)}</figcaption>
    <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHtml(title)}">
      <line x1="${pad.l}" y1="${height - pad.b}" x2="${width - pad.r}" y2="${height - pad.b}" />
      <polygon points="${area}" />
      <polyline points="${line}" />
      ${coords.map((item) => `<circle cx="${item.x}" cy="${item.y}" r="3.5"><title>${escapeHtml(item.item.label)}: ${item.item.count}</title></circle>`).join("")}
      ${labels.map((item) => `<text x="${item.x}" y="${height - 10}" text-anchor="middle">${escapeHtml(item.item.label)}</text>`).join("")}
      <text x="4" y="${pad.t + 8}">${max}</text>
    </svg>
  </figure>`;
}

function deskPieChart(slices, title, empty) {
  if (!slices.length) return `<figure class="desk-chart"><figcaption>${escapeHtml(title)}</figcaption><p class="muted">${escapeHtml(empty)}</p></figure>`;
  const colors = ["#b71939", "#00517d", "#f6ac00", "#4c2a6a", "#8e122c", "#2f1844"];
  const total = slices.reduce((sum, item) => sum + item.value, 0);
  let angle = -Math.PI / 2;
  const paths = slices.map((item, index) => {
    const sweep = total ? (item.value / total) * Math.PI * 2 : 0;
    const start = angle;
    angle += sweep;
    const color = colors[index % colors.length];
    if (slices.length === 1) return `<circle cx="80" cy="80" r="62" fill="${color}"><title>${escapeHtml(item.label)}: ${item.value}</title></circle>`;
    const x1 = 80 + 62 * Math.cos(start);
    const y1 = 80 + 62 * Math.sin(start);
    const x2 = 80 + 62 * Math.cos(angle);
    const y2 = 80 + 62 * Math.sin(angle);
    const large = sweep > Math.PI ? 1 : 0;
    return `<path d="M 80 80 L ${x1} ${y1} A 62 62 0 ${large} 1 ${x2} ${y2} Z" fill="${color}"><title>${escapeHtml(item.label)}: ${item.value}</title></path>`;
  });
  return `<figure class="desk-chart">
    <figcaption>${escapeHtml(title)}</figcaption>
    <div class="desk-pie">
      <svg viewBox="0 0 160 160" role="img" aria-label="${escapeHtml(title)}">${paths.join("")}</svg>
      <ul>${slices.map((item, index) => `<li><i style="background:${colors[index % colors.length]}"></i>${escapeHtml(item.label)} <b>${item.value}</b></li>`).join("")}</ul>
    </div>
  </figure>`;
}

function deskBarChart(rows, title, empty) {
  const visible = rows.filter((item) => item.value > 0);
  if (!visible.length) return `<figure class="desk-chart"><figcaption>${escapeHtml(title)}</figcaption><p class="muted">${escapeHtml(empty)}</p></figure>`;
  const max = Math.max(...visible.map((item) => item.value));
  return `<figure class="desk-chart">
    <figcaption>${escapeHtml(title)}</figcaption>
    <div class="desk-bars" role="img" aria-label="${escapeHtml(title)}">
      ${visible.map((item) => `<div class="desk-bar"><span>${escapeHtml(item.label)}</span><span><b style="width:${Math.max(8, (item.value / max) * 100)}%"></b></span><strong>${item.value}</strong></div>`).join("")}
    </div>
  </figure>`;
}

function deskKpi(href, label, value, hint, alert) {
  return `<a class="desk-kpi${alert ? " is-alert" : ""}" href="${href}">
    <span>${escapeHtml(label)}</span>
    <strong>${escapeHtml(String(value))}</strong>
    <small>${escapeHtml(hint)}</small>
  </a>`;
}

function deskViewHtml(model, lang) {
  const t = deskCopy(lang);
  const accessHref = typeof withLang === "function" ? withLang("admin.html?tab=access", lang) : "admin.html?tab=access";
  const newsHref = typeof withLang === "function" ? withLang("admin.html", lang) : "admin.html";
  const facultyHref = typeof withLang === "function" ? withLang("admin.html?tab=faculty", lang) : "admin.html?tab=faculty";
  const alumniHref = typeof withLang === "function" ? withLang("admin.html?tab=alumni", lang) : "admin.html?tab=alumni";
  const roleNames = {
    pending: t.rolePending,
    admin: t.roleAdmin,
    super_admin: t.roleSuper,
    rejected: t.roleRejected,
    published: t.published,
    draft: t.drafts
  };
  const barNames = {
    published: t.published,
    drafts: t.drafts,
    created: t.created,
    updated: t.updated,
    deleted: t.deleted,
    approvals: t.approvals,
    rejections: t.rejections
  };
  const accountCards = model.superAdmin
    ? `${deskKpi(accessHref, t.registered, model.profileError ? "—" : model.registered, t.registeredHint, false)}
      ${deskKpi(accessHref, t.pending, model.profileError ? "—" : model.pendingNow, t.pendingHint, !model.profileError && model.pendingNow > 0)}
      ${deskKpi(accessHref, t.approved, model.profileError ? "—" : model.approved, t.approvedHint, false)}`
    : "";
  let alert = "";
  if (!model.superAdmin) {
    alert = `<p class="desk-alert is-locked">${t.alertLocked}</p>`;
  } else if (model.profileError) {
    alert = `<p class="desk-alert is-locked" role="alert">${t.alertError}</p>`;
  } else if (model.pendingNow > 0) {
    alert = `<a class="desk-alert" href="${accessHref}">
      <strong>${t.alertTitle}</strong>
      <span>${model.pendingNow} · ${t.alertBody}</span>
      <em>${t.openQueue}</em>
    </a>`;
  } else {
    alert = `<p class="desk-alert is-clear">${t.alertClear}</p>`;
  }
  const pie = model.pie.map((item) => ({ label: roleNames[item.key] || item.key, value: item.value }));
  const bar = model.bar.map((item) => ({ label: barNames[item.key] || item.key, value: item.value }));
  return `${alert}
    <div class="desk-kpis">
      ${accountCards}
      ${deskKpi(newsHref, t.news, model.news, t.newsHint, false)}
      ${deskKpi(facultyHref, t.faculty, model.faculty, t.facultyHint, false)}
      ${deskKpi(alumniHref, t.alumni, model.alumni, t.alumniHint, false)}
    </div>
    <div class="desk-charts">
      ${deskLineChart(model.line, model.superAdmin ? t.lineTitle : t.lineStaffTitle)}
      ${deskPieChart(pie, model.superAdmin ? t.pieTitle : t.pieStaffTitle, t.emptyChart)}
      ${deskBarChart(bar, t.barTitle, t.emptyChart)}
    </div>`;
}

async function renderAdminDesk() {
  const root = document.getElementById("admin-desk-root");
  if (!root) return;
  const lang = typeof getLang === "function" ? getLang() : "en";
  const t = deskCopy(lang);
  try {
    if (typeof canEditContent !== "function" || !canEditContent()) {
      root.innerHTML = `<p class="desk-alert is-locked" role="alert">${t.denied}</p>`;
      return;
    }
    const range = deskRangeFromSearch(location.search);
    const superAdmin = typeof isSuperAdmin === "function" && isSuperAdmin();
    let profiles = [];
    let profileError = false;
    if (superAdmin && typeof listAdminProfiles === "function") {
      const result = await listAdminProfiles();
      profiles = result.records || [];
      profileError = !!result.error;
    }
    let faculty = [];
    if (typeof listFacultyRecords === "function") {
      const facultyResult = await listFacultyRecords();
      faculty = (facultyResult && facultyResult.records) || [];
    }
    const model = buildDeskModel({
      profiles,
      profileError,
      superAdmin,
      range,
      news: typeof loadNewsRecords === "function" ? loadNewsRecords() : [],
      faculty,
      alumni: typeof loadAlumniRecords === "function" ? loadAlumniRecords() : [],
      activity: typeof loadAlumniActivity === "function" ? loadAlumniActivity() : []
    });
    root.innerHTML = deskViewHtml(model, lang);
  } catch (error) {
    root.innerHTML = `<p class="desk-alert is-locked" role="alert">${t.drawError}</p>`;
  }
}
