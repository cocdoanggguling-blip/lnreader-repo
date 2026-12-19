/*
 * Dumah's Translations (dumahstranslations.wordpress.com) - plugin LNReader
 * Dibuat berdasarkan HTML halaman daftar "Novels", halaman novel (indeks), dan halaman bab situs
 * (WordPress.com, tema blok). ES5 murni (tanpa async/class). Tanpa fitur terjemahan: teks ditampilkan apa adanya.
 *
 * Struktur situs yang dipakai:
 *  - Tidak ada arsip novel dinamis. Semua novel dikurasi manual di satu halaman "Novels"
 *    (/2023/08/09/novels/): tautan judul + gambar sampul (sebagian di grid dengan figcaption, mis. "Harem Series").
 *    Plugin mengumpulkan semua tautan pos di halaman itu, lalu menggabungkan judul dan sampulnya per tautan.
 *  - Halaman novel = satu pos berisi "Japanese Title", "Translation Status", sinopsis, dan "Table of Contents"
 *    (daftar tautan ke pos bab). Tag pos (rel="tag") dipakai sebagai genre / status.
 *  - Bab = satu pos; isinya ada di blok post-content (<p class="wp-block-paragraph">). Baris navigasi
 *    "Index | next>" di akhir bab dan blok share / like Jetpack dibuang. Tanggal bab diambil dari URL
 *    (/YYYY/MM/DD/slug/). Pos yang dilindungi kata sandi tidak ditembus.
 *  - Path novel / bab disimpan relatif terhadap situs: "YYYY/MM/DD/slug/" (atau "?p=ID" untuk tautan pendek).
 *  - Pencarian: judul disaring dari daftar "Novels"; hasil pencarian situs (?s=) ikut ditambahkan bila itu novel.
 */
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

var fetchLib = require("@libs/fetch");
var statusLib = require("@libs/novelStatus");
var filterLib = require("@libs/filterInputs");

var SITE = "https://dumahstranslations.wordpress.com/";
var INDEX_PATH = "2023/08/09/novels/";
var INDEX_TTL = 5 * 60 * 1000; // daftar novel disimpan sementara supaya tidak diunduh berulang
var TAG_PAGE_CAP = 15;         // batas halaman arsip tag yang ditelusuri

/* ------------------------------------------------------------------ */
/* Util umum                                                          */
/* ------------------------------------------------------------------ */

var ENTITY_NAMES = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0",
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

function plainText(html) {
  return decodeEntities(String(html).replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}

function request(url) {
  return fetchLib.fetchApi(url).then(function (res) {
    if (!res.ok) {
      var err = new Error(res.status === 404
        ? "Halaman tidak ditemukan di Dumah's Translations (HTTP 404). Mungkin sudah dihapus atau dipindahkan."
        : "Dumah's Translations menolak permintaan (HTTP " + res.status + "). Coba lagi nanti.");
      err.response = res;
      throw err;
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

// Isi blok post-content (isi pos), tanpa blok share / like / related Jetpack di bawahnya.
function entryContent(html) {
  var m = /<div\b[^>]*\bclass\s*=\s*"[^"]*\bwp-block-post-content\b[^"]*"[^>]*>/i.exec(html);
  if (!m) return null;
  var inner = balancedDiv(html, m.index);
  if (inner === null) return null;
  var cut = /<div\b[^>]*(?:\bid\s*=\s*"jp-(?:post-flair|relatedposts)"|\bclass\s*=\s*"[^"]*\bsharedaddy\b)/i.exec(inner);
  return cut ? inner.slice(0, cut.index) : inner;
}

// Bagian <main> halaman (tanpa header / footer / menu).
function mainArea(html) {
  var s = html.search(/<main\b/i);
  if (s < 0) return html;
  var e = html.indexOf("</main>", s);
  return html.slice(s, e < 0 ? html.length : e);
}

var ANCHOR = /<a\b((?:[^>"']|"[^"]*"|'[^']*')*)>([\s\S]*?)<\/a>/gi;

/* ------------------------------------------------------------------ */
/* Path pos                                                           */
/* ------------------------------------------------------------------ */

var HOST = "(?:https?:\\/\\/dumahstranslations\\.wordpress\\.com)?";
var DATED = new RegExp("^" + HOST + "\\/?(\\d{4}\\/\\d{2}\\/\\d{2}\\/[^\\/?#]+)\\/?(?:[?#].*)?$", "i");
var SHORT = new RegExp("^" + HOST + "\\/?\\?p=(\\d+)(?:[&#].*)?$", "i");

// "https://.../2023/10/07/slug/" -> "2023/10/07/slug/"; tautan pendek "?p=941" -> "?p=941"; selain itu null.
function postPath(href) {
  var url = decodeEntities(String(href || "")).trim();
  var m = DATED.exec(url);
  if (m) return m[1] + "/";
  m = SHORT.exec(url);
  return m ? "?p=" + m[1] : null;
}

function pathDate(path) {
  var m = /^(\d{4})\/(\d{2})\/(\d{2})\//.exec(String(path));
  return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : undefined;
}

function slugTitle(path) {
  var slug = String(path).replace(/^\d{4}\/\d{2}\/\d{2}\//, "").replace(/\/.*$/, "").replace(/-/g, " ").trim();
  return slug ? slug.charAt(0).toUpperCase() + slug.slice(1) : String(path);
}

/* ------------------------------------------------------------------ */
/* Gambar                                                             */
/* ------------------------------------------------------------------ */

function bestImage(tag) {
  if (!tag) return undefined;
  var src = /\bsrc\s*=\s*"([^"]+)"/i.exec(tag);
  var url = src ? decodeEntities(src[1]) : "";
  if (!url || /^data:/i.test(url)) {
    var alt = /\b(?:data-lazy-src|data-src|data-orig-file)\s*=\s*"([^"]+)"/i.exec(tag);
    url = alt ? decodeEntities(alt[1]) : "";
  }
  if (!url) return undefined;
  if (url.indexOf("//") === 0) url = "https:" + url;
  return url;
}

// Sampul ukuran sedang (parameter ?w= dipakai WordPress untuk mengubah ukuran).
function coverUrl(tag) {
  var url = bestImage(tag);
  if (!url) return undefined;
  return url.replace(/^(https?:\/\/[^?#]*\/wp-content\/uploads\/[^?#]*)\?.*$/i, "$1?w=500");
}

/* ------------------------------------------------------------------ */
/* Daftar novel (halaman "Novels")                                    */
/* ------------------------------------------------------------------ */

function parseIndex(html) {
  var area = entryContent(html);
  if (area === null) return [];
  var map = {};
  var list = [];
  var re = new RegExp(ANCHOR.source, "gi");
  var m;
  while ((m = re.exec(area))) {
    var href = /\bhref\s*=\s*"([^"]*)"/i.exec(m[1]);
    var path = href ? postPath(href[1]) : null;
    if (!path || path === INDEX_PATH) continue;
    var entry = map[path];
    if (!entry) {
      entry = map[path] = { name: "", path: path, cover: undefined };
      list.push(entry);
    }
    var img = /<img\b[^>]*>/i.exec(m[2]);
    if (img) {
      if (!entry.cover) entry.cover = coverUrl(img[0]);
    } else {
      var text = plainText(m[2]);
      if (text && !entry.name) entry.name = text;
    }
  }
  list.forEach(function (n) { if (!n.name) n.name = slugTitle(n.path); });
  return list;
}

var indexCache = null;

function loadIndex() {
  var now = Date.now();
  if (indexCache && now - indexCache.time < INDEX_TTL) return Promise.resolve(indexCache.list);
  return request(SITE + INDEX_PATH).then(function (html) {
    var list = parseIndex(html);
    if (!list.length) throw new Error("Daftar novel tidak ditemukan (struktur situs mungkin berubah).");
    indexCache = { time: now, list: list };
    return list;
  });
}

function toNovels(list) {
  return list.map(function (n) { return { name: n.name, path: n.path, cover: n.cover }; });
}

function sortList(list, sort) {
  var copy = list.slice();
  if (sort === "title") {
    copy.sort(function (a, b) { return a.name.toLowerCase() < b.name.toLowerCase() ? -1 : a.name.toLowerCase() > b.name.toLowerCase() ? 1 : 0; });
  } else if (sort === "newest" || sort === "oldest") {
    var dir = sort === "newest" ? -1 : 1;
    copy.sort(function (a, b) {
      var da = pathDate(a.path), db = pathDate(b.path);
      da = da === undefined ? 0 : da;
      db = db === undefined ? 0 : db;
      return (da - db) * dir;
    });
  }
  return copy;
}

// Kumpulkan path novel yang muncul di arsip tag (/tag/<slug>/page/N/), berhenti saat halaman habis.
function tagPaths(slug) {
  var set = {};
  function step(page) {
    if (page > TAG_PAGE_CAP) return Promise.resolve(set);
    var url = SITE + "tag/" + encodeURIComponent(slug) + "/" + (page > 1 ? "page/" + page + "/" : "");
    return request(url).then(function (html) {
      var fresh = 0;
      var re = new RegExp(ANCHOR.source, "gi");
      var area = mainArea(html);
      var m;
      while ((m = re.exec(area))) {
        var href = /\bhref\s*=\s*"([^"]*)"/i.exec(m[1]);
        var path = href ? postPath(href[1]) : null;
        if (path && path !== INDEX_PATH && !set[path]) { set[path] = true; fresh++; }
      }
      return fresh ? step(page + 1) : set;
    }).catch(function (error) {
      if (page === 1) throw error;
      return set; // halaman setelah yang terakhir -> 404, berarti selesai
    });
  }
  return step(1);
}

var TAGS = [
  ["Semua", ""], ["Complete", "complete"], ["Ongoing", "ongoing"], ["Caught up to raws", "caught-up-to-raws"],
  ["Dropped", "dropped"], ["Chastity reversal", "chastity_reversal"], ["Genderbender", "genderbender"],
  ["Netorare", "netorare"], ["Netorase", "netorase"], ["Netori", "netori"], ["No NTR", "no_ntr"], ["Yuri", "yuri"]
];

var SORTS = [
  ["Urutan situs", ""], ["Judul A-Z", "title"], ["Terbaru (tanggal pos novel)", "newest"], ["Terlama (tanggal pos novel)", "oldest"]
];

/* ------------------------------------------------------------------ */
/* Halaman novel + daftar bab                                         */
/* ------------------------------------------------------------------ */

function mapStatus(label) {
  var s = String(label || "").toLowerCase();
  if (/complet|tamat/.test(s)) return statusLib.NovelStatus.Completed;
  if (/hiatus/.test(s)) return statusLib.NovelStatus.OnHiatus;
  if (/drop|cancel|discontinu/.test(s)) return statusLib.NovelStatus.Cancelled;
  if (/ongoing|berlangsung|caught up|in progress/.test(s)) return statusLib.NovelStatus.Ongoing;
  return statusLib.NovelStatus.Unknown;
}

var STATUS_TAGS = /^(?:complete|completed|ongoing|dropped|hiatus|caught up to raws)$/i;

function postTags(html) {
  var tags = [];
  var re = /<a\b[^>]*\brel\s*=\s*"tag"[^>]*>([\s\S]*?)<\/a>/gi;
  var m;
  while ((m = re.exec(html))) {
    var name = plainText(m[1]).replace(/_/g, " ");
    if (name && tags.indexOf(name) < 0) tags.push(name);
  }
  return tags;
}

function postTitle(html) {
  var h = /<h[1-6]\b[^>]*\bwp-block-post-title\b[^>]*>([\s\S]*?)<\/h[1-6]>/i.exec(html);
  if (h && plainText(h[1])) return plainText(h[1]);
  var og = /<meta\b[^>]*property="og:title"[^>]*content="([^"]*)"/i.exec(html);
  if (og && og[1]) return decodeEntities(og[1]).trim();
  var t = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  return t ? plainText(t[1]).replace(/\s+[\u2013\u2014-]\s+Dumah.s Translations\s*$/i, "") : "";
}

// Paragraf pengantar (Japanese Title + sinopsis); baris status & judul daftar isi tidak ikut.
function introText(intro) {
  var out = [];
  var re = /<p\b[^>]*>([\s\S]*?)<\/p>/gi;
  var m;
  while ((m = re.exec(intro))) {
    var text = decodeEntities(m[1].replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, ""))
      .replace(/[ \t\u00a0]+/g, " ").replace(/ ?\n ?/g, "\n").trim();
    if (!text || /^(?:Translation Status|Table of Contents)\b/i.test(text)) continue;
    out.push(text);
  }
  return out.join("\n\n");
}

function parseChapterList(src, selfPath) {
  var list = [];
  var seen = {};
  var re = new RegExp(ANCHOR.source, "gi");
  var m;
  while ((m = re.exec(src))) {
    var href = /\bhref\s*=\s*"([^"]*)"/i.exec(m[1]);
    var path = href ? postPath(href[1]) : null;
    if (!path || path === INDEX_PATH || path === selfPath || seen[path] || /<img\b/i.test(m[2])) continue;
    var name = plainText(m[2]);
    if (!name) continue;
    seen[path] = true;
    var num = /^(?:chapter|ch\.?|episode|ep\.?|#)?\s*(\d+(?:\.\d+)?)(?!\d)/i.exec(name);
    var date = pathDate(path);
    list.push({
      name: name,
      path: path,
      releaseTime: date === undefined ? undefined : new Date(date).toISOString(),
      chapterNumber: num ? parseFloat(num[1]) : undefined
    });
  }
  // Bila daftar ditulis dari yang terbaru, balik supaya bab pertama di atas.
  var first = list.length ? list[0].chapterNumber : undefined;
  var last = list.length ? list[list.length - 1].chapterNumber : undefined;
  if (first !== undefined && last !== undefined && first > last) list.reverse();
  return list;
}

/* ------------------------------------------------------------------ */
/* Isi bab                                                            */
/* ------------------------------------------------------------------ */

// Baris navigasi di akhir bab, mis. "Index | next>" atau "<previous | Index | next>".
function isNavParagraph(inner) {
  if (!/<a\b/i.test(inner)) return false;
  var text = plainText(inner);
  if (text.length > 60) return false;
  return text
    .replace(/\b(?:previous|prev|index|next|toc|table of contents|home)\b/gi, "")
    .replace(/[\s|<>\u2039\u203a\u00ab\u00bb\-\u2013\u2014\/\\]/g, "") === "";
}

var KEEP = {
  p: 1, br: 1, hr: 1, em: 1, i: 1, strong: 1, b: 1, u: 1, s: 1, del: 1, strike: 1, sup: 1, sub: 1,
  blockquote: 1, h1: 1, h2: 1, h3: 1, h4: 1, h5: 1, h6: 1, ul: 1, ol: 1, li: 1, pre: 1,
  table: 1, thead: 1, tbody: 1, tr: 1, td: 1, th: 1
};

// Buang atribut (class / style / data-*), bungkus yang tidak dikenal (div, span, a, figure), pertahankan rata tengah.
function tidyContent(area) {
  var text = area
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|style|template|noscript|iframe|form|button|svg)\b[\s\S]*?<\/\1>/gi, "");
  text = text.replace(/<(\/?)([a-z][a-z0-9]*)\b((?:[^>"']|"[^"]*"|'[^']*')*)>/gi, function (all, slash, name, attrs) {
    var tag = name.toLowerCase();
    if (tag === "img") {
      if (slash) return "";
      var src = bestImage(all);
      return src ? '<img src="' + src.replace(/"/g, "&quot;") + '">' : "";
    }
    if (!KEEP[tag]) return "";
    if (slash) return tag === "br" || tag === "hr" ? "" : "</" + tag + ">";
    if (tag === "br" || tag === "hr") return "<" + tag + ">";
    var cls = /\bclass\s*=\s*"([^"]*)"/i.exec(attrs);
    var align = cls ? /\bhas-text-align-(center|right)\b/.exec(cls[1]) : null;
    return align ? "<" + tag + ' style="text-align:' + align[1] + '">' : "<" + tag + ">";
  });
  return text
    .replace(/<p\b[^>]*>(?:\s|&nbsp;|\u00a0|<br>)*<\/p>/gi, "")
    .replace(/^(?:\s*<hr>)+/i, "")
    .replace(/(?:<hr>\s*)+$/i, "")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
}

function chapterHtml(html) {
  var area = entryContent(html);
  if (area === null) return null;
  area = area.replace(/<p\b[^>]*>([\s\S]*?)<\/p>/gi, function (all, inner) {
    return isNavParagraph(inner) ? "" : all;
  });
  return tidyContent(area);
}

var PASSWORD = /\bpost-password-form\b|This content is password protected/i;

/* ------------------------------------------------------------------ */
/* Plugin                                                             */
/* ------------------------------------------------------------------ */

function DumahPlugin() {
  this.id = "dumahstranslations";
  this.name = "Dumah's Translations";
  this.version = "1.0.0";
  this.icon = "dumahstranslations.png";
  this.site = SITE;

  this.filters = {
    tag: {
      type: filterLib.FilterTypes.Picker,
      label: "Tag",
      value: "",
      options: TAGS.map(function (t) { return { label: t[0], value: t[1] }; })
    },
    sort: {
      type: filterLib.FilterTypes.Picker,
      label: "Urutan",
      value: "",
      options: SORTS.map(function (s) { return { label: s[0], value: s[1] }; })
    }
  };
}

DumahPlugin.prototype.resolveUrl = function (path) {
  return this.site + String(path).replace(/^\/+/, "");
};

DumahPlugin.prototype.popularNovels = function (pageNo, options) {
  // Semua novel ada di satu halaman, jadi tidak ada halaman berikutnya.
  if (pageNo > 1) return Promise.resolve([]);
  var opts = options || {};
  var f = opts.filters || {};
  var tag = f.tag && f.tag.value ? String(f.tag.value) : "";
  var sort = f.sort && f.sort.value ? String(f.sort.value) : (opts.showLatestNovels ? "newest" : "");

  return loadIndex().then(function (list) {
    if (!tag) return toNovels(sortList(list, sort));
    return tagPaths(tag).then(function (set) {
      return toNovels(sortList(list.filter(function (n) { return set[n.path]; }), sort));
    });
  });
};

DumahPlugin.prototype.searchNovels = function (searchTerm, pageNo) {
  var term = String(searchTerm || "").trim();
  if (!term || pageNo > 1) return Promise.resolve([]);
  var words = term.toLowerCase().split(/\s+/);

  return loadIndex().then(function (list) {
    var found = list.filter(function (n) {
      var name = n.name.toLowerCase();
      return words.every(function (w) { return name.indexOf(w) >= 0; });
    });
    var byPath = {};
    list.forEach(function (n) { byPath[n.path] = n; });
    var have = {};
    found.forEach(function (n) { have[n.path] = true; });

    // Tambahan: hasil pencarian situs (isi sinopsis dll.) yang ternyata novel di daftar.
    return request(SITE + "?s=" + encodeURIComponent(term)).then(function (html) {
      var re = new RegExp(ANCHOR.source, "gi");
      var area = mainArea(html);
      var m;
      while ((m = re.exec(area))) {
        var href = /\bhref\s*=\s*"([^"]*)"/i.exec(m[1]);
        var path = href ? postPath(href[1]) : null;
        if (path && byPath[path] && !have[path]) { have[path] = true; found.push(byPath[path]); }
      }
      return found;
    }).catch(function () { return found; }).then(toNovels);
  });
};

DumahPlugin.prototype.parseNovel = function (novelPath) {
  var self = this;
  return Promise.all([
    request(this.resolveUrl(novelPath)),
    loadIndex().catch(function () { return []; })
  ]).then(function (r) {
    var html = r[0];
    if (PASSWORD.test(html)) throw new Error("Halaman novel ini dilindungi kata sandi. Plugin tidak membukanya.");
    var area = entryContent(html);
    if (area === null) throw new Error("Isi halaman novel tidak ditemukan (struktur situs mungkin berubah).");

    var inIndex = null;
    r[1].forEach(function (n) { if (n.path === novelPath) inIndex = n; });

    var tocAt = area.search(/Table of Contents/i);
    var listAt = area.search(/<(?:ul|ol)\b/i);
    var split = tocAt >= 0 ? tocAt : (listAt >= 0 ? listAt : area.length);
    var intro = area.slice(0, split);
    var chapterSrc = split < area.length ? area.slice(split) : area;

    var statusText = /Translation Status\s*:\s*(?:<[^>]+>\s*)*([^<]+)/i.exec(intro);
    var tags = postTags(html);
    var genres = tags.filter(function (t) { return !STATUS_TAGS.test(t); });
    var status = mapStatus(statusText ? statusText[1] : "");
    if (status === statusLib.NovelStatus.Unknown) status = mapStatus(tags.join(" "));

    var introImg = /<img\b[^>]*>/i.exec(intro);
    var og = /<meta\b[^>]*property="og:image"[^>]*content="([^"]*)"/i.exec(html);
    var cover = (inIndex && inIndex.cover) || (introImg ? coverUrl(introImg[0]) : undefined) ||
      (og ? decodeEntities(og[1]) : undefined);

    return {
      path: novelPath,
      name: postTitle(html) || (inIndex ? inIndex.name : slugTitle(novelPath)),
      cover: cover,
      summary: introText(intro) || undefined,
      genres: genres.join(", "),
      status: status,
      chapters: parseChapterList(chapterSrc, novelPath)
    };
  });
};

DumahPlugin.prototype.parseChapter = function (chapterPath) {
  return request(this.resolveUrl(chapterPath)).then(function (html) {
    if (PASSWORD.test(html)) throw new Error("Bab ini dilindungi kata sandi. Plugin tidak membukanya.");
    var content = chapterHtml(html);
    if (content === null) throw new Error("Isi bab tidak ditemukan (struktur situs mungkin berubah).");
    if (!plainText(content) && !/<img\b/i.test(content)) throw new Error("Bab ini belum memiliki konten teks.");
    return content;
  });
};

exports.default = new DumahPlugin();
