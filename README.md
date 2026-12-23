# CD ladder calculator

[Use the calculator on iPulse AI](https://ipulseai.com/tools/cd-ladder-calculator)

Find out when savings in certificates of deposit would be available. Split a deposit into two to ten CDs, choose a term and annual percentage yield (APY) for each, then compare taking the cash with renewing each certificate once.

[Download the offline calculator](https://github.com/TheFutureEdge/cd-ladder-calculator/releases/download/v1.1.0/demo.html) or [view the example](https://github.com/TheFutureEdge/cd-ladder-calculator/releases/download/v1.0.0/example.png). Open `demo.html` locally in a modern browser. No server, third-party scripts, storage or account required.

## Compare two scenarios

Select **Pin these results** and edit your assumptions. Move the cash date or change the renewal APY to compare access to your money.
The comparison stays in memory until you clear it or leave the calculator.
The download still describes the current plan. The module also exports
`scenarioChanges(current, pinned)` for comparing two calculation results.
It returns the value, the previous figure and the signed change. A missing
checkpoint has no numeric change. Dollar amounts use dollars even when
the underlying model represents a value in cents.

## Worked example

A $20,000 deposit on January 1, 2027 makes four $5,000 CDs. With illustrative APYs of 4%, 4.1%, 4.15% and 4.2% for 3, 6, 9 and 12 months, respectively, the first two pay $10,149.22 by July 1. All four earn $513.62 in total. Renewing each payment for 12 more months at 3.5% adds $719.98 of interest across the four renewals. No cash would be available on July 1 under this second scenario.

## Use the library

Use the source directly or install the package archive from the [release](https://github.com/TheFutureEdge/cd-ladder-calculator/releases/tag/v1.0.0). The ESM modules have no runtime dependencies. TypeScript declarations are included.

```js
import { calculate, toCsv } from './index.js'

const result = calculate({
  amount: 20000,
  start: '2027-01-01',
  by: '2027-07-01',
  renewalApy: 3.5,
  terms: [
    { months: 3, apy: 4 },
    { months: 6, apy: 4.1 },
    { months: 9, apy: 4.15 },
    { months: 12, apy: 4.2 },
  ],
})
console.log(result.cashCents, result.interestCents)
console.log(toCsv(result))
```

To embed the calculator, include `widget.css` and import `renderCalculator` and `mountCalculator` from `./widget.js`. Place the static example from `renderCalculator()` in an empty container. Pass that container to `mountCalculator` and call its returned cleanup function when unmounting. The example renders without a browser. Updates and CSV downloads use JavaScript.

## Assumptions

- Amounts are US dollars up to $100 million with at most two decimal places. Results are integer cents. Each CD receives at least one cent. Shorter terms receive the spare cents after equal division.
- Enter distinct terms of 1 to 120 whole months, APYs from 0 to 25 in percentage points and ISO calendar dates from 1900 through 2199. Dates use UTC. January 31 plus one month falls on the final day of February. A renewal starts on the actual maturity date.
- Each payout is principal plus interest rounded to the nearest cent. Interest equals principal multiplied by `(1 + APY / 100) ** (days / 365) - 1`. The fixed 365-day convention counts leap days in the numerator. See the [CFPB APY calculation](https://www.consumerfinance.gov/rules-policy/regulations/1030/a/).
- Cash includes payments on the selected date. The renewal scenario reinvests each full payout once for the longest term at the chosen new rate. The CSV shows both stages per CD. Adding initial and renewed payouts would count the principal twice.
- Rates are hypothetical. Interest stays on deposit. Cash earns nothing after payout. Taxes, fees, minimums, holidays, early withdrawal penalties and grace periods are excluded. Confirm the actual terms, day count and [renewal instructions](https://www.consumerfinance.gov/ask-cfpb/what-is-a-certificate-of-deposit-cd-rollover-or-renewal-en-923/) with the provider. This educational model does not recommend products.

## Development

Use Node.js 24. Run `npm run build` after editing the model, widget, styles or template. Run `npm test` to verify the committed demo and test dates, rates, cents, renewal timing, invalid inputs, exports and generated ladders. Use `npm pack --dry-run` to check package contents. Keep real financial details out of shared examples, issues and screenshots.

MIT license. Built by [Future Edge Group](https://ftredge.com/open-source/).
