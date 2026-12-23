export interface Term { months: number; apy: number }
export interface Inputs {
  amount: number
  start: string
  by: string
  terms: readonly Term[]
  renewalApy: number
}
export interface Certificate extends Term {
  start: string
  maturity: string
  days: number
  principalCents: number
  interestCents: number
  payoutCents: number
}
export interface Ladder {
  rows: (Certificate & { renewal: Certificate })[]
  by: string
  principalCents: number
  interestCents: number
  payoutCents: number
  cashCents: number
  renewalInterestCents: number
  renewedPayoutCents: number
  renewedCashCents: number
}
export function calculate(inputs: Inputs): Ladder
export function toCsv(plan: Ladder): string
export function scenarioChanges(current: Ladder, pinned?: Ladder): Array<{
  label: string; unit: string; before: number | null; value: number | null; change: number | null
}>
