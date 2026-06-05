const paneArchive = document.getElementById("pane-archive");

paneArchive.onclick = async () => {
  console.log("📦 Archive/Unarchive clicked, currentEventId =", currentEventId);
  if (!currentEventId) {
    console.warn("No event selected.");
    return;
  }

  try {
    // Fetch the event to check its current state
    const events = await getEvents();
    const event = events.find((e) => e.id === currentEventId);
    if (!event) {
      console.warn("Event not found for ID:", currentEventId);
      return;
    }

    const isArchived = !!event.archived;
    const actionText = isArchived ? "Unarchive" : "Archive";

    const ok = await showConfirm(`${actionText} this event?`, {
      confirmText: actionText,
    });
    if (!ok) {
      console.log(`${actionText} cancelled by user.`);
      return;
    }

    // Flip the archived state
    const res = await fetch(`/api/events/${currentEventId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ archived: !isArchived }),
    });

    if (!res.ok) {
      throw new Error(`Server responded ${res.status}`);
    }

    const payload = await res.json();
    console.log(`✅ ${actionText} response payload:`, payload);

    closePane();
    await refreshView();
    console.log("UI updated: pane closed, list re-rendered.");
  } catch (err) {
    console.error("❌ Archive/Unarchive failed:", err);
    showAlert("Could not update archive status:\n" + err.message);
  }
};
