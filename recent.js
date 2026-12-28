const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const {execFileSync} = require('node:child_process')
const {parse} = require('kvparser')

function titles() {
  const relative = 'ExtensionsData/AgentExport_9af1226f-0616-4a02-ae86-310675316b06/library.json'
  const files = process.env.PLAYNITE_LIBRARY ? [process.env.PLAYNITE_LIBRARY] : [
    path.join(process.env.APPDATA || os.homedir(),'Playnite',relative),
    path.join(process.env.SCOOP || path.join(os.homedir(),'scoop'),'persist','Playnite',relative)
  ].filter(f => fs.existsSync(f))
  if (files.length !== 1) return new Map()
  try {
    const {Games} = JSON.parse(fs.readFileSync(files[0],'utf8').replace(/^\uFEFF/,''))
    return new Map(Games.filter(g => g.Source === 'Steam').map(g => [String(g.GameId),g.Name]))
  } catch { return new Map() }
}

function records(text, names, count) {
  let apps
  try {
    const root = Object.values(parse(text))[0]
    apps = root.Software.Valve.Steam.apps
  } catch { throw Error('Cannot parse Steam localconfig.vdf') }
  if (!apps || typeof apps !== 'object') throw Error('Missing Steam apps in localconfig.vdf')
  const rows = []
  for (const [id,app] of Object.entries(apps)) {
    const seconds = Number(app?.LastPlayed)
    if (!/^[1-9]\d*$/.test(id) || Number(id)>0xffffffff ||
        !Number.isSafeInteger(seconds) || seconds<=0 || seconds>0xffffffff) continue
    rows.push({appId:Number(id),name:names.get(id) || null,lastPlayed:new Date(seconds*1000).toISOString()})
  }
  return rows.sort((a,b) => b.lastPlayed.localeCompare(a.lastPlayed)).slice(0,count)
}

function recent(count) {
  const script = [
    '$root=(Get-ItemProperty HKCU:\\Software\\Valve\\Steam).SteamPath',
    '$uid=(Get-ItemProperty HKCU:\\Software\\Valve\\Steam\\ActiveProcess).ActiveUser',
    'if (!$root -or !$uid) {exit 1}',
    'Join-Path $root "userdata/$uid/config/localconfig.vdf"'
  ].join('; ')
  let text
  try {
    const file = execFileSync('C:/Program Files/PowerShell/7/pwsh.exe',
      ['-NoProfile','-NonInteractive','-Command',script],
      {encoding:'utf8',timeout:8000,windowsHide:true,stdio:['ignore','pipe','ignore']}).trim()
    text = fs.readFileSync(file,'utf8')
  } catch { throw Error('Cannot read active Steam profile. Start Steam and sign in locally.') }
  return records(text,titles(),count)
}
module.exports = {recent,records}
