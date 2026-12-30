import { StrKey, scValToNative, type xdr } from '@stellar/stellar-sdk';

// The outer XLM transfer reports Auth/InvalidAction for many failures. Only
// accept the specific error emitted by the configured spending policy itself.
function policyDiagnostic(events: xdr.DiagnosticEvent[], policy: string, code: 3221 | 4101) {
  return events.find(({ event }) => {
    if (!event.contractId || StrKey.encodeContract(event.contractId.toBytes()) !== policy)
      return false;
    const [kind, error] = event.body.v0.topics;
    return (
      kind?.type === 'scvSymbol' &&
      scValToNative(kind) === 'error' &&
      error?.type === 'scvError' &&
      error.error.type === 'sceContract' &&
      error.error.contractCode === code
    );
  });
}

export function limitDiagnostic(events: xdr.DiagnosticEvent[], policy: string) {
  return policyDiagnostic(events, policy, 3221);
}

export function supplierDiagnostic(events: xdr.DiagnosticEvent[], policy: string) {
  return policyDiagnostic(events, policy, 4101);
}
