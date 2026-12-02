/* PHÚC NGUYÊN · PHÂN CÔNG THI (bản thử 02/12/2026)
   Dữ liệu: data.json (dựng từ các file phân công của Tổ). Công khai, chỉ đọc.
   Loại việc: rade (hạn nộp đề) · coithi · hoithi (hỏi thi vấn đáp) · cham (chấm thi) · phuckhao · nhapdiem (sinh tự động: ngày thi − rules.nhapDiem). */
(function () {
  "use strict";
  var $ = function (s) { return document.querySelector(s); };
  var D = null, EX = {}, ITEMS = [], CONF = [], CONF_BY = {};
  var TYPES = {
    coithi: { name: "Coi thi", cls: "t-coi" },
    hoithi: { name: "Hỏi thi vấn đáp", cls: "t-hoi" },
    rade: { name: "Hạn nộp đề", cls: "t-de" },
    cham: { name: "Chấm thi", cls: "t-cham" },
    nhapdiem: { name: "Hạn nhập điểm QT", cls: "t-diem" },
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
    // Hạn nhập điểm quá trình: ngày thi − rules.nhapDiem (không gắn người — GV dạy lớp tự theo dõi)
    D.exams.forEach(function (e) {
      if (!e.ngay) return;
      ITEMS.push({ id: "nd-" + e.id, type: "nhapdiem", exam: e.id, who: [], date: addDays(e.ngay, -D.rules.nhapDiem), ky: e.ky, coso: e.coso, src: e.src, hpName: e.hp, note: "Trước ngày thi " + D.rules.nhapDiem + " ngày (" + fmt(e.ngay) + ")" });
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
    ITEMS.forEach(function (it) { if (it.span && it.date) it.who.forEach(function (w) { (by[w + "|" + it.date] = by[w + "|" + it.date] || []).push(it); }); });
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
  function card(it, opts) {
    opts = opts || {};
    var t = TYPES[it.type], c = CONF_BY[it.id], e = it.exam ? EX[it.exam] : null;
    var h = '<div class="card ' + t.cls + (c ? " conflict" : "") + '">';
    h += '<div class="c-type">' + (c ? "⚠ " : "") + esc(t.name) + (opts.date ? ' · <b>' + fmtShort(it.date) + "</b>" : "") + '<span class="c-ky">' + esc(it.coso || "") + "</span></div>";
    h += '<div class="c-hp">' + esc(it.hpName) + "</div>";
    var meta = [];
    var tl = timeLabel(it); if (tl) meta.push(tl);
    if (it.phong) meta.push(it.phong);
    if (it.lop) meta.push("Lớp " + it.lop);
    if (e && (it.type === "rade" || it.type === "cham")) meta.push("Thi " + fmt(e.ngay) + (e.nhanDe ? " (nhận đề)" : ""));
    if (meta.length) h += '<div class="c-meta">' + esc(meta.join(" · ")) + "</div>";
    if (it.who.length) h += '<div class="c-who">' + it.who.map(function (w) { return '<span class="' + (c && c[w] ? "w-bad" : "") + (opts.me === w ? " w-me" : "") + '">' + esc(w) + "</span>"; }).join("") + "</div>";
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
  var typeOn = { coithi: 1, hoithi: 1, rade: 1, cham: 1, nhapdiem: 1, phuckhao: 0 };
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
    ["#fKy", "#fCoso", "#fWho", "#fPast"].forEach(function (s) { $(s).addEventListener("change", renderLich); });
    $("#fTypes").addEventListener("change", function (e) { var k = e.target.dataset.type; if (k) { typeOn[k] = e.target.checked ? 1 : 0; renderLich(); } });
  }
  function renderLich() {
    var ky = $("#fKy").value, cs = $("#fCoso").value, w = $("#fWho").value, past = $("#fPast").checked, t0 = today();
    var list = ITEMS.filter(function (it) {
      return it.date && typeOn[it.type] && (!ky || it.ky === ky) && (!cs || it.coso === cs) && (!w || it.who.indexOf(w) >= 0) && (past || it.date >= t0);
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
  function myItems(me) { return ITEMS.filter(function (it) { return it.who.indexOf(me) >= 0; }).sort(function (a, b) { return (a.date || "9999") < (b.date || "9999") ? -1 : (a.date || "9999") > (b.date || "9999") ? 1 : (a.span ? a.span.s : 0) - (b.span ? b.span.s : 0); }); }
  function countdown(d) {
    var n = dayDiff(d);
    return n < 0 ? '<span class="cd past">' + -n + " ngày trước</span>" : n === 0 ? '<span class="cd now">Hôm nay</span>' : n === 1 ? '<span class="cd now">Ngày mai</span>' : '<span class="cd' + (n <= 7 ? " soon" : "") + '">còn ' + n + " ngày</span>";
  }
  function renderMe() {
    var me = $("#meSel").value, body = $("#meBody");
    $("#icsBtn").hidden = !me;
    if (!me) { body.innerHTML = '<p class="muted">Chọn tên của mình một lần — máy sẽ nhớ cho lần sau.</p>'; return; }
    LS.set("pnt-me", me);
    var all = myItems(me), t0 = today();
    var next = all.filter(function (i) { return i.date && i.date >= t0; }), past = all.filter(function (i) { return i.date && i.date < t0; }), nod = all.filter(function (i) { return !i.date; });
    var cnt = {}; all.forEach(function (i) { cnt[i.type] = (cnt[i.type] || 0) + 1; });
    var mc = CONF.filter(function (c) { return c.who === me; });
    var h = '<div class="sum">' + ["coithi", "hoithi", "rade", "cham", "phuckhao"].map(function (k) { return '<div class="sum-i ' + TYPES[k].cls + '"><b>' + (cnt[k] || 0) + "</b><span>" + TYPES[k].name + "</span></div>"; }).join("") + "</div>";
    if (mc.length) h += '<div class="warn-box"><b>⚠ ' + mc.length + " chỗ trùng lịch cần xem lại</b>" + mc.map(function (c) { return "<div>" + fmt(c.date) + ": " + esc(TYPES[c.a.type].name + " " + c.a.hpName.slice(0, 40)) + " ↔ " + esc(TYPES[c.b.type].name + " " + c.b.hpName.slice(0, 40)) + " — " + esc(c.why) + "</div>"; }).join("") + "</div>";
    h += '<h3 class="sec">SẮP TỚI · ' + next.length + " việc</h3>" + (next.length ? '<div class="tl">' + next.map(function (i) { return '<div class="tl-row"><div class="tl-d">' + DOW[parse(i.date).getDay()] + "<br><b>" + fmt(i.date) + "</b>" + countdown(i.date) + "</div>" + card(i, { me: me }) + "</div>"; }).join("") + "</div>" : '<p class="muted">Không còn việc sắp tới.</p>');
    if (nod.length) h += '<h3 class="sec">KHÔNG CÓ NGÀY CỐ ĐỊNH</h3><div class="cards">' + nod.map(function (i) { return card(i, { me: me }); }).join("") + "</div>";
    if (past.length) h += '<details class="past"><summary>Việc đã qua (' + past.length + ")</summary><div class=\"cards\">" + past.map(function (i) { return card(i, { me: me, date: true }); }).join("") + "</div></details>";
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
      h += '<h3 class="sec">' + esc(k) + "</h3>" + '<div class="table-wrap"><table class="grid hp"><thead><tr><th>Học phần</th><th>Hình thức</th><th>Ngày thi</th><th>Ra đề · hạn nộp</th><th>Hỏi thi / chấm thi</th><th>Phúc khảo</th><th>Hạn nhập điểm QT</th></tr></thead><tbody>';
      groups[k].sort(function (a, b) { return a.e.ngay < b.e.ngay ? -1 : 1; }).forEach(function (g) {
        var e = g.e, nd = addDays(e.ngay, -D.rules.nhapDiem);
        var cham = g.recs.filter(function (r) { return r.type === "cham" || r.type === "hoithi"; }).map(function (r) {
          return '<div class="' + (CONF_BY[r.id] ? "bad" : "") + '">' + (CONF_BY[r.id] ? "⚠ " : "") + (r.type === "hoithi" ? fmtShort(r.date) + (r.lop ? " · " + esc(r.lop) : "") + ": " : r.until ? "Hạn " + fmtShort(r.until) + ": " : r.from ? "Từ " + fmtShort(r.from) + ": " : "") + esc(r.who.join(", ")) + "</div>";
        }).join("");
        h += "<tr><td><b>" + esc(e.hp) + "</b>" + (e.ma ? '<div class="muted">' + esc(e.ma) + (e.tc ? " · " + esc(e.tc) + " TC" : "") + "</div>" : e.tc ? '<div class="muted">' + esc(e.tc) + " TC</div>" : "") + (e.lop ? '<div class="muted">' + esc(e.lop) + "</div>" : "") + "</td>" +
          "<td>" + esc(e.hinhThuc) + "</td><td>" + (e.nhanDe ? "Nhận đề " + esc(e.ngayText.replace(/^.*?(\d)/, "$1")) : fmt(e.ngay)) + "</td>" +
          "<td>" + esc(e.raDe.join(", ")) + '<div class="' + (e.hanDe < t0 ? "muted" : dayDiff(e.hanDe) <= 7 ? "hot" : "") + '">Hạn ' + fmt(e.hanDe) + "</div>" + (e.raDeNote ? '<div class="muted">' + esc(e.raDeNote) + "</div>" : "") + "</td>" +
          "<td>" + (cham || '<span class="muted">—</span>') + "</td><td>" + (e.phucKhao.length ? esc(e.phucKhao.join(", ")) : '<span class="muted">—</span>') + "</td>" +
          '<td class="' + (nd < t0 ? "muted" : dayDiff(nd) <= 7 ? "hot" : "") + '">' + fmt(nd) + "</td></tr>";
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
    var cnt = {}; ITEMS.forEach(function (i) { if (i.type !== "nhapdiem") cnt[i.src] = (cnt[i.src] || 0) + 1; });
    $("#srcBody").innerHTML = '<h3 class="sec">CÁC FILE ĐÃ ĐƯA VÀO</h3><div class="table-wrap"><table class="grid"><thead><tr><th>File</th><th>Ngày bản</th><th>Kỳ thi</th><th>Số việc</th><th>Ghi chú</th></tr></thead><tbody>' +
      D.sources.map(function (s) { return '<tr class="' + (s.old ? "old" : "") + '"><td>' + esc(s.file) + "</td><td>" + fmt(s.ngay) + "</td><td>" + esc(s.ky) + '</td><td class="num">' + (cnt[s.id] || (s.old ? "—" : 0)) + "</td><td>" + esc(s.note) + "</td></tr>"; }).join("") + "</tbody></table></div>" +
      '<h3 class="sec">QUY ƯỚC</h3><ul class="rules"><li>Cùng một kỳ thi có nhiều bản: lấy bản có ngày sau cùng.</li><li>Hạn nộp đề: theo file; file không ghi thì tính trước ngày thi ' + D.rules.hanDe + " ngày (bài tập lớn: trước ngày nhận đề).</li><li>Hạn nhập điểm quá trình: trước ngày thi " + D.rules.nhapDiem + " ngày — giảng viên dạy lớp tự theo dõi.</li><li>Thời gian chấm: theo phân công trong file.</li><li>PH Đà Nẵng: chỉ lấy các dòng tô nền (việc của Tổ). Người chỉ có tên ở file Phân hiệu ghi là “ngoài Tổ”.</li></ul>";
  }

  /* ---------- Điều hướng ---------- */
  var RENDER = { lich: renderLich, toi: renderMe, hp: renderHp, cb: renderCb, "cb-warn": renderWarn, nguon: renderSrc };
  function show(tab, push) {
    if (!RENDER[tab]) tab = "lich";
    document.querySelectorAll("#tabs [data-tab]").forEach(function (b) { b.classList.toggle("on", b.dataset.tab === tab); });
    Object.keys(RENDER).forEach(function (k) { $("#p-" + k).hidden = k !== tab; });
    RENDER[tab]();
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
  }).catch(function (x) { $("#lichBody").innerHTML = '<tr class="notice"><td colspan="4">Chưa tải được dữ liệu: ' + esc(x.message) + "</td></tr>"; });
})();
