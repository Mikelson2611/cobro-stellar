import { Keypair, TransactionBuilder } from "@stellar/stellar-sdk";
import { StellarWalletsKit } from "@creit.tech/stellar-wallets-kit/sdk";
import { defaultModules } from "@creit.tech/stellar-wallets-kit/modules/utils";
import { Networks as KitNetworks } from "@creit.tech/stellar-wallets-kit/types";
import { NET } from "./config";
import type { Signer } from "./chain";

export interface Wallet { address: string; kind: "kit" | "burner"; sign: Signer }
const BURNER_KEY = "cobro.burner." + NET.name;
const KIND_KEY = "cobro.wallet." + NET.name;
let kitReady = false;

function initKit() {
  if (kitReady) return;
  StellarWalletsKit.init({
    modules: defaultModules(),
    network: NET.name === "mainnet" ? KitNetworks.PUBLIC : KitNetworks.TESTNET,
  });
  kitReady = true;
}

const kitSigner: Signer = async (txXdr) => {
  const { address } = await StellarWalletsKit.getAddress();
  const { signedTxXdr } = await StellarWalletsKit.signTransaction(txXdr, { networkPassphrase: NET.passphrase, address });
  return signedTxXdr;
};

/** Connect any Stellar wallet (Varial/Freighter, xBull, Lobstr, Albedo, Hana, Ledger, WalletConnect...). */
export async function connectKit(): Promise<Wallet> {
  initKit();
  const { address } = await StellarWalletsKit.authModal();
  localStorage.setItem(KIND_KEY, "kit");
  return { address, kind: "kit", sign: kitSigner };
}

/**
 * Testnet-only browser wallet: a key generated and kept in this browser, funded by Friendbot.
 * Lets anyone try the full flow without installing an extension. Never available on mainnet.
 */
export async function connectBurner(): Promise<Wallet> {
  if (NET.name !== "testnet" || !NET.friendbot) throw new Error("Browser wallet is testnet-only");
  let secret = localStorage.getItem(BURNER_KEY);
  let kp: Keypair;
  if (!secret) {
    kp = Keypair.random();
    const r = await fetch(`${NET.friendbot}?addr=${kp.publicKey()}`);
    if (!r.ok) throw new Error("Friendbot funding failed, try again");
    localStorage.setItem(BURNER_KEY, kp.secret());
  } else kp = Keypair.fromSecret(secret);
  localStorage.setItem(KIND_KEY, "burner");
  return {
    address: kp.publicKey(), kind: "burner",
    sign: async (txXdr) => { const tx = TransactionBuilder.fromXDR(txXdr, NET.passphrase); tx.sign(kp); return tx.toXDR(); },
  };
}

export async function restore(): Promise<Wallet | null> {
  const kind = localStorage.getItem(KIND_KEY);
  try {
    if (kind === "burner" && localStorage.getItem(BURNER_KEY)) return await connectBurner();
    if (kind === "kit") {
      initKit();
      const { address } = await StellarWalletsKit.getAddress();
      if (address) return { address, kind: "kit", sign: kitSigner };
    }
  } catch { /* not connected */ }
  return null;
}

export async function disconnect() {
  localStorage.removeItem(KIND_KEY);
  if (kitReady) await StellarWalletsKit.disconnect().catch(() => {});
}
