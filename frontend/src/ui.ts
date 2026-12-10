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

/**
 * Užblokuoja konkretų mygtuką asinchroninės operacijos metu ir atstato jo būseną pabaigoje.
 */
export async function withButtonLoading<T>(
  button: HTMLButtonElement | null,
  loadingText: string | null,
  task: () => Promise<T>,
): Promise<T> {
  const prevDisabled = button?.disabled ?? false;
  const prevText = button?.textContent ?? "";

  if (button) {
    button.disabled = true;
    button.setAttribute("aria-busy", "true");
    if (loadingText) {
      button.textContent = loadingText;
    }
  }

  try {
    return await task();
  } finally {
    if (button) {
      button.disabled = prevDisabled;
      button.removeAttribute("aria-busy");
      if (loadingText) {
        button.textContent = prevText;
      }
    }
  }
}

/**
 * Užblokuoja visus pagrindinius veiksmų mygtukus, kol vyksta blockchain transakcija,
 * kad vartotojas negalėtų išsiųsti dubliuojančių ar konfliktuojančių užklausų.
 */
export function lockDashboardActions(): () => void {
  const dashboardView = document.getElementById("dashboard-view");
  const actionButtons = Array.from(
    document.querySelectorAll<HTMLButtonElement>(
      "#btn-withdraw, .function-btns button, .order-management button, .btn-finalize-expired, dialog button[type='submit'], .btn-confirm-buy, .btn-submit-confirm, .btn-confirm-receipt, .btn-cancel-order, .btn-refund-deadline, .btn-deactivate-listing, .btn-confirm-delivery",
    ),
  );

  const previousStates = actionButtons.map((btn) => ({
    btn,
    disabled: btn.disabled,
  }));

  if (dashboardView) {
    dashboardView.setAttribute("aria-busy", "true");
  }

  for (const btn of actionButtons) {
    btn.disabled = true;
  }

  return () => {
    if (dashboardView) {
      dashboardView.removeAttribute("aria-busy");
    }
    for (const { btn, disabled } of previousStates) {
      if (document.body.contains(btn)) {
        btn.disabled = disabled;
      }
    }
  };
}
