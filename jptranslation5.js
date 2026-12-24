/*
 * JP Translations for Fun (jptranslation5.wordpress.com) - plugin LNReader
 * ES5 murni. Teks ditampilkan apa adanya (tanpa terjemahan).
 *  - Daftar novel = beranda "Projects": <figure> sampul diikuti <h2><a> judul (+ "(Dropped)").
 *  - Halaman novel = satu page berisi sinopsis, heading "Volume N", dan tautan bab.
 *  - Bab ada di situs ini (/YYYY/MM/DD/slug/) atau di Blogspot penerjemah (volume lanjutan).
 */
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

var fetchLib = require("@libs/fetch");
var statusLib = require("@libs/novelStatus");

var SITE = "https://jptranslation5.wordpress.com/";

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
        ? "Halaman tidak ditemukan di situs (HTTP 404). Mungkin sudah dihapus atau dipindahkan."
        : "situs menolak permintaan (HTTP " + res.status + "). Coba lagi nanti.");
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

var ANCHOR = /<a\b((?:[^>"']|"[^"]*"|'[^']*')*)>([\s\S]*?)<\/a>/gi;

// Isi pos WordPress (.entry-content) atau Blogger (.post-body), tanpa blok share / like.
function entryContent(html) {
  var m = /<div\b[^>]*\bclass\s*=\s*["'][^"']*\b(?:entry-content|post-body)\b[^"']*["'][^>]*>/i.exec(html);
  if (!m) return null;
  var inner = balancedDiv(html, m.index);
  if (inner === null) return null;
  var cut = /<div\b[^>]*(?:\bid\s*=\s*["']jp-(?:post-flair|relatedposts)["']|\bclass\s*=\s*["'][^"']*\b(?:sharedaddy|wordads-ad-wrapper)\b[^"']*["'][^>]*>(?![\s\S]*<p\b))/i.exec(inner);
  return (cut ? inner.slice(0, cut.index) : inner)
    .replace(/<div\b[^>]*wordads-ad-title[^>]*>[\s\S]*?<\/div>/gi, "");
}

function hrefOf(attrs) {
  var m = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(attrs);
  return m ? decodeEntities(m[1] !== undefined ? m[1] : m[2]).trim() : "";
}

// Bab di situs ini -> "YYYY/MM/DD/slug/"; bab Blogspot -> URL penuh; selain itu null.
function chapterPath(href) {
  var m = /^(?:https?:\/\/jptranslation5\.wordpress\.com)?\/?(\d{4}\/\d{2}\/\d{2}\/[^\/?#]+)\/?(?:[?#].*)?$/i.exec(href);
  if (m) return m[1] + "/";
  m = /^https?:\/\/([a-z0-9-]+\.blogspot\.com\/\d{4}\/\d{2}\/[^?#]+\.html)/i.exec(href);
  return m ? "https://" + m[1] : null;
}

function novelPathOf(href) {
  var m = /^https?:\/\/jptranslation5\.wordpress\.com\/([a-z0-9%_-]+)\/?$/i.exec(href);
  if (!m || /^(?:about|new-releases|projects|author|category|tag)$/i.test(m[1])) return null;
  return m[1] + "/";
}

function parseIndex(html) {
  var area = entryContent(html);
  if (area === null) return [];
  var list = [];
  var seen = {};
  var cover;
  var re = /(<img\b[^>]*>)|<h2\b[^>]*>([\s\S]*?)<\/h2>/gi;
  var m;
  while ((m = re.exec(area))) {
    if (m[1]) { cover = coverUrl(m[1]); continue; }
    var a = new RegExp(ANCHOR.source, "i").exec(m[2]);
    var path = a ? novelPathOf(hrefOf(a[1])) : null;
    if (path && !seen[path]) {
      seen[path] = true;
      var full = plainText(m[2]);
      list.push({
        name: plainText(a[2]) || path,
        path: path,
        cover: cover,
        dropped: /\(Dropped\)/i.test(full)
      });
    }
    cover = undefined;
  }
  return list;
}

function loadIndex() {
  return request(SITE).then(function (html) {
    var list = parseIndex(html);
    if (!list.length) throw new Error("Daftar novel tidak ditemukan (struktur situs mungkin berubah).");
    return list;
  });
}

function toNovels(list) {
  return list.map(function (n) { return { name: n.name, path: n.path, cover: n.cover }; });
}

function parseChapterList(area) {
  var list = [];
  var seen = {};
  var volume = 0;
  var inVolume = {};
  var re = /<(h[1-6]|p)\b[^>]*>\s*(?:<[^>]+>\s*)*Volume\s+(\d+)\s*(?:<[^>]+>\s*)*<\/\1>|<a\b((?:[^>"']|"[^"]*"|'[^']*')*)>([\s\S]*?)<\/a>/gi;
  var m;
  while ((m = re.exec(area))) {
    if (m[2]) { volume = Number(m[2]); inVolume = {}; continue; }
    var path = chapterPath(hrefOf(m[3]));
    var name = plainText(m[4]);
    if (!path || !name || seen[path]) continue;
    var key = name.toLowerCase();
    // Volume tanpa heading: "Illustrations" / "Prologue" muncul lagi berarti volume berikutnya.
    if (volume && inVolume[key] && /^(?:illustrations?|prologue)$/.test(key)) { volume++; inVolume = {}; }
    inVolume[key] = true;
    seen[path] = true;
    var date = /^(\d{4})\/(\d{2})\/(\d{2})\//.exec(path);
    list.push({
      name: volume ? "Vol " + volume + " - " + name : name,
      path: path,
      releaseTime: date ? new Date(Date.UTC(+date[1], date[2] - 1, +date[3])).toISOString() : undefined,
      chapterNumber: list.length + 1
    });
  }
  return list;
}

function summaryOf(area) {
  var out = [];
  var re = /<(p|h[1-6])\b[^>]*>([\s\S]*?)<\/\1>/gi;
  var m;
  while ((m = re.exec(area))) {
    if (/^\s*Volume\s+\d+/i.test(plainText(m[2]))) break;
    if (/<a\b/i.test(m[2])) continue;
    var text = decodeEntities(m[2].replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, ""))
      .replace(/[ \t\u00a0]+/g, " ").trim().replace(/^Synopsis\s*:\s*/i, "");
    if (text && !/^Translator\b/i.test(text)) out.push(text);
  }
  return out.join("\n\n");
}

// Paragraf navigasi: hanya berisi tautan "Previous | ToC | Next" dsb.
function isNavParagraph(inner) {
  if (!/<a\b/i.test(inner)) return false;
  return plainText(inner)
    .replace(/\b(?:previous|prev|next|chapter|prologue|epilogue|index|toc|table of contents|home)\b/gi, "")
    .replace(/[\s\d|<>\[\]\u2039\u203a\u00ab\u00bb\u2190\u2192\-\u2013\u2014\/\\]/g, "") === "";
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

function PluginImpl() {
  this.id = "jptranslation5";
  this.name = "JP Translations for Fun";
  this.version = "1.0.0";
  this.icon = "jptranslation5.png";
  this.site = SITE;
}

PluginImpl.prototype.resolveUrl = function (path) {
  return /^https?:\/\//i.test(path) ? path : SITE + String(path).replace(/^\/+/, "");
};

PluginImpl.prototype.popularNovels = function (pageNo) {
  if (pageNo > 1) return Promise.resolve([]);
  return loadIndex().then(toNovels);
};

PluginImpl.prototype.searchNovels = function (searchTerm, pageNo) {
  var words = String(searchTerm || "").toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length || pageNo > 1) return Promise.resolve([]);
  return loadIndex().then(function (list) {
    return toNovels(list.filter(function (n) {
      var name = n.name.toLowerCase();
      return words.every(function (w) { return name.indexOf(w) >= 0; });
    }));
  });
};

PluginImpl.prototype.parseNovel = function (novelPath) {
  return Promise.all([
    request(this.resolveUrl(novelPath)),
    loadIndex().catch(function () { return []; })
  ]).then(function (r) {
    var area = entryContent(r[0]);
    if (area === null) throw new Error("Isi halaman novel tidak ditemukan (struktur situs mungkin berubah).");
    var info = r[1].filter(function (n) { return n.path === novelPath; })[0];
    var h1 = /<h1\b[^>]*\bentry-title\b[^>]*>([\s\S]*?)<\/h1>/i.exec(r[0]);
    var img = /<img\b[^>]*>/i.exec(area);
    return {
      path: novelPath,
      name: info ? info.name : h1 ? plainText(h1[1]) : novelPath,
      cover: (info && info.cover) || (img ? coverUrl(img[0]) : undefined),
      summary: summaryOf(area) || undefined,
      status: info && info.dropped ? statusLib.NovelStatus.Cancelled : statusLib.NovelStatus.Unknown,
      chapters: parseChapterList(area)
    };
  });
};

PluginImpl.prototype.parseChapter = function (path) {
  return request(this.resolveUrl(path)).then(function (html) {
    var area = entryContent(html);
    if (area === null) throw new Error("Isi bab tidak ditemukan (struktur situs mungkin berubah).");
    // Blogger memakai <div>/<br> untuk paragraf: ubah div jadi baris baru sebelum dibersihkan.
    area = area.replace(/<\/div>/gi, "<br>").replace(/<p\b[^>]*>([\s\S]*?)<\/p>/gi, function (all, inner) {
      return isNavParagraph(inner) ? "" : all;
    });
    var content = tidyContent(area).replace(/(?:<br>\s*){3,}/g, "<br><br>");
    if (!plainText(content) && !/<img\b/i.test(content)) throw new Error("Bab ini belum memiliki konten teks.");
    return content;
  });
};

exports.default = new PluginImpl();
