# Security

The Book of INX is a static, holder-run reading site. It is not an official Quirkies site.

## Scope

In scope:

- The published pages and the source in this repository
- The Record file check and the Watch Post checker, which must stay in the browser
- The read-only public RPC calls used to look up Ronin’s ERC-8004 metadata

Out of scope:

- Quirkies, Quirk Life Labs, OpenSea, X, Discord, Telegram, and other third-party sites
- Wallet software
- Any claim that this book is an official Quirkies property

## What this repo must not contain

- API keys, tokens, passwords, private keys, seed phrases, or `.env` files
- Suspected-threat data: named suspected impersonator accounts, suspected domains, or evidence files
- Raw research uploads such as `worklog.md` or `q2-threat-watch.md`

Public on-chain data is fine: contract addresses, the wake transaction, the ERC-8004 agent ID, and the ERC-6551 wallet address.

Suspected names, if used at all, live only in `src/data/suspected.local.json`. That file is gitignored. The repo ships `src/data/suspected.example.json` with placeholders. A `SHOW_SUSPECTED=true` build works only when the local file exists.

## How to report

Report a security issue privately to the repository owner through GitHub. Do not open a public issue that includes a secret, a suspected-account list, or exploit details for a live site.

Include:

- What you found
- Where it is
- How to reproduce it without attacking anyone else’s system

## Safe use

This site has no wallet connection, no tracking, and no forms that send data. The checker never fetches the address you paste. If a page that looks like this book asks you to connect a wallet, close it.
