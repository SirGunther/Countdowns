// Events

async function parseJsonResponse(response) {
  const text = await response.text();
  const data = text ? JSON.parse(text) : {};
  if (!response.ok) {
    const message = data?.error || data?.message || `Request failed (${response.status})`;
    throw new Error(message);
  }
  return data;
}

window.getEvents = async function () {
  return fetch("/api/events").then((r) => r.json());
};

window.getEventTypes = async function () {
  const res = await fetch("/api/event-types");
  return parseJsonResponse(res);
};

window.createEventType = async function (name) {
  const res = await fetch("/api/event-types", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
  return parseJsonResponse(res);
};

window.renameEventType = async function (typeId, name) {
  const encoded = encodeURIComponent(typeId);
  const res = await fetch(`/api/event-types/${encoded}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
  return parseJsonResponse(res);
};

window.deleteEventType = async function (typeId) {
  const encoded = encodeURIComponent(typeId);
  const res = await fetch(`/api/event-types/${encoded}`, {
    method: "DELETE",
  });
  return parseJsonResponse(res);
};

window.createEvent = async function (payload) {
  return fetch("/api/events", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  }).then((r) => r.json());
};

window.updateEvent = async function (eventId, payload) {
  return fetch("/api/events/" + eventId, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  }).then((r) => r.json());
};

window.patchEvent = async function (eventId, updates) {
  return fetch("/api/events/" + eventId, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(updates),
  }).then((r) => r.json());
};

window.deleteEvent = async function (eventId) {
  return fetch("/api/events/" + eventId, { method: "DELETE" });
};

window.batchRescheduleEventsByCadence = async function (ids) {
  const res = await fetch("/api/events/batch/reschedule-by-cadence", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ids }),
  });
  return parseJsonResponse(res);
};

window.batchRetagEvents = async function (ids, type) {
  const res = await fetch("/api/events/batch/retag", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ids, type }),
  });
  return parseJsonResponse(res);
};

window.batchArchiveEvents = async function (ids, archived = true) {
  const res = await fetch("/api/events/batch/archive", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ids, archived }),
  });
  return parseJsonResponse(res);
};

window.batchDeleteEvents = async function (ids) {
  const res = await fetch("/api/events/batch/delete", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ids }),
  });
  return parseJsonResponse(res);
};

// Notes

window.getNotesByEvent = async function (eventId) {
  return fetch("/api/notes?eventId=" + eventId).then((r) => r.json());
};

window.createNote = async function (eventId, text) {
  return fetch("/api/notes", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ eventId, text }),
  }).then((r) => r.json());
};

window.updateNote = async function (noteId, text) {
  return fetch(`/api/notes/${noteId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  }).then((r) => r.json());
};

window.deleteNote = async function (noteId) {
  return fetch("/api/notes/" + noteId, { method: "DELETE" });
};
