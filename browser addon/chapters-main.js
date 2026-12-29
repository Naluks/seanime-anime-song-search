// Runs inside the page (so it can see what the video player downloads). It only looks for the opening / ending times a player
// gets from its site (JSON with intro / outro, or chapter files) and hands them to chapters-page.js. Nothing is changed on the page.
(function () {
    if (window.__ass_main) return
    window.__ass_main = true
    var say = function (m) { try { m.source = "ass-main"; window.postMessage(m, "*") } catch (e) {} }
    var num = function (v) { var n = Number(v); return isFinite(n) ? n : NaN }
    var pair = function (o) {
        if (!o) return null
        var s, e
        if (Array.isArray(o)) { s = num(o[0]); e = num(o[1]) }
        else if (typeof o === "object") {
            s = num(o.start !== undefined ? o.start : o.startTime !== undefined ? o.startTime : o.begin !== undefined ? o.begin : o.from)
            e = num(o.end !== undefined ? o.end : o.endTime !== undefined ? o.endTime : o.to)
        }
        return s >= 0 && e > s && e < 36000 ? [s, e] : null
    }
    var OPK = { intro: 1, opening: 1, op: 1, introduction: 1 }, EDK = { outro: 1, ending: 1, ed: 1, credits: 1 }
    function findSkip(o, depth, out) {
        if (!o || typeof o !== "object" || depth > 6) return
        if (Array.isArray(o)) { for (var i = 0; i < o.length && i < 50; i++) findSkip(o[i], depth + 1, out); return }
        Object.keys(o).forEach(function (k) {
            var lk = k.toLowerCase()
            if (OPK[lk]) { var p = pair(o[k]); if (p && !out.op) out.op = p }
            else if (EDK[lk]) { var q = pair(o[k]); if (q && !out.ed) out.ed = q }
            else if (o[k] && typeof o[k] === "object") findSkip(o[k], depth + 1, out)
        })
    }
    function look(text) {
        try {
            if (typeof text !== "string" || text.length < 10 || text.length > 3000000) return
            var t = text.charAt(0) === "\ufeff" ? text.slice(1) : text
            if (t.slice(0, 6) === "WEBVTT") {
                if (/(intro|opening|outro|ending|credits|\bOP\b|\bED\b)/i.test(t)) say({ kind: "vtt", text: t.slice(0, 200000) })
                return
            }
            var c = t.charAt(0)
            if (c !== "{" && c !== "[") return
            if (!/(intro|outro|opening|ending|credits)/i.test(t)) return
            var out = {}
            findSkip(JSON.parse(t), 0, out)
            if (out.op || out.ed) say({ kind: "skip", op: out.op || null, ed: out.ed || null })
        }
        catch (e) {}
    }
    try {
        var of = window.fetch
        if (typeof of === "function") window.fetch = function () {
            var p = of.apply(this, arguments)
            try { p.then(function (res) { try { if (res && res.ok) res.clone().text().then(look, function () {}) } catch (e) {} }, function () {}) } catch (e) {}
            return p
        }
    }
    catch (e) {}
    try {
        var send = XMLHttpRequest.prototype.send
        XMLHttpRequest.prototype.send = function () {
            try {
                this.addEventListener("load", function () {
                    try { var rt = this.responseType; if (rt === "" || rt === "text") look(this.responseText); else if (rt === "json" && this.response) look(JSON.stringify(this.response)) } catch (e) {}
                })
            } catch (e) {}
            return send.apply(this, arguments)
        }
    }
    catch (e) {}
})()
