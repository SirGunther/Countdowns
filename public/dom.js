/* ---------- DOM refs ---------- */
const columns = document.getElementById("columns");
const searchInput = document.getElementById("search-input");

/* Pane refs */
const notePane = document.getElementById("note-pane");
const notePaneTitle = document.getElementById("note-pane-title");
const noteClose = document.getElementById("note-close");

const paneForm = document.getElementById("pane-event-form");
const paneName = document.getElementById("pane-name");
const paneDate = document.getElementById("pane-date");
const paneCadence = document.getElementById("pane-cadence");
const paneType = document.getElementById("pane-type");

const noteList = document.getElementById("note-list");
const noteForm = document.getElementById("note-form");
const noteText = document.getElementById("note-text");

const paneMenuBtn = document.getElementById("pane-menu-btn");
const paneMenu = document.getElementById("pane-menu");
// const paneArchive = document.getElementById("pane-archive");
const paneDelete = document.getElementById("pane-delete");

const showUpcomingBtn = document.getElementById("show-upcoming-btn");
const showCategoriesBtn = document.getElementById("show-categories-btn");
const showScheduledBtn = document.getElementById("show-scheduled-btn");
const showTodayBtn = document.getElementById("show-today-btn");
const showOverdueBtn = document.getElementById("show-overdue-btn");
const showArchivedBtn = document.getElementById("show-archived-btn");
const multiSelectBtn = document.getElementById("multi-select-btn");
const toastStack = document.getElementById("toast-stack");
const batchActionBar = document.getElementById("batch-action-bar");
const batchSelectedCount = document.getElementById("batch-selected-count");
const batchScopeLabel = document.getElementById("batch-scope-label");
const batchAllVisibleBtn = document.getElementById("batch-all-visible-btn");
const batchRescheduleBtn = document.getElementById("batch-reschedule-btn");
const batchRetagBtn = document.getElementById("batch-retag-btn");
const batchArchiveBtn = document.getElementById("batch-archive-btn");
const batchDeleteBtn = document.getElementById("batch-delete-btn");
const batchClearBtn = document.getElementById("batch-clear-btn");
const batchActionModal = document.getElementById("batch-action-modal");
const batchModalTitle = document.getElementById("batch-modal-title");
const batchModalBody = document.getElementById("batch-modal-body");
const batchModalForm = document.getElementById("batch-modal-form");
const batchModalSubmit = document.getElementById("batch-modal-submit");
const batchModalClose = document.getElementById("batch-modal-close");
const batchModalCancel = document.getElementById("batch-modal-cancel");

let visibleEvents = [];

function mergePrototypeEventUpdate(eventId, updates) {
  // Batch actions now use real APIs; keep this helper as a no-op for compatibility.
  void eventId;
  void updates;
}

function markPrototypeEventDeleted(eventId) {
  // Batch actions now use real APIs; keep this helper as a no-op for compatibility.
  void eventId;
}

function setVisibleEvents(events) {
  visibleEvents = events.map((event) => ({ ...event }));
  window.dispatchEvent(
    new CustomEvent("visible-events-updated", {
      detail: { events: visibleEvents },
    }),
  );
}

function getVisibleEvents() {
  return visibleEvents.map((event) => ({ ...event }));
}

function getVisibleEventIds() {
  return visibleEvents.map((event) => event.id);
}

function getTypeOptions() {
  return EVENT_TYPES.map((type) => ({ ...type }));
}

function getTypeNameById(typeId) {
  const record = EVENT_TYPES.find((type) => type.id === typeId);
  return record?.name || "";
}

function applyPrototypeEventState(events) {
  // API-backed mode: return server state directly.
  return events;
}

// ?embed=1 (a WorkLists note showing this page): only the columns, read-only. style.css hides
// everything else under body.embed; these listeners run first and stop every click, key and
// menu from reaching the page's own handlers. Scrolling is not stopped.
// ?embed=1&edit=1: still no header or view controls, but everything else works as in the app
// (side pane, dialogs, toasts, batch mode); body.embed-edit lets style.css show those again.
const EMBED = new URLSearchParams(location.search).get("embed") === "1";
const EMBED_EDIT = EMBED && new URLSearchParams(location.search).get("edit") === "1";
if (EMBED) document.body.classList.add("embed");
if (EMBED_EDIT) document.body.classList.add("embed-edit");
if (EMBED && !EMBED_EDIT) {
  ["click", "dblclick", "mousedown", "pointerdown", "contextmenu", "dragstart", "keydown", "keyup", "submit"].forEach(
    (type) =>
      window.addEventListener(
        type,
        (e) => {
          e.stopImmediatePropagation();
          if (["click", "dblclick", "contextmenu", "dragstart", "submit"].includes(type)) {
            e.preventDefault();
          }
        },
        true,
      ),
  );
}

// ?types=A,B in the address shows only events of those types (by name or id).
const URL_TYPES = (new URLSearchParams(location.search).get("types") || "")
  .split(",")
  .map((type) => type.trim())
  .filter(Boolean);

async function getEventsForDisplay() {
  const events = applyPrototypeEventState(await getEvents());
  if (!URL_TYPES.length) return events;
  return events.filter(
    (e) =>
      URL_TYPES.includes(e.type) ||
      URL_TYPES.includes(e.typeName || getTypeNameById(e.type)),
  );
}

/* --- Cadence (recurring) filter --- */
let cadenceFilter = "all"; // "all" | "recurring" | "one-time"

function applyCadenceFilter(events) {
  if (cadenceFilter === "all") return events;
  if (cadenceFilter === "recurring") return events.filter((e) => !!e.cadence);
  return events.filter((e) => !e.cadence);
}

let EVENT_TYPES = [];

function normalizeTypeList(types) {
  const list = Array.isArray(types) ? types : [];
  const normalized = list
    .map((type) => {
      if (!type) return null;

      if (typeof type === "string") {
        const name = type.trim();
        if (!name) return null;
        return { id: name, name };
      }

      if (typeof type !== "object") return null;

      const id = typeof type.id === "string" ? type.id.trim() : "";
      const name = typeof type.name === "string"
        ? type.name.trim()
        : typeof type.displayName === "string"
          ? type.displayName.trim()
          : "";

      if (!id || !name) return null;
      return { id, name };
    })
    .filter(Boolean);

  const unique = new Map();
  normalized.forEach((type) => {
    if (!unique.has(type.id)) {
      unique.set(type.id, type);
    }
  });

  return [...unique.values()].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: "base" })
  );
}

const loadEventTypes = async () => {
  if (typeof getEventTypes === "function") {
    EVENT_TYPES = normalizeTypeList(await getEventTypes());
    return EVENT_TYPES;
  }

  EVENT_TYPES = normalizeTypeList(await fetch("/api/event-types").then((r) => r.json()));
  return EVENT_TYPES;
};

function setTypeOptions(select, {
  includePlaceholder = false,
  selectedValue = "",
  selectedLabel = "",
  preserveLegacyValue = false,
} = {}) {
  if (!select) return;

  const normalizedSelection = typeof selectedValue === "string"
    ? selectedValue.trim()
    : "";
  const options = EVENT_TYPES.map((type) => ({
    value: type.id,
    label: type.name,
    legacy: false,
  }));

  if (
    preserveLegacyValue &&
    normalizedSelection &&
    !EVENT_TYPES.some((type) => type.id === normalizedSelection)
  ) {
    options.push({
      value: normalizedSelection,
      label: selectedLabel || normalizedSelection,
      legacy: true,
    });
  }

  options.sort((a, b) =>
    a.label.localeCompare(b.label, undefined, { sensitivity: "base" })
  );

  select.innerHTML = "";

  if (includePlaceholder) {
    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.disabled = true;
    placeholder.textContent = "Select a type…";
    select.appendChild(placeholder);
  }

  options.forEach(({ value, label, legacy }) => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = legacy ? `${label} (legacy)` : label;
    if (legacy) {
      option.dataset.legacy = "true";
    }
    select.appendChild(option);
  });

  if (normalizedSelection) {
    select.value = normalizedSelection;
  }

  if (includePlaceholder && !select.value) {
    select.selectedIndex = 0;
  }
}

// Populate all type selects dynamically
function populateTypeOptions({
  paneSelectedType = paneType?.value || "",
  paneSelectedTypeLabel = "",
  modalSelectedType = document.getElementById("modal-type")?.value || "",
} = {}) {
  setTypeOptions(paneType, {
    selectedValue: paneSelectedType,
    selectedLabel: paneSelectedTypeLabel,
    preserveLegacyValue: true,
  });

  const modalType = document.getElementById("modal-type");
  setTypeOptions(modalType, {
    includePlaceholder: true,
    selectedValue: modalSelectedType,
    preserveLegacyValue: false,
  });
}

const renderNote = (note) => {
  const item = document.createElement("div");
  item.className = "note-item";
  item.dataset.rawText = note.text;

  const rendered = typeof renderMarkdownSafe === "function"
    ? renderMarkdownSafe(note.text)
    : formatNoteText(note.text);

  item.innerHTML = `
    <div class="note-content">
      <div class="md-body">${rendered}</div>
      <small>${new Date(note.createdAt).toLocaleString()}</small>
    </div>
    <div class="note-actions">
      <button data-edit-note="${note.noteId}">✏️</button>
      <button data-del-note="${note.noteId}">🗑️</button>
    </div>`;
  noteList.appendChild(item);
};

const escapeHtml = (text) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

const formatNoteText = (text) => {
  const escaped = escapeHtml(text);
  const withLinks = escaped.replace(
    /((https?:\/\/|www\.)[^\s<]+)/gi,
    (rawUrl) => {
      const href = rawUrl.toLowerCase().startsWith("www.")
        ? `https://${rawUrl}`
        : rawUrl;
      return `<a href="${href}" target="_blank" rel="noopener noreferrer">${rawUrl}</a>`;
    },
  );

  return withLinks.replace(/\n/g, "<br>");
};

const render = async (reset = true) => {
  const data = applyCadenceFilter(
    (await getEventsForDisplay()).filter((e) => !e.archived),
  );

  if (reset) {
    columns.innerHTML = "";
  }

  const today = stripTime(new Date());

  renderGroupedColumns(data, (evt) => {
    const eventDate = toLocalDate(evt.date);
    const diffDays = Math.round((eventDate - today) / (1000 * 60 * 60 * 24));

    let daysText;
    if (diffDays < 0) {
      const d = Math.abs(diffDays);
      daysText = d === 1 ? "1 day ago" : `${d} days ago`;
    } else if (diffDays === 0) {
      daysText = "Today";
    } else {
      daysText = `${diffDays} day${diffDays !== 1 ? "s" : ""} left`;
    }

    return createEventCard({ evt, daysText });
  });
};

// ---------- Render Today's Events ----------
const renderToday = async (reset = true, { collectOnly = false } = {}) => {
  const data = applyCadenceFilter(
    (await getEventsForDisplay()).filter((e) => !e.archived),
  );
  const today = stripTime(new Date());

  const todayEvents = data.filter(
    (e) => toLocalDate(e.date).getTime() === today.getTime(),
  );

  if (!collectOnly) {
    if (reset) {
      columns.innerHTML = "";
    }

    renderGroupedColumns(todayEvents, (evt) =>
      createEventCard({
        evt,
        daysText: "Today",
      }),
    );

  }

  return todayEvents;
};

// ---------- Render Overdue Events ----------
const renderOverdue = async (reset = true, { collectOnly = false } = {}) => {
  const data = applyCadenceFilter(
    (await getEventsForDisplay()).filter((e) => !e.archived),
  );
  const today = stripTime(new Date());

  const overdue = data
    .filter((e) => toLocalDate(e.date) < today)
    .sort(sortBySoonest);

  if (!collectOnly) {
    if (reset) {
      columns.innerHTML = "";
    }

    renderGroupedColumns(overdue, (evt) => {
      const eventDate = toLocalDate(evt.date);
      const msDiff = today - eventDate;
      const days = Math.round(msDiff / 864e5);
      const daysText = days === 1 ? "1 day ago" : `${days} days ago`;

      return createEventCard({
        evt,
        daysText,
      });
    });

  }

  return overdue;
};

// ---------- Render Upcoming Events ----------
const renderUpcoming = async (
  reset = true,
  daysAhead = 1,
  includeToday = false,
  { collectOnly = false } = {},
) => {
  if (!collectOnly && reset) {
    columns.innerHTML = "";
  }

  if (!collectOnly && includeToday) {
    await renderToday(false);
  }

  const data = applyCadenceFilter(
    (await getEventsForDisplay()).filter((e) => !e.archived),
  );

  const today = stripTime(new Date());
  const futureCutoff = new Date(today);
  futureCutoff.setDate(today.getDate() + daysAhead);

  const upcoming = data.filter((e) => {
    const d = toLocalDate(e.date);
    return d > today && d <= futureCutoff;
  });

  if (!collectOnly) {
    renderGroupedColumns(upcoming, (evt) => {
      const eventDate = toLocalDate(evt.date);
      const diffDays = Math.round((eventDate - today) / 864e5);
      const daysText = diffDays === 1 ? "Tomorrow" : `${diffDays} days left`;

      return createEventCard({
        evt,
        daysText,
      });
    });

  }

  return upcoming;
};

// ---------- Render Archived Events ----------
const renderArchived = async (reset = true) => {
  const data = applyCadenceFilter(
    (await getEventsForDisplay()).filter((e) => e.archived),
  );

  if (reset) {
    columns.innerHTML = "";
  }

  renderGroupedColumns(data, (evt) =>
    createEventCard({
      evt,
      daysText: "Archived",
      extraClass: "archived",
    }),
  );
};

// ---------- Render Aggregate Events ----------
const renderScheduled = async (daysAhead = 1) => {
  const today = stripTime(new Date()); // for daysText in the final pass

  // 1) collect, no DOM side effects
  const overdue = await renderOverdue(false, { collectOnly: true });
  const todayEvents = await renderToday(false, { collectOnly: true });
  const upcoming = await renderUpcoming(false, daysAhead, false, {
    collectOnly: true,
  });

  // 2) reshape
  const combined = [...overdue, ...todayEvents, ...upcoming];

  // 3) render once (single column per type)
  columns.innerHTML = "";

  renderGroupedColumns(combined, (evt) => {
    const eventDate = toLocalDate(evt.date);
    const diffDays = Math.round((eventDate - today) / 864e5);

    let daysText;
    if (diffDays < 0) {
      const d = Math.abs(diffDays);
      daysText = d === 1 ? "1 day ago" : `${d} days ago`;
    } else if (diffDays === 0) {
      daysText = "Today";
    } else if (diffDays === 1) {
      daysText = "Tomorrow";
    } else {
      daysText = `${diffDays} days left`;
    }

    return createEventCard({ evt, daysText });
  });
};

// ---------- Helpers ----------
// ---------- Render Groupings ----------
const renderGroupedColumns = (events, renderCard) => {
  const groups = {};
  events.forEach((e) => {
    const groupName = e.typeName || getTypeNameById(e.type) || "Unknown";
    groups[groupName] ??= [];
    groups[groupName].push(e);
  });

  Object.entries(groups)
    .sort(([a], [b]) => a.localeCompare(b))
    .forEach(([cat, evts]) => {
      const col = document.createElement("section");
      col.className = "column";
      col.innerHTML = `<h2>${cat}</h2>`;

      evts.forEach((evt) => {
        col.appendChild(renderCard(evt));
      });

      columns.appendChild(col);
    });

  equalizeColumnHeights();
  setVisibleEvents(events);
};

const equalizeColumnHeights = () => {
  const cols = columns.querySelectorAll(".column");
  cols.forEach((c) => (c.style.minHeight = ""));
  let max = 0;
  cols.forEach((c) => {
    max = Math.max(max, c.scrollHeight);
  });
  cols.forEach((c) => (c.style.minHeight = `${max}px`));
};

// ---------- Render Cards ----------
const createEventCard = ({ evt, daysText, extraClass = "" }) => {
  const card = document.createElement("div");

  const today = stripTime(new Date());
  const eventDate = toLocalDate(evt.date);
  const diffDays = Math.round((eventDate - today) / (1000 * 60 * 60 * 24));
  let dateClass = "date-upcoming";
  if (diffDays < 0) dateClass = "date-past";
  else if (diffDays === 0) dateClass = "date-today";

  card.className = `card ${dateClass} ${extraClass}`.trim();
  card.dataset.eventId = evt.id;
  card.dataset.eventName = evt.name;
  card.dataset.eventType = evt.type;
  card.dataset.eventTypeName = evt.typeName || getTypeNameById(evt.type) || "";
  card.dataset.eventCadence = evt.cadence || "";
  card.tabIndex = 0;
  card.setAttribute("role", "button");
  card.setAttribute("aria-label", `${evt.name}, ${daysText}`);
  card.innerHTML = ` 
    <span class="batch-check" aria-hidden="true">✓</span>
    <strong>${evt.name}</strong>
    <div class="card-info-row">
      <span class="card-date centered-weekday" data-iso="${evt.date}">
        <span class="date-left">${formatDisplayDate(evt.date)}</span>
        <span class="date-center">${getWeekday(evt.date)}</span>
      </span>

      <span class="card-days"><em>${daysText}</em></span>
      </div>
    `;

  return card;
};

// ---------- Render Helper ----------
const getWeekday = (isoDate) => {
  return toLocalDate(isoDate).toLocaleDateString(undefined, {
    weekday: "short",
  });
};

const formatDisplayDate = (isoDate) => {
  const [y, m, d] = isoDate.split("-");
  return `${y.slice(2)}-${m}-${d}`;
};

// ---------- Render Search Results ----------
const renderSearchResults = (events) => {
  const filtered = applyCadenceFilter(events);
  columns.innerHTML = "";
  renderGroupedColumns(filtered, (evt) => {
    const today = stripTime(new Date());
    const eventDate = toLocalDate(evt.date);
    const diffDays = Math.round((eventDate - today) / 864e5);
    const daysText =
      diffDays < 0
        ? `${Math.abs(diffDays)} days ago`
        : diffDays === 0
          ? "Today"
          : `${diffDays} days left`;

    return createEventCard({ evt, daysText });
  });
};
