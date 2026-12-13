/*
 * Gakaholic (global.foxaholic.com) - plugin LNReader
 * Dibuat dari HTML beranda dan halaman detail novel Foxaholic Global yang disimpan pengguna (tema Madara).
 * Dikompilasi ke ES5 seperti plugin Inaholic. Tanpa fitur terjemahan: teks ditampilkan apa adanya.
 *
 * Bab terkunci (premium / perlu koin): TETAP ditampilkan di daftar bab dengan awalan gembok,
 * tetapi TIDAK ditembus. Membukanya hanya menampilkan pesan bahwa bab itu terkunci.
 */
"use strict";
var __assign = (this && this.__assign) || function () {
    __assign = Object.assign || function(t) {
        for (var s, i = 1, n = arguments.length; i < n; i++) {
            s = arguments[i];
            for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p))
                t[p] = s[p];
        }
        return t;
    };
    return __assign.apply(this, arguments);
};
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __generator = (this && this.__generator) || function (thisArg, body) {
    var _ = { label: 0, sent: function() { if (t[0] & 1) throw t[1]; return t[1]; }, trys: [], ops: [] }, f, y, t, g = Object.create((typeof Iterator === "function" ? Iterator : Object).prototype);
    return g.next = verb(0), g["throw"] = verb(1), g["return"] = verb(2), typeof Symbol === "function" && (g[Symbol.iterator] = function() { return this; }), g;
    function verb(n) { return function (v) { return step([n, v]); }; }
    function step(op) {
        if (f) throw new TypeError("Generator is already executing.");
        while (g && (g = 0, op[0] && (_ = 0)), _) try {
            if (f = 1, y && (t = op[0] & 2 ? y["return"] : op[0] ? y["throw"] || ((t = y["return"]) && t.call(y), 0) : y.next) && !(t = t.call(y, op[1])).done) return t;
            if (y = 0, t) op = [op[0] & 2, t.value];
            switch (op[0]) {
                case 0: case 1: t = op; break;
                case 4: _.label++; return { value: op[1], done: false };
                case 5: _.label++; y = op[1]; op = [0]; continue;
                case 7: op = _.ops.pop(); _.trys.pop(); continue;
                default:
                    if (!(t = _.trys, t = t.length > 0 && t[t.length - 1]) && (op[0] === 6 || op[0] === 2)) { _ = 0; continue; }
                    if (op[0] === 3 && (!t || (op[1] > t[0] && op[1] < t[3]))) { _.label = op[1]; break; }
                    if (op[0] === 6 && _.label < t[1]) { _.label = t[1]; t = op; break; }
                    if (t && _.label < t[2]) { _.label = t[2]; _.ops.push(op); break; }
                    if (t[2]) _.ops.pop();
                    _.trys.pop(); continue;
            }
            op = body.call(thisArg, _);
        } catch (e) { op = [6, e]; y = 0; } finally { f = t = 0; }
        if (op[0] & 5) throw op[1]; return { value: op[0] ? op[1] : void 0, done: true };
    }
};
Object.defineProperty(exports, "__esModule", { value: true });
var fetch_1 = require("@libs/fetch");
var novelStatus_1 = require("@libs/novelStatus");
var cheerio_1 = require("cheerio");
/**
 * Gakaholic (Foxaholic Global) — LNReader plugin
 *
 * Situs memakai tema WordPress "Madara" (WP Manga). Struktur HTML diambil dari
 * halaman yang disimpan pengguna: beranda (daftar novel) dan halaman detail novel.
 * Daftar /novel/ dan pencarian memakai pola Madara standar (sama seperti plugin Inaholic).
 * Situs memuat novel terjemahan banyak bahasa (Indonesia, Malay, Prancis, Portugis, Rusia, Spanyol).
 */
var LOCK_PREFIX = '🔒 ';
var LOCKED_PATH_MARK = '#locked-';
var BLOCKED_TITLES = /^(just a moment|un instant|attention required|bot verification|you are being redirected|redirecting)/i;
var blockedMessage = function (status, title) {
    return 'Gakaholic diblokir Cloudflare (' +
        status +
        (title ? ' | ' + title.slice(0, 40) : '') +
        '). Tekan tombol WebView, selesaikan verifikasi sampai situs tampil, ' +
        'kembali, lalu muat ulang.';
};
// Penanda halaman asli situs (tema Madara). Kalau ada, halaman PASTI bukan
// halaman tantangan Cloudflare, jadi langsung dipakai.
var SITE_CONTENT = /wp-manga|c-tabs-item|page-item-detail|reading-content|manga-chapters-holder|post-title/;
var LOCKED_HTML = '<p>🔒 <b>Bab ini terkunci (premium).</b></p>' +
    '<p>Bab ini tidak bisa dibuka lewat aplikasi. Buka di situs web ' +
    '(login / unlock dengan koin) untuk membacanya, atau tunggu sampai ' +
    'dibuka gratis oleh penerjemah.</p>';
var MONTHS = {
    january: 0,
    february: 1,
    march: 2,
    april: 3,
    may: 4,
    june: 5,
    july: 6,
    august: 7,
    september: 8,
    october: 9,
    november: 10,
    december: 11,
};
var GakaholicPlugin = /** @class */ (function () {
    function GakaholicPlugin() {
        this.id = 'gakaholic';
        this.name = 'Gakaholic';
        this.icon = 'gakaholic.png';
        this.site = 'https://global.foxaholic.com';
        this.version = '1.0.0';
        this.filters = {
            order: {
                label: 'Urutkan',
                value: 'trending',
                options: [
                    { label: 'Trending', value: 'trending' },
                    { label: 'Terbaru (Latest)', value: 'latest' },
                    { label: 'Paling banyak dilihat', value: 'views' },
                    { label: 'Novel baru', value: 'new-manga' },
                    { label: 'A-Z', value: 'alphabet' },
                ],
                type: 'Picker',
            },
            genre: {
                label: 'Genre / bahasa terjemahan',
                value: [],
                options: [
                    { label: 'Indonesian Translation', value: 'indonesian-translation' },
                    { label: 'Malay Translation', value: 'malay-translation' },
                    { label: 'French Translation', value: 'french-translation' },
                    { label: 'Portuguese Translation', value: 'portuguese-translation' },
                    { label: 'Russian Translation', value: 'russian-translation' },
                    { label: 'Spanish Translation', value: 'spanish-translation' },
                    { label: 'Chinese Novel', value: 'chinese' },
                    { label: 'Japanese Novel', value: 'japanese' },
                    { label: 'Korean Novel', value: 'korean' },
                    { label: 'Action', value: 'action' },
                    { label: 'Adventure', value: 'adventure' },
                    { label: 'BG', value: 'bg' },
                    { label: 'BL', value: 'bl' },
                    { label: 'Comedy', value: 'comedy' },
                    { label: 'Drama', value: 'drama' },
                    { label: 'Fantasy', value: 'fantasy' },
                    { label: 'GL', value: 'gl' },
                    { label: 'Harem', value: 'harem' },
                    { label: 'Historical', value: 'historical' },
                    { label: 'Horror', value: 'horror' },
                    { label: 'Isekai', value: 'isekai' },
                    { label: 'Mature', value: 'mature' },
                    { label: 'Modern', value: 'modern' },
                    { label: 'Mystery', value: 'mystery' },
                    { label: 'Psychological', value: 'psychological' },
                    { label: 'Rebirth', value: 'rebirth' },
                    { label: 'Romance', value: 'romance' },
                    { label: 'School Life', value: 'school-life' },
                    { label: 'Sci-fi', value: 'sci-fi' },
                    { label: 'Slice of Life', value: 'slice-of-life' },
                    { label: 'Supernatural', value: 'supernatural' },
                    { label: 'Tragedy', value: 'tragedy' },
                    { label: 'Transmigration', value: 'transmigration' },
                    { label: 'Wuxia', value: 'wuxia' },
                    { label: 'Xianxia', value: 'xianxia' },
                    { label: 'Xuanhuan', value: 'xuanhuan' },
                ],
                type: 'Checkbox',
            },
            genreCondition: {
                label: 'Kondisi genre',
                value: '',
                options: [
                    { label: 'OR (salah satu genre terpilih)', value: '' },
                    { label: 'AND (semua genre terpilih)', value: '1' },
                ],
                type: 'Picker',
            },
            status: {
                label: 'Status novel',
                value: [],
                options: [
                    { label: 'OnGoing', value: 'on-going' },
                    { label: 'Completed', value: 'end' },
                    { label: 'Canceled', value: 'canceled' },
                    { label: 'On Hold', value: 'on-hold' },
                    { label: 'Upcoming', value: 'upcoming' },
                ],
                type: 'Checkbox',
            },
        };
    }
    // ---------------------------------------------------------------------
    // Helpers
    // ---------------------------------------------------------------------
    GakaholicPlugin.prototype.abs = function (url) {
        if (!url)
            return '';
        if (/^https?:\/\//i.test(url))
            return url;
        if (url.startsWith('//'))
            return 'https:' + url;
        return this.site + (url.startsWith('/') ? '' : '/') + url;
    };
    GakaholicPlugin.prototype.toPath = function (url) {
        return url.replace(/^https?:\/\/[^/]+/i, '');
    };
    GakaholicPlugin.prototype.imgSrc = function (img) {
        var candidates = [
            img.attr('data-src'),
            img.attr('data-lazy-src'),
            img.attr('src'),
        ];
        for (var _i = 0, candidates_1 = candidates; _i < candidates_1.length; _i++) {
            var c = candidates_1[_i];
            if (c && !c.startsWith('data:'))
                return this.abs(c.trim());
        }
        return undefined;
    };
    Object.defineProperty(GakaholicPlugin.prototype, "requestHeaders", {
        // Header "browser" seperti plugin Inaholic (situs satu keluarga): bot-check
        // Cloudflare menolak Accept wildcard bawaan fetchApi. User-Agent aplikasi
        // sengaja tidak diubah supaya cookie hasil verifikasi WebView tetap cocok.
        get: function () {
            return {
                Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                'Accept-Language': 'en-US,en;q=0.9',
            };
        },
        enumerable: false,
        configurable: true
    });
    GakaholicPlugin.prototype.requestOnce = function (url, init, browserHeaders) {
        return __awaiter(this, void 0, void 0, function () {
            var opts, res, html, titleMatch, title, mitigated, blocked;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        opts = __assign(__assign({}, (init || {})), { headers: __assign(__assign({}, (browserHeaders ? this.requestHeaders : {})), ((init && init.headers) || {})) });
                        return [4 /*yield*/, (0, fetch_1.fetchApi)(url, opts)];
                    case 1:
                        res = _a.sent();
                        if (!(res.status === 429 || res.status >= 500)) return [3 /*break*/, 4];
                        return [4 /*yield*/, new Promise(function (resolve) { return setTimeout(resolve, 2000); })];
                    case 2:
                        _a.sent();
                        return [4 /*yield*/, (0, fetch_1.fetchApi)(url, opts)];
                    case 3:
                        res = _a.sent();
                        _a.label = 4;
                    case 4: return [4 /*yield*/, res.text()];
                    case 5:
                        html = _a.sent();
                        titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
                        title = titleMatch ? titleMatch[1].trim() : '';
                        mitigated = res.headers && res.headers.get ? res.headers.get('cf-mitigated') : null;
                        blocked = !SITE_CONTENT.test(html) &&
                            (res.status === 403 ||
                                res.status === 503 ||
                                mitigated === 'challenge' ||
                                BLOCKED_TITLES.test(title) ||
                                html.includes('_cf_chl_opt'));
                        return [2 /*return*/, { res: res, html: html, title: title, blocked: blocked }];
                }
            });
        });
    };
    /**
     * Ambil HTML halaman. Kalau terdeteksi diblokir Cloudflare, coba sekali lagi
     * dengan header bawaan fetchApi sebelum melempar pesan WebView.
     * allowNotOk=true: status 404 dst. dikembalikan apa adanya (halaman melewati
     * akhir daftar), supaya hasilnya cukup kosong, bukan error.
     */
    GakaholicPlugin.prototype.getHtml = function (url, init, allowNotOk) {
        return __awaiter(this, void 0, Promise, function () {
            var attempt, retry;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4 /*yield*/, this.requestOnce(url, init, true)];
                    case 1:
                        attempt = _a.sent();
                        if (!attempt.blocked) return [3 /*break*/, 3];
                        return [4 /*yield*/, this.requestOnce(url, init, false)];
                    case 2:
                        retry = _a.sent();
                        if (!retry.blocked)
                            attempt = retry;
                        _a.label = 3;
                    case 3:
                        if (attempt.blocked) {
                            throw new Error(blockedMessage(attempt.res.status, attempt.title));
                        }
                        if (!attempt.res.ok && !allowNotOk && !SITE_CONTENT.test(attempt.html)) {
                            throw new Error('Gakaholic tidak bisa dijangkau (' + attempt.res.status + '), coba lagi.');
                        }
                        return [2 /*return*/, attempt.html];
                }
            });
        });
    };
    /**
     * Cover diambil lewat fetchApi lalu diubah jadi data URI, karena gambar
     * langsung dari situs sering ditolak Cloudflare saat dimuat tanpa cookie
     * (cara yang sama dipakai plugin Inaholic). Gagal / lambat → pakai URL asli.
     */
    GakaholicPlugin.prototype.coverAsDataUri = function (url) {
        return __awaiter(this, void 0, Promise, function () {
            var timeout, controller_1, res, blob_1, e_1;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        if (!url || !url.startsWith('http'))
                            return [2 /*return*/, url];
                        timeout = null;
                        _a.label = 1;
                    case 1:
                        _a.trys.push([1, 5, 6, 7]);
                        controller_1 = typeof AbortController !== 'undefined' ? new AbortController() : null;
                        timeout = controller_1 ? setTimeout(function () { return controller_1.abort(); }, 4000) : null;
                        return [4 /*yield*/, (0, fetch_1.fetchApi)(url, __assign({ headers: this.requestHeaders }, (controller_1 ? { signal: controller_1.signal } : {})))];
                    case 2:
                        res = _a.sent();
                        if (!res.ok)
                            return [2 /*return*/, url];
                        return [4 /*yield*/, res.blob()];
                    case 3:
                        blob_1 = _a.sent();
                        return [4 /*yield*/, new Promise(function (resolve) {
                                var FR = typeof FileReader !== 'undefined'
                                    ? FileReader
                                    : globalThis.FileReader;
                                if (!FR)
                                    return resolve(url);
                                var fr = new FR();
                                fr.onloadend = function () {
                                    return resolve(typeof fr.result === 'string' ? fr.result : url);
                                };
                                fr.onerror = function () { return resolve(url); };
                                fr.readAsDataURL(blob_1);
                            })];
                    case 4: return [2 /*return*/, _a.sent()];
                    case 5:
                        e_1 = _a.sent();
                        return [2 /*return*/, url];
                    case 6:
                        if (timeout)
                            clearTimeout(timeout);
                        return [7 /*endfinally*/];
                    case 7: return [2 /*return*/];
                }
            });
        });
    };
    GakaholicPlugin.prototype.resolveCovers = function (novels) {
        return __awaiter(this, void 0, Promise, function () {
            var _this = this;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4 /*yield*/, Promise.all(novels.map(function (novel) { return __awaiter(_this, void 0, void 0, function () {
                            var _a;
                            return __generator(this, function (_b) {
                                switch (_b.label) {
                                    case 0:
                                        if (!(novel.cover && novel.cover.startsWith('http'))) return [3 /*break*/, 2];
                                        _a = novel;
                                        return [4 /*yield*/, this.coverAsDataUri(novel.cover)];
                                    case 1:
                                        _a.cover = _b.sent();
                                        _b.label = 2;
                                    case 2: return [2 /*return*/];
                                }
                            });
                        }); }))];
                    case 1:
                        _a.sent();
                        return [2 /*return*/, novels];
                }
            });
        });
    };
    GakaholicPlugin.prototype.parseDate = function (raw) {
        var text = (raw || '').replace(/\s+/g, ' ').trim().toLowerCase();
        if (!text)
            return undefined;
        // "October 19, 2026"
        var abs = text.match(/([a-z]+)\s+(\d{1,2}),?\s+(\d{4})/);
        if (abs && MONTHS[abs[1]] !== undefined) {
            return new Date(Date.UTC(Number(abs[3]), MONTHS[abs[1]], Number(abs[2]))).toISOString();
        }
        // "60 minutes ago", "3 days ago", "an hour ago"
        var rel = text.match(/(\d+|an?)\s+(second|minute|min|hour|day|week|month|year)s?\s+ago/);
        if (rel) {
            var n = /^an?$/.test(rel[1]) ? 1 : Number(rel[1]);
            var unit = {
                second: 1000,
                minute: 60000,
                min: 60000,
                hour: 3600000,
                day: 86400000,
                week: 604800000,
                month: 2592000000,
                year: 31536000000,
            };
            return new Date(Date.now() - n * unit[rel[2]]).toISOString();
        }
        return undefined;
    };
    GakaholicPlugin.prototype.mapStatus = function (raw) {
        var s = (raw || '').toLowerCase().replace(/[\s_-]/g, '');
        if (s.includes('ongoing'))
            return novelStatus_1.NovelStatus.Ongoing;
        if (s.includes('complete') || s === 'end')
            return novelStatus_1.NovelStatus.Completed;
        if (s.includes('hold') || s.includes('hiatus'))
            return novelStatus_1.NovelStatus.OnHiatus;
        if (s.includes('cancel') || s.includes('drop'))
            return novelStatus_1.NovelStatus.Cancelled;
        return novelStatus_1.NovelStatus.Unknown;
    };
    GakaholicPlugin.prototype.parseNovelList = function (html, selector) {
        var _this = this;
        var $ = (0, cheerio_1.load)(html);
        var novels = [];
        var seen = new Set();
        $(selector).each(function (_, el) {
            var item = $(el);
            var link = item.find('.post-title a').first();
            var href = link.attr('href');
            var name = link.text().replace(/\s+/g, ' ').trim();
            if (!href || !name)
                return;
            var path = _this.toPath(href);
            if (seen.has(path))
                return;
            seen.add(path);
            novels.push({
                name: name,
                path: path,
                cover: _this.imgSrc(item.find('img').first()),
            });
        });
        return novels;
    };
    // ---------------------------------------------------------------------
    // Telusur / populer
    // ---------------------------------------------------------------------
    GakaholicPlugin.prototype.popularNovels = function (pageNo_1, _a) {
        return __awaiter(this, arguments, Promise, function (pageNo, _b) {
            var order, genres, statuses, op, useAdvancedSearch, url, selector, query, _i, genres_1, g, _c, statuses_1, st, html;
            var _d, _e, _f, _j, _k;
            var showLatestNovels = _b.showLatestNovels, filters = _b.filters;
            return __generator(this, function (_l) {
                switch (_l.label) {
                    case 0:
                        order = showLatestNovels
                            ? 'latest'
                            : ((_d = filters === null || filters === void 0 ? void 0 : filters.order) === null || _d === void 0 ? void 0 : _d.value) || 'trending';
                        genres = ((_e = filters === null || filters === void 0 ? void 0 : filters.genre) === null || _e === void 0 ? void 0 : _e.value) || [];
                        statuses = ((_f = filters === null || filters === void 0 ? void 0 : filters.status) === null || _f === void 0 ? void 0 : _f.value) || [];
                        op = (_k = (_j = filters === null || filters === void 0 ? void 0 : filters.genreCondition) === null || _j === void 0 ? void 0 : _j.value) !== null && _k !== void 0 ? _k : '';
                        useAdvancedSearch = !showLatestNovels && (genres.length > 0 || statuses.length > 0);
                        if (useAdvancedSearch) {
                            query = '?s=&post_type=wp-manga';
                            for (_i = 0, genres_1 = genres; _i < genres_1.length; _i++) {
                                g = genres_1[_i];
                                query += '&genre%5B%5D=' + encodeURIComponent(g);
                            }
                            query += '&op=' + op + '&author=&artist=&release=';
                            for (_c = 0, statuses_1 = statuses; _c < statuses_1.length; _c++) {
                                st = statuses_1[_c];
                                query += '&status%5B%5D=' + encodeURIComponent(st);
                            }
                            query += '&m_orderby=' + order;
                            url = this.site + (pageNo > 1 ? "/page/".concat(pageNo, "/") : '/') + query;
                            selector = '.c-tabs-item__content';
                        }
                        else {
                            url =
                                this.site +
                                    '/novel/' +
                                    (pageNo > 1 ? "page/".concat(pageNo, "/") : '') +
                                    '?m_orderby=' +
                                    order;
                            selector = '.page-item-detail';
                        }
                        return [4 /*yield*/, this.getHtml(url, undefined, pageNo > 1)];
                    case 1:
                        html = _l.sent();
                        return [2 /*return*/, this.resolveCovers(this.parseNovelList(html, selector))];
                }
            });
        });
    };
    GakaholicPlugin.prototype.searchNovels = function (searchTerm, pageNo) {
        return __awaiter(this, void 0, Promise, function () {
            var url, html;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        url = this.site +
                            (pageNo > 1 ? "/page/".concat(pageNo, "/") : '/') +
                            '?s=' +
                            encodeURIComponent(searchTerm) +
                            '&post_type=wp-manga';
                        return [4 /*yield*/, this.getHtml(url, undefined, true)];
                    case 1:
                        html = _a.sent();
                        return [2 /*return*/, this.resolveCovers(this.parseNovelList(html, '.c-tabs-item__content'))];
                }
            });
        });
    };
    // ---------------------------------------------------------------------
    // Detail novel + daftar bab
    // ---------------------------------------------------------------------
    GakaholicPlugin.prototype.parseNovel = function (novelPath) {
        return __awaiter(this, void 0, Promise, function () {
            var novelUrl, html, $, novel, genres, addGenres, summary, summaryText, chapterItems, $chapters, extra, _a;
            var _this = this;
            return __generator(this, function (_b) {
                switch (_b.label) {
                    case 0:
                        novelUrl = this.abs(novelPath);
                        return [4 /*yield*/, this.getHtml(novelUrl)];
                    case 1:
                        html = _b.sent();
                        $ = (0, cheerio_1.load)(html);
                        $('.post-title h1 .manga-title-badges').remove();
                        $('.post-title h1 span').remove();
                        novel = {
                            path: novelPath,
                            name: $('.post-title h1').first().text().replace(/\s+/g, ' ').trim() || 'Untitled',
                            cover: this.imgSrc($('.summary_image img').first()),
                            status: novelStatus_1.NovelStatus.Unknown,
                        };
                        genres = [];
                        addGenres = function (list) {
                            for (var _i = 0, list_1 = list; _i < list_1.length; _i++) {
                                var g = list_1[_i];
                                if (g && !genres.includes(g))
                                    genres.push(g);
                            }
                        };
                        $('.post-content_item').each(function (_, el) {
                            var item = $(el);
                            var label = item
                                .find('.summary-heading')
                                .first()
                                .text()
                                .replace(/\s+/g, ' ')
                                .trim()
                                .toLowerCase();
                            var content = item.find('.summary-content').first();
                            var text = content.text().replace(/\s+/g, ' ').trim();
                            var links = content
                                .find('a')
                                .map(function (__, a) { return $(a).text().replace(/\s+/g, ' ').trim(); })
                                .get()
                                .filter(function (t) { return t; });
                            switch (label) {
                                case 'author':
                                case 'authors':
                                    novel.author = links.length ? links.join(', ') : text;
                                    break;
                                case 'team':
                                case 'artist':
                                case 'artists':
                                    novel.artist = links.length ? links.join(', ') : text;
                                    break;
                                case 'genre':
                                case 'genres':
                                case 'tags':
                                    addGenres(links.length ? links : text.split(','));
                                    break;
                                case 'novel':
                                case 'novel status':
                                case 'status':
                                    novel.status = _this.mapStatus(text);
                                    break;
                                default:
                                    break;
                            }
                        });
                        if (genres.length)
                            novel.genres = genres.map(function (g) { return g.trim(); }).join(', ');
                        summary = $('.description-summary .summary__content').first();
                        summary.find('br').replaceWith('\n');
                        summary.find('p, div, li').each(function (_, p) {
                            $(p).append('\n');
                        });
                        summaryText = summary
                            .text()
                            .replace(/[ \t]+\n/g, '\n')
                            .replace(/\n{3,}/g, '\n\n')
                            .trim();
                        if (summaryText)
                            novel.summary = summaryText;
                        chapterItems = $('li.wp-manga-chapter');
                        $chapters = $;
                        if (!!chapterItems.length) return [3 /*break*/, 3];
                        return [4 /*yield*/, this.fetchChaptersAjax(novelUrl, $('#manga-chapters-holder').attr('data-id') || '')];
                    case 2:
                        extra = _b.sent();
                        if (extra) {
                            $chapters = (0, cheerio_1.load)(extra);
                            chapterItems = $chapters('li.wp-manga-chapter');
                        }
                        _b.label = 3;
                    case 3:
                        novel.chapters = this.parseChapterList($chapters, chapterItems, novelPath);
                        if (!novel.cover) return [3 /*break*/, 5];
                        _a = novel;
                        return [4 /*yield*/, this.coverAsDataUri(novel.cover)];
                    case 4:
                        _a.cover = _b.sent();
                        _b.label = 5;
                    case 5: return [2 /*return*/, novel];
                }
            });
        });
    };
    GakaholicPlugin.prototype.fetchChaptersAjax = function (novelUrl, novelId) {
        return __awaiter(this, void 0, Promise, function () {
            var headers, html, e_2, html, e_3;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        headers = {
                            'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                            'X-Requested-With': 'XMLHttpRequest',
                            Referer: novelUrl,
                        };
                        _a.label = 1;
                    case 1:
                        _a.trys.push([1, 3, , 4]);
                        return [4 /*yield*/, this.getHtml(novelUrl.replace(/\/?$/, '/') + 'ajax/chapters/', { method: 'POST', headers: headers }, true)];
                    case 2:
                        html = _a.sent();
                        if (html.includes('wp-manga-chapter'))
                            return [2 /*return*/, html];
                        return [3 /*break*/, 4];
                    case 3:
                        e_2 = _a.sent();
                        return [3 /*break*/, 4];
                    case 4:
                        if (!novelId) return [3 /*break*/, 8];
                        _a.label = 5;
                    case 5:
                        _a.trys.push([5, 7, , 8]);
                        return [4 /*yield*/, this.getHtml(this.site + '/wp-admin/admin-ajax.php', {
                                method: 'POST',
                                headers: headers,
                                body: 'action=manga_get_chapters&manga=' + encodeURIComponent(novelId),
                            }, true)];
                    case 6:
                        html = _a.sent();
                        if (html.includes('wp-manga-chapter'))
                            return [2 /*return*/, html];
                        return [3 /*break*/, 8];
                    case 7:
                        e_3 = _a.sent();
                        return [3 /*break*/, 8];
                    case 8: return [2 /*return*/, undefined];
                }
            });
        });
    };
    GakaholicPlugin.prototype.parseChapterList = function ($, items, novelPath) {
        var _this = this;
        var chapters = [];
        var seen = new Set();
        var novelBase = novelPath.replace(/\/?$/, '/');
        items.each(function (index, el) {
            var li = $(el);
            var a = li.find('a').first();
            var title = a.text().replace(/\s+/g, ' ').trim();
            var href = (a.attr('href') || '').trim();
            var hasRealLink = !!href && !href.endsWith('#') && href !== '#';
            // Bab terkunci tetap ditampilkan (dengan gembok), tidak disembunyikan.
            var locked = false;
            if (!hasRealLink) {
                locked = true;
            }
            else if (!li.hasClass('free-chap')) {
                var coin = li.find('.coin').first();
                locked =
                    /premium|locked/i.test(li.attr('class') || '') ||
                        li.find('.fa-lock, .fa-coins').length > 0 ||
                        (coin.length > 0 && !coin.hasClass('free'));
            }
            var path = hasRealLink ? _this.toPath(href) : novelBase + LOCKED_PATH_MARK + index;
            if (seen.has(path))
                path = path + LOCKED_PATH_MARK + index;
            seen.add(path);
            chapters.push({
                name: (locked ? LOCK_PREFIX : '') + (title || 'Chapter ' + (index + 1)),
                path: path,
                releaseTime: _this.parseDate(li.find('.chapter-release-date').first().text()),
            });
        });
        // Situs menampilkan bab terbaru di atas; LNReader butuh urutan lama → baru.
        chapters.reverse();
        chapters.forEach(function (ch, i) {
            ch.chapterNumber = i + 1;
        });
        return chapters;
    };
    // ---------------------------------------------------------------------
    // Isi bab
    // ---------------------------------------------------------------------
    GakaholicPlugin.prototype.parseChapter = function (chapterPath) {
        return __awaiter(this, void 0, Promise, function () {
            var html, $, selectors, content, _i, selectors_1, sel, found, lockedHint;
            var _this = this;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        if (chapterPath.includes(LOCKED_PATH_MARK))
                            return [2 /*return*/, LOCKED_HTML];
                        return [4 /*yield*/, this.getHtml(this.abs(chapterPath))];
                    case 1:
                        html = _a.sent();
                        $ = (0, cheerio_1.load)(html);
                        selectors = [
                            '.reading-content .text-left',
                            '.text-left',
                            '.reading-content',
                            '#chapter-content',
                            '.entry-content',
                        ];
                        content = $('');
                        for (_i = 0, selectors_1 = selectors; _i < selectors_1.length; _i++) {
                            sel = selectors_1[_i];
                            found = $(sel).first();
                            if (found.length && found.text().trim().length > 0) {
                                content = found;
                                break;
                            }
                        }
                        if (!content.length) {
                            lockedHint = /premium-block|chapter-locked|unlock this chapter|locked chapter|login to read/i.test(html);
                            if (lockedHint)
                                return [2 /*return*/, LOCKED_HTML];
                            return [2 /*return*/, ('<p>Isi bab tidak ditemukan. Situs mungkin mengubah tampilannya ' +
                                    'atau bab ini memerlukan login. Coba buka lewat WebView.</p>')];
                        }
                        content
                            .find('script, style, noscript, iframe, ins, .adsbygoogle, [class*="code-block"], .ads, .chapter-warning')
                            .remove();
                        content.find('img').each(function (_, img) {
                            var el = $(img);
                            var real = el.attr('data-src') || el.attr('data-lazy-src');
                            if (real)
                                el.attr('src', _this.abs(real));
                        });
                        return [2 /*return*/, content.html() || ''];
                }
            });
        });
    };
    return GakaholicPlugin;
}());
exports.default = new GakaholicPlugin();
