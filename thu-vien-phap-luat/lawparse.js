/* Thư viện pháp luật - PN · Bộ phân tích văn bản và dò liên kết (chạy bằng quy tắc, không gọi AI).
   Dùng được trong trình duyệt (window.LawParse) và Node (module.exports).
   - parseDoc(text)       → { meta, units[] }  tách Chương / Mục / Điều / Khoản / Điểm
   - findLinks(doc, lib)  → liên kết máy đề xuất: sửa đổi, bổ sung, bãi bỏ, thay cụm từ, quy định chi tiết, dẫn chiếu, hết hiệu lực
   - parseRefs(str)       → các đơn vị được nêu trong một cụm "điểm a khoản 1 Điều 5"
   Mọi kết quả chỉ là ĐỀ XUẤT; quản trị viên xác nhận mới hiện chính thức. */
(function (root) {
  "use strict";

  const LOAI = ["HIẾN PHÁP", "BỘ LUẬT", "LUẬT", "PHÁP LỆNH", "NGHỊ QUYẾT LIÊN TỊCH", "NGHỊ QUYẾT", "NGHỊ ĐỊNH", "THÔNG TƯ LIÊN TỊCH", "THÔNG TƯ", "QUYẾT ĐỊNH", "CHỈ THỊ", "VĂN BẢN HỢP NHẤT"];
  const LOAI_WORD = "(?:Hiến pháp|Bộ luật|Luật|Pháp lệnh|Nghị quyết liên tịch|Nghị quyết|Nghị định|Thông tư liên tịch|Thông tư|Quyết định|Chỉ thị)";
  const SOHIEU = "\\d+(?:\\.\\d+)?\\/\\d{4}\\/[A-ZĐ][A-ZĐ0-9]*(?:-[A-ZĐ0-9]+)*";
  const RE_SOHIEU = new RegExp(SOHIEU, "u");
  const NUM = "\\d+[a-zđ]?";
  const LET = "[a-zđ]\\d?";

  const lc = s => (s || "").toLocaleLowerCase("vi");
  const squash = s => (s || "").replace(/[  -​\t]+/g, " ").replace(/ {2,}/g, " ").trim();
  const cap1 = s => s ? s.charAt(0).toLocaleUpperCase("vi") + s.slice(1) : s;
  function sentence(s) { // "CÔNG CHỨNG" → "Công chứng"; giữ nguyên nếu không viết hoa toàn bộ; giữ hoa số hiệu và tên loại văn bản
    if (!s || s !== s.toLocaleUpperCase("vi")) return s;
    return cap1(lc(s))
      .replace(new RegExp(SOHIEU, "giu"), m => m.toUpperCase())
      .replace(/(?<![\p{L}\d])(hiến pháp|bộ luật|luật|pháp lệnh|nghị quyết|nghị định|thông tư|quyết định|chính phủ|quốc hội)(?![\p{L}\d])/gu, m => cap1(m))
      .replace(/(?<![\p{L}\d])((?:Bộ luật|Luật)\s+)(\p{L})/gu, (m, a, b) => a + b.toLocaleUpperCase("vi"));
  }
  function nameKey(s) { return lc(squash(s)).replace(/[“”"'.,;:()]/g, "").replace(/\s+/g, " ").trim(); }

  // ───────────── Tách văn bản ─────────────
  const RE_CHUONG = /^Chương\s+([IVXLC]+|\d+)\b\.?\s*(.*)$/u;
  const RE_MUC = /^Mục\s+(\d+)\b\.?\s*(.*)$/u;
  const RE_PHAN = /^Phần\s+(thứ\s+\S+|[IVXLC]+|\d+)\b\.?\s*(.*)$/iu;
  const RE_DIEU = new RegExp("^Điều\\s+(" + NUM + ")\\s*[.:]\\s*(.*)$", "u");
  const RE_KHOAN = new RegExp("^(" + NUM + ")\\.\\s+\\S", "u");
  const RE_DIEM = new RegExp("^(" + LET + ")\\)\\s+\\S", "u");
  const RE_RULE = /^[-_=.*•\s]+$/u;
  const isUpper = s => /\p{L}/u.test(s) && s === s.toLocaleUpperCase("vi");
  const opensQuote = s => (s.match(/[“]/g) || []).length - (s.match(/[”]/g) || []).length;

  function cleanLines(text) {
    return String(text || "").replace(/\r/g, "").split(/\n|\t/).map(squash).filter(l => l && !RE_RULE.test(l));
  }

  function parseDoc(text) {
    const lines = cleanLines(text);
    const meta = { loai: "", ten: "", soHieu: "", ngayBH: "", coQuan: "", hieuLucTu: "" };
    // Phần đầu: dừng ở Chương/Điều/Phần đầu tiên
    let bodyStart = lines.findIndex(l => RE_CHUONG.test(l) || RE_DIEU.test(l) || RE_PHAN.test(l));
    if (bodyStart < 0) bodyStart = lines.length;
    const head = lines.slice(0, bodyStart);
    meta.coQuan = head.length && isUpper(head[0]) && !/^CỘNG HÒA/u.test(head[0]) ? head[0] : "";
    for (const l of head.slice(0, 25)) {
      const m = l.match(new RegExp("Số\\s*(?:hiệu)?\\s*:?\\s*(" + SOHIEU + ")", "u")) || l.match(new RegExp("^(?:" + LOAI_WORD + "\\s+)?số\\s*:?\\s*(" + SOHIEU + ")", "iu"));
      if (m) { meta.soHieu = m[1]; break; }
    }
    for (const l of head.slice(0, 25)) {
      const m = l.match(/ngày\s+(\d{1,2})\s+tháng\s+(\d{1,2})\s+năm\s+(\d{4})/u);
      if (m) { meta.ngayBH = m[3] + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0"); break; }
    }
    const li = head.findIndex(l => LOAI.includes(l.toLocaleUpperCase("vi")) && isUpper(l));
    if (li >= 0) {
      meta.loai = sentence(head[li]);
      const t = [];
      for (const l of head.slice(li + 1)) {
        if (/^(Căn cứ|Theo đề nghị|Xét đề nghị|Quốc hội ban hành|Chính phủ ban hành|Ủy ban|Bộ trưởng|Thủ tướng|Hội đồng)/u.test(l)) break;
        t.push(l);
        if (t.length >= 4) break;
      }
      meta.ten = sentence(t.join(" "));
    }

    // Thân văn bản
    const units = [];
    const intro = { id: "md", t: "md", n: "", h: "", x: head.slice(li >= 0 ? li : 0), p: "" };
    units.push(intro);
    let chuong = null, muc = null, dieu = null, khoan = null, diem = null, cur = intro, q = 0;
    const add = u => { units.push(u); cur = u; return u; };
    for (let i = bodyStart; i < lines.length; i++) {
      const l = lines[i];
      if (q > 0) { cur.x.push(l); q = Math.max(0, q + opensQuote(l)); continue; }
      let mm;
      if ((mm = l.match(RE_PHAN)) && !dieu) {
        add({ id: "p" + mm[1].replace(/\s+/g, ""), t: "phan", n: mm[1], h: mm[2] || "", x: [], p: "" });
        if (!mm[2] && lines[i + 1] && isUpper(lines[i + 1])) cur.h = lines[++i];
        continue;
      }
      if ((mm = l.match(RE_CHUONG))) {
        chuong = add({ id: "c" + mm[1], t: "chuong", n: mm[1], h: mm[2] || "", x: [], p: "" });
        muc = dieu = khoan = diem = null;
        if (!mm[2] && lines[i + 1] && isUpper(lines[i + 1]) && !RE_DIEU.test(lines[i + 1])) chuong.h = lines[++i];
        continue;
      }
      if ((mm = l.match(RE_MUC)) && (isUpper(mm[2] || "") || (!mm[2] && lines[i + 1] && isUpper(lines[i + 1])))) {
        muc = add({ id: (chuong ? chuong.id : "") + "m" + mm[1], t: "muc", n: mm[1], h: mm[2] || "", x: [], p: chuong ? chuong.id : "" });
        dieu = khoan = diem = null;
        if (!mm[2]) muc.h = lines[++i];
        continue;
      }
      if ((mm = l.match(RE_DIEU))) {
        let id = "d" + mm[1]; while (units.some(u => u.id === id)) id += "_";
        dieu = add({ id, t: "dieu", n: mm[1], h: mm[2], x: [], p: (muc || chuong || {}).id || "" });
        khoan = diem = null;
        q = Math.max(0, opensQuote(l));
        continue;
      }
      if (dieu && (mm = l.match(RE_KHOAN))) {
        let id = dieu.id + ".k" + mm[1]; while (units.some(u => u.id === id)) id += "_";
        khoan = add({ id, t: "khoan", n: mm[1], h: "", x: [l], p: dieu.id });
        diem = null; q = Math.max(0, opensQuote(l));
        continue;
      }
      if (dieu && (mm = l.match(RE_DIEM))) {
        const par = khoan || dieu;
        let id = par.id + "." + mm[1]; while (units.some(u => u.id === id)) id += "_";
        diem = add({ id, t: "diem", n: mm[1], h: "", x: [l], p: par.id });
        q = Math.max(0, opensQuote(l));
        continue;
      }
      // Đoạn thường: đoạn kết sau Điều cuối (Nơi nhận, chữ ký…) vẫn gắn vào đơn vị hiện tại
      cur.x.push(l); q = Math.max(0, opensQuote(l));
    }
    const RE_HL = /hiệu lực(?: thi hành)?\s+(?:kể\s+)?từ\s+ngày\s+(\d{1,2})\s+tháng\s+(\d{1,2})\s+năm\s+(\d{4})/u;
    for (const u of units.filter(u => u.t === "dieu" && /hiệu lực|thi hành/u.test(u.h || "")).reverse()) {
      const ids = new Set([u.id]); const own = units.filter(x => { if (ids.has(x.p)) { ids.add(x.id); return true; } return x.id === u.id; });
      const hit = own.map(x => leadText(x).match(RE_HL)).find(Boolean);
      if (hit) { meta.hieuLucTu = hit[3] + "-" + hit[2].padStart(2, "0") + "-" + hit[1].padStart(2, "0"); break; }
    }
    return { meta, units };
  }

  function unitLabel(u) {
    if (!u) return "";
    if (u.t === "md") return "Phần mở đầu";
    if (u.t === "chuong") return "Chương " + u.n;
    if (u.t === "muc") return "Mục " + u.n;
    if (u.t === "phan") return "Phần " + u.n;
    const parts = String(u.id).replace(/_+/g, "").split(".");
    const d = parts[0].slice(1), out = [];
    for (let i = parts.length - 1; i >= 1; i--) out.push(i === 1 && /^k\d/u.test(parts[i]) ? "khoản " + parts[i].slice(1) : "điểm " + parts[i]);
    out.push("Điều " + d);
    const s = out.join(" ");
    return cap1(s);
  }

  // ───────────── Đọc cụm tham chiếu ─────────────
  // Ví dụ: "điểm a và điểm b khoản 2 Điều 7", "các khoản 1, 2 và 3 Điều 5", "Điều 10, 11 và 12", "từ Điều 5 đến Điều 9"
  const SEP = "\\s*(?:,|;|và|hoặc)\\s*";
  const RE_REF = new RegExp(
    "(?:(?:các\\s+)?điểm\\s+(" + LET + "(?:" + SEP + "(?:điểm\\s+)?" + LET + "(?![\\p{L}]))*)\\s+)?" +
    "(?:(?:các\\s+)?khoản\\s+(" + NUM + "(?:" + SEP + "(?:khoản\\s+)?" + NUM + "(?![\\p{L}\\/]))*)\\s+)?" +
    "(?:(?:từ\\s+)?(?:các\\s+)?Điều\\s+(" + NUM + ")(?:\\s+đến\\s+Điều\\s+(" + NUM + "))?((?:" + SEP + "(?:Điều\\s+)?" + NUM + "(?![\\p{L}\\/\\d]))*))",
    "gu");
  const RE_THIS = /^\s*(?:của\s+|tại\s+)?(?:Điều|khoản|điểm|Chương|Mục)\s+này(?![\p{L}\d])/u;

  function listNums(s, re) { return (s || "").match(re) || []; }
  function expandRef(m) {
    const diem = m[1] ? listNums(m[1], new RegExp("(?<![\\p{L}])" + LET + "(?![\\p{L}])", "gu")).filter(x => !/^(và|hoặc)$/.test(x)) : [];
    const khoan = m[2] ? listNums(m[2], new RegExp(NUM, "gu")) : [];
    let dieu = [m[3]];
    if (m[4]) { const a = parseInt(m[3], 10), b = parseInt(m[4], 10); if (b > a && b - a < 200) { dieu = []; for (let i = a; i <= b; i++) dieu.push(String(i)); } else dieu.push(m[4]); }
    if (m[5]) dieu = dieu.concat(listNums(m[5], new RegExp(NUM, "gu")));
    const ids = [];
    if (khoan.length) {
      if (diem.length) { diem.forEach(p => ids.push("d" + dieu[0] + ".k" + khoan[0] + "." + p)); khoan.slice(1).forEach(k => ids.push("d" + dieu[0] + ".k" + k)); }
      else khoan.forEach(k => ids.push("d" + dieu[0] + ".k" + k));
      dieu.slice(1).forEach(d => ids.push("d" + d));
    } else if (diem.length) diem.forEach(p => ids.push("d" + dieu[0] + "." + p));
    else dieu.forEach(d => ids.push("d" + d));
    return ids;
  }
  function parseRefs(str) {
    const out = []; RE_REF.lastIndex = 0; let m;
    while ((m = RE_REF.exec(str))) out.push({ at: m.index, end: m.index + m[0].length, text: m[0], ids: expandRef(m) });
    return out;
  }

  // ───────────── Nhận diện văn bản được nhắc tới ─────────────
  const RE_DOCMENTION = new RegExp("^\\s*(?:của\\s+|tại\\s+|theo\\s+)?(" + LOAI_WORD + ")(?![\\p{L}\\d])", "u");
  const STOP = /\s(?:số|như|và|tại|được|năm|theo|thì|đã|của|có|để|quy định|về việc|sau đây|này|ngày|do|đối với|trong|khi|là|gồm|bao gồm|trừ|mà)(?![\p{L}\d])|[,;.:()“”"]/u;
  function readMention(s) { // s bắt đầu bằng tên loại văn bản
    const m = s.match(RE_DOCMENTION); if (!m) return null;
    const rest = s.slice(m.index + m[0].length);
    if (/^\s*này(?![\p{L}\d])/u.test(rest)) return { self: true, len: m[0].length + rest.match(/^\s*này/u)[0].length };
    const sh = rest.slice(0, 60).match(new RegExp("^\\s*(?:số\\s*:?\\s*)?(" + SOHIEU + ")", "u"));
    let name = "", soHieu = sh ? sh[1] : "";
    if (!sh) {
      let cut = rest.search(STOP); const dg = rest.search(/\s\d/u); if (dg >= 0 && (cut < 0 || dg < cut)) cut = dg;
      name = squash(cut >= 0 ? rest.slice(0, cut) : rest.slice(0, 80));
      const after = rest.slice(cut >= 0 ? cut : 80);
      const sh2 = after.slice(0, 40).match(new RegExp("^\\s*(?:số\\s*:?\\s*)?(" + SOHIEU + ")", "u"));
      if (sh2) soHieu = sh2[1];
    }
    if (!soHieu && !name) return null;
    return { loai: m[1], name: name ? m[1] + " " + name : "", soHieu, len: m[0].length + (sh ? sh[0].length : name.length) };
  }

  // Thư viện dùng để đối chiếu: [{id, loai, ten, soHieu, ngayBH}]
  function resolveMention(men, lib, srcDate) {
    if (!men) return null;
    if (men.soHieu) {
      const d = lib.find(x => x.soHieu && x.soHieu.toUpperCase() === men.soHieu.toUpperCase());
      return d ? { doc: d.id, sure: true } : null;
    }
    if (!men.name) return null;
    const k = nameKey(men.name);
    let c = lib.filter(x => nameKey((x.loai || "") + " " + (x.ten || "")) === k);
    if (!c.length) { // "Luật Công chứng lập 01 bộ hồ sơ…" → tên dài nhất trong thư viện là tiền tố
      const pre = lib.map(x => ({ x, n: nameKey((x.loai || "") + " " + (x.ten || "")) })).filter(o => o.n.length >= 6 && k.startsWith(o.n + " "));
      const mx = Math.max(0, ...pre.map(o => o.n.length));
      c = pre.filter(o => o.n.length === mx).map(o => o.x);
    }
    if (!c.length) return null;
    if (srcDate) { const c2 = c.filter(x => !x.ngayBH || x.ngayBH <= srcDate); if (c2.length) c = c2; }
    c.sort((a, b) => (b.ngayBH || "").localeCompare(a.ngayBH || ""));
    return { doc: c[0].id, sure: c.length === 1, alt: c.length > 1 ? c.slice(1).map(x => x.id) : undefined };
  }
  function mentionKey(men) { return men ? (men.soHieu ? "sh:" + men.soHieu.toUpperCase() : "nm:" + nameKey(men.name)) : ""; }

  // ───────────── Dò liên kết ─────────────
  const ACT = [
    { re: /^(?:\d+[a-zđ]?\.|[a-zđ]\))?\s*Sửa đổi,?\s*bổ sung\s+(.+?)\s+như sau/u, type: "sua-doi" },
    { re: /^(?:\d+[a-zđ]?\.|[a-zđ]\))?\s*Sửa đổi\s+(.+?)\s+như sau/u, type: "sua-doi" },
    { re: /^(?:\d+[a-zđ]?\.|[a-zđ]\))?\s*Bổ sung\s+(.+?)\s+như sau/u, type: "bo-sung" },
    { re: /^(?:\d+[a-zđ]?\.|[a-zđ]\))?\s*Bãi bỏ\s+(.+)$/u, type: "bai-bo" }
  ];
  const RE_PHRASE = /(?:([Tt]hay thế|[Tt]hay|[Ss]ửa đổi|[Bb]ỏ|[Bb]ãi bỏ)\s+)?(?:các\s+)?(?:cụm\s+)?từ\s+[“"]([^”"]+)[”"]\s*(?:(?:bằng|thành)\s+(?:cụm\s+)?từ\s+[“"]([^”"]+)[”"])?\s*(?:(?:tại|ở|trong)\s+([^;]*))?/gu;
  const RE_DETAIL = /(?:quy định chi tiết|hướng dẫn thi hành|hướng dẫn chi tiết|hướng dẫn)(?![\p{L}\d])/iu;
  const RE_END = /(hết hiệu lực|bị thay thế|thay thế|bãi bỏ)/u;

  function leadText(u) { // phần câu dẫn: bỏ nội dung trong ngoặc kép
    const s = u.x.join(" ");
    let out = "", depth = 0;
    for (const ch of s) { if (ch === "“") { depth++; continue; } if (ch === "”") { depth = Math.max(0, depth - 1); continue; } if (!depth) out += ch; }
    return squash(out);
  }
  function quoted(u) { // nội dung mới trong ngoặc kép
    const s = u.x.slice(u.t === "dieu" ? 0 : 0).join("\n");
    const a = s.indexOf("“"), b = s.lastIndexOf("”");
    return a >= 0 && b > a ? s.slice(a + 1, b).trim() : "";
  }

  // Tìm văn bản đích cho một cụm tham chiếu: văn bản ghi ngay sau (áp cho cả nhóm cụm liền nhau), "này" = chính văn bản
  function refTargets(str) {
    const refs = parseRefs(str), groups = [];
    let g = [];
    refs.forEach((r, i) => {
      g.push(r);
      const nxt = refs[i + 1];
      const gap = str.slice(r.end, nxt ? nxt.at : str.length);
      if (!nxt || !/^[\s,;]*(?:và|hoặc)?[\s,;]*$/u.test(gap)) {
        const tail = str.slice(r.end);
        let men = null, self = RE_THIS.test(tail);
        if (!self && RE_DOCMENTION.test(tail)) { men = readMention(tail); if (men && men.self) { self = true; men = null; } }
        groups.push({ refs: g, men, self, explicit: !!(men || self) });
        g = [];
      }
    });
    return groups;
  }

  function findLinks(doc, lib) {
    // doc: {id, meta, units}; lib: [{id, loai, ten, soHieu, ngayBH}] (có thể gồm chính doc)
    const out = [], date = doc.meta && doc.meta.ngayBH;
    const byId = {}; doc.units.forEach(u => byId[u.id] = u);
    const ctxOf = {}; // Điều có tiêu đề nêu văn bản khác → mặc định cho các khoản bên trong
    doc.units.forEach(u => {
      if (u.t !== "dieu") return;
      const h = u.h || "";
      const i = h.search(new RegExp(LOAI_WORD, "u"));
      if (/sửa đổi|bổ sung|bãi bỏ|thay thế|quy định chi tiết|hướng dẫn/iu.test(h) && i >= 0) {
        const men = readMention(h.slice(i)); if (men && !men.self) ctxOf[u.id] = men;
      }
    });
    // Phạm vi điều chỉnh (Điều 1) nêu văn bản được quy định chi tiết → mặc định toàn văn bản
    let docCtx = null;
    const d1 = byId.d1;
    if (d1) {
      const s = leadText(d1) + " " + (d1.h || "");
      const mm = s.match(new RegExp("(?:quy định chi tiết|hướng dẫn)[^.]*?(" + LOAI_WORD + "\\s[^.;]*)", "u"));
      if (mm) { const men = readMention(mm[1]); if (men && !men.self) docCtx = men; }
    }
    const titleMen = (() => {
      const t = (doc.meta && doc.meta.ten) || "";
      const i = t.search(new RegExp(LOAI_WORD, "u"));
      if (i >= 0 && /sửa đổi|bổ sung|bãi bỏ|thay thế|quy định chi tiết|hướng dẫn/iu.test(t)) { const men = readMention(t.slice(i)); if (men && !men.self) return men; }
      return null;
    })();
    if (!docCtx) docCtx = titleMen;
    const scopeOf = {}; // "Sửa đổi, bổ sung một số khoản của Điều 9" → phạm vi "Điều 9" cho các khoản con
    const dieuOf = u => { let x = u; while (x && x.t !== "dieu") x = byId[x.p]; return x; };
    const seen = new Set();
    const push = (src, type, men, dstUnit, extra) => {
      const res = resolveMention(men, lib, date);
      if (res && res.doc === doc.id) return;
      const key = [doc.id, src.id, type, res ? res.doc : mentionKey(men), dstUnit || "", extra && extra.phrase || ""].join("|");
      if (seen.has(key)) return; seen.add(key);
      out.push(Object.assign({
        key, type, src: { doc: doc.id, unit: src.id },
        dst: { doc: res ? res.doc : null, unit: dstUnit || null, mention: men ? { soHieu: men.soHieu || "", name: men.name || "" } : null, mkey: mentionKey(men), sure: res ? res.sure : false },
        evidence: leadText(src).slice(0, 400)
      }, extra || {}));
    };

    const fill = (span, scope) => { // bổ sung phạm vi còn thiếu: "khoản 1" + "Điều 9" → "khoản 1 Điều 9"
      span = span.replace(/\s+của\s+(?=(?:khoản|Điều)\s)/gu, " ");
      if (!scope || /Điều\s+\d/u.test(span)) return span;
      if (/khoản\s+\d/u.test(scope) && /khoản\s+\d/u.test(span)) scope = scope.replace(/^.*?(Điều\s+\S+).*$/u, "$1");
      return span.replace(/[\s.:;]+$/u, "") + " " + scope;
    };
    const RE_HEAD = /^(Sửa đổi,?\s*bổ sung|Sửa đổi|Bổ sung|Bãi bỏ)\s+(.+?)(?:\s+như sau)?\s*[:.]?$/u;
    const linkSpan = (u, type, span, men, scope) => {
      let anchor = false;
      const vao = span.match(/^(.*?)\s+(?:vào\s+)?(sau|trước|cuối|đầu)\s+(.*)$/u);
      if (vao && (type === "bo-sung" || /^Bổ sung/u.test(span))) { span = vao[3]; type = "bo-sung"; anchor = true; }
      const tenOnly = /(?<![\p{L}\d])tên(?![\p{L}\d])/u.test(span);
      const groups = refTargets(fill(span, scope));
      let n = 0;
      groups.forEach(g => {
        const m2 = g.men || (g.self ? null : men);
        if (!m2) return;
        g.refs.forEach(r => r.ids.forEach(id => { n++; push(u, type, m2, id, type === "bai-bo" ? {} : { newText: quoted(u).slice(0, 20000), anchor: anchor || undefined }); }));
        if (tenOnly && g.refs[0]) { const d0 = g.refs[0].ids[0].split(".")[0]; push(u, type, m2, d0, { note: "Sửa tên điều", newText: "" }); }
      });
      return n;
    };

    doc.units.forEach(u => {
      if (!["dieu", "khoan", "diem"].includes(u.t)) return;
      const lead = leadText(u);
      const d = dieuOf(u);
      const ctx = (d && ctxOf[d.id]) || docCtx || null;
      const used = new Set();

      // 0) Tiêu đề Điều là một hành vi: "Sửa đổi, bổ sung Điều 4", "Bổ sung Điều 42a trước Điều 43",
      //    "Sửa đổi, bổ sung một số khoản của Điều 9" (→ phạm vi cho các khoản con)
      if (u.t === "dieu" && u.h) {
        const hm = u.h.match(RE_HEAD);
        if (hm) {
          const type = /^Bổ sung/u.test(hm[1]) ? "bo-sung" : /^Bãi bỏ/u.test(hm[1]) ? "bai-bo" : "sua-doi";
          let span = hm[2];
          const scope = span.match(new RegExp("một số [^]*?của\\s+((?:khoản\\s+" + NUM + "\\s+)?Điều\\s+" + NUM + ")", "u"));
          if (scope) scopeOf[u.id] = scope[1];
          else if (!new RegExp(LOAI_WORD, "u").test(span) || refTargets(span).length) {
            const bare = span.replace(new RegExp("\\s+(?:của|trong|tại)\\s+" + LOAI_WORD + "[^]*$", "u"), "");
            const hasKids = doc.units.some(x => x.p === u.id);
            const dm = bare.match(new RegExp("Điều\\s+(" + NUM + ")(?![\\p{L}\\d])", "u"));
            if (hasKids && !quoted(u) && dm) scopeOf[u.id] = "Điều " + dm[1]; // "Sửa đổi, bổ sung tên và khoản 2 của Điều 54" → các khoản con tự nêu
            else if (refTargets(fill(bare, null)).length && ctx) linkSpan(u, type, span, ctx, null);
          }
        }
      }
      if (!lead) return;

      // 1) Hành vi sửa đổi trên cả đơn vị (khoản, điểm của văn bản sửa đổi)
      const scope = d ? scopeOf[d.id] : null;
      for (const a of ACT) {
        const m = lead.match(a.re); if (!m) continue;
        if (/^(?:các\s+)?(?:cụm\s+)?từ\s+[“"]/u.test(m[1])) break; // để phần cụm từ xử lý
        if (linkSpan(u, a.type, m[1], ctx, scope)) refTargets(fill(m[1], scope)).forEach(g => g.refs.forEach(r => used.add(r.text)));
        used.add("*");
        break;
      }

      // 2) Thay, bỏ cụm từ
      if (/cụm\s+từ|(?<![\p{L}\d])từ\s+[“"]/u.test(u.x.join(" "))) {
        const s = u.x.join(" ");
        RE_PHRASE.lastIndex = 0; let m;
        while ((m = RE_PHRASE.exec(s))) {
          if (!m[1] && !m[3]) continue;
          const kind = m[3] ? "thay-cum-tu" : (/^(?:[Bb]ỏ|[Bb]ãi bỏ)$/u.test(m[1] || "") ? "bo-cum-tu" : null);
          if (!kind) continue;
          used.add("*");
          const where = m[4] || "";
          const groups = refTargets(where);
          if (!groups.length) { if (ctx) push(u, kind, ctx, null, { phrase: m[2], newPhrase: m[3] || "" }); continue; }
          groups.forEach(g => {
            const men = g.men || (g.self ? null : ctx); if (!men) return;
            g.refs.forEach(r => r.ids.forEach(id => push(u, kind, men, id, { phrase: m[2], newPhrase: m[3] || "" })));
          });
        }
      }

      // 3) Quy định chi tiết / hướng dẫn và dẫn chiếu chéo
      if (used.has("*")) return;
      const groups = refTargets(lead);
      const detail = RE_DETAIL.test(lead);
      groups.forEach(g => {
        if (g.self) return;
        const men = g.men || ((detail && (docCtx || ctx)) || null);
        if (!men) return;
        g.refs.forEach(r => {
          if (used.has(r.text)) return;
          const pre = lead.slice(0, r.at).split(/[.;](?:\s|$)/u).pop();
          const t = /(quy định chi tiết|hướng dẫn)/iu.test(pre) ? "huong-dan" : "dan-chieu";
          r.ids.forEach(id => push(u, t, men, id));
        });
      });

      // 4) Hết hiệu lực / thay thế cả văn bản (điều khoản thi hành)
      if (RE_END.test(lead) && /hiệu lực|thay thế/u.test(lead)) {
        const re = new RegExp(LOAI_WORD + "[^;.]{0,160}?" + SOHIEU, "gu"); let m, lastEnd = 0, amendList = false;
        while ((m = re.exec(lead))) {
          // Bỏ các văn bản chỉ được nêu là văn bản sửa đổi ("đã được sửa đổi… theo Luật số A và Luật số B")
          const gap = lead.slice(lastEnd, m.index); lastEnd = m.index + m[0].length;
          if (/(?:theo|bởi)\s*$/u.test(gap)) { amendList = true; continue; }
          if (amendList && /^[\s,]*(?:và\s*)?$/u.test(gap)) continue;
          amendList = false;
          if (/\(\s*sau đây gọi là\s*$/u.test(lead.slice(Math.max(0, m.index - 20), m.index))) continue;
          const men = readMention(m[0]);
          if (men && men.self) { re.lastIndex = m.index + men.len; lastEnd = re.lastIndex; continue; }
          if (!men) continue;
          const after = lead.slice(m.index + m[0].length).split(/[;.](?:\s|$)/u)[0].slice(0, 400);
          const before = lead.slice(Math.max(0, m.index - 40), m.index);
          const aft = after.replace(/^\s*,?\s*đã được sửa đổi[^()]*?(?=\(|hết hiệu lực|bị thay thế)/u, "").replace(/^\s*\([^)]*\)/u, "");
          if (/^\s*,?\s*(?:bị\s+)?(?:hết hiệu lực|thay thế)/u.test(aft) || /thay thế\s*$/u.test(before) || /(?:bãi bỏ|thay thế)\s+(?:toàn bộ\s+)?$/u.test(before))
            push(u, "het-hieu-luc", men, null);
        }
      }
    });
    return out;
  }

  // Nội bộ: các cụm tham chiếu tới chính văn bản trong một đoạn (dùng để gắn liên kết nội bộ khi hiển thị)
  function selfRefs(str) {
    const out = [];
    refTargets(str).forEach(g => { if (!g.men) g.refs.forEach(r => out.push(r)); });
    return out;
  }

  const TYPES = {
    "sua-doi": { name: "Sửa đổi, bổ sung", rev: "Được sửa đổi, bổ sung bởi", color: "#fde68a" },
    "bo-sung": { name: "Bổ sung", rev: "Được bổ sung (sau đơn vị này) bởi", color: "#fde68a" },
    "bai-bo": { name: "Bãi bỏ", rev: "Bị bãi bỏ bởi", color: "#fecaca" },
    "thay-cum-tu": { name: "Thay cụm từ", rev: "Cụm từ được thay bởi", color: "#fde68a" },
    "bo-cum-tu": { name: "Bỏ cụm từ", rev: "Cụm từ bị bỏ bởi", color: "#fecaca" },
    "huong-dan": { name: "Quy định chi tiết", rev: "Được quy định chi tiết, hướng dẫn bởi", color: "#bbf7d0" },
    "dan-chieu": { name: "Dẫn chiếu", rev: "Được dẫn chiếu tại", color: "#dbeafe" },
    "het-hieu-luc": { name: "Làm hết hiệu lực / thay thế", rev: "Hết hiệu lực, bị thay thế bởi", color: "#fecaca" }
  };

  const api = { parseDoc, findLinks, parseRefs, selfRefs, unitLabel, readMention, resolveMention, mentionKey, nameKey, leadText, quoted, TYPES, SOHIEU };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.LawParse = api;
})(typeof window !== "undefined" ? window : globalThis);
