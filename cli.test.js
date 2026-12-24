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
