#![cfg(test)]
use super::*;
use soroban_sdk::testutils::{Address as _, Ledger};
use soroban_sdk::{token, Address, Env, String};

struct Setup<'a> {
    env: Env,
    client: CobroClient<'a>,
    token: token::Client<'a>,
    merchant: Address,
    buyer: Address,
}

fn setup<'a>() -> Setup<'a> {
    let env = Env::default();
    env.mock_all_auths();
    let admin = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(admin);
    let token = token::Client::new(&env, &sac.address());
    let token_admin = token::StellarAssetClient::new(&env, &sac.address());
    let merchant = Address::generate(&env);
    let buyer = Address::generate(&env);
    token_admin.mint(&buyer, &1_000_0000000);
    let id = env.register(Cobro, ());
    let client = CobroClient::new(&env, &id);
    Setup { env, client, token, merchant, buyer }
}

#[test]
fn direct_payment_goes_to_merchant() {
    let s = setup();
    let memo = String::from_str(&s.env, "Curso de trading - acceso");
    let id = s.client.create(&s.merchant, &s.token.address, &250_0000000, &memo, &0, &0, &None);
    assert_eq!(id, 1);
    let st = s.client.pay(&id, &s.buyer);
    assert_eq!(st, Status::Paid);
    assert_eq!(s.token.balance(&s.merchant), 250_0000000);
    assert_eq!(s.token.balance(&s.buyer), 750_0000000);
    let inv = s.client.get(&id);
    assert_eq!(inv.payer, Some(s.buyer.clone()));
    assert_eq!(s.client.by_merchant(&s.merchant, &0, &10).len(), 1);
    assert_eq!(s.client.by_payer(&s.buyer, &0, &10).len(), 1);
}

#[test]
fn escrow_release_by_buyer() {
    let s = setup();
    let memo = String::from_str(&s.env, "Landing page");
    let id = s.client.create(&s.merchant, &s.token.address, &100_0000000, &memo, &86400, &0, &None);
    assert_eq!(s.client.pay(&id, &s.buyer), Status::Escrowed);
    assert_eq!(s.token.balance(&s.client.address), 100_0000000);
    assert_eq!(s.token.balance(&s.merchant), 0);
    s.client.release(&id);
    assert_eq!(s.token.balance(&s.merchant), 100_0000000);
    assert_eq!(s.client.get(&id).status, Status::Released);
}

#[test]
fn escrow_refund_by_merchant() {
    let s = setup();
    let memo = String::from_str(&s.env, "Pedido");
    let id = s.client.create(&s.merchant, &s.token.address, &40_0000000, &memo, &3600, &0, &None);
    s.client.pay(&id, &s.buyer);
    s.client.refund(&id);
    assert_eq!(s.token.balance(&s.buyer), 1_000_0000000);
    assert_eq!(s.client.get(&id).status, Status::Refunded);
}

#[test]
fn merchant_claims_after_review_window() {
    let s = setup();
    let memo = String::from_str(&s.env, "Bot");
    let id = s.client.create(&s.merchant, &s.token.address, &25_0000000, &memo, &3600, &0, &None);
    s.client.pay(&id, &s.buyer);
    assert!(s.client.try_claim(&id).is_err());
    s.env.ledger().with_mut(|l| l.timestamp += 3601);
    s.client.claim(&id);
    assert_eq!(s.token.balance(&s.merchant), 25_0000000);
}

#[test]
fn cannot_pay_twice_or_after_cancel_or_expiry() {
    let s = setup();
    let memo = String::from_str(&s.env, "x");
    let id = s.client.create(&s.merchant, &s.token.address, &1_0000000, &memo, &0, &0, &None);
    s.client.pay(&id, &s.buyer);
    assert!(s.client.try_pay(&id, &s.buyer).is_err());

    let id2 = s.client.create(&s.merchant, &s.token.address, &1_0000000, &memo, &0, &0, &None);
    s.client.cancel(&id2);
    assert!(s.client.try_pay(&id2, &s.buyer).is_err());

    let now = s.env.ledger().timestamp();
    let id3 = s.client.create(&s.merchant, &s.token.address, &1_0000000, &memo, &0, &(now + 10), &None);
    s.env.ledger().with_mut(|l| l.timestamp = now + 11);
    assert!(s.client.try_pay(&id3, &s.buyer).is_err());
}

#[test]
fn rejects_bad_input() {
    let s = setup();
    let memo = String::from_str(&s.env, "x");
    assert!(s.client.try_create(&s.merchant, &s.token.address, &0, &memo, &0, &0, &None).is_err());
    let id = s.client.create(&s.merchant, &s.token.address, &5, &memo, &0, &0, &None);
    assert!(s.client.try_pay(&id, &s.merchant).is_err());
    assert!(s.client.try_release(&id).is_err());
}

fn setup_arb<'a>(s: &Setup<'a>) -> (Address, u64) {
    let arb = Address::generate(&s.env);
    let memo = String::from_str(&s.env, "Freelance gig");
    let id = s.client.create(&s.merchant, &s.token.address, &100_0000000, &memo, &3600, &0, &Some(arb.clone()));
    s.client.pay(&id, &s.buyer);
    (arb, id)
}

#[test]
fn dispute_freezes_claim_and_arbiter_splits() {
    let s = setup();
    let (arb, id) = setup_arb(&s);
    s.client.dispute(&id);
    assert_eq!(s.client.get(&id).status, Status::Disputed);
    s.env.ledger().with_mut(|l| l.timestamp += 7200);
    assert!(s.client.try_claim(&id).is_err());
    s.client.resolve(&id, &2500); // 25% back to buyer
    assert_eq!(s.token.balance(&s.buyer), 900_0000000 + 25_0000000);
    assert_eq!(s.token.balance(&s.merchant), 75_0000000);
    let inv = s.client.get(&id);
    assert_eq!(inv.status, Status::Resolved);
    assert_eq!(inv.refund_bps, 2500);
    assert_eq!(s.client.by_arbiter(&arb, &0, &10).len(), 1);
}

#[test]
fn dispute_rules() {
    let s = setup();
    // no arbiter -> cannot dispute
    let memo = String::from_str(&s.env, "x");
    let id = s.client.create(&s.merchant, &s.token.address, &10, &memo, &3600, &0, &None);
    s.client.pay(&id, &s.buyer);
    assert!(s.client.try_dispute(&id).is_err());
    // arbiter needs escrow and must not be the merchant
    let arb = Address::generate(&s.env);
    assert!(s.client.try_create(&s.merchant, &s.token.address, &10, &memo, &0, &0, &Some(arb.clone())).is_err());
    assert!(s.client.try_create(&s.merchant, &s.token.address, &10, &memo, &60, &0, &Some(s.merchant.clone())).is_err());
    // dispute after window -> error; bad split -> error
    let (_a, id2) = setup_arb(&s);
    s.env.ledger().with_mut(|l| l.timestamp += 3601);
    assert!(s.client.try_dispute(&id2).is_err());
    let (_b, id3) = setup_arb(&s);
    s.client.dispute(&id3);
    assert!(s.client.try_resolve(&id3, &10_001).is_err());
    // seller can concede with a full refund while disputed
    s.client.refund(&id3);
    assert_eq!(s.client.get(&id3).status, Status::Refunded);
}
