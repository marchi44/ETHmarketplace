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
  showModalError,
  withButtonLoading,
} from "./ui";

export function initSellerUI() {
  // 1. Naujos prekės sukūrimas
  const listingModal = document.getElementById(
    "post-listing-dialog",
  ) as HTMLDialogElement | null;
  const openModalBtn = document.getElementById(
    "btn-create-listing",
  ) as HTMLButtonElement | null;
  const closeModalBtn = document.getElementById("btn-cancel-listing");
  const listingForm = document.getElementById(
    "listing-form",
  ) as HTMLFormElement | null;
  const submitListingBtn = listingForm?.querySelector(
    'button[type="submit"]',
  ) as HTMLButtonElement | null;

  openModalBtn?.addEventListener("click", () => {
    if (isTransactionPending) return;
    clearModalError(listingModal);
    listingModal?.showModal();
  });

  closeModalBtn?.addEventListener("click", () => {
    clearModalError(listingModal);
    listingModal?.close();
  });

  listingForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (isTransactionPending) return;
    clearModalError(listingModal);

    const name = (
      document.getElementById("item-name") as HTMLInputElement
    ).value.trim();
    const priceEth = (document.getElementById("item-price") as HTMLInputElement)
      .value;
    const deliveryEth = (
      document.getElementById("delivery-price") as HTMLInputElement
    ).value;
    const count = (
      document.getElementById("inventory-count") as HTMLInputElement
    ).value;

    if (!name) {
      showModalError(listingModal, "Item name cannot be empty.");
      return;
    }

    let priceWei: bigint;
    let deliveryWei: bigint;
    let stockCount: bigint;

    try {
      priceWei = ethers.parseEther(priceEth);
      deliveryWei = ethers.parseEther(deliveryEth);
      stockCount = BigInt(count);

      if (priceWei <= 0n || deliveryWei <= 0n || stockCount <= 0n) {
        showModalError(
          listingModal,
          "Price, delivery fee, and stock count must all be greater than 0.",
        );
        return;
      }
    } catch {
      showModalError(
        listingModal,
        "Please enter valid numeric values for price, delivery, and stock.",
      );
      return;
    }

    if (submitListingBtn) submitListingBtn.disabled = true;
    listingModal?.close();

    try {
      await executeTransaction(
        (contract) =>
          contract.paskelbtiPreke(name, priceWei, deliveryWei, stockCount),
        openModalBtn,
      );
      listingForm.reset();
    } finally {
      if (submitListingBtn) submitListingBtn.disabled = false;
    }
  });

  // 2. Pardavėjo prekių sąrašas (My Listings)
  const myListingsBtn = document.getElementById(
    "btn-my-listings",
  ) as HTMLButtonElement | null;
  const myListingsDialog = document.getElementById(
    "my-listings-dialog",
  ) as HTMLDialogElement | null;
  const closeMyListingsBtn = document.getElementById("btn-close-my-listings");

  myListingsBtn?.addEventListener("click", async () => {
    if (!myListingsDialog || isTransactionPending) return;
    clearModalError(myListingsDialog);
    myListingsDialog.showModal();
    await withButtonLoading(myListingsBtn, "Loading...", () =>
      loadMyListings(myListingsDialog, myListingsBtn),
    );
  });

  closeMyListingsBtn?.addEventListener("click", () => {
    clearModalError(myListingsDialog);
    myListingsDialog?.close();
  });

  // 3. Gautų užsakymų tvirtinimas (Confirm Orders)
  const confirmOrdersBtn = document.getElementById(
    "btn-confirm-orders",
  ) as HTMLButtonElement | null;
  const confirmOrdersDialog = document.getElementById(
    "confirm-orders-dialog",
  ) as HTMLDialogElement | null;
  const closeConfirmOrdersBtn = document.getElementById(
    "btn-close-confirm-orders",
  );

  confirmOrdersBtn?.addEventListener("click", async () => {
    if (!confirmOrdersDialog || isTransactionPending) return;
    clearModalError(confirmOrdersDialog);
    confirmOrdersDialog.showModal();
    await withButtonLoading(confirmOrdersBtn, "Loading...", () =>
      loadSellerOrdersToConfirm(confirmOrdersDialog, confirmOrdersBtn),
    );
  });

  closeConfirmOrdersBtn?.addEventListener("click", () => {
    clearModalError(confirmOrdersDialog);
    confirmOrdersDialog?.close();
  });
}

async function loadMyListings(
  dialog: HTMLDialogElement,
  triggerBtn: HTMLButtonElement | null,
) {
  const myListingsList = document.getElementById("my-listings-list");
  const myListingsStatus = document.getElementById("my-listings-status");
  const myListingTemplate = document.getElementById(
    "my-listing-template",
  ) as HTMLTemplateElement | null;

  if (
    !provider ||
    !currentAccount ||
    !myListingsList ||
    !myListingsStatus ||
    !myListingTemplate
  ) {
    return;
  }

  myListingsList.replaceChildren();
  setListStatus(myListingsStatus, "Loading your listings...");

  try {
    const contract = getReadContract();
    const nextItemId: bigint = await contract.kitaPrekesId();
    let foundListings = false;

    for (let id = 1n; id < nextItemId; id++) {
      const item = await contract.prekes(id);
      if (item.pardavejas.toLowerCase() !== currentAccount.toLowerCase()) {
        continue;
      }

      foundListings = true;

      const clone = myListingTemplate.content.cloneNode(
        true,
      ) as DocumentFragment;

      const titleEl = clone.querySelector(".listing-title") as HTMLElement;
      const statusEl = clone.querySelector(".listing-status") as HTMLElement;
      const priceEl = clone.querySelector(".listing-price") as HTMLElement;
      const deliveryEl = clone.querySelector(
        ".listing-delivery",
      ) as HTMLElement;
      const stockEl = clone.querySelector(".listing-stock") as HTMLElement;
      const deactivateBtn = clone.querySelector(
        ".btn-deactivate-listing",
      ) as HTMLButtonElement;

      titleEl.textContent = `#${item.id} – ${item.pavadinimas}`;
      statusEl.textContent = item.arAktyvus ? "Active" : "Deactivated";
      priceEl.textContent = `${ethers.formatEther(item.kainaWei)} ETH`;
      deliveryEl.textContent = `${ethers.formatEther(item.pristatymoKainaWei)} ETH`;
      stockEl.textContent = item.likutis.toString();

      if (item.arAktyvus && !isTransactionPending) {
        deactivateBtn.disabled = false;
        deactivateBtn.addEventListener("click", async () => {
          if (isTransactionPending) return;
          deactivateBtn.disabled = true;
          dialog.close();
          await executeTransaction(
            (c) => c.deaktyvuotiPreke(item.id),
            triggerBtn,
          );
        });
      } else {
        deactivateBtn.disabled = true;
      }

      myListingsList.appendChild(clone);
    }

    setListStatus(
      myListingsStatus,
      foundListings ? "" : "You haven't posted any listings yet.",
    );
  } catch (err) {
    console.error("Failed to load seller listings:", err);
    setListStatus(
      myListingsStatus,
      formatErrorMessage(err, "Error loading your listings from contract."),
      true,
    );
  }
}

async function loadSellerOrdersToConfirm(
  dialog: HTMLDialogElement,
  triggerBtn: HTMLButtonElement | null,
) {
  const confirmOrdersList = document.getElementById("confirm-orders-list");
  const confirmOrdersStatus = document.getElementById("confirm-orders-status");
  const confirmOrderTemplate = document.getElementById(
    "confirm-order-template",
  ) as HTMLTemplateElement | null;

  if (
    !provider ||
    !currentAccount ||
    !confirmOrdersList ||
    !confirmOrdersStatus ||
    !confirmOrderTemplate
  ) {
    return;
  }

  confirmOrdersList.replaceChildren();
  setListStatus(confirmOrdersStatus, "Loading your incoming orders...");

  try {
    const contract = getReadContract();
    const nextOrderId: bigint = await contract.kitoUzsakymoId();
    let foundOrders = false;

    for (let id = 1n; id < nextOrderId; id++) {
      const order = await contract.uzsakymai(id);
      if (order.pardavejas.toLowerCase() !== currentAccount.toLowerCase()) {
        continue;
      }

      const statusIndex = Number(order.statusas);
      if (statusIndex !== 0) continue;

      foundOrders = true;

      const orderItems = await contract.gautiUzsakymoPrekes(id);
      const itemsSummary: string[] = [];
      for (const itemEntry of orderItems) {
        const prekeInfo = await contract.prekes(itemEntry.prekesId);
        itemsSummary.push(`${prekeInfo.pavadinimas} (x${itemEntry.kiekis})`);
      }

      const clone = confirmOrderTemplate.content.cloneNode(
        true,
      ) as DocumentFragment;

      const titleEl = clone.querySelector(".order-title") as HTMLElement;
      const statusEl = clone.querySelector(".order-status") as HTMLElement;
      const totalEl = clone.querySelector(".order-total") as HTMLElement;
      const deliveryEl = clone.querySelector(".order-delivery") as HTMLElement;
      const itemsEl = clone.querySelector(".order-items") as HTMLElement;
      const buyerEl = clone.querySelector(".order-buyer") as HTMLElement;
      const courierInputEl = clone.querySelector(
        ".courier-input",
      ) as HTMLInputElement;
      const submitBtnEl = clone.querySelector(
        ".btn-submit-confirm",
      ) as HTMLButtonElement;

      const totalPaidWei = order.sumaWei + order.pristatymoKainaWei;

      titleEl.textContent = `Order #${order.id}`;
      itemsEl.textContent = `Items: ${itemsSummary.join(", ")}`;
      statusEl.textContent =
        STATUS_NAMES[statusIndex] || `Unknown (${statusIndex})`;
      totalEl.textContent = `${ethers.formatEther(totalPaidWei)} ETH`;
      deliveryEl.textContent = `${ethers.formatEther(order.pristatymoKainaWei)} ETH`;
      buyerEl.textContent = `Buyer: ${order.pirkejas}`;
      submitBtnEl.disabled = isTransactionPending;

      submitBtnEl.addEventListener("click", async () => {
        if (isTransactionPending) return;
        clearModalError(dialog);
        const courierAddress = courierInputEl.value.trim();

        if (!ethers.isAddress(courierAddress)) {
          showModalError(
            dialog,
            "Please enter a valid Ethereum address (0x...) for the courier.",
          );
          return;
        }
        if (
          courierAddress.toLowerCase() === currentAccount!.toLowerCase() ||
          courierAddress.toLowerCase() === order.pirkejas.toLowerCase()
        ) {
          showModalError(
            dialog,
            "Courier address cannot be the buyer or the seller.",
          );
          return;
        }

        submitBtnEl.disabled = true;
        dialog.close();

        await executeTransaction(
          (c) => c.patvirtintiUzsakyma(order.id, courierAddress),
          triggerBtn,
        );
      });

      confirmOrdersList.appendChild(clone);
    }

    setListStatus(
      confirmOrdersStatus,
      foundOrders ? "" : "You have no incoming orders.",
    );
  } catch (err) {
    console.error("Failed to load seller orders:", err);
    setListStatus(
      confirmOrdersStatus,
      formatErrorMessage(err, "Error loading orders from contract."),
      true,
    );
  }
}
