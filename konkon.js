/*
 * Konkon (konkon.ink) - plugin LNReader
 * Dibuat berdasarkan HTML halaman beranda, novel, dan bab konkon.ink.
 * ES5 murni (tanpa async/class). Tanpa fitur terjemahan: teks ditampilkan apa adanya.
 *
 * Bab terkunci (berbayar / perlu login): TETAP ditampilkan di daftar bab dengan awalan gembok,
 * tetapi TIDAK ditembus. Membukanya hanya menampilkan pesan bahwa bab itu terkunci.
 */
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

var fetchLib = require("@libs/fetch");
var statusLib = require("@libs/novelStatus");

var SITE = "https://konkon.ink/";
var CRAWL_CAP = 300; // batas maksimum bab yang diambil lewat tautan "Next"

/* ------------------------------ util ------------------------------ */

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

function plainText(html) {
  return decodeEntities(String(html).replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}

function toPath(url) {
  return String(url || "").replace(/^https?:\/\/(?:www\.)?konkon\.ink\//i, "").replace(/^\/+/, "");
}

function request(url) {
  return fetchLib.fetchApi(url).then(function (res) {
    var challenged = !!(res.headers && res.headers.get && res.headers.get("cf-mitigated") === "challenge");
    if (challenged || !res.ok) {
      throw new Error(challenged
        ? "Konkon meminta verifikasi bot. Buka konkon.ink lewat WebView, tunggu sampai halaman terbuka, lalu coba lagi."
        : "Konkon menolak permintaan (HTTP " + res.status + "). Coba lagi nanti.");
    }
    return res.text();
  });
}

var TAG = /<a\b((?:[^>"']|"[^"]*"|'[^']*')*)>/gi;

function attr(attrs, name) {
  var m = new RegExp("\\b" + name + "\\s*=\\s*\"([^\"]*)\"", "i").exec(attrs);
  return m ? decodeEntities(m[1]) : null;
}

/* ------------------------- daftar & cari -------------------------- */

var NOVEL_HREF = /^(?:https?:\/\/(?:www\.)?konkon\.ink)?\/read\/([^\/?#"]+)\/?$/i;

// Ambil semua novel dari halaman mana pun yang memakai kartu standar Konkon.
function parseNovelCards(html) {
  var order = [];
  var map = {};
  var re = /<a\b((?:[^>"']|"[^"]*"|'[^']*')*)>([\s\S]*?)<\/a>/gi;
  var m;
  while ((m = re.exec(html))) {
    var href = attr(m[1], "href");
    var slug = href && NOVEL_HREF.exec(href);
    if (!slug || slug[1] === "chapter") continue;
    var key = slug[1];
    var entry = map[key];
    if (!entry) { entry = map[key] = { name: "", cover: undefined }; order.push(key); }
    var img = /<img\b[^>]*>/i.exec(m[2]);
    if (img) {
      var alt = attr(img[0], "alt");
      var src = attr(img[0], "src");
      if (src && !entry.cover) entry.cover = src;
      if (alt && !entry.name) entry.name = alt.replace(/\s+cover$/i, "").trim();
    }
    if (!entry.name) {
      // Kartu hasil pencarian: alt gambar kosong, judul ada di <h2>.
      var heading = /<h[1-6]\b[^>]*>([\s\S]*?)<\/h[1-6]>/i.exec(m[2]);
      var headText = heading ? plainText(heading[1]) : "";
      if (headText) {
        entry.name = headText;
      } else if (!img) {
        var text = plainText(m[2]);
        if (text) entry.name = text;
      }
    }
  }
  return order.filter(function (k) { return map[k].name; }).map(function (k) {
    return { name: map[k].name, path: "read/" + k, cover: map[k].cover };
  });
}

/* ---------------------------- detail ------------------------------ */

function mapStatus(text) {
  var s = String(text || "").toLowerCase();
  var N = statusLib.NovelStatus;
  if (/ongoing/.test(s)) return N.Ongoing;
  if (/complete|finish|tamat/.test(s)) return N.Completed;
  if (/hiatus/.test(s)) return N.OnHiatus;
  if (/cancel|drop/.test(s)) return N.Cancelled;
  return N.Unknown;
}

function buttonTexts(block) {
  var out = [];
  var re = /<button\b[^>]*>([\s\S]*?)<\/button>/gi;
  var m;
  while ((m = re.exec(block || ""))) {
    var t = plainText(m[1]).replace(/^#\s*/, "");
    if (t && out.indexOf(t) < 0) out.push(t);
  }
  return out;
}

function chapterNumberOf(title, fallback) {
  var m = /(?:episode|chapter|ch\.?|bab)\s*(\d+(?:\.\d+)?)/i.exec(title || "");
  return m ? Number(m[1]) : fallback;
}

/* --------------------------- bab terkunci -------------------------- */

// Di Konkon, bab terkunci BUKAN tautan: barisnya berawalan "🔒", ada harga "💰 N" dan teks
// "Sign in to unlock", tanpa href. Makanya dulu tidak tertangkap dan hilang dari daftar.
var LOCK_SRC = "(?:\\uD83D\\uDD12|&#x0*1f512;|&#0*128274;)\\uFE0F?";
var LOCK_LEAD = /^(?:\s|🔒|️)+/;
// Judul berakhir sebelum harga (💰), teks "Sign in to unlock", atau statistik (👁 ❤ ⏰ WC).
var LOCK_TITLE_END = /\s*(?:💰|sign in to unlock|log ?in to unlock|👁|❤|⏰|\bWC\b)/i;
var LOCKED_PATH = "locked/";
var LOCKED_MESSAGE = "Bab ini terkunci (berbayar / perlu login di Konkon). Buka dulu di situs konkon.ink; plugin ini tidak menembus bab terkunci.";

function isLockedPath(path) {
  return String(path || "").indexOf(LOCKED_PATH) === 0;
}

// Kosongkan isi <script>/<style> tanpa mengubah panjang teks, supaya data JSON di dalamnya
// tidak terbaca ganda sebagai baris bab dan indeks posisi tetap cocok dengan HTML asli.
function maskScripts(html) {
  return String(html).replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, function (all) {
    return new Array(all.length + 1).join(" ");
  });
}

function insideAny(ranges, pos) {
  for (var i = 0; i < ranges.length; i++) {
    if (pos >= ranges[i][0] && pos < ranges[i][1]) return true;
  }
  return false;
}

// Baris bab terkunci -> [{ locked: true, index, name: "🔒 <judul>" }]
function readLockedRows(masked, taken) {
  var out = [];
  var re = new RegExp(LOCK_SRC, "gi");
  var m;
  while ((m = re.exec(masked))) {
    if (insideAny(taken, m.index)) continue;
    if (masked.lastIndexOf("<", m.index) > masked.lastIndexOf(">", m.index)) continue; // di dalam atribut tag
    var seg = masked.slice(m.index, m.index + 1500);
    var text = plainText(seg).replace(LOCK_LEAD, "");
    var cut = text.search(LOCK_TITLE_END);
    var title = (cut >= 0 ? text.slice(0, cut) : plainText(seg.split("<")[0]).replace(LOCK_LEAD, "")).trim();
    if (!title || title.length > 200 || /^(?:subscribe|sign in|log ?in)\b/i.test(title)) continue;
    out.push({ locked: true, index: m.index, name: "🔒 " + title });
  }
  return out;
}

// Baris bab (tautan + terkunci) dalam urutan kemunculannya di halaman.
function readChapterRows(html, slug) {
  var rows = [];
  var seen = {};
  var taken = [];
  var re = /<a\b((?:[^>"']|"[^"]*"|'[^']*')*)>([\s\S]*?)<\/a>/gi;
  var m;
  while ((m = re.exec(html))) {
    var href = attr(m[1], "href");
    var id = href && /\/read\/chapter\/(\d+)\//.exec(href);
    if (!id || seen[id[1]]) continue;
    var title = plainText(m[2]);
    if (!title || /^(view|▶\s*start reading|start reading|next|prev)/i.test(title)) continue;
    seen[id[1]] = true;
    rows.push({ id: id[1], name: title, path: toPath(href), index: m.index });
    taken.push([m.index, m.index + m[0].length]);
  }

  var locked = readLockedRows(maskScripts(html), taken);
  if (!locked.length) return rows;

  rows = rows.concat(locked).sort(function (a, b) { return a.index - b.index; });
  var used = {};
  rows.forEach(function (r, i) {
    if (!r.locked) return;
    var n = chapterNumberOf(r.name, i + 1);
    var path = LOCKED_PATH + slug + "/" + n;
    var k = 2;
    while (used[path]) path = LOCKED_PATH + slug + "/" + n + "-" + (k++);
    used[path] = true;
    r.path = path;
  });
  return rows;
}

// Tautan "Next: <judul>" di halaman bab -> { name, path } atau null.
function findNext(html) {
  var m;
  TAG.lastIndex = 0;
  while ((m = TAG.exec(html))) {
    var title = attr(m[1], "title");
    if (title && /^next:/i.test(title)) {
      var href = attr(m[1], "href");
      if (href && /\/read\/chapter\/\d+\//.test(href)) {
        return { name: title.replace(/^next:\s*/i, "").trim(), path: toPath(href) };
      }
    }
  }
  return null;
}

// Daftar bab di halaman novel dibagi per halaman (25 bab) lewat JavaScript.
// Sisanya diambil dengan mengikuti tautan "Next" dari bab terakhir yang diketahui.
function crawlRest(last, need, out) {
  if (need <= 0 || !last) return Promise.resolve(out);
  return request(SITE + last.path).then(function (html) {
    var next = findNext(html);
    if (!next) return out;
    out.push(next);
    return crawlRest(next, need - 1, out);
  }).catch(function () { return out; });
}

/* ----------------------------- bab -------------------------------- */

function cleanChapter(inner) {
  var html = inner
    .replace(/\s+(?:style|class|data-[\w-]+)\s*=\s*"[^"]*"/gi, "") // warna inline putih merusak tema terang
    .replace(/<\/?span\b[^>]*>/gi, "")
    .replace(/(?:<br\s*\/?>\s*)+<\/p>/gi, "</p>")
    .replace(/<p>\s*(?:<br\s*\/?>\s*)*<\/p>/gi, "");
  return html.trim();
}

/* ----------------------------- plugin ----------------------------- */

function KonkonPlugin() {
  this.id = "konkon";
  this.name = "Konkon";
  this.version = "1.0.2";
  this.icon = "konkon.png";
  this.site = SITE;
}

KonkonPlugin.prototype.resolveUrl = function (path) {
  return this.site + String(path).replace(/^\/+/, "");
};

KonkonPlugin.prototype.popularNovels = function (pageNo, options) {
  var latest = !!(options && options.showLatestNovels);
  var url = latest ? this.site + "latest-updates" + (pageNo > 1 ? "?page=" + pageNo : "") : this.site;
  if (!latest && pageNo > 1) return Promise.resolve([]); // beranda tidak berhalaman
  return request(url).then(parseNovelCards);
};

KonkonPlugin.prototype.searchNovels = function (searchTerm, pageNo) {
  var term = String(searchTerm || "").trim();
  if (!term) return Promise.resolve([]);
  var base = this.site + "search?q=" + encodeURIComponent(term).replace(/%20/g, "+");
  var page = Number(pageNo) || 1;
  if (page <= 1) return request(base).then(parseNovelCards);

  // Halaman hasil di situs berpindah lewat tombol (bukan tautan), jadi nama parameter halamannya
  // tidak terlihat di HTML. Dicoba "page"; kalau situs mengabaikannya atau halaman melewati
  // jumlah hasil ("Found N results"), kembalikan kosong supaya daftar tidak terisi duplikat.
  return Promise.all([request(base), request(base + "&page=" + page)]).then(function (r) {
    var first = parseNovelCards(r[0]);
    var next = parseNovelCards(r[1]);
    var found = /\bFound\s+(\d+)\s+results?\b/i.exec(plainText(r[0]));
    if (found && first.length && (page - 1) * first.length >= Number(found[1])) return [];
    if (!next.length || (first.length && next[0].path === first[0].path)) return [];
    var seen = {};
    first.forEach(function (c) { seen[c.path] = true; });
    return next.filter(function (c) { return !seen[c.path]; });
  });
};

KonkonPlugin.prototype.parseNovel = function (novelPath) {
  return request(this.resolveUrl(novelPath)).then(function (html) {
    var h1 = /<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
    if (!h1) throw new Error("Data novel tidak ditemukan (struktur situs mungkin berubah).");
    var head = html.slice(h1.index, h1.index + 12000);

    var og = /<meta[^>]*property="og:image"[^>]*content="([^"]*)"/i.exec(html);
    var author = /By:\s*<a\b[^>]*>([\s\S]*?)<\/a>/i.exec(head);
    var status = /\b(Ongoing|Completed|Complete|Hiatus|Dropped|Cancelled)\b/i.exec(plainText(head.slice(0, 3000)));
    var genres = /Genres\s*<\/span>([\s\S]*?)<\/div>/i.exec(head);
    var tags = /Tags\s*<\/span>([\s\S]*?)<\/div>/i.exec(head);
    var desc = /<div\b[^>]*prose-description[^>]*>([\s\S]*?)<\/div>/i.exec(html);

    var summary = desc
      ? decodeEntities(desc[1].replace(/<\/p>/gi, "\n").replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, ""))
          .replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim()
      : undefined;

    var slug = String(novelPath).replace(/^\/*read\//, "").replace(/\/.*$/, "");
    var rows = readChapterRows(html, slug);
    var chapters = rows.map(function (r, i) {
      return { name: r.name, path: r.path, chapterNumber: chapterNumberOf(r.name, i + 1) };
    });

    var total = /\((\d+)\s+chapters?\s+in\s+this\s+volume\)/i.exec(html);
    var volumes = (/id="volume-select"[\s\S]*?<\/select>/i.exec(html) || [""])[0].match(/<option\b/gi);
    var multiVolume = volumes && volumes.length > 1;
    var need = multiVolume ? CRAWL_CAP : Math.min(CRAWL_CAP, (total ? Number(total[1]) : 0) - rows.length);
    var last = rows.length ? rows[rows.length - 1] : null;
    if (last && last.locked) need = 0; // ujung daftar terkunci: bab terkunci tidak punya tautan "Next" untuk diikuti

    return crawlRest(last, need, []).then(function (extra) {
      extra.forEach(function (c, i) {
        var n = chapters.length + 1;
        chapters.push({ name: c.name, path: c.path, chapterNumber: chapterNumberOf(c.name, n) });
      });
      var allTags = buttonTexts(genres && genres[1]).concat(buttonTexts(tags && tags[1]));
      return {
        path: novelPath,
        name: plainText(h1[1]),
        cover: og ? decodeEntities(og[1]) : undefined,
        author: author ? plainText(author[1]) : undefined,
        summary: summary,
        genres: allTags.join(", "),
        status: mapStatus(status && status[1]),
        chapters: chapters
      };
    });
  });
};

KonkonPlugin.prototype.parseChapter = function (chapterPath) {
  if (isLockedPath(chapterPath)) return Promise.reject(new Error(LOCKED_MESSAGE));
  return request(this.resolveUrl(chapterPath)).then(function (html) {
    var m = /<article\b[^>]*chapter-content[^>]*>([\s\S]*?)<\/article>/i.exec(html);
    if (!m) {
      throw new Error(/sign in to unlock|subscribe to unlock/i.test(html)
        ? LOCKED_MESSAGE
        : "Isi bab tidak ditemukan (bab mungkin terkunci atau struktur situs berubah).");
    }
    var content = cleanChapter(m[1]);
    if (!plainText(content) && !/<img\b/i.test(content)) throw new Error("Bab ini belum memiliki konten teks.");
    return content;
  });
};

exports.default = new KonkonPlugin();
