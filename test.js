import test from 'node:test'
import assert from 'node:assert/strict'
import { calculate, toCsv } from './index.js'
import { renderCalculator } from './widget.js'

const terms = [{months:12,apy:5},{months:24,apy:5}]
const input = { amount:2000, start:'2025-03-01', by:'2026-03-01', terms, renewalApy:0 }
const plan = changes => calculate({ ...input, ...changes })

test('one- and two-year APYs compound, maturity is inclusive', () => {
  const result = plan()
  assert.deepEqual(result.rows.map(r => r.days), [365,730])
  assert.equal(result.cashCents,105000)
  assert.equal(result.payoutCents,215250)
  assert.equal(result.interestCents,15250)
  assert.equal(plan({by:'2026-02-28'}).cashCents,0)
  assert.equal(plan({by:'2027-03-01'}).cashCents,215250)
})

test('renewals reinvest the entire initial payout once at the longest term', () => {
  const r = plan({renewalApy:10,by:'2028-03-01'})
  assert.deepEqual(r.rows.map(x=>x.renewal.months), [24,24])
  assert.equal(r.rows[0].renewal.principalCents,105000)
  assert.equal(r.rows[0].renewal.days,731)
  assert.equal(r.renewedCashCents,Math.round(105000 * 1.1 ** (731/365)))
  assert.equal(r.renewedPayoutCents,r.payoutCents+r.renewalInterestCents)
  assert.equal(plan().renewedPayoutCents,plan().payoutCents)
  assert.equal(plan().renewedCashCents,0)
})

test('leap years and month ends clamp without cascading between original CDs', () => {
  const r = plan({start:'2024-01-31',terms:[1,2,12].map(months=>({months,apy:0}))})
  assert.deepEqual(r.rows.map(x=>x.maturity), ['2024-02-29','2024-03-31','2025-01-31'])
  assert.deepEqual(r.rows.map(x=>x.days),[29,60,366])
  assert.equal(r.rows[0].renewal.maturity,'2025-02-28')
  assert.equal(r.payoutCents,200000)
  assert.equal(plan({start:'2025-01-31',terms:[{months:1,apy:1},terms[0]]}).rows[0].days,28)
})
test('uneven cents go to the earliest rungs without mutating input', () => {
  const unsorted = Object.freeze([terms[1],terms[0]])
  assert.deepEqual(plan({terms:unsorted,amount:0.03}).rows.map(x=>x.principalCents),[2,1])
  assert.equal(unsorted[0].months,24)
  assert.equal(plan({amount:19.99}).principalCents,1999)
})
test('inputs reject invalid dates, terms, rates and fractional cents', () => {
  for (const change of [
    {start:'2025-02-29'}, {start:'2024-02-30'}, {start:'2025-04-31'}, {by:input.start+'T12:00'},
    {by:'2025-02-28'}, {by:null}, {start:NaN}, {amount:1.123}, {amount:0.01}, {amount:'5'},
    {amount:Infinity}, {amount:100000001}, {renewalApy:-1}, {renewalApy:NaN}, {renewalApy:26},
    {terms:[terms[0]]}, {terms:[terms[0],terms[0]]}, {terms:Array(11)}, {terms:Array(2)}, {terms:null},
    ...[0,-1,121,1.1,'3',NaN].map(months=>({terms:[terms[0],{months,apy:2}]})),
    ...[Infinity,undefined,null,-0.1,25.1].map(apy=>({terms:[terms[0],{months:4,apy}]}))
  ]) assert.throws(()=>plan(change), RangeError)
})
test('download distinguishes the two choices, writes fixed dollars and valid dates', () => {
  const csv=toCsv(plan())
  assert.equal(csv.trim().split('\r\n').length,5)
  assert.match(csv,/1,Initial,2025-03-01,12,5,365,2026-03-01,1000.00,50.00,1050.00/)
  assert.match(csv,/1,Optional renewal,2026-03-01,24,0,731,2028-03-01,1050.00,0.00,1050.00/)
})
test('published example agrees with first-cycle and renewal schedule', () => {
  const html=renderCalculator()
  assert.ok(html.includes('$10,149.22') && html.includes('$513.62') && html.includes('$719.98'))
  assert.equal((html.match(/<th scope="row">/g)||[]).length,4)
  assert.doesNotMatch(html,/NaN|undefined|Infinity/)
})
test('2,048 generated ladders conserve principal and never pay out before maturity', () => {
  let seed=20261218
  function roll(n) { seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n }
  for(let i=0;i<2048;i++){
    const n=2+roll(9)
    const amount=(n+roll(100000000))/100
    const terms=Array.from({length:n},(_,j)=>({ months:1+j*12+roll(12), apy:roll(2501)/100 }))
    const by=(2025+roll(21))+'-12-31'
    const result=plan({amount,by,terms,renewalApy:roll(2501)/100})
    const sum=f=>result.rows.reduce((s,x)=>s+f(x),0)
    assert.equal(sum(x=>x.principalCents),Math.round(amount*100))
    assert.equal(result.payoutCents,result.principalCents+result.interestCents)
    assert.equal(sum(x=>x.renewal.payoutCents),result.payoutCents+result.renewalInterestCents)
    assert.equal(result.cashCents,sum(x=>x.maturity<=by?x.payoutCents:0))
    assert.equal(result.renewedCashCents,sum(x=>x.renewal.maturity<=by?x.renewal.payoutCents:0))
    assert.ok(result.rows.every((x,i)=>x.days>0&&x.renewal.start===x.maturity&&x.renewal.maturity>x.maturity&&(!i||x.maturity>result.rows[i-1].maturity)))
  }
})
import { scenarioChanges } from './index.js'
test('compare raw model results with a pinned scenario without changing either', () => {
  const current = calculate(input)
  const original = JSON.stringify(current)
  assert.equal(scenarioChanges(current).length, 4)
  for (const r of scenarioChanges(current)) {
    assert.equal(r.change, null)
    assert.ok(r.value === null || Number.isFinite(r.value))
  }
  for (const r of scenarioChanges(current, current)) assert.equal(r.change, r.value === null ? null : 0)
  assert.equal(JSON.stringify(current), original)
})
