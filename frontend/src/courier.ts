import { ethers } from "ethers";
import { STATUS_NAMES } from "./config";
import {
  provider,
  currentAccount,
  getReadContract,
  executeTransaction,
  isTransactionPending,
} from "./wallet";
import {
  clearModalError,
  formatErrorMessage,
  setListStatus,
  withButtonLoading,
} from "./ui";

export function initCourierUI() {
  const myDeliveriesBtn = document.getElementById(
    "btn-my-deliveries",
  ) as HTMLButtonElement | null;
  const myDeliveriesDialog = document.getElementById(
    "my-deliveries-dialog",
  ) as HTMLDialogElement | null;
  const closeMyDeliveriesBtn = document.getElementById(
    "btn-close-my-deliveries",
  );

  myDeliveriesBtn?.addEventListener("click", async () => {
    if (!myDeliveriesDialog || isTransactionPending) return;
    clearModalError(myDeliveriesDialog);
    myDeliveriesDialog.showModal();
    await withButtonLoading(myDeliveriesBtn, "Loading...", () =>
      loadMyDeliveries(myDeliveriesDialog, myDeliveriesBtn),
    );
  });

  closeMyDeliveriesBtn?.addEventListener("click", () => {
    clearModalError(myDeliveriesDialog);
    myDeliveriesDialog?.close();
  });
}

async function loadMyDeliveries(
  dialog: HTMLDialogElement,
  triggerBtn: HTMLButtonElement | null,
) {
  const myDeliveriesList = document.getElementById("my-deliveries-list");
  const myDeliveriesStatus = document.getElementById("my-deliveries-status");
  const myDeliveryTemplate = document.getElementById(
    "my-delivery-template",
  ) as HTMLTemplateElement | null;

  if (
    !provider ||
    !currentAccount ||
    !myDeliveriesList ||
    !myDeliveriesStatus ||
    !myDeliveryTemplate
  ) {
    return;
  }

  myDeliveriesList.replaceChildren();
  setListStatus(myDeliveriesStatus, "Loading your assigned deliveries...");

  try {
    const contract = getReadContract();
    const nextOrderId: bigint = await contract.kitoUzsakymoId();
    let foundDeliveries = false;

    for (let id = 1n; id < nextOrderId; id++) {
      const order = await contract.uzsakymai(id);
      if (order.kurjeris.toLowerCase() !== currentAccount.toLowerCase()) {
        continue;
      }

      foundDeliveries = true;
      const statusIndex = Number(order.statusas);

      const orderItems = await contract.gautiUzsakymoPrekes(id);
      const itemsSummary: string[] = [];
      for (const itemEntry of orderItems) {
        const prekeInfo = await contract.prekes(itemEntry.prekesId);
        itemsSummary.push(`${prekeInfo.pavadinimas} (x${itemEntry.kiekis})`);
      }

      const clone = myDeliveryTemplate.content.cloneNode(
        true,
      ) as DocumentFragment;

      const titleEl = clone.querySelector(".delivery-title") as HTMLElement;
      const statusEl = clone.querySelector(".delivery-status") as HTMLElement;
      const feeEl = clone.querySelector(".delivery-fee") as HTMLElement;
      const sellerEl = clone.querySelector(".delivery-seller") as HTMLElement;
      const buyerEl = clone.querySelector(".delivery-buyer") as HTMLElement;
      const itemsEl = clone.querySelector(".delivery-items") as HTMLElement;
      const confirmDeliveryBtn = clone.querySelector(
        ".btn-confirm-delivery",
      ) as HTMLButtonElement;

      titleEl.textContent = `Order #${order.id}`;
      statusEl.textContent =
        STATUS_NAMES[statusIndex] || `Unknown (${statusIndex})`;
      feeEl.textContent = `${ethers.formatEther(order.pristatymoKainaWei)} ETH`;
      sellerEl.textContent = `Pickup from (Seller): ${order.pardavejas}`;
      buyerEl.textContent = `Deliver to (Buyer): ${order.pirkejas}`;
      itemsEl.textContent = `Items: ${itemsSummary.join(", ")}`;

      if (statusIndex === 1 && !isTransactionPending) {
        confirmDeliveryBtn.disabled = false;
        confirmDeliveryBtn.addEventListener("click", async () => {
          if (isTransactionPending) return;
          confirmDeliveryBtn.disabled = true;
          dialog.close();
          await executeTransaction(
            (c) => c.pazymetiPristatyta(order.id),
            triggerBtn,
          );
        });
      } else {
        confirmDeliveryBtn.disabled = true;
      }

      myDeliveriesList.appendChild(clone);
    }

    setListStatus(
      myDeliveriesStatus,
      foundDeliveries
        ? ""
        : "You have no deliveries assigned to your address.",
    );
  } catch (err) {
    console.error("Failed to load courier deliveries:", err);
    setListStatus(
      myDeliveriesStatus,
      formatErrorMessage(err, "Error loading deliveries from contract."),
      true,
    );
  }
}
