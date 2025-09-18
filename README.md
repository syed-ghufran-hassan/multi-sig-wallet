## Project: Multisig Smart Contract with SIP-010 Token Support

A Clarity-based multisig smart contract that enables threshold-based approvals for both STX and SIP-010 token transfers.

### Features

- Multi-signature approval mechanism with configurable signers and threshold

- Supports both STX transfers and SIP-010 fungible token transfers

- Transaction proposal, signing, and execution flow

- Includes a mock SIP-010 token contract for testing

- Comprehensive Vitest test suite using simnet

### Repository structure

```php

contracts/
 ├─ multisig.clar         # The multisig contract
 ├─ mock-token.clar        # SIP-010 mock token for testing
tests/
 ├─ multisig.test.ts       # Vitest test suite
deployments/

```

### How It Works

- Initialize the multisig with a list of signers and a threshold.

- Submit a transaction proposal (STX or token transfer).

- Sign the transaction off-chain using private keys.

- Execute the transaction once enough valid signatures are collected.
 ├─ default.simnet-plan.yaml

### Getting Started

####  Install dependencies

```php
npm install
```
#### Run tests

```php
npm run test
```

