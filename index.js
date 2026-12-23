// Inputs use USD and percentage points. All money in the result is integer cents.
const day = 86400000
function checkedDate(value, label) {
  if (typeof value !== 'string' || !/^(19|20|21)\d\d-\d\d-\d\d$/.test(value))
    throw new RangeError('Enter a ' + label + ' between 1900 and 2199.')
  const date = new Date(value + 'T00:00:00Z')
  if (!Number.isFinite(date.getTime()) || iso(date) !== value)
    throw new RangeError('Enter a valid ' + label + '.')
  return date
}
const iso = date => date.toISOString().slice(0, 10)

function mature(start, months, principalCents, apy) {
  // Anchor on the actual opening day, clamping to the last day of a shorter month.
  const year = start.getUTCFullYear()
  const month = start.getUTCMonth() + months
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  const end = new Date(Date.UTC(year, month, Math.min(start.getUTCDate(), lastDay)))
  const days = (end - start) / day
  // Reinvest interest up to maturity. Round once per certificate, including renewals.
  const interestCents = Math.round(principalCents * Math.expm1(Math.log1p(apy / 100) * days / 365))
  return {
    start: iso(start), months, apy, days, maturity: iso(end),
    principalCents, interestCents, payoutCents: principalCents + interestCents,
  }
}

function rate(apy) {
  if (!Number.isFinite(apy) || apy < 0 || apy > 25)
    throw new RangeError('Enter each APY as a percentage from 0 to 25.')
  return apy
}

export function calculate({ amount, start, by, terms, renewalApy }) {
  const date = checkedDate(start, 'start date')
  if (checkedDate(by, 'cash date') < date)
    throw new RangeError('Choose a cash date on or after the start date.')
  if (!Array.isArray(terms) || terms.length < 2 || terms.length > 10)
    throw new RangeError('Choose 2 to 10 CDs.')
  const principalCents = Math.round(amount * 100)
  if (!Number.isFinite(amount) || amount > 100000000 || principalCents < terms.length ||
      principalCents / 100 !== amount)
    throw new RangeError('Enter up to $100 million in dollars and cents, with at least one cent per CD.')
  rate(renewalApy)
  const sorted = Array.from(terms, term => {
    if (!Number.isInteger(term?.months) || term.months < 1 || term.months > 120)
      throw new RangeError('Use whole months between 1 and 120 for each term.')
    return { months: term.months, apy: rate(term.apy) }
  }).sort((a, b) => a.months - b.months)
  if (new Set(sorted.map(t => t.months)).size !== sorted.length)
    throw new RangeError('Give each CD a different term to stagger the maturities.')
  const longest = sorted.at(-1).months
  const rows = sorted.map(({ months, apy }, i) => {
    const share = Math.floor(principalCents / sorted.length) + Number(i < principalCents % sorted.length)
    const first = mature(date, months, share, apy)
    const renewal = mature(new Date(first.maturity + 'T00:00:00Z'), longest, first.payoutCents, renewalApy)
    return { ...first, renewal }
  })
  const total = get => rows.reduce((sum, row) => sum + get(row), 0)
  return {
    rows, by, principalCents,
    interestCents: total(row => row.interestCents),
    payoutCents: total(row => row.payoutCents),
    cashCents: total(row => row.maturity <= by ? row.payoutCents : 0),
    renewalInterestCents: total(row => row.renewal.interestCents),
    renewedPayoutCents: total(row => row.renewal.payoutCents),
    renewedCashCents: total(row => row.renewal.maturity <= by ? row.renewal.payoutCents : 0),
  }
}

export function toCsv(plan) {
  const columns = ['CD','Cycle','Start','Months','APY_percent','Days','Maturity','Deposit_USD','Interest_USD','Payout_USD']
  const line = (r, i, cycle) => [i + 1,cycle,r.start,r.months,r.apy,r.days,r.maturity,
    ...[r.principalCents,r.interestCents,r.payoutCents].map(n => (n / 100).toFixed(2))]
  const lines = plan.rows.flatMap((row,i) => [line(row,i,'Initial'),line(row.renewal,i,'Optional renewal')])
  return [columns,...lines].map(values => values.join(',')).join('\r\n') + '\r\n'
}
// Turn the exact model output into comparable metrics without parsing display text.
export function scenarioChanges(current, pinned) {
  function values(r) {
    return [
      ['Cash by date', r.cashCents / 100, '$'],
      ['If renewed', r.renewedCashCents / 100, '$'],
      ['First term interest', r.interestCents / 100, '$'],
      ['Renewal interest', r.renewalInterestCents / 100, '$']
    ]
  }
  const saved = pinned ? values(pinned) : []
  return values(current).map(([label, value, unit], i) => {
    const before = saved[i]?.[1] ?? null
    const change = before === null || value === null ? null : value - before
    return { label, unit, before, value, change }
  })
}
