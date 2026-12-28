const test = require('node:test')
const assert = require('node:assert/strict')
const {records} = require('./recent')
const {options} = require('./index')

test('recent limits only valid local activity in Steam apps', () => {
  const text = '"UserLocalConfigStore" { "Software" { "Valve" { "Steam" { "apps" { ' +
    '"10" { "LastPlayed" "12" } "20" { "LastPlayed" "24" } "30" { "LastPlayed" "0" } ' +
    '"40" { "LastPlayed" "bad" } } } } } "apps" { "50" { "LastPlayed" "999" } } }'
  const names = new Map([['20','Game']])
  assert.deepEqual(records(text,names,1), [{appId:20,name:'Game',lastPlayed:'1970-01-01T00:00:24.000Z'}])
  assert.deepEqual(records(text,names).map(r => r.name), ['Game',null])
  assert.throws(() => records('invalid',names), /Cannot parse|Missing Steam/)
})

test('recent validates count and formatting', () => {
  assert.deepEqual(options(['recent','--limit','3','--yaml']),{yaml:true,action:{cmd:'recent',count:3}})
  assert.throws(() => options(['recent','-n','0']))
  assert.throws(() => options(['recent','-n','101']))
  assert.throws(() => options(['recent','extra']))
})
