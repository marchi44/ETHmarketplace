import { ethers } from "ethers";

import deployedAddresses from "../../ignition/deployments/chain-31337/deployed_addresses.json";

const CONTRACT_ADDRESS = deployedAddresses["MarketplaceModule#Marketplace"];

const STATUS_NAMES = [
  "Paid",
  "Confirmed",
  "Delivered",
  "Completed",
  "Cancelled"
];

// 1. Pasakome TypeScript, kad naršyklėje egzistuoja window.ethereum
declare global {
  interface Window {
    ethereum?: any;
  }
}

const HARDHAT_CHAIN_ID = 31337n;

// Kintamieji prisijungimui saugoti
let provider: ethers.BrowserProvider | null = null;
let signer: ethers.Signer | null = null;
let currentAccount: string | null = null;

function showDashboard(show: boolean) {
  const loginView = document.getElementById("login-view");
  const dashboardView = document.getElementById("dashboard-view");

  if (loginView && dashboardView) {
    loginView.style.display = show ? "none" : "block";
    dashboardView.style.display = show ? "block" : "none";
  }
}

// 2. Funkcija, kuri apdoroja prisijungusį vartotoją ir tikrina tinklą
async function handleAccountConnected(account: string) {
  currentAccount = account;
  provider = new ethers.BrowserProvider(window.ethereum);
  signer = await provider.getSigner();

  // Patikriname tinklo Chain ID
  const network = await provider.getNetwork();
  if (network.chainId !== HARDHAT_CHAIN_ID) {
    alert(
      `Netinkamas tinklas! Pasirinkite Hardhat Localhost (Chain ID: ${HARDHAT_CHAIN_ID})`,
    );
    showDashboard(false);
    return;
  }

  console.log("Sėkmingai prisijungta:", currentAccount);
  // Čia vėliau įrašysi HTML atnaujinimą ir sutarties duomenų nuskaitymą
  const addressEl = document.getElementById("user-address");
  const networkEl = document.getElementById("network-id");
  if (addressEl) addressEl.textContent = currentAccount;
  if (networkEl) networkEl.textContent = network.chainId.toString();

  await updateWithdrawableBalance();
  await checkExpiredDeliveredOrders();
  // 2. Perjungiame vaizdą į funkcijų langą
  showDashboard(true);
}

// 3. Prisijungimas paspaudus mygtuką
async function connectWallet() {
  if (!window.ethereum) {
    alert("Prašome įsidiegti MetaMask!");
    return;
  }
  try {
    const accounts = await window.ethereum.request({
      method: "eth_requestAccounts",
    });
    await handleAccountConnected(accounts[0]);
  } catch (err: any) {
    console.error("Prisijungimas atšauktas arba įvyko klaida:", err);
  }
}

// 4. Automatinis patikrinimas užsikrovus puslapiui
async function checkIfAlreadyConnected() {
  if (!window.ethereum) return;
  const accounts = await window.ethereum.request({ method: "eth_accounts" });
  if (accounts.length > 0) {
    await handleAccountConnected(accounts[0]);
  }
}

// 5. Reagavimas į paskyros ar tinklo pakeitimą MetaMask piniginėje
if (window.ethereum) {
  window.ethereum.on("accountsChanged", (accounts: string[]) => {
    if (accounts.length > 0) {
      handleAccountConnected(accounts[0]);
    } else {
      currentAccount = null;
      showDashboard(false);
      console.log("Atsijungta nuo MetaMask");
    }
  });

  window.ethereum.on("chainChanged", () => {
    window.location.reload();
  });
}

// 6. Pririšame funkciją prie mygtuko (įsitikink, kad index.html yra <button id="btn-connect">)
document
  .getElementById("btn-connect")
  ?.addEventListener("click", connectWallet);

// 7. Funkcija, kuri vykdo transakciją ir atnaujina statusą
import contractArtifact from "../../artifacts/contracts/marketplace.sol/Marketplace.json"; // Pritaikyk pagal savo JSON failo pavadinimą

async function executeTransaction(
  actionFn: (
    contract: ethers.Contract,
  ) => Promise<ethers.ContractTransactionResponse>,
) {
  if (!signer) {
    alert("Pirmiausia prisijunkite per MetaMask!");
    return;
  }

  const statusEl = document.getElementById("tx-status");
  const errorEl = document.getElementById("action-error");

  // Išvalome senus pranešimus prieš naują veiksmą
  if (errorEl) errorEl.textContent = "";
  if (statusEl)
    statusEl.textContent = "Patvirtinkite transakciją MetaMask piniginėje...";

  try {
    // 1. Sukuriame sutarties objektą su signer (nes keisime būseną)
    const contract = new ethers.Contract(
      CONTRACT_ADDRESS,
      contractArtifact.abi,
      signer,
    );

    // 2. Iškviečiame konkrečią sutarties funkciją (atsidaro MetaMask langas)
    const tx = await actionFn(contract);

    // 3. Laukiame, kol transakcija bus patvirtinta bloke
    if (statusEl)
      statusEl.textContent =
        "Transaction submitted. Awaiting confirmation on the blockchain...";
    await tx.wait();

    // 4. Sėkmės žinutė ir duomenų atnaujinimas
    if (statusEl) statusEl.textContent = "Transaction successful!";

    await updateWithdrawableBalance();
    await checkExpiredDeliveredOrders();
    
    // Čia vėliau iškviesime funkciją, kuri atnaujina prekių ir užsakymų sąrašą ekrane:
    // await loadContractData();
  } catch (err: any) {
    // Išvalome laukimo pranešimą
    if (statusEl) statusEl.textContent = "";

    // Atpažįstame, ar vartotojas pats atšaukė MetaMask lange, ar sutartis atmetė veiksmą
    if (err.code === 4001 || err.code === "ACTION_REJECTED") {
      if (errorEl)
        errorEl.textContent = "Transaction cancelled in MetaMask wallet.";
    } else {
      const reason =
        err.reason || err.shortMessage || "Contract rejected the transaction.";
      if (errorEl) errorEl.textContent = `Error: ${reason}`;
    }
    console.error("Transaction error:", err);
  }
}

//balanso withdrawal
const withdrawBalanceEl = document.getElementById("withdrawable-balance");
const withdrawBtn = document.getElementById("btn-withdraw") as HTMLButtonElement | null;

async function updateWithdrawableBalance() {
  if (!provider || !currentAccount || !withdrawBalanceEl || !withdrawBtn) return;

  const contract = new ethers.Contract(CONTRACT_ADDRESS, contractArtifact.abi, provider);
  const balanceWei: bigint = await contract.likuciaiAtsiemimui(currentAccount);

  withdrawBalanceEl.textContent = `${ethers.formatEther(balanceWei)} ETH`;
  withdrawBtn.disabled = balanceWei === 0n;
}

withdrawBtn?.addEventListener("click", async () => {
  await executeTransaction((c) => c.atsiimtiLesas());
  await updateWithdrawableBalance();
});

// naujos prekes sukurtimas
const listingModal = document.getElementById(
  "post-listing-dialog",
) as HTMLDialogElement;
const openModalBtn = document.getElementById("btn-create-listing");
const closeModalBtn = document.getElementById("btn-cancel-listing");
const listingForm = document.getElementById("listing-form") as HTMLFormElement;

openModalBtn?.addEventListener("click", () => {
  listingModal.showModal();
});

closeModalBtn?.addEventListener("click", () => {
  listingModal.close();
});

listingForm?.addEventListener("submit", async (e) => {
  e.preventDefault();

  const name = (document.getElementById("item-name") as HTMLInputElement).value;
  const priceEth = (document.getElementById("item-price") as HTMLInputElement)
    .value;
  const deliveryEth = (
    document.getElementById("delivery-price") as HTMLInputElement
  ).value;
  const count = (document.getElementById("inventory-count") as HTMLInputElement)
    .value;

  const priceWei = ethers.parseEther(priceEth);
  const deliveryWei = ethers.parseEther(deliveryEth);

  // Uždarome langą prieš siunčiant transakciją (kad matytum transakcijos statusą pagrindiniame lange)
  listingModal.close();

  await executeTransaction((contract) =>
    contract.paskelbtiPreke(name, priceWei, deliveryWei, BigInt(count)),
  );

  listingForm.reset();
});

const buyBtn = document.getElementById("btn-buy");
const buyDialog = document.getElementById(
  "buy-item-dialog",
) as HTMLDialogElement | null;
const closeBuyDialogBtn = document.getElementById("btn-close-buy-dialog");
const buyItemsList = document.getElementById("buy-items-list");
const buyItemsStatus = document.getElementById("buy-items-status");
const buyItemTemplate = document.getElementById(
  "buy-item-template",
) as HTMLTemplateElement | null;

buyBtn?.addEventListener("click", async () => {
  if (!buyDialog) return;
  buyDialog.showModal();
  await loadAvailableItemsForPurchase();
});

closeBuyDialogBtn?.addEventListener("click", () => {
  buyDialog?.close();
});

async function loadAvailableItemsForPurchase() {
  if (
    !provider ||
    !currentAccount ||
    !buyItemsList ||
    !buyItemsStatus ||
    !buyItemTemplate
  )
    return;

  // Išvalome senus elementus nenaudodami innerHTML
  buyItemsList.replaceChildren();
  buyItemsStatus.textContent = "Loading available items...";

  try {
    const contract = new ethers.Contract(
      CONTRACT_ADDRESS,
      contractArtifact.abi,
      provider,
    );
    const nextId: bigint = await contract.kitaPrekesId();

    let hasItems = false;

    for (let id = 1n; id < nextId; id++) {
      const item = await contract.prekes(id);

      // Filtruojame: aktyvi prekė, likutis > 0, ir ne paties prisijungusio pardavėjo
      const isSeller =
        item.pardavejas.toLowerCase() === currentAccount.toLowerCase();
      if (!item.arAktyvus || item.likutis === 0n || isSeller) {
        continue;
      }

      hasItems = true;

      // Klonuojame HTML šabloną iš index.html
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

      // Užpildome tekstus per textContent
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

      // Pririšame pirkimo mygtuko įvykį tiesiai prie šios kortelės
      confirmBtnEl.addEventListener("click", async () => {
        const qty = BigInt(qtyInputEl.value || "0");

        if (qty <= 0n || qty > item.likutis) {
          alert(`Please enter a valid quantity between 1 and ${item.likutis}.`);
          return;
        }

        const totalWei = item.kainaWei * qty + item.pristatymoKainaWei;

        buyDialog?.close();

        await executeTransaction((contract) =>
          contract.sukurtiUzsakyma([{ prekesId: item.id, kiekis: qty }], {
            value: totalWei,
          }),
        );
      });

      buyItemsList.appendChild(clone);
    }

    buyItemsStatus.textContent = hasItems
      ? ""
      : "No items available from other sellers right now.";
  } catch (err) {
    console.error("Failed to load available items:", err);
    buyItemsStatus.textContent = "Error loading items from contract.";
  }
}

const confirmOrdersBtn = document.getElementById("btn-confirm-orders");
const confirmOrdersDialog = document.getElementById("confirm-orders-dialog") as HTMLDialogElement | null;
const closeConfirmOrdersBtn = document.getElementById("btn-close-confirm-orders");
const confirmOrdersList = document.getElementById("confirm-orders-list");
const confirmOrdersStatus = document.getElementById("confirm-orders-status");
const confirmOrderTemplate = document.getElementById("confirm-order-template") as HTMLTemplateElement | null;

confirmOrdersBtn?.addEventListener("click", async () => {
  if (!confirmOrdersDialog) return;
  confirmOrdersDialog.showModal();
  await loadSellerOrdersToConfirm();
});

closeConfirmOrdersBtn?.addEventListener("click", () => {
  confirmOrdersDialog?.close();
});

async function loadSellerOrdersToConfirm() {
  if (!provider || !currentAccount || !confirmOrdersList || !confirmOrdersStatus || !confirmOrderTemplate) return;

  confirmOrdersList.replaceChildren();
  confirmOrdersStatus.textContent = "Loading your incoming orders...";

  try {
    const contract = new ethers.Contract(CONTRACT_ADDRESS, contractArtifact.abi, provider);
    const nextOrderId: bigint = await contract.kitoUzsakymoId();

    let foundOrders = false;

    for (let id = 1n; id < nextOrderId; id++) {
      const order = await contract.uzsakymai(id);

      // Filtruojame tik tuos užsakymus, kur prisijungęs vartotojas yra pardavėjas
      if (order.pardavejas.toLowerCase() !== currentAccount.toLowerCase()) {
        continue;
      }

      const statusIndex = Number(order.statusas);
      if (statusIndex !== 0) continue; //rodo tik tuos, kurie laukia patvirtinimo

      foundOrders = true;

      const orderItems = await contract.gautiUzsakymoPrekes(id);
      const itemsSummary: string[] = [];
      for (const itemEntry of orderItems) {
        const prekeInfo = await contract.prekes(itemEntry.prekesId);
        itemsSummary.push(`${prekeInfo.pavadinimas} (x${itemEntry.kiekis})`);
      }

      const clone = confirmOrderTemplate.content.cloneNode(true) as DocumentFragment;

      const titleEl = clone.querySelector(".order-title") as HTMLElement;
      const statusEl = clone.querySelector(".order-status") as HTMLElement;
      const totalEl = clone.querySelector(".order-total") as HTMLElement;
      const deliveryEl = clone.querySelector(".order-delivery") as HTMLElement;
      const itemsEl = clone.querySelector(".order-items") as HTMLElement;
      const buyerEl = clone.querySelector(".order-buyer") as HTMLElement;
      const actionBoxEl = clone.querySelector(".confirm-action-box") as HTMLElement;
      const courierInputEl = clone.querySelector(".courier-input") as HTMLInputElement;
      const submitBtnEl = clone.querySelector(".btn-submit-confirm") as HTMLButtonElement;

      const totalPaidWei = order.sumaWei + order.pristatymoKainaWei;

      titleEl.textContent = `Order #${order.id}`;
      itemsEl.textContent = `Items: ${itemsSummary.join(", ")}`;
      statusEl.textContent = STATUS_NAMES[statusIndex] || `Unknown (${statusIndex})`;
      totalEl.textContent = `${ethers.formatEther(totalPaidWei)} ETH`;
      deliveryEl.textContent = `${ethers.formatEther(order.pristatymoKainaWei)} ETH`;
      buyerEl.textContent = `Buyer: ${order.pirkejas}`;
      

      // Patvirtinti ir paskirti kurjerį galima tik tada, kai statusas yra 0 (Sumoketa)
      if (statusIndex === 0) {
        submitBtnEl.addEventListener("click", async () => {
          const courierAddress = courierInputEl.value.trim();

          // Patikriname, ar adresas validus ir ar kurjeris nėra pats pardavėjas/pirkėjas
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

          confirmOrdersDialog?.close();

          await executeTransaction((contract) =>
            contract.patvirtintiUzsakyma(order.id, courierAddress)
          );
        });
      } else {
        // Jei užsakymas jau patvirtintas, pristatytas ar atšauktas – paslepiame įvedimo laukelį
        actionBoxEl.style.display = "none";
      }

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

const myOrdersBtn = document.getElementById("btn-my-orders");
const myOrdersDialog = document.getElementById("my-orders-dialog") as HTMLDialogElement | null;
const closeMyOrdersBtn = document.getElementById("btn-close-my-orders");
const myOrdersList = document.getElementById("my-orders-list");
const myOrdersStatus = document.getElementById("my-orders-status");
const myOrderTemplate = document.getElementById("my-order-template") as HTMLTemplateElement | null;

myOrdersBtn?.addEventListener("click", async () => {
  if (!myOrdersDialog) return;
  myOrdersDialog.showModal();
  await loadMyOrders();
});

closeMyOrdersBtn?.addEventListener("click", () => {
  myOrdersDialog?.close();
});

async function loadMyOrders() {
  if (!provider || !currentAccount || !myOrdersList || !myOrdersStatus || !myOrderTemplate) return;

  myOrdersList.replaceChildren();
  myOrdersStatus.textContent = "Loading your orders...";

  try {
    const contract = new ethers.Contract(CONTRACT_ADDRESS, contractArtifact.abi, provider);
    const nextOrderId: bigint = await contract.kitoUzsakymoId();
    const latestBlock = await provider.getBlock("latest");
    const currentTimestamp = BigInt(latestBlock?.timestamp ?? Math.floor(Date.now() / 1000));

    let foundOrders = false;

    for (let id = 1n; id < nextOrderId; id++) {
      const order = await contract.uzsakymai(id);

      // Filtruojame tik prisijungusio pirkėjo užsakymus
      if (order.pirkejas.toLowerCase() !== currentAccount.toLowerCase()) {
        continue;
      }

      foundOrders = true;
      const statusIndex = Number(order.statusas);
      const totalPaidWei = order.sumaWei + order.pristatymoKainaWei;

      // Nuskaitome užsakytas prekes iš sutarties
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

      const confirmReceiptBtn = clone.querySelector(".btn-confirm-receipt") as HTMLButtonElement;
      const cancelOrderBtn = clone.querySelector(".btn-cancel-order") as HTMLButtonElement;
      const refundDeadlineBtn = clone.querySelector(".btn-refund-deadline") as HTMLButtonElement;

      titleEl.textContent = `Order #${order.id}`;
      statusEl.textContent = STATUS_NAMES[statusIndex] || `Unknown (${statusIndex})`;
      totalEl.textContent = `${ethers.formatEther(totalPaidWei)} ETH`;
      deliveryEl.textContent = `${ethers.formatEther(order.pristatymoKainaWei)} ETH`;
      sellerEl.textContent = `Seller: ${order.pardavejas}`;
      courierEl.textContent =
        order.kurjeris === ethers.ZeroAddress
          ? "Courier: Not assigned yet"
          : `Courier: ${order.kurjeris}`;
      itemsEl.textContent = `Items: ${itemsSummary.join(", ")}`;

      // Pagal nutylėjimą visi mygtukai yra išjungti (pilki)
      confirmReceiptBtn.disabled = true;
      cancelOrderBtn.disabled = true;
      refundDeadlineBtn.disabled = true;

      // 1) Statusas == Sumoketa (0): galima atšaukti užsakymą, o jei praėjo patvirtinimo terminas – susigrąžinti lėšas
      if (statusIndex === 0) {
        cancelOrderBtn.disabled = false;
        cancelOrderBtn.addEventListener("click", async () => {
          myOrdersDialog?.close();
          await executeTransaction((c) => c.atsauktiUzsakyma(order.id));
        });

        if (currentTimestamp > order.patvirtinimoDeadline) {
          refundDeadlineBtn.disabled = false;
          refundDeadlineBtn.addEventListener("click", async () => {
            myOrdersDialog?.close();
            await executeTransaction((c) => c.susigrazintiDelTermino(order.id));
          });
        }
      }

      // 2) Statusas == Patvirtinta (1): jei praėjo pristatymo terminas – galima susigrąžinti lėšas
      if (statusIndex === 1 && currentTimestamp > order.pristatymoDeadline) {
        refundDeadlineBtn.disabled = false;
        refundDeadlineBtn.addEventListener("click", async () => {
          myOrdersDialog?.close();
          await executeTransaction((c) => c.susigrazintiDelTermino(order.id));
        });
      }

      // 3) Statusas == Pristatyta (2): pirkėjas gali patvirtinti prekės gavimą
      if (statusIndex === 2) {
        confirmReceiptBtn.disabled = false;
        confirmReceiptBtn.addEventListener("click", async () => {
          myOrdersDialog?.close();
          await executeTransaction((c) => c.patvirtintiGavima(order.id));
        });
      }

      myOrdersList.appendChild(clone);
    }

    myOrdersStatus.textContent = foundOrders
      ? ""
      : "You haven't placed any orders yet.";
  } catch (err) {
    console.error("Failed to load buyer orders:", err);
    myOrdersStatus.textContent = "Error loading your orders from contract.";
  }
}

const myListingsBtn = document.getElementById("btn-my-listings");
const myListingsDialog = document.getElementById("my-listings-dialog") as HTMLDialogElement | null;
const closeMyListingsBtn = document.getElementById("btn-close-my-listings");
const myListingsList = document.getElementById("my-listings-list");
const myListingsStatus = document.getElementById("my-listings-status");
const myListingTemplate = document.getElementById("my-listing-template") as HTMLTemplateElement | null;

myListingsBtn?.addEventListener("click", async () => {
  if (!myListingsDialog) return;
  myListingsDialog.showModal();
  await loadMyListings();
});

closeMyListingsBtn?.addEventListener("click", () => {
  myListingsDialog?.close();
});

async function loadMyListings() {
  if (!provider || !currentAccount || !myListingsList || !myListingsStatus || !myListingTemplate) return;

  myListingsList.replaceChildren();
  myListingsStatus.textContent = "Loading your listings...";

  try {
    const contract = new ethers.Contract(CONTRACT_ADDRESS, contractArtifact.abi, provider);
    const nextItemId: bigint = await contract.kitaPrekesId();

    let foundListings = false;

    for (let id = 1n; id < nextItemId; id++) {
      const item = await contract.prekes(id);

      // Filter only items posted by the connected seller
      if (item.pardavejas.toLowerCase() !== currentAccount.toLowerCase()) {
        continue;
      }

      foundListings = true;

      const clone = myListingTemplate.content.cloneNode(true) as DocumentFragment;

      const titleEl = clone.querySelector(".listing-title") as HTMLElement;
      const statusEl = clone.querySelector(".listing-status") as HTMLElement;
      const priceEl = clone.querySelector(".listing-price") as HTMLElement;
      const deliveryEl = clone.querySelector(".listing-delivery") as HTMLElement;
      const stockEl = clone.querySelector(".listing-stock") as HTMLElement;
      const deactivateBtn = clone.querySelector(".btn-deactivate-listing") as HTMLButtonElement;

      titleEl.textContent = `#${item.id} – ${item.pavadinimas}`;
      statusEl.textContent = item.arAktyvus ? "Active" : "Deactivated";
      priceEl.textContent = `${ethers.formatEther(item.kainaWei)} ETH`;
      deliveryEl.textContent = `${ethers.formatEther(item.pristatymoKainaWei)} ETH`;
      stockEl.textContent = item.likutis.toString();

      // Enable deactivate button only if the listing is currently active
      if (item.arAktyvus) {
        deactivateBtn.disabled = false;
        deactivateBtn.addEventListener("click", async () => {
          myListingsDialog?.close();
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

const myDeliveriesBtn = document.getElementById("btn-my-deliveries");
const myDeliveriesDialog = document.getElementById("my-deliveries-dialog") as HTMLDialogElement | null;
const closeMyDeliveriesBtn = document.getElementById("btn-close-my-deliveries");
const myDeliveriesList = document.getElementById("my-deliveries-list");
const myDeliveriesStatus = document.getElementById("my-deliveries-status");
const myDeliveryTemplate = document.getElementById("my-delivery-template") as HTMLTemplateElement | null;

myDeliveriesBtn?.addEventListener("click", async () => {
  if (!myDeliveriesDialog) return;
  myDeliveriesDialog.showModal();
  await loadMyDeliveries();
});

closeMyDeliveriesBtn?.addEventListener("click", () => {
  myDeliveriesDialog?.close();
});

async function loadMyDeliveries() {
  if (!provider || !currentAccount || !myDeliveriesList || !myDeliveriesStatus || !myDeliveryTemplate) return;

  myDeliveriesList.replaceChildren();
  myDeliveriesStatus.textContent = "Loading your assigned deliveries...";

  try {
    const contract = new ethers.Contract(CONTRACT_ADDRESS, contractArtifact.abi, provider);
    const nextOrderId: bigint = await contract.kitoUzsakymoId();

    let foundDeliveries = false;

    for (let id = 1n; id < nextOrderId; id++) {
      const order = await contract.uzsakymai(id);

      // Filtruojame tik tuos užsakymus, kuriuose prisijungęs vartotojas yra priskirtas kurjeris
      if (order.kurjeris.toLowerCase() !== currentAccount.toLowerCase()) {
        continue;
      }

      foundDeliveries = true;
      const statusIndex = Number(order.statusas);

      // Nuskaitome užsakytas prekes
      const orderItems = await contract.gautiUzsakymoPrekes(id);
      const itemsSummary: string[] = [];
      for (const itemEntry of orderItems) {
        const prekeInfo = await contract.prekes(itemEntry.prekesId);
        itemsSummary.push(`${prekeInfo.pavadinimas} (x${itemEntry.kiekis})`);
      }

      const clone = myDeliveryTemplate.content.cloneNode(true) as DocumentFragment;

      const titleEl = clone.querySelector(".delivery-title") as HTMLElement;
      const statusEl = clone.querySelector(".delivery-status") as HTMLElement;
      const feeEl = clone.querySelector(".delivery-fee") as HTMLElement;
      const sellerEl = clone.querySelector(".delivery-seller") as HTMLElement;
      const buyerEl = clone.querySelector(".delivery-buyer") as HTMLElement;
      const itemsEl = clone.querySelector(".delivery-items") as HTMLElement;
      const confirmDeliveryBtn = clone.querySelector(".btn-confirm-delivery") as HTMLButtonElement;

      titleEl.textContent = `Order #${order.id}`;
      statusEl.textContent = STATUS_NAMES[statusIndex] || `Unknown (${statusIndex})`;
      feeEl.textContent = `${ethers.formatEther(order.pristatymoKainaWei)} ETH`;
      sellerEl.textContent = `Pickup from (Seller): ${order.pardavejas}`;
      buyerEl.textContent = `Deliver to (Buyer): ${order.pirkejas}`;
      itemsEl.textContent = `Items: ${itemsSummary.join(", ")}`;

      // Patvirtinti pristatymą galima TIK tada, kai užsakymas yra patvirtintas pardavėjo (statusas == 1)
      if (statusIndex === 1) {
        confirmDeliveryBtn.disabled = false;
        confirmDeliveryBtn.addEventListener("click", async () => {
          myDeliveriesDialog?.close();
          await executeTransaction((c) => c.pazymetiPristatyta(order.id));
        });
      } else {
        confirmDeliveryBtn.disabled = true;
      }

      myDeliveriesList.appendChild(clone);
    }

    myDeliveriesStatus.textContent = foundDeliveries
      ? ""
      : "You have no deliveries assigned to your address.";
  } catch (err) {
    console.error("Failed to load courier deliveries:", err);
    myDeliveriesStatus.textContent = "Error loading deliveries from contract.";
  }
}

const expiredOrdersBanner = document.getElementById("expired-orders-banner");
const expiredOrdersList = document.getElementById("expired-orders-list");
const expiredOrderBtnTemplate = document.getElementById(
  "expired-order-btn-template",
) as HTMLTemplateElement | null;

async function checkExpiredDeliveredOrders() {
  if (
    !provider ||
    !currentAccount ||
    !expiredOrdersBanner ||
    !expiredOrdersList ||
    !expiredOrderBtnTemplate
  )
    return;

  expiredOrdersList.replaceChildren();
  expiredOrdersBanner.style.display = "none";

  try {
    const contract = new ethers.Contract(
      CONTRACT_ADDRESS,
      contractArtifact.abi,
      provider,
    );
    const nextOrderId: bigint = await contract.kitoUzsakymoId();
    const latestBlock = await provider.getBlock("latest");
    const currentTimestamp = BigInt(
      latestBlock?.timestamp ?? Math.floor(Date.now() / 1000),
    );

    let hasExpiredOrders = false;

    for (let id = 1n; id < nextOrderId; id++) {
      const order = await contract.uzsakymai(id);
      const statusIndex = Number(order.statusas);

      // Tikriname tik būseną Pristatyta (2)
      if (statusIndex !== 2) continue;

      // Tikriname, ar prisijungęs vartotojas yra pardavėjas arba kurjeris
      const isSeller =
        order.pardavejas.toLowerCase() === currentAccount.toLowerCase();
      const isCourier =
        order.kurjeris.toLowerCase() === currentAccount.toLowerCase();
      if (!isSeller && !isCourier) continue;

      // Tikriname, ar gavimo terminas jau pasibaigęs
      if (currentTimestamp > order.gavimoDeadline) {
        hasExpiredOrders = true;

        const clone = expiredOrderBtnTemplate.content.cloneNode(
          true,
        ) as DocumentFragment;
        const btnEl = clone.querySelector(
          ".btn-finalize-expired",
        ) as HTMLButtonElement;

        const totalReleaseWei = order.sumaWei + order.pristatymoKainaWei;
        btnEl.textContent = `Finalize Order #${order.id} (${ethers.formatEther(totalReleaseWei)} ETH)`;

        btnEl.addEventListener("click", async () => {
          await executeTransaction((c) => c.uzbaigtiDelTermino(order.id));
        });

        expiredOrdersList.appendChild(clone);
      }
    }

    if (hasExpiredOrders) {
      expiredOrdersBanner.style.display = "block";
    }
  } catch (err) {
    console.error("Failed to check expired delivered orders:", err);
  }
}

// Paleidžiame tikrinimą užsikrovus puslapiui
checkIfAlreadyConnected();
