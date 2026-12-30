use super::*;
use soroban_sdk::{
    auth::ContractContext,
    testutils::{Address as _, Ledger},
    vec, BytesN, Error, IntoVal, String,
};

const WORKER: u8 = 7;

fn address(e: &Env, value: u8) -> Address {
    AddressPayload::AccountIdPublicKeyEd25519(BytesN::from_array(e, &[value; 32])).to_address(e)
}

fn rule(e: &Env) -> ContextRule {
    let worker = Signer::External(Address::generate(e), Bytes::from_array(e, &[WORKER; 32]));
    ContextRule {
        id: 1,
        context_type: ContextRuleType::CallContract(native_xlm(e)),
        name: String::from_str(e, "Yaba Heights"),
        signers: vec![e, worker],
        signer_ids: vec![e, 1],
        policies: vec![e],
        policy_ids: vec![e],
        valid_until: Some(200),
    }
}

fn transfer(e: &Env, from: &Address, to: &Address, amount: i128) -> ContractContext {
    ContractContext {
        contract: native_xlm(e),
        fn_name: symbol_short!("transfer"),
        args: (from, to, amount).into_val(e),
    }
}

fn client(e: &Env) -> SupplierPolicyClient<'_> {
    SupplierPolicyClient::new(e, &e.register(SupplierPolicy, ()))
}

fn error(code: PolicyError) -> Error {
    Error::from_contract_error(code as u32)
}

#[test]
fn native_asset_matches_the_known_testnet_contract() {
    let e = Env::default();
    let passphrase = Bytes::from_slice(&e, b"Test SDF Network ; September 2015");
    e.ledger()
        .set_network_id(e.crypto().sha256(&passphrase).to_array());
    // stellar contract id asset --asset native --network testnet
    assert_eq!(
        native_xlm(&e),
        Address::from_str(
            &e,
            "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC"
        )
    );
}

#[test]
fn equal_amount_is_only_authorized_for_selected_address() {
    let e = Env::default();
    e.mock_all_auths();
    let contract = client(&e);
    let job = rule(&e);
    let owner = Address::generate(&e);
    let supplier = address(&e, 2);
    contract.install(&supplier, &job, &owner);
    for rejected in [address(&e, 3), address(&e, WORKER)] {
        let payment = Context::Contract(transfer(&e, &owner, &rejected, 30_000_000));
        assert_eq!(
            contract.try_enforce(&payment, &job.signers, &job, &owner),
            Err(Ok(error(PolicyError::WrongSupplier)))
        );
    }
    let payment = Context::Contract(transfer(&e, &owner, &supplier, 30_000_000));
    contract.enforce(&payment, &job.signers, &job, &owner);
}

#[test]
fn installs_are_immutable_and_scoped_to_account_and_rule() {
    let e = Env::default();
    e.mock_all_auths();
    let contract = client(&e);
    let job = rule(&e);
    let owner = Address::generate(&e);
    let other = Address::generate(&e);
    let second_job = ContextRule {
        id: 2,
        ..job.clone()
    };
    let first = address(&e, 1);
    let second = address(&e, 2);
    contract.install(&first, &job, &owner);
    assert_eq!(
        contract.try_install(&second, &job, &owner),
        Err(Ok(error(PolicyError::AlreadyInstalled)))
    );
    contract.install(&second, &job, &other);
    contract.install(&second, &second_job, &owner);
    assert_eq!(contract.get_supplier(&job.id, &owner), first);
    contract.uninstall(&job, &owner);
    assert_eq!(
        contract.try_get_supplier(&job.id, &owner),
        Err(Ok(error(PolicyError::NotInstalled)))
    );
    let payment = Context::Contract(transfer(&e, &owner, &first, 1));
    assert_eq!(
        contract.try_enforce(&payment, &job.signers, &job, &owner),
        Err(Ok(error(PolicyError::NotInstalled)))
    );
    assert_eq!(contract.get_supplier(&job.id, &other), second);
    assert_eq!(contract.get_supplier(&second_job.id, &owner), second);
}

#[test]
fn rejects_wrong_token_function_source_amount_and_arguments() {
    let e = Env::default();
    e.mock_all_auths();
    let contract = client(&e);
    let job = rule(&e);
    let owner = Address::generate(&e);
    let dest = address(&e, 2);
    contract.install(&dest, &job, &owner);
    let valid = transfer(&e, &owner, &dest, 1);
    for call in [
        ContractContext {
            contract: Address::generate(&e),
            ..valid.clone()
        },
        ContractContext {
            fn_name: symbol_short!("approve"),
            ..valid.clone()
        },
        transfer(&e, &Address::generate(&e), &dest, 1),
        transfer(&e, &owner, &dest, 0),
        transfer(&e, &owner, &dest, -1),
        ContractContext {
            args: (&owner, &dest).into_val(&e),
            ..valid.clone()
        },
        ContractContext {
            args: (&owner, &dest, 1u32).into_val(&e),
            ..valid.clone()
        },
        ContractContext {
            args: (&owner, &dest, 1i128, 1i128).into_val(&e),
            ..valid
        },
    ] {
        assert_eq!(
            contract.try_enforce(&Context::Contract(call), &job.signers, &job, &owner),
            Err(Ok(error(PolicyError::InvalidTransfer)))
        );
    }
}

#[test]
fn requires_owner_authorization_for_entire_lifecycle() {
    let e = Env::default();
    let contract = client(&e);
    let job = rule(&e);
    let owner = Address::generate(&e);
    let dest = address(&e, 2);
    assert!(contract.try_install(&dest, &job, &owner).is_err());
    e.mock_all_auths();
    contract.install(&dest, &job, &owner);
    e.set_auths(&[]);
    let payment = Context::Contract(transfer(&e, &owner, &dest, 1));
    assert!(contract
        .try_enforce(&payment, &job.signers, &job, &owner)
        .is_err());
    assert!(contract.try_uninstall(&job, &owner).is_err());
    assert_eq!(contract.get_supplier(&job.id, &owner), dest);
}

#[test]
fn rejects_broad_rules_and_worker_as_supplier() {
    let e = Env::default();
    e.mock_all_auths();
    let contract = client(&e);
    let job = rule(&e);
    let owner = Address::generate(&e);
    let dest = address(&e, 2);
    for invalid in [
        ContextRule {
            context_type: ContextRuleType::Default,
            ..job.clone()
        },
        ContextRule {
            context_type: ContextRuleType::CallContract(Address::generate(&e)),
            ..job.clone()
        },
        ContextRule {
            valid_until: None,
            ..job.clone()
        },
        ContextRule {
            signers: vec![&e],
            ..job.clone()
        },
        ContextRule {
            signers: vec![
                &e,
                job.signers.first().unwrap(),
                rule(&e).signers.first().unwrap(),
            ],
            ..job.clone()
        },
        ContextRule {
            signers: vec![&e, Signer::External(Address::generate(&e), Bytes::new(&e))],
            ..job.clone()
        },
        ContextRule {
            signers: vec![&e, Signer::Delegated(Address::generate(&e))],
            ..job.clone()
        },
    ] {
        assert_eq!(
            contract.try_install(&dest, &invalid, &owner),
            Err(Ok(error(PolicyError::InvalidRule)))
        );
    }
    for invalid in [address(&e, WORKER), Address::generate(&e)] {
        assert_eq!(
            contract.try_install(&invalid, &job, &owner),
            Err(Ok(error(PolicyError::InvalidSupplier)))
        );
    }
}

#[test]
fn rejects_missing_or_replaced_worker_and_honors_last_ledger() {
    let e = Env::default();
    e.mock_all_auths();
    let contract = client(&e);
    let job = rule(&e);
    let owner = Address::generate(&e);
    let dest = address(&e, 2);
    contract.install(&dest, &job, &owner);
    let payment = Context::Contract(transfer(&e, &owner, &dest, 1));
    assert_eq!(
        contract.try_enforce(&payment, &vec![&e], &job, &owner),
        Err(Ok(error(PolicyError::WrongWorker)))
    );
    let new_worker = rule(&e);
    assert_eq!(
        contract.try_enforce(&payment, &new_worker.signers, &new_worker, &owner),
        Err(Ok(error(PolicyError::WrongWorker)))
    );
    e.ledger().set_sequence_number(200);
    contract.enforce(&payment, &job.signers, &job, &owner);
    e.ledger().set_sequence_number(201);
    assert_eq!(
        contract.try_enforce(&payment, &job.signers, &job, &owner),
        Err(Ok(error(PolicyError::InvalidRule)))
    );
    contract.uninstall(&job, &owner);
}

// Model the smart account's policy calls after worker authentication. Use the
// OpenZeppelin client ABI and limit implementation, with no auth mocks. A
// wrong destination must roll back even a limit charged earlier in the call.
mod composition {
    use super::*;
    use stellar_accounts::policies::{
        spending_limit::{self, SpendingLimitAccountParams, SpendingLimitError},
        PolicyClient,
    };

    #[contract]
    struct Limit;

    #[contractimpl]
    impl Limit {
        pub fn install(
            e: Env,
            params: SpendingLimitAccountParams,
            job: ContextRule,
            owner: Address,
        ) {
            spending_limit::install(&e, &params, &job, &owner);
        }
        pub fn enforce(
            e: Env,
            call: Context,
            signers: Vec<Signer>,
            job: ContextRule,
            owner: Address,
        ) {
            spending_limit::enforce(&e, &call, &signers, &job, &owner);
        }
    }

    #[contract]
    struct AccountHarness;

    #[contractimpl]
    impl AccountHarness {
        pub fn open(e: Env, job: ContextRule, dest: Address) {
            let owner = e.current_contract_address();
            let cap = SpendingLimitAccountParams {
                spending_limit: 50_000_000,
                period_ledgers: 720,
            };
            PolicyClient::new(&e, &job.policies.get_unchecked(0)).install(
                &cap.into_val(&e),
                &job,
                &owner,
            );
            PolicyClient::new(&e, &job.policies.get_unchecked(1)).install(
                &dest.into_val(&e),
                &job,
                &owner,
            );
        }
        pub fn check(e: Env, job: ContextRule, call: Context) {
            for policy in job.policies.iter() {
                PolicyClient::new(&e, &policy).enforce(
                    &call,
                    &job.signers,
                    &job,
                    &e.current_contract_address(),
                );
            }
        }
    }

    #[test]
    fn supplier_rejection_preserves_budget_and_approved_payments_accumulate() {
        let e = Env::default();
        // The host defaults to ledger zero. The rolling limit evicts entries
        // at or below its saturated zero cutoff, so start on a real ledger.
        e.ledger().set_sequence_number(100);
        let account = AccountHarnessClient::new(&e, &e.register(AccountHarness, ()));
        let job = ContextRule {
            policies: vec![&e, e.register(Limit, ()), e.register(SupplierPolicy, ())],
            policy_ids: vec![&e, 1, 2],
            ..rule(&e)
        };
        let supplier = address(&e, 2);
        account.open(&job, &supplier);
        let pay = |to: &Address, xlm: i128| {
            Context::Contract(transfer(&e, &account.address, to, xlm * 10_000_000))
        };
        assert_eq!(
            account.try_check(&job, &pay(&address(&e, 3), 3)),
            Err(Ok(error(PolicyError::WrongSupplier)))
        );
        account.check(&job, &pay(&supplier, 3));
        assert_eq!(
            account.try_check(&job, &pay(&supplier, 3)),
            Err(Ok(Error::from_contract_error(
                SpendingLimitError::SpendingLimitExceeded as u32
            )))
        );
        e.ledger().set_sequence_number(200);
        account.check(&job, &pay(&supplier, 2));
        assert_eq!(
            account.try_check(&job, &pay(&supplier, 1)),
            Err(Ok(Error::from_contract_error(
                SpendingLimitError::SpendingLimitExceeded as u32
            )))
        );
    }
}
