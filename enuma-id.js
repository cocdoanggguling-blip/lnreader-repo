/*
 * Enuma Novel (enuma.id) - plugin LNReader
 * Dibuat berdasarkan HTML halaman browse / novel / bab enuma.id.
 * ES5 murni (tanpa async/class) supaya aman dijalankan di runtime plugin LNReader.
 *
 * Catatan perilaku:
 *  - Bab terkunci (VIP / kode akses) TIDAK ditembus; plugin hanya menampilkan pesan.
 *  - Paragraf watermark yang disembunyikan situs (CSS tersembunyi / opacity ~0) dibuang,
 *    sama seperti yang tidak terlihat oleh pembaca di browser.
 *  - Teks bab dari situs berbahasa Inggris. Secara bawaan diterjemahkan ke Bahasa
 *    Indonesia lewat Google Translate (endpoint tidak resmi). Aktifkan saklar
 *    "Tampilkan teks asli" di pengaturan plugin untuk mematikannya.
 */
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

var fetchLib = require("@libs/fetch");
var statusLib = require("@libs/novelStatus");
var filterLib = require("@libs/filterInputs");
var storageLib = require("@libs/storage");

var SITE = "https://enuma.id/";
var TARGET_LANG = "id";

/* ------------------------------------------------------------------ */
/* Util umum                                                          */
/* ------------------------------------------------------------------ */

var ENTITY_NAMES = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
  hellip: "\u2026", mdash: "\u2014", ndash: "\u2013",
  lsquo: "\u2018", rsquo: "\u2019", ldquo: "\u201C", rdquo: "\u201D"
};

function decodeEntities(text) {
  return String(text).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, function (all, code) {
    if (code.charAt(0) !== "#") {
      return Object.prototype.hasOwnProperty.call(ENTITY_NAMES, code) ? ENTITY_NAMES[code] : all;
    }
    var hex = code.charAt(1).toLowerCase() === "x";
    var num = parseInt(code.slice(hex ? 2 : 1), hex ? 16 : 10);
    try { return String.fromCodePoint(num); } catch (e) { return all; }
  });
}

function escapeHtml(text) {
  return String(text)
    .replace(/&(?![a-z]+;|#\d+;)/gi, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

// Membuka literal string JavaScript (isi di dalam tanda kutip tunggal).
function jsUnescape(text) {
  return String(text).replace(/\\(u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|[\s\S])/g, function (all, c) {
    var k = c.charAt(0);
    if (k === "u" && c.length === 5) return String.fromCharCode(parseInt(c.slice(1), 16));
    if (k === "x" && c.length === 3) return String.fromCharCode(parseInt(c.slice(1), 16));
    switch (k) {
      case "n": return "\n";
      case "r": return "\r";
      case "t": return "\t";
      case "b": return "\b";
      case "f": return "\f";
      case "v": return "\v";
      case "0": return "\0";
      default: return k; // \' \" \\ \/ dan lainnya
    }
  });
}

// key: 'nilai'  -> string (sudah di-unescape), null bila "null"/tidak ada.
function jsString(block, key) {
  var m = new RegExp("(?:^|[\\s,{])" + key + ":\\s*'((?:[^'\\\\]|\\\\[\\s\\S])*)'").exec(block);
  return m ? jsUnescape(m[1]) : null;
}

// key: angka / true / false
function jsLiteral(block, key) {
  var m = new RegExp("(?:^|[\\s,{])" + key + ":\\s*(-?\\d+(?:\\.\\d+)?|true|false|null)\\b").exec(block);
  if (!m) return undefined;
  if (m[1] === "true") return true;
  if (m[1] === "false") return false;
  if (m[1] === "null") return null;
  return Number(m[1]);
}

// key: JSON.parse('...') -> nilai hasil parse, undefined bila gagal.
function jsJson(block, key) {
  var m = new RegExp("(?:^|[\\s,{])" + key + ":\\s*JSON\\.parse\\('((?:[^'\\\\]|\\\\[\\s\\S])*)'\\)").exec(block);
  if (!m) return undefined;
  try { return JSON.parse(jsUnescape(m[1])); } catch (e) { return undefined; }
}

var MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, mei: 4, jun: 5, jul: 6, aug: 7, agu: 7, sep: 8, oct: 9, okt: 9, nov: 10, dec: 11, des: 11 };

// "07 Dec 26" / "01 Oct 2026" -> ISO string, null bila tidak dikenali.
function parseDateLabel(label) {
  var m = /(\d{1,2})\s+([A-Za-z]{3})[A-Za-z]*\.?\s+(\d{2,4})/.exec(label || "");
  if (!m) return null;
  var month = MONTHS[m[2].toLowerCase()];
  if (month === undefined) return null;
  var year = Number(m[3]);
  if (year < 100) year += 2000;
  return new Date(Date.UTC(year, month, Number(m[1]))).toISOString();
}

function toPath(url) {
  return String(url || "").replace(/^https?:\/\/(?:www\.)?enuma\.id\//i, "").replace(/^\/+/, "");
}

function request(url, init) {
  return fetchLib.fetchApi(url, init).then(function (res) {
    var challenged = !!(res.headers && res.headers.get && res.headers.get("cf-mitigated") === "challenge");
    if (challenged || !res.ok) {
      var err = new Error(challenged
        ? "Enuma meminta verifikasi bot. Buka enuma.id lewat WebView, tunggu sampai halaman terbuka, lalu coba lagi."
        : "Enuma menolak permintaan (HTTP " + res.status + "). Coba lagi nanti.");
      err.response = res;
      throw err;
    }
    return res.text();
  });
}

var JSON_HEADERS = { "Accept": "application/json", "X-Requested-With": "XMLHttpRequest" };

function requestJson(url) {
  return request(url, { headers: JSON_HEADERS }).then(function (text) {
    try { return JSON.parse(text); }
    catch (e) { throw new Error("Respons Enuma bukan JSON yang valid."); }
  });
}

/* ------------------------------------------------------------------ */
/* Daftar novel (browse) + pencarian                                  */
/* ------------------------------------------------------------------ */

function parseCards(html) {
  var novels = [];
  var seen = {};
  var anchor = /<a\b((?:[^>"']|"[^"]*"|'[^']*')*)>([\s\S]*?)<\/a>/gi;
  var m;
  while ((m = anchor.exec(html))) {
    var href = /\bhref\s*=\s*"([^"]*)"/i.exec(m[1]);
    if (!href) continue;
    var slug = /^(?:https?:\/\/(?:www\.)?enuma\.id)?\/novel\/([^\/?#"]+)\/?$/i.exec(decodeEntities(href[1]));
    if (!slug || seen[slug[1]]) continue;
    var img = /<img\b[^>]*>/i.exec(m[2]);
    if (!img) continue;
    var title = /<h[1-6]\b[^>]*\btitle\s*=\s*"([^"]*)"/i.exec(m[2]) || /\balt\s*=\s*"([^"]+)"/i.exec(img[0]);
    if (!title) continue;
    var src = /\bsrc\s*=\s*"([^"]*)"/i.exec(img[0]);
    seen[slug[1]] = true;
    novels.push({
      name: decodeEntities(title[1]).trim(),
      path: "novel/" + slug[1],
      cover: src ? decodeEntities(src[1]) : undefined
    });
  }
  return novels;
}

/* ------------------------------------------------------------------ */
/* Detail novel                                                       */
/* ------------------------------------------------------------------ */

function mapStatus(value) {
  var s = String(value || "").toLowerCase();
  var N = statusLib.NovelStatus;
  if (s === "ongoing") return N.Ongoing;
  if (s === "completed" || s === "complete" || s === "finished") return N.Completed;
  if (s === "hiatus" || s === "on_hiatus") return N.OnHiatus;
  return N.Unknown;
}

function readNovelPage(html) {
  var at = html.indexOf("novelShowRemake(");
  if (at < 0) throw new Error("Data novel tidak ditemukan di halaman Enuma (struktur situs mungkin berubah).");
  var seg = decodeEntities(html.substr(at, 250000));
  var rec = seg.indexOf("recommendations:");
  var novelBlock = rec > 0 ? seg.slice(0, rec) : seg;
  var rest = rec > 0 ? seg.slice(rec) : seg;
  return {
    title: jsString(novelBlock, "title"),
    author: jsString(novelBlock, "writerName"),
    cover: jsString(novelBlock, "coverUrl"),
    summary: jsString(novelBlock, "synopsis"),
    status: jsString(novelBlock, "status"),
    slug: jsString(novelBlock, "slug"),
    count: jsLiteral(novelBlock, "chaptersCount"),
    genres: jsJson(novelBlock, "genres") || [],
    tags: jsJson(novelBlock, "tags") || [],
    chapters: jsJson(rest, "chapters") || [],
    tocUrl: jsString(rest, "tocUrl")
  };
}

function normalizeChapter(raw, slug) {
  if (!raw) return null;
  var number = raw.number !== undefined ? raw.number : (raw.chapter_number !== undefined ? raw.chapter_number : raw.order);
  var path = raw.url ? toPath(raw.url) : (slug && number !== undefined ? "novel/" + slug + "/chapter/" + number : null);
  if (!path) return null;
  var name = raw.title || (number !== undefined ? "Chapter " + number : path);
  if (raw.is_locked) name = "\uD83D\uDD12 " + name;
  var item = { name: name, path: path, releaseTime: parseDateLabel(raw.updated_label || raw.published_at) };
  if (number !== undefined && !isNaN(Number(number))) item.chapterNumber = Number(number);
  return item;
}

function pickArray(data) {
  if (Array.isArray(data)) return data;
  if (!data || typeof data !== "object") return null;
  var keys = ["chapters", "data", "items", "toc", "results"];
  for (var i = 0; i < keys.length; i++) {
    var v = data[keys[i]];
    if (Array.isArray(v)) return v;
    if (v && Array.isArray(v.data)) return v.data;
  }
  return null;
}

// Halaman novel hanya memuat ~50 bab terbaru. Daftar penuh diambil dari tocUrl
// (bentuk respons dicek secara defensif); bila gagal, bab yang kosong dibuat
// dari nomor urut (URL bab memakai nomor: /chapter/<nomor>).
function buildChapterList(info) {
  var slug = info.slug;
  var byNumber = {};
  var list = [];

  function add(raw) {
    var item = normalizeChapter(raw, slug);
    if (!item) return;
    var key = item.chapterNumber !== undefined ? "n" + item.chapterNumber : "p" + item.path;
    if (byNumber[key]) return;
    byNumber[key] = true;
    list.push(item);
  }

  info.chapters.forEach(add);

  var loadToc = Promise.resolve();
  if (info.tocUrl && info.count && list.length < info.count) {
    loadToc = requestJson(info.tocUrl).then(function (data) {
      var arr = pickArray(data);
      if (arr) arr.forEach(add);
    }).catch(function () { /* abaikan, pakai cadangan di bawah */ });
  }

  return loadToc.then(function () {
    var max = 0;
    list.forEach(function (c) { if (c.chapterNumber !== undefined && c.chapterNumber > max) max = c.chapterNumber; });
    if (slug && info.count && info.count <= 5000 && max === info.count && list.length < info.count) {
      for (var n = 1; n <= info.count; n++) {
        if (!byNumber["n" + n]) {
          byNumber["n" + n] = true;
          list.push({ name: "Chapter " + n, path: "novel/" + slug + "/chapter/" + n, chapterNumber: n, releaseTime: null });
        }
      }
    }
    list.sort(function (a, b) {
      return (a.chapterNumber === undefined ? 0 : a.chapterNumber) - (b.chapterNumber === undefined ? 0 : b.chapterNumber);
    });
    return list;
  });
}

/* ------------------------------------------------------------------ */
/* Isi bab                                                            */
/* ------------------------------------------------------------------ */

var HIDE_BODY = /display\s*:\s*none|visibility\s*:\s*hidden|clip\s*:\s*rect|clip-path\s*:\s*inset|position\s*:\s*absolute\s*!important|font-size\s*:\s*0(?:px|rem|em)?\s*(?:;|$|!)/i;

// Kumpulan nama kelas yang disembunyikan lewat blok <style> di halaman.
function hiddenClasses(html) {
  var set = {};
  var styleRe = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
  var s;
  while ((s = styleRe.exec(html))) {
    var ruleRe = /([^{}]+)\{([^}]*)\}/g;
    var r;
    while ((r = ruleRe.exec(s[1]))) {
      if (!HIDE_BODY.test(r[2])) continue;
      var clsRe = /\.([A-Za-z_][\w-]*)/g;
      var c;
      while ((c = clsRe.exec(r[1]))) set[c[1]] = true;
    }
  }
  return set;
}

function hiddenByStyle(style) {
  if (!style) return false;
  var op = /opacity\s*:\s*([\d.]+)/i.exec(style);
  if (op && parseFloat(op[1]) < 0.2) return true;
  return HIDE_BODY.test(style);
}

// Teks watermark sering disamarkan dengan diakritik, spasi tak terlihat, dan huruf Sirilik.
var HOMOGLYPHS = { "\u0430": "a", "\u0435": "e", "\u0456": "i", "\u043E": "o", "\u0440": "p", "\u0441": "c", "\u0443": "y", "\u0445": "x", "\u0458": "j" };

function normalizeForCheck(text) {
  var t = String(text).normalize ? String(text).normalize("NFD") : String(text);
  t = t.replace(/[\u0300-\u036f\u200b-\u200f\u2060\ufeff]/g, "").toLowerCase();
  t = t.replace(/[\u0400-\u04ff]/g, function (ch) { return HOMOGLYPHS[ch] || ch; });
  return t.replace(/[^a-z0-9]/g, "");
}

function isWatermarkText(text) {
  var n = normalizeForCheck(text);
  if (!n) return false;
  if (n.indexOf("bacaceritainihanya") === 0) return true;
  return n.indexOf("enuma") >= 0 && n.length <= 45;
}

function readChapterState(html) {
  var at = html.indexOf("isLocked:");
  if (at < 0) return { locked: false, access: "free", note: null };
  var seg = decodeEntities(html.substr(Math.max(0, at - 100), 8000));
  return {
    locked: jsLiteral(seg, "isLocked") === true,
    access: jsString(seg, "accessType") || "free",
    note: jsString(seg, "authorNote")
  };
}

function extractParagraphs(html) {
  var start = html.indexOf('id="chapter-content-ssr"');
  if (start < 0) return null;
  var end = html.indexOf('x-show="hasSwappedMode"', start);
  if (end < 0) end = html.indexOf("</article>", start);
  if (end < 0) end = html.length;
  var hidden = hiddenClasses(html);
  var chunks = html.slice(start, end).split(/(?=<div\b[^>]*\bpara-wrapper\b)/i);
  chunks.shift();
  var out = [];
  chunks.forEach(function (chunk) {
    var open = /^<div\b((?:[^>"']|"[^"]*"|'[^']*')*)>/i.exec(chunk);
    if (!open) return;
    var attrs = open[1];
    var cls = /\bclass\s*=\s*"([^"]*)"/i.exec(attrs);
    var style = /\bstyle\s*=\s*"([^"]*)"/i.exec(attrs);
    var names = cls ? cls[1].split(/\s+/) : [];
    for (var i = 0; i < names.length; i++) {
      if (hidden[names[i]] || names[i] === "hidden") return;
    }
    if (style && hiddenByStyle(style[1])) return;
    // atribut boolean `hidden` (nilai atribut lain dikosongkan dulu agar tidak salah deteksi)
    if (/\shidden(?=\s|=|$)/i.test(" " + attrs.replace(/"[^"]*"|'[^']*'/g, '""'))) return;

    var body = chunk.slice(open[0].length);
    var close = body.indexOf("</div>");
    var inner = (close >= 0 ? body.slice(0, close) : body).trim();
    var plain = decodeEntities(inner.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
    if (!plain && !/<img\b/i.test(inner)) return;
    if (plain && isWatermarkText(plain)) return;
    out.push(/^<p[\s>]/i.test(inner) ? inner : "<p>" + inner + "</p>");
  });
  return out;
}

/* ------------------------------------------------------------------ */
/* Terjemahan (Google Translate, tidak resmi)                         */
/* ------------------------------------------------------------------ */

var MAX = 4000;
var INLINE = /<\/?(?:em|i|b|strong|span|u|s|a|font|sup|sub)(?=[\s\/>])[^>]*>/gi;

function size(text) { return encodeURIComponent(text).length; }

function translateRequest(text) {
  var url = "https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=" +
    TARGET_LANG + "&dt=t&q=" + encodeURIComponent(text);
  function once() {
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    }).then(function (data) {
      return data[0].map(function (part) { return part[0] || ""; }).join("");
    });
  }
  return once().catch(function () {
    return new Promise(function (resolve) { setTimeout(resolve, 700); }).then(once);
  });
}

function splitLong(text) {
  var parts = [];
  var current = "";
  (text.match(/[^.!?]+[.!?]*\s*|[.!?]+\s*/g) || [text]).forEach(function (sentence) {
    if (current && size(current + sentence) > MAX) { parts.push(current); current = ""; }
    current += sentence;
    while (size(current) > MAX) {
      var cut = Math.floor(MAX / 9);
      parts.push(current.slice(0, cut));
      current = current.slice(cut);
    }
  });
  if (current) parts.push(current);
  return parts;
}

// Jalankan berurutan supaya tidak dibatasi layanan terjemahan.
function inOrder(list, job) {
  return list.reduce(function (chain, item) {
    return chain.then(function (results) {
      return job(item).then(function (r) { results.push(r); return results; });
    });
  }, Promise.resolve([]));
}

function translateOne(text) {
  return inOrder(splitLong(text), translateRequest).then(function (r) { return r.join(" "); });
}

function translateGroup(texts) {
  if (texts.length === 1) return translateOne(texts[0]).then(function (r) { return [r]; });
  return translateRequest(texts.join("\n")).then(function (result) {
    var lines = result.split("\n");
    return lines.length === texts.length ? lines : inOrder(texts, translateOne);
  });
}

function translateHtml(html) {
  var tokens = html.replace(INLINE, "").split(/(<[^>]+>)/);
  var spots = [];
  var texts = [];
  for (var i = 0; i < tokens.length; i += 2) {
    if (i > 0 && /^<(style|script)\b/i.test(tokens[i - 1])) continue;
    var text = decodeEntities(tokens[i]).replace(/\s+/g, " ").trim();
    if (text) { spots.push(i); texts.push(text); }
  }
  var groups = [];
  var current = [];
  texts.forEach(function (t) {
    if (current.length && size(current.concat(t).join("\n")) > MAX) { groups.push(current); current = []; }
    current.push(t);
  });
  if (current.length) groups.push(current);

  return inOrder(groups, translateGroup).then(function (results) {
    var n = 0;
    results.forEach(function (lines) {
      lines.forEach(function (line) { tokens[spots[n++]] = escapeHtml(line.trim()); });
    });
    return tokens.join("");
  });
}

/* ------------------------------------------------------------------ */
/* Plugin                                                             */
/* ------------------------------------------------------------------ */

function EnumaPlugin() {
  this.id = "enuma-id";
  this.name = "Enuma Novel";
  this.version = "1.1.3";
  this.icon = "enuma-id.png";
  this.site = SITE;

  this.pluginSettings = {
    rawText: {
      value: "",
      label: "Tampilkan teks asli (matikan terjemahan otomatis ke Bahasa Indonesia)",
      type: "Switch"
    }
  };

  this.filters = {
    order: {
      type: filterLib.FilterTypes.Picker,
      label: "Urutkan",
      value: "popular",
      options: [
        { label: "Populer", value: "popular" },
        { label: "Update terbaru", value: "update" },
        { label: "Rating", value: "rating" },
        { label: "Baru ditambahkan", value: "new" }
      ]
    }
  };
}

EnumaPlugin.prototype.resolveUrl = function (path) {
  return this.site + String(path).replace(/^\/+/, "");
};

EnumaPlugin.prototype.popularNovels = function (pageNo, options) {
  var opts = options || {};
  var order = opts.showLatestNovels ? "update" : "popular";
  var f = opts.filters && opts.filters.order;
  if (!opts.showLatestNovels && f && f.value) order = f.value;

  var url = this.site + "browse?order=" + encodeURIComponent(order) + (pageNo > 1 ? "&page=" + pageNo : "");
  var self = this;
  // Jaga-jaga: bila situs mengabaikan ?page, jangan tampilkan novel yang sama berulang.
  self._seen = self._seen || {};
  if (pageNo <= 1) self._seen[order] = {};
  var seen = self._seen[order] = self._seen[order] || {};

  return request(url).then(function (html) {
    return parseCards(html).filter(function (n) {
      if (seen[n.path]) return false;
      seen[n.path] = true;
      return true;
    });
  });
};

EnumaPlugin.prototype.parseNovel = function (novelPath) {
  var self = this;
  return request(this.resolveUrl(novelPath)).then(function (html) {
    var info = readNovelPage(html);
    if (!info.slug) info.slug = String(novelPath).replace(/^\/+/, "").replace(/^novel\//, "").replace(/\/.*$/, "");
    return buildChapterList(info).then(function (chapters) {
      var tags = [].concat(info.genres, info.tags).filter(function (g, i, a) { return g && a.indexOf(g) === i; });
      var novel = {
        path: novelPath,
        name: info.title || info.slug,
        cover: info.cover || undefined,
        author: info.author || undefined,
        summary: info.summary || undefined,
        genres: tags.join(", "),
        status: mapStatus(info.status),
        chapters: chapters
      };
      return novel;
    });
  });
};

EnumaPlugin.prototype.parseChapter = function (chapterPath) {
  return request(this.resolveUrl(chapterPath)).then(function (html) {
    var state = readChapterState(html);
    if (state.locked) {
      throw new Error("Bab ini terkunci (" + (state.access === "vip" ? "VIP" : state.access === "code" ? "kode akses" : "perlu login") +
        "). Buka dulu di situs Enuma lalu login/redeem; plugin ini tidak menembus bab berbayar.");
    }
    var paragraphs = extractParagraphs(html);
    if (!paragraphs) throw new Error("Isi bab tidak ditemukan (struktur situs mungkin berubah).");
    if (!paragraphs.length) throw new Error("Bab ini belum memiliki konten teks.");

    var content = paragraphs.join("\n");
    if (state.note) {
      content += '\n<hr class="notes-separator"><div class="author-note-after">' + escapeHtml(state.note).replace(/\n/g, "<br>") + "</div>";
    }

    var raw = storageLib.storage.get("rawText");
    if (raw === true || raw === "true") return content;

    return translateHtml(content).catch(function (error) {
      return "<p><em>Terjemahan gagal (" + escapeHtml(String(error && error.message)) + "), menampilkan teks asli.</em></p>" + content;
    });
  });
};

// Kumpulkan entri novel dari respons pencarian langsung. Respons bisa berupa larik, atau objek
// bergrup (mis. novels / chapters / popular); grup bab dan populer TIDAK dipakai sebagai hasil.
function searchEntries(data) {
  if (Array.isArray(data)) return data;
  if (!data || typeof data !== "object") return [];
  var skip = /chapter|bab|popular|populer|trending|latest|recent|author|genre|tag/i;
  var prefer = ["novels", "novel", "series", "books", "results", "data", "items"];
  var out = [];
  prefer.forEach(function (k) {
    var v = data[k];
    if (Array.isArray(v)) out = out.concat(v);
    else if (v && typeof v === "object") out = out.concat(searchEntries(v));
  });
  if (out.length) return out;
  Object.keys(data).forEach(function (k) {
    if (skip.test(k)) return;
    if (Array.isArray(data[k])) out = out.concat(data[k]);
  });
  return out;
}

function liveSearch(site, term) {
  return requestJson(site + "search/live?q=" + encodeURIComponent(term)).then(function (data) {
    var out = [];
    var seen = {};
    searchEntries(data).forEach(function (n) {
      if (!n || typeof n !== "object") return;
      var kind = String(n.type || n.kind || n.model || "").toLowerCase();
      if (kind && kind.indexOf("novel") < 0 && kind.indexOf("series") < 0) return; // lewati bab, dll.
      var title = n.title || n.name || n.novel_title;
      var url = n.url || n.link || n.path || (n.slug ? "novel/" + n.slug : "");
      if (!url || !title) return;
      var path = toPath(url).replace(/[?#].*$/, "").replace(/\/+$/, "");
      // Hanya halaman novel: novel/<slug>. URL bab (novel/<slug>/chapter/<n>) dibuang.
      if (!/^novel\/[^\/]+$/.test(path) || seen[path]) return;
      seen[path] = true;
      out.push({ name: String(title), path: path, cover: n.cover || n.image || n.thumbnail || undefined });
    });
    return out;
  });
}

// "Menampilkan 1-13 dari 13 novel" di halaman katalog.
function libraryRange(html) {
  var m = /Menampilkan\s*<strong[^>]*>\s*(\d+)\s*<\/strong>\s*-\s*<strong[^>]*>\s*(\d+)\s*<\/strong>\s*dari\s*<strong[^>]*>\s*(\d+)/i.exec(html);
  return m ? { from: Number(m[1]), to: Number(m[2]), total: Number(m[3]) } : null;
}

// Pencarian memakai halaman katalog lengkap (library?q=...), bukan endpoint saran yang hanya
// memberi beberapa hasil teratas. Pencarian langsung hanya dipakai sebagai cadangan.
EnumaPlugin.prototype.searchNovels = function (searchTerm, pageNo) {
  var term = String(searchTerm || "").trim();
  if (term.length < 2) return Promise.resolve([]);
  var page = Number(pageNo) || 1;
  var self = this;
  var url = this.site + "library?q=" + encodeURIComponent(term) + (page > 1 ? "&page=" + page : "");

  self._seenSearch = self._seenSearch || {};
  if (page <= 1) self._seenSearch = {};
  var seen = self._seenSearch;

  return request(url).then(function (html) {
    var range = libraryRange(html);
    // Halaman > 1 yang diabaikan situs (masih menampilkan mulai dari 1) atau melewati total: berhenti.
    if (page > 1 && range && (range.from <= 1 || range.from > range.total)) return [];
    var cards = parseCards(html).filter(function (n) {
      if (seen[n.path]) return false;
      seen[n.path] = true;
      return true;
    });
    if (cards.length || page > 1) return cards;
    return liveSearch(self.site, term);
  }).catch(function (error) {
    if (page > 1) return [];
    return liveSearch(self.site, term).then(function (found) {
      if (found.length) return found;
      throw error;
    });
  });
};

exports.default = new EnumaPlugin();
