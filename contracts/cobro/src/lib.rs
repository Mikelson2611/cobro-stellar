#![no_std]
//! Cobro — on-chain invoices and payment links for Stellar.
//!
//! A merchant creates an invoice (token, amount, memo). Anyone with the link can pay it.
//! Two modes:
//! * Direct: funds go straight to the merchant when paid.
//! * Escrow (buyer protection): funds are held by this contract until the buyer releases them,
//!   the merchant refunds them, or the review window ends and the merchant claims them.
//!
//! Works with any Stellar Asset Contract (USDC, EURC, XLM, ...) or SEP-41 token.

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, panic_with_error, token,
    Address, Env, String, Vec,
};

const DAY_LEDGERS: u32 = 17_280; // ~5s ledgers
const TTL_THRESHOLD: u32 = 30 * DAY_LEDGERS;
const TTL_EXTEND: u32 = 180 * DAY_LEDGERS;
const MAX_MEMO_LEN: u32 = 140;
const MAX_REVIEW_SECS: u64 = 90 * 24 * 3600;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    NotFound = 1,
    InvalidAmount = 2,
    NotOpen = 3,
    NotEscrowed = 4,
    NotPayer = 5,
    ReviewWindowActive = 6,
    MemoTooLong = 7,
    InvalidReviewWindow = 8,
    SelfPayment = 9,
    Expired = 10,
    InvalidArbiter = 11,
    NoArbiter = 12,
    NotDisputed = 13,
    ReviewWindowOver = 14,
    InvalidSplit = 15,
}

#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Status {
    Open = 0,
    Paid = 1,
    Escrowed = 2,
    Released = 3,
    Refunded = 4,
    Cancelled = 5,
    /// Buyer opened a dispute during the review window; funds frozen until the arbiter decides.
    Disputed = 6,
    /// Arbiter split the escrow between buyer and seller.
    Resolved = 7,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Invoice {
    pub id: u64,
    pub merchant: Address,
    pub token: Address,
    pub amount: i128,
    pub memo: String,
    /// 0 = direct payment, >0 = escrow with this many seconds of buyer review after payment.
    pub review_secs: u64,
    /// Unix timestamp after which the invoice can no longer be paid. 0 = never expires.
    pub expires_at: u64,
    pub status: Status,
    pub payer: Option<Address>,
    pub created_at: u64,
    pub paid_at: u64,
    /// Optional neutral third party who can settle a dispute on an escrow invoice.
    pub arbiter: Option<Address>,
    /// Share of the escrow refunded to the buyer by the arbiter, in basis points (only for Resolved).
    pub refund_bps: u32,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Count,
    Invoice(u64),
    Merchant(Address),
    Payer(Address),
    Arbiter(Address),
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct InvoiceCreated {
    #[topic]
    pub merchant: Address,
    pub id: u64,
    pub amount: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct InvoicePaid {
    #[topic]
    pub merchant: Address,
    pub id: u64,
    pub payer: Address,
    pub amount: i128,
    pub escrowed: bool,
}

/// Emitted whenever an invoice changes state after payment (released, claimed, refunded, cancelled).
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct InvoiceSettled {
    #[topic]
    pub merchant: Address,
    pub id: u64,
    pub status: Status,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct InvoiceDisputed {
    #[topic]
    pub merchant: Address,
    #[topic]
    pub arbiter: Address,
    pub id: u64,
}

#[contract]
pub struct Cobro;

fn load(env: &Env, id: u64) -> Invoice {
    let key = DataKey::Invoice(id);
    match env.storage().persistent().get::<DataKey, Invoice>(&key) {
        Some(inv) => {
            env.storage().persistent().extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND);
            inv
        }
        None => panic_with_error!(env, Error::NotFound),
    }
}

fn save(env: &Env, inv: &Invoice) {
    let key = DataKey::Invoice(inv.id);
    env.storage().persistent().set(&key, inv);
    env.storage().persistent().extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND);
}

fn push_index(env: &Env, key: DataKey, id: u64) {
    let mut ids: Vec<u64> = env.storage().persistent().get(&key).unwrap_or(Vec::new(env));
    ids.push_back(id);
    env.storage().persistent().set(&key, &ids);
    env.storage().persistent().extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND);
}

fn page(env: &Env, key: DataKey, start: u32, limit: u32) -> Vec<Invoice> {
    let ids: Vec<u64> = env.storage().persistent().get(&key).unwrap_or(Vec::new(env));
    let mut out = Vec::new(env);
    let len = ids.len();
    // newest first
    let mut i = start;
    while i < len && out.len() < limit {
        let id = ids.get(len - 1 - i).unwrap();
        out.push_back(load(env, id));
        i += 1;
    }
    out
}

#[contractimpl]
impl Cobro {
    /// Create an invoice / payment link. Returns its id.
    pub fn create(
        env: Env,
        merchant: Address,
        token: Address,
        amount: i128,
        memo: String,
        review_secs: u64,
        expires_at: u64,
        arbiter: Option<Address>,
    ) -> u64 {
        merchant.require_auth();
        if amount <= 0 {
            panic_with_error!(&env, Error::InvalidAmount);
        }
        if memo.len() > MAX_MEMO_LEN {
            panic_with_error!(&env, Error::MemoTooLong);
        }
        if review_secs > MAX_REVIEW_SECS {
            panic_with_error!(&env, Error::InvalidReviewWindow);
        }
        if let Some(a) = &arbiter {
            if review_secs == 0 || *a == merchant {
                panic_with_error!(&env, Error::InvalidArbiter);
            }
        }
        let id: u64 = env.storage().instance().get(&DataKey::Count).unwrap_or(0u64) + 1;
        env.storage().instance().set(&DataKey::Count, &id);
        env.storage().instance().extend_ttl(TTL_THRESHOLD, TTL_EXTEND);

        let inv = Invoice {
            id,
            merchant: merchant.clone(),
            token,
            amount,
            memo,
            review_secs,
            expires_at,
            status: Status::Open,
            payer: None,
            created_at: env.ledger().timestamp(),
            paid_at: 0,
            arbiter: arbiter.clone(),
            refund_bps: 0,
        };
        save(&env, &inv);
        if let Some(a) = arbiter {
            push_index(&env, DataKey::Arbiter(a), id);
        }
        push_index(&env, DataKey::Merchant(merchant.clone()), id);
        InvoiceCreated { merchant, id, amount }.publish(&env);
        id
    }

    /// Pay an open invoice. Direct invoices go straight to the merchant; escrow invoices are held.
    pub fn pay(env: Env, id: u64, payer: Address) -> Status {
        payer.require_auth();
        let mut inv = load(&env, id);
        if inv.status != Status::Open {
            panic_with_error!(&env, Error::NotOpen);
        }
        if payer == inv.merchant || Some(payer.clone()) == inv.arbiter {
            panic_with_error!(&env, Error::SelfPayment);
        }
        let now = env.ledger().timestamp();
        if inv.expires_at != 0 && now > inv.expires_at {
            panic_with_error!(&env, Error::Expired);
        }
        let client = token::Client::new(&env, &inv.token);
        if inv.review_secs == 0 {
            client.transfer(&payer, &inv.merchant, &inv.amount);
            inv.status = Status::Paid;
        } else {
            client.transfer(&payer, &env.current_contract_address(), &inv.amount);
            inv.status = Status::Escrowed;
        }
        inv.payer = Some(payer.clone());
        inv.paid_at = now;
        save(&env, &inv);
        push_index(&env, DataKey::Payer(payer.clone()), id);
        InvoicePaid { merchant: inv.merchant.clone(), id, payer, amount: inv.amount, escrowed: inv.status == Status::Escrowed }.publish(&env);
        inv.status
    }

    /// Buyer confirms delivery: escrowed funds go to the merchant.
    pub fn release(env: Env, id: u64) {
        let mut inv = load(&env, id);
        if inv.status != Status::Escrowed && inv.status != Status::Disputed {
            panic_with_error!(&env, Error::NotEscrowed);
        }
        let payer = inv.payer.clone().unwrap();
        payer.require_auth();
        token::Client::new(&env, &inv.token).transfer(
            &env.current_contract_address(),
            &inv.merchant,
            &inv.amount,
        );
        inv.status = Status::Released;
        save(&env, &inv);
        InvoiceSettled { merchant: inv.merchant.clone(), id, status: inv.status }.publish(&env);
    }

    /// Merchant claims escrowed funds after the buyer review window has passed without a release.
    pub fn claim(env: Env, id: u64) {
        let mut inv = load(&env, id);
        if inv.status != Status::Escrowed {
            panic_with_error!(&env, Error::NotEscrowed);
        }
        inv.merchant.require_auth();
        if env.ledger().timestamp() < inv.paid_at + inv.review_secs {
            panic_with_error!(&env, Error::ReviewWindowActive);
        }
        token::Client::new(&env, &inv.token).transfer(
            &env.current_contract_address(),
            &inv.merchant,
            &inv.amount,
        );
        inv.status = Status::Released;
        save(&env, &inv);
        InvoiceSettled { merchant: inv.merchant.clone(), id, status: inv.status }.publish(&env);
    }

    /// Merchant refunds an escrowed payment back to the buyer (e.g. order could not be delivered).
    pub fn refund(env: Env, id: u64) {
        let mut inv = load(&env, id);
        if inv.status != Status::Escrowed && inv.status != Status::Disputed {
            panic_with_error!(&env, Error::NotEscrowed);
        }
        inv.merchant.require_auth();
        let payer = inv.payer.clone().unwrap();
        token::Client::new(&env, &inv.token).transfer(
            &env.current_contract_address(),
            &payer,
            &inv.amount,
        );
        inv.status = Status::Refunded;
        save(&env, &inv);
        InvoiceSettled { merchant: inv.merchant.clone(), id, status: inv.status }.publish(&env);
    }

    /// Merchant cancels an invoice that has not been paid yet.
    pub fn cancel(env: Env, id: u64) {
        let mut inv = load(&env, id);
        if inv.status != Status::Open {
            panic_with_error!(&env, Error::NotOpen);
        }
        inv.merchant.require_auth();
        inv.status = Status::Cancelled;
        save(&env, &inv);
        InvoiceSettled { merchant: inv.merchant.clone(), id, status: inv.status }.publish(&env);
    }

    /// Buyer opens a dispute during the review window. Requires an arbiter on the invoice.
    /// Freezes the funds: the seller can no longer claim; the seller can still refund and the buyer can still release.
    pub fn dispute(env: Env, id: u64) {
        let mut inv = load(&env, id);
        if inv.status != Status::Escrowed {
            panic_with_error!(&env, Error::NotEscrowed);
        }
        let arbiter = match inv.arbiter.clone() {
            Some(a) => a,
            None => panic_with_error!(&env, Error::NoArbiter),
        };
        inv.payer.clone().unwrap().require_auth();
        if env.ledger().timestamp() >= inv.paid_at + inv.review_secs {
            panic_with_error!(&env, Error::ReviewWindowOver);
        }
        inv.status = Status::Disputed;
        save(&env, &inv);
        InvoiceDisputed { merchant: inv.merchant.clone(), arbiter, id }.publish(&env);
    }

    /// Arbiter settles a dispute: refund_bps / 10000 of the escrow goes back to the buyer, the rest to the seller.
    pub fn resolve(env: Env, id: u64, refund_bps: u32) {
        let mut inv = load(&env, id);
        if inv.status != Status::Disputed {
            panic_with_error!(&env, Error::NotDisputed);
        }
        if refund_bps > 10_000 {
            panic_with_error!(&env, Error::InvalidSplit);
        }
        inv.arbiter.clone().unwrap().require_auth();
        let to_buyer = inv.amount * refund_bps as i128 / 10_000;
        let to_seller = inv.amount - to_buyer;
        let client = token::Client::new(&env, &inv.token);
        let me = env.current_contract_address();
        if to_buyer > 0 {
            client.transfer(&me, &inv.payer.clone().unwrap(), &to_buyer);
        }
        if to_seller > 0 {
            client.transfer(&me, &inv.merchant, &to_seller);
        }
        inv.status = Status::Resolved;
        inv.refund_bps = refund_bps;
        save(&env, &inv);
        InvoiceSettled { merchant: inv.merchant.clone(), id, status: inv.status }.publish(&env);
    }

    pub fn get(env: Env, id: u64) -> Invoice {
        load(&env, id)
    }

    pub fn count(env: Env) -> u64 {
        env.storage().instance().get(&DataKey::Count).unwrap_or(0u64)
    }

    /// Invoices created by a merchant, newest first.
    pub fn by_merchant(env: Env, merchant: Address, start: u32, limit: u32) -> Vec<Invoice> {
        page(&env, DataKey::Merchant(merchant), start, limit.min(50))
    }

    /// Invoices where an address is the arbiter, newest first.
    pub fn by_arbiter(env: Env, arbiter: Address, start: u32, limit: u32) -> Vec<Invoice> {
        page(&env, DataKey::Arbiter(arbiter), start, limit.min(50))
    }

    /// Invoices paid by an address, newest first.
    pub fn by_payer(env: Env, payer: Address, start: u32, limit: u32) -> Vec<Invoice> {
        page(&env, DataKey::Payer(payer), start, limit.min(50))
    }
}

#[cfg(test)]
mod test;
