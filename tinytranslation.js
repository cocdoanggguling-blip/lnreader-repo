/*
 * Tiny Translation (tinytranslation.xyz) - plugin LNReader
 * Dibuat berdasarkan HTML halaman beranda, hasil pencarian, halaman seri, dan bab tinytranslation.xyz
 * (WordPress, tema "twentytwentythree" yang dimodifikasi).
 * ES5 murni (tanpa async/class) supaya aman dijalankan di runtime plugin LNReader.
 *
 * Catatan perilaku:
 *  - Daftar novel diambil dari beranda (Featured Works, Popular Series, slide) dan, bila bisa dibaca,
 *    halaman List Novels. Hanya halaman pertama yang berisi daftar; pencarian memakai ?s= situs dan
 *    hanya menampilkan seri (hasil berupa bab tunggal dibuang).
 *  - Situs tidak memberi cover di hasil pencarian; cover hanya tampil untuk seri yang pernah terlihat di
 *    beranda (slide) atau di halaman seri itu sendiri.
 *  - Daftar bab diambil dari halaman seri (semua volume, termasuk cerita "IF"), berurutan sesuai
 *    kemunculan di halaman, tanpa duplikat. Tautan "Part N" silang dibuang karena sudah ada di daftar.
 *  - Iklan, blok promosi "Hello everyone ...", dan navigasi Prev/ToC/Next di akhir bab dibuang.
 *  - Teks bab dari situs berbahasa Inggris. Secara bawaan diterjemahkan ke Bahasa Indonesia
 *    lewat Google Translate (endpoint tidak resmi). Aktifkan saklar "Tampilkan teks asli"
 *    di pengaturan plugin untuk mematikannya.
 */
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

var fetchLib = require("@libs/fetch");
var statusLib = require("@libs/novelStatus");
var storageLib = require("@libs/storage");

var SITE = "https://www.tinytranslation.xyz/";
var TARGET_LANG = "id";
var HOST = /^https?:\/\/(?:www\.)?tinytranslation\.xyz\//i;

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

function plainText(html) {
  return decodeEntities(String(html).replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}

function toPath(url) {
  return String(url || "").replace(HOST, "").replace(/^\/+/, "");
}

function absUrl(url) {
  var u = decodeEntities(url || "").trim();
  if (!u || /^data:/i.test(u)) return undefined;
  if (/^\/\//.test(u)) return "https:" + u;
  if (/^https?:\/\//i.test(u)) return u;
  return SITE + u.replace(/^\/+/, "");
}

function attr(attrs, name) {
  var m = new RegExp("\\b" + name + "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)')", "i").exec(attrs);
  return m ? decodeEntities(m[1] !== undefined ? m[1] : m[2]) : null;
}

function request(url) {
  return fetchLib.fetchApi(url).then(function (res) {
    var challenged = !!(res.headers && res.headers.get && res.headers.get("cf-mitigated") === "challenge");
    if (challenged || !res.ok) {
      throw new Error(challenged
        ? "Tiny Translation meminta verifikasi bot. Buka tinytranslation.xyz lewat WebView, tunggu sampai halaman terbuka, lalu coba lagi."
        : "Tiny Translation menolak permintaan (HTTP " + res.status + "). Coba lagi nanti.");
    }
    return res.text();
  });
}

// Ambil isi elemen <div ...> yang dibuka di posisi `open` sampai penutup yang seimbang.
function balancedDiv(html, open) {
  var tagEnd = html.indexOf(">", open);
  if (tagEnd < 0) return null;
  var re = /<(\/?)div\b[^>]*>/gi;
  re.lastIndex = tagEnd + 1;
  var depth = 1;
  var m;
  while ((m = re.exec(html))) {
    depth += m[1] ? -1 : 1;
    if (depth === 0) return html.slice(tagEnd + 1, m.index);
  }
  return html.slice(tagEnd + 1);
}

// <div> yang atribut class-nya memuat kata `cls` (bukan sekadar teks CSS di <style>).
function divByClass(html, cls) {
  var re = new RegExp("<div\\b[^>]*\\bclass\\s*=\\s*\"[^\"]*\\b" + cls + "\\b[^\"]*\"[^>]*>", "i");
  var m = re.exec(html);
  return m ? balancedDiv(html, m.index) : null;
}

function bestImage(tag) {
  if (!tag) return undefined;
  var src = /\b(?:data-src|data-lazy-src|src)\s*=\s*"([^"]+)"/i.exec(tag);
  return src ? absUrl(src[1]) : undefined;
}

/* ------------------------------------------------------------------ */
/* Daftar novel (beranda / List Novels) + pencarian                   */
/* ------------------------------------------------------------------ */

var SERIES_HREF = /^(?:https?:\/\/(?:www\.)?tinytranslation\.xyz)?\/series\/([^\/?#"]+)\/?$/i;
var TITLE_CLASS = /class\s*=\s*"[^"]*(?:hot-listItemTitle|popular-worksItemTitle|latest-postItemTitle)[^"]*"[^>]*>([\s\S]*?)<\/div>/i;

var coverCache = {};

// Semua tautan /series/<slug>/ pada halaman mana pun (kartu beranda, slide, hasil pencarian).
function parseSeriesLinks(html) {
  var order = [];
  var map = {};
  var re = /<a\b((?:[^>"']|"[^"]*"|'[^']*')*)>/gi;
  var m;
  while ((m = re.exec(html))) {
    var href = attr(m[1], "href");
    var slug = href && SERIES_HREF.exec(href);
    if (!slug) continue;

    // Isi tautan ini saja: sampai </a> atau tautan berikutnya.
    var tail = html.slice(m.index + m[0].length, m.index + m[0].length + 2500);
    var stop = tail.search(/<a\b/i);
    if (stop >= 0) tail = tail.slice(0, stop);
    var close = tail.search(/<\/a>/i);
    if (close >= 0) tail = tail.slice(0, close);

    var key = slug[1];
    var entry = map[key];
    if (!entry) { entry = map[key] = { name: "", cover: undefined }; order.push(key); }

    if (!entry.name) {
      var title = TITLE_CLASS.exec(tail);
      var heading = /<h[1-6]\b[^>]*>([\s\S]*?)<\/h[1-6]>/i.exec(tail);
      var img = /<img\b[^>]*>/i.exec(tail);
      var loose = plainText(tail);
      // Urutan sumber judul: kelas judul situs, <h1-6>, alt/title gambar, title/aria-label tautan, teks tautan.
      var candidates = [
        title ? plainText(title[1]) : "",
        heading ? plainText(heading[1]) : "",
        img ? (attr(img[0], "alt") || attr(img[0], "title") || "") : "",
        attr(m[1], "title") || attr(m[1], "aria-label") || "",
        loose.length <= 200 ? loose : ""
      ];
      var text = "";
      for (var c = 0; c < candidates.length && !text; c++) {
        var cand = candidates[c].replace(/\s+/g, " ").trim();
        if (cand && !GENERIC_LABEL.test(cand)) text = cand;
      }
      // Kartu "[Read more]": judulnya ada di elemen tepat sebelum tautan (<strong>/<h*>/<b>).
      if (!text) text = titleBefore(html, m.index);
      if (text) entry.name = text;
    }
    if (!entry.cover) {
      var style = attr(m[1], "style") || "";
      var bg = /url\(\s*(['"]?)([^'")]+)\1\s*\)/i.exec(style);
      var pic = /<img\b[^>]*>/i.exec(tail);
      entry.cover = (bg ? absUrl(bg[2]) : undefined) || bestImage(pic && pic[0]);
    }
  }

  return order.map(function (k) {
    if (map[k].cover) coverCache[k] = map[k].cover;
    // Tanpa judul sama sekali: pakai slug ("goblin-healer" -> "Goblin Healer") ketimbang teks tautan seperti "[Read more]".
    return {
      name: map[k].name || slugTitle(k),
      path: "series/" + k + "/",
      cover: map[k].cover || coverCache[k],
      guess: !map[k].name
    };
  });
}

var GENERIC_LABEL = /^[\[(]?\s*(?:read more|read|view|view all|details?|more|continue reading|start reading|baca|baca selengkapnya|lihat)\s*[\])]?\s*(?:»|→|>)*$/i;

function slugTitle(slug) {
  return String(slug).replace(/[-_]+/g, " ").replace(/\b[a-z]/g, function (c) { return c.toUpperCase(); }).trim();
}

// Judul terakhir (<h1-6>, <strong>, <b>) dalam ~800 karakter sebelum posisi `pos`.
function titleBefore(html, pos) {
  var before = html.slice(Math.max(0, pos - 800), pos);
  var re = /<(h[1-6]|strong|b)\b[^>]*>([\s\S]*?)<\/\1>/gi;
  var m;
  var last = "";
  while ((m = re.exec(before))) {
    var t = plainText(m[2]);
    if (!t || t.length > 200 || GENERIC_LABEL.test(t)) continue;
    // Judul milik kartu lain bila di antaranya ada tautan lain atau penutup kartu.
    if (/<a\b|<\/a>|<\/(?:li|div|article|section|ul)>/i.test(before.slice(m.index + m[0].length))) continue;
    last = t;
  }
  return last;
}

function stripGuess(n) {
  return { name: n.name, path: n.path, cover: n.cover };
}

function mergeNovels(lists) {
  var seen = {};
  var out = [];
  lists.forEach(function (list) {
    list.forEach(function (n) {
      if (seen[n.path]) {
        if (!seen[n.path].cover && n.cover) seen[n.path].cover = n.cover;
        if (seen[n.path].guess && !n.guess) { seen[n.path].name = n.name; seen[n.path].guess = false; }
        return;
      }
      seen[n.path] = n;
      out.push(n);
    });
  });
  return out;
}

/* ------------------------------------------------------------------ */
/* Halaman seri + daftar bab                                          */
/* ------------------------------------------------------------------ */

function mapStatus(label) {
  var s = String(label || "").toLowerCase();
  if (s.indexOf("complete") >= 0 || s.indexOf("tamat") >= 0 || s.indexOf("finish") >= 0) return statusLib.NovelStatus.Completed;
  if (s.indexOf("ongoing") >= 0 || s.indexOf("berlangsung") >= 0) return statusLib.NovelStatus.Ongoing;
  if (s.indexOf("hiatus") >= 0) return statusLib.NovelStatus.OnHiatus;
  if (s.indexOf("cancel") >= 0 || s.indexOf("drop") >= 0) return statusLib.NovelStatus.Cancelled;
  return statusLib.NovelStatus.Unknown;
}

// Blok "Details:" berisi baris berlabel (Author, Artists, Genre, Alternative Name ...). Situs menyisipkan
// <br> di tengah nilai untuk membungkus baris ("Martial<br>Arts"), jadi dipecah berdasarkan label, bukan baris.
function parseDetails(entry) {
  var block = /Details\s*:?\s*(?:<\/u>)?\s*<\/h\d>\s*<p[^>]*>([\s\S]*?)<\/p>/i.exec(entry);
  var out = {};
  if (!block) return out;
  var text = decodeEntities(block[1].replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, ""));
  var label = /(Author|Artists?|Genres?|Alternative Names?|Status|Type|Tags?)\s*:\s*/gi;
  var marks = [];
  var m;
  while ((m = label.exec(text))) {
    marks.push({ key: m[1].toLowerCase().replace(/s$/, "").replace(/\s+/g, ""), at: m.index, from: m.index + m[0].length });
  }
  marks.forEach(function (mark, i) {
    var end = i + 1 < marks.length ? marks[i + 1].at : text.length;
    out[mark.key] = text.slice(mark.from, end).replace(/\s+/g, " ").trim();
  });
  return out;
}

function synopsisText(entry) {
  var m = /Synopsis\s*:?\s*(?:<\/u>)?\s*<\/h\d>([\s\S]*?)(?=<h\d\b|$)/i.exec(entry);
  if (!m) return "";
  return decodeEntities(m[1]
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<\/(?:p|div|li)>/gi, "\n\n")
    .replace(/<[^>]+>/g, ""))
    .replace(/[ \t]+\n/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// Bukan bab: halaman situs, kategori, seri lain, dan halaman ilustrasi sampul ("volume-1-cover").
var NOT_CHAPTER = /^(?:series|category|tag|author|notice|page|search|donations|contact-us|list-novels|latest-releases|privacy-policy|terms-of-services|disclaimer|comments|feed|wp-[a-z]+)$/i;

function parseChapterList(entry) {
  // Daftar bab dimulai setelah judul "Chapter:"; seri lain mungkin tanpa judul itu, jadi pakai seluruh isi.
  var head = /<h\d\b[^>]*>\s*(?:<u>)?\s*Chapters?\s*:?\s*(?:<\/u>)?\s*<\/h\d>/i.exec(entry);
  var region = head ? entry.slice(head.index) : entry;
  var list = [];
  var seen = {};
  var re = /<a\b((?:[^>"']|"[^"]*"|'[^']*')*)>([\s\S]*?)<\/a>/gi;
  var m;
  while ((m = re.exec(region))) {
    var href = attr(m[1], "href");
    if (!href || /[?#]/.test(href)) continue;
    if (/^[a-z][a-z0-9+.-]*:/i.test(href) && !HOST.test(href)) continue;
    var path = toPath(href);
    var parts = /^([^\/]+)\/([^\/]+)\/?$/.exec(path);
    if (!parts || NOT_CHAPTER.test(parts[1]) || /-cover$/i.test(parts[2])) continue;
    var name = plainText(m[2]);
    var key = parts[2].toLowerCase();
    if (!name || seen[key]) continue;
    seen[key] = true;
    list.push({ name: name, path: path, chapterNumber: list.length + 1 });
  }
  return list;
}

/* ------------------------------------------------------------------ */
/* Isi bab                                                            */
/* ------------------------------------------------------------------ */

// Hapus <div> (beserta isinya) yang diawali tanda `marker`, mis. widget Google Translate bawaan situs.
function removeDiv(html, marker) {
  var at = html.indexOf(marker);
  if (at < 0) return html;
  var open = html.lastIndexOf("<div", at);
  if (open < 0) return html;
  var inner = balancedDiv(html, open);
  if (inner === null) return html;
  var tagEnd = html.indexOf(">", open);
  return html.slice(0, open) + html.slice(tagEnd + 1 + inner.length).replace(/^<\/div>/i, "");
}

// Akhir isi cerita: blok promosi, ajakan rating, atau navigasi Prev / ToC / Next.
var END_MARKERS = [
  /<hr\b[^>]*>\s*<p\b[^>]*novel-paragraph/i,
  /<p\b[^>]*novel-paragraph/i,
  /<div\b[^>]*\bnavigate\b/i,
  /Please bookmark this series/i
];

function cutAtEnd(html) {
  var cut = html.length;
  END_MARKERS.forEach(function (re) {
    var m = re.exec(html);
    if (m && m.index < cut) cut = m.index;
  });
  return html.slice(0, cut);
}

function cleanInner(inner) {
  return inner
    .replace(/\s+(?:style|class|id|data-[\w-]+)\s*=\s*"[^"]*"/gi, "")
    .replace(/^[\s\u3000]+/, "")
    .trim();
}

function extractParagraphs(html) {
  var area = divByClass(html, "translate");
  if (area === null) area = divByClass(html, "entry-content");
  if (area === null) return null;

  area = area.replace(/<(script|style|template|noscript|ins|iframe)\b[\s\S]*?<\/\1>/gi, "");
  area = removeDiv(area, "google_translate_element");
  area = cutAtEnd(area);

  var out = [];
  var re = /<p\b[^>]*>([\s\S]*?)<\/p>|<figure\b[^>]*>[\s\S]*?<\/figure>/gi;
  var m;
  while ((m = re.exec(area))) {
    if (m[1] === undefined) {
      if (/<img\b/i.test(m[0])) out.push("<p>" + cleanInner(m[0].replace(/<\/?figure\b[^>]*>/gi, "")) + "</p>");
      continue;
    }
    var inner = cleanInner(m[1]);
    var plain = plainText(inner);
    if (!plain && !/<img\b/i.test(inner)) continue;
    if (plain.length < 80 && /^(?:edited|translated|proofread|proofreader|tl|editor)\s*by\b/i.test(plain)) continue;
    out.push("<p>" + inner + "</p>");
  }
  if (!out.length) {
    // Tanpa <p>: pecah berdasarkan <br> / baris kosong, tanpa judul (<h2>) dan garis (<hr>).
    var text = area.replace(/<h\d\b[\s\S]*?<\/h\d>/gi, "").replace(/<hr\b[^>]*>/gi, "\n\n").replace(/<\/?(?:div|section|article)\b[^>]*>/gi, "\n");
    text.split(/(?:<br\s*\/?>\s*){2,}|\n{2,}/i).forEach(function (part) {
      var t = cleanInner(part);
      if (plainText(t) && !/^(?:edited|translated)\s*by\b/i.test(plainText(t))) out.push("<p>" + t + "</p>");
    });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Terjemahan (Google Translate, tidak resmi)                         */
/* ------------------------------------------------------------------ */

var MAX = 4000;
var INLINE = /<\/?(?:em|i|b|strong|span|u|s|a|font|sup|sub)(?=[\s\/>])[^>]*>/gi;

function size(text) { return encodeURIComponent(text).length; }

var ENDPOINTS = [
  "https://translate.googleapis.com/translate_a/single",
  "https://translate.google.com/translate_a/single"
];

function translateRequest(text) {
  function attempt(n) {
    var url = ENDPOINTS[n % ENDPOINTS.length] + "?client=gtx&sl=auto&tl=" +
      TARGET_LANG + "&dt=t&q=" + encodeURIComponent(text);
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    }).then(function (data) {
      if (!data || !data[0]) throw new Error("respons terjemahan kosong");
      return data[0].map(function (part) { return (part && part[0]) || ""; }).join("");
    }).catch(function (error) {
      if (n >= 3) throw error;
      return new Promise(function (resolve) { setTimeout(resolve, 600 * (n + 1)); }).then(function () {
        return attempt(n + 1);
      });
    });
  }
  return attempt(0);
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

  var failed = 0;
  var lastError = null;
  function safeGroup(group) {
    return translateGroup(group).catch(function () {
      return inOrder(group, function (t) {
        return translateOne(t).catch(function (error) { failed++; lastError = error; return t; });
      });
    });
  }

  return inOrder(groups, safeGroup).then(function (results) {
    if (texts.length && failed >= texts.length) throw lastError || new Error("terjemahan gagal");
    var n = 0;
    results.forEach(function (lines) {
      lines.forEach(function (line) {
        var out = String(line || "").trim() || texts[n];
        tokens[spots[n++]] = escapeHtml(out);
      });
    });
    return tokens.join("");
  });
}


/* ------------------------------------------------------------------ */
/* Pencarian                                                          */
/* ------------------------------------------------------------------ */

// Halaman asli memuat blok kartu seri yang sama di mana-mana (juga di halaman hasil cari), jadi
// mengambil semua tautan /series/ dari halaman pencarian hanya mengembalikan daftar awal.
// Karena itu pencarian hanya membaca tempat hasil yang sebenarnya, dan tidak pernah daftar umum.

var seriesCategoryId;
var restWorked = false;

function restJson(path) {
  return request(SITE + path).then(function (text) {
    try { return JSON.parse(text); } catch (e) { throw new Error("respons REST bukan JSON"); }
  });
}

// Seri adalah artikel WordPress berkategori "series" (alamatnya /series/<slug>/).
function getSeriesCategoryId() {
  if (seriesCategoryId) return Promise.resolve(seriesCategoryId);
  return restJson("wp-json/wp/v2/categories?slug=series&_fields=id").then(function (data) {
    var id = data && data[0] && data[0].id;
    if (!id) throw new Error("kategori series tidak ditemukan");
    seriesCategoryId = id;
    return id;
  });
}

function searchViaRest(term, page) {
  return getSeriesCategoryId().then(function (id) {
    return restJson("wp-json/wp/v2/posts?categories=" + id + "&search=" + encodeURIComponent(term) +
      "&per_page=20&page=" + page + "&_embed=wp:featuredmedia&_fields=link,title,_embedded,_links");
  }).then(function (data) {
    if (!Array.isArray(data)) return [];
    var out = [];
    data.forEach(function (item) {
      var slug = item && item.link ? SERIES_HREF.exec(toAbsolute(item.link)) : null;
      var name = item && item.title && item.title.rendered ? plainText(item.title.rendered) : "";
      if (!slug || !name) return;
      var media = item._embedded && item._embedded["wp:featuredmedia"] && item._embedded["wp:featuredmedia"][0];
      var cover = media && media.source_url ? absUrl(media.source_url) : undefined;
      if (cover) coverCache[slug[1]] = cover;
      out.push({ name: name, path: "series/" + slug[1] + "/", cover: cover || coverCache[slug[1]] });
    });
    return out;
  });
}

function toAbsolute(link) {
  var u = String(link || "");
  return /^https?:\/\//i.test(u) ? u.replace(/^https?:\/\/(?:www\.)?tinytranslation\.xyz/i, "") : u;
}

// Hasil pencarian HTML situs (?s=): hanya isi kotak "search-results"; bab tunggal dibuang.
function searchViaHtml(term, page) {
  var url = SITE + "?s=" + encodeURIComponent(term).replace(/%20/g, "+") + (page > 1 ? "&paged=" + page : "");
  return request(url).then(function (html) {
    var box = divByClass(html, "search-results");
    return box === null ? [] : parseSeriesLinks(box).map(stripGuess);
  });
}

// Cadangan terakhir: saring katalog yang sudah dikenal (beranda + List Novels) berdasarkan judul.
function searchViaCatalog(plugin, term) {
  var q = term.toLowerCase();
  return plugin.popularNovels(1).then(function (list) {
    return list.filter(function (n) { return n.name.toLowerCase().indexOf(q) >= 0 || n.path.toLowerCase().indexOf(q.replace(/\s+/g, "-")) >= 0; });
  });
}


/* ------------------------------------------------------------------ */
/* Plugin                                                             */
/* ------------------------------------------------------------------ */

function TinyTranslationPlugin() {
  this.id = "tinytranslation";
  this.name = "Tiny Translation";
  this.version = "1.0.2";
  this.icon = "tinytranslation.png";
  this.site = SITE;

  this.pluginSettings = {
    rawText: {
      value: "",
      label: "Tampilkan teks asli (matikan terjemahan otomatis ke Bahasa Indonesia)",
      type: "Switch"
    }
  };
}

TinyTranslationPlugin.prototype.resolveUrl = function (path) {
  return this.site + String(path).replace(/^\/+/, "");
};

TinyTranslationPlugin.prototype.popularNovels = function (pageNo) {
  if (pageNo > 1) return Promise.resolve([]); // beranda dan List Novels tidak berhalaman
  var self = this;
  return request(this.site).then(function (home) {
    var fromHome = parseSeriesLinks(home);
    // List Novels tidak ikut dilampirkan saat plugin dibuat; dibaca sebisanya dan tidak boleh menggagalkan beranda.
    return request(self.site + "list-novels/").then(parseSeriesLinks, function () { return []; })
      .then(function (fromList) {
        var novels = mergeNovels([fromHome, fromList]).map(stripGuess);
        if (!novels.length) throw new Error("Daftar novel tidak ditemukan (struktur situs mungkin berubah).");
        return novels;
      });
  });
};

TinyTranslationPlugin.prototype.searchNovels = function (searchTerm, pageNo) {
  var term = String(searchTerm || "").trim();
  if (!term) return Promise.resolve([]);
  var page = Number(pageNo) || 1;
  var self = this;
  var lastError = null;
  var succeeded = false;

  function attempt(job) {
    return job().then(function (list) { succeeded = true; return list; }, function (error) { lastError = error; return []; });
  }

  // 1) REST WordPress (artikel kategori "series"). Bila REST menjawab (walau kosong), hasilnya otoritatif untuk halaman > 1.
  // 2) Bila REST gagal: hasil pencarian HTML situs. 3) Halaman 1 tanpa hasil: saring katalog yang dikenal.
  var restAnswered = false;
  return searchViaRest(term, page).then(function (list) {
    restAnswered = true;
    restWorked = true;
    succeeded = true;
    return list;
  }, function (error) {
    // Halaman di luar jumlah hasil dijawab WordPress dengan HTTP 400: itu akhir daftar, bukan galat.
    if (page > 1 && restWorked) { restAnswered = true; return []; }
    lastError = error;
    return [];
  }).then(function (found) {
    if (found.length || restAnswered) return found;
    return attempt(function () { return searchViaHtml(term, page); });
  }).then(function (found) {
    if (found.length || page > 1) return found;
    return attempt(function () { return searchViaCatalog(self, term); });
  }).then(function (found) {
    // Semua jalur gagal (bukan sekadar tanpa hasil): tampilkan galatnya, jangan diam-diam kosong.
    if (!found.length && page === 1 && !succeeded && lastError) throw lastError;
    return found;
  });
};

TinyTranslationPlugin.prototype.parseNovel = function (novelPath) {
  return request(this.resolveUrl(novelPath)).then(function (html) {
    var h1 = /<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
    var entry = divByClass(html, "entry-content");
    if (!h1 || entry === null) throw new Error("Data novel tidak ditemukan (struktur situs mungkin berubah).");

    var details = parseDetails(entry);
    var cover = /<img\b[^>]*>/i.exec(entry);
    var og = /<meta\b[^>]*property="og:image"[^>]*content="([^"]*)"/i.exec(html);
    var slug = String(novelPath).replace(/^\/*series\//, "").replace(/\/.*$/, "");

    var tags = (details.genre || "").split(/\s*,\s*/).filter(function (g) { return g; });
    var extra = (details.tag || "").split(/\s*,\s*/).filter(function (g) { return g && tags.indexOf(g) < 0; });

    var novel = {
      path: novelPath,
      name: plainText(h1[1]),
      cover: bestImage(cover && cover[0]) || (og ? absUrl(og[1]) : undefined) || coverCache[slug],
      author: details.author || undefined,
      artist: details.artist || undefined,
      summary: synopsisText(entry) || undefined,
      genres: tags.concat(extra).join(", "),
      status: mapStatus(details.status),
      chapters: parseChapterList(entry)
    };
    if (!novel.chapters.length) throw new Error("Daftar bab tidak ditemukan (struktur situs mungkin berubah).");
    return novel;
  });
};

TinyTranslationPlugin.prototype.parseChapter = function (chapterPath) {
  return request(this.resolveUrl(chapterPath)).then(function (html) {
    var paragraphs = extractParagraphs(html);
    if (!paragraphs) throw new Error("Isi bab tidak ditemukan (struktur situs mungkin berubah).");
    if (!paragraphs.length) throw new Error("Bab ini belum memiliki konten teks.");

    var content = paragraphs.join("\n");
    var raw = storageLib.storage.get("rawText");
    if (raw === true || raw === "true") return content;

    return translateHtml(content).catch(function (error) {
      return "<p><em>Terjemahan gagal (" + escapeHtml(String(error && error.message)) + "), menampilkan teks asli.</em></p>" + content;
    });
  });
};

exports.default = new TinyTranslationPlugin();
