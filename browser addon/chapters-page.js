// Looks at the video of the page (and of the frames inside it) for opening / ending times: chapter tracks of the video, chapter files
// and the skip-intro data its player downloads (found by chapters-main.js). The times go to the add-on, which keeps them for that
// anime and episode. Only numbers and the page title are used.
(function () {
    var chrome = globalThis.browser || globalThis.chrome
    if (!chrome || !chrome.runtime || window.__ass_page) return
    window.__ass_page = true
    var found = { op: null, ed: null }
    var last = ""
    var OP = /(^|[^a-z0-9])(op|opening|intro|introduction|abertura|apertura|vorspann)([^a-z0-9]|$)|\u30aa\u30fc\u30d7\u30cb\u30f3\u30b0|\u0437\u0430\u0441\u0442\u0430\u0432\u043a\u0430/i
    var ED = /(^|[^a-z0-9])(ed|ending|outro|credits|encerramento|cierre|abspann)([^a-z0-9]|$)|\u30a8\u30f3\u30c7\u30a3\u30f3\u30b0|\u0442\u0438\u0442\u0440\u044b/i
    var closeTo = function (a, b) { return Math.abs((a[1] - a[0]) - 90) <= Math.abs((b[1] - b[0]) - 90) }
    function fromChapters(list, duration) {
        var out = { op: null, ed: null }
        var L = list.filter(function (c) { return c && isFinite(c.start) }).sort(function (a, b) { return a.start - b.start })
        L.forEach(function (c, i) {
            var end = isFinite(c.end) && c.end > c.start ? c.end : (L[i + 1] ? L[i + 1].start : duration)
            var len = end - c.start
            if (!(len >= 10)) return
            var isOp = OP.test(c.text), isEd = ED.test(c.text)
            if (isOp === isEd) return
            var iv = [c.start, end]
            if (isOp && len <= 480 && (!out.op || closeTo(iv, out.op))) out.op = iv
            if (isEd && len <= 600 && (!out.ed || closeTo(iv, out.ed))) out.ed = iv
        })
        return out
    }
    function parseVtt(text) {
        var secs = function (t) { var p = t.replace(",", ".").split(":").map(Number); return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p.length === 2 ? p[0] * 60 + p[1] : NaN }
        var out = []
        text.split(/\r?\n\r?\n/).forEach(function (b) {
            var lines = b.split(/\r?\n/), i = 0
            while (i < lines.length && lines[i].indexOf("-->") < 0) i++
            if (i >= lines.length) return
            var m = lines[i].match(/([\d:.,]+)\s*-->\s*([\d:.,]+)/)
            if (!m) return
            out.push({ text: lines.slice(i + 1).join(" ").replace(/<[^>]*>/g, "").trim(), start: secs(m[1]), end: secs(m[2]) })
        })
        return out
    }
    function take(res) {
        if (!res) return
        if (res.op && (!found.op || closeTo(res.op, found.op))) found.op = res.op
        if (res.ed && (!found.ed || closeTo(res.ed, found.ed))) found.ed = res.ed
    }
    function scanVideos() {
        var vs = document.getElementsByTagName("video")
        for (var i = 0; i < vs.length; i++) {
            var v = vs[i], tt = v.textTracks
            if (!tt) continue
            for (var k = 0; k < tt.length; k++) {
                var t = tt[k]
                if (t.kind !== "chapters" && t.kind !== "metadata") continue
                try { if (t.mode === "disabled") t.mode = "hidden" } catch (e) {}
                var cues = t.cues
                if (!cues || !cues.length) continue
                var list = []
                for (var c = 0; c < cues.length; c++) list.push({ text: String(cues[c].text || "").replace(/<[^>]*>/g, "").trim(), start: cues[c].startTime, end: cues[c].endTime })
                take(fromChapters(list, v.duration))
            }
        }
    }
    function duration() {
        var vs = document.getElementsByTagName("video"), d = 0
        for (var i = 0; i < vs.length; i++) if (vs[i].duration > d && isFinite(vs[i].duration)) d = vs[i].duration
        return Math.round(d)
    }
    function report() {
        var d = duration()
        var sig = JSON.stringify([found.op, found.ed, d])
        if ((!found.op && !found.ed) || sig === last) return
        last = sig
        try { chrome.runtime.sendMessage({ type: "ass-times", op: found.op, ed: found.ed, duration: d }) } catch (e) {}
    }
    window.addEventListener("message", function (e) {
        var m = e.data
        if (e.source !== window || !m || m.source !== "ass-main") return
        if (m.kind === "skip") take({ op: m.op, ed: m.ed })
        else if (m.kind === "vtt" && typeof m.text === "string") take(fromChapters(parseVtt(m.text), duration()))
        report()
    })
    var n = 0
    var timer = setInterval(function () {
        n++
        if (document.getElementsByTagName("video").length) { scanVideos(); report() }
        if (n > 400) clearInterval(timer)
    }, 3000)
})()
