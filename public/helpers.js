const sortBySoonest = (a, b) => new Date(a.date) - new Date(b.date);

// Returns a Date at midnight for local time (no hours/min/sec)
function stripTime(date) {
  if (typeof date === "string") date = new Date(date);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function toLocalDate(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/* ---------- Custom dialog system (replaces native alert/confirm) ---------- */
const _dialogOverlay = document.createElement("div");
_dialogOverlay.className = "dialog-overlay hidden";
_dialogOverlay.innerHTML = `
  <div class="dialog">
    <p class="dialog-message"></p>
    <div class="dialog-actions"></div>
  </div>
`;
document.body.appendChild(_dialogOverlay);

const _dialogBox = _dialogOverlay.querySelector(".dialog");
const _dialogMessage = _dialogOverlay.querySelector(".dialog-message");
const _dialogActions = _dialogOverlay.querySelector(".dialog-actions");
let _dialogResolve = null;

function _closeDialog(result) {
  _dialogOverlay.classList.add("hidden");
  if (_dialogResolve) {
    const resolve = _dialogResolve;
    _dialogResolve = null;
    resolve(result);
  }
}

_dialogOverlay.addEventListener("click", (e) => {
  if (e.target === _dialogOverlay) _closeDialog(false);
});

document.addEventListener(
  "keydown",
  (e) => {
    if (e.key === "Escape" && !_dialogOverlay.classList.contains("hidden")) {
      e.stopImmediatePropagation();
      e.preventDefault();
      _closeDialog(false);
    }
  },
  true,
);

function showAlert(message) {
  return new Promise((resolve) => {
    _dialogResolve = resolve;
    _dialogMessage.textContent = message;
    _dialogActions.innerHTML = "";

    const okBtn = document.createElement("button");
    okBtn.className = "dialog-btn dialog-btn-primary";
    okBtn.textContent = "OK";
    okBtn.onclick = () => _closeDialog(true);
    _dialogActions.appendChild(okBtn);

    _dialogOverlay.classList.remove("hidden");
    okBtn.focus();
  });
}

function showConfirm(
  message,
  { confirmText = "Confirm", cancelText = "Cancel", danger = false } = {},
) {
  return new Promise((resolve) => {
    _dialogResolve = resolve;
    _dialogMessage.textContent = message;
    _dialogActions.innerHTML = "";

    const confirmBtn = document.createElement("button");
    confirmBtn.className = danger
      ? "dialog-btn dialog-btn-danger"
      : "dialog-btn dialog-btn-primary";
    confirmBtn.textContent = confirmText;
    confirmBtn.onclick = () => _closeDialog(true);

    const cancelBtn = document.createElement("button");
    cancelBtn.className = "dialog-btn dialog-btn-secondary";
    cancelBtn.textContent = cancelText;
    cancelBtn.onclick = () => _closeDialog(false);

    _dialogActions.appendChild(confirmBtn);
    _dialogActions.appendChild(cancelBtn);

    _dialogOverlay.classList.remove("hidden");
    cancelBtn.focus();
  });
}