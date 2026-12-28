# Deep Washout 48h — Solana 1H paper bot

![make.fun bounty](https://make.fun/badge/u-bryanphan-solana-1h-bar-paper-4f6b32c7.svg)
![rank](https://make.fun/badge/u-bryanphan-solana-1h-bar-paper-4f6b32c7/usb-star001/solana-deep-washout-48h/rank.svg)
![reward](https://make.fun/badge/u-bryanphan-solana-1h-bar-paper-4f6b32c7/usb-star001/solana-deep-washout-48h/reward.svg)

Entry for the [make.fun bounty](https://make.fun/bounty/u-bryanphan-solana-1h-bar-paper-4f6b32c7):
Solana 1H Bar Paper Sprint (Dec 27), ranked by net PnL on hourly bars.

## Claim

Buying hourly washouts pays: assets down at least 5% over the prior 24 bars,
bought deepest-first in 25%-of-equity slots and held 48 bars, returned
**+1.79% median** across disjoint causal replay windows at 2x fees.

## Validation proofs

1. Causal disjoint windows at 2x fees: median +1.79%; window 1 +2.31% over
   18 trades, window 2 +1.27% over 8 trades; full 136-bar window +3.31%
   over 26 trades in the gate replay.
2. Local kit grade on the dev window (process driver): net PnL +759.33 USDC
   (+7.59%) over 12 trades, max drawdown 3.33%, guardrails met, two
   executions reproduced byte for byte.
3. No lookahead by construction: a decision on bar k uses closes up to k
   only; the harness fills at bar k+1's open. Deterministic: no clock, no
   randomness, no network, no environment reads.

Honest caveat: +1.79% causal median is below the live dev leaderboard bar
(rank 10 about +31.4%, schedule-ledger titles). This entry is a deliberate
practice-cut bet — the practice cut was about +1.02% — not a claim to beat
the dev leaders.

## Run

The grader runs `node main.ts` and speaks the agent-fun/bars-replay/v1 line
protocol on stdin/stdout via `vendor/makefun-bars.ts` (the kit SDK, copied
byte-identical). Paper money only; no real funds traded.
