import { scenarioChanges, calculate, toCsv } from './index.js'

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
const calendar = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
const money = cents => usd.format(cents / 100)
const dateLabel = value => calendar.format(new Date(value + 'T00:00:00Z'))
const examples = [
  ['Quarterly', 20000, '2027-07-01', [[3, 4], [6, 4.1], [9, 4.15], [12, 4.2]]],
  ['Five years', 50000, '2030-01-01', [[12, 4], [24, 3.9], [36, 3.8], [48, 3.75], [60, 3.7]]],
  ['Short terms', 9000, '2027-03-01', [[1, 3.5], [2, 3.65], [3, 3.7]]],
]
function example(index) {
  const [,amount,by,pairs] = examples[index]
  return { amount, start: '2027-01-01', by, renewalApy: 3.5, terms: pairs.map(([months,apy]) => ({ months, apy })) }
}
function field(name, label, value, type = 'number', step = 'any') {
  const attrs = type === 'number' ? ' inputmode="' + (step === '1' ? 'numeric' : 'decimal') + '" step="' + step + '"' : ''
  return '<label>' + label + '<input type="' + type + '" name="' + name + '" value="' + value +
    '" required autocomplete="off"' + attrs + '></label>'
}
function termFields({ months, apy }, i) {
  const n = i + 1
  return '<div class="cd-row" data-term><span aria-hidden="true">' + n + '</span>' +
    field('months' + n, 'CD ' + n + ' months', months, 'number', '1') +
    field('apy' + n, 'CD ' + n + ' APY (%)', apy) + '</div>'
}
function controls(data) {
  return field('amount', 'Total deposit (USD)', data.amount, 'number', '0.01') +
    field('start', 'Opening date', data.start, 'date') +
    '<div class="cd-terms">' + data.terms.map(termFields).join('') + '</div>' +
    '<div class="wealth-actions"><button type="button" data-add>Add CD</button><button type="button" data-remove>Remove last</button></div>' +
    field('by', 'Cash needed by', data.by, 'date') +
    field('renewalApy', 'Possible renewal APY (%)', data.renewalApy)
}
function schedule(plan) {
  const first = plan.rows[0]
  const last = plan.rows.at(-1)
  const bars = plan.rows.map(row => {
    const available = row.maturity <= plan.by
    return '<li><div><b>' + dateLabel(row.maturity) + '</b><span>' + money(row.payoutCents) + '</span></div>' +
      '<div class="cd-track" aria-hidden="true"><i class="' + (available ? 'cd-available' : '') +
      '" style="width:' + (row.days / last.days * 100).toFixed(3) + '%"></i></div>' +
      '<small>' + row.months + ' mo · ' + row.apy + '% APY · ' + (available ? 'By your date' : 'Later') + '</small></li>'
  }).join('')
  const body = plan.rows.map(row =>
    '<tr><th scope="row">' + row.months + ' mo</th>' + [dateLabel(row.maturity),row.days,row.apy + '%',
      money(row.principalCents),money(row.interestCents),money(row.payoutCents),
      dateLabel(row.renewal.maturity),money(row.renewal.payoutCents)].map(v => '<td>' + v + '</td>').join('') + '</tr>'
  ).join('')
  return '<div class="wealth-lead"><h3>Cash by ' + dateLabel(plan.by) + '</h3><strong>' + money(plan.cashCents) +
    '</strong><p>If you take each payment at maturity. Your first CD pays ' + money(first.payoutCents) + ' on ' + dateLabel(first.maturity) + '.</p>' +
    '<dl><div><dt>Deposit</dt><dd>' + money(plan.principalCents) + '</dd></div>' +
    '<div><dt>Total interest</dt><dd>' + money(plan.interestCents) + '</dd></div>' +
    '<div><dt>All payouts</dt><dd>' + money(plan.payoutCents) + '</dd></div></dl></div>' +
    '<div class="wealth-chart"><h3>Maturity calendar</h3><p>Bar length shows time from opening. Amounts include interest.</p>' +
    '<ol>' + bars + '</ol></div>' +
    '<section class="cd-renew"><h3>What if you renew each CD once?</h3><p>With each payment locked away for another ' +
    last.months + ' months at ' + last.renewal.apy + '% APY, you would have <b>' + money(plan.renewedCashCents) +
    ' in cash by ' + dateLabel(plan.by) + '</b>. The extra term adds ' + money(plan.renewalInterestCents) +
    ' in total interest. The final payment moves from ' + dateLabel(last.maturity) + ' to ' + dateLabel(last.renewal.maturity) +
    '.</p></section>' +
    '<div class="wealth-scroll" role="region" tabindex="0" aria-label="CD payment schedule"><table><caption>Initial and renewed CDs</caption>' +
    '<thead><tr>' + ['Term','Matures','Days','APY','Deposit','Interest','Payout','If renewed until','New payout'].map(label => '<th scope="col">' + label + '</th>').join('') +
    '</tr></thead><tbody>' + body + '</tbody></table></div>' +
    '<p>The two payout columns show alternative choices. The renewal includes the first payout. Cash held after maturity earns no interest in this example.</p>'
}
export function renderCalculator() {
  return '<div class="cd-tool"><div class="wealth-controls"><h2>Build your ladder</h2>' +
    '<p>Start with an example. All rates are hypothetical. Selecting an example replaces the inputs.</p>' +
    '<div class="wealth-scenarios">' + examples.map(([title],i) => '<button type="button" data-scenario="' + i + '">' + title + '</button>').join('') +
    '</div><div class="wealth-fields">' + controls(example(0)) + '</div>' +
    '<div class="wealth-actions"><button type="button" data-export>Download CSV</button><button type="button" data-reset>Reset</button></div>' +
    '<p>Calculated on this device. The CSV contains your deposit, dates, rates and payments.</p></div>' +
    '<div class="wealth-output"><div class="wealth-status" role="status" aria-atomic="true"></div>' +
    '<div data-results>' + schedule(calculate(example(0))) + '</div></div></div>'
}

export function mountCalculator(root) {
  const compare = createComparison()
  const find = selector => root.querySelector(selector)
  const result = find('[data-results]')
  const status = find('[role=status]')
  const download = find('[data-export]')
  const count = () => root.querySelectorAll('[data-term]').length
  const input = name => find('[name="' + name + '"]')
  function update() {
    find('[data-add]').disabled = count() >= 10
    find('[data-remove]').disabled = count() <= 2
    let plan
    try {
      const terms = Array.from({ length: count() }, (_,i) => ({
        months: input('months' + (i + 1)).valueAsNumber,
        apy: input('apy' + (i + 1)).valueAsNumber,
      }))
      plan = calculate({ amount: input('amount').valueAsNumber, start: input('start').value,
        by: input('by').value, renewalApy: input('renewalApy').valueAsNumber, terms })
    } catch (error) {
      if (!(error instanceof RangeError)) throw error
      download.disabled = true
      const message = document.createElement('p')
      message.className = 'wealth-error'
      message.textContent = status.textContent = error.message
      result.replaceChildren(message)
      return
    }
    download.disabled = false
    // Only normalized numbers and strictly validated calendar dates reach the markup.
    result.innerHTML = schedule(plan)
    compare(result, plan)
    status.textContent = money(plan.cashCents) + ' available by ' + dateLabel(plan.by) +
      '. Total interest ' + money(plan.interestCents) + '. With renewal, ' + money(plan.renewedCashCents) + ' available by that date.'
    return plan
  }
  function click(event) {
    const b = event.target.closest('button')
    if (!b || !root.contains(b) || b.disabled) return
    if (b === download) {
      const plan = update()
      if (!plan) return
      const link = document.createElement('a')
      link.href = URL.createObjectURL(new Blob([toCsv(plan)], { type: 'text/csv;charset=utf-8' }))
      link.download = 'cd-ladder-calculator.csv'
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 1000)
      return
    }
    if (b.hasAttribute('data-add')) {
      const existing = Array.from({ length: count() }, (_,i) => input('months' + (i + 1)).valueAsNumber)
      const longest = Math.max(...existing.filter(Number.isInteger), 0)
      const proposed = longest + Math.min(...existing.filter(n => n > 0 && Number.isInteger(n)), 12)
      const months = proposed <= 120 ? proposed : Array.from({ length: 120 }, (_,i) => i + 1).find(n => !existing.includes(n))
      find('.cd-terms').insertAdjacentHTML('beforeend', termFields({ months, apy: 0 }, count()))
      input('months' + count()).focus()
    } else if (b.hasAttribute('data-remove')) {
      find('.cd-terms').lastElementChild.remove()
      if (count() === 2) find('[data-add]').focus()
    } else if (b.hasAttribute('data-reset') || b.hasAttribute('data-scenario')) {
      find('.wealth-fields').innerHTML = controls(example(Number(b.dataset.scenario ?? 0)))
    } else return
    update()
  }
  root.addEventListener('input', update)
  root.addEventListener('click', click)
  update()
  return () => {
    root.removeEventListener('input', update)
    root.removeEventListener('click', click)
  }
}

// Scoped to one mount. Only model results are retained, never raw fields or storage.
function createComparison() {
  let pinned
  const format = (value, unit) => {
    if (value === null) return 'Not reached'
    const n = Math.abs(value) < 0.005 ? 0 : value
    return unit === '$' ? n.toLocaleString('en-US', {style:'currency', currency:'USD'})
      : n.toLocaleString('en-US',{maximumFractionDigits:2}) + (unit === '%' ? '%' : ' ' + unit)
  }
  return function show(container, current, context = '') {
    const slot = document.createElement('section')
    slot.className = 'plan-compare'
    slot.setAttribute('aria-label','Compare scenarios')
    function draw() {
      const rows = scenarioChanges(current, pinned?.result)
      slot.replaceChildren()
      const button = document.createElement('button')
      button.type = 'button'
      button.textContent = pinned ? 'Clear comparison' : 'Pin these results'
      button.onclick = event => {
        event.stopPropagation()
        pinned = pinned ? undefined : { result:current, context }
        draw()
        slot.querySelector('button').focus({preventScroll:true})
      }
      slot.append(button)
      const note = document.createElement('p')
      note.textContent = pinned ? 'Change the inputs to compare against the pinned results in this tab.' : 'Move the cash date or change the renewal APY to compare access to your money.'
      slot.append(note)
      if (!pinned) return
      const grid = document.createElement('div')
      grid.className = 'plan-values'
      function cell(value, tag = 'span') {
        const el = document.createElement(tag)
        el.textContent = value
        grid.append(el)
      }
      cell('Measure','b')
      cell('Pinned' + (pinned.context ? ' · '+pinned.context : ''),'b')
      cell('Now' + (context ? ' · '+context : ''),'b')
      for (const row of rows) {
        cell(row.label)
        cell(format(row.before,row.unit))
        const delta = row.change
        const label = delta === null ? '' : (delta >= 0.005 ? '+' : '') + format(delta, row.unit === '%' ? 'pp' : row.unit)
        cell(format(row.value,row.unit),'b')
        if (label) {
          const change = document.createElement('small')
          change.textContent = label
          grid.lastChild.append(change)
        }
      }
      slot.append(grid)
      note.textContent = 'Changes below each current value are relative to pinned results.' +
        (rows.some(row=>row.unit === '%' || row.unit === 'pp') ? ' pp means percentage points.' : '')
    }
    draw()
    const first = container.firstElementChild
    if (first) first.after(slot)
    else container.append(slot)
  }
}
