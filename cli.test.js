const test=require('node:test')
const assert=require('node:assert/strict')
const {parse,run,vault}=require('./index')
const id='76561198000000001'
test('send requires explicit confirmation',async()=>{
  let calls=[]
  const user={chat:{sendFriendMessage:async(...args)=>calls.push(args)}}
  const args=['send',id,'你好 👋']
  assert.equal((await run(user,parse(args))).preview,true)
  assert.equal(calls.length,0)
  await run(user,parse([...args,'--confirm']))
  assert.deepEqual(calls,[[id,args[2]]])
  for(const bad of [[...args,'--yes'],['send',id,'--confirm'],['read',id,'101'],['send','abc','hi','--confirm']])
    assert.throws(()=>parse(bad))
})
test('list preserves ID and unread count',async()=>{
  const user={chat:{getActiveFriendMessageSessions:async()=>({sessions:[{steamid_friend:id,unread_message_count:2}]})},
    getPersonas:async()=>({personas:{[id]:{player_name:'A'}}})}
  const [s]=await run(user,parse(['list']))
  assert.deepEqual([s.id,s.name,s.unread],[id,'A',2])
})
test('read oldest first',async()=>{
  const user={steamID:id,chat:{getFriendMessageHistory:async(s,o)=>{
    assert.equal(o.maxCount,20)
    return {messages:[2,1].map(n=>({ordinal:n,server_timestamp:new Date(0),sender:id,message:String(n)}))}
  }}}
  assert.deepEqual((await run(user,parse(['read',id]))).messages.map(m=>m.text),['1','2'])
})
test('isolated DPAPI round trip',()=>{
  const fs=require('node:fs')
  const old=process.env.LOCALAPPDATA
  const tmp=fs.mkdtempSync(require('node:path').join(process.cwd(),'vault-test-'))
  process.env.LOCALAPPDATA=tmp
  try {
    vault('save','fake-token')
    assert.equal(vault('load'),'fake-token')
    vault('logout')
    assert.throws(()=>vault('load'))
  } finally {process.env.LOCALAPPDATA=old;fs.rmSync(tmp,{recursive:true,force:true})}
})
test('CLI aliases and limits',async()=>{
  const {options}=require('./index')
  assert.deepEqual(options(['history',id,'-n','5','--yaml']),{yaml:true,action:{cmd:'read',id,count:5}})
  assert.throws(()=>options(['chats','-n','0']))
  const user={chat:{getActiveFriendMessageSessions:async()=>({sessions:[1,2].map(n=>({steamid_friend:n,time_last_message:new Date(n)}))})},getPersonas:async()=>({})}
  assert.deepEqual((await run(user,options(['chats','-n','1']).action)).map(s=>s.id),['2'])
  assert.equal((await run({steamID:id},options(['status']).action)).account,id)
})
test('login uses hidden password and Guard input',async()=>{
  const login=require('./login')
  const {EAuthSessionGuardType:G}=require('steam-session')
  for (const type of [G.EmailCode,G.DeviceCode]) {
    const inputs=[' user ',' pass ','12345']
    const flags=[]
    let submitted
    await login({startWithCredentials:async data=>{
      assert.deepEqual(data,{accountName:'user',password:' pass '})
      return {actionRequired:true,validActions:[{type}]}
    },submitSteamGuardCode:async code=>{submitted=code}},parse(['login']).qr,
      (_,hidden=false)=>{flags.push(hidden);return inputs.shift()})
    assert.deepEqual(flags,[false,true,true])
    assert.equal(submitted,'12345')
  }
})
test('QR is opt-in and prints both the code and URL',async()=>{
  const lines=[]
  const url='https://example.invalid/login'
  await require('./login')({startWithQR:async()=>({qrChallengeUrl:url})},
    parse(['login','--qr']).qr,assert.fail,line=>lines.push(line))
  assert.ok(lines[0].includes('\n'))
  assert.equal(lines[1],url)
  assert.throws(()=>parse(['login','--qr','unexpected']))
})

test('achievement options validate app IDs and reject extra arguments',()=>{
  assert.deepEqual(require('./index').options(['achievements','250900','--summary','--yaml']),
    {yaml:true,action:{cmd:'achievements',appId:250900,summary:true}})
  for (const id of ['0','-1','4294967296','1a']) assert.throws(()=>parse(['achievements',id]))
  assert.throws(()=>parse(['achievements','1','--summary','extra']))
})
test('achievement masks include bit 31 and missing groups, independent of timestamps',()=>{
  const {format}=require('./achievements')
  const stats={1:{bits:{31:{name:'a',display:{name:{schinese:'甲'}}}}},2:{bits:[{name:'b'}]},3:{bits:[{name:'c'}]}}
  const data={stats:[{stat_id:1,stat_value:2147483648},{stat_id:3,stat_value:1}],
    achievement_blocks:[{achievement_id:3,unlock_time:[1]}]}
  const {achievements}=format(stats,data,{appId:7})
  assert.deepEqual(achievements.map(a=>a.unlocked),[true,false,true])
  assert.equal(achievements[0].name,'甲')
  assert.equal(achievements[0].unlockedAt,null)
  assert.equal(achievements[2].unlockedAt,'1970-01-01T00:00:01.000Z')
  assert.deepEqual(format(stats,data,{appId:7,summary:true}),{appId:7,unlocked:2,total:3,percentage:66.67})
  assert.equal(format({},data,{}).percentage,null)
  assert.throws(()=>format(undefined,data,{}))
})

test('version flags report package version without login',()=>{
  const {execFileSync}=require('node:child_process')
  for(const flag of ['--version','-V'])
    assert.equal(execFileSync(process.execPath,[require.resolve('./index'),flag],{encoding:'utf8'}).trim(),
      require('./package.json').version)
})
