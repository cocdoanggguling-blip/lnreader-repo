/*
 * wuxiaworldv2 (wuxiaworld.eu) - plugin LNReader
 * Dibuat berdasarkan HTML halaman beranda, pencarian, novel, dan bab wuxiaworld.eu.
 * ES5 murni (tanpa async/class). Teks ditampilkan apa adanya.
 *
 * Daftar bab di situs dibagi 100 bab per halaman, jadi plugin ini memakai totalPages + parsePage.
 */
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

var fetchLib = require("@libs/fetch");
var statusLib = require("@libs/novelStatus");
var filterLib = require("@libs/filterInputs");

var SITE = "https://wuxiaworld.eu/";
var PER_PAGE = 100;
// Alamat genre di situs: /category/<nama huruf kecil, spasi jadi "-">
var GENRES = [
  "Action", "Adult", "Adventure", "Comedy", "Drama", "Ecchi",
  "Fantasy", "Gender Bender", "Harem", "Historical", "Horror", "Josei",
  "Martial Arts", "Mature", "Mecha", "MTL", "Mystery", "Psychological",
  "Romance", "School Life", "Sci-fi", "Seinen", "Shoujo", "Shoujo Ai",
  "Shounen", "Shounen Ai", "Slice of Life", "Smut", "Sports", "Supernatural",
  "Tragedy", "Wuxia", "Xianxia", "Xuanhuan", "Yaoi", "Yuri"
];

/* ------------------------------ util ------------------------------ */

// Daftar tag situs lebih panjang dari ini; sisanya bisa diketik di filter "Tag lain".
var TAGS = [
  "Absent Parents", "Academy", "Aliens", "Artifacts",
  "Character Growth", "Cultivation", "Dark", "Dungeons",
  "Elemental Magic", "Evolution", "Game Elements", "Human-Nonhuman Relationship",
  "Level System", "Magic", "Male Protagonist", "Military",
  "Monsters", "Naive Protagonist", "Orphans", "Reincarnation",
  "Special Abilities", "Sudden Strength Gain", "Survival", "System",
  "Technological Gap", "Time Skip", "Vampires", "Weak to Strong"
];

function toSlug(name) {
  return String(name || "").trim().toLowerCase().replace(/['\u2019]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

function toOption(name) {
  return { label: name, value: toSlug(name) };
}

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
  return String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function plainText(html) {
  return decodeEntities(String(html || "").replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();
}

function attr(attrs, name) {
  var m = new RegExp("(?:^|\\s)" + name + "\\s*=\\s*\"([^\"]*)\"", "i").exec(attrs || "");
  return m ? decodeEntities(m[1]) : null;
}

// Tautan bisa relatif ("/novel/x") atau lengkap ("https://wuxiaworld.eu/novel/x").
function pathOf(href) {
  return String(href || "")
    .replace(/^https?:\/\/(?:www\.)?wuxiaworld\.eu/i, "")
    .split(/[?#]/)[0]
    .replace(/^\/+|\/+$/g, "");
}

function absolute(url) {
  if (!url) return undefined;
  return /^https?:\/\//i.test(url) ? url : SITE + url.replace(/^\/+/, "");
}

function slugOf(novelPath) {
  return pathOf(novelPath).split("/").pop();
}

function anchors(html) {
  var out = [];
  var re = /<a\b((?:[^>"']|"[^"]*"|'[^']*')*)>([\s\S]*?)<\/a>/gi;
  var m;
  while ((m = re.exec(html || ""))) out.push({ attrs: m[1], href: attr(m[1], "href"), inner: m[2] });
  return out;
}

function request(url) {
  return fetchLib.fetchApi(url).then(function (res) {
    if (res.status === 404) {
      throw new Error("Halaman tidak ditemukan (404). Periksa ejaan tag atau ganti filter.");
    }
    if (!res.ok) {
      throw new Error("HTTP " + res.status + ". Buka situs di WebView, lalu coba lagi.");
    }
    return res.text();
  }).then(function (html) {
    if (/<title>\s*Just a moment/i.test(html)) {
      throw new Error("Situs meminta verifikasi. Buka di WebView, lalu coba lagi.");
    }
    return html.replace(/<!--[\s\S]*?-->/g, ""); // React menyisipkan komentar di tengah teks
  });
}

/* ------------------------- daftar & cari -------------------------- */

function parseNovelCards(html) {
  var seen = {};
  var out = [];
  anchors(html).forEach(function (a) {
    var path = pathOf(a.href);
    if (!/^novel\/[^\/]+$/.test(path) || seen[path]) return;
    var img = /<img\b([^>]*)>/i.exec(a.inner);
    var heading = /<h[23]\b[^>]*>([\s\S]*?)<\/h[23]>/i.exec(a.inner);
    var name = heading ? plainText(heading[1]) : "";
    if (!name && img) name = String(attr(img[1], "alt") || "").replace(/\s+cover$/i, "").trim();
    if (!name) return;
    seen[path] = true;
    out.push({ name: name, path: path, cover: img ? absolute(attr(img[1], "src")) : undefined });
  });
  return out;
}

/* ---------------------------- detail ------------------------------ */

function chapterRows(html) {
  var list = /<ol\b[^>]*aria-label="Chapters of[^"]*"[^>]*>([\s\S]*?)<\/ol>/i.exec(html);
  if (!list) return [];
  var rows = [];
  anchors(list[1]).forEach(function (a) {
    var path = pathOf(a.href);
    if (path.indexOf("chapter/") !== 0) return;
    var inner = a.inner.replace(/<span\b[^>]*sr-only[^>]*>[\s\S]*?<\/span>/gi, "");
    var spans = [];
    var re = /<span\b[^>]*>([\s\S]*?)<\/span>/gi;
    var m;
    while ((m = re.exec(inner))) spans.push(plainText(m[1]));
    var fromPath = /-(\d+)$/.exec(path);
    var number = Number(spans[0]) || (fromPath ? Number(fromPath[1]) : rows.length + 1);
    var title = spans[1] || "";
    var time = /<time\b([^>]*)>/i.exec(a.inner);
    var date = time ? new Date(attr(time[1], "title")) : null;
    rows.push({
      name: /^chapter\b/i.test(title) ? title : "Chapter " + number + (title ? ": " + title : ""),
      path: path,
      chapterNumber: number,
      releaseTime: date && !isNaN(date.getTime()) ? date.toISOString() : null
    });
  });
  return rows;
}

// Cadangan bila daftar bab tidak ada di HTML: buat dari nomor bab terakhir.
function numberedChapters(html, slug) {
  var last = 0;
  anchors(html).forEach(function (a) {
    var m = /^chapter\/(.+)-(\d+)$/.exec(pathOf(a.href));
    if (m && m[1] === slug) last = Math.max(last, Number(m[2]));
  });
  var rows = [];
  for (var i = 1; i <= last; i++) {
    rows.push({ name: "Chapter " + i, path: "chapter/" + slug + "-" + i, chapterNumber: i });
  }
  return rows;
}

function pageCount(html, slug) {
  var pages = 1;
  anchors(html).forEach(function (a) {
    var m = /[?&]page=(\d+)/.exec(a.href || "");
    if (m && pathOf(a.href) === "novel/" + slug) pages = Math.max(pages, Number(m[1]));
  });
  var start = html.indexOf('id="chapters"');
  var total = start < 0 ? null : />\s*([\d,]+)\s*chapters\s*</i.exec(html.slice(start));
  if (total) pages = Math.max(pages, Math.ceil(Number(total[1].replace(/,/g, "")) / PER_PAGE));
  return pages;
}

function mapStatus(text) {
  var N = statusLib.NovelStatus;
  if (text === "Ongoing") return N.Ongoing;
  if (text === "Completed") return N.Completed;
  if (text === "Hiatus") return N.OnHiatus;
  return N.Unknown;
}

/* ----------------------------- bab -------------------------------- */

// Ambil isi <div id="chapter-content"> sampai </div> pasangannya.
function contentBlock(html) {
  var open = /<div\b[^>]*id="chapter-content"[^>]*>/i.exec(html);
  if (!open) return "";
  var start = open.index + open[0].length;
  var re = /<(\/?)div\b[^>]*>/gi;
  re.lastIndex = start;
  var depth = 1;
  var m;
  while ((m = re.exec(html))) {
    depth += m[1] ? -1 : 1;
    if (!depth) return html.slice(start, m.index);
  }
  return html.slice(start);
}

function paragraphsFromHtml(html) {
  var block = contentBlock(html).replace(/<(script|style|iframe)\b[\s\S]*?<\/\1>/gi, "");
  var out = [];
  var re = /<p\b[^>]*>([\s\S]*?)<\/p>/gi;
  var m;
  while ((m = re.exec(block))) {
    if (plainText(m[1])) out.push("<p>" + m[1].trim() + "</p>");
  }
  return out;
}

// Cadangan: data JSON Next.js, bila teks bab tidak dirender di HTML.
function paragraphsFromData(html) {
  var m = /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/i.exec(html);
  if (!m) return [];
  try {
    var list = JSON.parse(m[1]).props.pageProps.data.chapter.paragraphs;
    return list
      .filter(function (p) { return typeof p === "string" && p.trim(); })
      .map(function (p) { return "<p>" + escapeHtml(p) + "</p>"; });
  } catch (e) {
    return [];
  }
}

/* ----------------------------- plugin ----------------------------- */

function WuxiaWorldV2() {
  this.id = "wuxiaworldv2";
  this.name = "wuxiaworldv2";
  this.version = "1.2.0";
  this.icon = "wuxiaworldv2.png";
  this.site = SITE;
  this.filters = {
    genre: {
      type: filterLib.FilterTypes.Picker,
      label: "Genre",
      value: "",
      options: [{ label: "Semua genre", value: "" }].concat(GENRES.map(toOption))
    },
    tag: {
      type: filterLib.FilterTypes.Picker,
      label: "Tag (mengalahkan Genre)",
      value: "",
      options: [{ label: "Semua tag", value: "" }].concat(TAGS.map(toOption))
    },
    tag_text: {
      type: filterLib.FilterTypes.TextInput,
      label: "Tag lain, ketik (mengalahkan Genre dan Tag)",
      value: ""
    },
    order_by: {
      type: filterLib.FilterTypes.Picker,
      label: "Urutkan",
      value: "",
      options: [
        { label: "Bawaan situs", value: "" },
        { label: "Mingguan", value: "popular" },
        { label: "Sepanjang masa", value: "views" },
        { label: "Rating", value: "rating" },
        { label: "Baru diperbarui", value: "latest" },
        { label: "Jumlah bab", value: "chapters" },
        { label: "Novel baru", value: "new" }
      ]
    }
  };
}

WuxiaWorldV2.prototype.resolveUrl = function (path) {
  return this.site + String(path).replace(/^\/+/, "");
};

WuxiaWorldV2.prototype.popularNovels = function (pageNo, options) {
  var page = Number(pageNo) || 1;
  var filter = options && options.filters && options.filters.order_by;
  var order = options && options.showLatestNovels ? "latest" : (filter && filter.value) || "";
  var picked = options && options.filters && options.filters.genre;
  var genre = (picked && picked.value) || "";
  var chosen = options && options.filters && options.filters.tag;
  var typed = options && options.filters && options.filters.tag_text;
  var tag = toSlug(typed && typed.value) || (chosen && chosen.value) || "";
  var listing = tag ? "tag/" + tag : genre ? "category/" + genre : "browse";
  var query = [];
  if (order) query.push("order_by=" + order);
  if (page > 1) query.push("page=" + page);
  return request(this.site + listing + (query.length ? "?" + query.join("&") : "")).then(function (html) {
    var novels = parseNovelCards(html);
    if (!novels.length && page === 1) {
      throw new Error("Daftar novel tidak terbaca (struktur halaman " + listing + " berbeda).");
    }
    return novels;
  });
};

WuxiaWorldV2.prototype.searchNovels = function (searchTerm, pageNo) {
  var term = String(searchTerm || "").trim();
  if (!term) return Promise.resolve([]);
  var page = Number(pageNo) || 1;
  var url = this.site + "search/" + encodeURIComponent(term) + (page > 1 ? "?page=" + page : "");
  return request(url).then(parseNovelCards);
};

WuxiaWorldV2.prototype.parseNovel = function (novelPath) {
  var slug = slugOf(novelPath);
  return request(this.site + "novel/" + slug).then(function (html) {
    var h1 = /<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
    if (!h1) throw new Error("Data novel tidak ditemukan (struktur situs mungkin berubah).");
    var rest = html.slice(h1.index);
    var head = rest.split(/<h2\b/i)[0];

    var cover;
    var imgRe = /<img\b([^>]*)>/gi;
    var img;
    while (!cover && (img = imgRe.exec(html))) {
      if (/\scover$/i.test(attr(img[1], "alt") || "")) cover = absolute(attr(img[1], "src"));
    }

    var author = anchors(head).filter(function (a) { return pathOf(a.href).indexOf("author/") === 0; })[0];
    var status = />\s*(Completed|Ongoing|Hiatus)\s*</.exec(head);
    var genreList = /<ul\b[^>]*aria-label="Genres"[^>]*>([\s\S]*?)<\/ul>/i.exec(html);

    var summary = [];
    var synopsis = html.indexOf('id="synopsis-text"');
    if (synopsis >= 0) {
      var block = html.slice(synopsis).split(/<\/section>/i)[0];
      var re = /<p\b[^>]*>([\s\S]*?)<\/p>/gi;
      var p;
      while ((p = re.exec(block))) {
        var text = plainText(p[1]);
        if (text) summary.push(text);
      }
    }

    var chapters = chapterRows(html);
    var totalPages = pageCount(html, slug);
    if (!chapters.length) {
      chapters = numberedChapters(html, slug);
      totalPages = 1;
    }

    return {
      path: "novel/" + slug,
      name: plainText(h1[1]),
      cover: cover,
      author: author ? plainText(author.inner) : undefined,
      status: mapStatus(status && status[1]),
      genres: genreList
        ? anchors(genreList[1]).map(function (a) { return plainText(a.inner); }).join(", ")
        : undefined,
      summary: summary.join("\n\n") || undefined,
      chapters: chapters,
      totalPages: totalPages
    };
  });
};

WuxiaWorldV2.prototype.parsePage = function (novelPath, page) {
  var url = this.site + "novel/" + slugOf(novelPath) + "?page=" + encodeURIComponent(page);
  return request(url).then(function (html) {
    var chapters = chapterRows(html);
    if (!chapters.length) throw new Error("Daftar bab halaman " + page + " tidak terbaca.");
    return { chapters: chapters };
  });
};

WuxiaWorldV2.prototype.parseChapter = function (chapterPath) {
  return request(this.resolveUrl(chapterPath)).then(function (html) {
    var paragraphs = paragraphsFromHtml(html);
    if (!paragraphs.length) paragraphs = paragraphsFromData(html);
    if (!paragraphs.length) throw new Error("Isi bab kosong. Coba buka bab ini di WebView.");
    return paragraphs.join("\n");
  });
};

exports.default = new WuxiaWorldV2();
