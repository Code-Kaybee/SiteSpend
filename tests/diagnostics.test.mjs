import { test } from 'node:test';
import assert from 'node:assert/strict';
import { xdr } from '@stellar/stellar-sdk';
import { limitDiagnostic, supplierDiagnostic } from '../src/diagnostics.ts';

// The policy's "error" event from the failed signed simulation at Testnet ledger 6455571.
// The top-level message only reported Error(Auth, InvalidAction).
const raw =
  'AAAAAAAAAAAAAAABtiJiAH+a9pUYlZfWVzET05Na/Lu/YZEupUztFzfrnNwAAAACAAAAAAAAAAIAAAAPAAAABWVycm9yAAAAAAAAAgAAAAAAAAyVAAAAEAAAAAEAAAACAAAADgAAABtmYWlsaW5nIHdpdGggY29udHJhY3QgZXJyb3IAAAAAAwAADJU=';
const policy = 'CC3CEYQAP6NPNFIYSWL5MVZRCPJZGWX4XO7WDEJOUVGO2FZX5OONYPA5';
const event = xdr.DiagnosticEvent.fromXdr(raw, 'base64');

test('recognizes the configured spending policy rejection inside the host authorization error', () => {
  assert.equal(limitDiagnostic([event], policy)?.toXdr('base64'), raw);
});

test('missing diagnostics and other contracts are not proof of a budget denial', () => {
  assert.equal(limitDiagnostic([], policy), undefined);
  assert.equal(supplierDiagnostic([event], policy), undefined);
  assert.equal(
    limitDiagnostic([event], 'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC'),
    undefined,
  );
});
