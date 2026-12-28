#!/usr/bin/env node
const {spawnSync} = require('node:child_process')
const usage = `steam-cli login [--qr] | logout | status | chats [-n 1-100]
steam-cli recent [-n 1-100]
steam-cli achievements <AppID> [--summary]
steam-cli history <SteamID64> [-n 1-100]
steam-cli send <SteamID64> "message" [--confirm]
steam-cli --version | -V
Output: --json (default) or --yaml. Aliases: list, read.`

function options(argv) {
  const args = [...argv]
  const yaml = args.at(-1)==='--yaml'
  if (yaml || args.at(-1)==='--json') args.pop()
  if (args[0]==='chats') args[0]='list'
  if (args[0]==='history') args[0]='read'
  const pos = ['recent','list'].includes(args[0]) ? 1 : args[0]==='read' ? 2 : -1
  if (pos>0 && ['-n','--limit'].includes(args[pos])) {
    if (args.length!==pos+2 || !/^([1-9]\d?|100)$/.test(args[pos+1])) throw Error(usage)
    args.splice(pos,1)
    if (pos===1) return {yaml, action:{cmd:args[0],count:Number(args[1])}}
  }
  return {yaml, action:parse(args)}
}

function vault(mode, input) {
  const r = spawnSync('C:/Program Files/PowerShell/7/pwsh.exe',
    ['-NoProfile','-NonInteractive','-File',__dirname+'/session.ps1',mode],
    {input, encoding:'utf8', timeout:10000})
  if (r.status !== 0) throw Error('无法访问登录凭据，请运行 steam-cli login 或检查 DPAPI')
  return r.stdout.trim()
}

function parse([cmd,id,value,flag,...extra]) {
  if (cmd==='achievements' && /^[1-9]\d{0,9}$/.test(id) && Number(id)<=0xffffffff &&
      (value===undefined || value==='--summary') && flag===undefined)
    return {cmd,appId:Number(id),summary:value==='--summary'}
  if (cmd==='login' && id==='--qr' && value===undefined) return {cmd,qr:true}
  if (['login','logout','list','status','recent'].includes(cmd) && id === undefined) return {cmd}
  if (/^\d{17}$/.test(id) && BigInt(id)>76561197960265728n && BigInt(id)<=76561202255233023n) {
    if (cmd==='read' && flag===undefined && /^([1-9]\d?|100)$/.test(value??'20'))
      return {cmd,id,count:Number(value??20)}
    if (cmd==='send' && value?.trim() && value!=='--confirm' && !extra.length &&
        (flag===undefined || flag==='--confirm'))
      return {cmd,id,message:value,confirmed:!!flag}
  }
  throw Error(usage)
}

async function run(user, a) {
  if (a.cmd==='achievements') return require('./achievements').query(user,a)
  if (a.cmd==='status') return {authenticated:true,account:String(user.steamID)}
  if (a.cmd==='list') {
    const result = await user.chat.getActiveFriendMessageSessions()
    const sessions = result.sessions.sort((x,y)=>y.time_last_message-x.time_last_message).slice(0,a.count)
    const ids = sessions.map(s=>String(s.steamid_friend))
    const {personas} = ids.length ? await user.getPersonas(ids).catch(()=>({})) : {}
    return sessions.map((s,i)=>({id:ids[i],name:personas?.[ids[i]]?.player_name??null,
      unread:s.unread_message_count??0,last:s.time_last_message}))
  }
  if (a.cmd==='read') {
    const {messages,more_available} = await user.chat.getFriendMessageHistory(a.id,
      {maxCount:a.count,wantBbcode:false})
    return {more:more_available,messages:messages.sort((a,b)=>a.server_timestamp-b.server_timestamp ||
      a.ordinal-b.ordinal).map(m=>({from:String(m.sender),me:String(m.sender)===String(user.steamID),
      time:m.server_timestamp,text:m.message}))}
  }
  if (a.cmd!=='send') throw Error(usage)
  if (!a.confirmed) return {preview:true,to:a.id,text:a.message}
  await user.chat.sendFriendMessage(a.id,a.message)
  return {sent:true,to:a.id}
}

async function main(args) {
  if (args.length===1 && ['--version','-V'].includes(args[0])) return finish(require('./package.json').version)
  if (!args.length || args[0]==='--help') return finish(usage)
  const {action:a,yaml} = options(args)
  yamlOutput = yaml
  if (a.cmd==='recent') return finish(require('./recent').recent(a.count))
  if (a.cmd==='logout') { vault('logout'); return finish({localSessionRemoved:true}) }
  if (a.cmd==='send' && !a.confirmed) return finish(await run(null,a))
  if (a.cmd==='login') {
    const {LoginSession,EAuthTokenPlatformType} = require('steam-session')
    const s = new LoginSession(EAuthTokenPlatformType.SteamClient)
    s.on('error',fail)
    s.once('timeout',()=>fail(Error('登录已超时')))
    s.once('authenticated',()=>{
      try { vault('save',s.refreshToken); finish({account:String(s.steamID)}) }
      catch(e) { fail(e) }
    })
    return require('./login')(s,a.qr)
  }
  const refreshToken = vault('load')
  const SteamUser = require('steam-user')
  const user = new SteamUser({autoRelogin:false,dataDirectory:null,renewRefreshTokens:false})
  setTimeout(()=>fail(Error('Steam 请求超时')),45000)
  user.on('error',fail)
  user.once('loggedOn',async()=>{
    try {
      const result = await run(user,a)
      user.logOff()
      finish(result)
    } catch(e) { fail(e) }
  })
  user.logOn({refreshToken,logonID:1734921})
}
let yamlOutput = false
function finish(value) {
  const output = typeof value==='string' ? value : yamlOutput ?
    require('yaml').stringify(JSON.parse(JSON.stringify(value))).trimEnd() : JSON.stringify(value,null,2)
  process.stdout.write(output+'\n',()=>process.exit(0))
}
function fail(e) {
  console.error(e.message)
  process.exit(1)
}
if (require.main===module) main(process.argv.slice(2)).catch(fail)
module.exports={parse,run,vault,options}
