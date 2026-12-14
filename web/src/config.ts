import { Networks } from "@stellar/stellar-sdk";

export type NetworkName = "testnet" | "mainnet";
export interface TokenInfo { symbol: string; contract: string; decimals: number; classic?: { code: string; issuer: string } }
export interface NetConfig {
  name: NetworkName; passphrase: string; rpcUrl: string; horizonUrl: string; explorer: string;
  contractId: string; readAccount: string; tokens: TokenInfo[]; friendbot?: string;
}

const TESTNET: NetConfig = {
  name: "testnet",
  passphrase: Networks.TESTNET,
  rpcUrl: "https://soroban-testnet.stellar.org",
  horizonUrl: "https://horizon-testnet.stellar.org",
  explorer: "https://stellar.expert/explorer/testnet",
  contractId: import.meta.env.VITE_CONTRACT_ID ?? "CCWF6GA3A7FDNL3KMU3ZRPGOCZXLT7Z6D3427IUFQO45TWKGPSZLX4EC",
  // Any existing account works as the source for read-only simulations.
  readAccount: "GCIQ6BFOKLYQWWJD2MC4MILXBVRL5HOHZQIZZOWM2XKAZHGNBV7IO7P7",
  friendbot: "https://friendbot.stellar.org",
  tokens: [
    { symbol: "USDC", contract: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA", decimals: 7,
      classic: { code: "USDC", issuer: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5" } },
    { symbol: "XLM", contract: "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC", decimals: 7 },
  ],
};

const MAINNET: NetConfig = {
  name: "mainnet",
  passphrase: Networks.PUBLIC,
  rpcUrl: import.meta.env.VITE_RPC_URL ?? "https://mainnet.sorobanrpc.com",
  horizonUrl: "https://horizon.stellar.org",
  explorer: "https://stellar.expert/explorer/public",
  contractId: import.meta.env.VITE_CONTRACT_ID ?? "",
  readAccount: import.meta.env.VITE_READ_ACCOUNT ?? "",
  tokens: [
    { symbol: "USDC", contract: "CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75", decimals: 7,
      classic: { code: "USDC", issuer: "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN" } },
    { symbol: "XLM", contract: "CAS3J7GYLGXMF6TDJBBYYSE3HQ6BBSMLNUQ34T6TZMYMW2EVH34XOWMA", decimals: 7 },
  ],
};

export const NET: NetConfig = import.meta.env.VITE_NETWORK === "mainnet" ? MAINNET : TESTNET;
export const tokenByContract = (c: string): TokenInfo =>
  NET.tokens.find((t) => t.contract === c) ?? { symbol: c.slice(0, 4) + "…" + c.slice(-4), contract: c, decimals: 7 };
