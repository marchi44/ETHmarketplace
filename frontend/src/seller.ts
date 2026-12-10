import { ethers } from "ethers";
import { STATUS_NAMES } from "./config";
import {
  provider,
  currentAccount,
  getReadContract,
  executeTransaction,
} from "./wallet";

export function initSellerUI() {
  // 1. Naujos prekės sukūrimas
  const listingModal = document.getElementById(
    "post-listing-dialog",
  ) as HTMLDialogElement | null;
  const openModalBtn = document.getElementById("btn-create-listing");
  const closeModalBtn = document.getElementById("btn-cancel-listing");
  const listingForm = document.getElementById(
    "listing-form",
  ) as HTMLFormElement | null;

  openModalBtn?.addEventListener("click", () => listingModal?.showModal());
  closeModalBtn?.addEventListener("click", () => listingModal?.close());

  listingForm?.addEventListener("submit", async (e) => {
    e.preventDefault();

    const name = (document.getElementById("item-name") as HTMLInputElement).value;
    const priceEth = (document.getElementById("item-price") as HTMLInputElement)
      .value;
    const deliveryEth = (
      document.getElementById("delivery-price") as HTMLInputElement
    ).value;
    const count = (
      document.getElementById("inventory-count") as HTMLInputElement
    ).value;

    listingModal?.close();

    await executeTransaction((contract) =>
      contract.paskelbtiPreke(
        name,
        ethers.parseEther(priceEth),
        ethers.parseEther(deliveryEth),
        BigInt(count),
      ),
    );

    listingForm.reset();
  });

  // 2. Pardavėjo prekių sąrašas (My Listings)
  const myListingsBtn = document.getElementById("btn-my-listings");
  const myListingsDialog = document.getElementById(
    "my-listings-dialog",
  ) as HTMLDialogElement | null;
  const closeMyListingsBtn = document.getElementById("btn-close-my-listings");

  myListingsBtn?.addEventListener("click", async () => {
    if (!myListingsDialog) return;
    myListingsDialog.showModal();
    await loadMyListings(myListingsDialog);
  });

  closeMyListingsBtn?.addEventListener("click", () => myListingsDialog?.close());

  // 3. Gautų užsakymų tvirtinimas (Confirm Orders)
  const confirmOrdersBtn = document.getElementById("btn-confirm-orders");
  const confirmOrdersDialog = document.getElementById(
    "confirm-orders-dialog",
  ) as HTMLDialogElement | null;
  const closeConfirmOrdersBtn = document.getElementById(
    "btn-close-confirm-orders",
  );

  confirmOrdersBtn?.addEventListener("click", async () => {
    if (!confirmOrdersDialog) return;
    confirmOrdersDialog.showModal();
    await loadSellerOrdersToConfirm(confirmOrdersDialog);
  });

  closeConfirmOrdersBtn?.addEventListener("click", () =>
    confirmOrdersDialog?.close(),
  );
}

async function loadMyListings(dialog: HTMLDialogElement) {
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
  myListingsStatus.textContent = "Loading your listings...";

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

      if (item.arAktyvus) {
        deactivateBtn.disabled = false;
        deactivateBtn.addEventListener("click", async () => {
          dialog.close();
          await executeTransaction((c) => c.deaktyvuotiPreke(item.id));
        });
      } else {
        deactivateBtn.disabled = true;
      }

      myListingsList.appendChild(clone);
    }

    myListingsStatus.textContent = foundListings
      ? ""
      : "You haven't posted any listings yet.";
  } catch (err) {
    console.error("Failed to load seller listings:", err);
    myListingsStatus.textContent = "Error loading your listings from contract.";
  }
}

async function loadSellerOrdersToConfirm(dialog: HTMLDialogElement) {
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
  confirmOrdersStatus.textContent = "Loading your incoming orders...";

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

      submitBtnEl.addEventListener("click", async () => {
        const courierAddress = courierInputEl.value.trim();

        if (!ethers.isAddress(courierAddress)) {
          alert("Please enter a valid Ethereum address (0x...).");
          return;
        }
        if (
          courierAddress.toLowerCase() === currentAccount!.toLowerCase() ||
          courierAddress.toLowerCase() === order.pirkejas.toLowerCase()
        ) {
          alert("Courier cannot be the buyer or the seller.");
          return;
        }

        dialog.close();

        await executeTransaction((c) =>
          c.patvirtintiUzsakyma(order.id, courierAddress),
        );
      });

      confirmOrdersList.appendChild(clone);
    }

    confirmOrdersStatus.textContent = foundOrders
      ? ""
      : "You have no incoming orders.";
  } catch (err) {
    console.error("Failed to load seller orders:", err);
    confirmOrdersStatus.textContent = "Error loading orders from contract.";
  }
}