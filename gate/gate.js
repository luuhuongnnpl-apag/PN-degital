/* PNG · PHÚC NGUYÊN GATE (03/12/2026)
   Cổng gom các đường web cần dùng. Ai cũng xem; quản trị (Google dhnv / nnpl) thêm, sửa, xóa, đổi thứ tự.
   Dữ liệu: Firestore png/config { groups:[{id,name,links:[{id,name,url,ab,note}]}], t, by }.
   Chưa có dữ liệu trên Firestore thì dùng bộ mặc định DEF; bản gần nhất được nhớ trong máy để mở nhanh. */
(function () {
  "use strict";
  var $ = function (s) { return document.querySelector(s); };
  var ADMINS = ["luuhuong.dhnv@gmail.com", "luuhuong.nnpl@gmail.com"];
  var SLOTS = 3; // số "đường chờ" cuối mỗi nhóm
  var PALETTE = [["#173f66", "#3c6ea3"], ["#8a1c1c", "#c0392b"], ["#2e7d6b", "#58a37a"], ["#6a3fa0", "#9a73c9"], ["#b45309", "#e08a3c"], ["#1d5677", "#6fa8d6"], ["#8e2c3f", "#c4566a"], ["#3e4a57", "#607d8b"]];
  var uid = function () { return Math.random().toString(36).slice(2, 9); };
  function L(name, url, ab, note) { return { id: uid(), name: name, url: url, ab: ab || "", note: note || "" }; }
  var DEF = { groups: [
    { id: "pn", name: "Hệ sinh thái Phúc Nguyên", links: [
      L("Phúc Nguyên Digital", "https://luuhuongnnpl-apag.github.io/PN-degital/", "PND", "Kho tài liệu số"),
      L("Phúc Nguyên Library", "https://luuhuongnnpl-apag.github.io/phuc-nguyen-library/", "PNL", "Web học tập cho sinh viên"),
      L("Phúc Nguyên Work", "https://luuhuongnnpl-apag.github.io/Phuc-nguyen-work/", "PNW", "Lịch công tác, kê khai"),
      L("Phân công thi", "https://luuhuongnnpl-apag.github.io/PN-degital/phan-cong-thi/", "PCT", "Ra đề, coi thi, chấm thi của Tổ")] },
    { id: "hv", name: "Học viện – Khoa", links: [
      L("Lịch tuần Học viện", "https://lichtuan.apag.edu.vn/", "LT"),
      L("Cổng thông tin Học viện", "https://apag.edu.vn/", "HV")] },
    { id: "pl", name: "Tra cứu pháp luật", links: [
      L("Thư viện pháp luật", "https://thuvienphapluat.vn/", "TVPL"),
      L("CSDL quốc gia về văn bản pháp luật", "https://vbpl.vn/", "VBPL"),
      L("Văn bản Chính phủ", "https://vanban.chinhphu.vn/", "VBCP"),
      L("Công báo", "https://congbao.chinhphu.vn/", "CB"),
      L("Án lệ – Tòa án nhân dân tối cao", "https://anle.toaan.gov.vn/", "AL")] },
    { id: "cc", name: "Công cụ làm việc", links: [
      L("Google Drive", "https://drive.google.com/drive/my-drive", "GD"),
      L("Gmail", "https://mail.google.com/mail/", "GM"),
      L("Google Calendar", "https://calendar.google.com/", "GC"),
      L("Gemini", "https://gemini.google.com/", "GE"),
      L("NotebookLM", "https://notebooklm.google.com/", "NB"),
      L("ChatGPT", "https://chatgpt.com/", "GPT"),
      L("Claude", "https://claude.ai/", "CL"),
      L("Canva", "https://www.canva.com/", "CV"),
      L("Azota", "https://azota.vn/", "AZ")] }
  ] };

  var CFG = null, FB = null, ADMIN = false, USER = null;
  var LS = { get: function (k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function fold(s) { return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/gi, "d").toLowerCase(); }
  function host(u) { try { return new URL(u).hostname.replace(/^www\./, ""); } catch (e) { return ""; } }
  function abOf(l) { return (l.ab || String(l.name || "?").split(/\s+/).map(function (w) { return w[0]; }).join("").slice(0, 3)).toUpperCase(); }
  function colorOf(s) { var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return PALETTE[h % PALETTE.length]; }
  // Trạng thái đồng bộ với máy chủ — để biết link mới đã lên chung hay mới chỉ nằm trong máy này
  function sync(kind, msg) { var e = $("#sync"); e.className = "sync " + kind; e.textContent = msg; }
  function hm(d) { return ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2) + " " + ("0" + d.getDate()).slice(-2) + "/" + ("0" + (d.getMonth() + 1)).slice(-2); }
  function toast(m) { var t = $("#toast"); t.textContent = m; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(function () { t.hidden = true; }, 3500); }
  function isPN(u) { return /luuhuongnnpl-apag\.github\.io/.test(u); }

  /* ---------- Hiển thị ---------- */
  function tile(l, g, i, n) {
    var c = colorOf(l.name), h = host(l.url);
    // Biểu tượng của trang (favicon); không tải được thì hiện chữ viết tắt
    var ic = isPN(l.url) ? '<span class="ic pn" style="--c1:#173f66;--c2:#3c6ea3"><img src="../assets/logo.png" alt=""><em>' + esc(abOf(l)) + "</em></span>"
      : '<span class="ic" style="--c1:' + c[0] + ";--c2:" + c[1] + '"><img src="https://www.google.com/s2/favicons?sz=64&domain=' + encodeURIComponent(h) + '" alt="" onerror="this.remove()"><em>' + esc(abOf(l)) + "</em></span>";
    var tools = ADMIN ? '<span class="tools">' + (i > 0 ? '<button type="button" data-mv="-1" title="Lên trước">◀</button>' : "") + (i < n - 1 ? '<button type="button" data-mv="1" title="Xuống sau">▶</button>' : "") +
      '<button type="button" data-ed title="Sửa">✎</button><button type="button" data-del title="Xóa">✕</button></span>' : "";
    return '<a class="lnk" href="' + esc(l.url) + '" target="_blank" rel="noopener" data-g="' + esc(g.id) + '" data-l="' + esc(l.id) + '">' + ic +
      '<span class="tx"><b>' + esc(l.name) + "</b><small>" + esc(l.note || h) + "</small></span>" + tools + "</a>";
  }
  function render() {
    var q = fold($("#q").value.trim()), h = "", total = 0, first = null;
    CFG.groups.forEach(function (g, gi) {
      var links = g.links.filter(function (l) { return !q || fold(l.name + " " + l.url + " " + (l.note || "")).indexOf(q) >= 0; });
      total += links.length; if (!first && links.length) first = links[0];
      if (q && !links.length) return;
      h += '<section class="grp" data-g="' + esc(g.id) + '"><h2 class="grp-t"><span>' + esc(g.name) + '</span><small>' + g.links.length + " web</small>" +
        (ADMIN ? '<span class="gtools">' + (gi > 0 ? '<button type="button" data-gmv="-1" title="Đưa nhóm lên">▲</button>' : "") + (gi < CFG.groups.length - 1 ? '<button type="button" data-gmv="1" title="Đưa nhóm xuống">▼</button>' : "") +
          '<button type="button" data-gren title="Đổi tên nhóm">✎</button>' + (g.links.length ? "" : '<button type="button" data-gdel title="Xóa nhóm trống">✕</button>') + "</span>" : "") + "</h2>";
      h += '<div class="links">' + links.map(function (l, i) { return tile(l, g, q ? -1 : i, q ? 0 : links.length); }).join("");
      if (!q) for (var k = 0; k < SLOTS; k++) h += '<button type="button" class="lnk slot" data-add="' + esc(g.id) + '"><span class="ic">＋</span><span class="tx"><b>Đường chờ</b><small>' + (ADMIN ? "Bấm để đưa web vào" : "Sẽ bổ sung") + "</small></span></button>";
      h += "</div></section>";
    });
    $("#groups").innerHTML = h || '<p class="muted empty">Không tìm thấy web nào.</p>';
    $("#hint").textContent = q ? total + " kết quả" : "";
    render.first = first;
    $("#adminBar").hidden = !ADMIN;
  }
  function renderAcct() {
    var a = $("#acct");
    if (!FB) { a.innerHTML = ""; return; }
    a.innerHTML = USER ? '<span class="who">' + esc(USER.email || "") + (ADMIN ? " · quản trị" : "") + '</span><button type="button" class="btn ghost" id="logout">Đăng xuất</button>'
      : '<button type="button" class="btn ghost" id="login">Đăng nhập quản trị</button>';
  }

  /* ---------- Sửa dữ liệu ---------- */
  function findLink(gid, lid) { var g = CFG.groups.find(function (x) { return x.id === gid; }); return { g: g, i: g ? g.links.findIndex(function (l) { return l.id === lid; }) : -1 }; }
  function save(msg) {
    render(); LS.set("png-cfg", CFG);
    if (!FB || !ADMIN) return;
    FB.db.doc("png/config").set({ groups: CFG.groups, by: USER.email, t: firebase.firestore.FieldValue.serverTimestamp() })
      .then(function () { toast(msg || "Đã lưu."); })
      .catch(function (e) { toast("Chưa lưu được lên máy chủ: " + e.message); sync("bad", "⚠ Thay đổi mới chỉ lưu trong máy này, CHƯA lên máy chủ (" + e.message + ")."); });
  }
  var EDIT = null; // {gid, lid} hoặc {gid} khi thêm mới
  function openDlg(gid, lid) {
    EDIT = { gid: gid, lid: lid || null };
    var l = lid ? findLink(gid, lid) : null, cur = l ? l.g.links[l.i] : { name: "", url: "", ab: "", note: "" };
    $("#dlgTitle").textContent = lid ? "Sửa liên kết" : "Đưa web vào đường chờ";
    $("#fName").value = cur.name; $("#fUrl").value = cur.url; $("#fAb").value = cur.ab || ""; $("#fNote").value = cur.note || ""; $("#fErr").textContent = ""; $("#fName").placeholder = "Ví dụ: Lịch tuần Học viện";
    $("#fGroup").innerHTML = CFG.groups.map(function (g) { return '<option value="' + esc(g.id) + '"' + (g.id === gid ? " selected" : "") + ">" + esc(g.name) + "</option>"; }).join("");
    $("#dlg").showModal(); setTimeout(function () { (lid ? $("#fName") : $("#fUrl")).focus(); }, 30);
  }
  $("#dlgForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var name = $("#fName").value.trim(), url = $("#fUrl").value.trim(), gid = $("#fGroup").value;
    if (url && !/^https?:\/\//i.test(url)) url = "https://" + url;
    if (!name) name = host(url);
    if (!name || !host(url)) { $("#fErr").textContent = "Nhập tên và địa chỉ web hợp lệ (https://…)."; return; }
    var rec = { name: name, url: url, ab: $("#fAb").value.trim(), note: $("#fNote").value.trim() };
    if (EDIT.lid) {
      var f = findLink(EDIT.gid, EDIT.lid), old = f.g.links[f.i];
      Object.assign(old, rec);
      if (gid !== EDIT.gid) { f.g.links.splice(f.i, 1); CFG.groups.find(function (g) { return g.id === gid; }).links.push(old); }
    } else { rec.id = uid(); CFG.groups.find(function (g) { return g.id === gid; }).links.push(rec); }
    $("#dlg").close(); save(EDIT.lid ? "Đã sửa." : "Đã thêm " + name + ".");
  });
  $("#dlgCancel").addEventListener("click", function () { $("#dlg").close(); });
  // Dán địa chỉ trước: tự gợi ý tên theo tên miền
  $("#fUrl").addEventListener("input", function () { var h = host(/^https?:/.test(this.value) ? this.value : "https://" + this.value); $("#fName").placeholder = h ? "Để trống sẽ lấy: " + h : "Ví dụ: Lịch tuần Học viện"; });

  $("#groups").addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    var gEl = b.closest("[data-g]"), gid = gEl && gEl.dataset.g, a = b.closest(".lnk[data-l]");
    if (b.dataset.add !== undefined) { e.preventDefault(); if (!ADMIN) { toast("Đăng nhập quản trị (góc trên bên phải) để đưa web vào."); return; } openDlg(b.dataset.add); return; }
    if (!ADMIN) return;
    e.preventDefault(); e.stopPropagation();
    var g = CFG.groups.find(function (x) { return x.id === gid; }), gi = CFG.groups.indexOf(g);
    if (a) {
      var f = findLink(gid, a.dataset.l);
      if (b.dataset.ed !== undefined) openDlg(gid, a.dataset.l);
      else if (b.dataset.del !== undefined) { var x = g.links.splice(f.i, 1)[0]; save("Đã xóa " + x.name + "."); }
      else if (b.dataset.mv) { var j = f.i + +b.dataset.mv, t = g.links[j]; g.links[j] = g.links[f.i]; g.links[f.i] = t; save("Đã đổi thứ tự."); }
      return;
    }
    if (b.dataset.gmv) { var k = gi + +b.dataset.gmv, tg = CFG.groups[k]; CFG.groups[k] = g; CFG.groups[gi] = tg; save("Đã đổi thứ tự nhóm."); }
    else if (b.dataset.gren !== undefined) { var nm = prompt("Tên nhóm", g.name); if (nm && nm.trim()) { g.name = nm.trim().slice(0, 60); save("Đã đổi tên nhóm."); } }
    else if (b.dataset.gdel !== undefined) { CFG.groups.splice(gi, 1); save("Đã xóa nhóm."); }
  });
  $("#addGroup").addEventListener("click", function () { var nm = prompt("Tên nhóm mới", ""); if (nm && nm.trim()) { CFG.groups.push({ id: uid(), name: nm.trim().slice(0, 60), links: [] }); save("Đã thêm nhóm " + nm.trim() + "."); } });
  $("#q").addEventListener("input", render);
  $("#q").addEventListener("keydown", function (e) { if (e.key === "Enter" && render.first) window.open(render.first.url, "_blank", "noopener"); if (e.key === "Escape") { this.value = ""; render(); } });
  document.addEventListener("keydown", function (e) { if (e.key === "/" && document.activeElement !== $("#q") && !$("#dlg").open) { e.preventDefault(); $("#q").focus(); } });
  $("#acct").addEventListener("click", function (e) {
    if (e.target.id === "login") FB.auth.signInWithPopup(new firebase.auth.GoogleAuthProvider()).catch(function (x) { toast("Chưa đăng nhập được: " + x.message); });
    if (e.target.id === "logout") FB.auth.signOut();
  });

  /* ---------- Khởi động ---------- */
  CFG = LS.get("png-cfg") || JSON.parse(JSON.stringify(DEF));
  render();
  if (window.firebase) {
    try {
      // Dùng app mặc định để chung phiên đăng nhập với PND (cùng tên miền)
      var app = firebase.apps.length ? firebase.app() : firebase.initializeApp({ apiKey: "AIzaSyCIYY-dzhJ4rUYsXvBQivIxcziUC3hR1-U", authDomain: "phuc-nguyen-library.firebaseapp.com", projectId: "phuc-nguyen-library", storageBucket: "phuc-nguyen-library.firebasestorage.app", messagingSenderId: "842652271567", appId: "1:842652271567:web:e1e23a9d3a0f21d07988ba" });
      FB = { db: app.firestore(), auth: app.auth() };
      FB.db.doc("png/config").onSnapshot(function (d) {
        if (d.exists && d.data().groups) {
          CFG = { groups: d.data().groups }; LS.set("png-cfg", CFG);
          var t = d.data().t && d.data().t.toDate ? d.data().t.toDate() : null;
          sync("ok", "☁ Đã đồng bộ máy chủ" + (t ? " · cập nhật lần cuối " + hm(t) : ""));
        } else { if (!LS.get("png-cfg")) CFG = JSON.parse(JSON.stringify(DEF)); sync("warn", "Máy chủ chưa có danh sách — đang dùng bộ mặc định. Quản trị thêm một link là danh sách lên máy chủ."); }
        if (!$("#dlg").open) render();
      }, function (e) { sync("bad", "⚠ Không đọc được danh sách trên máy chủ (" + e.code + ") — đang hiện bản lưu trong máy / mặc định. Cần quy tắc Firestore cho png."); });
      FB.auth.onAuthStateChanged(function (u) {
        USER = u && !u.isAnonymous ? u : null;
        ADMIN = !!(USER && ADMINS.indexOf((USER.email || "").toLowerCase()) >= 0);
        if (USER && !ADMIN) toast("Tài khoản này chỉ xem; quản trị dùng luuhuong.dhnv hoặc luuhuong.nnpl.");
        renderAcct(); render();
      });
    } catch (e) { console.warn(e); }
  }
  renderAcct();
})();
