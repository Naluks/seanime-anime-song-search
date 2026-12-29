// Opening / ending times that a streaming site's player gives (found by chapters-page.js): kept for the anime and episode of that
// page, and added to the community database when sending is on.
import { getSettings, titleFromPage, searchAnime, episodeFromText, whoAmI, sbPost, load, save, titleOf, clean } from "./lib.js"

const names = (m) => {
    const t = (m && m.title) || {}
    return [t.romaji, t.english, t.native].concat((m && m.synonyms) || []).map((x) => clean(x).toLowerCase().replace(/[^a-z0-9\u00c0-\uffff]+/g, "")).filter(Boolean)
}
const key = (t) => clean(t).toLowerCase().replace(/[^a-z0-9\u00c0-\uffff]+/g, "")
const resolved = {}
// the anime of a watching page: only when its title is the name of one anime (a wrong guess is better than none only for the person, not for everybody)
async function animeOfPage(tab, settings) {
    const k = clean(tab.url)
    if (resolved[k] !== undefined) return resolved[k]
    let found = null
    for (const cand of titleFromPage(tab.title).slice(0, 2)) {
        const nc = key(cand)
        if (nc.length < 3) continue
        let list = []
        try { list = await searchAnime(cand, settings) } catch (e) {}
        const hit = list.filter((m) => names(m).indexOf(nc) >= 0)
        if (hit.length === 1) { found = hit[0]; break }
    }
    resolved[k] = found
    return found
}
const okIv = (iv, kind, dur) => iv && iv.length === 2 && iv[1] > iv[0] && (kind === "op" ? iv[1] - iv[0] <= 480 : iv[1] - iv[0] <= 600) && iv[1] - iv[0] >= 10 && (!dur || iv[1] <= dur + 5)

export async function saveFromSite(tab, msg) {
    if (!tab || !/^https?:/i.test(clean(tab.url)) || !msg) return
    const settings = await getSettings()
    const ep = episodeFromText(tab.url, tab.title)
    if (!(ep > 0)) return
    const dur = Number(msg.duration) > 60 ? Number(msg.duration) : 0
    const got = {}
    ;["op", "ed"].forEach((k) => { if (okIv(msg[k], k, dur)) got[k] = { startTime: Math.round(msg[k][0] * 10) / 10, endTime: Math.round(msg[k][1] * 10) / 10 } })
    if (!got.op && !got.ed) return
    const media = await animeOfPage(tab, settings)
    if (!media) return
    const id = "site-" + media.id + ":" + ep
    const old = (await load(id, null)) || {}
    const next = Object.assign({}, old, { at: Date.now(), duration: dur || old.duration || 0 })
    ;["op", "ed"].forEach((k) => { if (got[k]) next[k] = got[k] })
    if (JSON.stringify([old.op, old.ed, old.duration || 0]) === JSON.stringify([next.op, next.ed, next.duration || 0])) return
    await save(id, next)
    if (!settings.autoSend) return
    const who = (await whoAmI()).slice(0, 40)
    const rows = []
    ;["op", "ed"].forEach((k) => { if (got[k]) rows.push({ anilist_id: media.id, episode: ep, kind: k, start_time: got[k].startTime, end_time: got[k].endTime, duration: next.duration > 0 ? next.duration : null, source: "Streaming site", by_name: who, title: titleOf(media).slice(0, 200) }) })
    try { await sbPost("skip_times", rows, "anilist_id,episode,kind,by_name", true) }
    catch (e) {
        try { await sbPost("skip_times", rows.map((r) => ({ anilist_id: r.anilist_id, episode: r.episode, kind: r.kind, start_time: r.start_time, end_time: r.end_time, by_name: r.by_name })), "anilist_id,episode,kind,by_name", true) } catch (e2) {}
    }
}
