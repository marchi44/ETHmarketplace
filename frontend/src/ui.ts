const ERROR_STYLE =
  "color: #dc2626; background-color: #fef2f2; border-left: 4px solid #dc2626; padding: 10px 14px; border-radius: 6px; font-weight: bold; margin: 10px 0; text-align: left;";

function getOrCreateLoginErrorEl(): HTMLElement | null {
  const loginView = document.getElementById("login-view");
  if (!loginView) return null;

  let loginErrorEl = document.getElementById("login-error");
  if (!loginErrorEl) {
    loginErrorEl = document.createElement("p");
    loginErrorEl.id = "login-error";
    loginErrorEl.setAttribute("role", "alert");
    loginView.appendChild(loginErrorEl);
  }
  return loginErrorEl;
}

export function formatErrorMessage(
  err: unknown,
  fallback = "An unexpected error occurred.",
): string {
  if (!err) return fallback;
  if (typeof err === "string") return err;

  const anyErr = err as any;

  if (anyErr.code === 4001 || anyErr.code === "ACTION_REJECTED") {
    return "Request cancelled in MetaMask wallet.";
  }

  const rawMessage: string =
    anyErr.reason ||
    anyErr.shortMessage ||
    anyErr.info?.error?.message ||
    anyErr.message ||
    fallback;

  return rawMessage.replace(/^execution reverted:\s*/i, "").trim() || fallback;
}

export function clearMessages() {
  const statusEl = document.getElementById("tx-status");
  const actionErrorEl = document.getElementById("action-error");
  const loginErrorEl = document.getElementById("login-error");

  if (statusEl) statusEl.textContent = "";
  if (actionErrorEl) actionErrorEl.textContent = "";
  if (loginErrorEl) {
    loginErrorEl.textContent = "";
    loginErrorEl.style.display = "none";
  }
}

export function showStatus(message: string) {
  clearMessages();
  const statusEl = document.getElementById("tx-status");
  if (statusEl) {
    statusEl.textContent = message;
  }
}

export function showError(message: string) {
  const statusEl = document.getElementById("tx-status");
  if (statusEl) statusEl.textContent = "";

  const formatted = message.startsWith("Error:") ? message : `Error: ${message}`;

  const actionErrorEl = document.getElementById("action-error");
  if (actionErrorEl) {
    actionErrorEl.textContent = formatted;
  }

  const loginErrorEl = getOrCreateLoginErrorEl();
  if (loginErrorEl) {
    loginErrorEl.textContent = formatted;
    loginErrorEl.style.cssText = ERROR_STYLE;
    loginErrorEl.style.display = "block";
  }
}

export function showModalError(
  dialog: HTMLDialogElement | null,
  message: string,
) {
  if (!dialog) {
    showError(message);
    return;
  }

  let modalErrorEl = dialog.querySelector(".modal-error") as HTMLElement | null;
  if (!modalErrorEl) {
    modalErrorEl = document.createElement("p");
    modalErrorEl.className = "modal-error";
    modalErrorEl.setAttribute("role", "alert");

    const heading = dialog.querySelector("h2");
    if (heading && heading.parentNode) {
      heading.parentNode.insertBefore(modalErrorEl, heading.nextSibling);
    } else {
      dialog.prepend(modalErrorEl);
    }
  }

  modalErrorEl.textContent = message.startsWith("Error:")
    ? message
    : `Error: ${message}`;
  modalErrorEl.style.cssText = ERROR_STYLE;
  modalErrorEl.style.display = "block";
}

export function clearModalError(dialog: HTMLDialogElement | null) {
  if (!dialog) return;
  const modalErrorEl = dialog.querySelector(".modal-error") as HTMLElement | null;
  if (modalErrorEl) {
    modalErrorEl.textContent = "";
    modalErrorEl.style.display = "none";
  }
}

export function setListStatus(
  statusEl: HTMLElement | null,
  message: string,
  isError = false,
) {
  if (!statusEl) return;
  statusEl.textContent = message;
  if (isError && message) {
    statusEl.style.cssText = ERROR_STYLE;
  } else {
    statusEl.removeAttribute("style");
  }
}
