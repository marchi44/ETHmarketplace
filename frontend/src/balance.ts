import { ethers } from "ethers";
import {
  provider,
  currentAccount,
  getReadContract,
  executeTransaction,
  isTransactionPending,
} from "./wallet";
import { formatErrorMessage, showError } from "./ui";

export async function updateWithdrawableBalance() {
  const withdrawBalanceEl = document.getElementById("withdrawable-balance");
  const withdrawBtn = document.getElementById(
    "btn-withdraw",
  ) as HTMLButtonElement | null;

  if (!provider || !currentAccount || !withdrawBalanceEl || !withdrawBtn) return;

  try {
    const contract = getReadContract();
    const balanceWei: bigint = await contract.likuciaiAtsiemimui(currentAccount);

    withdrawBalanceEl.textContent = `${ethers.formatEther(balanceWei)} ETH`;
    withdrawBtn.disabled = isTransactionPending || balanceWei === 0n;
  } catch (err) {
    showError(
      formatErrorMessage(err, "Failed to load withdrawable balance from contract."),
    );
    console.error("Failed to fetch withdrawable balance:", err);
  }
}

export async function checkExpiredDeliveredOrders() {
  const expiredOrdersBanner = document.getElementById("expired-orders-banner");
  const expiredOrdersList = document.getElementById("expired-orders-list");
  const expiredOrderBtnTemplate = document.getElementById(
    "expired-order-btn-template",
  ) as HTMLTemplateElement | null;

  if (
    !provider ||
    !currentAccount ||
    !expiredOrdersBanner ||
    !expiredOrdersList ||
    !expiredOrderBtnTemplate
  ) {
    return;
  }

  expiredOrdersList.replaceChildren();
  expiredOrdersBanner.style.display = "none";

  try {
    const contract = getReadContract();
    const nextOrderId: bigint = await contract.kitoUzsakymoId();
    const latestBlock = await provider.getBlock("latest");
    const currentTimestamp = BigInt(
      latestBlock?.timestamp ?? Math.floor(Date.now() / 1000),
    );

    let hasExpiredOrders = false;

    for (let id = 1n; id < nextOrderId; id++) {
      const order = await contract.uzsakymai(id);
      if (Number(order.statusas) !== 2) continue;

      const isSeller =
        order.pardavejas.toLowerCase() === currentAccount.toLowerCase();
      const isCourier =
        order.kurjeris.toLowerCase() === currentAccount.toLowerCase();
      if (!isSeller && !isCourier) continue;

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
        btnEl.disabled = isTransactionPending;

        btnEl.addEventListener("click", async () => {
          await executeTransaction(
            (c) => c.uzbaigtiDelTermino(order.id),
            btnEl,
          );
        });

        expiredOrdersList.appendChild(clone);
      }
    }

    if (hasExpiredOrders) {
      expiredOrdersBanner.style.display = "block";
    }
  } catch (err) {
    showError(
      formatErrorMessage(err, "Failed to check expired delivered orders."),
    );
    console.error("Failed to check expired delivered orders:", err);
  }
}

export function initBalanceUI() {
  const withdrawBtn = document.getElementById(
    "btn-withdraw",
  ) as HTMLButtonElement | null;
  withdrawBtn?.addEventListener("click", async () => {
    await executeTransaction((c) => c.atsiimtiLesas(), withdrawBtn);
  });
}
