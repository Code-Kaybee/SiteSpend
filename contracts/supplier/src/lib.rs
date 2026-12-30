#![no_std]

//! Ààlà binds a temporary Stellar smart-account rule to one XLM supplier.
//! Install this alongside the OpenZeppelin spending-limit policy on the same
//! rule. The smart account authenticates the worker and invokes both policies.

use soroban_sdk::{
    address_payload::AddressPayload, auth::Context, contract, contracterror, contractevent,
    contractimpl, contracttype, panic_with_error, symbol_short, Address, Bytes, Env, TryFromVal,
    Vec,
};
use stellar_accounts::{
    policies::Policy,
    smart_account::{ContextRule, ContextRuleType, Signer},
};

#[contract]
pub struct SupplierPolicy;

#[contracterror]
#[derive(Copy, Clone, Debug, PartialEq, Eq)]
#[repr(u32)]
pub enum PolicyError {
    WrongSupplier = 4101,
    InvalidTransfer = 4102,
    InvalidRule = 4103,
    InvalidSupplier = 4104,
    AlreadyInstalled = 4105,
    NotInstalled = 4106,
    WrongWorker = 4107,
}

#[contracttype]
struct Approval {
    supplier: Address,
    worker: Signer,
}

#[contractevent]
pub struct SupplierApproved {
    #[topic]
    pub smart_account: Address,
    pub context_rule_id: u32,
    pub supplier: Address,
}

#[contractevent]
pub struct SupplierRemoved {
    #[topic]
    pub smart_account: Address,
    pub context_rule_id: u32,
}

fn native_xlm(e: &Env) -> Address {
    // XDR Asset::Native is the four-byte zero discriminator. Deriving the
    // contract address here uses the host ledger's own network ID.
    e.deployer()
        .with_stellar_asset(Bytes::from_array(e, &[0; 4]))
        .deployed_address()
}

fn check_rule(e: &Env, rule: &ContextRule, token: &Address) {
    if !matches!(&rule.context_type, ContextRuleType::CallContract(addr) if addr == token)
        || rule.signers.len() != 1
        || rule
            .valid_until
            .is_none_or(|end| end < e.ledger().sequence())
    {
        panic_with_error!(e, PolicyError::InvalidRule);
    }
}

fn approval(e: &Env, rule_id: u32, account: &Address) -> Approval {
    e.storage()
        .persistent()
        .get(&(account, rule_id))
        .unwrap_or_else(|| panic_with_error!(e, PolicyError::NotInstalled))
}

#[contractimpl]
impl SupplierPolicy {
    /// Inspect the destination of an installed policy without signing.
    pub fn get_supplier(e: &Env, context_rule_id: u32, smart_account: Address) -> Address {
        approval(e, context_rule_id, &smart_account).supplier
    }
}

#[contractimpl]
impl Policy for SupplierPolicy {
    type AccountParams = Address;

    fn install(
        e: &Env,
        install_params: Address,
        context_rule: ContextRule,
        smart_account: Address,
    ) {
        smart_account.require_auth();
        check_rule(e, &context_rule, &native_xlm(e));
        let key = (&smart_account, context_rule.id);
        if e.storage().persistent().has(&key) {
            panic_with_error!(e, PolicyError::AlreadyInstalled);
        }

        let worker = context_rule.signers.get_unchecked(0);
        let Signer::External(_, public_key) = &worker else {
            panic_with_error!(e, PolicyError::InvalidRule);
        };
        if public_key.len() != 32 {
            panic_with_error!(e, PolicyError::InvalidRule);
        }
        // Use the address payload only to exclude the worker's own address.
        // The smart account is responsible for signer authentication.
        let Some(AddressPayload::AccountIdPublicKeyEd25519(destination)) =
            install_params.to_payload()
        else {
            panic_with_error!(e, PolicyError::InvalidSupplier);
        };
        if destination.as_bytes() == public_key || install_params == smart_account {
            panic_with_error!(e, PolicyError::InvalidSupplier);
        }

        let approved = Approval {
            supplier: install_params,
            worker,
        };
        e.storage().persistent().set(&key, &approved);
        SupplierApproved {
            smart_account,
            context_rule_id: context_rule.id,
            supplier: approved.supplier,
        }
        .publish(e);
    }

    fn enforce(
        e: &Env,
        context: Context,
        authenticated_signers: Vec<Signer>,
        context_rule: ContextRule,
        smart_account: Address,
    ) {
        smart_account.require_auth();
        let token = native_xlm(e);
        check_rule(e, &context_rule, &token);
        let approved = approval(e, context_rule.id, &smart_account);
        if authenticated_signers != context_rule.signers
            || context_rule.signers.get_unchecked(0) != approved.worker
        {
            panic_with_error!(e, PolicyError::WrongWorker);
        }

        let Context::Contract(call) = context else {
            panic_with_error!(e, PolicyError::InvalidTransfer);
        };
        if call.contract != token
            || call.fn_name != symbol_short!("transfer")
            || call.args.len() != 3
        {
            panic_with_error!(e, PolicyError::InvalidTransfer);
        }
        let (from, to, amount) = <(Address, Address, i128)>::try_from_val(e, &call.args.to_val())
            .unwrap_or_else(|_| panic_with_error!(e, PolicyError::InvalidTransfer));
        if from != smart_account || amount <= 0 {
            panic_with_error!(e, PolicyError::InvalidTransfer);
        }
        if to != approved.supplier {
            panic_with_error!(e, PolicyError::WrongSupplier);
        }
    }

    fn uninstall(e: &Env, context_rule: ContextRule, smart_account: Address) {
        smart_account.require_auth();
        // Cleanup remains possible after expiration or a change to the signer.
        let key = (&smart_account, context_rule.id);
        if !e.storage().persistent().has(&key) {
            panic_with_error!(e, PolicyError::NotInstalled);
        }
        e.storage().persistent().remove(&key);
        SupplierRemoved {
            smart_account,
            context_rule_id: context_rule.id,
        }
        .publish(e);
    }
}

#[cfg(test)]
mod test;
