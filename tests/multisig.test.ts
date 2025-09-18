import {
  Cl,
  getAddressFromPrivateKey,
  makeRandomPrivKey,
  signMessageHashRsv,
} from "@stacks/transactions";
import { assert, beforeEach, describe, expect, it } from "vitest";

const accounts = simnet.getAccounts();
const deployer = accounts.get("deployer")!;

// Create 3 random private keys for Alice, Bob, and Charlie
const alicePrivateKey = makeRandomPrivKey();
const bobPrivateKey = makeRandomPrivKey();
const charliePrivateKey = makeRandomPrivKey();

// Get the addresses from the private keys
const alice = getAddressFromPrivateKey(alicePrivateKey, "mocknet");
const bob = getAddressFromPrivateKey(bobPrivateKey, "mocknet");
const charlie = getAddressFromPrivateKey(charliePrivateKey, "mocknet");

// Get the contract principals for the token and multisig contracts
const token = Cl.contractPrincipal(deployer, "mock-token");
const multisig = Cl.contractPrincipal(deployer, "multisig");

describe("Multisig Tests", () => {
  beforeEach(() => {
    const allAccounts = [alice, bob, charlie];

    for (const account of allAccounts) {
      const mintResult = simnet.callPublicFn(
        "mock-token",
        "mint",
        [Cl.uint(1_000_000_000), Cl.principal(account)],
        account
      );
      expect(mintResult.events.length).toBeGreaterThan(0);

      simnet.mintSTX(account, 100_000_000n);
    }
  });

  it("allows initializing the multisig", () => {
    const res = simnet.callPublicFn(
      "multisig",
      "initialize",
      [
        Cl.list([Cl.principal(alice), Cl.principal(bob), Cl.principal(charlie)]),
        Cl.uint(2),
      ],
      deployer
    );
    expect(res.result).toStrictEqual(Cl.ok(Cl.bool(true)));

    expect(simnet.getDataVar("multisig", "signers")).toEqual(
      Cl.list([Cl.principal(alice), Cl.principal(bob), Cl.principal(charlie)])
    );
    expect(simnet.getDataVar("multisig", "threshold")).toEqual(Cl.uint(2));
    expect(simnet.getDataVar("multisig", "initialized")).toEqual(Cl.bool(true));
  });

  it("only allows deployer to initialize the multisig", () => {
    const res = simnet.callPublicFn(
      "multisig",
      "initialize",
      [
        Cl.list([Cl.principal(alice), Cl.principal(bob), Cl.principal(charlie)]),
        Cl.uint(2),
      ],
      alice
    );
    expect(res.result).toStrictEqual(Cl.error(Cl.uint(500)));
  });

  it("does not allow initializing twice", () => {
    simnet.callPublicFn(
      "multisig",
      "initialize",
      [
        Cl.list([Cl.principal(alice), Cl.principal(bob), Cl.principal(charlie)]),
        Cl.uint(2),
      ],
      deployer
    );
    const res = simnet.callPublicFn(
      "multisig",
      "initialize",
      [
        Cl.list([Cl.principal(alice), Cl.principal(bob), Cl.principal(charlie)]),
        Cl.uint(2),
      ],
      deployer
    );
    expect(res.result).toStrictEqual(Cl.error(Cl.uint(501)));
  });

  it("does not allow threshold = 0", () => {
    const res = simnet.callPublicFn(
      "multisig",
      "initialize",
      [
        Cl.list([Cl.principal(alice), Cl.principal(bob), Cl.principal(charlie)]),
        Cl.uint(0),
      ],
      deployer
    );
    expect(res.result).toStrictEqual(Cl.error(Cl.uint(509)));
  });

  it("allows any of the signers to submit a transaction", () => {
    simnet.callPublicFn(
      "multisig",
      "initialize",
      [
        Cl.list([Cl.principal(alice), Cl.principal(bob), Cl.principal(charlie)]),
        Cl.uint(2),
      ],
      deployer
    );

    for (const signer of [alice, bob, charlie]) {
      const expectedTxnId = simnet.getDataVar("multisig", "txn-id");
      const res = simnet.callPublicFn(
        "multisig",
        "submit-txn",
        [Cl.uint(0), Cl.uint(100), Cl.principal(signer), Cl.none()],
        signer
      );
      expect(res.result).toStrictEqual(Cl.ok(expectedTxnId));
    }
  });

  it("does not allow a non-signer to submit a transaction", () => {
    simnet.callPublicFn(
      "multisig",
      "initialize",
      [
        Cl.list([Cl.principal(alice), Cl.principal(bob), Cl.principal(charlie)]),
        Cl.uint(2),
      ],
      deployer
    );

    const res = simnet.callPublicFn(
      "multisig",
      "submit-txn",
      [Cl.uint(0), Cl.uint(100), Cl.principal(alice), Cl.none()],
      deployer
    );
    expect(res.result).toStrictEqual(Cl.error(Cl.uint(504)));
  });

  it("can submit a STX transfer transaction", () => {
    simnet.callPublicFn(
      "multisig",
      "initialize",
      [
        Cl.list([Cl.principal(alice), Cl.principal(bob), Cl.principal(charlie)]),
        Cl.uint(2),
      ],
      deployer
    );

    simnet.callPublicFn(
      "multisig",
      "submit-txn",
      [Cl.uint(0), Cl.uint(100), Cl.principal(alice), Cl.none()],
      alice
    );

    simnet.transferSTX(100, multisig.value.toString(), alice);

    const txnHash = simnet.callReadOnlyFn("multisig", "hash-txn", [Cl.uint(0)], deployer);
    assert(txnHash.result.type === "buffer");

    const aliceSig = signMessageHashRsv({ messageHash: txnHash.result.value, privateKey: alicePrivateKey });
    const bobSig = signMessageHashRsv({ messageHash: txnHash.result.value, privateKey: bobPrivateKey });

    const res = simnet.callPublicFn(
      "multisig",
      "execute-stx-transfer-txn",
      [
        Cl.uint(0),
        Cl.list([Cl.bufferFromHex(aliceSig), Cl.bufferFromHex(bobSig)])
      ],
      alice
    );
    expect(res.result).toStrictEqual(Cl.ok(Cl.bool(true)));
    expect(res.events.length).toEqual(2);
  });

  it("can submit a SIP-010 transfer transaction", () => {
    simnet.callPublicFn(
      "multisig",
      "initialize",
      [
        Cl.list([Cl.principal(alice), Cl.principal(bob), Cl.principal(charlie)]),
        Cl.uint(2),
      ],
      deployer
    );

    simnet.callPublicFn(
      "multisig",
      "submit-txn",
      [Cl.uint(1), Cl.uint(100), Cl.principal(alice), Cl.some(token)],
      alice
    );

    simnet.callPublicFn(
      "mock-token",
      "transfer",
      [Cl.uint(100), Cl.principal(alice), multisig, Cl.none()],
      alice
    );

    const txnHash = simnet.callReadOnlyFn("multisig", "hash-txn", [Cl.uint(0)], deployer);
    assert(txnHash.result.type === "buffer");

    const aliceSig = signMessageHashRsv({ messageHash: txnHash.result.value, privateKey: alicePrivateKey });
    const bobSig = signMessageHashRsv({ messageHash: txnHash.result.value, privateKey: bobPrivateKey });

    const res = simnet.callPublicFn(
      "multisig",
      "execute-token-transfer-txn",
      [
        Cl.uint(0),
        token,
        Cl.list([Cl.bufferFromHex(aliceSig), Cl.bufferFromHex(bobSig)])
      ],
      alice
    );
    expect(res.result).toStrictEqual(Cl.ok(Cl.bool(true)));
    expect(res.events.length).toEqual(2);

    const newBalance = simnet.callReadOnlyFn("mock-token","get-balance",[multisig],deployer);
    expect(newBalance.result).toStrictEqual(Cl.ok(Cl.uint(0)));
  });
});
