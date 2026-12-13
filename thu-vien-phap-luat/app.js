// THƯ VIỆN PHÁP LUẬT - PN — phân hệ của Phúc Nguyên Digital (GitHub Pages + Firestore, dùng chung đăng nhập PND)
// Dữ liệu: pnpl_docs/{id} (thông tin văn bản) · pnpl_docs/{id}/parts/{n} (toàn văn đã tách Điều/Khoản/Điểm) · pnpl_links/{id} (liên kết)
// Liên kết do máy dò có status "de-xuat"; chỉ hiện chính thức khi quản trị viên xác nhận ("xac-nhan"). "bac-bo" = đã loại.
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, onAuthStateChanged, signOut, signInWithEmailAndPassword } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, updateDoc, collection, getDocs, query, where, writeBatch, limit, getCountFromServer } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";

const LP = window.LawParse;
const FB = { apiKey: "AIzaSyCIYY-dzhJ4rUYsXvBQivIxcziUC3hR1-U", authDomain: "phuc-nguyen-library.firebaseapp.com", projectId: "phuc-nguyen-library", storageBucket: "phuc-nguyen-library.firebasestorage.app", messagingSenderId: "842652271567", appId: "1:842652271567:web:e1e23a9d3a0f21d07988ba" };
const ADMIN_UID = "smoIpuX7qseqTeu9nToc9RYigku1";
const ADMIN_EMAILS = ["luuhuong.dhnv@gmail.com", "luuhuong.nnpl@gmail.com"];
const app = initializeApp(FB);          // ứng dụng mặc định → dùng chung phiên đăng nhập với PND (cùng tên miền)
const auth = getAuth(app);
const db = getFirestore(app);
const C_DOCS = "pnpl_docs", C_LINKS = "pnpl_links";

const $ = s => document.querySelector(s);
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const deacc = s => String(s || "").toLocaleLowerCase("vi").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d");
const clean = o => JSON.parse(JSON.stringify(o));
const fmtD = s => s ? s.split("-").reverse().join("/") : "";
function toast(msg, ms = 3500) { const t = $("#toast"); t.textContent = msg; t.hidden = false; clearTimeout(toast._t); toast._t = setTimeout(() => t.hidden = true, ms); }
function hash(s) { let a = 0x811c9dc5, b = 0x01000193 ^ 0x5bd1e995; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = Math.imul(b ^ c, 2246822519); } return (a >>> 0).toString(16).padStart(8, "0") + (b >>> 0).toString(16).padStart(8, "0"); }
const docIdOf = sh => sh ? sh.replace(/\//g, "-").replace(/\s+/g, "") : "vb-" + Date.now().toString(36);
const TINH_TRANG = { "chua": "Chưa kiểm chứng hiệu lực", "con": "Còn hiệu lực", "mot-phan": "Hết hiệu lực một phần", "het": "Hết hiệu lực" };

// Nhãn tra cứu theo số hiệu, không suy diễn tình trạng hiệu lực hoặc liên kết pháp lý.
const LAND_TOPICS = {
  "31/2024/QH15": "Luật nền; quyền và nghĩa vụ; quản lý đất đai; giao đất; cho thuê đất; chuyển mục đích; thu hồi đất; đăng ký đất đai; giá đất",
  "43/2024/QH15": "Sửa đổi bổ sung; hiệu lực thi hành",
  "47/2026/QH16": "Luật nền; luật mới; chuyển tiếp; giao đất; cho thuê đất; thu hồi đất; giá đất; đăng ký đất đai",
  "29/2026/QH16": "Xử lý vi phạm; dự án tồn đọng; cơ chế đặc thù",
  "254/2025/QH15": "Cơ chế đặc thù; tổ chức thi hành; tháo gỡ vướng mắc",
  "49/2026/NĐ-CP": "Hướng dẫn nghị quyết; giao đất; cho thuê đất; thẩm quyền; thủ tục đất đai",
  "50/2026/NĐ-CP": "Tài chính đất đai; tiền sử dụng đất; tiền thuê đất",
  "230/2025/NĐ-CP": "Tài chính đất đai; miễn giảm; tiền sử dụng đất; tiền thuê đất",
  "226/2025/NĐ-CP": "Sửa đổi bổ sung; hướng dẫn thi hành",
  "102/2024/NĐ-CP": "Hướng dẫn thi hành; giao đất; cho thuê đất; chuyển mục đích; quản lý đất đai",
  "101/2024/NĐ-CP": "Đăng ký đất đai; cấp giấy chứng nhận; điều tra cơ bản; hệ thống thông tin đất đai; sổ đỏ",
  "103/2024/NĐ-CP": "Tài chính đất đai; tiền sử dụng đất; tiền thuê đất",
  "88/2024/NĐ-CP": "Thu hồi đất; bồi thường; hỗ trợ; tái định cư",
  "71/2024/NĐ-CP": "Giá đất; định giá đất; bảng giá đất",
  "151/2025/NĐ-CP": "Thẩm quyền; phân cấp; phân quyền; chính quyền địa phương hai cấp",
  "123/2024/NĐ-CP": "Xử lý vi phạm; xử phạt vi phạm hành chính",
  "281/2026/NĐ-CP": "Xử lý vi phạm; xử phạt vi phạm hành chính; sửa đổi bổ sung",
  "133/VBHN-VPQH": "Văn bản hợp nhất; luật nền",
  "46/VBHN-BNNMT": "Văn bản hợp nhất; hướng dẫn thi hành"
};
function landTopics(m) {
  const key = deacc(m.soHieu).replace(/\s+/g, "");
  const number = Object.keys(LAND_TOPICS).find(k => deacc(k) === key);
  if (number === "47/2026/QH16" && deacc(m.loai).trim() !== "luat") return [];
  return number ? LAND_TOPICS[number].split("; ") : [];
}
function effectiveField(m) { return m.linhVuc || (landTopics(m).length ? "Đất đai" : ""); }
function searchKw(m) { return deacc([m.kw, m.loai, m.ten, m.soHieu, m.coQuan, effectiveField(m), ...landTopics(m), (m.ngayBH || "").slice(0,4)].join(" ")); }
async function persistLandLabels() {
  if (!role.editor) return;
  const rows = docs.filter(d => !d.linhVuc && landTopics(d).length);
  if (!rows.length) return toast("Không còn văn bản đất đai thiếu nhãn.");
  const button = $("#landLabels");
  if (button) button.disabled = true;
  try {
    for (let i=0; i<rows.length; i+=400) {
      const batch = writeBatch(db);
      for (const d of rows.slice(i,i+400)) batch.update(doc(db,C_DOCS,d.id), {linhVuc:"Đất đai",kw:searchKw(d),updatedAt:Date.now()});
      await batch.commit();
    }
    await loadDocs(true);
    renderHome();
    toast("Đã lưu nhãn Đất đai cho "+rows.length+" văn bản.");
  } catch (e) {
    toast("Chưa lưu hết nhãn: "+e.message);
    if (button) button.disabled = false;
  }
}

const T = LP.TYPES;
const COLOR = { "sua-doi": "", "bo-sung": "", "thay-cum-tu": "", "bai-bo": "red", "bo-cum-tu": "red", "het-hieu-luc": "red", "huong-dan": "green", "dan-chieu": "blue" };
const RANK = { "bai-bo": 5, "het-hieu-luc": 5, "sua-doi": 4, "bo-sung": 4, "huong-dan": 2, "dan-chieu": 1 };

// ───────── Quyền ─────────
let user = null, role = { reader: false, editor: false, name: "" };
let docs = [], byId = {}, loadedDocs = false;
const unitCache = {};
async function resolveRole(u) {
  const r = { reader: false, editor: false, name: "" };
  if (!u) return r;
  const email = (u.email || "").toLowerCase();
  if (u.uid === ADMIN_UID || (ADMIN_EMAILS.includes(email) && u.emailVerified)) return { reader: true, editor: true, name: (u.displayName || email || "Quản trị") + " · Quản trị" };
  try {
    if (email) {
      const s = await getDoc(doc(db, "pnd_accounts", email));
      if (s.exists()) {
        const a = s.data(), han = a.hanTs && a.hanTs.toMillis ? a.hanTs.toMillis() : null;
        if (a.disabled !== true && (!han || han > Date.now())) return { reader: true, editor: ["quan-tri", "bien-muc"].includes(a.role), name: a.name || a.username || email };
      }
    }
    const s2 = await getDoc(doc(db, "pnd_users", u.uid));
    if (s2.exists() && s2.data().code) return { reader: true, editor: false, name: "Mã " + s2.data().code };
  } catch (e) { /* không có quyền đọc → khách */ }
  return r;
}
function renderAuth() {
  document.body.classList.toggle("can-edit", role.editor);
  $("#whoami").textContent = role.name;
  $("#btnLogin").hidden = !!(user && role.reader);
  $("#btnLogout").hidden = !user || user.isAnonymous && !role.reader;
}

// ───────── Dữ liệu ─────────
async function loadDocs(force) {
  if (loadedDocs && !force) return;
  let snap;
  try { snap = role.reader ? await getDocs(collection(db, C_DOCS)) : await getDocs(query(collection(db, C_DOCS), where("access", "==", "cong-khai"))); }
  catch (e) { try { snap = await getDocs(query(collection(db, C_DOCS), where("access", "==", "cong-khai"))); } catch (e2) { snap = { docs: [] }; console.warn(e2); } }
  docs = snap.docs.map(d => Object.assign({ id: d.id }, d.data()));
  docs.sort((a, b) => (b.ngayBH || "").localeCompare(a.ngayBH || ""));
  byId = {}; docs.forEach(d => byId[d.id] = d);
  loadedDocs = true;
}
async function loadUnits(id) {
  if (unitCache[id]) return unitCache[id];
  const s = await getDocs(collection(db, C_DOCS, id, "parts"));
  const parts = s.docs.map(d => d.data()).sort((a, b) => a.n - b.n);
  return unitCache[id] = [].concat(...parts.map(p => p.units || []));
}
async function loadLinks(id) {
  const [a, b] = await Promise.all([
    getDocs(query(collection(db, C_LINKS), where("dst.doc", "==", id))),
    getDocs(query(collection(db, C_LINKS), where("src.doc", "==", id)))]);
  const m = {};
  a.docs.concat(b.docs).forEach(d => m[d.id] = Object.assign({ id: d.id }, d.data()));
  return Object.values(m);
}
const visible = (l, showProp) => l.status === "xac-nhan" || (role.editor && showProp && l.status === "de-xuat");
const libMeta = () => docs.map(d => ({ id: d.id, loai: d.loai, ten: d.ten, soHieu: d.soHieu, ngayBH: d.ngayBH }));
function short(d) {
  if (!d) return "(chưa có trong kho)";
  const y = (d.ngayBH || "").slice(0, 4);
  if (/^(Luật|Bộ luật|Hiến pháp|Pháp lệnh)$/.test(d.loai)) return d.loai + " " + d.ten + (y ? " " + y : "");
  return d.loai + " " + (d.soHieu || d.ten);
}
function full(d) { return d ? d.loai + " " + d.ten : ""; }
async function pendingCount() {
  if (!role.editor) return;
  try {
    const [a, b] = await Promise.all([getCountFromServer(query(collection(db, C_LINKS), where("status", "==", "de-xuat"))), getCountFromServer(query(collection(db, C_LINKS), where("status", "==", "de-xuat"), where("dst.doc", "==", null)))]);
    $("#pendN").textContent = (a.data().count - b.data().count) || "";
  } catch (e) { }
}

// Lưu văn bản + dò liên kết + đối chiếu các liên kết đang chờ văn bản này
async function saveDoc(id, meta, units, extra) {
  const old = byId[id];
  extra = { ...extra, linhVuc: extra.linhVuc || effectiveField(meta) };
  const kw = deacc([meta.loai, meta.ten, meta.soHieu, meta.coQuan, extra.linhVuc, ...landTopics(meta), (meta.ngayBH || "").slice(0, 4)].join(" "));
  const rec = clean(Object.assign({}, meta, extra, { kw, nUnits: units.length, updatedAt: Date.now(), updatedBy: (user && user.email) || "" }, old ? {} : { createdAt: Date.now() }));
  // tách phần ≤ ~600 KB
  const parts = []; let cur = [], size = 0;
  units.forEach(u => { const s = JSON.stringify(u).length * 2; if (size + s > 600000 && cur.length) { parts.push(cur); cur = []; size = 0; } cur.push(u); size += s; });
  if (cur.length) parts.push(cur);
  const ops = [];
  if (old) { const s = await getDocs(collection(db, C_DOCS, id, "parts")); s.docs.forEach(d => ops.push(b => b.delete(d.ref))); }
  ops.push(b => b.set(doc(db, C_DOCS, id), rec));
  parts.forEach((p, i) => ops.push(b => b.set(doc(db, C_DOCS, id, "parts", String(i)), clean({ n: i, units: p }))));
  await commit(ops);
  delete unitCache[id];
  byId[id] = Object.assign({ id }, rec);
  if (!old) docs.push(byId[id]);
  await relink(id, meta, units);
  await resolvePending();
  await loadDocs(true);
  await autoCheck(l => l.src.doc === id || l.dst.doc === id);
}
async function commit(ops) {
  for (let i = 0; i < ops.length; i += 400) { const b = writeBatch(db); ops.slice(i, i + 400).forEach(f => f(b)); await b.commit(); }
}
async function relink(id, meta, units) {
  const found = LP.findLinks({ id, meta, units }, libMeta());
  const s = await getDocs(query(collection(db, C_LINKS), where("src.doc", "==", id)));
  const ex = {}; s.docs.forEach(d => ex[d.id] = d.data());
  const ops = [], keep = new Set();
  found.forEach(l => {
    const lid = hash(l.key); keep.add(lid);
    const prev = ex[lid];
    ops.push(b => b.set(doc(db, C_LINKS, lid), clean(Object.assign({}, l, { srcDate: meta.ngayBH || "", srcHL: meta.hieuLucTu || "", auto: true, status: prev ? prev.status : "de-xuat", createdAt: prev && prev.createdAt || Date.now() }))));
  });
  Object.entries(ex).forEach(([lid, l]) => { if (l.auto && !keep.has(lid)) ops.push(b => b.delete(doc(db, C_LINKS, lid))); });
  await commit(ops);
  return found.length;
}
async function resolvePending() {
  const s = await getDocs(query(collection(db, C_LINKS), where("dst.doc", "==", null), limit(2000)));
  const lib = libMeta(), ops = [];
  s.docs.forEach(d => {
    const l = d.data(); if (!l.dst || !l.dst.mention) return;
    const men = { soHieu: l.dst.mention.soHieu, name: l.dst.mention.name };
    const r = LP.resolveMention(men, lib, l.srcDate);
    if (r && r.doc !== l.src.doc) ops.push(b => b.update(d.ref, { "dst.doc": r.doc, "dst.sure": !!r.sure }));
  });
  await commit(ops);
  return ops.length;
}
async function setStatus(lid, status) {
  await updateDoc(doc(db, C_LINKS, lid), { status, reviewedBy: (user && user.email) || "", reviewedAt: Date.now() });
}

// ───────── Đọc tệp ─────────
function loadScript(src) { return new Promise((ok, no) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => no(new Error("Không tải được " + src)); document.head.appendChild(s); }); }
async function fileText(f) {
  const n = f.name.toLowerCase();
  if (n.endsWith(".txt") || n.endsWith(".md")) return await f.text();
  if (n.endsWith(".docx")) {
    if (!window.mammoth) await loadScript("https://cdn.jsdelivr.net/npm/mammoth@1.8.0/mammoth.browser.min.js");
    const r = await window.mammoth.extractRawText({ arrayBuffer: await f.arrayBuffer() });
    return r.value;
  }
  if (n.endsWith(".pdf")) {
    const pdfjs = await import("https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs");
    pdfjs.GlobalWorkerOptions.workerSrc = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs";
    const pdf = await pdfjs.getDocument({ data: await f.arrayBuffer() }).promise;
    let out = "";
    for (let p = 1; p <= pdf.numPages; p++) {
      const c = await (await pdf.getPage(p)).getTextContent();
      let lastY = null;
      c.items.forEach(it => { const y = Math.round(it.transform[5]); if (lastY !== null && Math.abs(y - lastY) > 2) out += "\n"; out += it.str; if (it.hasEOL) { out += "\n"; lastY = null; } else lastY = y; });
      out += "\n";
    }
    if (out.replace(/\s/g, "").length < 50) throw new Error("PDF không có lớp chữ (bản scan). Cần nhận dạng chữ trước, hoặc dùng bản Word.");
    return out;
  }
  if (n.endsWith(".doc")) throw new Error("Tệp .doc (Word cũ) chưa đọc được: mở bằng Word rồi lưu thành .docx.");
  return await f.text();
}

// ───────── Điều hướng ─────────
const main = $("#main");
let view = { showProp: true, showRef: false, tab: "tv" };
async function route() {
  closePanel(); main.onclick = null;
  const prevDoc = cur && cur.d.id; cur = null;
  const h = decodeURIComponent(location.hash.replace(/^#\/?/, ""));
  const [p0, p1, p2] = h.split("/");
  try {
    await loadDocs();
    if (p0 === "vb" && p1) { if (prevDoc !== p1) view.tab = "tv"; return await renderDoc(p1, p2); }
    if (p0 === "them") return renderAdd(p1);
    if (p0 === "them-lien-ket" && p1) return renderAdd(null, p1);
    if (p0 === "cho-duyet") return await renderReview();
    return renderHome();
  } catch (e) { console.error(e); main.innerHTML = `<div class="card"><p class="err">Lỗi: ${esc(e.message)}</p><p class="muted">Nếu báo thiếu quyền: quản trị viên cần dán quy tắc bảo mật của Thư viện pháp luật - PN vào Firebase (một lần).</p></div>`; }
}
window.addEventListener("hashchange", route);

// ───────── Trang chủ ─────────
let ftState = null;
function renderHome() {
  const loais = [...new Set(docs.map(d => d.loai).filter(Boolean))].sort();
  const years = [...new Set(docs.map(d => (d.ngayBH || "").slice(0, 4)).filter(Boolean))].sort().reverse();
  const lvs = [...new Set(docs.map(effectiveField).filter(Boolean))].sort();
  const cnt = {}; docs.forEach(d => cnt[d.loai || "Khác"] = (cnt[d.loai || "Khác"] || 0) + 1);
  main.innerHTML = `
  <div class="hero"><img src="../assets/logo.png" alt="" width="58" height="58" style="border-radius:50%;background:#fff;border:3px solid var(--navy)"><div><h1>THƯ VIỆN PHÁP LUẬT - PN</h1><p>TOÀN VĂN · LIÊN KẾT SỬA ĐỔI, BỔ SUNG, HƯỚNG DẪN GIỮA CÁC VĂN BẢN</p></div></div>
  <form class="search" id="sf"><input id="q" type="search" placeholder="Số hiệu, tên văn bản, cơ quan ban hành… (gõ có dấu hoặc không dấu)"><button class="btn primary">TÌM</button></form>
  <div class="filters">
    <select id="fLoai"><option value="">Tất cả loại văn bản</option>${loais.map(x => `<option>${esc(x)}</option>`).join("")}</select>
    <select id="fNam"><option value="">Mọi năm ban hành</option>${years.map(x => `<option>${x}</option>`).join("")}</select>
    <select id="fLv"><option value="">Mọi lĩnh vực</option>${lvs.map(x => `<option>${esc(x)}</option>`).join("")}</select>
    <select id="fTt"><option value="">Mọi tình trạng</option>${Object.entries(TINH_TRANG).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select>
    <label class="chk"><input type="checkbox" id="fFull"> Tìm cả trong toàn văn</label>
  </div>
  <div class="home-grid"><div><div id="res" class="doclist"></div></div>
  <aside class="side">
    <div class="card"><h3>KHO VĂN BẢN</h3><dl class="stats"><dt>Tổng số văn bản</dt><dd>${docs.length}</dd>${Object.entries(cnt).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join("")}</dl></div>
    <div class="card"><h3>CÁCH ĐỌC</h3><p class="muted" style="margin:0">Mở văn bản: phần <b style="background:var(--hl)">bôi vàng</b> đã được sửa đổi, bổ sung; <b style="background:var(--hl-red)">đỏ</b> bị bãi bỏ; <b style="background:var(--hl-green)">xanh lá</b> được quy định chi tiết. Bấm vào phần bôi màu để xem điều khoản liên quan. Tab <b>Bản cập nhật</b> hiển thị nội dung đã thay bằng quy định mới.</p></div>
    <div class="card ed-only"><h3>QUẢN TRỊ</h3><div class="row"><a class="btn sm primary" href="#/them">＋ Thêm văn bản</a><a class="btn sm" href="#/cho-duyet">Liên kết chờ xác nhận</a><button class="btn sm" id="reAll">Dò lại toàn bộ liên kết</button><button class="btn sm" id="landLabels">Lưu nhãn Đất đai (${docs.filter(d => !d.linhVuc && landTopics(d).length).length})</button></div><p class="muted" id="reMsg"></p></div>
  </aside></div>`;
  if (ftState) { $("#q").value = ftState.q; $("#fLoai").value = ftState.loai; $("#fNam").value = ftState.nam; $("#fLv").value = ftState.lv; $("#fTt").value = ftState.tt; $("#fFull").checked = ftState.full; }
  const run = () => homeResults();
  $("#sf").onsubmit = e => { e.preventDefault(); run(); };
  ["#fLoai", "#fNam", "#fLv", "#fTt", "#fFull"].forEach(s => $(s).onchange = run);
  $("#q").oninput = () => { if (!$("#fFull").checked) run(); };
  const ra = $("#reAll"); if (ra) ra.onclick = relinkAll;
  const ll = $("#landLabels"); if (ll) ll.onclick = persistLandLabels;
  run();
}
async function homeResults() {
  const st = ftState = { q: $("#q").value.trim(), loai: $("#fLoai").value, nam: $("#fNam").value, lv: $("#fLv").value, tt: $("#fTt").value, full: $("#fFull").checked };
  let list = docs.filter(d => (!st.loai || d.loai === st.loai) && (!st.nam || (d.ngayBH || "").startsWith(st.nam)) && (!st.lv || effectiveField(d) === st.lv) && (!st.tt || (d.tinhTrang || "chua") === st.tt));
  const res = $("#res");
  const terms = deacc(st.q).split(/\s+/).filter(Boolean);
  const card = (d, snip) => `<a class="doc" href="#/vb/${encodeURIComponent(d.id)}"><div class="t">${esc(full(d))}</div><div class="m">${esc(d.soHieu || "")}${d.ngayBH ? " · ban hành " + fmtD(d.ngayBH) : ""}${d.hieuLucTu ? " · hiệu lực " + fmtD(d.hieuLucTu) : ""}${d.coQuan ? " · " + esc(d.coQuan) : ""}</div><div class="m"><span class="tag ${d.tinhTrang || "chua"}">${TINH_TRANG[d.tinhTrang || "chua"]}</span>${effectiveField(d) ? `<span class="tag">${esc(effectiveField(d))}</span>` : ""}${d.access !== "cong-khai" ? `<span class="tag">Nội bộ</span>` : ""}</div>${snip || ""}</a>`;
  if (!st.full || !terms.length) {
    if (terms.length) list = list.filter(d => terms.every(t => searchKw(d).includes(t)));
    res.innerHTML = list.length ? list.map(d => card(d)).join("") : `<div class="card muted">${docs.length ? "Không có văn bản phù hợp." : "Kho chưa có văn bản." + (role.editor ? ` <a href="#/them">Thêm văn bản đầu tiên</a>.` : "")}</div>`;
    return;
  }
  res.innerHTML = `<div class="card"><p class="muted">Đang đọc toàn văn ${list.length} văn bản…</p><div class="prog"><i id="pg"></i></div></div>`;
  const hits = []; let done = 0;
  const phrase = st.q.match(/^"(.+)"$/) ? [deacc(st.q.slice(1, -1))] : terms;
  for (const d of list) {
    try {
      const units = await loadUnits(d.id);
      const hs = [];
      for (const u of units) {
        const raw = (u.h ? u.h + " " : "") + u.x.join(" "), t = deacc(raw);
        if (phrase.every(p => t.includes(p))) { hs.push({ u, raw }); if (hs.length >= 5) break; }
      }
      if (hs.length) hits.push({ d, hs });
    } catch (e) { }
    done++; const pg = $("#pg"); if (pg) pg.style.width = (100 * done / list.length) + "%";
  }
  if (ftState !== st) return;
  res.innerHTML = hits.length ? hits.map(({ d, hs }) => card(d, hs.map(({ u, raw }) => {
    const t = deacc(raw), i = Math.max(0, t.indexOf(phrase[0]) - 60);
    return `<div class="s"><b>${esc(LP.unitLabel(u))}:</b> …${esc(raw.slice(i, i + 220))}…</div>`;
  }).join(""))).join("") : `<div class="card muted">Không tìm thấy trong toàn văn.</div>`;
}
async function relinkAll() {
  if (!confirm("Dò lại liên kết cho toàn bộ văn bản? Liên kết đã xác nhận hoặc đã bác bỏ được giữ nguyên trạng thái.")) return;
  const m = $("#reMsg"); let n = 0;
  for (const d of docs) { m.textContent = `Đang dò ${++n}/${docs.length}: ${short(d)}`; const units = await loadUnits(d.id); await relink(d.id, d, units); }
  const r = await resolvePending(); const ck = await autoCheck();
  m.textContent = `Đã dò lại ${docs.length} văn bản; nối thêm ${r} liên kết chờ văn bản; tự xác nhận ${ck.ok}, còn ${ck.bad} cần xem.`; pendingCount();
}

// ───────── Xem văn bản ─────────
let cur = null; // {d, units, byU, kids, inc, out, links}
async function renderDoc(id, unitTarget) {
  const d = byId[id];
  if (!d) { main.innerHTML = `<div class="card">Không tìm thấy văn bản hoặc bạn chưa có quyền xem. <a href="#/">Về trang chủ</a></div>`; return; }
  if (!cur || cur.d.id !== id) {
    main.innerHTML = `<p class="muted pad">Đang tải toàn văn…</p>`;
    const [units, links] = await Promise.all([loadUnits(id), loadLinks(id)]);
    cur = { d, units, links };
  }
  cur.d = d;
  const { units, links } = cur;
  const byU = {}, kids = {}; units.forEach(u => { byU[u.id] = u; (kids[u.p || ""] = kids[u.p || ""] || []).push(u); });
  const near = uid => { let x = uid; while (x && !byU[x]) { const i = x.lastIndexOf("."); x = i > 0 ? x.slice(0, i) : null; } return x; };
  const inc = {}, out = {}, docLevel = [];
  links.forEach(l => {
    if (l.dst && l.dst.doc === id && l.src.doc !== id) {
      if (!l.dst.unit) { docLevel.push(l); return; }
      const k = near(l.dst.unit); if (!k) return;
      l._approx = k !== l.dst.unit;
      (inc[k] = inc[k] || []).push(l);
    }
    if (l.src.doc === id) (out[l.src.unit] = out[l.src.unit] || []).push(l);
  });
  Object.assign(cur, { byU, kids, inc, out, docLevel });
  const nInc = links.filter(l => l.dst && l.dst.doc === id && visible(l, view.showProp)).length;
  const nProp = links.filter(l => l.status === "de-xuat").length;
  const hl = docLevel.filter(l => visible(l, view.showProp));
  main.innerHTML = `
  <div class="vb-head">
    <div class="row" style="justify-content:space-between"><a href="#/" class="muted">← Danh sách văn bản</a>
      <span class="row ed-only"><button class="btn sm" id="edMeta">Sửa thông tin</button><button class="btn sm" id="reOne">Dò lại liên kết</button><a class="btn sm" href="#/them/${encodeURIComponent(id)}">Nạp lại toàn văn</a><button class="btn sm no" id="delDoc">Xóa khỏi thư viện</button></span></div>
    <h1>${esc(full(d))}</h1>
    <div class="vb-meta"><span>Số hiệu: <b>${esc(d.soHieu || "—")}</b></span><span>Cơ quan: <b>${esc(d.coQuan || "—")}</b></span><span>Ban hành: <b>${fmtD(d.ngayBH) || "—"}</b></span><span>Hiệu lực từ: <b>${fmtD(d.hieuLucTu) || "—"}</b></span><span>Tình trạng: <span class="tag ${d.tinhTrang || "chua"}">${TINH_TRANG[d.tinhTrang || "chua"]}</span></span>${effectiveField(d) ? `<span>Lĩnh vực: <b>${esc(effectiveField(d))}</b></span>` : ""}${landTopics(d).length ? `<span>Chủ đề: ${esc(landTopics(d).join(" · "))}</span>` : ""}${d.nguon ? `<span><a href="${esc(d.nguon)}" target="_blank" rel="noopener">Văn bản gốc ↗</a></span>` : ""}</div>
    ${hl.map(l => `<p class="cons-note red" style="margin:6px 0 0">⚠ ${esc(T[l.type].rev)} ${esc(short(byId[l.src.doc]))} (${esc(LP.unitLabel({ id: l.src.unit, t: "x" }))})${l.status === "de-xuat" ? " — máy đề xuất, chưa xác nhận" : ""}</p>`).join("")}
    <div id="metaForm"></div>
    <div class="tabs" role="tablist"><button data-tab="tv" class="${view.tab === "tv" ? "on" : ""}">Toàn văn</button><button data-tab="cn" class="${view.tab === "cn" ? "on" : ""}">Bản cập nhật</button><button data-tab="ld" class="${view.tab === "ld" ? "on" : ""}">Lược đồ liên kết</button></div>
  </div>
  <div class="legend"><span><i style="background:var(--hl)"></i>Sửa đổi, bổ sung</span><span><i style="background:var(--hl-red)"></i>Bãi bỏ</span><span><i style="background:var(--hl-green)"></i>Quy định chi tiết</span><span><i style="background:var(--hl-blue)"></i>Dẫn chiếu</span>
    <label class="chk"><input type="checkbox" id="tgRef" ${view.showRef ? "checked" : ""}> Bôi cả phần được dẫn chiếu</label>
    <label class="chk ed-only"><input type="checkbox" id="tgProp" ${view.showProp ? "checked" : ""}> Hiện liên kết máy đề xuất (viền cam đứt) · ${nProp} chờ xác nhận</label>
    <span>${nInc} liên kết tới văn bản này</span></div>
  <div class="vb-grid"><nav class="toc" id="toc"></nav><article class="text" id="txt"></article></div>`;
  main.querySelectorAll(".tabs button").forEach(b => b.onclick = () => { view.tab = b.dataset.tab; renderDoc(id); });
  $("#tgRef").onchange = e => { view.showRef = e.target.checked; renderDoc(id); };
  const tp = $("#tgProp"); if (tp) tp.onchange = e => { view.showProp = e.target.checked; renderDoc(id); };
  if (role.editor) {
    $("#edMeta").onclick = () => metaForm(d);
    $("#reOne").onclick = async () => { const n = await relink(id, d, units); await resolvePending(); const ck = await autoCheck(l => l.src.doc === id || l.dst.doc === id); toast(`Đã dò lại: ${n} liên kết; tự xác nhận ${ck.ok}, còn ${ck.bad} cần xem.`); cur = null; pendingCount(); renderDoc(id); };
    $("#delDoc").onclick = () => deleteDoc(d);
  }
  // Mục lục
  $("#toc").innerHTML = units.filter(u => ["phan", "chuong", "muc", "dieu"].includes(u.t)).map(u => u.t === "dieu"
    ? `<a href="#u-${esc(u.id)}" data-u="${esc(u.id)}" class="${hasMark(u.id) ? "hit" : ""}">Điều ${esc(u.n)}. ${esc(u.h)}</a>`
    : `<a class="ch" href="#u-${esc(u.id)}" data-u="${esc(u.id)}">${esc(LP.unitLabel(u))}${u.h ? " · " + esc(u.h) : ""}</a>`).join("") || `<span class="muted">Không có mục lục.</span>`;
  $("#toc").onclick = e => { const a = e.target.closest("a[data-u]"); if (!a) return; e.preventDefault(); goUnit(a.dataset.u); };
  const txt = $("#txt");
  if (view.tab === "ld") txt.innerHTML = lineage(d);
  else txt.innerHTML = (kids[""] || []).map(u => unitHTML(u, view.tab === "cn")).join("");
  txt.onclick = onTextClick;
  if (unitTarget) setTimeout(() => goUnit(unitTarget), 30);
}
function hasMark(uid) {
  const ids = Object.keys(cur.inc).filter(k => k === uid || k.startsWith(uid + "."));
  return ids.some(k => cur.inc[k].some(l => visible(l, view.showProp) && (view.showRef || l.type !== "dan-chieu")));
}
function goUnit(uid) {
  let el = document.getElementById("u-" + uid);
  if (!el) { const i = uid.lastIndexOf("."); if (i > 0) return goUnit(uid.slice(0, i)); return; }
  el.scrollIntoView({ behavior: "smooth", block: "start" });
  el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash");
}
function quoteMask(line, depth) { const m = []; for (const ch of line) { if (ch === "“") depth++; m.push(depth > 0); if (ch === "”") depth = Math.max(0, depth - 1); } return { m, depth }; }
// Một dòng văn bản: cụm từ được thay/bỏ (bôi), tham chiếu nội bộ (đường dẫn)
function lineHTML(line, opt, depth) {
  const ranges = [];
  (opt.phrases || []).forEach(p => { let i = 0; while (p.text && (i = line.indexOf(p.text, i)) >= 0) { ranges.push({ a: i, b: i + p.text.length, kind: "ph", p }); i += p.text.length; } });
  const qm = quoteMask(line, depth);
  if (opt.selfLinks) LP.selfRefs(line).forEach(r => { if (qm.m[r.at]) return; const t = r.ids.map(x => nearU(x)).find(Boolean); if (t) ranges.push({ a: r.at, b: r.end, kind: "ref", t }); });
  ranges.sort((x, y) => x.a - y.a || (y.b - y.a) - (x.b - x.a));
  let html = "", pos = 0;
  ranges.forEach(r => {
    if (r.a < pos) return;
    html += esc(line.slice(pos, r.a));
    const s = line.slice(r.a, r.b);
    if (r.kind === "ref") html += `<a class="iref" href="#/vb/${encodeURIComponent(cur.d.id)}/${encodeURIComponent(r.t)}" target="_blank" rel="noopener" data-u="${esc(r.t)}">${esc(s)}</a>`;
    else if (opt.cons && r.p.links[0]) { const l = r.p.links[0]; html += l.type === "bo-cum-tu" ? `<del class="ph" title="${esc(T[l.type].name)}">${esc(s)}</del>` : `<del class="ph">${esc(s)}</del> <ins class="ph" title="Thay bởi ${esc(short(byId[l.src.doc]))}">${esc(l.newPhrase)}</ins>`; }
    else html += `<mark class="ph ${r.p.links.every(l => l.status !== "xac-nhan") ? "prop" : ""}" data-ph="${esc(r.p.unit)}" data-text="${esc(r.p.text)}">${esc(s)}</mark>`;
    pos = r.b;
  });
  return { html: html + esc(line.slice(pos)), depth: qm.depth };
}
function nearU(x) { while (x && !cur.byU[x]) { const i = x.lastIndexOf("."); x = i > 0 ? x.slice(0, i) : null; } return x; }
function phrasesFor(u, inherited) {
  const own = (cur.inc[u.id] || []).filter(l => (l.type === "thay-cum-tu" || l.type === "bo-cum-tu") && l.phrase && visible(l, view.showProp));
  const m = {}; (inherited || []).forEach(p => m[p.text] = p);
  own.forEach(l => { const k = l.phrase; m[k] = m[k] ? { ...m[k], links: m[k].links.concat(l) } : { text: k, unit: u.id, links: [l] }; });
  return Object.values(m);
}
const latest = arr => arr.slice().sort((a, b) => ((b.srcHL || b.srcDate || "").localeCompare(a.srcHL || a.srcDate || "")))[0];
function unitHTML(u, cons, inhPh) {
  const own = (cur.inc[u.id] || []).filter(l => visible(l, view.showProp));
  const whole = own.filter(l => !(l.type === "thay-cum-tu" || l.type === "bo-cum-tu") && (view.showRef || l.type !== "dan-chieu"));
  const phrases = phrasesFor(u, inhPh);
  const outs = (cur.out[u.id] || []).filter(l => visible(l, true) && (l.status !== "bac-bo"));
  const selfLinks = !outs.some(l => l.type !== "dan-chieu");
  let cls = "u", top = null;
  if (whole.length && !cons) { top = whole.slice().sort((a, b) => (RANK[b.type] || 0) - (RANK[a.type] || 0))[0]; cls += " hl " + (COLOR[top.type] || ""); if (whole.every(l => l.status !== "xac-nhan")) cls += " prop"; }
  let depth = 0;
  const lines = arr => arr.map(l => { const r = lineHTML(l, { phrases, selfLinks, cons }, depth); depth = r.depth; return `<p>${r.html}</p>`; }).join("");
  const chips = outs.length && !cons ? `<div class="out">${groupOut(outs)}</div>` : "";
  const childHTML = () => (cur.kids[u.id] || []).map(k => unitHTML(k, cons, phrases)).join("");
  if (u.t === "md") return `<div class="u md" id="u-md">${lines(u.x)}</div>`;
  if (["chuong", "muc", "phan"].includes(u.t)) return `<div class="u ${u.t}" id="u-${esc(u.id)}"><span>${esc(LP.unitLabel(u))}</span>${u.h ? `<span class="h">${esc(u.h)}</span>` : ""}</div>${lines(u.x)}${childHTML()}`;
  const head = u.t === "dieu" ? `<p class="dieu-h">Điều ${esc(u.n)}. ${esc(u.h)}</p>` : "";
  if (cons) {
    const vis = (cur.inc[u.id] || []).filter(l => visible(l, false));
    const bb = vis.filter(l => l.type === "bai-bo"), sd = vis.filter(l => l.type === "sua-doi" && l.newText), bs = vis.filter(l => l.type === "bo-sung" && l.newText);
    const by = l => `${esc(short(byId[l.src.doc]))}${l.srcHL ? ", hiệu lực từ " + fmtD(l.srcHL) : ""}`;
    let body;
    if (bb.length) { const l = latest(bb); body = `<div class="cons-note red">Đã bị bãi bỏ bởi ${by(l)}</div><div class="cons-old">${head}${lines(u.x)}${childHTML()}</div>`; }
    else if (sd.length) { const l = latest(sd); body = `<div class="cons-new"><div class="cons-note">Nội dung đã được sửa đổi, bổ sung bởi ${by(l)} · <a href="#/vb/${encodeURIComponent(l.src.doc)}/${encodeURIComponent(l.src.unit)}" target="_blank" rel="noopener">xem nguồn ↗</a></div>${l.newText.split("\n").map(s => `<p>${esc(s)}</p>`).join("")}</div><details><summary class="muted">Nội dung trước khi sửa đổi</summary><div class="cons-old">${head}${lines(u.x)}${childHTML()}</div></details>`; }
    else body = head + lines(u.x) + childHTML();
    const adds = bs.map(l => `<div class="cons-new"><div class="cons-note">Bổ sung bởi ${by(l)}</div>${l.newText.split("\n").map(s => `<p>${esc(s)}</p>`).join("")}</div>`).join("");
    return `<div class="${cls}" id="u-${esc(u.id)}">${body}</div>${adds}`;
  }
  return `<div class="${cls}" id="u-${esc(u.id)}" ${top ? `data-hl="${esc(u.id)}" title="Bấm để xem: ${esc(T[top.type].rev)}"` : ""}>${chips}${head}${lines(u.x)}${childHTML()}</div>`;
}
function groupOut(outs) {
  return outs.slice(0, 12).map(l => {
    const dd = byId[l.dst.doc];
    const lab = (l.dst.unit ? LP.unitLabel({ id: l.dst.unit, t: "x" }) + " " : "") + (dd ? short(dd) : (l.dst.mention && (l.dst.mention.soHieu || l.dst.mention.name)) + " (chưa có trong kho)");
    const href = dd ? `#/vb/${encodeURIComponent(dd.id)}/${encodeURIComponent(l.dst.unit || "")}` : "#";
    return `<a class="${l.status === "xac-nhan" ? "" : "prop"}" href="${href}"${dd ? ' target="_blank" rel="noopener"' : ""} title="${esc(T[l.type].name)}${l.status === "de-xuat" ? " — máy đề xuất" : ""}">${esc(T[l.type].name)} → ${esc(lab)}</a>`;
  }).join("") + (outs.length > 12 ? `<span class="muted">+${outs.length - 12}</span>` : "");
}
function onTextClick(e) {
  const a = e.target.closest("a.iref"); if (a) return;
  if (e.target.closest(".out a, a")) return;
  const m = e.target.closest("mark.ph"); if (m) { openPanel(m.dataset.ph, m.dataset.text); return; }
  const u = e.target.closest(".u.hl"); if (u) openPanel(u.dataset.hl);
}
function closePanel() { $("#panel").hidden = true; document.body.classList.remove("split"); }
$("#panelClose").onclick = closePanel;
// Kéo mép trái khung chi tiết để đổi độ rộng hai bên
(() => {
  const h = document.createElement("div"); h.className = "panel-drag"; h.title = "Kéo để đổi độ rộng"; $("#panel").prepend(h);
  h.onmousedown = e => {
    e.preventDefault();
    const mv = ev => { const w = Math.min(innerWidth - 360, Math.max(320, innerWidth - ev.clientX)); document.documentElement.style.setProperty("--pw", w + "px"); };
    const up = () => { removeEventListener("mousemove", mv); removeEventListener("mouseup", up); try { localStorage.setItem("pnpl_pw", getComputedStyle(document.documentElement).getPropertyValue("--pw")); } catch (e) { } };
    addEventListener("mousemove", mv); addEventListener("mouseup", up);
  };
  try { const w = localStorage.getItem("pnpl_pw"); if (w) document.documentElement.style.setProperty("--pw", w); } catch (e) { }
})();
function showPanel() { $("#panel").hidden = false; document.body.classList.add("split"); }
// Toàn văn một đơn vị (cả khoản, điểm bên trong) để đọc ngay trong khung
function plainHTML(units, rootId, idPrefix) {
  const set = rootId ? units.filter(u => u.id === rootId || u.id.startsWith(rootId + ".")) : units;
  return set.map(u => {
    const id = idPrefix ? ` id="${idPrefix}${esc(u.id)}"` : "";
    if (u.t === "md") return `<div${id} class="pmd">${u.x.slice(0, 12).map(l => `<p>${esc(l)}</p>`).join("")}</div>`;
    if (["chuong", "muc", "phan"].includes(u.t)) return `<p${id} class="pch">${esc(LP.unitLabel(u))}${u.h ? "<br>" + esc(u.h) : ""}</p>`;
    return `<div${id} class="pu">${u.t === "dieu" ? `<p class="pdh">Điều ${esc(u.n)}. ${esc(u.h)}</p>` : ""}${u.x.map(l => `<p>${esc(l)}</p>`).join("")}</div>`;
  }).join("");
}
function linkCard(l, dir) {
  const other = dir === "in" ? l.src : l.dst, od = byId[other.doc];
  const where = (other.unit ? LP.unitLabel({ id: other.unit, t: "x" }) + " · " : "") + (od ? short(od) : (other.mention ? (other.mention.name || other.mention.soHieu) + " — chưa có trong kho" : ""));
  const href = od ? `#/vb/${encodeURIComponent(od.id)}/${encodeURIComponent(other.unit || "")}` : "";
  const st = { "de-xuat": "Máy đề xuất — chưa xác nhận", "xac-nhan": l.reviewedBy === "kiểm tra tự động" ? "Đã xác nhận (kiểm tra tự động)" : "Đã xác nhận", "bac-bo": "Đã bác bỏ" }[l.status] || "";
  let body;
  if (l.phrase) body = `<div class="ev">Cụm từ “${esc(l.phrase)}”${l.newPhrase ? ` được thay bằng “${esc(l.newPhrase)}”` : " bị bỏ"}</div>`;
  else if (l.newText) body = `<div class="ev-h">Nội dung mới</div><div class="ev ptext">${l.newText.split("\n").map(x => `<p>${esc(x)}</p>`).join("")}</div>`;
  else if (od && other.unit) body = `<div class="ev ptext" data-src="${esc(od.id)}" data-u="${esc(other.unit)}">Đang tải toàn văn ${esc(LP.unitLabel({ id: other.unit, t: "x" }))}…</div>`;
  else body = l.evidence ? `<div class="ev">${esc(l.evidence)}</div>` : "";
  const scope = l.type === "huong-dan" && od && /^d1(\.|$)/.test(other.unit || "") ? `<div class="muted">Đây là điều về phạm vi điều chỉnh của ${esc(short(od))}. Các điều cụ thể của văn bản này dẫn chiếu tới đơn vị đang xem (nếu có) nằm ở các thẻ “Được dẫn chiếu tại” bên dưới; bấm “Đọc song song” để đọc toàn văn.</div>` : "";
  return `<div class="lk ${l.status === "de-xuat" ? "prop" : l.status === "bac-bo" ? "rej" : ""}">
    <div class="ty">${esc(dir === "in" ? T[l.type].rev : T[l.type].name)}${l.note ? " · " + esc(l.note) : ""}</div>
    <div class="src"><b>${esc(where)}</b>${l.srcHL && dir === "in" ? ` · <span class="muted">hiệu lực từ ${fmtD(l.srcHL)}</span>` : ""}</div>
    ${scope}${body}
    ${od ? `<div class="row"><button class="btn sm" data-read="${esc(od.id)}" data-ru="${esc(other.unit || "")}">📖 Đọc song song toàn văn</button><a class="btn sm ghost" href="${href}" target="_blank" rel="noopener">↗ Mở ở tab mới</a></div>` : ""}
    <div class="st">${st}${l._approx ? " · đích ghi “" + esc(LP.unitLabel({ id: l.dst.unit, t: "x" })) + "” chưa có trong toàn văn, gắn vào đơn vị gần nhất" : ""}${l.dst && l.dst.doc && l.dst.sure === false ? " · cần kiểm tra văn bản đích (đối chiếu theo tên, có nhiều phiên bản)" : ""}${dir === "in" && l.evidence && l.newText ? `<br>Câu dẫn: ${esc(l.evidence.slice(0, 200))}` : ""}</div>
    ${role.editor ? `<div class="row"><button class="btn sm ok" data-st="xac-nhan" data-l="${l.id}">✓ Xác nhận</button><button class="btn sm no" data-st="bac-bo" data-l="${l.id}">✕ Bác bỏ</button>${l.status !== "de-xuat" ? `<button class="btn sm ghost" data-st="de-xuat" data-l="${l.id}">Đưa về chờ</button>` : ""}</div>` : ""}
  </div>`;
}
async function fillSources() {
  for (const el of [...$("#panelBody").querySelectorAll("[data-src]")]) {
    try {
      const units = await loadUnits(el.dataset.src);
      const html = plainHTML(units, el.dataset.u);
      el.innerHTML = html || `<span class="muted">Không thấy đơn vị này trong toàn văn.</span>`;
    } catch (e) { el.textContent = "Không tải được toàn văn: " + e.message; }
  }
}
let panelState = null;
function openPanel(uid, phrase) {
  const u = cur.byU[uid]; if (!u) return;
  panelState = { uid, phrase };
  let list = (cur.inc[uid] || []).filter(l => role.editor ? (view.showProp || l.status !== "de-xuat") : l.status === "xac-nhan");
  if (phrase) {
    list = []; let x = uid;
    while (x) { (cur.inc[x] || []).forEach(l => { if (l.phrase === phrase && (role.editor || l.status === "xac-nhan")) list.push(l); }); const i = x.lastIndexOf("."); x = i > 0 ? x.slice(0, i) : null; }
  }
  list.sort((a, b) => (RANK[b.type] || 0) - (RANK[a.type] || 0) || (b.srcHL || "").localeCompare(a.srcHL || ""));
  $("#panelTitle").textContent = LP.unitLabel(u) + (phrase ? " · cụm từ" : "") + " — " + list.length + " liên kết";
  $("#panelBody").innerHTML = (list.length ? list.map(l => linkCard(l, "in")).join("") : `<p class="muted">Không có liên kết.</p>`) +
    (role.editor ? manualForm(uid) : "");
  showPanel(); $("#panelBody").scrollTop = 0;
  fillSources();
  $("#panelBody").onclick = async e => {
    const r = e.target.closest("button[data-read]"); if (r) return readParallel(r.dataset.read, r.dataset.ru);
    if (e.target.closest("#prBack")) return openPanel(panelState.uid, panelState.phrase);
    const b = e.target.closest("button[data-st]");
    if (b) { b.disabled = true; try { await setStatus(b.dataset.l, b.dataset.st); const l = cur.links.find(x => x.id === b.dataset.l); if (l) l.status = b.dataset.st; pendingCount(); const sy = scrollY; renderDoc(cur.d.id).then(() => { scrollTo(0, sy); openPanel(uid, phrase); }); } catch (err) { toast("Lỗi: " + err.message); b.disabled = false; } }
    if (e.target.id === "mkGo") addManual(uid);
  };
}
// Đọc toàn văn văn bản liên quan trong khung bên, song song với văn bản đang xem
async function readParallel(docId, unit) {
  const d = byId[docId]; if (!d) return;
  $("#panelTitle").textContent = short(d);
  $("#panelBody").innerHTML = `<p class="muted">Đang tải toàn văn…</p>`;
  const units = await loadUnits(docId);
  const dieus = units.filter(u => u.t === "dieu");
  $("#panelBody").innerHTML = `<div class="pr-bar"><button class="btn sm" id="prBack">← Danh sách liên kết</button>
    <select id="prJump"><option value="">Đến điều…</option>${dieus.map(u => `<option value="${esc(u.id)}">Điều ${esc(u.n)}. ${esc(u.h.slice(0, 50))}</option>`).join("")}</select>
    <a class="btn sm ghost" href="#/vb/${encodeURIComponent(docId)}/${encodeURIComponent(unit || "")}" target="_blank" rel="noopener">↗ Tab mới</a></div>
    <div class="ptext full">${plainHTML(units, null, "pr-")}</div>`;
  const go = id => { const el = document.getElementById("pr-" + id) || (id.includes(".") ? document.getElementById("pr-" + id.split(".")[0]) : null); if (!el) return; el.scrollIntoView({ block: "start" }); el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash"); };
  $("#prJump").onchange = e => e.target.value && go(e.target.value);
  if (unit) setTimeout(() => go(unit), 30);
}
function manualForm(uid) {
  return `<details class="lk"><summary><b>＋ Thêm liên kết thủ công tới đơn vị này</b></summary>
    <p class="muted">Ghi đơn vị nguồn (ở văn bản khác) tác động tới ${esc(LP.unitLabel(cur.byU[uid]))}. Liên kết thủ công được ghi là đã xác nhận.</p>
    <label>Văn bản nguồn<select id="mkDoc">${docs.filter(d => d.id !== cur.d.id).map(d => `<option value="${esc(d.id)}">${esc(short(d))}</option>`).join("")}</select></label>
    <label>Đơn vị ở văn bản nguồn (ví dụ: khoản 2 Điều 15)<input id="mkU" placeholder="khoản 2 Điều 15"></label>
    <label>Loại liên kết<select id="mkT">${Object.entries(T).filter(([k]) => !["thay-cum-tu", "bo-cum-tu", "het-hieu-luc"].includes(k)).map(([k, v]) => `<option value="${k}">${v.rev}</option>`).join("")}</select></label>
    <div class="row"><button class="btn sm primary" id="mkGo" type="button">Lưu liên kết</button></div></details>`;
}
async function addManual(uid) {
  const sd = $("#mkDoc").value, refs = LP.parseRefs($("#mkU").value.trim()), type = $("#mkT").value;
  if (!sd || !refs.length) return toast("Ghi rõ đơn vị nguồn, ví dụ “khoản 2 Điều 15”.");
  const s = byId[sd], su = refs[0].ids[0];
  const key = ["manual", sd, su, type, cur.d.id, uid].join("|");
  const l = { key, type, auto: false, status: "xac-nhan", src: { doc: sd, unit: su }, dst: { doc: cur.d.id, unit: uid, mention: { soHieu: cur.d.soHieu || "", name: full(cur.d) }, mkey: "", sure: true }, evidence: "Liên kết do quản trị viên nhập thủ công", srcDate: s.ngayBH || "", srcHL: s.hieuLucTu || "", createdAt: Date.now(), by: (user && user.email) || "" };
  await setDoc(doc(db, C_LINKS, hash(key)), clean(l));
  toast("Đã lưu liên kết."); const back = cur.d.id; cur = null; renderDoc(back);
}
function lineage(d) {
  const L = cur.links.filter(l => visible(l, view.showProp));
  const group = (arr, side) => { const g = {}; arr.forEach(l => { const k = (l[side].doc || "?" + (l[side].mention && (l[side].mention.soHieu || l[side].mention.name))) + "|" + l.type; (g[k] = g[k] || []).push(l); }); return g; };
  const block = (title, arr, side) => {
    const g = group(arr, side);
    if (!Object.keys(g).length) return "";
    return `<h3 style="font:700 15px var(--sans);color:var(--navy)">${title}</h3><ul>` + Object.values(g).map(ls => {
      const l = ls[0], od = byId[l[side].doc];
      const name = od ? `<a href="#/vb/${encodeURIComponent(od.id)}" target="_blank" rel="noopener">${esc(full(od))}${od.soHieu ? " (" + esc(od.soHieu) + ")" : ""}</a>` : esc((l[side].mention && (l[side].mention.name || l[side].mention.soHieu)) || "?") + " <span class='muted'>— chưa có trong kho</span>";
      return `<li style="font-family:var(--sans);font-size:14px">${name} · ${esc(side === "src" ? T[l.type].rev.toLowerCase() : T[l.type].name.toLowerCase())}: ${ls.length} đơn vị${ls.some(x => x.status === "de-xuat") ? " <span class='muted'>(có liên kết chờ xác nhận)</span>" : ""}</li>`;
    }).join("") + "</ul>";
  };
  const inc = L.filter(l => l.dst && l.dst.doc === d.id && l.src.doc !== d.id), out = L.filter(l => l.src.doc === d.id);
  const add = role.editor ? `<div class="row" style="margin:0 0 14px"><a class="btn sm primary" href="#/them-lien-ket/${encodeURIComponent(d.id)}">＋ Nạp văn bản liên quan</a><span class="muted">Nạp văn bản hướng dẫn, sửa đổi hoặc văn bản khác; liên kết sẽ được dò từ nội dung.</span></div>` : "";
  const html = add + block("Văn bản tác động tới văn bản này", inc, "src") + block("Văn bản này tác động tới", out.filter(l => l.dst.doc), "dst") +
    (role.editor ? block("Được nhắc tới nhưng chưa có trong kho (nên bổ sung)", out.filter(l => !l.dst.doc), "dst") : "");
  return html || `<p class="muted" style="font-family:var(--sans)">Chưa có liên kết nào.</p>`;
}
function metaForm(d) {
  $("#metaForm").innerHTML = `<div class="card" style="margin-top:10px"><div class="form-grid">${metaFields(d)}</div><div class="row" style="margin-top:8px"><button class="btn primary" id="mfSave">Lưu thông tin</button><button class="btn ghost" id="mfX">Hủy</button></div></div>`;
  $("#mfX").onclick = () => $("#metaForm").innerHTML = "";
  $("#mfSave").onclick = async () => {
    const v = readMeta(); v.kw = deacc([v.loai, v.ten, v.soHieu, v.coQuan, v.linhVuc, ...landTopics(v), (v.ngayBH || "").slice(0, 4)].join(" "));
    await updateDoc(doc(db, C_DOCS, d.id), clean(Object.assign(v, { updatedAt: Date.now() })));
    Object.assign(byId[d.id], v); toast("Đã lưu thông tin."); renderDoc(d.id);
  };
}
function metaFields(m) {
  const lv = [...new Set(docs.map(effectiveField).filter(Boolean))];
  return `<label>Loại văn bản<input id="mLoai" value="${esc(m.loai)}"></label>
  <label class="wide">Tên / trích yếu<input id="mTen" value="${esc(m.ten)}"></label>
  <label>Số hiệu<input id="mSo" value="${esc(m.soHieu)}"></label>
  <label>Cơ quan ban hành<input id="mCq" value="${esc(m.coQuan)}"></label>
  <label>Ngày ban hành<input id="mNgay" type="date" value="${esc(m.ngayBH)}"></label>
  <label>Hiệu lực từ<input id="mHl" type="date" value="${esc(m.hieuLucTu)}"></label>
  <label>Tình trạng hiệu lực (đã kiểm chứng)<select id="mTt">${Object.entries(TINH_TRANG).map(([k, v]) => `<option value="${k}" ${(m.tinhTrang || "chua") === k ? "selected" : ""}>${v}</option>`).join("")}</select></label>
  <label>Lĩnh vực<input id="mLv" list="lvList" value="${esc(effectiveField(m))}"><datalist id="lvList">${lv.map(x => `<option value="${esc(x)}">`).join("")}</datalist></label>
  <label>Mức truy cập<select id="mAc"><option value="cong-khai" ${m.access !== "noi-bo" ? "selected" : ""}>Công khai</option><option value="noi-bo" ${m.access === "noi-bo" ? "selected" : ""}>Nội bộ (cần đăng nhập)</option></select></label>
  <label class="wide">Đường dẫn văn bản gốc (Google Drive, cổng thông tin…)<input id="mNg" value="${esc(m.nguon || "")}" placeholder="https://drive.google.com/…"></label>`;
}
function readMeta() {
  return { loai: $("#mLoai").value.trim(), ten: $("#mTen").value.trim(), soHieu: $("#mSo").value.trim(), coQuan: $("#mCq").value.trim(), ngayBH: $("#mNgay").value, hieuLucTu: $("#mHl").value, tinhTrang: $("#mTt").value, linhVuc: $("#mLv").value.trim(), access: $("#mAc").value, nguon: $("#mNg").value.trim() };
}
async function deleteDoc(d) {
  const typed = prompt(`Xóa "${short(d)}" khỏi Thư viện pháp luật - PN (không đụng tệp trên Drive). Liên kết do văn bản này tạo ra bị xóa; liên kết trỏ tới nó chuyển về "chưa có trong kho".\nGõ lại số hiệu (hoặc chữ XOA) để xác nhận:`);
  if (!typed || (typed.trim() !== d.soHieu && typed.trim().toUpperCase() !== "XOA")) return;
  const ops = [];
  (await getDocs(collection(db, C_DOCS, d.id, "parts"))).docs.forEach(x => ops.push(b => b.delete(x.ref)));
  (await getDocs(query(collection(db, C_LINKS), where("src.doc", "==", d.id)))).docs.forEach(x => ops.push(b => b.delete(x.ref)));
  (await getDocs(query(collection(db, C_LINKS), where("dst.doc", "==", d.id)))).docs.forEach(x => ops.push(b => b.update(x.ref, { "dst.doc": null })));
  ops.push(b => b.delete(doc(db, C_DOCS, d.id)));
  await commit(ops);
  delete unitCache[d.id]; cur = null; await loadDocs(true); toast("Đã xóa khỏi thư viện."); location.hash = "#/";
}

// ───────── Thêm văn bản ─────────
let draft = null;
function renderAdd(reloadId, relatedId) {
  if (!role.editor) { main.innerHTML = `<div class="card">Cần đăng nhập tài khoản quản trị hoặc biên mục. <button class="btn sm" onclick="document.getElementById('btnLogin').click()">Đăng nhập</button></div>`; return; }
  const rd = reloadId ? byId[reloadId] : null;
  main.innerHTML = `<h2 class="sec-title">${rd ? "NẠP LẠI TOÀN VĂN: " + esc(short(rd)) : relatedId ? "NẠP VĂN BẢN LIÊN QUAN" : "THÊM VĂN BẢN VÀO THƯ VIỆN"}</h2>
  ${relatedId && byId[relatedId] ? `<div class="card" style="margin-bottom:12px"><b>Đang bổ sung liên kết cho: ${esc(full(byId[relatedId]))}</b><p class="muted" style="margin:6px 0 0">Nạp văn bản hướng dẫn, sửa đổi hoặc văn bản liên quan tại đây. Sau khi lưu, hệ thống sẽ tự dò liên kết theo nội dung và đưa liên kết máy đề xuất qua bước kiểm tra như hiện nay.</p><a class="btn sm" href="#/vb/${encodeURIComponent(relatedId)}">← Trở lại văn bản</a></div>` : ""}
  <ol class="steps"><li>Chọn tệp Word (.docx), PDF có lớp chữ, .txt — hoặc dán toàn văn (sao chép từ cổng văn bản).</li><li>Bấm <b>Phân tích</b>: web tự tách Chương/Điều/Khoản/Điểm, đọc số hiệu, ngày, và dò liên kết với các văn bản đã có.</li><li>Kiểm tra thông tin, bấm <b>Lưu vào thư viện</b>. Liên kết máy dò ở trạng thái <i>chờ xác nhận</i>.</li></ol>
  <div class="card">
    <div class="drop" id="drop"><input type="file" id="file" accept=".docx,.pdf,.txt,.md" multiple><p class="muted">Kéo thả tệp vào đây. Chọn nhiều tệp: web phân tích và lưu lần lượt (luật trước, văn bản hướng dẫn sau càng tốt).</p></div>
    <p class="muted" style="margin:10px 0 4px">Hoặc dán toàn văn:</p>
    <textarea class="src" id="srcText" placeholder="QUỐC HỘI&#10;…&#10;Luật số: …&#10;LUẬT&#10;…&#10;Điều 1. …"></textarea>
    <div class="row" style="margin-top:8px"><button class="btn primary" id="btnParse">Phân tích</button><span class="err" id="addErr"></span></div>
  </div>
  <div id="preview"></div>`;
  const drop = $("#drop");
  drop.ondragover = e => { e.preventDefault(); drop.classList.add("over"); };
  drop.ondragleave = () => drop.classList.remove("over");
  drop.ondrop = e => { e.preventDefault(); drop.classList.remove("over"); handleFiles([...e.dataTransfer.files], reloadId); };
  $("#file").onchange = e => handleFiles([...e.target.files], reloadId);
  $("#btnParse").onclick = () => { const t = $("#srcText").value; if (t.trim().length < 50) return $("#addErr").textContent = "Chưa có nội dung."; preview(t, reloadId, "dán trực tiếp"); };
}
async function handleFiles(files, reloadId) {
  $("#addErr").textContent = "";
  if (files.length === 1) {
    try { const t = await fileText(files[0]); $("#srcText").value = t; preview(t, reloadId, files[0].name); } catch (e) { $("#addErr").textContent = e.message; }
    return;
  }
  const pv = $("#preview"); pv.innerHTML = `<div class="card"><h3>Nạp ${files.length} tệp</h3><table class="t"><tbody id="bulk"></tbody></table></div>`;
  const bulk = $("#bulk");
  for (const f of files) {
    const tr = document.createElement("tr"); tr.innerHTML = `<td>${esc(f.name)}</td><td>Đang đọc…</td>`; bulk.appendChild(tr);
    try {
      const t = await fileText(f), p = LP.parseDoc(t);
      if (!p.units.some(u => u.t === "dieu")) throw new Error("không tìm thấy Điều nào");
      const id = docIdOf(p.meta.soHieu);
      await saveDoc(id, p.meta, p.units, { tinhTrang: "chua", access: "cong-khai", linhVuc: "", nguon: "", tepGoc: f.name });
      tr.lastChild.innerHTML = `✓ <a href="#/vb/${encodeURIComponent(id)}">${esc(p.meta.loai + " " + (p.meta.soHieu || p.meta.ten))}</a> · ${p.units.filter(u => u.t === "dieu").length} điều`;
    } catch (e) { tr.lastChild.innerHTML = `<span class="err">Lỗi: ${esc(e.message)}</span>`; }
  }
  pendingCount();
}
function preview(text, reloadId, srcName) {
  const p = LP.parseDoc(text);
  const old = reloadId ? byId[reloadId] : null;
  const meta = old ? Object.assign({}, p.meta, { loai: old.loai, ten: old.ten, soHieu: old.soHieu, coQuan: old.coQuan, ngayBH: old.ngayBH, hieuLucTu: old.hieuLucTu || p.meta.hieuLucTu, tinhTrang: old.tinhTrang, linhVuc: old.linhVuc, access: old.access, nguon: old.nguon }) : Object.assign({ tinhTrang: "chua", access: "cong-khai" }, p.meta);
  const nD = p.units.filter(u => u.t === "dieu").length, nK = p.units.filter(u => u.t === "khoan").length, nP = p.units.filter(u => u.t === "diem").length, nC = p.units.filter(u => u.t === "chuong").length;
  const id0 = reloadId || docIdOf(meta.soHieu);
  const links = LP.findLinks({ id: id0, meta, units: p.units }, libMeta().filter(x => x.id !== id0).concat([{ id: id0, ...meta }]));
  draft = { units: p.units, srcName };
  const exists = !reloadId && byId[id0];
  $("#preview").innerHTML = `<div class="card" style="margin-top:12px">
    <h3 style="margin:0 0 8px;color:var(--navy)">Kết quả phân tích</h3>
    <p>${nC} chương · <b>${nD} điều</b> · ${nK} khoản · ${nP} điểm. ${nD ? "" : `<span class="err">Không tìm thấy “Điều …” — kiểm tra lại nội dung.</span>`}</p>
    ${exists ? `<p class="err">Đã có văn bản số hiệu này trong thư viện: lưu sẽ thay toàn văn và dò lại liên kết.</p>` : ""}
    <div class="form-grid">${metaFields(meta)}</div>
    <h4 style="margin:14px 0 6px;color:var(--navy)">Liên kết máy dò được: ${links.length}</h4>
    ${links.length ? `<div style="max-height:320px;overflow:auto"><table class="t"><thead><tr><th>Loại</th><th>Tại văn bản này</th><th>Đơn vị đích</th><th>Văn bản đích</th></tr></thead><tbody>${links.slice(0, 400).map(l => `<tr><td>${esc(T[l.type].name)}</td><td>${esc(LP.unitLabel({ id: l.src.unit, t: "x" }))}</td><td>${esc(l.dst.unit ? LP.unitLabel({ id: l.dst.unit, t: "x" }) : "cả văn bản")}${l.phrase ? `<br><span class="muted">“${esc(l.phrase.slice(0, 60))}”</span>` : ""}</td><td>${l.dst.doc ? esc(short(byId[l.dst.doc])) + (l.dst.sure ? "" : " <span class='muted'>(cần kiểm tra)</span>") : `<span class="muted">${esc((l.dst.mention && (l.dst.mention.soHieu || l.dst.mention.name)) || "")} — chưa có trong kho, tự nối khi văn bản được thêm</span>`}</td></tr>`).join("")}</tbody></table></div>` : `<p class="muted">Không thấy câu sửa đổi, bổ sung, bãi bỏ, quy định chi tiết hay dẫn chiếu tới văn bản khác.</p>`}
    <div class="row" style="margin-top:10px"><button class="btn primary" id="btnSave" ${nD ? "" : "disabled"}>Lưu vào thư viện</button><span class="muted" id="saveMsg"></span></div>
  </div>`;
  $("#btnSave").onclick = async () => {
    const v = readMeta(), b = $("#btnSave");
    if (!v.loai || !v.ten) return $("#saveMsg").textContent = "Cần loại và tên văn bản.";
    b.disabled = true; $("#saveMsg").textContent = "Đang lưu và dò liên kết…";
    try {
      const id = reloadId || docIdOf(v.soHieu);
      const extra = { tinhTrang: v.tinhTrang, access: v.access, linhVuc: v.linhVuc, nguon: v.nguon, tepGoc: srcName };
      const meta2 = { loai: v.loai, ten: v.ten, soHieu: v.soHieu, coQuan: v.coQuan, ngayBH: v.ngayBH, hieuLucTu: v.hieuLucTu };
      await saveDoc(id, meta2, draft.units, extra);
      cur = null; pendingCount(); toast("Đã lưu vào thư viện."); location.hash = "#/vb/" + encodeURIComponent(id);
    } catch (e) { $("#saveMsg").textContent = "Lỗi: " + e.message; b.disabled = false; }
  };
}

// ───────── Tự kiểm tra liên kết ─────────
// Đối chiếu máy với toàn văn văn bản đích; đạt thì xác nhận (ghi rõ "kiểm tra tự động"), không đạt thì giữ chờ kèm lý do.
function labelOf(id) {
  const seg = id.split(".").pop();
  if (!id.includes(".")) return "Điều " + id.slice(1).replace(/_+$/, "") + ".";
  if (/^k\d/.test(seg) && id.split(".").length === 2) return seg.slice(1) + ".";
  return seg + ")";
}
function subtreeText(units, uid) { return units.filter(u => u.id === uid || u.id.startsWith(uid + ".")).map(u => (u.h || "") + " " + u.x.join(" ")).join(" "); }
function checkLink(l, units) {
  if (!l.dst.doc) return { ok: false, why: "Văn bản đích chưa có trong kho" };
  if (l.dst.sure === false) return { ok: false, why: "Văn bản đích được đối chiếu theo tên, kho có nhiều phiên bản cùng tên" };
  if (!l.dst.unit) return { ok: true, why: "Văn bản đích xác định theo số hiệu" };
  const has = units.some(u => u.id === l.dst.unit);
  if (!has) {
    const target = byId[l.dst.doc], complete = !!(target && target.nUnits > 0 && units.length === target.nUnits);
    const why = "Không tìm thấy " + LP.unitLabel({ id: l.dst.unit, t: "x" }) + " trong toàn văn văn bản đích";
    return complete
      ? { ok: false, reject: true, why: why + " (đã đối chiếu toàn văn đầy đủ)" }
      : { ok: false, why: why + " (chưa đủ dữ liệu để tự bác bỏ)" };
  }
  if (l.type === "sua-doi") {
    if (l.note) return { ok: true, why: "Sửa tên điều; đơn vị đích có trong toàn văn" };
    if (!l.newText) return { ok: false, why: "Không thấy nội dung mới trong ngoặc kép" };
    const lab = labelOf(l.dst.unit), lines = l.newText.split("\n").map(x => x.replace(/^[“"]/, "").trim());
    if (!lines.some(x => x.startsWith(lab))) return { ok: false, why: `Nội dung mới không mở đầu bằng “${lab}” như đơn vị bị sửa` };
    return { ok: true, why: "Đơn vị đích có trong toàn văn; nội dung mới đúng số hiệu đơn vị" };
  }
  if (l.type === "bo-sung") return l.newText ? { ok: true, why: "Vị trí bổ sung có trong toàn văn; có nội dung bổ sung" } : { ok: false, why: "Không thấy nội dung bổ sung" };
  if (l.type === "thay-cum-tu" || l.type === "bo-cum-tu") {
    const t = subtreeText(units, l.dst.unit);
    return t.includes(l.phrase) ? { ok: true, why: "Cụm từ có trong đơn vị đích" } : { ok: false, why: "Không thấy cụm từ “" + l.phrase.slice(0, 60) + "” trong đơn vị đích (có thể đã được sửa bởi văn bản khác)" };
  }
  return { ok: true, why: "Đơn vị đích có trong toàn văn" };
}
async function autoCheck(filterFn) {
  const s = await getDocs(query(collection(db, C_LINKS), where("status", "==", "de-xuat"), limit(3000)));
  const ls = s.docs.map(d => Object.assign({ id: d.id }, d.data())).filter(l => !filterFn || filterFn(l));
  const ops = []; let ok = 0, rejected = 0, bad = 0;
  for (const l of ls) {
    let units = [];
    if (l.dst.doc && byId[l.dst.doc]) { try { units = await loadUnits(l.dst.doc); } catch (e) { } }
    const r = checkLink(l, units), at = Date.now();
    if (r.ok) {
      ok++;
      ops.push(b => b.update(doc(db, C_LINKS, l.id), { status: "xac-nhan", reviewedBy: "kiểm tra tự động", reviewedAt: at, check: { ok: true, decision: "xac-nhan", why: r.why, at } }));
    } else if (r.reject) {
      rejected++;
      ops.push(b => b.update(doc(db, C_LINKS, l.id), { status: "bac-bo", reviewedBy: "kiểm tra tự động", reviewedAt: at, check: { ok: false, decision: "bac-bo", why: r.why, at } }));
    } else {
      bad++;
      ops.push(b => b.update(doc(db, C_LINKS, l.id), { check: { ok: false, decision: "can-xem", why: r.why, at } }));
    }
  }
  await commit(ops);
  return { ok, rejected, bad };
}

// ───────── Duyệt liên kết ─────────
async function renderReview(runAutomatic = true) {
  if (!role.editor) { main.innerHTML = `<div class="card">Cần tài khoản quản trị hoặc biên mục.</div>`; return; }
  main.innerHTML = `<p class="muted pad">Đang tải…</p>`;
  const s = await getDocs(query(collection(db, C_LINKS), where("status", "==", "de-xuat"), limit(3000)));
  const ls = s.docs.map(d => Object.assign({ id: d.id }, d.data()));
  const need = ls.filter(l => l.dst.doc), wait = ls.filter(l => !l.dst.doc);
  const gw = {}; wait.forEach(l => { const k = l.dst.mkey || "?"; (gw[k] = gw[k] || []).push(l); });
  const lab = id => id ? LP.unitLabel({ id, t: "x" }) : "cả văn bản";
  const open = (docId, u) => `href="#/vb/${encodeURIComponent(docId)}/${encodeURIComponent(u || "")}" target="_blank" rel="noopener"`;
  main.innerHTML = `<h2 class="sec-title">LIÊN KẾT CHỜ XÁC NHẬN</h2>
  <div class="card" style="margin-bottom:12px"><p style="margin:0 0 8px">Khi mở mục này, web tự rà soát lại các liên kết có văn bản đích. Nếu đối chiếu đạt thì tự xác nhận; nếu đã tải đủ toàn văn mà đơn vị được dẫn không tồn tại thì tự bác bỏ. Trường hợp mơ hồ hoặc chưa đủ dữ liệu vẫn nằm ở mục 1 kèm lý do để biên mục xem. Mục 2 là liên kết tới văn bản chưa có trong kho; khi văn bản được nạp, web sẽ dò và kiểm tra lại.</p>
  <div class="row"><button class="btn primary" id="runCheck">Rà soát lại ngay</button><span class="muted" id="ckMsg">Mục cần xem lại sẽ được tự rà soát khi mở trang.</span></div></div>
  <h3 style="color:var(--navy)">1. Cần xem lại (${need.length})</h3>
  ${need.length ? `<table class="t"><thead><tr><th>Loại</th><th>Tại văn bản nguồn</th><th>Đơn vị đích</th><th>Lý do máy chưa xác nhận</th><th style="width:170px">Quyết định</th></tr></thead><tbody>${need.map(l => `<tr>
    <td>${esc(T[l.type].name)}</td>
    <td><a ${open(l.src.doc, l.src.unit)}>${esc(lab(l.src.unit))} · ${esc(short(byId[l.src.doc]))} ↗</a><div class="muted">${esc((l.evidence || "").slice(0, 160))}</div></td>
    <td><a ${open(l.dst.doc, l.dst.unit)}>${esc(lab(l.dst.unit))} · ${esc(short(byId[l.dst.doc]))} ↗</a>${l.phrase ? `<div class="muted">“${esc(l.phrase.slice(0, 80))}”</div>` : ""}</td>
    <td>${esc(l.check ? l.check.why : "Chưa chạy kiểm tra")}</td>
    <td><button class="btn sm ok" data-st="xac-nhan" data-l="${l.id}">✓ Xác nhận</button> <button class="btn sm no" data-st="bac-bo" data-l="${l.id}">✕ Bác bỏ</button></td></tr>`).join("")}</tbody></table>` : `<p class="muted">Không có liên kết nào cần xem lại.</p>`}
  <h3 style="color:var(--navy);margin-top:18px">2. Chờ văn bản đích chưa có trong kho (${wait.length})</h3>
  ${Object.values(gw).map(arr => {
    const m = arr[0].dst.mention || {}, nm = m.soHieu || m.name || "?";
    return `<div class="card" style="margin-bottom:10px"><div class="row" style="justify-content:space-between"><b>${esc(nm)} — chưa có trong kho</b>
      <a class="btn sm" href="https://thuvienphapluat.vn/page/tim-van-ban.aspx?keyword=${encodeURIComponent(nm)}" target="_blank" rel="noopener">Tìm văn bản này ↗</a></div>
      <table class="t" style="margin-top:6px"><thead><tr><th>Loại</th><th>Tại văn bản nguồn</th><th>Đơn vị đích</th><th style="width:90px"></th></tr></thead><tbody>${arr.map(l => `<tr><td>${esc(T[l.type].name)}</td><td><a ${open(l.src.doc, l.src.unit)}>${esc(lab(l.src.unit))} · ${esc(short(byId[l.src.doc]))} ↗</a></td><td>${esc(lab(l.dst.unit))}</td><td><button class="btn sm no" data-st="bac-bo" data-l="${l.id}" title="Loại liên kết sai">✕ Bác bỏ</button></td></tr>`).join("")}</tbody></table></div>`;
  }).join("") || `<p class="muted">Không có.</p>`}`;
  $("#runCheck").onclick = async () => { $("#runCheck").disabled = true; $("#ckMsg").textContent = "Đang rà soát…"; try { const r = await autoCheck(l => !!l.dst.doc); const summary = `Đã xác nhận ${r.ok}, bác bỏ ${r.rejected}; ${r.bad} còn cần xem thủ công.`; pendingCount(); await renderReview(false); $("#ckMsg").textContent = summary; } catch (err) { $("#ckMsg").textContent = "Không rà soát được: " + err.message; $("#runCheck").disabled = false; } };
  main.onclick = async e => {
    const b = e.target.closest("button[data-st]"); if (!b || !location.hash.startsWith("#/cho-duyet")) return;
    b.disabled = true;
    try { await setStatus(b.dataset.l, b.dataset.st); b.closest("tr").remove(); pendingCount(); }
    catch (err) { toast("Lỗi: " + err.message); b.disabled = false; }
  };
  if (runAutomatic) {
    $("#runCheck").disabled = true;
    $("#ckMsg").textContent = "Đang tự rà soát các liên kết có văn bản đích…";
    try {
      const r = await autoCheck(l => !!l.dst.doc);
      const summary = `Đã xác nhận ${r.ok}, bác bỏ ${r.rejected}; ${r.bad} còn cần xem thủ công.`;
      pendingCount();
      await renderReview(false);
      $("#ckMsg").textContent = summary;
    } catch (err) {
      $("#ckMsg").textContent = "Không rà soát được: " + err.message;
      $("#runCheck").disabled = false;
    }
  }
}

// ───────── Đăng nhập ─────────
$("#btnLogin").onclick = () => { $("#lgErr").textContent = ""; $("#dlgLogin").showModal(); };
$("#btnLogout").onclick = async () => { await signOut(auth); };
$("#lgGo").onclick = async () => {
  const u = $("#lgUser").value.trim(), pw = $("#lgPw").value;
  if (!u || !pw) return $("#lgErr").textContent = "Nhập tên đăng nhập và mật khẩu.";
  try { await signInWithEmailAndPassword(auth, u.includes("@") ? u : u.toLowerCase() + "@taikhoan.pnd", pw); $("#dlgLogin").close(); }
  catch (e) { $("#lgErr").textContent = "Sai tên đăng nhập hoặc mật khẩu."; }
};
$("#lgGoogle").onclick = async () => {
  try { const p = new GoogleAuthProvider(); p.setCustomParameters({ prompt: "select_account" }); await signInWithPopup(auth, p); $("#dlgLogin").close(); }
  catch (e) { $("#lgErr").textContent = "Không đăng nhập được: " + e.code; }
};
onAuthStateChanged(auth, async u => {
  user = u; role = await resolveRole(u); renderAuth();
  loadedDocs = false; cur = null; Object.keys(unitCache).forEach(k => delete unitCache[k]);
  pendingCount(); route();
});
