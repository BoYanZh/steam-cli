const {parse} = require('binarykvparser')
const schema = require('steam-user/protobufs/generated/_load.js')
const EMsg = require('steam-user/enums/EMsg')

function localize(value) {
  return typeof value === 'string' ? value : value?.schinese || value?.english || null
}

function format(stats, response, {appId, summary}) {
  if (!stats) throw Error('Steam 未返回游戏统计定义，无法判断成就进度')
  const masks = new Map(response.stats.map(s => [s.stat_id, s.stat_value]))
  const times = new Map(response.achievement_blocks.map(b => [b.achievement_id, b.unlock_time]))
  const achievements = []
  for (const [group, stat] of Object.entries(stats)) {
    if (!stat?.bits) continue
    for (const [bit, entry] of Object.entries(stat.bits)) {
      if (!entry?.name) continue
      if (!/^([0-9]|[12][0-9]|3[01])$/.test(bit)) throw Error('Steam 成就位编号异常')
      // Steam may omit zero-valued groups or timestamps for older unlocks.
      const unlocked = Boolean((masks.get(Number(group)) >>> Number(bit)) & 1)
      const time = times.get(Number(group))?.[bit]
      achievements.push({
        id: entry.name, name: localize(entry.display?.name) || entry.name,
        description: localize(entry.display?.desc), unlocked,
        unlockedAt: unlocked && time ? new Date(time * 1000).toISOString() : null
      })
    }
  }
  const total = achievements.length
  const unlocked = achievements.filter(a => a.unlocked).length
  const result = {appId, unlocked, total, percentage: total ? Math.round(unlocked * 10000 / total) / 100 : null}
  if (!summary) result.achievements = achievements
  return result
}

async function query(user, action) {
  const id = String(action.appId)
  // steam-user ships the protobuf definitions but has no public wrapper for this message.
  const request = schema.CMsgClientGetUserStats.encode({
    game_id: id, steam_id_for_user: String(user.steamID), schema_local_version: -1, crc_stats: 0
  }).finish()
  const body = await new Promise(resolve =>
    user._send({msg: EMsg.ClientGetUserStats, proto: {}}, request, resolve))
  const response = schema.CMsgClientGetUserStatsResponse.decode(body.toBuffer())
  if (response.eresult !== 1 || String(response.game_id) !== id || !response.schema.length)
    throw Error('无法读取 AppID ' + id + ' 的成就，Steam EResult=' + response.eresult)
  return format(parse(response.schema)[id]?.stats, response, action)
}

module.exports = {query, format}
