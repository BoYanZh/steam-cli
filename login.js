const readline = require('node:readline')
const {Writable} = require('node:stream')
const {EAuthSessionGuardType: Guard} = require('steam-session')

function prompt(label, hidden=false) {
  if (!process.stdin.isTTY) throw Error('请在交互式终端运行 steam-cli login')
  const output = hidden ? new Writable({write(chunk, enc, done) { done() }}) : process.stderr
  const rl = readline.createInterface({input:process.stdin, output, terminal:true, historySize:0})
  return new Promise((resolve,reject)=>{
    rl.once('SIGINT',()=>rl.close())
    rl.once('close',()=>{
      if (hidden) process.stderr.write('\n')
      reject(Error('已取消登录'))
    })
    if (hidden) process.stderr.write(label)
    rl.question(hidden ? '' : label, answer=>{
      resolve(answer)
      rl.close()
    })
  })
}

async function login(session, qr, ask=prompt, print=console.error) {
  if (qr) {
    const {qrChallengeUrl} = await session.startWithQR()
    require('qrcode-terminal').generate(qrChallengeUrl,{small:true},print)
    print(qrChallengeUrl)
    return
  }
  const accountName = (await ask('Steam 登录账号名：')).trim()
  if (!accountName) throw Error('账号不能为空')
  const password = await ask('密码（输入不显示）：',true)
  if (!password) throw Error('密码不能为空')
  const result = await session.startWithCredentials({accountName,password})
  if (!result.actionRequired) return
  const types = result.validActions.map(action=>action.type)
  const device = types.includes(Guard.DeviceConfirmation)
  const email = types.includes(Guard.EmailConfirmation)
  if (device) print('可在 Steam 手机应用中批准登录。')
  if (email) print('可在邮件中批准登录。')
  if (types.includes(Guard.EmailCode) || types.includes(Guard.DeviceCode)) {
    const source = types.includes(Guard.EmailCode) ? '邮件' : '手机'
    const code = (await ask(source+' Steam Guard 验证码（输入不显示）：',true)).trim()
    if (code) await session.submitSteamGuardCode(code)
    else if (!device && !email) throw Error('验证码不能为空')
  } else if (!device && !email) throw Error('不支持该验证方式，请尝试 steam-cli login --qr')
}
module.exports = login
