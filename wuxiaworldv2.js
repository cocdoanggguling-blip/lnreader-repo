/*
 * MIT License
 *
 * Copyright (c) 2021 Rajarshee Chatterjee
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
/*
 * wuxiaworldv2 - plugin LNReader
 * Turunan dari plugins/english/wuxiaworld.ts v0.6.0 (github.com/lnreader/lnreader-plugins).
 * Perubahan: id, nama, dan URL situs (https://wuxiaworld.eu/). apiSite tidak diubah.
 */
"use strict";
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
var cheerio_1 = require("cheerio");
var fetch_1 = require("@libs/fetch");
var novelStatus_1 = require("@libs/novelStatus");
var NovelItem_Status;
(function (NovelItem_Status) {
    NovelItem_Status[NovelItem_Status["Finished"] = 0] = "Finished";
    NovelItem_Status[NovelItem_Status["Active"] = 1] = "Active";
    NovelItem_Status[NovelItem_Status["Hiatus"] = 2] = "Hiatus";
    NovelItem_Status[NovelItem_Status["All"] = -1] = "All";
})(NovelItem_Status || (NovelItem_Status = {}));
/**
 * WuxiaWorld only speaks gRPC-web (`api2.wuxiaworld.com`), so requests and
 * responses are protobuf-encoded here instead of via `@libs/fetch`'s
 * `fetchProto`. The app implementation of `fetchProto` reads the response with
 * `FileReader.readAsDataURL` and cuts a fixed
 * `data:application/octet-stream;base64,` prefix off the result, while React
 * Native builds that prefix from the blob's own MIME type, which the app's
 * fetch implementation takes from the response headers. WuxiaWorld answers
 * with `application/grpc-web`, whose prefix is shorter, so the fixed slice
 * swallows the first bytes of the message frame and protobufjs rejects the
 * request with `illegal tag: field number 0` - the app then never resolves
 * `parseNovel` and the novel screen loads forever. `Response.arrayBuffer()`
 * returns the raw bytes and does not have that problem.
 */
var readVarint = function (reader) {
    var value = 0;
    var multiplier = 1;
    while (reader.offset < reader.buffer.length) {
        var byte = reader.buffer[reader.offset++];
        value += (byte & 0x7f) * multiplier;
        if (byte < 0x80)
            return value;
        multiplier *= 128;
        // Wider varints (protobuf encodes negative values as uint64) exceed Number
        // precision; -1 is the only negative value this API defines.
        if (multiplier > 9007199254740992)
            return -1;
    }
    return value;
};
var readFieldHeader = function (reader) {
    var header = readVarint(reader);
    return { field: Math.floor(header / 8), wireType: header % 8 };
};
var readBytes = function (reader, length) {
    var bytes = reader.buffer.subarray(reader.offset, reader.offset + length);
    reader.offset += length;
    return bytes;
};
var readNested = function (reader) { return ({
    buffer: readBytes(reader, readVarint(reader)),
    offset: 0,
}); };
var readSfixed32 = function (reader) {
    var value = reader.buffer[reader.offset] |
        (reader.buffer[reader.offset + 1] << 8) |
        (reader.buffer[reader.offset + 2] << 16) |
        (reader.buffer[reader.offset + 3] << 24);
    reader.offset += 4;
    return value;
};
var skipField = function (reader, wireType) {
    switch (wireType) {
        case 0:
            readVarint(reader);
            return true;
        case 1:
            reader.offset += 8;
            return true;
        case 2:
            readBytes(reader, readVarint(reader));
            return true;
        case 5:
            reader.offset += 4;
            return true;
        default:
            return false;
    }
};
var decodeUtf8 = function (bytes) {
    var text = '';
    var index = 0;
    while (index < bytes.length) {
        var first = bytes[index++];
        if (first < 0x80) {
            text += String.fromCharCode(first);
        }
        else if (first < 0xe0) {
            text += String.fromCharCode(((first & 0x1f) << 6) | (bytes[index++] & 0x3f));
        }
        else if (first < 0xf0) {
            var second = bytes[index++];
            var third = bytes[index++];
            text += String.fromCharCode(((first & 0x0f) << 12) | ((second & 0x3f) << 6) | (third & 0x3f));
        }
        else {
            var second = bytes[index++];
            var third = bytes[index++];
            var fourth = bytes[index++];
            var surrogate = (((first & 0x07) << 18) |
                ((second & 0x3f) << 12) |
                ((third & 0x3f) << 6) |
                (fourth & 0x3f)) -
                0x10000;
            text += String.fromCharCode(0xd800 + (surrogate >> 10), 0xdc00 + (surrogate & 0x3ff));
        }
    }
    return text;
};
var encodeUtf8 = function (text) {
    var bytes = [];
    for (var index = 0; index < text.length; index++) {
        var code = text.charCodeAt(index);
        if (code < 0x80) {
            bytes.push(code);
        }
        else if (code < 0x800) {
            bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
        }
        else if (code >= 0xd800 && code <= 0xdbff) {
            var pair = text.charCodeAt(index + 1);
            index++;
            var codePoint = (0x10000 + ((code - 0xd800) << 10) + (pair - 0xdc00)) & 0x3ffff;
            bytes.push(0xf0 | (codePoint >> 18), 0x80 | ((codePoint >> 12) & 0x3f), 0x80 | ((codePoint >> 6) & 0x3f), 0x80 | (codePoint & 0x3f));
        }
        else {
            bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
        }
    }
    return bytes;
};
var writeVarint = function (bytes, value) {
    var remaining = value;
    while (remaining >= 128) {
        bytes.push((remaining & 0x7f) | 0x80);
        remaining = Math.floor(remaining / 128);
    }
    bytes.push(remaining);
};
var writeTag = function (bytes, field, wireType) {
    return writeVarint(bytes, field * 8 + wireType);
};
var writeBytes = function (bytes, payload) {
    for (var _i = 0, payload_1 = payload; _i < payload_1.length; _i++) {
        var byte = payload_1[_i];
        bytes.push(byte);
    }
};
var writeStringField = function (bytes, field, text) {
    var payload = encodeUtf8(text);
    writeTag(bytes, field, 2);
    writeVarint(bytes, payload.length);
    writeBytes(bytes, payload);
};
var writeMessageField = function (bytes, field, payload) {
    writeTag(bytes, field, 2);
    writeVarint(bytes, payload.length);
    writeBytes(bytes, payload);
};
/**
 * `GetNovelRequest` selects a novel by slug (field 2 of its `selector` oneof).
 */
var encodeGetNovelRequest = function (slug) {
    var request = [];
    writeStringField(request, 2, slug);
    return request;
};
/**
 * `GetChapterListRequest.novelId` is field 1.
 */
var encodeGetChapterListRequest = function (novelId) {
    var request = [];
    writeTag(request, 1, 0);
    writeVarint(request, novelId);
    return request;
};
/**
 * `GetChapterRequest.chapterProperty` (field 1) holds a
 * `GetChapterByProperty.slugs` (field 2) of `{ novelSlug, chapterSlug }`.
 */
var encodeGetChapterRequest = function (novelSlug, chapterSlug) {
    var slugs = [];
    writeStringField(slugs, 1, novelSlug);
    writeStringField(slugs, 2, chapterSlug);
    var property = [];
    writeMessageField(property, 2, slugs);
    var request = [];
    writeMessageField(request, 1, property);
    return request;
};
var decodeStringValue = function (reader) {
    var text = '';
    while (reader.offset < reader.buffer.length) {
        var _a = readFieldHeader(reader), field = _a.field, wireType = _a.wireType;
        if (field === 1 && wireType === 2) {
            text = decodeUtf8(readBytes(reader, readVarint(reader)));
        }
        else if (!skipField(reader, wireType)) {
            break;
        }
    }
    return text;
};
var decodeDecimalValue = function (reader) {
    var value = { units: 0, nanos: 0 };
    while (reader.offset < reader.buffer.length) {
        var _a = readFieldHeader(reader), field = _a.field, wireType = _a.wireType;
        if (field === 1 && wireType === 0) {
            value.units = readVarint(reader);
        }
        else if (field === 2 && wireType === 5) {
            value.nanos = readSfixed32(reader);
        }
        else if (!skipField(reader, wireType)) {
            break;
        }
    }
    return value;
};
var decodeTimestamp = function (reader) {
    var value = { seconds: 0, nanos: 0 };
    while (reader.offset < reader.buffer.length) {
        var _a = readFieldHeader(reader), field = _a.field, wireType = _a.wireType;
        if (field === 1 && wireType === 0) {
            value.seconds = readVarint(reader);
        }
        else if (field === 2 && wireType === 0) {
            value.nanos = readVarint(reader);
        }
        else if (!skipField(reader, wireType)) {
            break;
        }
    }
    return value;
};
/**
 * `google.protobuf.BoolValue` is a nested message, not a bare varint: an
 * absent wrapper and a wrapper holding `false` both decode to `false`, which
 * is what keeps the locked-chapter warning for explicitly locked chapters.
 */
var decodeBoolValue = function (reader) {
    var value = false;
    while (reader.offset < reader.buffer.length) {
        var _a = readFieldHeader(reader), field = _a.field, wireType = _a.wireType;
        if (field === 1 && wireType === 0) {
            value = readVarint(reader) !== 0;
        }
        else if (!skipField(reader, wireType)) {
            break;
        }
    }
    return value;
};
var decodeRelatedChapterUserInfo = function (reader) {
    var info = {};
    while (reader.offset < reader.buffer.length) {
        var _a = readFieldHeader(reader), field = _a.field, wireType = _a.wireType;
        if (field === 1 && wireType === 2) {
            info.isChapterUnlocked = decodeBoolValue(readNested(reader));
        }
        else if (field === 1 && wireType === 0) {
            info.isChapterUnlocked = readVarint(reader) !== 0;
        }
        else if (!skipField(reader, wireType)) {
            break;
        }
    }
    return info;
};
var decodeChapterItem = function (reader) {
    var item = { name: '', slug: '', offset: 0 };
    while (reader.offset < reader.buffer.length) {
        var _a = readFieldHeader(reader), field = _a.field, wireType = _a.wireType;
        if (field === 2 && wireType === 2) {
            item.name = decodeUtf8(readBytes(reader, readVarint(reader)));
        }
        else if (field === 3 && wireType === 2) {
            item.slug = decodeUtf8(readBytes(reader, readVarint(reader)));
        }
        else if (field === 4 && wireType === 2) {
            item.number = decodeDecimalValue(readNested(reader));
        }
        else if (field === 5 && wireType === 2) {
            item.content = decodeStringValue(readNested(reader));
        }
        else if (field === 16 && wireType === 2) {
            item.relatedUserInfo = decodeRelatedChapterUserInfo(readNested(reader));
        }
        else if (field === 17 && wireType === 0) {
            item.offset = readVarint(reader);
        }
        else if (field === 18 && wireType === 2) {
            item.publishedAt = decodeTimestamp(readNested(reader));
        }
        else if (!skipField(reader, wireType)) {
            break;
        }
    }
    return item;
};
var decodeChapterGroupItem = function (reader) {
    var group = { title: '', chapterList: [] };
    while (reader.offset < reader.buffer.length) {
        var _a = readFieldHeader(reader), field = _a.field, wireType = _a.wireType;
        if (field === 2 && wireType === 2) {
            group.title = decodeUtf8(readBytes(reader, readVarint(reader)));
        }
        else if (field === 6 && wireType === 2) {
            group.chapterList.push(decodeChapterItem(readNested(reader)));
        }
        else if (!skipField(reader, wireType)) {
            break;
        }
    }
    return group;
};
var decodeChapterListResponse = function (reader) {
    var groups = [];
    while (reader.offset < reader.buffer.length) {
        var _a = readFieldHeader(reader), field = _a.field, wireType = _a.wireType;
        if (field === 1 && wireType === 2) {
            groups.push(decodeChapterGroupItem(readNested(reader)));
        }
        else if (!skipField(reader, wireType)) {
            break;
        }
    }
    return groups;
};
var readNovelKarmaInfo = function (reader) {
    var maxFreeChapter;
    while (reader.offset < reader.buffer.length) {
        var _a = readFieldHeader(reader), field = _a.field, wireType = _a.wireType;
        if (field === 3 && wireType === 2) {
            maxFreeChapter = decodeDecimalValue(readNested(reader));
        }
        else if (!skipField(reader, wireType)) {
            break;
        }
    }
    return maxFreeChapter;
};
var decodeNovelItem = function (reader) {
    var item = { genres: [] };
    while (reader.offset < reader.buffer.length) {
        var _a = readFieldHeader(reader), field = _a.field, wireType = _a.wireType;
        if (field === 1 && wireType === 0) {
            item.id = readVarint(reader);
        }
        else if (field === 2 && wireType === 2) {
            item.name = decodeUtf8(readBytes(reader, readVarint(reader)));
        }
        else if (field === 3 && wireType === 2) {
            item.slug = decodeUtf8(readBytes(reader, readVarint(reader)));
        }
        else if (field === 4 && wireType === 0) {
            item.status = readVarint(reader);
        }
        else if (field === 8 && wireType === 2) {
            item.description = decodeStringValue(readNested(reader));
        }
        else if (field === 9 && wireType === 2) {
            item.synopsis = decodeStringValue(readNested(reader));
        }
        else if (field === 10 && wireType === 2) {
            item.coverUrl = decodeStringValue(readNested(reader));
        }
        else if (field === 13 && wireType === 2) {
            item.authorName = decodeStringValue(readNested(reader));
        }
        else if (field === 14 && wireType === 2) {
            item.maxFreeChapter = readNovelKarmaInfo(readNested(reader));
        }
        else if (field === 16 && wireType === 2) {
            item.genres.push(decodeUtf8(readBytes(reader, readVarint(reader))));
        }
        else if (!skipField(reader, wireType)) {
            break;
        }
    }
    return item;
};
var decodeNovelResponse = function (reader) {
    var item = null;
    while (reader.offset < reader.buffer.length) {
        var _a = readFieldHeader(reader), field = _a.field, wireType = _a.wireType;
        if (field === 1 && wireType === 2) {
            item = decodeNovelItem(readNested(reader));
        }
        else if (!skipField(reader, wireType)) {
            break;
        }
    }
    return item;
};
var decodeChapterResponse = function (reader) {
    var item = null;
    while (reader.offset < reader.buffer.length) {
        var _a = readFieldHeader(reader), field = _a.field, wireType = _a.wireType;
        if (field === 1 && wireType === 2) {
            item = decodeChapterItem(readNested(reader));
        }
        else if (!skipField(reader, wireType)) {
            break;
        }
    }
    return item;
};
var WuxiaWorld = /** @class */ (function () {
    function WuxiaWorld() {
        this.id = 'wuxiaworldv2';
        this.name = 'wuxiaworldv2';
        this.icon = 'src/en/wuxiaworld/icon.png';
        this.site = 'https://wuxiaworld.eu/';
        this.apiSite = 'https://api2.wuxiaworld.com/wuxiaworld.api.v2.';
        this.version = '0.6.0';
    }
    WuxiaWorld.prototype.parseNovels = function (data) {
        var novels = [];
        data.items.map(function (novel) {
            var name = novel.name;
            var cover = novel.coverUrl;
            var path = "novel/".concat(novel.slug, "/");
            novels.push({
                name: name,
                cover: cover,
                path: path,
            });
        });
        return novels;
    };
    WuxiaWorld.prototype.popularNovels = function () {
        return __awaiter(this, void 0, Promise, function () {
            var link, result, data;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        link = "".concat(this.site, "api/novels");
                        return [4 /*yield*/, (0, fetch_1.fetchApi)(link)];
                    case 1:
                        result = _a.sent();
                        return [4 /*yield*/, result.json()];
                    case 2:
                        data = _a.sent();
                        return [2 /*return*/, this.parseNovels(data)];
                }
            });
        });
    };
    WuxiaWorld.prototype.searchNovels = function (searchTerm) {
        return __awaiter(this, void 0, Promise, function () {
            var url, result, data;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        url = this.site + 'api/novels/search?query=' + encodeURIComponent(searchTerm);
                        return [4 /*yield*/, (0, fetch_1.fetchApi)(url)];
                    case 1:
                        result = _a.sent();
                        return [4 /*yield*/, result.json()];
                    case 2:
                        data = _a.sent();
                        return [2 /*return*/, this.parseNovels(data)];
                }
            });
        });
    };
    /**
     * Sends a gRPC-web request frame and returns the message frame's bytes.
     * Returns null for empty or malformed responses instead of throwing, so the
     * app can show "no chapters" rather than loading forever.
     */
    WuxiaWorld.prototype.fetchProtoFrame = function (request, url) {
        return __awaiter(this, void 0, Promise, function () {
            var frame, length, response, payload, _a, messageLength;
            return __generator(this, function (_b) {
                switch (_b.label) {
                    case 0:
                        frame = new Uint8Array(5 + request.length);
                        length = request.length;
                        frame[1] = Math.floor(length / 16777216) & 0xff;
                        frame[2] = Math.floor(length / 65536) & 0xff;
                        frame[3] = Math.floor(length / 256) & 0xff;
                        frame[4] = length & 0xff;
                        frame.set(request, 5);
                        return [4 /*yield*/, (0, fetch_1.fetchApi)(url, {
                                method: 'POST',
                                headers: {
                                    'Content-Type': 'application/grpc-web+proto',
                                },
                                // React Native's fetch sends typed-array bodies as binary; FetchInit only
                                // declares FormData/string bodies.
                                body: frame,
                            })];
                    case 1:
                        response = _b.sent();
                        if (!response.ok)
                            return [2 /*return*/, null];
                        _a = Uint8Array.bind;
                        return [4 /*yield*/, response.arrayBuffer()];
                    case 2:
                        payload = new (_a.apply(Uint8Array, [void 0, _b.sent()]))();
                        if (payload.length < 5)
                            return [2 /*return*/, null];
                        messageLength = payload[1] * 16777216 +
                            payload[2] * 65536 +
                            payload[3] * 256 +
                            payload[4];
                        if (payload[0] !== 0 || messageLength + 5 > payload.length)
                            return [2 /*return*/, null];
                        return [2 /*return*/, { buffer: payload.subarray(5, 5 + messageLength), offset: 0 }];
                }
            });
        });
    };
    WuxiaWorld.prototype.parseNovel = function (novelPath) {
        return __awaiter(this, void 0, Promise, function () {
            var slug, novelReader, item, novel, listReader, _a, groups, freeChapter, chapter;
            return __generator(this, function (_b) {
                switch (_b.label) {
                    case 0:
                        slug = novelPath.split('/')[1];
                        return [4 /*yield*/, this.fetchProtoFrame(encodeGetNovelRequest(slug), this.apiSite + 'Novels/GetNovel')];
                    case 1:
                        novelReader = _b.sent();
                        item = novelReader ? decodeNovelResponse(novelReader) : null;
                        novel = {
                            path: novelPath,
                            name: (item === null || item === void 0 ? void 0 : item.name) || 'Untitled',
                            cover: item === null || item === void 0 ? void 0 : item.coverUrl,
                            summary: (0, cheerio_1.load)(((item === null || item === void 0 ? void 0 : item.description) || '') + '\n\n' + ((item === null || item === void 0 ? void 0 : item.synopsis) || '')).text(),
                            author: item === null || item === void 0 ? void 0 : item.authorName,
                            genres: item === null || item === void 0 ? void 0 : item.genres.join(','),
                            chapters: [],
                        };
                        switch (item === null || item === void 0 ? void 0 : item.status) {
                            case NovelItem_Status.Active:
                                novel.status = novelStatus_1.NovelStatus.Ongoing;
                                break;
                            case NovelItem_Status.Hiatus:
                                novel.status = novelStatus_1.NovelStatus.OnHiatus;
                                break;
                            case NovelItem_Status.All:
                                novel.status = novelStatus_1.NovelStatus.Unknown;
                                break;
                            default:
                                novel.status = novelStatus_1.NovelStatus.Completed;
                        }
                        if (!((item === null || item === void 0 ? void 0 : item.id) === undefined)) return [3 /*break*/, 2];
                        _a = null;
                        return [3 /*break*/, 4];
                    case 2: return [4 /*yield*/, this.fetchProtoFrame(encodeGetChapterListRequest(item.id), this.apiSite + 'Chapters/GetChapterList')];
                    case 3:
                        _a = _b.sent();
                        _b.label = 4;
                    case 4:
                        listReader = _a;
                        groups = listReader ? decodeChapterListResponse(listReader) : [];
                        freeChapter = ((item === null || item === void 0 ? void 0 : item.maxFreeChapter)
                            ? item.maxFreeChapter.units + item.maxFreeChapter.nanos / 1000000000
                            : 0) || 50;
                        chapter = groups.flatMap(function (group) {
                            return group.chapterList.map(function (chapterItem) {
                                var _a, _b, _c;
                                return ({
                                    page: group.title,
                                    name: chapterItem.name +
                                        (((_a = chapterItem.relatedUserInfo) === null || _a === void 0 ? void 0 : _a.isChapterUnlocked) === false ||
                                            (!chapterItem.relatedUserInfo &&
                                                chapterItem.number &&
                                                chapterItem.number.units + chapterItem.number.nanos / 1000000000 >
                                                    freeChapter)
                                            ? ' 🔒'
                                            : ''),
                                    path: novelPath + chapterItem.slug,
                                    chapterNumber: chapterItem.offset,
                                    releaseTime: new Date((((_b = chapterItem.publishedAt) === null || _b === void 0 ? void 0 : _b.seconds) || 0) * 1000 +
                                        (((_c = chapterItem.publishedAt) === null || _c === void 0 ? void 0 : _c.nanos) || 0) / 1000000).toISOString(),
                                });
                            });
                        });
                        novel.chapters = chapter;
                        return [2 /*return*/, novel];
                }
            });
        });
    };
    WuxiaWorld.prototype.parseChapter = function (chapterPath) {
        return __awaiter(this, void 0, Promise, function () {
            var paths, reader, item;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        paths = chapterPath.split('/');
                        return [4 /*yield*/, this.fetchProtoFrame(encodeGetChapterRequest(paths[1], paths[2]), this.apiSite + 'Chapters/GetChapter')];
                    case 1:
                        reader = _a.sent();
                        item = reader ? decodeChapterResponse(reader) : null;
                        return [2 /*return*/, (item === null || item === void 0 ? void 0 : item.content) || ''];
                }
            });
        });
    };
    return WuxiaWorld;
}());
exports.default = new WuxiaWorld();
