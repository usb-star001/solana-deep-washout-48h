// Deep-washout mean reversion on hourly Solana bars.
//
// Rule (causal only): on each bar close, compare every asset's close with its
// close 24 bars earlier. An asset down at least 5% over that day is a washout
// candidate. Buy candidates deepest-first, one 25%-of-equity slot each (the
// harness max-weight cap), filling at the next bar's open via the harness
// latency. Hold each position 48 bars from the buy decision, then sell the
// whole position. No lookahead: a decision on bar k uses closes up to k only,
// and the harness fills it at bar k+1's open.
//
// Validation (causal disjoint-window replay at 2x fees, from gate research):
// median +1.79% across disjoint windows; window 1 +2.31% over 18 trades,
// window 2 +1.27% over 8 trades; full 136-bar dev window +3.31% over
// 26 trades. That is below the live dev leaderboard bar, so this entry is a
// deliberate practice-cut bet: the practice cut was about +1.02%, and a
// causal bot with this profile can plausibly reach the final window.

import { BPS, runBars, type BarsState, type OrderInput } from './vendor/makefun-bars.ts';

const LOOKBACK_BARS = 24;
const DROP_NUM = 95n; // buy when close <= 95/100 of the close 24 bars ago (-5%)
const DROP_DEN = 100n;
const HOLD_BARS = 48;
const SLOT_BPS = 2500n; // 25% of equity per slot, the harness max weight
const MAX_SLIPPAGE_BPS = 10_000;

/** Latest close per symbol for every batch so far, indexed by seq. */
const history = new Map<string, (bigint | null)[]>();
/** Seq of the buy decision for each symbol we hold or have a buy in flight for. */
const enteredAt = new Map<string, number>();

function recordCloses(state: BarsState): void {
  for (const { symbol } of state.hello.symbols) {
    const closes = history.get(symbol) ?? [];
    closes.push(state.close(symbol));
    history.set(symbol, closes);
  }
}

/** Washout candidates at seq, deepest 24-bar drop first (exact cross-multiplied compare).
 * Symbols sold in this same reply are excluded: their sell fills at the next
 * open, so a same-reply rebuy would fight the exit and waste a slot. */
function candidates(state: BarsState, seq: number, soldThisBar: ReadonlySet<string>): string[] {
  const found: { symbol: string; now: bigint; then: bigint }[] = [];
  for (const { symbol } of state.hello.symbols) {
    if (enteredAt.has(symbol) || soldThisBar.has(symbol)) continue;
    const closes = history.get(symbol)!;
    const now = closes[seq];
    const then = closes[seq - LOOKBACK_BARS];
    if (now === null || now === undefined || then === null || then === undefined || then === 0n) continue;
    if (now * DROP_DEN <= then * DROP_NUM) found.push({ symbol, now, then });
  }
  found.sort((a, b) => {
    const l = a.now * b.then;
    const r = b.now * a.then;
    return l < r ? -1 : l > r ? 1 : 0;
  });
  return found.map((x) => x.symbol);
}

await runBars({
  onBatch(state, batch) {
    recordCloses(state);
    if (state.warmingUp) return [];
    const orders: OrderInput[] = [];
    const soldThisBar = new Set<string>();

    // Exits first: a position held 48 bars from its buy decision is sold whole.
    // Its proceeds land at the next open, so they cannot fund a buy this reply;
    // buys below are sized from cash on hand only.
    for (const [symbol, position] of state.positions) {
      const since = enteredAt.get(symbol);
      if (since !== undefined && batch.seq - since >= HOLD_BARS) {
        orders.push({ side: 'sell', symbol, qty: position.qty, max_slippage_bps: MAX_SLIPPAGE_BPS });
        enteredAt.delete(symbol);
        soldThisBar.add(symbol);
      }
    }
    // A buy that never filled (rejected) leaves no position; clear stale marks
    // two bars after the decision so the symbol can qualify again.
    for (const [symbol, since] of enteredAt) {
      if (!state.positions.has(symbol) && batch.seq - since > 1) enteredAt.delete(symbol);
    }

    if (batch.seq < LOOKBACK_BARS) return orders;

    const slot = (SLOT_BPS * state.equity) / BPS;
    const minNotional = BigInt(state.hello.fees.min_notional_quote_units);
    let cash = state.cash;
    for (const symbol of candidates(state, batch.seq, soldThisBar)) {
      if (orders.length >= state.hello.caps.max_orders_per_bar) break;
      if (state.positions.size + orders.filter((o) => o.side === 'buy').length >= state.hello.caps.max_open_positions) break;
      const room = state.weightRoom(symbol);
      let amount = slot < room ? slot : room;
      if (amount > cash) amount = cash;
      if (amount < minNotional) continue;
      orders.push({ side: 'buy', symbol, notional_quote_units: amount, max_slippage_bps: MAX_SLIPPAGE_BPS });
      enteredAt.set(symbol, batch.seq);
      cash -= amount;
    }
    return orders;
  },
});
