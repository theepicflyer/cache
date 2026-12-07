import { addMonths } from './format.ts';

/**
 * When a fund reaches its target at its current top-up, as a YYYY-MM: the month after `month` (whose
 * end the balance is at) in which balance plus top-ups first covers the target. `'reached'` once it
 * has; null without a target or a top-up. Spending from the fund would push it later.
 */
export function fullBy(balance: number, topup: number, target: number | null, month: string): string | 'reached' | null {
	if (!target) return null;
	if (balance >= target) return 'reached';
	if (topup <= 0) return null;
	return addMonths(month, Math.ceil((target - balance) / topup));
}

/** How far a fund is toward its target, 0 to 1 (0 below zero). */
export const progress = (balance: number, target: number | null) => (target ? Math.max(0, Math.min(1, balance / target)) : 0);
