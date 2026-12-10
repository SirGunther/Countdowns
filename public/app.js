// @ts-ignore
/** @type {(id: string, updates: any) => Promise<any>} */
var patchEvent;

// Modal DOM ref (needed early for Escape handler)
const modal = document.getElementById("new-event-modal");

// set default view mode
let currentView = "board";
const batchState = {
  isMode: false,
  scope: "manual",
  selectedIds: new Set(),
};
let currentBatchModalAction = null;

function isAllVisibleScope() {
  return batchState.scope === "all-visible";
}

function getBatchScopedCount() {
  if (isAllVisibleScope()) {
    return getVisibleEventIds().length;
  }
  return batchState.selectedIds.size;
}

function hasBatchScope() {
  return getBatchScopedCount() > 0;
}

function getBatchTargetIds() {
  if (isAllVisibleScope()) {
    return getVisibleEventIds();
  }
  return [...batchState.selectedIds];
}

function clearBatchScope() {
  batchState.scope = "manual";
  batchState.selectedIds.clear();
}

function showToast({ title, message = "", tone = "info", durationMs = 5200 }) {
  if (!toastStack) return;

  const toast = document.createElement("div");
  toast.className = `toast toast-${tone}`;
  toast.innerHTML = `
    <div class="toast-body">
      <p class="toast-title">${escapeHtmlForTemplate(title || "")}</p>
      ${message ? `<p class="toast-message">${escapeHtmlForTemplate(message)}</p>` : ""}
    </div>
    <button type="button" class="toast-close" aria-label="Dismiss notification">✕</button>
  `;

  const removeToast = () => {
    clearTimeout(toast._removeTimer);
    toast.classList.remove("show");
    setTimeout(() => toast.remove(), 160);
  };

  toast.querySelector(".toast-close").addEventListener("click", removeToast);

  toastStack.appendChild(toast);
  requestAnimationFrame(() => {
    toast.classList.add("show");
  });

  toast._removeTimer = setTimeout(removeToast, durationMs);
}

function clearBatchResultBanner() {
  if (!toastStack) return;

  toastStack.querySelectorAll(".toast").forEach((toast) => {
    clearTimeout(toast._removeTimer);
    toast.remove();
  });
}

function showBatchResultBanner({
  summary,
  detail = "",
  skippedNames = [],
  tone = "success",
}) {
  const messageLines = [];
  if (detail) messageLines.push(detail);
  if (skippedNames.length) {
    messageLines.push(`Not rescheduled (no cadence): ${skippedNames.join(", ")}`);
  }

  showToast({
    title: summary,
    message: messageLines.join("\n"),
    tone: tone === "warning" ? "warning" : "success",
    durationMs: skippedNames.length ? 7800 : 5200,
  });
}

function updateCardsForBatchMode() {
  const visibleIds = new Set(getVisibleEventIds());
  const allVisibleActive = isAllVisibleScope();

  columns.querySelectorAll(".card").forEach((card) => {
    const eventId = card.dataset.eventId;
    const manualSelected = batchState.selectedIds.has(eventId);
    const batchTargeted = allVisibleActive
      ? visibleIds.has(eventId)
      : manualSelected;

    card.classList.toggle("batch-targeted", batchTargeted);
    card.classList.toggle("batch-selected", manualSelected);

    if (batchState.isMode) {
      card.setAttribute("role", "checkbox");
      card.setAttribute("aria-checked", batchTargeted ? "true" : "false");
    } else {
      card.setAttribute("role", "button");
      card.removeAttribute("aria-checked");
      card.classList.remove("batch-targeted", "batch-selected");
    }
  });
}

function syncBatchActionBar() {
  if (!batchActionBar || !batchSelectedCount || !batchScopeLabel) return;

  const count = getBatchScopedCount();
  const showBar = batchState.isMode;
  const hasScope = count > 0;
  const hasVisibleItems = getVisibleEventIds().length > 0;
  const isArchiveView = currentView === "archived";

  batchActionBar.classList.toggle("hidden", !showBar);
  batchSelectedCount.textContent = `${count} item${count === 1 ? "" : "s"}`;
  batchScopeLabel.textContent = isAllVisibleScope() ? "All visible" : "Selected";

  if (batchAllVisibleBtn) {
    batchAllVisibleBtn.classList.toggle("active", isAllVisibleScope());
    batchAllVisibleBtn.textContent = isAllVisibleScope()
      ? "Using all visible"
      : "Use all visible";
    batchAllVisibleBtn.setAttribute(
      "aria-pressed",
      isAllVisibleScope() ? "true" : "false",
    );
    batchAllVisibleBtn.disabled = !hasVisibleItems;
  }

  if (batchRescheduleBtn) batchRescheduleBtn.disabled = !hasScope;
  if (batchRetagBtn) batchRetagBtn.disabled = !hasScope;
  if (batchArchiveBtn) {
    batchArchiveBtn.disabled = !hasScope;
    batchArchiveBtn.textContent = isArchiveView ? "Unarchive" : "Archive";
  }
  if (batchDeleteBtn) batchDeleteBtn.disabled = !hasScope;
  if (batchClearBtn) batchClearBtn.disabled = !hasScope;
}

function syncBatchModeUI() {
  document.body.classList.toggle("multi-select-mode", batchState.isMode);
  if (!batchState.isMode) {
    if (multiSelectBtn) {
      multiSelectBtn.setAttribute("aria-pressed", "false");
      multiSelectBtn.setAttribute("title", "Multi-select mode");
      multiSelectBtn.setAttribute("aria-label", "Multi-select mode");
    }
  } else {
    if (multiSelectBtn) {
      multiSelectBtn.setAttribute("aria-pressed", "true");
      multiSelectBtn.setAttribute("title", "Exit multi-select mode");
      multiSelectBtn.setAttribute("aria-label", "Exit multi-select mode");
    }
  }

  updateCardsForBatchMode();
  syncBatchActionBar();
}

function reconcileBatchSelectionWithVisible() {
  if (!batchState.isMode) return 0;

  const visibleIdSet = new Set(getVisibleEventIds());
  let removedCount = 0;

  for (const selectedId of [...batchState.selectedIds]) {
    if (!visibleIdSet.has(selectedId)) {
      batchState.selectedIds.delete(selectedId);
      removedCount += 1;
    }
  }

  if (isAllVisibleScope() && getVisibleEventIds().length === 0) {
    batchState.scope = "manual";
  }

  return removedCount;
}

function enterMultiSelectMode() {
  if (batchState.isMode) return;
  batchState.isMode = true;
  clearBatchResultBanner();
  if (currentEventId) {
    closePane();
  }
  syncBatchModeUI();
}

function exitMultiSelectMode() {
  closeBatchModal();
  batchState.isMode = false;
  clearBatchScope();
  syncBatchModeUI();
}

function clearBatchSelectionOnly() {
  clearBatchScope();
  syncBatchModeUI();
}

function escapeHtmlForTemplate(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

async function refreshListForBatchPrototype() {
  if (isSearchActive) {
    await rerunActiveSearch();
    return;
  }
  await refreshView();
}

function closeBatchModal() {
  if (!batchActionModal) return;
  batchActionModal.classList.add("hidden");
  batchActionModal.setAttribute("aria-hidden", "true");
  currentBatchModalAction = null;
  batchModalBody.innerHTML = "";
  batchModalTitle.textContent = "";
  batchModalSubmit.classList.remove("danger");
  batchModalSubmit.textContent = "Apply";
  batchModalForm.reset();
}

function openBatchModal({
  title,
  bodyHtml,
  submitText = "Apply",
  danger = false,
  onSubmit,
}) {
  if (!batchActionModal) return;

  currentBatchModalAction = onSubmit;
  batchModalTitle.textContent = title;
  batchModalBody.innerHTML = bodyHtml;
  batchModalSubmit.textContent = submitText;
  batchModalSubmit.classList.toggle("danger", danger);

  batchActionModal.classList.remove("hidden");
  batchActionModal.setAttribute("aria-hidden", "false");

  const firstInput = batchModalBody.querySelector(
    "select, input, button, textarea",
  );
  if (firstInput) {
    firstInput.focus();
  } else {
    batchModalSubmit.focus();
  }
}

if (batchModalClose && batchModalCancel && batchActionModal && batchModalForm) {
  batchModalClose.onclick = closeBatchModal;
  batchModalCancel.onclick = closeBatchModal;
  batchActionModal.addEventListener("click", (e) => {
    if (e.target === batchActionModal) {
      closeBatchModal();
    }
  });

  batchModalForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!currentBatchModalAction) return;

    const action = currentBatchModalAction;
    const formData = new FormData(batchModalForm);
    closeBatchModal();
    await action(formData);
  });
}

async function runBatchRescheduleByCadence() {
  const targetIds = getBatchTargetIds();
  if (!targetIds.length) return;

  try {
    const result = await batchRescheduleEventsByCadence(targetIds);
    const updatedCount = result.updatedCount || 0;
    const skippedNames = (result.skipped || []).map((item) => item.name).filter(Boolean);

    clearBatchSelectionOnly();
    await refreshListForBatchPrototype();

    if (!updatedCount) {
      showBatchResultBanner({
        summary: "No items were rescheduled.",
        detail: "Only items with cadence can be rescheduled by cadence.",
        skippedNames,
        tone: "warning",
      });
      return;
    }

    showBatchResultBanner({
      summary: `Rescheduled ${updatedCount} item${updatedCount === 1 ? "" : "s"} by cadence.`,
      detail: skippedNames.length
        ? "Some items were skipped."
        : "Batch reschedule complete.",
      skippedNames,
      tone: skippedNames.length ? "warning" : "success",
    });
  } catch (error) {
    showToast({
      title: "Could not reschedule items",
      message: error?.message || "The batch request failed.",
      tone: "warning",
    });
  }
}

async function runBatchRetag(nextTypeId, nextTypeName) {
  const targetIds = getBatchTargetIds();
  if (!targetIds.length) return;

  try {
    const result = await batchRetagEvents(targetIds, nextTypeId);
    const updatedCount = result.updatedCount || 0;
    const resolvedTypeName = result.typeName || nextTypeName || "category";

    clearBatchSelectionOnly();
    await refreshListForBatchPrototype();

    showBatchResultBanner({
      summary: `Retagged ${updatedCount} item${updatedCount === 1 ? "" : "s"} to ${resolvedTypeName}.`,
      detail: "Batch retag complete.",
      tone: "success",
    });
  } catch (error) {
    showToast({
      title: "Could not retag items",
      message: error?.message || "The batch request failed.",
      tone: "warning",
    });
  }
}

async function runBatchDelete() {
  const targetIds = getBatchTargetIds();
  if (!targetIds.length) return;

  try {
    const result = await batchDeleteEvents(targetIds);
    const deletedIds = new Set(result.deletedIds || []);
    const deletedCount = result.deletedCount || 0;

    if (currentEventId && deletedIds.has(currentEventId)) {
      closePane();
    }

    clearBatchSelectionOnly();
    await refreshListForBatchPrototype();

    showBatchResultBanner({
      summary: `Deleted ${deletedCount} item${deletedCount === 1 ? "" : "s"}.`,
      detail: "Batch delete complete.",
      tone: "success",
    });
  } catch (error) {
    showToast({
      title: "Could not delete items",
      message: error?.message || "The batch request failed.",
      tone: "warning",
    });
  }
}

async function runBatchArchive(archived) {
  const targetIds = getBatchTargetIds();
  if (!targetIds.length) return;

  try {
    const result = await batchArchiveEvents(targetIds, archived);
    const updatedIds = new Set(result.updatedIds || []);
    const updatedCount = result.updatedCount || 0;

    if (currentEventId && updatedIds.has(currentEventId)) {
      closePane();
    }

    clearBatchSelectionOnly();
    await refreshListForBatchPrototype();

    const verb = archived ? "Archived" : "Unarchived";
    showBatchResultBanner({
      summary: `${verb} ${updatedCount} item${updatedCount === 1 ? "" : "s"}.`,
      detail: "Batch archive update complete.",
      tone: "success",
    });
  } catch (error) {
    showToast({
      title: archived ? "Could not archive items" : "Could not unarchive items",
      message: error?.message || "The batch request failed.",
      tone: "warning",
    });
  }
}

function getBatchScopeLabel() {
  return isAllVisibleScope() ? "visible items" : "selected items";
}

function openRescheduleBatchFlow() {
  const count = getBatchScopedCount();
  if (!count) return;

  openBatchModal({
    title: "Reschedule by Cadence",
    submitText: "Apply reschedule",
    bodyHtml: `
      <p>
        Apply cadence-based rescheduling to <strong>${count}</strong> ${getBatchScopeLabel()}.
      </p>
      <p class="batch-modal-help">
        Any item with no cadence will be skipped and listed after completion.
      </p>
    `,
    onSubmit: async () => {
      await runBatchRescheduleByCadence();
    },
  });
}

function openRetagBatchFlow() {
  const count = getBatchScopedCount();
  if (!count) return;

  const types = getTypeOptions()
    .filter((type) => type?.id && type?.name)
    .sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { sensitivity: "base" })
    );

  if (!types.length) {
    showBatchResultBanner({
      summary: "No category tags are available for retagging.",
      detail: "Add event types first, then try batch retag again.",
      tone: "warning",
    });
    return;
  }

  const optionsHtml = types
    .map(
      (type) =>
        `<option value="${escapeHtmlForTemplate(type.id)}">${escapeHtmlForTemplate(type.name)}</option>`,
    )
    .join("");

  openBatchModal({
    title: "Retag Category",
    submitText: "Apply category",
    bodyHtml: `
      <p>Apply one category tag to <strong>${count}</strong> ${getBatchScopeLabel()}.</p>
      <label for="batch-retag-type">
        Category tag
        <select id="batch-retag-type" name="batch-retag-type" required>
          ${optionsHtml}
        </select>
      </label>
    `,
    onSubmit: async (formData) => {
      const nextTypeId = (formData.get("batch-retag-type") || "").toString().trim();
      if (!nextTypeId) return;
      const nextTypeName = types.find((type) => type.id === nextTypeId)?.name || "";
      await runBatchRetag(nextTypeId, nextTypeName);
    },
  });
}

async function openDeleteBatchFlow() {
  const count = getBatchScopedCount();
  if (!count) return;

  const confirm = await showConfirm(
    `Delete ${count} ${getBatchScopeLabel()}?`,
    {
      confirmText: "Delete",
      cancelText: "Cancel",
      danger: true,
    },
  );

  if (!confirm) return;
  await runBatchDelete();
}

/* ---------- session persistence helpers ---------- */
const SESSION_VIEW_KEY = "countdown-view";
const SESSION_EVENT_KEY = "countdown-selected-event";

function saveViewState() {
  sessionStorage.setItem(SESSION_VIEW_KEY, currentView);
}

function saveSelectedEvent() {
  if (currentEventId) {
    sessionStorage.setItem(
      SESSION_EVENT_KEY,
      JSON.stringify({
        id: currentEventId,
        name: notePaneTitle.textContent.replace("Event: ", ""),
      }),
    );
  } else {
    sessionStorage.removeItem(SESSION_EVENT_KEY);
  }
}

function restoreCardSelection() {
  if (batchState.isMode) {
    updateCardsForBatchMode();
    return;
  }

  if (!currentEventId) return;
  const card = columns.querySelector(
    `.card[data-event-id="${currentEventId}"]`,
  );
  if (card) card.classList.add("selected");
}

// set search mode
let isSearchActive = false;
let previousView = null;

// Search State
const normalize = (s) => s.toLowerCase().trim();

if (searchInput) {
  searchInput.addEventListener("input", async (e) => {
    const query = normalize(e.target.value);

    // Exit search if cleared
    if (!query) {
      exitSearchMode();
      return;
    }

    // Enter search (first keystroke only)
    if (!isSearchActive) {
      isSearchActive = true;
      previousView = currentView;

      document
        .querySelectorAll(".view-toggle-btn")
        .forEach((btn) => btn.classList.remove("active"));

      document.body.classList.add("search-active");
    }

    const allEvents = await getEventsForDisplay();

    const matches = allEvents.filter((e) => normalize(e.name).includes(query));

    renderSearchResults(matches);
  });
}

function exitSearchMode() {
  if (!isSearchActive) return;

  isSearchActive = false;
  searchInput.value = "";
  searchInput.blur();

  document.body.classList.remove("search-active");

  currentView = previousView || "board";
  refreshView();

  // restore active button
  const btnMap = {
    board: showCategoriesBtn,
    scheduled: showScheduledBtn,
    today: showTodayBtn,
    upcoming: showUpcomingBtn,
    overdue: showOverdueBtn,
    archived: showArchivedBtn,
  };

  setActiveButton(btnMap[currentView]);
}

document.addEventListener("keydown", (e) => {
  const isCtrlK = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k";

  if (isCtrlK) {
    e.preventDefault();

    if (searchInput) {
      searchInput.focus();
      searchInput.select();
    }
    return;
  }

  if (e.key !== "Escape") return;

  if (batchActionModal && !batchActionModal.classList.contains("hidden")) {
    closeBatchModal();
    return;
  }

  if (settingsModal && !settingsModal.classList.contains("hidden")) {
    closeSettingsModal();
    return;
  }

  if (batchState.isMode) {
    if (hasBatchScope()) {
      clearBatchSelectionOnly();
    } else {
      exitMultiSelectMode();
    }
    return;
  }

  if (!modal.classList.contains("hidden")) {
    closeNewEventModal();
    return;
  }

  if (currentEventId) {
    closePane();
    return;
  }

  if (isSearchActive) {
    exitSearchMode();
    return;
  }
});

async function rerunActiveSearch() {
  if (!isSearchActive || !searchInput?.value) return;

  const query = normalize(searchInput.value);
  const allEvents = await getEventsForDisplay();
  const matches = allEvents.filter((e) => normalize(e.name).includes(query));

  renderSearchResults(matches);
}

// ----- VIEW SWITCHING -----

// Board
showCategoriesBtn.onclick = () => {
  if (isSearchActive) return;
  currentView = "board";
  refreshView();
  setActiveButton(showCategoriesBtn);
};

// Scheduled
showScheduledBtn.onclick = () => {
  if (isSearchActive) return;
  currentView = "scheduled";
  refreshView();
  setActiveButton(showScheduledBtn);
};

// Upcoming
showUpcomingBtn.onclick = () => {
  if (isSearchActive) return;
  currentView = "upcoming";
  refreshView();
  setActiveButton(showUpcomingBtn);
};

// Today
showTodayBtn.onclick = () => {
  if (isSearchActive) return;
  currentView = "today";
  refreshView();
  setActiveButton(showTodayBtn);
};

// Overdue
showOverdueBtn.onclick = () => {
  if (isSearchActive) return;
  currentView = "overdue";
  refreshView();
  setActiveButton(showOverdueBtn);
};

// Archived
showArchivedBtn.onclick = () => {
  if (isSearchActive) return;
  currentView = "archived";
  refreshView();
  setActiveButton(showArchivedBtn);
};

/* --- cadence (recurring) filter toggle --- */
const cadenceFilterGroup = document.querySelector(".cadence-filter-group");

cadenceFilterGroup.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-cadence-filter]");
  if (!btn) return;

  const newFilter = btn.dataset.cadenceFilter;
  const allBtn = cadenceFilterGroup.querySelector('[data-cadence-filter="all"]');

  if (newFilter === cadenceFilter && newFilter !== "all") {
    cadenceFilter = "all";
    cadenceFilterGroup
      .querySelectorAll(".cadence-filter")
      .forEach((b) => b.classList.remove("active"));
    allBtn.classList.add("active");
  } else {
    if (newFilter === cadenceFilter) return;
    cadenceFilter = newFilter;
    cadenceFilterGroup
      .querySelectorAll(".cadence-filter")
      .forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
  }

  if (isSearchActive) {
    rerunActiveSearch();
  } else {
    refreshView();
  }
});

if (multiSelectBtn) {
  multiSelectBtn.onclick = () => {
    clearBatchResultBanner();
    if (batchState.isMode) {
      exitMultiSelectMode();
      return;
    }
    enterMultiSelectMode();
  };
}

if (batchAllVisibleBtn) {
  batchAllVisibleBtn.onclick = () => {
    clearBatchResultBanner();
    if (!batchState.isMode) {
      enterMultiSelectMode();
    }

    if (isAllVisibleScope()) {
      batchState.scope = "manual";
      batchState.selectedIds.clear();
    } else {
      batchState.scope = "all-visible";
      batchState.selectedIds.clear();
    }

    syncBatchModeUI();
  };
}

if (batchRescheduleBtn) {
  batchRescheduleBtn.onclick = () => {
    if (!hasBatchScope()) return;
    openRescheduleBatchFlow();
  };
}

if (batchRetagBtn) {
  batchRetagBtn.onclick = () => {
    if (!hasBatchScope()) return;
    openRetagBatchFlow();
  };
}

if (batchArchiveBtn) {
  batchArchiveBtn.onclick = async () => {
    if (!hasBatchScope()) return;
    const shouldArchive = currentView !== "archived";
    await runBatchArchive(shouldArchive);
  };
}

if (batchDeleteBtn) {
  batchDeleteBtn.onclick = async () => {
    if (!hasBatchScope()) return;
    await openDeleteBatchFlow();
  };
}

if (batchClearBtn) {
  batchClearBtn.onclick = () => {
    if (!batchState.isMode) return;
    clearBatchSelectionOnly();
  };
}

window.addEventListener("visible-events-updated", () => {
  const removedCount = reconcileBatchSelectionWithVisible();
  syncBatchModeUI();

  if (removedCount > 0 && !isAllVisibleScope()) {
    showToast({
      title: "Selection updated",
      message: "Some previously selected items are not in the current list view.",
      tone: "warning",
      durationMs: 4200,
    });
  }
});

/* --- ellipsis menu toggle --- */
paneMenuBtn.onclick = (e) => {
  e.stopPropagation();
  paneMenu.classList.toggle("hidden");
};

function setActiveButton(activeBtn) {
  document
    .querySelectorAll(".view-toggle-btn")
    .forEach((btn) => btn.classList.remove("active"));
  activeBtn.classList.add("active");
}

/* close menu if clicked elsewhere */
document.addEventListener("click", (e) => {
  if (!paneMenu.contains(e.target) && e.target !== paneMenuBtn) {
    paneMenu.classList.add("hidden");
  }
});

paneDelete.onclick = async () => {
  if (!currentEventId) return;
  const ok = await showConfirm("Delete this event and all notes?", {
    confirmText: "Delete",
    danger: true,
  });
  if (!ok) return;

  await deleteEvent(currentEventId);
  const notes = await getNotesByEvent(currentEventId);
  for (const n of notes) {
    await deleteNote(n.noteId);
  }
  closePane();
  refreshView();
};

/* ---------- settings modal: category management ---------- */
const SETTINGS_CATEGORY_MAX_LENGTH = 60;
const RESERVED_CATEGORY_NAME = "Other";

const settingsBtn = document.getElementById("settings-btn");
const settingsModal = document.getElementById("settings-modal");
const settingsClose = document.getElementById("settings-close");
const settingsDone = document.getElementById("settings-done");
const settingsCategoryList = document.getElementById("settings-category-list");
const settingsCategoryForm = document.getElementById("settings-category-form");
const settingsCategoryInput = document.getElementById("settings-category-input");
const settingsCategoryError = document.getElementById("settings-category-error");
const settingsCategoryCount = document.getElementById("settings-category-count");

let editingCategoryId = null;

const normalizeCategoryName = (value) =>
  typeof value === "string" ? value.trim() : "";

const categoryKey = (value) =>
  normalizeCategoryName(value)
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]+/g, "");

const isReservedCategory = (name) =>
  categoryKey(name) === categoryKey(RESERVED_CATEGORY_NAME);

const categoryComparator = (a, b) =>
  a.localeCompare(b, undefined, { sensitivity: "base" });

function clearCategoryError() {
  if (!settingsCategoryError) return;
  settingsCategoryError.textContent = "";
  settingsCategoryError.classList.add("hidden");
}

function showCategoryError(message) {
  if (!settingsCategoryError) return;
  settingsCategoryError.textContent = message;
  settingsCategoryError.classList.remove("hidden");
}

function validateCategoryName(name, { currentName = "" } = {}) {
  if (!name) return "Enter a category name.";

  if (name.length > SETTINGS_CATEGORY_MAX_LENGTH) {
    return `Category names must be ${SETTINGS_CATEGORY_MAX_LENGTH} characters or fewer.`;
  }

  if (isReservedCategory(name)) {
    return `"${RESERVED_CATEGORY_NAME}" is reserved and cannot be edited.`;
  }

  const key = categoryKey(name);
  const currentKey = categoryKey(currentName);
  const existingMatch = getTypeOptions().find(
    (type) => categoryKey(type.name) === key,
  );

  if (existingMatch && key !== currentKey) {
    return "That category already exists.";
  }

  return "";
}

function updateCategoryCount() {
  if (!settingsCategoryCount) return;

  const editableCount = getTypeOptions().filter(
    (type) => !isReservedCategory(type.name),
  ).length;
  const label = editableCount === 1 ? "category" : "categories";
  settingsCategoryCount.textContent = `${editableCount} editable ${label}`;
}

function renderCategoryManager() {
  if (!settingsCategoryList) return;

  settingsCategoryList.innerHTML = "";
  const categories = getTypeOptions().sort((a, b) =>
    categoryComparator(a.name, b.name)
  );

  categories.forEach((category) => {
    const isReserved = isReservedCategory(category.name);
    const li = document.createElement("li");
    li.className = "settings-category-item";
    li.dataset.categoryId = category.id;
    li.dataset.categoryName = category.name;

    if (
      editingCategoryId &&
      editingCategoryId === category.id
    ) {
      const form = document.createElement("form");
      form.className = "settings-category-rename-form";
      form.dataset.currentName = category.name;
      form.dataset.currentId = category.id;

      const input = document.createElement("input");
      input.type = "text";
      input.name = "category-name";
      input.required = true;
      input.maxLength = SETTINGS_CATEGORY_MAX_LENGTH;
      input.value = category.name;
      input.setAttribute("aria-label", `Rename ${category.name}`);

      const saveBtn = document.createElement("button");
      saveBtn.type = "submit";
      saveBtn.className = "settings-btn-primary";
      saveBtn.textContent = "Save";

      const cancelBtn = document.createElement("button");
      cancelBtn.type = "button";
      cancelBtn.className = "settings-btn-secondary";
      cancelBtn.dataset.action = "cancel-rename";
      cancelBtn.textContent = "Cancel";

      form.appendChild(input);
      form.appendChild(saveBtn);
      form.appendChild(cancelBtn);
      li.appendChild(form);
    } else {
      const nameWrap = document.createElement("div");
      nameWrap.className = "settings-category-name-wrap";

      const name = document.createElement("span");
      name.className = "settings-category-name";
      name.textContent = category.name;
      nameWrap.appendChild(name);

      if (isReserved) {
        const badge = document.createElement("span");
        badge.className = "settings-category-badge";
        badge.textContent = "Fixed";
        nameWrap.appendChild(badge);
      }

      li.appendChild(nameWrap);

      const actions = document.createElement("div");
      actions.className = "settings-category-actions";

      const renameBtn = document.createElement("button");
      renameBtn.type = "button";
      renameBtn.className = "settings-btn-secondary";
      renameBtn.dataset.action = "rename";
      renameBtn.textContent = "Rename";
      renameBtn.disabled = isReserved;

      const deleteBtn = document.createElement("button");
      deleteBtn.type = "button";
      deleteBtn.className = "settings-btn-danger";
      deleteBtn.dataset.action = "delete";
      deleteBtn.textContent = "Remove";
      deleteBtn.disabled = isReserved;

      actions.appendChild(renameBtn);
      actions.appendChild(deleteBtn);
      li.appendChild(actions);
    }

    settingsCategoryList.appendChild(li);
  });

if (!categories.length) {
    const empty = document.createElement("li");
    empty.className = "settings-category-empty";
    empty.textContent = "No categories yet. Add one above.";
    settingsCategoryList.appendChild(empty);
  }

  updateCategoryCount();
}

async function refreshCategoryState() {
  const paneSelectedType = paneType?.value || "";
  const paneSelectedTypeLabel =
    paneType?.selectedOptions?.[0]?.textContent
      ?.replace(/\s+\(legacy\)$/i, "")
      .trim() || "";
  const modalSelectedType = modalType?.value || "";

  await loadEventTypes();
  populateTypeOptions({
    paneSelectedType,
    paneSelectedTypeLabel,
    modalSelectedType,
  });
  renderCategoryManager();
}

function closeSettingsModal() {
  if (!settingsModal) return;
  settingsModal.classList.add("hidden");
  settingsModal.setAttribute("aria-hidden", "true");
  editingCategoryId = null;
  clearCategoryError();
}

async function openSettingsModal() {
  if (!settingsModal) return;

  clearCategoryError();
  editingCategoryId = null;
  try {
    await refreshCategoryState();
  } catch (error) {
    showCategoryError(error?.message || "Could not load categories.");
  }
  settingsModal.classList.remove("hidden");
  settingsModal.setAttribute("aria-hidden", "false");
  settingsCategoryInput?.focus();
}

if (settingsBtn) {
  settingsBtn.addEventListener("click", () => {
    openSettingsModal();
  });
}

if (settingsClose) {
  settingsClose.addEventListener("click", closeSettingsModal);
}

if (settingsDone) {
  settingsDone.addEventListener("click", closeSettingsModal);
}

if (settingsModal) {
  settingsModal.addEventListener("click", (e) => {
    if (e.target === settingsModal) {
      closeSettingsModal();
    }
  });
}

if (settingsCategoryForm) {
  settingsCategoryForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    clearCategoryError();

    const name = normalizeCategoryName(settingsCategoryInput?.value || "");
    const validationError = validateCategoryName(name);
    if (validationError) {
      showCategoryError(validationError);
      return;
    }

    try {
      await createEventType(name);
      settingsCategoryForm.reset();
      await refreshCategoryState();
      showToast({
        title: `Category "${name}" added.`,
        message: "It is now available for future countdown category selection.",
        tone: "success",
      });
    } catch (error) {
      showCategoryError(error?.message || "Could not add category.");
    }
  });
}

if (settingsCategoryList) {
  settingsCategoryList.addEventListener("click", async (e) => {
    const row = e.target.closest(".settings-category-item");
    if (!row) return;

    const categoryId = row.dataset.categoryId;
    const categoryName = row.dataset.categoryName;
    const action = e.target.dataset.action;
    if (!categoryId || !categoryName || !action) return;

    if (action === "cancel-rename") {
      editingCategoryId = null;
      clearCategoryError();
      renderCategoryManager();
      return;
    }

    if (action === "rename") {
      editingCategoryId = categoryId;
      clearCategoryError();
      renderCategoryManager();
      const renameInput = settingsCategoryList.querySelector(
        ".settings-category-rename-form input",
      );
      renameInput?.focus();
      renameInput?.select();
      return;
    }

    if (action === "delete") {
      if (isReservedCategory(categoryName)) {
        showCategoryError(`"${RESERVED_CATEGORY_NAME}" cannot be removed.`);
        return;
      }

      const ok = await showConfirm(`Remove category "${categoryName}"?`, {
        confirmText: "Remove",
        cancelText: "Cancel",
        danger: true,
      });
      if (!ok) return;

      try {
        await deleteEventType(categoryId);
        editingCategoryId = null;
        await refreshCategoryState();
        showToast({
          title: `Category "${categoryName}" removed.`,
          message:
            "It no longer appears in future category selection. Existing countdown values are unchanged.",
          tone: "success",
        });
      } catch (error) {
        showCategoryError(error?.message || "Could not remove category.");
      }
    }
  });

  settingsCategoryList.addEventListener("submit", async (e) => {
    const form = e.target.closest(".settings-category-rename-form");
    if (!form) return;

    e.preventDefault();
    clearCategoryError();

    const currentName = normalizeCategoryName(form.dataset.currentName);
    const currentId = normalizeCategoryName(form.dataset.currentId);
    const nextName = normalizeCategoryName(form.elements["category-name"]?.value || "");
    const validationError = validateCategoryName(nextName, {
      currentName,
    });
    if (validationError) {
      showCategoryError(validationError);
      return;
    }

    try {
      await renameEventType(currentId, nextName);
      editingCategoryId = null;
      await refreshCategoryState();
      showToast({
        title: `Category renamed to "${nextName}".`,
        message:
          "The updated name is now available for future category selection. Existing countdown values are unchanged.",
        tone: "success",
      });
    } catch (error) {
      showCategoryError(error?.message || "Could not rename category.");
    }
  });
}


/* ---------- new-event modal logic ---------- */
const modalForm = document.getElementById("modal-event-form");
const modalName = document.getElementById("modal-name");
const modalDate = document.getElementById("modal-date");
const modalType = document.getElementById("modal-type");
const modalClose = document.getElementById("modal-close");
const modalCancel = document.getElementById("modal-cancel");
const addEventBtn = document.getElementById("add-event-btn");

function openNewEventModal() {
  modalForm.reset();
  modalType.selectedIndex = 0;
  modal.classList.remove("hidden");
  modalName.focus();
}

function closeNewEventModal() {
  modal.classList.add("hidden");
}

addEventBtn.onclick = openNewEventModal;
modalClose.onclick = closeNewEventModal;
modalCancel.onclick = closeNewEventModal;

modal.addEventListener("click", (e) => {
  if (e.target === modal) closeNewEventModal();
});

const modalCadence = document.getElementById("modal-cadence");

modalType.addEventListener("change", () => {
  const selectedTypeName = getTypeNameById(modalType.value).toLowerCase();
  if (selectedTypeName.includes("birthday")) {
    modalCadence.value = "yearly";
  }
});

modalForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const payload = {
    name: modalName.value.trim(),
    date: modalDate.value,
    type: modalType.value,
    cadence: modalCadence.value || null,
  };
  if (!payload.name || !payload.date || !payload.type) return;
  const created = await createEvent(payload);
  closeNewEventModal();
  await refreshView();
  if (created?.id) {
    openPane(created.id, created.name);
  }
});

/* ---------- context pane logic ---------- */
let currentEventId = null;
let baseEventDate = null;

function syncColumnsPadding() {
  const paneWidth = notePane.getBoundingClientRect().width;
  if (notePane.classList.contains("open") && paneWidth > 0) {
    columns.style.marginRight = `calc(${paneWidth}px - 2rem)`;
  } else {
    columns.style.marginRight = "";
  }
}

notePane.addEventListener("transitionend", (e) => {
  if (e.propertyName === "width") {
    syncColumnsPadding();
  }
});

function scrollCardIntoView(eventId) {
  const card = columns.querySelector(`.card[data-event-id="${eventId}"]`);
  if (card) {
    card.scrollIntoView({ inline: "nearest", block: "nearest" });
  }
}

const openPane = async (eventId, eventName) => {
  currentEventId = eventId;
  applyStoredPaneTotalWidth();
  notePane.classList.add("open");
  notePaneTitle.textContent = `Event: ${eventName}`;

  saveSelectedEvent();
  syncColumnsPadding();
  requestAnimationFrame(() => scrollCardIntoView(eventId));

  /* load event fields */
  const evt = (await getEventsForDisplay()).find((e) => e.id === eventId);
  if (!evt) {
    closePane();
    return;
  }
  paneName.value = evt.name;
  paneDate.value = evt.date;
  paneCadence.value = evt.cadence || "";
  populateTypeOptions({
    paneSelectedType: evt.type,
    paneSelectedTypeLabel: evt.typeName,
  });
  paneType.value = evt.type;
  paneArchive.textContent = evt.archived ? "Unarchive" : "Archive";
  baseEventDate = evt.date;

  loadNotes();
};

const closePane = () => {
  notePane.classList.remove("open");
  notePane.style.width = "";
  currentEventId = null;
  noteList.innerHTML = "";
  noteForm.reset();
  baseEventDate = null;
  saveSelectedEvent();
  syncColumnsPadding();

  document
    .querySelectorAll(".card.selected")
    .forEach((c) => c.classList.remove("selected"));
};

noteClose.onclick = closePane;

/* save event from pane */
paneForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!currentEventId) return;

  await patchEvent(currentEventId, {
    name: paneName.value,
    date: paneDate.value,
    cadence: paneCadence.value || null,
    type: paneType.value,
  });

  notePaneTitle.textContent = `Event: ${paneName.value}`;

  if (isSearchActive) {
    await rerunActiveSearch();
  } else {
    refreshView();
  }
});

function toggleManualCardSelection(eventId) {
  if (batchState.scope === "all-visible") {
    batchState.scope = "manual";
  }

  if (batchState.selectedIds.has(eventId)) {
    batchState.selectedIds.delete(eventId);
  } else {
    batchState.selectedIds.add(eventId);
  }

  clearBatchResultBanner();
  syncBatchModeUI();
}

function handleCardActivation(card) {
  const eventId = card.dataset.eventId;
  const eventName = card.dataset.eventName;

  if (batchState.isMode) {
    toggleManualCardSelection(eventId);
    return;
  }

  // If clicking the same event that's already open -> close it
  if (eventId === currentEventId) {
    closePane();
    return;
  }

  document
    .querySelectorAll(".card.selected")
    .forEach((c) => c.classList.remove("selected"));

  card.classList.add("selected");
  openPane(eventId, eventName);
}

/* column click opens pane (or toggles selection in batch mode) */
columns.addEventListener("click", (e) => {
  const card = e.target.closest(".card");
  if (!card) return;
  handleCardActivation(card);
});

columns.addEventListener("keydown", (e) => {
  if (e.key !== "Enter" && e.key !== " ") return;
  const card = e.target.closest(".card");
  if (!card) return;
  e.preventDefault();
  handleCardActivation(card);
});

document.addEventListener("click", (e) => {
  if (e.target.closest(".dialog-overlay, .modal-overlay")) return;

  const isClickOutsidePane = !notePane.contains(e.target);
  const isNotCard = !e.target.closest(".card");

  if (currentEventId && isClickOutsidePane && isNotCard) {
    closePane();
  }
});

/* ---------- note-form markdown editor (3-tab: Visual / Markdown / Preview) ---------- */
const mdEditor = document.getElementById("note-md-editor");
const mdToolbar = document.getElementById("note-md-toolbar");
const mdPreview = document.getElementById("note-md-preview");
const mdVisualEditor = document.getElementById("note-visual-editor");
const mdTabBar = mdEditor.querySelector(".md-tab-bar");
const mdTabs = mdEditor.querySelectorAll(".md-tab");
let _noteEditorMode = "markdown";
let _noteEditorExpanded = false;

(() => {
  _populateToolbar(mdToolbar, noteText, mdVisualEditor);
})();

function _expandNoteEditor() {
  if (_noteEditorExpanded) return;
  _noteEditorExpanded = true;
  mdEditor.classList.remove("md-editor-collapsed");
  mdTabBar.classList.remove("hidden");
  if (_noteEditorMode !== "preview") {
    mdToolbar.classList.remove("hidden");
  }
}

function _collapseNoteEditor() {
  if (!_noteEditorExpanded) return;
  _noteEditorExpanded = false;
  mdEditor.classList.add("md-editor-collapsed");
  mdTabBar.classList.add("hidden");
  mdToolbar.classList.add("hidden");
}

function _checkNoteEditorExpand() {
  const hasContent = _noteEditorMode === "visual"
    ? mdVisualEditor.textContent.trim().length > 0
    : noteText.value.trim().length > 0;

  if (hasContent) {
    _expandNoteEditor();
  } else {
    _collapseNoteEditor();
  }
}

noteText.addEventListener("input", _checkNoteEditorExpand);
mdVisualEditor.addEventListener("input", _checkNoteEditorExpand);

function _switchNoteEditorTo(mode) {
  const prev = _noteEditorMode;
  _noteEditorMode = mode;
  mdTabs.forEach((t) => t.classList.remove("active"));
  mdEditor.querySelector(`[data-md-mode="${mode}"]`).classList.add("active");

  if (prev === "visual" && mode !== "visual") {
    noteText.value = htmlToMarkdown(mdVisualEditor.innerHTML);
  }
  if (prev === "markdown" && mode === "visual") {
    mdVisualEditor.innerHTML = renderMarkdownForVisual(noteText.value);
  }

  mdToolbar.classList.toggle("hidden", mode === "preview");
  noteText.classList.toggle("hidden", mode !== "markdown");
  mdVisualEditor.classList.toggle("hidden", mode !== "visual");
  mdPreview.classList.toggle("hidden", mode !== "preview");

  if (mode === "preview") {
    const md = prev === "visual"
      ? htmlToMarkdown(mdVisualEditor.innerHTML)
      : noteText.value;
    mdPreview.innerHTML = md.trim()
      ? renderMarkdownSafe(md)
      : '<p style="opacity:.5">Nothing to preview</p>';
  }
  if (mode === "markdown") noteText.focus();
  if (mode === "visual") mdVisualEditor.focus();
}

mdEditor.addEventListener("click", (e) => {
  const tab = e.target.closest("[data-md-mode]");
  if (!tab) return;
  _switchNoteEditorTo(tab.dataset.mdMode);
});

function _getEditorMarkdown() {
  if (_noteEditorMode === "visual") {
    return htmlToMarkdown(mdVisualEditor.innerHTML);
  }
  return noteText.value;
}

function resetNoteEditor() {
  noteForm.reset();
  noteText.value = "";
  mdVisualEditor.innerHTML = "";
  _noteEditorMode = "markdown";
  mdTabs.forEach((t) => t.classList.remove("active"));
  mdEditor.querySelector('[data-md-mode="markdown"]').classList.add("active");
  noteText.classList.remove("hidden");
  mdVisualEditor.classList.add("hidden");
  mdPreview.classList.add("hidden");
  _collapseNoteEditor();
}

/* ---------- notes logic ---------- */
const loadNotes = async () => {
  if (!currentEventId) return;
  const notes = await getNotesByEvent(currentEventId);
  noteList.innerHTML = "";
  notes.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  notes.forEach(renderNote);
};

noteForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const md = _getEditorMarkdown().trim();
  if (!md) return;
  await createNote(currentEventId, md);
  resetNoteEditor();
  loadNotes();
});

noteText.addEventListener("keydown", (e) => {
  if (e.key !== "Enter" || !e.ctrlKey) return;
  e.preventDefault();
  noteForm.requestSubmit();
});

noteList.addEventListener("click", async (e) => {
  if (e.target.closest("a")) return;

  const delId = e.target.dataset.delNote;
  const editId = e.target.dataset.editNote;
  const saveId = e.target.dataset.saveNote;

  if (delId) {
    const ok = await showConfirm("Delete this note?", {
      confirmText: "Delete",
      danger: true,
    });
    if (ok) {
      await deleteNote(delId);
      loadNotes();
    }
    return;
  }
  if (editId) {
    const wrap = e.target.closest(".note-item");
    const contentDiv = wrap.querySelector(".note-content");
    const mdBody = contentDiv.querySelector(".md-body");

    const existingText = wrap.dataset.rawText;

    const editorHtml = `
      <div class="md-editor md-inline-editor">
        <div class="md-tab-bar">
          <button type="button" class="md-tab" data-md-mode="visual">Visual</button>
          <button type="button" class="md-tab active" data-md-mode="markdown">Markdown</button>
          <button type="button" class="md-tab" data-md-mode="preview">Preview</button>
        </div>
        <div class="md-toolbar md-inline-toolbar"></div>
        <div class="md-visual-editor md-body hidden" contenteditable="true"></div>
        <textarea class="md-inline-textarea">${_escapeTextareaContent(existingText || "")}</textarea>
        <div class="md-preview md-body hidden"></div>
      </div>`;

    mdBody.innerHTML = editorHtml;

    const inlineEditor = mdBody.querySelector(".md-editor");
    const inlineTa = inlineEditor.querySelector("textarea");
    const inlineVisual = inlineEditor.querySelector(".md-visual-editor");
    const inlineToolbar = inlineEditor.querySelector(".md-toolbar");
    const inlinePreview = inlineEditor.querySelector(".md-preview");
    const inlineTabs = inlineEditor.querySelectorAll(".md-tab");

    let inlineMode = "markdown";
    _populateToolbar(inlineToolbar, inlineTa, inlineVisual);

    inlineEditor.addEventListener("click", (ev) => {
      const tab = ev.target.closest("[data-md-mode]");
      if (!tab) return;
      const mode = tab.dataset.mdMode;
      const prev = inlineMode;
      inlineMode = mode;
      inlineTabs.forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");

      if (prev === "visual" && mode !== "visual") {
        inlineTa.value = htmlToMarkdown(inlineVisual.innerHTML);
      }
      if (prev === "markdown" && mode === "visual") {
        inlineVisual.innerHTML = renderMarkdownForVisual(inlineTa.value);
      }

      inlineToolbar.classList.toggle("hidden", mode === "preview");
      inlineTa.classList.toggle("hidden", mode !== "markdown");
      inlineVisual.classList.toggle("hidden", mode !== "visual");
      inlinePreview.classList.toggle("hidden", mode !== "preview");

      if (mode === "preview") {
        const md = prev === "visual"
          ? htmlToMarkdown(inlineVisual.innerHTML)
          : inlineTa.value;
        inlinePreview.innerHTML = md.trim()
          ? renderMarkdownSafe(md)
          : '<p style="opacity:.5">Nothing to preview</p>';
      }
      if (mode === "markdown") inlineTa.focus();
      if (mode === "visual") inlineVisual.focus();
    });

    wrap._inlineGetMarkdown = () => {
      if (inlineMode === "visual") return htmlToMarkdown(inlineVisual.innerHTML);
      return inlineTa.value;
    };

    inlineTa.focus();

    e.target.textContent = "💾";
    e.target.dataset.saveNote = editId;
    delete e.target.dataset.editNote;

    const cancelBtn = document.createElement("button");
    cancelBtn.textContent = "✖";
    cancelBtn.dataset.cancelNote = editId;
    e.target.after(cancelBtn);
    return;
  }

  const cancelId = e.target.dataset.cancelNote;
  if (cancelId) {
    loadNotes();
    return;
  }
  if (saveId) {
    const wrap = e.target.closest(".note-item");
    const newText = wrap._inlineGetMarkdown
      ? wrap._inlineGetMarkdown().trim()
      : (wrap.querySelector("textarea")?.value || "").trim();
    if (newText) {
      await updateNote(saveId, newText);
    }
    loadNotes();
  }
});

noteList.addEventListener("keydown", (e) => {
  const isSubmitShortcut = e.key === "Enter" && (e.ctrlKey || e.metaKey);
  if (!isSubmitShortcut) return;

  const textarea = e.target.closest(".note-item textarea");
  if (!textarea) return;

  const wrap = textarea.closest(".note-item");
  const saveBtn = wrap?.querySelector("[data-save-note]");
  if (!saveBtn) return;

  e.preventDefault();
  saveBtn.click();
});

function _escapeTextareaContent(text) {
  return text.replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function _populateToolbar(toolbar, textarea, visualEl) {
  const items = [
    { label: "H", title: "Heading", action: "heading" },
    { label: "B", title: "Bold", action: "bold" },
    { label: "I", title: "Italic", action: "italic" },
    { label: "🔗", title: "Link", action: "link" },
    { sep: true },
    { label: "•", title: "Bullet list", action: "ul" },
    { label: "1.", title: "Numbered list", action: "ol" },
    { label: ">", title: "Quote", action: "quote" },
    { sep: true },
    { label: "`", title: "Inline code", action: "code" },
    { label: "```", title: "Code block", action: "codeblock" },
    { label: "⊞", title: "Table", action: "table" },
  ];
  items.forEach((item) => {
    if (item.sep) {
      const sep = document.createElement("span");
      sep.className = "md-toolbar-sep";
      toolbar.appendChild(sep);
      return;
    }
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "md-toolbar-btn";
    btn.textContent = item.label;
    btn.title = item.title;
    btn.addEventListener("click", (ev) => {
      ev.preventDefault();
      const isVisualActive = visualEl && !visualEl.classList.contains("hidden");
      if (isVisualActive) {
        visualFormatAction(item.action, visualEl);
      } else {
        _insertSyntax(textarea, item.action);
        textarea.focus();
      }
    });
    toolbar.appendChild(btn);
  });
}

async function refreshView() {
  if (isSearchActive) return;
  saveViewState();
  switch (currentView) {
    case "upcoming":
      await renderUpcoming(1);
      break;
    case "today":
      await renderToday();
      break;
    case "overdue":
      await renderOverdue();
      break;
    case "archived":
      await renderArchived();
      break;
    case "scheduled":
      await renderScheduled();
      break;
    default:
      await render();
      break;
  }
  restoreCardSelection();
}

// --- Date Adjustment Buttons (anchored to original date) ---
const dateActionContainer = document.getElementById("pane-date-actions");

if (dateActionContainer) {
  dateActionContainer.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-shift]");
    if (!btn) return;

    const shiftType = btn.dataset.shift;

    let newDate;
    if (shiftType === "today") {
      newDate = stripTime(new Date());
    } else {
      if (!baseEventDate) return;
      newDate = toLocalDate(baseEventDate);
      switch (shiftType) {
        case "week":
          newDate.setDate(newDate.getDate() + 7);
          break;
        case "2week":
          newDate.setDate(newDate.getDate() + 14);
          break;
        case "month":
          newDate.setMonth(newDate.getMonth() + 1);
          break;
        case "quarter":
          newDate.setMonth(newDate.getMonth() + 3);
          break;
        case "year":
          newDate.setFullYear(newDate.getFullYear() + 1);
          break;
      }
    }

    const newDateStr = newDate.toISOString().slice(0, 10);

    // Only preview change — no persistence yet
    paneDate.value = newDateStr;

    // Optional subtle feedback
    paneDate.classList.add("date-updated");
    setTimeout(() => paneDate.classList.remove("date-updated"), 600);
  });
}

/* ---------- pane resize logic ---------- */
const paneResizeHandle = document.getElementById("pane-resize-handle");
const paneEdgeHandle = document.getElementById("pane-edge-handle");
const paneDetails = document.getElementById("pane-details");
const paneNotes = document.getElementById("pane-notes");

const PANE_DETAILS_WIDTH_KEY = "pane-details-width";
const PANE_WIDTH_KEY = "pane-width";

function applyStoredPaneWidth() {
  const stored = localStorage.getItem(PANE_DETAILS_WIDTH_KEY);
  if (stored) {
    paneDetails.style.width = stored + "px";
  } else {
    paneDetails.style.width = "340px";
  }
}

function applyStoredPaneTotalWidth() {
  const stored = localStorage.getItem(PANE_WIDTH_KEY);
  if (stored) {
    notePane.style.width = stored + "px";
  }
}

applyStoredPaneWidth();

// Internal split resize (details vs notes)
(() => {
  let isDragging = false;
  let startX = 0;
  let startWidth = 0;

  paneResizeHandle.addEventListener("mousedown", (e) => {
    e.preventDefault();
    isDragging = true;
    startX = e.clientX;
    startWidth = paneDetails.getBoundingClientRect().width;
    paneResizeHandle.classList.add("dragging");
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
  });

  document.addEventListener("mousemove", (e) => {
    if (!isDragging) return;
    const dx = e.clientX - startX;
    const newWidth = Math.max(200, Math.min(startWidth + dx, notePane.clientWidth - 220));
    paneDetails.style.width = newWidth + "px";
  });

  document.addEventListener("mouseup", () => {
    if (!isDragging) return;
    isDragging = false;
    paneResizeHandle.classList.remove("dragging");
    document.body.style.cursor = "";
    document.body.style.userSelect = "";
    localStorage.setItem(PANE_DETAILS_WIDTH_KEY, paneDetails.getBoundingClientRect().width);
  });
})();

// Whole-pane edge resize (drag left edge to widen/narrow)
(() => {
  let isDragging = false;
  let startX = 0;
  let startWidth = 0;

  paneEdgeHandle.addEventListener("mousedown", (e) => {
    e.preventDefault();
    isDragging = true;
    startX = e.clientX;
    startWidth = notePane.getBoundingClientRect().width;
    paneEdgeHandle.classList.add("dragging");
    notePane.style.transition = "none";
    columns.style.transition = "none";
    document.body.style.cursor = "ew-resize";
    document.body.style.userSelect = "none";
  });

  document.addEventListener("mousemove", (e) => {
    if (!isDragging) return;
    const dx = startX - e.clientX;
    const maxWidth = window.innerWidth * 0.9;
    const newWidth = Math.max(400, Math.min(startWidth + dx, maxWidth));
    notePane.style.width = newWidth + "px";
    syncColumnsPadding();
  });

  document.addEventListener("mouseup", () => {
    if (!isDragging) return;
    isDragging = false;
    paneEdgeHandle.classList.remove("dragging");
    notePane.style.transition = "";
    columns.style.transition = "";
    document.body.style.cursor = "";
    document.body.style.userSelect = "";
    localStorage.setItem(PANE_WIDTH_KEY, notePane.getBoundingClientRect().width);
    syncColumnsPadding();
  });
})();

/* ---------- initial load ---------- */
const initApp = async () => {
  await loadEventTypes();
  populateTypeOptions();

  // ?view= in the address (e.g. a WorkLists note showing this page) wins over the last view.
  const urlView = new URLSearchParams(location.search).get("view");
  const storedView = urlView || sessionStorage.getItem(SESSION_VIEW_KEY);
  if (storedView) currentView = storedView;

  let storedEvent = null;
  const storedRaw = sessionStorage.getItem(SESSION_EVENT_KEY);
  if (storedRaw) {
    try {
      storedEvent = JSON.parse(storedRaw);
      currentEventId = storedEvent.id;
    } catch {
      sessionStorage.removeItem(SESSION_EVENT_KEY);
    }
  }

  await refreshView();

  const btnMap = {
    board: showCategoriesBtn,
    scheduled: showScheduledBtn,
    today: showTodayBtn,
    upcoming: showUpcomingBtn,
    overdue: showOverdueBtn,
    archived: showArchivedBtn,
  };
  setActiveButton(btnMap[currentView] || showCategoriesBtn);
  clearBatchResultBanner();
  syncBatchModeUI();

  if (!EMBED && storedEvent && currentEventId) {
    const card = columns.querySelector(
      `.card[data-event-id="${storedEvent.id}"]`,
    );
    if (card) {
      openPane(storedEvent.id, storedEvent.name);
    } else {
      currentEventId = null;
      sessionStorage.removeItem(SESSION_EVENT_KEY);
    }
  }

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      document.body.classList.remove("loading");
    });
  });

  setInterval(() => {
    if (isSearchActive) return;
    refreshView();
  }, 60_000);
};

initApp();
