/* PHÚC NGUYÊN · PHÂN CÔNG THI (bản thử 02/12/2026; 04/12: CỦA TÔI chia Sáng/Chiều/Khác, bấm ô đếm để lọc, tóm tắt buổi coi thi)
   Dữ liệu: data.json (dựng từ các file phân công của Tổ). Công khai, chỉ đọc.
   Loại việc: rade (hạn nộp đề) · coithi · hoithi (hỏi thi vấn đáp) · cham (chấm thi) · phuckhao.
   03/12/2026: bỏ hạn nhập điểm (nhiều lớp trong kế hoạch thi không phải lớp người trong Tổ dạy; GV dạy lớp tự theo dõi). */
(function () {
  "use strict";
  var $ = function (s) { return document.querySelector(s); };
  var D = null, EX = {}, ITEMS = [], CONF = [], CONF_BY = {}, NOTES = {}, FB = null, CUR = "lich";
  // Đánh dấu của từng người (Firestore pct_note/{mãViệc__tên}): done, thay (người coi hộ), note
  var DONE_LABEL = { rade: "Đã nộp đề", coithi: "Đã coi xong", hoithi: "Đã hỏi thi xong", cham: "Đã chấm xong, nộp điểm", phuckhao: "Đã chấm phúc khảo" };
  var TYPES = {
    coithi: { name: "Coi thi", cls: "t-coi" },
    hoithi: { name: "Hỏi thi vấn đáp", cls: "t-hoi" },
    rade: { name: "Hạn nộp đề", cls: "t-de" },
    cham: { name: "Chấm thi", cls: "t-cham" },
    phuckhao: { name: "Chấm phúc khảo", cls: "t-pk" }
  };
  var DOW = ["Chủ nhật", "Thứ hai", "Thứ ba", "Thứ tư", "Thứ năm", "Thứ sáu", "Thứ bảy"];
  var LS = { get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function pad(n) { return String(n).padStart(2, "0"); }
  function iso(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function parse(s) { var p = s.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function today() { return iso(new Date()); }
  function addDays(s, n) { var d = parse(s); d.setDate(d.getDate() + n); return iso(d); }
  function fmt(s) { if (!s) return ""; var p = s.split("-"); return p[2] + "/" + p[1] + "/" + p[0]; }
  function fmtShort(s) { var p = s.split("-"); return p[2] + "/" + p[1]; }
  function dayDiff(s) { return Math.round((parse(s) - parse(today())) / 864e5); }
  function mins(t) { var p = t.split(":"); return +p[0] * 60 + +p[1]; }
  function hm(m) { return pad(Math.floor(m / 60)) + "h" + pad(m % 60); }
  function toast(m) { var t = $("#toast"); t.textContent = m; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(function () { t.hidden = true; }, 4000); }
  function slug(n) { return n.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").replace(/[^A-Za-z0-9]+/g, "-"); }
  function nkey(it, w) { return it.id + "__" + slug(w); }
  function noteOf(it, w) { return NOTES[nkey(it, w)] || null; }
  // Người thực tế làm việc (đã tính người coi hộ)
  function eff(it) { return it.who.map(function (w) { var n = noteOf(it, w); return n && n.thay ? n.thay : w; }).filter(function (w, i, a) { return a.indexOf(w) === i; }); }
  var OUT = "Người ngoài Tổ";
  // Việc đã xong: mọi người được phân công đều đã tick
  // Nhờ coi hộ và ghi chú là riêng tư: chỉ chính người đó thấy ở tab CỦA TÔI
  function mine(w) { return CUR === "toi" && $("#meSel").value === w; }
  function isDone(it) { return !!DONE_LABEL[it.type] && it.who.length > 0 && it.who.every(function (w) { var n = noteOf(it, w); return n && n.done; }); }
  function titled(n) { var m = D.members.find(function (x) { return x.name === n; }); return (m && m.title ? m.title + " " : "") + n; }

  /* ---------- Dựng danh sách việc ---------- */
  function build() {
    D.exams.forEach(function (e) { EX[e.id] = e; });
    ITEMS = D.records.map(function (r) {
      var e = r.exam ? EX[r.exam] : null, it = Object.assign({}, r);
      it.ky = r.ky || (e && e.ky); it.coso = r.coso || (e && e.coso); it.src = r.src || (e && e.src);
      it.hpName = r.hp || (e && e.hp) || "";
      if (r.type === "cham") { it.date = r.date || r.from || null; it.until = r.date || null; }
      it.span = spanOf(it);
      return it;
    });
    findConflicts();
  }
  // Khoảng thời gian bận (phút trong ngày) của việc coi thi / hỏi thi
  function spanOf(it) {
    if (it.type !== "coithi" && it.type !== "hoithi") return null;
    var txt = it.timeText || it.time || "", ts = (txt.match(/\d{1,2}h\d{2}/g) || []).map(function (t) { var p = t.split("h"); return +p[0] * 60 + +p[1]; });
    if (!ts.length && it.time) ts = [mins(it.time)];
    if (!ts.length) return { s: 0, e: 24 * 60, whole: true };
    var s = ts[0], e;
    if (/vấn đáp|thực hành/i.test(txt) || it.type === "hoithi") e = s < 12 * 60 ? 11 * 60 + 30 : 17 * 60;
    else if (/–|-/.test(txt) && ts.length === 2) e = ts[1];
    else e = ts[ts.length - 1] + 90;
    return { s: s, e: e };
  }
  function findConflicts() {
    CONF = []; CONF_BY = {};
    var by = {};
    ITEMS.forEach(function (it) { if (it.span && it.date) it.who.forEach(function (w) { if (w === OUT) return; (by[w + "|" + it.date] = by[w + "|" + it.date] || []).push(it); }); });
    Object.keys(by).forEach(function (k) {
      var l = by[k], w = k.split("|")[0];
      for (var i = 0; i < l.length; i++) for (var j = i + 1; j < l.length; j++) {
        var a = l[i], b = l[j], why = "";
        if (a.coso !== b.coso) why = "Khác cơ sở trong cùng ngày (" + a.coso + " – " + b.coso + ")";
        else if (a.span.s < b.span.e && b.span.s < a.span.e) why = "Trùng giờ";
        if (!why) continue;
        CONF.push({ who: w, date: a.date, a: a, b: b, why: why });
        [a.id, b.id].forEach(function (id) { (CONF_BY[id] = CONF_BY[id] || {})[w] = true; });
      }
    });
    CONF.sort(function (x, y) { return x.date < y.date ? -1 : 1; });
  }

  /* ---------- Thẻ việc ---------- */
  function timeLabel(it) {
    if (it.type === "coithi") return it.timeText || "";
    if (it.type === "hoithi") return it.time ? it.time.replace(":", "h") : "";
    if (it.type === "cham") return it.until ? (it.from && it.from !== it.until ? fmtShort(it.from) + " → hạn " + fmtShort(it.until) : "Hạn chấm") : it.from ? "Bắt đầu chấm" : "";
    return "";
  }
  // Tóm tắt buổi coi thi: viết / vấn đáp / phòng máy (dùng ở tab CỦA TÔI)
  function coiKind(it) {
    var s = (it.hpName + " " + (it.phong || "") + " " + (it.timeText || "")).toLowerCase();
    return /máy/.test(s) ? "Coi thi phòng máy" : /vấn đáp|thực hành/.test(s) ? "Coi thi vấn đáp" : "Coi thi viết";
  }
  function card(it, opts) {
    opts = opts || {};
    var t = TYPES[it.type], c = CONF_BY[it.id], e = it.exam ? EX[it.exam] : null, short = opts.compact && it.type === "coithi";
    var h = '<div class="card ' + t.cls + (c ? " conflict" : "") + (isDone(it) ? " is-done" : "") + '">';
    h += '<div class="c-type">' + (c ? "⚠ " : "") + esc(short ? coiKind(it) : t.name) + (opts.date ? ' · <b>' + fmtShort(it.date) + "</b>" : "") + '<span class="c-ky">' + esc(it.coso || "") + "</span></div>";
    h += short ? '<details class="c-hpd"><summary>Xem môn thi</summary><div class="c-hp">' + esc(it.hpName) + "</div></details>" : '<div class="c-hp">' + esc(it.hpName) + "</div>";
    var meta = [];
    var tl = timeLabel(it); if (tl) meta.push(tl);
    if (it.phong) meta.push(it.phong);
    if (it.lop) meta.push("Lớp " + it.lop);
    if (e && (it.type === "rade" || it.type === "cham")) meta.push("Thi " + fmt(e.ngay) + (e.nhanDe ? " (nhận đề)" : ""));
    if (meta.length) h += '<div class="c-meta">' + esc(meta.join(" · ")) + "</div>";
    var notes = [];
    if (it.who.length) h += '<div class="c-who" title="Bấm vào tên để đánh dấu, nhờ coi hộ, ghi chú">' + it.who.map(function (w) {
      var n = noteOf(it, w), own = mine(w), real = own && n && n.thay ? n.thay : w;
      if (own && n && n.note) notes.push(w.split(" ").pop() + ": " + n.note);
      var lab = own && n && n.thay ? "<s>" + esc(w) + "</s> → " + (n.thay === OUT && n.note ? esc(n.note) : esc(n.thay)) + " <i>coi hộ</i>" : esc(w);
      return '<button type="button" data-id="' + esc(it.id) + '" data-w="' + esc(w) + '" class="chip' + (c && c[real] ? " w-bad" : "") + (opts.me === w || opts.me === real ? " w-me" : "") + (n && n.done ? " w-done" : "") + '" title="' + (n && n.done ? esc(DONE_LABEL[it.type] || "Đã xong") : "") + '">' + (n && n.done ? "✓ " : "") + lab + "</button>";
    }).join("") + "</div>";
    if (notes.length) h += '<div class="c-memo">✎ ' + esc(notes.join(" · ")) + "</div>";
    if (it.note && it.type !== "rade" && it.type !== "phuckhao") h += '<div class="c-note">' + esc(it.note) + "</div>";
    else if (it.note && /cần xác nhận|Phân hiệu/.test(it.note)) h += '<div class="c-note">' + esc(it.note.replace(/^Hạn nộp đề( \(đề tay\))? — ?/, "")) + "</div>";
    return h + "</div>";
  }
  function colOf(it) {
    if (it.span && !it.span.whole) return it.span.s < 12 * 60 ? (it.span.e > 12 * 60 + 30 && it.span.e <= 18 * 60 ? [0, 1] : [0]) : it.span.s < 18 * 60 ? [1] : [2];
    return [2];
  }

  /* ---------- LỊCH TỔNG ---------- */
  function fill(sel, list, all) {
    var v = sel.value;
    sel.innerHTML = (all ? '<option value="">' + all + "</option>" : "") + list.map(function (x) { return '<option value="' + esc(x[0]) + '">' + esc(x[1]) + "</option>"; }).join("");
    if (v && list.some(function (x) { return x[0] === v; })) sel.value = v;
  }
  function uniq(a) { return a.filter(function (x, i) { return x && a.indexOf(x) === i; }); }
  function people(inToOnly) { return D.members.filter(function (m) { return !inToOnly || m.inTo; }).map(function (m) { return [m.name, (m.title ? m.title + " " : "") + m.name + (m.inTo ? "" : " (ngoài Tổ)")]; }); }
  var typeOn = { coithi: 1, hoithi: 1, rade: 1, cham: 1, phuckhao: 0 };
  function initFilters() {
    var kys = uniq(ITEMS.map(function (i) { return i.ky; }));
    fill($("#fKy"), kys.map(function (k) { return [k, k]; }), "Tất cả kỳ thi");
    fill($("#hpKy"), kys.map(function (k) { return [k, k]; }), "Tất cả kỳ thi");
    fill($("#fCoso"), uniq(ITEMS.map(function (i) { return i.coso; })).map(function (k) { return [k, k]; }), "Tất cả cơ sở");
    fill($("#fWho"), people(false), "Tất cả cán bộ");
    fill($("#meSel"), people(false), "— Chọn tên —");
    $("#fTypes").innerHTML = Object.keys(TYPES).filter(function (k) { return k !== "phuckhao"; }).map(function (k) {
      return '<label class="tchip ' + TYPES[k].cls + '"><input type="checkbox" data-type="' + k + '"' + (typeOn[k] ? " checked" : "") + "> " + TYPES[k].name + "</label>";
    }).join("");
    ["#fKy", "#fCoso", "#fWho", "#fPast", "#fDone"].forEach(function (s) { $(s).addEventListener("change", renderLich); });
    $("#fTypes").addEventListener("change", function (e) { var k = e.target.dataset.type; if (k) { typeOn[k] = e.target.checked ? 1 : 0; renderLich(); } });
  }
  function renderLich() {
    var ky = $("#fKy").value, cs = $("#fCoso").value, w = $("#fWho").value, past = $("#fPast").checked, showDone = $("#fDone").checked, t0 = today();
    var list = ITEMS.filter(function (it) {
      return it.date && typeOn[it.type] && (!ky || it.ky === ky) && (!cs || it.coso === cs) && (!w || it.who.indexOf(w) >= 0) && (past || it.date >= t0) && (showDone || !isDone(it));
    });
    var days = {};
    list.forEach(function (it) { (days[it.date] = days[it.date] || []).push(it); });
    var keys = Object.keys(days).sort(), h = "";
    keys.forEach(function (d) {
      var cols = [[], [], []];
      days[d].sort(function (a, b) { return (a.span ? a.span.s : 9999) - (b.span ? b.span.s : 9999); }).forEach(function (it) { colOf(it).forEach(function (c) { cols[c].push(it); }); });
      var dd = parse(d);
      h += '<tr class="' + (d === t0 ? "today-row" : d < t0 ? "past-row" : "") + '"><th class="dt-day" scope="row"><div class="dname">' + DOW[dd.getDay()].toUpperCase() + '</div><div class="ddate">' + fmt(d) + "</div></th>";
      cols.forEach(function (c, i) { h += '<td data-label="' + ["Sáng", "Chiều", "Khác"][i] + '"' + (c.length ? ' class="filled"' : "") + ">" + c.map(function (it) { return card(it, { me: w }); }).join("") + "</td>"; });
      h += "</tr>";
    });
    $("#lichBody").innerHTML = h || '<tr class="notice"><td colspan="4">Không có việc nào theo bộ lọc này.</td></tr>';
  }

  /* ---------- CỦA TÔI ---------- */
  function myItems(me) { return ITEMS.filter(function (it) { return it.who.indexOf(me) >= 0 || eff(it).indexOf(me) >= 0; }).sort(function (a, b) { return (a.date || "9999") < (b.date || "9999") ? -1 : (a.date || "9999") > (b.date || "9999") ? 1 : (a.span ? a.span.s : 0) - (b.span ? b.span.s : 0); }); }
  function countdown(d) {
    var n = dayDiff(d);
    return n < 0 ? '<span class="cd past">' + -n + " ngày trước</span>" : n === 0 ? '<span class="cd now">Hôm nay</span>' : n === 1 ? '<span class="cd now">Ngày mai</span>' : '<span class="cd' + (n <= 7 ? " soon" : "") + '">còn ' + n + " ngày</span>";
  }
  var pastOpen = false, doneOpen = false, meType = "";
  // Ô đánh dấu + coi hộ + ghi chú — chỉ người được phân công sửa phần của mình
  function editor(it, me, w) {
    if (w) return edBox(it, w, mine(w));
    if (it.who.indexOf(me) < 0) {
      var by = it.who.filter(function (w) { var n = noteOf(it, w); return n && n.thay === me; });
      return by.length ? '<div class="ed ed-sub">Coi hộ cho: <b>' + esc(by.join(", ")) + "</b></div>" : "";
    }
    return edBox(it, me, true);
  }
  function edBox(it, me, full) {
    if (!DONE_LABEL[it.type]) return "";
    var n = noteOf(it, me) || {}, k = esc(nkey(it, me)), dis = FB ? "" : " disabled";
    var h = '<div class="ed" data-k="' + k + '" data-id="' + esc(it.id) + '">';
    h += '<label class="ed-chk"><input type="checkbox" data-f="done"' + (n.done ? " checked" : "") + dis + "> " + DONE_LABEL[it.type] + "</label>";
    if (full && (it.type === "coithi" || it.type === "hoithi")) {
      h += '<label class="ed-sel">Nhờ coi hộ <select data-f="thay"' + dis + '><option value="">— Không —</option><option' + (n.thay === OUT ? " selected" : "") + ' value="' + OUT + '">' + OUT + ' (ghi tên vào ghi chú)</option>' + D.members.filter(function (m) { return m.inTo && (it.who.indexOf(m.name) < 0 && eff(it).indexOf(m.name) < 0 || n.thay === m.name); }).map(function (m) { return '<option' + (n.thay === m.name ? " selected" : "") + ">" + esc(m.name) + "</option>"; }).join("") + "</select></label>";
    }
    if (full) h += '<input type="text" data-f="note" maxlength="300" placeholder="Ghi chú riêng (chỉ mình thấy)…" value="' + esc(n.note || "") + '"' + dis + ">";
    h += '<span class="ed-st"></span></div>';
    return h;
  }
  function renderMe() {
    var me = $("#meSel").value, body = $("#meBody");
    $("#icsBtn").hidden = !me;
    if (!me) { body.innerHTML = '<p class="muted">Chọn tên của mình một lần — máy sẽ nhớ cho lần sau.</p>'; return; }
    LS.set("pnt-me", me);
    var pd = document.querySelector("#meBody details.past"); pastOpen = !!(pd && pd.open);
    var dd = document.querySelector("#meBody details.done"); doneOpen = !!(dd && dd.open);
    var all = myItems(me), t0 = today(), ft = function (i) { return !meType || i.type === meType; };
    var mineDone = function (i) { var n = noteOf(i, me); return !!(n && n.done); };
    var done = all.filter(mineDone), act = all.filter(function (i) { return !mineDone(i); });
    var cnt = {}; all.forEach(function (i) { cnt[i.type] = (cnt[i.type] || 0) + 1; });
    if (meType && !cnt[meType]) meType = "";
    done = done.filter(ft); act = act.filter(ft);
    var next = act.filter(function (i) { return i.date && i.date >= t0; }), past = act.filter(function (i) { return i.date && i.date < t0; }), nod = act.filter(function (i) { return !i.date; });
    var mc = CONF.filter(function (c) { return c.who === me; });
    var h = '<div class="sum">' + ["coithi", "hoithi", "rade", "cham", "phuckhao"].map(function (k) { return '<button type="button" data-mt="' + k + '" class="sum-i ' + TYPES[k].cls + (meType === k ? " on" : "") + '"' + (cnt[k] ? "" : " disabled") + ' title="Bấm để chỉ xem ' + TYPES[k].name.toLowerCase() + '"><b>' + (cnt[k] || 0) + "</b><span>" + TYPES[k].name + "</span></button>"; }).join("") + "</div>";
    if (meType) h += '<p class="mt-on">Đang chỉ xem: <b>' + TYPES[meType].name + '</b> <button type="button" class="linkish" data-mt="">× Xem tất cả</button></p>';
    if (mc.length) h += '<div class="warn-box"><b>⚠ ' + mc.length + " chỗ trùng lịch cần xem lại</b>" + mc.map(function (c) { return "<div>" + fmt(c.date) + ": " + esc(TYPES[c.a.type].name + " " + c.a.hpName.slice(0, 40)) + " ↔ " + esc(TYPES[c.b.type].name + " " + c.b.hpName.slice(0, 40)) + " — " + esc(c.why) + "</div>"; }).join("") + "</div>";
    var open = !FB ? '<p class="muted">Đang kết nối để đánh dấu, ghi chú…</p>' : "";
    var cm = function (i, d) { return '<div class="me-it">' + card(i, { me: me, compact: true, date: d }) + editor(i, me) + "</div>"; };
    h += open + '<h3 class="sec">SẮP TỚI · ' + next.length + " việc</h3>";
    if (next.length) {
      var days = {};
      next.forEach(function (it) { (days[it.date] = days[it.date] || []).push(it); });
      h += '<div class="table-wrap"><table class="day-table me-table"><thead><tr><th class="dt-day">THỨ, NGÀY</th><th>SÁNG<small>trước 12h00</small></th><th>CHIỀU<small>12h00 – 18h00</small></th><th>KHÁC<small>hạn nộp, chấm thi, việc không ghi giờ</small></th></tr></thead><tbody>';
      Object.keys(days).sort().forEach(function (d) {
        var cols = [[], [], []], dd = parse(d);
        days[d].forEach(function (it) { cols[colOf(it)[0]].push(it); });
        h += '<tr class="' + (d === t0 ? "today-row" : "") + '"><th class="dt-day" scope="row"><div class="dname">' + DOW[dd.getDay()].toUpperCase() + '</div><div class="ddate">' + fmt(d) + "</div>" + countdown(d) + "</th>";
        cols.forEach(function (c, i) { h += '<td data-label="' + ["Sáng", "Chiều", "Khác"][i] + '"' + (c.length ? ' class="filled"' : "") + ">" + c.map(function (it) { return cm(it); }).join("") + "</td>"; });
        h += "</tr>";
      });
      h += "</tbody></table></div>";
    } else h += '<p class="muted">Không còn việc sắp tới' + (meType ? " thuộc loại này" : "") + ".</p>";
    if (nod.length) h += '<h3 class="sec">KHÔNG CÓ NGÀY CỐ ĐỊNH</h3><div class="cards">' + nod.map(function (i) { return cm(i); }).join("") + "</div>";
    if (past.length) h += '<details class="past"' + (pastOpen ? " open" : "") + '><summary>Việc đã qua (' + past.length + ")</summary><div class=\"cards\">" + past.map(function (i) { return cm(i, true); }).join("") + "</div></details>";
    if (done.length) h += '<details class="past done"' + (doneOpen ? " open" : "") + '><summary>✓ Đã xong (' + done.length + ")</summary><div class=\"cards\">" + done.map(function (i) { return cm(i, !!i.date); }).join("") + "</div></details>";
    body.innerHTML = h;
  }
  function ics() {
    var me = $("#meSel").value; if (!me) return;
    var stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
    var L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Phuc Nguyen//Phan cong thi//VI", "CALSCALE:GREGORIAN", "X-WR-CALNAME:Phân công thi – " + me];
    function txt(s) { return String(s).replace(/\\/g, "\\\\").replace(/[,;]/g, function (c) { return "\\" + c; }).replace(/\n/g, "\\n"); }
    myItems(me).filter(function (i) { return i.date; }).forEach(function (i) {
      var d = i.date.replace(/-/g, ""), title = TYPES[i.type].name + ": " + i.hpName;
      L.push("BEGIN:VEVENT", "UID:" + i.id + "-" + d + "@phuc-nguyen-phan-cong-thi", "DTSTAMP:" + stamp);
      if (i.span && !i.span.whole) L.push("DTSTART:" + d + "T" + hm(i.span.s).replace("h", "") + "00", "DTEND:" + d + "T" + hm(Math.min(i.span.e, 1439)).replace("h", "") + "00");
      else L.push("DTSTART;VALUE=DATE:" + d, "DTEND;VALUE=DATE:" + addDays(i.date, 1).replace(/-/g, ""));
      L.push("SUMMARY:" + txt(title), "DESCRIPTION:" + txt([i.coso, i.timeText || "", i.phong || "", i.lop ? "Lớp " + i.lop : "", "Cùng: " + i.who.join(", "), i.note || ""].filter(Boolean).join("\n")));
      if (i.coso) L.push("LOCATION:" + txt(i.coso + (i.phong ? " – " + i.phong : "")));
      L.push("BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + txt(title), "TRIGGER:-P1D", "END:VALARM", "END:VEVENT");
    });
    L.push("END:VCALENDAR");
    // Gấp dòng dài theo chuẩn iCalendar (≤ 75 byte mỗi dòng)
    function fold(line) {
      var out = "", cur = "", enc = new TextEncoder();
      Array.from(line).forEach(function (ch) { if (enc.encode(cur + ch).length > (out ? 74 : 75)) { out += (out ? "\r\n " : "") + cur; cur = ""; } cur += ch; });
      return out ? out + "\r\n " + cur : cur;
    }
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([L.map(fold).join("\r\n")], { type: "text/calendar;charset=utf-8" }));
    a.download = "phan-cong-thi-" + me.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/gi, "d").replace(/\s+/g, "-") + ".ics";
    document.body.appendChild(a); a.click(); a.remove();
    toast("Đã tải tệp lịch. Mở tệp trên điện thoại hoặc nhập vào Google Calendar; mỗi việc có nhắc trước 1 ngày.");
  }

  /* ---------- THEO HỌC PHẦN ---------- */
  function renderHp() {
    var ky = $("#hpKy").value, q = $("#hpQ").value.trim().toLowerCase(), groups = {};
    D.exams.forEach(function (e) {
      if (ky && e.ky !== ky) return;
      var recs = ITEMS.filter(function (i) { return i.exam === e.id; });
      var hay = (e.hp + " " + recs.map(function (r) { return r.who.join(" "); }).join(" ")).toLowerCase();
      if (q && hay.indexOf(q) < 0) return;
      (groups[e.ky] = groups[e.ky] || []).push({ e: e, recs: recs });
    });
    var t0 = today(), h = "";
    Object.keys(groups).forEach(function (k) {
      h += '<h3 class="sec">' + esc(k) + "</h3>" + '<div class="table-wrap"><table class="grid hp"><thead><tr><th>Học phần</th><th>Hình thức</th><th>Ngày thi</th><th>Ra đề · hạn nộp</th><th>Hỏi thi / chấm thi</th><th>Phúc khảo</th></tr></thead><tbody>';
      groups[k].sort(function (a, b) { return a.e.ngay < b.e.ngay ? -1 : 1; }).forEach(function (g) {
        var e = g.e;
        var cham = g.recs.filter(function (r) { return r.type === "cham" || r.type === "hoithi"; }).map(function (r) {
          return '<div class="' + (CONF_BY[r.id] ? "bad" : "") + '">' + (CONF_BY[r.id] ? "⚠ " : "") + (r.type === "hoithi" ? fmtShort(r.date) + (r.lop ? " · " + esc(r.lop) : "") + ": " : r.until ? "Hạn " + fmtShort(r.until) + ": " : r.from ? "Từ " + fmtShort(r.from) + ": " : "") + esc(r.who.join(", ")) + "</div>";
        }).join("");
        h += "<tr><td><b>" + esc(e.hp) + "</b>" + (e.ma ? '<div class="muted">' + esc(e.ma) + (e.tc ? " · " + esc(e.tc) + " TC" : "") + "</div>" : e.tc ? '<div class="muted">' + esc(e.tc) + " TC</div>" : "") + (e.lop ? '<div class="muted">' + esc(e.lop) + "</div>" : "") + "</td>" +
          "<td>" + esc(e.hinhThuc) + "</td><td>" + (e.nhanDe ? "Nhận đề " + esc(e.ngayText.replace(/^.*?(\d)/, "$1")) : fmt(e.ngay)) + "</td>" +
          "<td>" + e.raDe.map(function (w) { var r = g.recs.find(function (x) { return x.type === "rade" && x.who[0] === w; }), n = r && noteOf(r, w); return esc(w) + (n && n.done ? ' <span class="okb">✓ đã nộp</span>' : ""); }).join(", ") + '<div class="' + (e.hanDe < t0 ? "muted" : dayDiff(e.hanDe) <= 7 ? "hot" : "") + '">Hạn ' + fmt(e.hanDe) + "</div>" + (e.raDeNote ? '<div class="muted">' + esc(e.raDeNote) + "</div>" : "") + "</td>" +
          "<td>" + (cham || '<span class="muted">—</span>') + "</td><td>" + (e.phucKhao.length ? esc(e.phucKhao.join(", ")) : '<span class="muted">—</span>') + "</td></tr>";
      });
      h += "</tbody></table></div>";
    });
    $("#hpBody").innerHTML = h || '<p class="muted">Không có học phần phù hợp.</p>';
  }

  /* ---------- THEO CÁN BỘ ---------- */
  function renderCb() {
    var ks = ["coithi", "hoithi", "rade", "cham", "phuckhao"], t0 = today();
    var h = "<thead><tr><th>Cán bộ</th>" + ks.map(function (k) { return "<th>" + TYPES[k].name + "</th>"; }).join("") + "<th>Tổng</th><th>Việc sắp tới gần nhất</th><th>Trùng</th></tr></thead><tbody>";
    D.members.slice().sort(function (a, b) { return (b.inTo - a.inTo) || a.name.split(" ").pop().localeCompare(b.name.split(" ").pop(), "vi"); }).forEach(function (m) {
      var mine = ITEMS.filter(function (i) { return i.who.indexOf(m.name) >= 0; }), c = {};
      mine.forEach(function (i) { c[i.type] = (c[i.type] || 0) + 1; });
      var nx = mine.filter(function (i) { return i.date && i.date >= t0; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; })[0];
      var nc = CONF.filter(function (x) { return x.who === m.name; }).length;
      h += '<tr><td><button type="button" class="linkish" data-me="' + esc(m.name) + '">' + esc(titled(m.name)) + "</button>" + (m.inTo ? "" : ' <span class="muted">(ngoài Tổ)</span>') + "</td>" +
        ks.map(function (k) { return '<td class="num">' + (c[k] || "") + "</td>"; }).join("") + '<td class="num"><b>' + mine.length + "</b></td>" +
        "<td>" + (nx ? fmt(nx.date) + " · " + esc(TYPES[nx.type].name) : '<span class="muted">—</span>') + "</td>" + '<td class="num ' + (nc ? "bad" : "") + '">' + (nc ? "⚠ " + nc : "") + "</td></tr>";
    });
    $("#cbTable").innerHTML = h + "</tbody>";
  }

  /* ---------- CẢNH BÁO TRÙNG ---------- */
  function renderWarn() {
    $("#warnCount").textContent = CONF.length || "";
    if (!CONF.length) { $("#warnBody").innerHTML = '<p class="ok">✓ Không phát hiện trùng lịch coi thi / hỏi thi.</p>'; return; }
    $("#warnBody").innerHTML = '<p class="muted">Kiểm tra mỗi người trong cùng một ngày: trùng giờ coi thi / hỏi thi, hoặc có việc ở hai cơ sở khác nhau. Buổi vấn đáp tính cả buổi (sáng đến 11h30, chiều đến 17h00); việc không ghi giờ tính cả ngày.</p>' +
      CONF.map(function (c) {
        return '<div class="warn-row"><div class="wr-h"><b>' + esc(titled(c.who)) + "</b> · " + DOW[parse(c.date).getDay()] + " " + fmt(c.date) + ' · <span class="bad">' + esc(c.why) + '</span></div><div class="wr-c">' + card(c.a, { me: c.who }) + card(c.b, { me: c.who }) + "</div></div>";
      }).join("");
  }

  /* ---------- NGUỒN ---------- */
  function renderSrc() {
    var cnt = {}; ITEMS.forEach(function (i) { cnt[i.src] = (cnt[i.src] || 0) + 1; });
    $("#srcBody").innerHTML = '<h3 class="sec">CÁC FILE ĐÃ ĐƯA VÀO</h3><div class="table-wrap"><table class="grid"><thead><tr><th>File</th><th>Ngày bản</th><th>Kỳ thi</th><th>Số việc</th><th>Ghi chú</th></tr></thead><tbody>' +
      D.sources.map(function (s) { return '<tr class="' + (s.old ? "old" : "") + '"><td>' + esc(s.file) + "</td><td>" + fmt(s.ngay) + "</td><td>" + esc(s.ky) + '</td><td class="num">' + (cnt[s.id] || (s.old ? "—" : 0)) + "</td><td>" + esc(s.note) + "</td></tr>"; }).join("") + "</tbody></table></div>" +
      '<h3 class="sec">ĐÁNH DẤU, GHI CHÚ GẦN ĐÂY</h3><div id="logBody" class="muted">Đang tải…</div>' +
      '<h3 class="sec">QUY ƯỚC</h3><ul class="rules"><li>Cùng một kỳ thi có nhiều bản: lấy bản có ngày sau cùng.</li><li>Hạn nộp đề: theo file; file không ghi thì tính trước ngày thi ' + D.rules.hanDe + " ngày (bài tập lớn: trước ngày nhận đề).</li><li>Không theo dõi hạn nhập điểm quá trình ở đây (giảng viên dạy lớp tự theo dõi).</li><li>Thời gian chấm: theo phân công trong file.</li><li>PH Đà Nẵng: chỉ lấy các dòng tô nền (việc của Tổ). Người chỉ có tên ở file Phân hiệu ghi là “ngoài Tổ”.</li></ul>";
  }

  function loadLog() {
    if (!FB) { $("#logBody").textContent = "Chưa kết nối."; return; }
    FB.db.collection("pct_log").orderBy("t", "desc").limit(40).get().then(function (q) {
      var byId = {}; ITEMS.forEach(function (i) { byId[i.id] = i; });
      $("#logBody").innerHTML = q.empty ? "Chưa có." : '<div class="table-wrap"><table class="grid"><thead><tr><th>Lúc</th><th>Người ghi</th><th>Việc</th><th>Nội dung</th></tr></thead><tbody>' + q.docs.map(function (d) {
        var x = d.data(), it = byId[String(x.k).split("__")[0]], t = x.t && x.t.toDate ? x.t.toDate() : null;
        return "<tr><td>" + (t ? pad(t.getHours()) + ":" + pad(t.getMinutes()) + " " + pad(t.getDate()) + "/" + pad(t.getMonth() + 1) : "") + "</td><td>" + esc(x.by) + "</td><td>" + (it ? esc(TYPES[it.type].name + " · " + it.hpName.slice(0, 50) + (it.date ? " · " + fmt(it.date) : "")) : "—") + "</td><td>" +
          (x.done ? "✓ " + (it ? DONE_LABEL[it.type] || "Đã xong" : "Đã xong") : "Chưa xong") + "</td></tr>";
      }).join("") + "</tbody></table></div>";
    }).catch(function (e) { $("#logBody").textContent = "Chưa đọc được: " + e.message; });
  }

  /* ---------- Kết nối Firestore (đánh dấu, ghi chú) ---------- */
  function connect() {
    if (!window.firebase) return;
    try {
      var app = firebase.initializeApp({ apiKey: "AIzaSyCIYY-dzhJ4rUYsXvBQivIxcziUC3hR1-U", authDomain: "phuc-nguyen-library.firebaseapp.com", projectId: "phuc-nguyen-library", storageBucket: "phuc-nguyen-library.firebasestorage.app", messagingSenderId: "842652271567", appId: "1:842652271567:web:e1e23a9d3a0f21d07988ba" }, "pct");
      var db = app.firestore(), auth = app.auth();
      FB = { db: db, auth: auth };
      db.collection("pct_note").onSnapshot(function (q) {
        NOTES = {}; q.forEach(function (d) { NOTES[d.id] = d.data(); });
        findConflicts(); refresh(); dlgSync();
      }, function (e) { console.warn(e); toast("Chưa bật được chức năng đánh dấu (cần cập nhật quy tắc Firestore)."); });
    } catch (e) { console.warn(e); }
  }
  function refresh() {
    renderWarn();
    var a = document.activeElement;
    if (CUR === "toi" && a && a.closest && a.closest(".ed") && a.type === "text") return; // đang gõ ghi chú
    if (CUR !== "nguon") RENDER[CUR]();
  }
  function save(ed) {
    var me = $("#meSel").value || "Khách", k = ed.dataset.k, st = ed.querySelector(".ed-st");
    var old = NOTES[k] || {}, fT = ed.querySelector('[data-f="thay"]'), fN = ed.querySelector('[data-f="note"]');
    var data = { done: ed.querySelector('[data-f="done"]').checked, thay: fT ? fT.value : old.thay || "", note: fN ? fN.value.trim().slice(0, 300) : old.note || "", by: me };
    if (old.done === data.done && (old.thay || "") === data.thay && (old.note || "") === data.note) return;
    st.textContent = "Đang lưu…"; st.className = "ed-st";
    var u = FB.auth.currentUser ? Promise.resolve() : FB.auth.signInAnonymously();
    u.then(function () {
      var ts = firebase.firestore.FieldValue.serverTimestamp(), batch = FB.db.batch();
      batch.set(FB.db.collection("pct_note").doc(k), Object.assign({ t: ts }, data));
      batch.set(FB.db.collection("pct_log").doc(), Object.assign({ k: k, t: ts }, data));
      return batch.commit();
    }).then(function () { st.textContent = "✓ Đã lưu"; st.className = "ed-st ok"; })
      .catch(function (e) { st.textContent = "Chưa lưu được: " + e.message; st.className = "ed-st bad"; });
  }
  $("#meBody").addEventListener("click", function (e) { var b = e.target.closest("[data-mt]"); if (b) { meType = meType === b.dataset.mt ? "" : b.dataset.mt; renderMe(); } });
  $("#meBody").addEventListener("change", function (e) { var ed = e.target.closest(".ed[data-k]"); if (ed && FB) save(ed); });
  // Hộp đánh dấu cho bất kỳ ai: bấm vào tên trên thẻ việc
  var DLG = null;
  function openDlg(id, w) {
    var it = ITEMS.find(function (x) { return x.id === id; }); if (!it) return;
    DLG = { it: it, w: w };
    $("#dlgBody").innerHTML = '<div class="dlg-h">' + esc(TYPES[it.type].name) + (it.date ? " · " + fmt(it.date) : "") + '</div><div class="dlg-hp">' + esc(it.hpName) + '</div><div class="dlg-w">Người được phân công: <b>' + esc(titled(w)) + "</b></div>" +
      (DONE_LABEL[it.type] ? edBox(it, w, w === $("#meSel").value) : '<p class="muted">Việc này không cần đánh dấu.</p>') +
      '<p class="muted dlg-by">Ghi nhận bởi: <b>' + esc($("#meSel").value || "Khách") + "</b>" + ($("#meSel").value ? "" : " — chọn tên ở tab CỦA TÔI để ghi đúng người ghi") + "</p>";
    $("#dlg").showModal();
  }
  function dlgSync() { /* giữ nguyên ô đang mở; trạng thái lưu hiện tại chỗ */ }
  document.addEventListener("click", function (e) {
    var b = e.target.closest(".chip[data-id]"); if (b && !b.closest("#dlg")) { e.preventDefault(); openDlg(b.dataset.id, b.dataset.w); }
  });
  $("#dlg").addEventListener("change", function (e) { var ed = e.target.closest(".ed[data-k]"); if (ed && FB) save(ed); });
  $("#dlg").addEventListener("keydown", function (e) { if (e.key === "Enter" && e.target.dataset && e.target.dataset.f === "note") { e.preventDefault(); e.target.blur(); } });
  $("#dlgClose").addEventListener("click", function () { var a = document.activeElement; if (a && a.blur) a.blur(); setTimeout(function () { $("#dlg").close(); }, 50); });
  $("#meBody").addEventListener("keydown", function (e) { if (e.key === "Enter" && e.target.dataset.f === "note") e.target.blur(); });

  /* ---------- Điều hướng ---------- */
  var RENDER = { lich: renderLich, toi: renderMe, hp: renderHp, cb: renderCb, "cb-warn": renderWarn, nguon: function () { renderSrc(); loadLog(); } };
  function show(tab, push) {
    if (!RENDER[tab]) tab = "lich";
    document.querySelectorAll("#tabs [data-tab]").forEach(function (b) { b.classList.toggle("on", b.dataset.tab === tab); });
    Object.keys(RENDER).forEach(function (k) { $("#p-" + k).hidden = k !== tab; });
    CUR = tab; RENDER[tab]();
    if (push !== false) history.replaceState(null, "", "#" + tab);
  }
  $("#tabs").addEventListener("click", function (e) { var b = e.target.closest("[data-tab]"); if (b) show(b.dataset.tab); });
  document.addEventListener("click", function (e) { var b = e.target.closest("[data-me]"); if (b) { $("#meSel").value = b.dataset.me; show("toi"); window.scrollTo(0, 0); } });
  $("#meSel").addEventListener("change", renderMe);
  $("#icsBtn").addEventListener("click", ics);
  $("#hpKy").addEventListener("change", renderHp);
  $("#hpQ").addEventListener("input", renderHp);

  fetch("./data.json?v=" + Date.now()).then(function (r) { return r.json(); }).then(function (d) {
    D = d; build(); initFilters();
    $("#updated").textContent = d.updated.replace("T", " ").replace(/(\d{4})-(\d\d)-(\d\d)/, "$3/$2/$1");
    var me = LS.get("pnt-me"); if (me && D.members.some(function (m) { return m.name === me; })) $("#meSel").value = me;
    renderWarn();
    show(location.hash.slice(1) || "lich", false);
    connect();
  }).catch(function (x) { $("#lichBody").innerHTML = '<tr class="notice"><td colspan="4">Chưa tải được dữ liệu: ' + esc(x.message) + "</td></tr>"; });
})();
