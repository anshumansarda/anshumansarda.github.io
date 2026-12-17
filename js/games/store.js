// localStorage that never throws (private mode, blocked storage, etc.)
export const store = {
  get(key, fallback) {
    try {
      const v = localStorage.getItem("as:" + key);
      return v === null ? fallback : JSON.parse(v);
    } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem("as:" + key, JSON.stringify(value)); } catch {}
  },
};

// Shared chip bank for Blackjack and Roulette. Everyone starts with 1000;
// banks from before this was raised get topped up once.
export const START_CHIPS = 1000;
export function loadBank() {
  let bank = store.get("bj-bank", START_CHIPS);
  if (!store.get("bank-v2", false)) {
    bank = Math.max(bank, START_CHIPS);
    store.set("bj-bank", bank);
    store.set("bank-v2", true);
  }
  return bank;
}
