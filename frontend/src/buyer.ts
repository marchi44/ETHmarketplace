import { ethers } from "ethers";
import { STATUS_NAMES } from "./config";
import {
  provider,
  currentAccount,
  getReadContract,
  executeTransaction,
} from "./wallet";
import {
  clearModalError,
  formatErrorMessage,
  setListStatus,
  showModalError,
} from "./ui.ts";

export function initBuyerUI() {
  // 1. Prekių pirkimas (Buy Item)
  const buyBtn = document.getElementById("btn-buy");
  const buyDialog = document.getElementById(
    "buy-item-dialog",
  ) as HTMLDialogElement | null;
  const closeBuyDialogBtn = document.getElementById("btn-close-buy-dialog");

  buyBtn?.addEventListener("click", async () => {
    if (!buyDialog) return;
    clearModalError(buyDialog);
    buyDialog.showModal();
    await loadAvailableItemsForPurchase(buyDialog);
  });

  closeBuyDialogBtn?.addEventListener("click", () => {
    clearModalError(buyDialog);
    buyDialog?.close();
  });

  // 2. Pirkėjo užsakymų sąrašas (My Orders)
  const myOrdersBtn = document.getElementById("btn-my-orders");
  const myOrdersDialog = document.getElementById(
    "my-orders-dialog",
  ) as HTMLDialogElement | null;
  const closeMyOrdersBtn = document.getElementById("btn-close-my-orders");

  myOrdersBtn?.addEventListener("click", async () => {
    if (!myOrdersDialog) return;
    clearModalError(myOrdersDialog);
    myOrdersDialog.showModal();
    await loadMyOrders(myOrdersDialog);
  });

  closeMyOrdersBtn?.addEventListener("click", () => {
    clearModalError(myOrdersDialog);
    myOrdersDialog?.close();
  });
}

async function loadAvailableItemsForPurchase(dialog: HTMLDialogElement) {
  const buyItemsList = document.getElementById("buy-items-list");
  const buyItemsStatus = document.getElementById("buy-items-status");
  const buyItemTemplate = document.getElementById(
    "buy-item-template",
  ) as HTMLTemplateElement | null;

  if (
    !provider ||
    !currentAccount ||
    !buyItemsList ||
    !buyItemsStatus ||
    !buyItemTemplate
  ) {
    return;
  }

  buyItemsList.replaceChildren();
  setListStatus(buyItemsStatus, "Loading available items...");

  try {
    const contract = getReadContract();
    const nextId: bigint = await contract.kitaPrekesId();
    let hasItems = false;

    for (let id = 1n; id < nextId; id++) {
      const item = await contract.prekes(id);

      const isSeller =
        item.pardavejas.toLowerCase() === currentAccount.toLowerCase();
      if (!item.arAktyvus || item.likutis === 0n || isSeller) {
        continue;
      }

      hasItems = true;

      const clone = buyItemTemplate.content.cloneNode(true) as DocumentFragment;

      const titleEl = clone.querySelector(".item-title") as HTMLElement;
      const priceEl = clone.querySelector(".item-price") as HTMLElement;
      const deliveryEl = clone.querySelector(".item-delivery") as HTMLElement;
      const stockEl = clone.querySelector(".item-stock") as HTMLElement;
      const sellerEl = clone.querySelector(".item-seller") as HTMLElement;
      const qtyLabelEl = clone.querySelector(".qty-label") as HTMLLabelElement;
      const qtyInputEl = clone.querySelector(".qty-input") as HTMLInputElement;
      const confirmBtnEl = clone.querySelector(
        ".btn-confirm-buy",
      ) as HTMLButtonElement;

      titleEl.textContent = `#${item.id} – ${item.pavadinimas}`;
      priceEl.textContent = `${ethers.formatEther(item.kainaWei)} ETH`;
      deliveryEl.textContent = `${ethers.formatEther(item.pristatymoKainaWei)} ETH`;
      stockEl.textContent = item.likutis.toString();
      sellerEl.textContent = `Seller: ${item.pardavejas}`;

      const inputId = `buy-qty-${item.id}`;
      qtyLabelEl.htmlFor = inputId;
      qtyLabelEl.textContent = `Quantity (max ${item.likutis}): `;
      qtyInputEl.id = inputId;
      qtyInputEl.max = item.likutis.toString();

      confirmBtnEl.addEventListener("click", async () => {
        clearModalError(dialog);

        let qty: bigint;
        try {
          qty = BigInt(qtyInputEl.value || "0");
        } catch {
          showModalError(dialog, "Please enter a valid whole number for quantity.");
          return;
        }

        if (qty <= 0n || qty > item.likutis) {
          showModalError(
            dialog,
            `Please enter a valid quantity between 1 and ${item.likutis}.`,
          );
          return;
        }

        const totalWei = item.kainaWei * qty + item.pristatymoKainaWei;

        dialog.close();

        await executeTransaction((c) =>
          c.sukurtiUzsakyma([{ prekesId: item.id, kiekis: qty }], {
            value: totalWei,
          }),
        );
      });

      buyItemsList.appendChild(clone);
    }

    setListStatus(
      buyItemsStatus,
      hasItems ? "" : "No items available from other sellers right now.",
    );
  } catch (err) {
    console.error("Failed to load available items:", err);
    setListStatus(
      buyItemsStatus,
      formatErrorMessage(err, "Error loading items from contract."),
      true,
    );
  }
}

async function loadMyOrders(dialog: HTMLDialogElement) {
  const myOrdersList = document.getElementById("my-orders-list");
  const myOrdersStatus = document.getElementById("my-orders-status");
  const myOrderTemplate = document.getElementById(
    "my-order-template",
  ) as HTMLTemplateElement | null;

  if (
    !provider ||
    !currentAccount ||
    !myOrdersList ||
    !myOrdersStatus ||
    !myOrderTemplate
  ) {
    return;
  }

  myOrdersList.replaceChildren();
  setListStatus(myOrdersStatus, "Loading your orders...");

  try {
    const contract = getReadContract();
    const nextOrderId: bigint = await contract.kitoUzsakymoId();
    const latestBlock = await provider.getBlock("latest");
    const currentTimestamp = BigInt(
      latestBlock?.timestamp ?? Math.floor(Date.now() / 1000),
    );

    let foundOrders = false;

    for (let id = 1n; id < nextOrderId; id++) {
      const order = await contract.uzsakymai(id);
      if (order.pirkejas.toLowerCase() !== currentAccount.toLowerCase()) {
        continue;
      }

      foundOrders = true;
      const statusIndex = Number(order.statusas);
      const totalPaidWei = order.sumaWei + order.pristatymoKainaWei;

      const orderItems = await contract.gautiUzsakymoPrekes(id);
      const itemsSummary: string[] = [];
      for (const itemEntry of orderItems) {
        const prekeInfo = await contract.prekes(itemEntry.prekesId);
        itemsSummary.push(`${prekeInfo.pavadinimas} (x${itemEntry.kiekis})`);
      }

      const clone = myOrderTemplate.content.cloneNode(true) as DocumentFragment;

      const titleEl = clone.querySelector(".order-title") as HTMLElement;
      const statusEl = clone.querySelector(".order-status") as HTMLElement;
      const totalEl = clone.querySelector(".order-total") as HTMLElement;
      const deliveryEl = clone.querySelector(".order-delivery") as HTMLElement;
      const sellerEl = clone.querySelector(".order-seller") as HTMLElement;
      const courierEl = clone.querySelector(".order-courier") as HTMLElement;
      const itemsEl = clone.querySelector(".order-items") as HTMLElement;

      const confirmReceiptBtn = clone.querySelector(
        ".btn-confirm-receipt",
      ) as HTMLButtonElement;
      const cancelOrderBtn = clone.querySelector(
        ".btn-cancel-order",
      ) as HTMLButtonElement;
      const refundDeadlineBtn = clone.querySelector(
        ".btn-refund-deadline",
      ) as HTMLButtonElement;

      titleEl.textContent = `Order #${order.id}`;
      statusEl.textContent =
        STATUS_NAMES[statusIndex] || `Unknown (${statusIndex})`;
      totalEl.textContent = `${ethers.formatEther(totalPaidWei)} ETH`;
      deliveryEl.textContent = `${ethers.formatEther(order.pristatymoKainaWei)} ETH`;
      sellerEl.textContent = `Seller: ${order.pardavejas}`;
      courierEl.textContent =
        order.kurjeris === ethers.ZeroAddress
          ? "Courier: Not assigned yet"
          : `Courier: ${order.kurjeris}`;
      itemsEl.textContent = `Items: ${itemsSummary.join(", ")}`;

      confirmReceiptBtn.disabled = true;
      cancelOrderBtn.disabled = true;
      refundDeadlineBtn.disabled = true;

      if (statusIndex === 0) {
        cancelOrderBtn.disabled = false;
        cancelOrderBtn.addEventListener("click", async () => {
          dialog.close();
          await executeTransaction((c) => c.atsauktiUzsakyma(order.id));
        });

        if (currentTimestamp > order.patvirtinimoDeadline) {
          refundDeadlineBtn.disabled = false;
          refundDeadlineBtn.addEventListener("click", async () => {
            dialog.close();
            await executeTransaction((c) => c.susigrazintiDelTermino(order.id));
          });
        }
      }

      if (statusIndex === 1 && currentTimestamp > order.pristatymoDeadline) {
        refundDeadlineBtn.disabled = false;
        refundDeadlineBtn.addEventListener("click", async () => {
          dialog.close();
          await executeTransaction((c) => c.susigrazintiDelTermino(order.id));
        });
      }

      if (statusIndex === 2) {
        confirmReceiptBtn.disabled = false;
        confirmReceiptBtn.addEventListener("click", async () => {
          dialog.close();
          await executeTransaction((c) => c.patvirtintiGavima(order.id));
        });
      }

      myOrdersList.appendChild(clone);
    }

    setListStatus(
      myOrdersStatus,
      foundOrders ? "" : "You haven't placed any orders yet.",
    );
  } catch (err) {
    console.error("Failed to load buyer orders:", err);
    setListStatus(
      myOrdersStatus,
      formatErrorMessage(err, "Error loading your orders from contract."),
      true,
    );
  }
}
