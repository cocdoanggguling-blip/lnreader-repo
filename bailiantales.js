/*
 * BaiLianTales (bailiantales.com) - plugin LNReader
 * Dibuat berdasarkan HTML halaman beranda / novel / bab bailiantales.com (tema WordPress "jormuntl").
 * ES5 murni (tanpa async/class) supaya aman dijalankan di runtime plugin LNReader.
 *
 * Catatan perilaku:
 *  - Bab berbayar / berjadwal (baris daftar bab dengan ikon gembok, "Free on ...") TIDAK ditembus.
 *    Secara bawaan bab itu disembunyikan dari daftar; aktifkan "Tampilkan bab terkunci" untuk melihatnya.
 *    Begitu situs membukanya gratis, bab muncul sendiri setelah daftar novel diperbarui.
 *  - Teks watermark yang disembunyikan situs (span display:none / opacity 0 / font-size 0) dibuang,
 *    sama seperti yang tidak terlihat oleh pembaca di browser.
 *  - Teks bab dari situs berbahasa Inggris. Secara bawaan diterjemahkan ke Bahasa Indonesia
 *    lewat Google Translate (endpoint tidak resmi). Aktifkan saklar "Tampilkan teks asli"
 *    di pengaturan plugin untuk mematikannya.
 */
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

var fetchLib = require("@libs/fetch");
var statusLib = require("@libs/novelStatus");
var filterLib = require("@libs/filterInputs");
var storageLib = require("@libs/storage");

var SITE = "https://bailiantales.com/";
var TARGET_LANG = "id";

/* ------------------------------------------------------------------ */
/* Util umum                                                          */
/* ------------------------------------------------------------------ */

var ENTITY_NAMES = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
  hellip: "…", mdash: "—", ndash: "–",
  lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”"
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
  return String(url || "").replace(/^https?:\/\/(?:www\.)?bailiantales\.com\//i, "").replace(/^\/+/, "");
}

function request(url, init) {
  return fetchLib.fetchApi(url, init).then(function (res) {
    var challenged = !!(res.headers && res.headers.get && res.headers.get("cf-mitigated") === "challenge");
    if (challenged || !res.ok) {
      var err = new Error(challenged
        ? "BaiLianTales meminta verifikasi bot. Buka bailiantales.com lewat WebView, tunggu sampai halaman terbuka, lalu coba lagi."
        : "BaiLianTales menolak permintaan (HTTP " + res.status + "). Coba lagi nanti.");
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

function divAt(html, marker) {
  var at = html.indexOf(marker);
  if (at < 0) return null;
  var open = html.lastIndexOf("<div", at);
  if (open < 0) return null;
  return balancedDiv(html, open);
}

/* ------------------------------------------------------------------ */
/* Daftar novel (browse) + pencarian                                  */
/* ------------------------------------------------------------------ */

var NOVEL_HREF = /^(?:https?:\/\/(?:www\.)?bailiantales\.com)?\/novel\/([^\/?#"]+)\/?$/i;

function bestImage(tag) {
  if (!tag) return undefined;
  var src = /\b(?:data-src|data-lazy-src|src)\s*=\s*"([^"]+)"/i.exec(tag);
  return src ? decodeEntities(src[1]) : undefined;
}

function parseCards(html) {
  var novels = [];
  var seen = {};
  function add(slug, name, cover) {
    if (!slug || seen[slug] || !name) return;
    seen[slug] = true;
    novels.push({ name: name, path: "novel/" + slug + "/", cover: cover });
  }

  // Kartu utama: <article class="novel-card"> ... </article>
  var articles = html.split(/(?=<article\b[^>]*\bnovel-card\b)/i);
  articles.shift();
  articles.forEach(function (chunk) {
    var end = chunk.indexOf("</article>");
    var body = end >= 0 ? chunk.slice(0, end) : chunk;
    var link = /<a\b[^>]*\bhref\s*=\s*"([^"]*)"/i.exec(body);
    var slug = link ? NOVEL_HREF.exec(decodeEntities(link[1])) : null;
    if (!slug) return;
    var title = /<h[1-6]\b[^>]*>[\s\S]*?<a\b[^>]*\btitle\s*=\s*"([^"]*)"/i.exec(body);
    var name = title ? decodeEntities(title[1]).trim() : "";
    if (!name) {
      var h = /<h[1-6]\b[^>]*>([\s\S]*?)<\/h[1-6]>/i.exec(body);
      name = h ? plainText(h[1]) : "";
    }
    add(slug[1], name, bestImage(/<img\b[^>]*>/i.exec(body)));
  });
  if (novels.length) return novels;

  // Karusel beranda: <a class="jt-cs-card" href=... aria-label=...>
  var carousel = /<a\b((?:[^>"']|"[^"]*"|'[^']*')*)>([\s\S]*?)<\/a>/gi;
  var m;
  while ((m = carousel.exec(html))) {
    if (!/\bjt-cs-card\b/.test(m[1])) continue;
    var href = /\bhref\s*=\s*"([^"]*)"/i.exec(m[1]);
    var slug2 = href ? NOVEL_HREF.exec(decodeEntities(href[1])) : null;
    if (!slug2) continue;
    var label = /\baria-label\s*=\s*"([^"]*)"/i.exec(m[1]);
    add(slug2[1], label ? decodeEntities(label[1]).trim() : "", bestImage(/<img\b[^>]*>/i.exec(m[2])));
  }
  if (novels.length) return novels;

  // Cadangan umum: tautan ke /novel/<slug>/ yang memuat gambar.
  var anchor = /<a\b((?:[^>"']|"[^"]*"|'[^']*')*)>([\s\S]*?)<\/a>/gi;
  while ((m = anchor.exec(html))) {
    var h2 = /\bhref\s*=\s*"([^"]*)"/i.exec(m[1]);
    var s3 = h2 ? NOVEL_HREF.exec(decodeEntities(h2[1])) : null;
    if (!s3) continue;
    var img = /<img\b[^>]*>/i.exec(m[2]);
    if (!img) continue;
    var t = /\b(?:title|aria-label)\s*=\s*"([^"]+)"/i.exec(m[1]) || /\balt\s*=\s*"([^"]+)"/i.exec(img[0]);
    add(s3[1], t ? decodeEntities(t[1]).trim() : "", bestImage(img[0]));
  }
  return novels;
}

// Cadangan lewat WordPress REST (tipe konten "webnovel").
function restNovels(query) {
  var url = SITE + "wp-json/wp/v2/webnovel?" + query + "&_embed=wp:featuredmedia&_fields=link,title,_embedded,_links";
  return request(url, { headers: { "Accept": "application/json" } }).then(function (text) {
    var data;
    try { data = JSON.parse(text); } catch (e) { return []; }
    if (!Array.isArray(data)) return [];
    var out = [];
    data.forEach(function (item) {
      var slug = item && item.link ? NOVEL_HREF.exec(item.link) : null;
      var title = item && item.title && item.title.rendered ? plainText(item.title.rendered) : "";
      if (!slug || !title) return;
      var media = item._embedded && item._embedded["wp:featuredmedia"] && item._embedded["wp:featuredmedia"][0];
      out.push({ name: title, path: "novel/" + slug[1] + "/", cover: media && media.source_url ? media.source_url : undefined });
    });
    return out;
  }).catch(function () { return []; });
}

var GENRES = [
  ["Semua", ""], ["ABO", "abo"], ["Adult", "adult"], ["BL", "bl"], ["Comedy", "comedy"], ["Drama", "drama"],
  ["Fantasy", "fantasy"], ["Historical", "historical"], ["Mature", "mature"], ["Reincarnation", "reincarnation"],
  ["Romance", "romance"], ["School Life", "school-life"], ["Shoujo Ai", "shoujo-ai"], ["Smut", "smut"],
  ["Xianxia", "xianxia"], ["Yaoi", "yaoi"], ["Yuri", "yuri"]
];

/* ------------------------------------------------------------------ */
/* Halaman novel + daftar bab                                         */
/* ------------------------------------------------------------------ */

function mapStatus(label) {
  var s = String(label || "").toLowerCase();
  if (s.indexOf("complete") >= 0 || s.indexOf("tamat") >= 0) return statusLib.NovelStatus.Completed;
  if (s.indexOf("ongoing") >= 0 || s.indexOf("berlangsung") >= 0) return statusLib.NovelStatus.Ongoing;
  if (s.indexOf("hiatus") >= 0) return statusLib.NovelStatus.OnHiatus;
  if (s.indexOf("cancel") >= 0 || s.indexOf("drop") >= 0) return statusLib.NovelStatus.Cancelled;
  return statusLib.NovelStatus.Unknown;
}

function synopsisText(html) {
  var inner = divAt(html, "jt-hero-synopsis");
  if (!inner) {
    var og = /<meta\b[^>]*property="og:description"[^>]*content="([^"]*)"/i.exec(html);
    return og ? decodeEntities(og[1]).trim() : "";
  }
  return decodeEntities(inner
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(?:p|div)>/gi, "\n\n")
    .replace(/<[^>]+>/g, ""))
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function parseChapterDate(text) {
  var t = Date.parse(String(text || "").replace(/\s+/g, " ").trim() + " UTC");
  return isNaN(t) ? undefined : new Date(t).toISOString();
}

function parseChapterList(html, showLocked) {
  var list = [];
  var seen = {};
  var items = html.split(/(?=<div\b[^>]*\bchapter-item-improved\b)/i);
  items.shift();
  items.forEach(function (chunk) {
    var open = /^<div\b([^>]*)>/i.exec(chunk);
    var locked = /\bhas-row-unlock\b/.test(open ? open[1] : "") || /\bdata-jt-unlock\b/.test(chunk.slice(0, 1500));
    if (locked && !showLocked) return;
    var href = /<a\b[^>]*\bhref\s*=\s*"([^"]*)"/i.exec(chunk);
    if (!href) return;
    var url = decodeEntities(href[1]);
    var path = toPath(url);
    if (!/^novel\/[^\/]+\/[^\/?#]+/.test(path) || seen[path]) return;
    seen[path] = true;
    var heading = /<h4\b[^>]*>([\s\S]*?)<\/h4>/i.exec(chunk);
    var name = heading ? plainText(heading[1]) : "";
    var num = /\/chapter-(\d+(?:[.-]\d+)?)/i.exec(path);
    if (!name) name = num ? "Chapter " + num[1] : path;
    var date = /<div\b[^>]*\bjt-toc-date\b[^>]*>([\s\S]*?)<\/div>/i.exec(chunk);
    var released = date && !locked ? parseChapterDate(plainText(date[1])) : undefined;
    list.push({
      name: (locked ? "🔒 " : "") + name,
      path: path,
      releaseTime: released,
      chapterNumber: num ? parseFloat(num[1].replace("-", ".")) : undefined
    });
  });
  list.sort(function (a, b) {
    return (a.chapterNumber === undefined ? 0 : a.chapterNumber) - (b.chapterNumber === undefined ? 0 : b.chapterNumber);
  });
  return list;
}

/* ------------------------------------------------------------------ */
/* Isi bab                                                            */
/* ------------------------------------------------------------------ */

var HIDDEN_STYLE = /display\s*:\s*none|visibility\s*:\s*hidden|opacity\s*:\s*0(?:\.\d+)?\s*(?:;|$|!)|font-size\s*:\s*(?:0|1)(?:px|rem|em)?\s*(?:;|$|!)|clip\s*:\s*rect|clip-path\s*:\s*inset|left\s*:\s*-\d{3,}/i;

// Buang <span> watermark yang disembunyikan situs.
function stripHidden(html) {
  var out = html;
  for (var i = 0; i < 5; i++) {
    var next = out.replace(/<(span|div|b|i|em|strong|a|small)\b((?:[^>"']|"[^"]*"|'[^']*')*)>([\s\S]*?)<\/\1>/gi, function (all, tag, attrs) {
      var style = /\bstyle\s*=\s*"([^"]*)"/i.exec(attrs);
      var cls = /\bclass\s*=\s*"([^"]*)"/i.exec(attrs);
      if (cls && /\b(?:watermark-hidden|jt-hp|sr-only|screen-reader-text)\b/.test(cls[1])) return "";
      if (/\bdata-watermark\b/i.test(attrs)) return "";
      if (style && HIDDEN_STYLE.test(style[1])) return "";
      if (/\bhidden\b(?=\s|=|$)/i.test(attrs.replace(/"[^"]*"|'[^']*'/g, '""'))) return "";
      return all;
    });
    if (next === out) break;
    out = next;
  }
  return out;
}

function extractParagraphs(html) {
  var area = divAt(html, "protected-content");
  if (area === null) {
    var wrap = divAt(html, "chapter-content");
    if (wrap === null) return null;
    area = wrap;
  }
  area = stripHidden(area.replace(/<(script|style|template)\b[\s\S]*?<\/\1>/gi, ""));
  var out = [];
  var re = /<p\b[^>]*>([\s\S]*?)<\/p>/gi;
  var m;
  while ((m = re.exec(area))) {
    var inner = m[1].trim();
    var plain = plainText(inner);
    if (!plain && !/<img\b/i.test(inner)) continue;
    out.push("<p>" + inner + "</p>");
  }
  if (!out.length) {
    // Tanpa <p>: pecah berdasarkan <br> / baris kosong.
    var text = area.replace(/<\/?(?:div|section|article)\b[^>]*>/gi, "\n");
    text.split(/(?:<br\s*\/?>\s*){2,}|\n{2,}/i).forEach(function (part) {
      var t = part.trim();
      if (plainText(t)) out.push("<p>" + t + "</p>");
    });
  }
  return out;
}

function chapterLocked(html) {
  if (/data-jt-unlock-gate|jt-locked-chapter|chapter-locked|jt-paywall/i.test(html)) return true;
  return false;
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
/* Plugin                                                             */
/* ------------------------------------------------------------------ */

function BaiLianPlugin() {
  this.id = "bailiantales";
  this.name = "BaiLianTales";
  this.version = "1.0.0";
  this.icon = "bailiantales.png";
  this.site = SITE;

  this.pluginSettings = {
    rawText: {
      value: "",
      label: "Tampilkan teks asli (matikan terjemahan otomatis ke Bahasa Indonesia)",
      type: "Switch"
    },
    showLocked: {
      value: "",
      label: "Tampilkan bab terkunci / berbayar di daftar bab (tidak bisa dibuka lewat plugin)",
      type: "Switch"
    }
  };

  this.filters = {
    genre: {
      type: filterLib.FilterTypes.Picker,
      label: "Genre",
      value: "",
      options: GENRES.map(function (g) { return { label: g[0], value: g[1] }; })
    },
    completed: {
      type: filterLib.FilterTypes.Switch,
      label: "Hanya yang sudah tamat",
      value: false
    }
  };
}

BaiLianPlugin.prototype.resolveUrl = function (path) {
  return this.site + String(path).replace(/^\/+/, "");
};

BaiLianPlugin.prototype.popularNovels = function (pageNo, options) {
  var opts = options || {};
  var f = opts.filters || {};
  var genre = f.genre && f.genre.value ? String(f.genre.value) : "";
  var completed = !!(f.completed && f.completed.value);
  var page = pageNo > 1 ? "page/" + pageNo + "/" : "";

  var base;
  if (genre) base = "genre/" + genre + "/";
  else if (completed) base = "status/completed/";
  else base = "novel/";

  var self = this;
  return request(this.site + base + page).then(function (html) {
    var novels = parseCards(html);
    // Bila yang dipilih genre sekaligus tamat, saring hasilnya ke novel tamat via halaman status.
    if (genre && completed) {
      return request(self.site + "status/completed/" + page).then(function (done) {
        var ok = {};
        parseCards(done).forEach(function (n) { ok[n.path] = true; });
        return novels.filter(function (n) { return ok[n.path]; });
      }).catch(function () { return novels; });
    }
    return novels;
  }).catch(function (error) {
    if (pageNo > 1) return [];
    return restNovels("per_page=20&page=" + pageNo + "&orderby=date").then(function (rest) {
      if (rest.length) return rest;
      throw error;
    });
  }).then(function (novels) {
    if (novels.length || pageNo > 1 || genre || completed) return novels;
    return request(self.site).then(parseCards);
  });
};

BaiLianPlugin.prototype.parseNovel = function (novelPath) {
  var self = this;
  var showLocked = storageLib.storage.get("showLocked");
  showLocked = showLocked === true || showLocked === "true";
  return request(this.resolveUrl(novelPath)).then(function (html) {
    var title = /<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
    var ogTitle = /<meta\b[^>]*property="og:title"[^>]*content="([^"]*)"/i.exec(html);
    var cover = /<meta\b[^>]*property="og:image"[^>]*content="([^"]*)"/i.exec(html);
    var img = /<img\b[^>]*\bwp-post-image[^>]*>/i.exec(html);
    var status = /\bstatus-badge\s+status-([a-z]+)/i.exec(html);

    var genres = [];
    var tagRe = /<a\b[^>]*\bhref="[^"]*\/genre\/[^"]*"[^>]*\bclass="genre-tag"[^>]*>([\s\S]*?)<\/a>/gi;
    var g;
    while ((g = tagRe.exec(html))) {
      var name = plainText(g[1]);
      if (name && genres.indexOf(name) < 0) genres.push(name);
    }
    var metaTag = /<meta\b[^>]*property="article:tag"[^>]*content="([^"]*)"/gi;
    while ((g = metaTag.exec(html))) {
      var tag = decodeEntities(g[1]).trim();
      if (tag && genres.indexOf(tag) < 0) genres.push(tag);
    }

    var slug = String(novelPath).replace(/^\/+/, "").replace(/^novel\//, "").replace(/\/.*$/, "");
    return {
      path: novelPath,
      name: title ? plainText(title[1]) : (ogTitle ? decodeEntities(ogTitle[1]).trim() : slug),
      cover: (cover ? decodeEntities(cover[1]) : bestImage(img && img[0])) || undefined,
      summary: synopsisText(html) || undefined,
      genres: genres.join(", "),
      status: mapStatus(status ? status[1] : ""),
      chapters: parseChapterList(html, showLocked)
    };
  });
};

BaiLianPlugin.prototype.parseChapter = function (chapterPath) {
  return request(this.resolveUrl(chapterPath)).then(function (html) {
    var paragraphs = extractParagraphs(html);
    if (!paragraphs) {
      throw new Error(chapterLocked(html)
        ? "Bab ini terkunci (berbayar / belum gratis). Buka dulu di situs BaiLianTales; plugin ini tidak menembus bab berbayar."
        : "Isi bab tidak ditemukan (bab mungkin terkunci atau struktur situs berubah).");
    }
    if (!paragraphs.length) throw new Error("Bab ini belum memiliki konten teks.");

    var content = paragraphs.join("\n");
    var raw = storageLib.storage.get("rawText");
    if (raw === true || raw === "true") return content;

    return translateHtml(content).catch(function (error) {
      return "<p><em>Terjemahan gagal (" + escapeHtml(String(error && error.message)) + "), menampilkan teks asli.</em></p>" + content;
    });
  });
};

BaiLianPlugin.prototype.searchNovels = function (searchTerm, pageNo) {
  var term = String(searchTerm || "").trim();
  if (!term) return Promise.resolve([]);
  var url = this.site + (pageNo > 1 ? "page/" + pageNo + "/" : "") + "?s=" + encodeURIComponent(term) + "&post_type=webnovel";
  return request(url).then(function (html) {
    var found = parseCards(html);
    if (found.length || pageNo > 1) return found;
    return restNovels("search=" + encodeURIComponent(term) + "&per_page=20&page=" + pageNo);
  }).catch(function (error) {
    if (pageNo > 1) return [];
    return restNovels("search=" + encodeURIComponent(term) + "&per_page=20&page=" + pageNo).then(function (rest) {
      if (rest.length) return rest;
      throw error;
    });
  });
};

exports.default = new BaiLianPlugin();
