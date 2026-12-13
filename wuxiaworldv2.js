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

// Daftar dari halaman /show_all/tags, tanpa tag yang berkaitan dengan seksualisasi anak.
var TAGS = (
  "Abandoned Children|Ability Steal|Absent Parents|Abusive Characters|Academy|Accelerated Growth|Acting|" +
  "Adapted from Manga|Adapted from Manhua|Adapted to Anime|Adapted to Drama|Adapted to Drama CD|" +
  "Adapted to Game|Adapted to Manga|Adapted to Manhua|Adapted to Manhwa|Adapted to Movie|" +
  "Adapted to Visual Novel|Adopted Children|Adopted Protagonist|Adultery|Adventurers|Affair|" +
  "Age Progression|Age Regression|Aggressive Characters|Alchemy|Aliens|All-Girls School|Alternate World|" +
  "Amnesia|Amusement Park|Ancient China|Ancient Times|Androgynous Characters|Androids|Angels|" +
  "Animal Characteristics|Animal Rearing|An*l|Antihero Protagonist|Anti-Magic|Antique Shop|" +
  "Anti-social Protagonist|Apartment Life|Apathetic Protagonist|Apocalypse|Appearance Changes|" +
  "Appearance Different from Actual Age|Archery|Aristocracy|Arms Dealers|Army|Army Building|" +
  "Arranged Marriage|Arrogant Characters|Artifact Crafting|Artifacts|Artificial Intelligence|Artists|" +
  "Assassins|Astrologers|Autism|Automatons|Average-looking Protagonist|Award-winning Work|" +
  "Awkward Protagonist|Bands|Based on a Movie|Based on an Anime|Based on a Song|Based on a TV Show|" +
  "Based on a Video Game|Based on a Visual Novel|Battle Academy|Battle Competition|BDSM|" +
  "Beast Companions|Beastkin|Beasts|Beautiful Female Lead|Bestiality|Betrayal|Bickering Couple|Biochip|" +
  "Bisexual Protagonist|Black Belly|Blackmail|Blacksmith|Blind Dates|Blind Protagonist|Bloodlines|" +
  "Blood Manipulation|Body-double|Bodyguards|Body Swap|Body Tempering|Books|Bookworm|" +
  "Boss-Subordinate Relationship|Brainwashing|Breast Fetish|Broken Engagement|Brother Complex|" +
  "Brotherhood|Buddhism|Bullying|Business Management|Businessmen|Butlers|Calm Protagonist|Cannibalism|" +
  "Card Games|Carefree Protagonist|Caring Protagonist|Cautious Protagonist|Celebrities|Character Growth|" +
  "Charismatic Protagonist|Charming Protagonist|Chat Rooms|Cheats|Chefs|Child Abuse|Childcare|" +
  "Childhood Friends|Childhood Love|Childhood Promise|Childish Protagonist|Child Protagonist|Chuunibyou|" +
  "Clan Building|Classic|Clever Protagonist|Clingy Lover|Clones|Clubs|Clumsy Love Interests|C*nnilingus|" +
  "Cohabitation|Cold Love Interests|Cold Protagonist|Collection of Short Stories|College/University|" +
  "Coma|Comedic Undertone|Coming of Age|Complex Family Relationships|Conditional Power|" +
  "Confident Protagonist|Confinement|Conflicting Loyalties|Contracts|Cooking|Corruption|Cosmic Wars|" +
  "Cosplay|Couple Growth|Court Official|Cousins|Cowardly Protagonist|Co-Workers|Crafting|Crime|" +
  "Criminals|Cross-dressing|Crossover|Cruel Characters|Cryostasis|Cultivation|Cunning Protagonist|" +
  "Curious Protagonist|Curses|Cute Children|Cute Protagonist|Cute Story|Dancers|Dao Companion|" +
  "Dao Comprehension|Daoism|Dark|Dead Protagonist|Death|Death of Loved Ones|Debts|Delinquents|Delusions|" +
  "Demi-Humans|Demonic Cultivation Technique|Demon Lord|Demons|Dense Protagonist|Depictions of Cruelty|" +
  "Depression|Destiny|Detectives|Determined Protagonist|Devoted Love Interests|Different Social Status|" +
  "Disabilities|Discrimination|Disfigurement|Dishonest Protagonist|Distrustful Protagonist|Divination|" +
  "Divine Protection|Divorce|Doctors|Dolls/Puppets|Domestic Affairs|Doting Love Interests|" +
  "Doting Older Siblings|Doting Parents|Dragon Riders|Dragons|Dragon Slayers|Dreams|Drugs|Druids|" +
  "Dungeon Master|Dungeons|Dwarfs|Dystopia|Early Romance|Earth Invasion|Easy Going Life|Economics|" +
  "Editors|Eidetic Memory|Elderly Protagonist|Elemental Magic|Elves|Emotionally Weak Protagonist|" +
  "Empires|Enemies Become Allies|Enemies Become Lovers|Engagement|Engineer|Enlightenment|Episodic|" +
  "e-Sports|Eunuch|European Ambience|Evil Gods|Evil Organizations|Evil Protagonist|Evil Religions|" +
  "Evolution|Exhibitionism|Exorcism|Eye Powers|Fairies|Fallen Angels|Fallen Nobility|Familial Love|" +
  "Familiars|Family|Family Business|Family Conflict|Famous Parents|Famous Protagonist|F**anari|" +
  "Fanaticism|Fanfiction|Fantasy Creatures|Fantasy World|Farming|Fast Cultivation|Fast Learner|" +
  "Fated Lovers|Fat Protagonist|Fat to Fit|Fearless Protagonist|Female Master|Female Protagonist|" +
  "Female to Male|Feng Shui|Firearms|First Love|First-time Interc**rse|Flashbacks|Fleet Battles|" +
  "F*llatio|Folklore|Forced into a Relationship|Forced Living Arrangements|Forced Marriage|" +
  "Forgetful Protagonist|Former Hero|Found Family|Fox Spirits|Friends Become Enemies|Friendship|Fujoshi|" +
  "Futanari|Futuristic Setting|Galge|Gambling|Game Elements|Game Ranking System|Gamers|Gangs|" +
  "Gate to Another World|Genderless Protagonist|Generals|Genetic Modifications|Genies|" +
  "Genius Protagonist|Ghosts|Gladiators|Glasses-wearing Love Interests|Glasses-wearing Protagonist|" +
  "Goblins|Goddesses|God-human Relationship|Godly Powers|God Protagonist|Gods|Golems|Gore|Grave Keepers|" +
  "Grinding|Guardian Relationship|Guideverse|Guilds|Gunfighters|Hackers|Half-human Protagonist|" +
  "Handsome Male Lead|Hard-Working Protagonist|Harem-seeking Protagonist|Harsh Training|" +
  "Hated Protagonist|Healers|Heartwarming|Heaven|Heavenly Tribulation|Hell|Helpful Protagonist|" +
  "Herbalist|Heroes|Heterochromia|Hidden Abilities|Hiding True Abilities|Hiding True Identity|" +
  "Hikikomori|H*ndjob|Homunculus|Honest Protagonist|Hospital|Hot-blooded Protagonist|" +
  "Human Experimentation|Human-Nonhuman Relationship|Humanoid Protagonist|Human Weapon|Hunters|" +
  "Hypnotism|Identity Crisis|Imaginary Friend|Immortals|Imperial Harem|Incest|Incubus|" +
  "Indecisive Protagonist|Industrialization|Inferiority Complex|Inheritance|Inscriptions|Insects|" +
  "Interconnected Storylines|Interdimensional Travel|Introverted Protagonist|Investigations|" +
  "Invisibility|Jack of All Trades|Jealousy|Jiangshi|Jobless Class|JSDF|Kidnappings|Kind Love Interests|" +
  "Kingdom Building|Kingdoms|Knights|Kuudere|Lack of Common Sense|Language Barrier|Late Romance|Lawyers|" +
  "Lazy Protagonist|Leadership|Legends|Level System|Library|Life Extension System|Limited Lifespan|" +
  "Livestreaming|Living Abroad|Living Alone|Loneliness|Loner Protagonist|" +
  "Long-distance Relationship|Long Separations|Lost Civilizations|Lottery|Love at First Sight|" +
  "Love Interest Falls in Love First|Love Rivals|Lovers Reunited|Love Triangles|Low-key Protagonist|" +
  "Loyal Subordinates|Lucky Protagonist|Magic|Magical Girls|Magical Space|Magical Technology|" +
  "Magic Beasts|Magic Formations|Maids|Male Protagonist|Male to Female|Male Yandere|Management|Mangaka|" +
  "Manipulative Characters|Manly Gay Couple|Marriage|Marriage of Convenience|Martial Spirits|" +
  "Masochistic Characters|Master-Disciple Relationship|Master-Servant Relationship|Matriarchy|" +
  "Mature Protagonist|Medical Knowledge|Medieval|Mercenaries|Merchants|Military|Mind Break|Mind Control|" +
  "Misandry|Mismatched Couple|Mistaken Identity|Misunderstandings|MMORPG|Mob Protagonist|Models|" +
  "Modern Day|Modern Knowledge|Money Grubber|Monster Girls|Monsters|Monster Society|Monster Tamer|" +
  "Movies|Mpreg|M*sturbation|Multiple Identities|Multiple Personalities|Multiple POV|" +
  "Multiple Protagonists|Multiple Realms|Multiple Reincarnated Individuals|Multiple Timelines|" +
  "Multiple Transported Individuals|Murders|Music|Mutated Creatures|Mutations|Mute Character|" +
  "Mysterious Family Background|Mysterious Illness|Mysterious Past|Mystery Solving|Mythical Beasts|" +
  "Mythology|Naive Protagonist|nan|Narcissistic Protagonist|Nationalism|Near-Death Experience|" +
  "Necromancer|Neet|Netorare|Netorase|Netori|Nightmares|Ninjas|Nobles|Non-humanoid Protagonist|" +
  "Non-linear Storytelling|Nudity|Nurses|Obsessive Love|Office Romance|Older Love Interests|Omegaverse|" +
  "Oneshot|Online Romance|Onmyouji|Orcs|Organized Crime|Orphans|Or*y|Otaku|Otome Game|Outcasts|" +
  "Outdoor Interc**rse|Outer Space|Overpowered Protagonist|Overprotective Siblings|Pacifist Protagonist|" +
  "Paizuri|Parallel Worlds|Parasites|Parent Complex|Parody|Part-Time Job|Past Plays a Big Role|" +
  "Past Trauma|Persistent Love Interests|Personality Changes|Perverted Protagonist|Pets|" +
  "Pe*verted Protagonist|Pharmacist|Philosophical|Phobias|Phoenixes|Photography|Pill Based Cultivation|" +
  "Pill Concocting|Pilots|Pirates|Playboys|Playful Protagonist|Poetry|Poisons|Police|Polite Protagonist|" +
  "Politics|Polyandry|Polygamy|Poor Protagonist|Poor to Rich|Popular Love Interests|Possession|" +
  "Possessive Characters|Post-apocalyptic|Power Couple|Power Struggle|Pragmatic Protagonist|" +
  "Precognition|Pregnancy|Pretend Lovers|Previous Life Talent|Priestesses|Priests|Prison|" +
  "Proactive Protagonist|Programmer|Prophecies|Prostit**es|Protagonist Falls in Love First|" +
  "Protagonist Strong from the Start|Protagonist with Multiple Bodies|Psychic Powers|Psychopaths|" +
  "Puppeteers|Quiet Characters|Quirky Characters|R-15|R-18|Race Change|Racism|Rebellion|" +
  "Reincarnated as a Monster|Reincarnated as an Object|Reincarnated in a Game World|" +
  "Reincarnated in Another World|Reincarnation|Religions|Reluctant Protagonist|Reporters|Restaurant|" +
  "Resurrection|Returning from Another World|Revenge|Reverse Harem|Reverse R*pe|Reversible Couple|" +
  "Rich to Poor|Righteous Protagonist|Rivalry|Romantic Subplot|Roommates|Royalty|R*pe|" +
  "R*pe Victim Becomes Lover|Ruthless Protagonist|Sadistic Characters|Saints|Salaryman|Samurai|" +
  "S*ave Harem|S*ave Protagonist|S*aves|Saving the World|Schemes And Conspiracies|Schizophrenia|" +
  "Scientists|Sculptors|Sealed Power|Second Chance|Secret Crush|Secret Identity|Secretive Protagonist|" +
  "Secret Organizations|Secret Relationship|Secrets|Sect Development|Seduction|" +
  "Seeing Things Other Humans Can't|Selfish Protagonist|Selfless Protagonist|Seme Protagonist|" +
  "Senpai-Kouhai Relationship|Sentient Objects|Sentimental Protagonist|Serial Killers|Servants|" +
  "Seven Deadly Sins|Seven Virtues|Shameless Protagonist|Shapeshifters|Sharing A Body|" +
  "Sharp-tongued Characters|Shield User|Shikigami|Short Story|Shoujo-Ai Subplot|" +
  "Shounen-Ai Subplot|Showbiz|Shy Characters|Sibling Rivalry|Siblings|Sibling's Care|" +
  "Siblings Not Related by Blood|Sickly Characters|Sign Language|Singers|Single Parent|Sister Complex|" +
  "Skill Assimilation|Skill Books|Skill Creation|Sleeping|Slow Growth at Start|Slow Romance|" +
  "Smart Couple|Social Outcasts|Soldiers|Soul Power|Souls|Spatial Manipulation|Spear Wielder|" +
  "Special Abilities|Spies|Spirit Advisor|Spirits|Spirit Users|Stalkers|Stockholm Syndrome|" +
  "Stoic Characters|Store Owner|Straight Seme|Straight Uke|Strategic Battles|Strategist|" +
  "Strength-based Social Hierarchy|Strong Love Interests|Strong to Stronger|Stubborn Protagonist|" +
  "Student Council|Student-Teacher Relationship|Succubus|Sudden Strength Gain|Sudden Wealth|Suicides|" +
  "Summoned Hero|Summoning Magic|Survival|Survival Game|Sword And Magic|Sword Wielder|S*x Friends|" +
  "S*x S*aves|S*xual Abuse|S*xual Cultivation Technique|System Administrator|Teachers|Teamwork|" +
  "Technological Gap|Tentacles|Terminal Illness|Terrorists|Thieves|Threesome|Thriller|Time Loop|" +
  "Time Manipulation|Time Paradox|Time Skip|Time Travel|Timid Protagonist|Tomboyish Female Lead|Torture|" +
  "Toys|Tragic Past|Transformation Ability|Transmigration|Transplanted Memories|" +
  "Transported into a Game World|Transported Modern Structure|Transported to Another World|Trap|" +
  "Tribal Society|Trickster|Tsundere|Twins|Twisted Personality|Ugly Protagonist|Ugly to Beautiful|" +
  "Unconditional Love|Underestimated Protagonist|Unique Cultivation Technique|Unique Weapons|" +
  "Unique Weapon User|Unlimited Flow|Unlucky Protagonist|Unreliable Narrator|Unrequited Love|Valkyries|" +
  "Vampires|Villainess Noble Girls|Virtual Reality|Vocaloid|Voice Actors|Voyeurism|Waiters|War Records|" +
  "Wars|Weak Protagonist|Weak to Strong|Wealthy Characters|Werebeasts|Wishes|Witches|Wizards|" +
  "World Hopping|World Travel|World Tree|Writers|Yandere|Youkai|Younger Brothers|Younger Love Interests|" +
  "Younger Sisters|Zombies"
).split("|");
var TAG_SLUGS = {
  "An*l": "anl",
  "C*nnilingus": "cnnilingus",
  "College/University": "collegeuniversity",
  "Dolls/Puppets": "dollspuppets",
  "F**anari": "fanari",
  "First-time Interc**rse": "first-time-intercrse",
  "F*llatio": "fllatio",
  "H*ndjob": "hndjob",
  "M*sturbation": "msturbation",
  "Or*y": "ory",
  "Outdoor Interc**rse": "outdoor-intercrse",
  "Pe*verted Protagonist": "peverted-protagonist",
  "Prostit**es": "prostites",
  "Reverse R*pe": "reverse-rpe",
  "R*pe": "rpe",
  "R*pe Victim Becomes Lover": "rpe-victim-becomes-lover",
  "S*ave Harem": "save-harem",
  "S*ave Protagonist": "save-protagonist",
  "S*aves": "saves",
  "S*x Friends": "sx-friends",
  "S*x S*aves": "sx-saves",
  "S*xual Abuse": "sxual-abuse",
  "S*xual Cultivation Technique": "sxual-cultivation-technique"
};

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

// Hanya tag populer yang dipasang di tombol pilihan; daftar penuh membuat aplikasi lag.
var POPULAR_TAGS = [
  "Beautiful Female Lead", "Calm Protagonist", "Character Growth", "Clever Protagonist",
  "Cultivation", "Demons", "Fantasy World", "Female Protagonist",
  "Game Elements", "Handsome Male Lead", "Love Interest Falls in Love First", "Magic",
  "Male Protagonist", "Misunderstandings", "Modern Day", "Monsters",
  "Nobles", "Overpowered Protagonist", "Protagonist Strong from the Start", "Reincarnation",
  "Revenge", "Royalty", "Schemes And Conspiracies", "Special Abilities",
  "Strong Love Interests", "Sword And Magic", "Transmigration", "Transported to Another World",
  "Weak to Strong", "Wealthy Characters"
];

function tagSlug(name) {
  return TAG_SLUGS[name] || toSlug(name);
}

// Nama tag yang cocok dengan teks: yang sama persis saja, atau yang diawali lalu yang mengandung teks.
function matchTags(text) {
  var lower = String(text || "").trim().toLowerCase();
  var query = toSlug(lower);
  if (!query) return [];
  var starts = [];
  var contains = [];
  for (var i = 0; i < TAGS.length; i++) {
    var name = TAGS[i];
    var slug = toSlug(name);
    if (name.toLowerCase() === lower || slug === query || tagSlug(name) === query) return [name];
    if (slug.indexOf(query) === 0) starts.push(name);
    else if (slug.indexOf(query) > 0) contains.push(name);
  }
  return starts.concat(contains);
}

/* ----------------------------- plugin ----------------------------- */

function WuxiaWorldV2() {
  this.id = "wuxiaworldv2";
  this.name = "wuxiaworldv2";
  this.version = "1.4.0";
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
      label: "Tag populer (mengalahkan Genre)",
      value: "",
      options: [{ label: "Semua tag", value: "" }].concat(POPULAR_TAGS.map(function (name) {
        return { label: name, value: tagSlug(name) };
      }))
    },
    tag_text: {
      type: filterLib.FilterTypes.TextInput,
      label: "Tag lain, ketik nama (mengalahkan yang di atas)",
      value: "",
      autocomplete: true // saran otomatis, bila versi aplikasi mendukung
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
  var tag = (chosen && chosen.value) || "";
  var text = String((typed && typed.value) || "").trim();
  if (toSlug(text)) {
    var matches = matchTags(text);
    if (matches.length !== 1) {
      return Promise.reject(new Error(matches.length
        ? "Ada " + matches.length + " tag yang cocok, ketik lebih lengkap: " + matches.slice(0, 8).join(", ")
        : 'Tag "' + text + '" tidak ada di daftar.'));
    }
    tag = tagSlug(matches[0]);
  }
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

WuxiaWorldV2.prototype.getFilterSuggestions = function (filterKey, query) {
  if (filterKey !== "tag_text" || toSlug(query).length < 2) return Promise.resolve([]);
  return Promise.resolve(matchTags(query).slice(0, 15).map(function (name) {
    return { label: name, value: name };
  }));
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
