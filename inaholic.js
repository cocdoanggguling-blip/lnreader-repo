/*
 * Inaholic (foxaholic.com) - disalin dari LNReader/lnreader-plugins (multisrc Madara, lisensi MIT) lalu dimodifikasi.
 * Copyright (c) 2021 Rajarshee Chatterjee
 * 1.0.1: tambah filter Tag (arsip /tag/<slug>/ situs).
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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.MadaraPlugin = void 0;
var fetch_1 = require("@libs/fetch");
var cheerio_1 = require("cheerio");
var novelStatus_1 = require("@libs/novelStatus");
var dayjs_1 = __importDefault(require("dayjs"));
var storage_1 = require("@libs/storage");
var blockedMessage = function (status) {
    return "Inaholic diblokir Cloudflare (".concat(status, "). Tekan tombol WebView, selesaikan verifikasi sampai situs tampil, kembali, lalu muat ulang.");
};
var SECOND_REGEX = /detik|segundo|second|วินาที/i;
var MINUTE_REGEX = /menit|dakika|min|minute|minuto|นาที|دقائق/i;
var HOUR_REGEX = /jam|saat|heure|hora|hour|ชั่วโมง|giờ|ore|ساعة|小时/i;
var DAY_REGEX = /hari|gün|jour|día|dia|day|วัน|ngày|giorni|أيام|天/i;
var WEEK_REGEX = /week|semana/i;
var MONTH_REGEX = /month|mes/i;
var YEAR_REGEX = /year|año/i;
var REVERSE_ALPHA = 'zyxwvutsrqponmlkjihgfedcbaZYXWVUTSRQPONMLKJIHGFEDCBA';
var FORWARD_ALPHA = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
var MadaraPlugin = /** @class */ (function () {
    function MadaraPlugin(metadata) {
        var _this = this;
        var _a, _b;
        this.hideLocked = storage_1.storage.get('hideLocked');
        this.dateCache = new Map();
        this.parseData = function (date) {
            var _a;
            var cached = _this.dateCache.get(date);
            if (cached !== undefined)
                return cached;
            if (_this.dateCache.size > 2000)
                _this.dateCache.clear();
            var dayJSDate = (0, dayjs_1.default)(); // today
            var timeAgo = ((_a = date.match(/\d+/)) === null || _a === void 0 ? void 0 : _a[0]) || '';
            var timeAgoInt = parseInt(timeAgo, 10);
            if (!timeAgo) {
                _this.dateCache.set(date, date);
                return date; // there is no number!
            }
            var result;
            if (SECOND_REGEX.test(date)) {
                result = dayJSDate.subtract(timeAgoInt, 'second').format('LL');
            }
            else if (MINUTE_REGEX.test(date)) {
                result = dayJSDate.subtract(timeAgoInt, 'minute').format('LL');
            }
            else if (HOUR_REGEX.test(date)) {
                result = dayJSDate.subtract(timeAgoInt, 'hours').format('LL');
            }
            else if (DAY_REGEX.test(date)) {
                result = dayJSDate.subtract(timeAgoInt, 'days').format('LL');
            }
            else if (WEEK_REGEX.test(date)) {
                result = dayJSDate.subtract(timeAgoInt, 'week').format('LL');
            }
            else if (MONTH_REGEX.test(date)) {
                result = dayJSDate.subtract(timeAgoInt, 'month').format('LL');
            }
            else if (YEAR_REGEX.test(date)) {
                result = dayJSDate.subtract(timeAgoInt, 'year').format('LL');
            }
            else {
                var parsed = (0, dayjs_1.default)(date);
                var formatted = parsed.format('LL');
                result = formatted !== 'Invalid Date' ? formatted : date;
            }
            _this.dateCache.set(date, result);
            return result;
        };
        this.id = metadata.id;
        this.name = metadata.sourceName;
        this.icon = "multisrc/madara/".concat(metadata.id.toLowerCase(), "/icon.png");
        this.site = metadata.sourceSite;
        var versionIncrements = ((_a = metadata.options) === null || _a === void 0 ? void 0 : _a.versionIncrements) || 0;
        this.version = "1.0.".concat(versionIncrements);
        this.options = metadata.options;
        this.filters = metadata.filters;
        if ((_b = this.options) === null || _b === void 0 ? void 0 : _b.hasLocked) {
            this.pluginSettings = {
                hideLocked: {
                    value: '',
                    label: 'Hide locked chapters',
                    type: 'Switch',
                },
            };
        }
    }
    Object.defineProperty(MadaraPlugin.prototype, "requestHeaders", {
        // Opt-in for sites whose bot check rejects fetchApi's wildcard Accept
        // headers (e.g. lovelyblossoms.com, see #2599). The app's User-Agent is
        // left untouched so WebView clearance cookies still match.
        get: function () {
            var _a;
            if (!((_a = this.options) === null || _a === void 0 ? void 0 : _a.browserHeaders))
                return undefined;
            return {
                'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                'Accept-Language': 'en-US,en;q=0.9',
            };
        },
        enumerable: false,
        configurable: true
    });
    MadaraPlugin.prototype.translateDragontea = function (text) {
        var _a;
        if (this.id !== 'dragontea')
            return text;
        var $ = (0, cheerio_1.load)(((_a = text
            .html()) === null || _a === void 0 ? void 0 : _a.replace('\n', '').replace(/<br\s*\/?>/g, '\n')) || '');
        text.html($.html());
        text
            .find('*')
            .addBack()
            .contents()
            .filter(function (_, el) { return el.nodeType === 3; })
            .each(function (_, el) {
            var $el = $(el);
            var translated = $el
                .text()
                .normalize('NFD')
                .split('')
                .map(function (char) {
                var base = char.normalize('NFC');
                var idx = FORWARD_ALPHA.indexOf(base);
                return idx >= 0
                    ? REVERSE_ALPHA[idx] + char.slice(base.length)
                    : char;
            })
                .join('');
            $el.replaceWith(translated.replace('\n', '<br>'));
        });
        return text;
    };
    MadaraPlugin.prototype.getHostname = function (url) {
        url = url.split('/')[2];
        var url_parts = url.split('.');
        url_parts.pop(); // remove TLD
        return url_parts.join('.');
    };
    MadaraPlugin.prototype.getCheerio = function (url, search) {
        return __awaiter(this, void 0, void 0, function () {
            var r, text, titleMatch, title, offSite;
            var _a;
            return __generator(this, function (_b) {
                switch (_b.label) {
                    case 0: return [4 /*yield*/, (0, fetch_1.fetchApi)(url, { headers: this.requestHeaders })];
                    case 1:
                        r = _b.sent();
                        if (!(r.status === 429 || r.status >= 500)) return [3 /*break*/, 4];
                        return [4 /*yield*/, new Promise(function (resolve) { return setTimeout(resolve, 2000); })];
                    case 2:
                        _b.sent();
                        return [4 /*yield*/, (0, fetch_1.fetchApi)(url, { headers: this.requestHeaders })];
                    case 3:
                        r = _b.sent();
                        _b.label = 4;
                    case 4: return [4 /*yield*/, r.text()];
                    case 5:
                        text = _b.sent();
                        titleMatch = text.match(/<title[^>]*>([^<]+)<\/title>/i);
                        title = titleMatch ? titleMatch[1].trim() : '';
                        offSite = !!r.url && !/^https?:\/\/([^/]+\.)?foxaholic\.com(\/|$)/i.test(r.url);
                        if (r.status === 403 ||
                            ((_a = r.headers) === null || _a === void 0 ? void 0 : _a.get('cf-mitigated')) === 'challenge' ||
                            offSite ||
                            title == 'Bot Verification' ||
                            title == 'You are being redirected...' ||
                            title == 'Un instant...' ||
                            title == 'Just a moment...' ||
                            title == 'Redirecting...')
                            throw new Error(blockedMessage(r.status));
                        if (!r.ok && search != true)
                            throw new Error('Inaholic tidak bisa dijangkau (' + r.status + '), coba lagi.');
                        return [2 /*return*/, (0, cheerio_1.load)(text)];
                }
            });
        });
    };
    MadaraPlugin.prototype.extractCover = function (image) {
        var _a, _b, _c;
        var candidates = [
            image.attr('data-lazy-src'),
            image.attr('data-src'),
            image.attr('data-cfsrc'),
            (_a = image.attr('data-srcset')) === null || _a === void 0 ? void 0 : _a.split(' ')[0],
            (_b = image.attr('data-lazy-srcset')) === null || _b === void 0 ? void 0 : _b.split(' ')[0],
            (_c = image.attr('srcset')) === null || _c === void 0 ? void 0 : _c.split(' ')[0],
            image.attr('src'),
        ];
        for (var _i = 0, candidates_1 = candidates; _i < candidates_1.length; _i++) {
            var candidate = candidates_1[_i];
            if (candidate && !candidate.includes('dflazy')) {
                return candidate;
            }
        }
        return undefined;
    };
    MadaraPlugin.prototype.parseNovels = function (loadedCheerio) {
        var _this = this;
        var novels = [];
        loadedCheerio('.manga-title-badges').remove();
        loadedCheerio('.page-item-detail, .c-tabs-item__content').each(function (index, element) {
            var $el = loadedCheerio(element);
            var $title = $el.find('.post-title');
            var novelName = $title.text().trim();
            var novelUrl = $title.find('a').attr('href') || '';
            if (!novelName || !novelUrl)
                return;
            var novelCover = _this.extractCover($el.find('img'));
            var novel = {
                name: novelName,
                cover: novelCover,
                path: novelUrl.replace(/https?:\/\/.*?\//, ''),
            };
            novels.push(novel);
        });
        return novels;
    };
    MadaraPlugin.prototype.resolveCoverAsDataUri = function (url) {
        return __awaiter(this, void 0, void 0, function () {
            var timeout, controller_1, res, blob_1, _a;
            return __generator(this, function (_b) {
                switch (_b.label) {
                    case 0:
                        if (!url || !url.startsWith('http') || url.startsWith('data:'))
                            return [2 /*return*/, url];
                        timeout = null;
                        _b.label = 1;
                    case 1:
                        _b.trys.push([1, 5, 6, 7]);
                        controller_1 = typeof AbortController !== 'undefined' ? new AbortController() : null;
                        timeout = controller_1 ? setTimeout(function () { return controller_1.abort(); }, 4000) : null;
                        return [4 /*yield*/, (0, fetch_1.fetchApi)(url, __assign({ headers: this.requestHeaders }, (controller_1 ? { signal: controller_1.signal } : {})))];
                    case 2:
                        res = _b.sent();
                        if (!res.ok)
                            return [2 /*return*/, url];
                        return [4 /*yield*/, res.blob()];
                    case 3:
                        blob_1 = _b.sent();
                        return [4 /*yield*/, new Promise(function (resolve) {
                                var FileReaderClass = typeof FileReader !== 'undefined'
                                    ? FileReader
                                    : globalThis
                                        .FileReader;
                                if (!FileReaderClass)
                                    return resolve(url);
                                var fr = new FileReaderClass();
                                fr.onloadend = function () {
                                    if (typeof fr.result === 'string') {
                                        resolve(fr.result);
                                    }
                                    else {
                                        resolve(url);
                                    }
                                };
                                fr.onerror = function () { return resolve(url); };
                                fr.readAsDataURL(blob_1);
                            })];
                    case 4: return [2 /*return*/, _b.sent()];
                    case 5:
                        _a = _b.sent();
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
    MadaraPlugin.prototype.resolveNovelsCovers = function (novels) {
        return __awaiter(this, void 0, void 0, function () {
            var _this = this;
            var _a;
            return __generator(this, function (_b) {
                switch (_b.label) {
                    case 0:
                        if (!((_a = this.options) === null || _a === void 0 ? void 0 : _a.resolveCoverDataUri))
                            return [2 /*return*/, novels];
                        return [4 /*yield*/, Promise.all(novels.map(function (novel) { return __awaiter(_this, void 0, void 0, function () {
                                var _a;
                                return __generator(this, function (_b) {
                                    switch (_b.label) {
                                        case 0:
                                            if (!(novel.cover && novel.cover.startsWith('http'))) return [3 /*break*/, 2];
                                            _a = novel;
                                            return [4 /*yield*/, this.resolveCoverAsDataUri(novel.cover)];
                                        case 1:
                                            _a.cover = _b.sent();
                                            _b.label = 2;
                                        case 2: return [2 /*return*/];
                                    }
                                });
                            }); }))];
                    case 1:
                        _b.sent();
                        return [2 /*return*/, novels];
                }
            });
        });
    };
    MadaraPlugin.prototype.popularNovels = function (pageNo_1, _a) {
        return __awaiter(this, arguments, void 0, function (pageNo, _b) {
            var baseUrl, url, tagSlug, key, _i, _c, value, needsSearch, novels, order, $, error_1, $;
            var _d;
            var filters = _b.filters, showLatestNovels = _b.showLatestNovels;
            return __generator(this, function (_e) {
                switch (_e.label) {
                    case 0:
                        baseUrl = this.site.replace(/\/+$/, '');
                        url = "".concat(baseUrl, "/page/").concat(pageNo, "/?s=&post_type=wp-manga");
                        if (!filters)
                            filters = this.filters || {};
                        // Filter Tag: dibuka lewat halaman arsip tag situs (filter lain diabaikan).
                        tagSlug = this.toTagSlug(filters.tag && filters.tag.value);
                        if (tagSlug)
                            return [2 /*return*/, this.tagNovels(baseUrl, pageNo, tagSlug, showLatestNovels
                                    ? 'latest'
                                    : (filters.m_orderby && filters.m_orderby.value) || '')];
                        if (showLatestNovels)
                            url += '&m_orderby=latest';
                        for (key in filters) {
                            if (key === 'tag')
                                continue;
                            if (typeof filters[key].value === 'object')
                                for (_i = 0, _c = filters[key].value; _i < _c.length; _i++) {
                                    value = _c[_i];
                                    url += "&".concat(key, "=").concat(value);
                                }
                            else if (filters[key].value)
                                url += "&".concat(key, "=").concat(filters[key].value);
                        }
                        needsSearch = Object.keys(filters).some(function (key) {
                            var value = filters[key].value;
                            if (key === 'm_orderby' || key === 'tag')
                                return false;
                            return Array.isArray(value) ? value.length > 0 : !!value;
                        });
                        novels = [];
                        if (!!needsSearch) return [3 /*break*/, 4];
                        order = showLatestNovels
                            ? 'latest'
                            : ((_d = filters.m_orderby) === null || _d === void 0 ? void 0 : _d.value) || 'views';
                        _e.label = 1;
                    case 1:
                        _e.trys.push([1, 3, , 4]);
                        return [4 /*yield*/, this.getCheerio("".concat(baseUrl, "/novel/page/").concat(pageNo, "/?m_orderby=").concat(order), pageNo != 1)];
                    case 2:
                        $ = _e.sent();
                        novels = this.parseNovels($);
                        return [3 /*break*/, 4];
                    case 3:
                        error_1 = _e.sent();
                        novels = [];
                        return [3 /*break*/, 4];
                    case 4:
                        if (!!novels.length) return [3 /*break*/, 6];
                        return [4 /*yield*/, this.getCheerio(url, pageNo != 1)];
                    case 5:
                        $ = _e.sent();
                        novels = this.parseNovels($);
                        _e.label = 6;
                    case 6: return [4 /*yield*/, this.resolveNovelsCovers(novels)];
                    case 7: return [2 /*return*/, _e.sent()];
                }
            });
        });
    };
    // Ubah input filter Tag (nama, slug, atau URL tag) menjadi slug, mis. "Level System" -> "level-system".
    MadaraPlugin.prototype.toTagSlug = function (raw) {
        if (!raw || typeof raw !== 'string')
            return '';
        var text = raw.trim().toLowerCase();
        var fromUrl = text.match(/\/(?:novel-)?tag\/([^/?#]+)/);
        if (fromUrl)
            return fromUrl[1];
        return text
            .replace(/['\u2019`]/g, '')
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '');
    };
    // Daftar novel dari arsip tag: /tag/<slug>/ (situs utama), cadangan /novel-tag/<slug>/.
    // Tag yang tidak ada menghasilkan daftar kosong; blokir Cloudflare tetap dilempar sebagai error.
    MadaraPlugin.prototype.tagNovels = function (baseUrl, pageNo, slug, order) {
        var _this = this;
        var prefixes = ['/tag/', '/novel-tag/'];
        var query = order ? '?m_orderby=' + order : '';
        var attempt = function (i) {
            var url = baseUrl +
                prefixes[i] +
                encodeURIComponent(slug) +
                '/' +
                (pageNo > 1 ? 'page/' + pageNo + '/' : '') +
                query;
            return _this.getCheerio(url, pageNo != 1).then(function ($) {
                var novels = _this.parseNovels($);
                if (novels.length || i + 1 >= prefixes.length)
                    return novels;
                return attempt(i + 1);
            }, function (error) {
                if (error && /diblokir/.test(String(error.message)))
                    throw error;
                if (i + 1 < prefixes.length)
                    return attempt(i + 1);
                return [];
            });
        };
        return attempt(0).then(function (novels) { return _this.resolveNovelsCovers(novels); });
    };
    MadaraPlugin.prototype.parseNovel = function (novelPath) {
        return __awaiter(this, void 0, void 0, function () {
            var baseUrl, cleanPath, novelUrl, blocked, readChapters, loadedCheerio, initialChapterHtmlPromise, chapterEndpointUrl, novel, nhvStatus, nhvStatusMap, nhvRating, chapters, html, _a, $firstPage_1, pageLinks, maxPage, lastHref, queryIndex, queryTemplate, pageUrls, page, BATCH_SIZE, i, batch, batchResults, _i, batchResults_1, pageHtml, novelId, formData, defaultDate, parseChapterEl, volumeElements, outsideChapters_1, flatChapters_1;
            var _this = this;
            var _b, _c, _d;
            return __generator(this, function (_e) {
                switch (_e.label) {
                    case 0:
                        baseUrl = this.site.replace(/\/+$/, '');
                        cleanPath = novelPath.replace(/^\/+/, '');
                        novelUrl = novelPath.startsWith('http')
                            ? novelPath
                            : "".concat(baseUrl, "/").concat(cleanPath);
                        blocked = 0;
                        readChapters = function (res) {
                            if (res.ok)
                                return res.text();
                            blocked = res.status;
                            return Promise.resolve('');
                        };
                        initialChapterHtmlPromise = null;
                        chapterEndpointUrl = "".concat(novelUrl.replace(/\/+$/, ''), "/ajax/chapters/");
                        if (!((_b = this.options) === null || _b === void 0 ? void 0 : _b.useNewChapterEndpoint)) return [3 /*break*/, 2];
                        initialChapterHtmlPromise = (0, fetch_1.fetchApi)(chapterEndpointUrl, {
                            method: 'POST',
                            headers: this.requestHeaders,
                            referrer: novelUrl,
                        })
                            .then(readChapters)
                            .catch(function () { return ''; });
                        return [4 /*yield*/, Promise.all([
                                this.getCheerio(novelUrl, false),
                                initialChapterHtmlPromise,
                            ])];
                    case 1:
                        loadedCheerio = (_e.sent())[0];
                        return [3 /*break*/, 4];
                    case 2: return [4 /*yield*/, this.getCheerio(novelUrl, false)];
                    case 3:
                        loadedCheerio = _e.sent();
                        _e.label = 4;
                    case 4:
                        loadedCheerio('.manga-title-badges, #manga-title span').remove();
                        novel = {
                            path: novelPath,
                            name: loadedCheerio('.post-title h1').text().trim() ||
                                loadedCheerio('#manga-title h1').text().trim() ||
                                loadedCheerio('.manga-title').text().trim() ||
                                loadedCheerio('h1.nhv-novel-title').text().trim() ||
                                '',
                        };
                        novel.cover = this.extractCover(loadedCheerio('.summary_image > a > img'));
                        if (!novel.cover) {
                            novel.cover = this.extractCover(loadedCheerio('.nhv-novel-cover img'));
                        }
                        loadedCheerio('.post-content_item, .post-content').each(function () {
                            var detailName = loadedCheerio(this).find('h5').text().trim();
                            var detail = loadedCheerio(this).find('.summary-content') ||
                                loadedCheerio(this).find('.summary_content');
                            switch (detailName) {
                                case 'Genre(s)':
                                case 'Genre':
                                case 'Tags(s)':
                                case 'Tag(s)':
                                case 'Tags':
                                case 'Género(s)':
                                case 'Kategori':
                                case 'التصنيفات':
                                    if (novel.genres)
                                        novel.genres +=
                                            ', ' +
                                                detail
                                                    .find('a')
                                                    .map(function (i, el) { return loadedCheerio(el).text(); })
                                                    .get()
                                                    .join(', ');
                                    else
                                        novel.genres = detail
                                            .find('a')
                                            .map(function (i, el) { return loadedCheerio(el).text(); })
                                            .get()
                                            .join(', ');
                                    break;
                                case 'Author(s)':
                                case 'Author':
                                case 'Autor(es)':
                                case 'المؤلف':
                                case 'المؤلف (ين)':
                                    novel.author = detail.text().trim();
                                    break;
                                case 'Translator(s)':
                                case 'Translator':
                                case 'Translators':
                                    if (!novel.author)
                                        novel.author = detail.text().trim();
                                    break;
                                case 'Status':
                                case 'Novel':
                                case 'Estado':
                                case 'Durum':
                                    novel.status =
                                        detail.text().trim().includes('OnGoing') ||
                                            detail.text().trim().includes('مستمرة')
                                            ? novelStatus_1.NovelStatus.Ongoing
                                            : novelStatus_1.NovelStatus.Completed;
                                    break;
                                case 'Artist(s)':
                                    novel.artist = detail.text().trim();
                                    break;
                            }
                        });
                        // Fallback for the custom "NHV" theme (e.g. cenele.com), which renders
                        // novel pages without the classic Madara detail blocks. Every field is
                        // only filled when the selectors above left it empty, so sources on the
                        // classic theme keep their existing behaviour.
                        {
                            if (!novel.author)
                                novel.author =
                                    loadedCheerio('.nhv-novel-meta a[href*="cont-author"]')
                                        .first()
                                        .text()
                                        .trim() ||
                                        loadedCheerio('a[href*="cont-author"]').first().text().trim();
                            if (!novel.genres)
                                novel.genres = loadedCheerio('.nhv-novel-genres a')
                                    .map(function (i, el) { return loadedCheerio(el).text(); })
                                    .get()
                                    .join(', ');
                            nhvStatus = loadedCheerio('.nhv-novel-status')
                                .clone()
                                .children('span')
                                .remove()
                                .end()
                                .text()
                                .normalize('NFKC')
                                .split('')
                                .filter(function (ch) {
                                // Drop tatweel and Arabic diacritics.
                                var code = ch.charCodeAt(0);
                                return (code !== 0x640 &&
                                    code !== 0x670 &&
                                    !(code >= 0x64b && code <= 0x65f));
                            })
                                .join('')
                                .replace(/\s+/g, ' ')
                                .trim();
                            if (!novel.status && nhvStatus) {
                                nhvStatusMap = {
                                    مستمرة: novelStatus_1.NovelStatus.Ongoing,
                                    متوقفة: novelStatus_1.NovelStatus.OnHiatus,
                                    مكتملة: novelStatus_1.NovelStatus.Completed,
                                };
                                novel.status = (_c = nhvStatusMap[nhvStatus]) !== null && _c !== void 0 ? _c : novel.status;
                            }
                            if (!novel.rating) {
                                nhvRating = parseFloat(loadedCheerio('.nhv-simple-rating__avg').text().trim());
                                if (!isNaN(nhvRating))
                                    novel.rating = nhvRating;
                            }
                        }
                        // Checks for "Madara NovelHub" version
                        {
                            if (!novel.genres)
                                novel.genres = loadedCheerio('.genres-content').text().trim();
                            // An NHV page that carries a status label was handled above.
                            if (!novel.status && !loadedCheerio('.nhv-novel-status').text().trim())
                                novel.status = loadedCheerio('.manga-status')
                                    .text()
                                    .trim()
                                    .includes('OnGoing')
                                    ? novelStatus_1.NovelStatus.Ongoing
                                    : novelStatus_1.NovelStatus.Completed;
                            if (!novel.author)
                                novel.author = loadedCheerio('.manga-author a').text().trim();
                            if (!novel.rating)
                                novel.rating = parseFloat(loadedCheerio('.post-rating span').text().trim());
                        }
                        if (!novel.author)
                            novel.author = loadedCheerio('.manga-authors').text().trim();
                        loadedCheerio('div.summary__content .code-block,script,noscript').remove();
                        novel.summary =
                            this.translateDragontea(loadedCheerio('div.summary__content'))
                                .text()
                                .trim() ||
                                loadedCheerio('#tab-manga-about').text().trim() ||
                                loadedCheerio('.post-content_item h5:contains("Summary")')
                                    .next()
                                    .find('span')
                                    .map(function (i, el) { return loadedCheerio(el).text(); })
                                    .get()
                                    .join('\n\n')
                                    .trim() ||
                                loadedCheerio('.post-content_item h5:contains("Summary")')
                                    .next()
                                    .find('p')
                                    .map(function (i, el) { return loadedCheerio(el).text(); })
                                    .get()
                                    .join('\n\n')
                                    .trim() ||
                                loadedCheerio('.manga-summary p')
                                    .map(function (i, el) { return loadedCheerio(el).text(); })
                                    .get()
                                    .join('\n\n')
                                    .trim() ||
                                loadedCheerio('.manga-excerpt p')
                                    .map(function (i, el) { return loadedCheerio(el).text(); })
                                    .get()
                                    .join('\n\n')
                                    .trim() ||
                                loadedCheerio('.nhv-novel-synopsis p')
                                    .map(function (i, el) { return loadedCheerio(el).text(); })
                                    .get()
                                    .join('\n\n')
                                    .trim();
                        chapters = [];
                        html = '';
                        if (!((_d = this.options) === null || _d === void 0 ? void 0 : _d.useNewChapterEndpoint)) return [3 /*break*/, 14];
                        if (!initialChapterHtmlPromise) return [3 /*break*/, 6];
                        return [4 /*yield*/, initialChapterHtmlPromise];
                    case 5:
                        _a = _e.sent();
                        return [3 /*break*/, 7];
                    case 6:
                        _a = '';
                        _e.label = 7;
                    case 7:
                        html =
                            (_a) ||
                                '';
                        if (!!html) return [3 /*break*/, 9];
                        blocked = 0;
                        return [4 /*yield*/, (0, fetch_1.fetchApi)(chapterEndpointUrl, {
                                method: 'POST',
                                headers: this.requestHeaders,
                                referrer: novelUrl,
                            })
                                .then(readChapters)
                                .catch(function () { return ''; })];
                    case 8:
                        html = _e.sent();
                        _e.label = 9;
                    case 9:
                        $firstPage_1 = (0, cheerio_1.load)(html);
                        pageLinks = $firstPage_1('.pagination a[data-page]');
                        if (!(pageLinks.length > 0)) return [3 /*break*/, 13];
                        maxPage = Math.max.apply(Math, pageLinks
                            .map(function (_, el) {
                            return parseInt($firstPage_1(el).attr('data-page') || '1', 10);
                        })
                            .get());
                        lastHref = pageLinks.last().attr('href') || '';
                        queryIndex = lastHref.indexOf('?');
                        if (!(queryIndex !== -1)) return [3 /*break*/, 13];
                        queryTemplate = lastHref.slice(queryIndex).replace(/\d+$/, '');
                        pageUrls = [];
                        for (page = 2; page <= maxPage; page++) {
                            pageUrls.push("".concat(chapterEndpointUrl).concat(queryTemplate).concat(page));
                        }
                        BATCH_SIZE = 6;
                        i = 0;
                        _e.label = 10;
                    case 10:
                        if (!(i < pageUrls.length)) return [3 /*break*/, 13];
                        batch = pageUrls.slice(i, i + BATCH_SIZE);
                        return [4 /*yield*/, Promise.all(batch.map(function (url) {
                                return (0, fetch_1.fetchApi)(url, {
                                    method: 'POST',
                                    headers: _this.requestHeaders,
                                    referrer: novelUrl,
                                })
                                    .then(readChapters)
                                    .catch(function () { return ''; });
                            }))];
                    case 11:
                        batchResults = _e.sent();
                        for (_i = 0, batchResults_1 = batchResults; _i < batchResults_1.length; _i++) {
                            pageHtml = batchResults_1[_i];
                            if (pageHtml && pageHtml !== '0')
                                html += pageHtml;
                        }
                        _e.label = 12;
                    case 12:
                        i += BATCH_SIZE;
                        return [3 /*break*/, 10];
                    case 13: return [3 /*break*/, 16];
                    case 14:
                        novelId = loadedCheerio('.rating-post-id').attr('value') ||
                            loadedCheerio('#manga-chapters-holder').attr('data-id') ||
                            '';
                        formData = new FormData();
                        formData.append('action', 'manga_get_chapters');
                        formData.append('manga', novelId);
                        return [4 /*yield*/, (0, fetch_1.fetchApi)("".concat(baseUrl, "/wp-admin/admin-ajax.php"), {
                                method: 'POST',
                                headers: this.requestHeaders,
                                body: formData,
                            }).then(readChapters)];
                    case 15:
                        html = _e.sent();
                        _e.label = 16;
                    case 16:
                        if (html !== '0' && html) {
                            loadedCheerio = (0, cheerio_1.load)(html);
                        }
                        defaultDate = (0, dayjs_1.default)().format('LL');
                        parseChapterEl = function (element) {
                            var _a;
                            var $el = loadedCheerio(element);
                            var $a = $el.find('a');
                            var chapterUrl = $a.attr('href') || '';
                            if (!chapterUrl || chapterUrl === '#')
                                return null;
                            var elementClass = ((_a = element.attribs) === null || _a === void 0 ? void 0 : _a.class) || '';
                            var locked = elementClass.includes('premium-block');
                            if (locked && _this.hideLocked)
                                return null;
                            var chapterName = $a.text().trim();
                            if (locked) {
                                chapterName = '🔒 ' + chapterName;
                            }
                            var rawDate = $el.find('span.chapter-release-date').text().trim();
                            var releaseDate = rawDate ? _this.parseData(rawDate) : defaultDate;
                            return {
                                name: chapterName,
                                path: chapterUrl.replace(/https?:\/\/.*?\//, ''),
                                releaseTime: releaseDate || null,
                            };
                        };
                        volumeElements = loadedCheerio('li.parent.has-child');
                        if (volumeElements.length > 0) {
                            volumeElements.each(function (_, volEl) {
                                var volChapters = [];
                                loadedCheerio(volEl)
                                    .find('.wp-manga-chapter')
                                    .each(function (_, element) {
                                    var chap = parseChapterEl(element);
                                    if (chap)
                                        volChapters.push(chap);
                                });
                                chapters.push.apply(chapters, volChapters.reverse());
                            });
                            outsideChapters_1 = [];
                            loadedCheerio('.wp-manga-chapter').each(function (_, element) {
                                if (!loadedCheerio(element).parents('li.parent.has-child').length) {
                                    var chap = parseChapterEl(element);
                                    if (chap)
                                        outsideChapters_1.push(chap);
                                }
                            });
                            if (outsideChapters_1.length > 0) {
                                chapters.push.apply(chapters, outsideChapters_1.reverse());
                            }
                        }
                        else {
                            flatChapters_1 = [];
                            loadedCheerio('.wp-manga-chapter').each(function (_, element) {
                                var chap = parseChapterEl(element);
                                if (chap)
                                    flatChapters_1.push(chap);
                            });
                            chapters.push.apply(chapters, flatChapters_1.reverse());
                        }
                        chapters.forEach(function (chapter, index) {
                            chapter.chapterNumber = index + 1;
                        });
                        if (blocked === 403 || (blocked && !chapters.length))
                            throw new Error(blockedMessage(blocked));
                        novel.chapters = chapters;
                        return [2 /*return*/, novel];
                }
            });
        });
    };
    MadaraPlugin.prototype.parseChapter = function (chapterPath) {
        return __awaiter(this, void 0, void 0, function () {
            var baseUrl, cleanPath, loadedCheerio, cleanChapter, hasContent, pristineHtml, page, chapterText, _i, _a, selector, candidate;
            var _this = this;
            var _b, _c;
            return __generator(this, function (_d) {
                switch (_d.label) {
                    case 0:
                        baseUrl = this.site.replace(/\/+$/, '');
                        cleanPath = chapterPath.replace(/^\/+/, '');
                        return [4 /*yield*/, this.getCheerio("".concat(baseUrl, "/").concat(cleanPath), false)];
                    case 1:
                        loadedCheerio = _d.sent();
                        cleanChapter = function (loadedCheerio, chapterText) {
                            var _a;
                            if ((_a = _this.options) === null || _a === void 0 ? void 0 : _a.customJs) {
                                try {
                                }
                                catch (error) {
                                    console.error('Error executing customJs:', error);
                                    throw error;
                                }
                            }
                        };
                        hasContent = function (element) {
                            return !!element.text().trim() || element.find('img').length > 0;
                        };
                        pristineHtml = ((_b = this.options) === null || _b === void 0 ? void 0 : _b.customJs) ? loadedCheerio.html() : '';
                        page = loadedCheerio;
                        chapterText = page('.__no-chapter-content__');
                        for (_i = 0, _a = [
                            '.text-left',
                            '.text-right',
                            '.text-content',
                            '.text-chapter-content',
                            'novel-chapter',
                            '.reading-content',
                            '.entry-content',
                            '.c-blog-post > div > div:nth-child(2)',
                        ]; _i < _a.length; _i++) {
                            selector = _a[_i];
                            candidate = page(selector);
                            if (!hasContent(candidate))
                                continue;
                            if ((_c = this.options) === null || _c === void 0 ? void 0 : _c.customJs) {
                                cleanChapter(page, candidate);
                                if (!hasContent(candidate)) {
                                    page = (0, cheerio_1.load)(pristineHtml);
                                    continue;
                                }
                            }
                            chapterText = candidate;
                            break;
                        }
                        if (!chapterText.length)
                            throw new Error('Chapter text not found on the page, try to open in webview.');
                        return [2 /*return*/, this.translateDragontea(chapterText).html() || ''];
                }
            });
        });
    };
    MadaraPlugin.prototype.searchNovels = function (searchTerm, pageNo) {
        return __awaiter(this, void 0, void 0, function () {
            var baseUrl, url, loadedCheerio, novels;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        baseUrl = this.site.replace(/\/+$/, '');
                        url = "".concat(baseUrl, "/page/").concat(pageNo !== null && pageNo !== void 0 ? pageNo : 1, "/?s=").concat(encodeURIComponent(searchTerm), "&post_type=wp-manga");
                        return [4 /*yield*/, this.getCheerio(url, true)];
                    case 1:
                        loadedCheerio = _a.sent();
                        novels = this.parseNovels(loadedCheerio);
                        return [4 /*yield*/, this.resolveNovelsCovers(novels)];
                    case 2: return [2 /*return*/, _a.sent()];
                }
            });
        });
    };
    return MadaraPlugin;
}());
exports.MadaraPlugin = MadaraPlugin;
var plugin = new MadaraPlugin({ "id": "inaholic", "sourceSite": "https://www.foxaholic.com/", "sourceName": "Inaholic", "options": { "useNewChapterEndpoint": true, "resolveCoverDataUri": true, "browserHeaders": true, "versionIncrements": 1 }, "filters": { "genre[]": { "type": "Checkbox", "label": "Genre", "value": [], "options": [{ "label": "Action", "value": "action" }, { "label": "Adventure", "value": "adventure" }, { "label": "Boy X Girl", "value": "bg" }, { "label": "Boy's Love", "value": "bl" }, { "label": "Chinese Novel", "value": "chinese" }, { "label": "Comedy", "value": "comedy" }, { "label": "Drama", "value": "drama" }, { "label": "Fanfiction", "value": "fanfiction" }, { "label": "Fantasy", "value": "fantasy" }, { "label": "Games", "value": "games" }, { "label": "Girl's Love", "value": "gl" }, { "label": "Harem", "value": "harem" }, { "label": "Historical", "value": "historical" }, { "label": "Horror", "value": "horror" }, { "label": "Indonesian Novel", "value": "indonesian" }, { "label": "interstellar", "value": "interstellar" }, { "label": "Isekai", "value": "isekai" }, { "label": "Japanese Novel", "value": "japanese" }, { "label": "Korean Novel", "value": "korean" }, { "label": "Malay Novel", "value": "malay" }, { "label": "Martial Arts", "value": "martial-arts" }, { "label": "Mature", "value": "mature" }, { "label": "Modern", "value": "modern" }, { "label": "Mystery", "value": "mystery" }, { "label": "Original Novel", "value": "original" }, { "label": "Psychological", "value": "psychological" }, { "label": "Quick Transmigration", "value": "quick-transmigration" }, { "label": "Rebirth", "value": "rebirth" }, { "label": "Romance", "value": "romance" }, { "label": "School Life", "value": "school-life" }, { "label": "Sci-fi", "value": "sci-fi" }, { "label": "Slice of Life", "value": "slice-of-life" }, { "label": "Supernatural", "value": "supernatural" }, { "label": "Thai Novel", "value": "thai" }, { "label": "Tragedy", "value": "tragedy" }, { "label": "Transmigration", "value": "transmigration" }, { "label": "Urban", "value": "urban" }, { "label": "Urdu Novel", "value": "urdu-novel" }, { "label": "Wuxia", "value": "wuxia" }, { "label": "Xianxia", "value": "xianxia" }, { "label": "Xuanhuan", "value": "xuanhuan" }] }, "op": { "type": "Switch", "label": "having all selected genres", "value": false }, "tag": { "type": "Text", "label": "Tag (nama, mis. Level System; filter lain diabaikan)", "value": "" }, "author": { "type": "Text", "label": "Author", "value": "" }, "artist": { "type": "Text", "label": "Team", "value": "" }, "release": { "type": "Text", "label": "Translation Status", "value": "" }, "adult": { "type": "Picker", "label": "Adult content", "value": "", "options": [{ "label": "All", "value": "" }, { "label": "None adult content", "value": "0" }, { "label": "Only adult content", "value": "1" }] }, "status[]": { "type": "Checkbox", "label": "Novel Status", "value": [], "options": [{ "label": "OnGoing", "value": "on-going" }, { "label": "Completed", "value": "end" }, { "label": "Canceled", "value": "canceled" }, { "label": "On Hold", "value": "on-hold" }, { "label": "Upcoming", "value": "upcoming" }] }, "m_orderby": { "type": "Picker", "label": "Order by", "value": "", "options": [{ "label": "Relevance", "value": "" }, { "label": "Latest", "value": "latest" }, { "label": "A-Z", "value": "alphabet" }, { "label": "Rating", "value": "rating" }, { "label": "Trending", "value": "trending" }, { "label": "Most Views", "value": "views" }, { "label": "New", "value": "new-manga" }] } } });
exports.default = plugin;
