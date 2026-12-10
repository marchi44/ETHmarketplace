import {
  initWalletListeners,
  checkIfAlreadyConnected,
  setStateRefreshCallback,
} from "./wallet";
import {
  initBalanceUI,
  updateWithdrawableBalance,
  checkExpiredDeliveredOrders,
} from "./balance";
import { initSellerUI } from "./seller";
import { initBuyerUI } from "./buyer";
import { initCourierUI } from "./courier";

// Atnaujiname balansą ir pradelstus užsakymus pasikeitus paskyrai ar įvykdžius transakciją
setStateRefreshCallback(async () => {
  await updateWithdrawableBalance();
  await checkExpiredDeliveredOrders();
});

// Inicializuojame visus sąsajos modulius
initWalletListeners();
initBalanceUI();
initSellerUI();
initBuyerUI();
initCourierUI();

// Tikriname, ar piniginė jau prijungta
checkIfAlreadyConnected();
