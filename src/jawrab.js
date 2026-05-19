// ===== Jawrab Core Application Engine =====
const BLOGGER_FEED_URL = "https://r-stolen4u.blogspot.com/feeds/posts/default", MAX_FEED_RESULTS = 500;
let currentStartIndex = 1, allFeedEntries = [], isFetching = false, hasMorePages = true;
let allVideos = [], allMediaItems = [], currentVideo = null, currentMediaItem = null;
let currentCategory = "all", currentSearch = "", currentView = "videos";
let favorites = JSON.parse(localStorage.getItem("videoFavorites")) || [];
let watchHistory = JSON.parse(localStorage.getItem("watchHistory")) || [];
let notInterestedVideos = JSON.parse(localStorage.getItem("notInterestedVideos")) || [];
let displayedVideos = 20, isLoading = false;
let userPreferences = JSON.parse(localStorage.getItem("userPreferences")) || { watchedVideos: 0, preferredCategories: {}, preferredTitles: {} };

const TMDB_API_KEY = "1427d0e123035564137327f27f47c86c", TMDB_BASE_URL = "https://api.themoviedb.org/3";
const TMDB_IMAGE_BASE = "https://image.tmdb.org/t/p/w500", TMDB_IMAGE_ORIGINAL = "https://image.tmdb.org/t/p/original", TMDB_PROFILE_BASE = "https://image.tmdb.org/t/p/w185";
const tmdbCache = new Map();

// UI Elements caching
const playerOverlay = document.getElementById("videoPlayer"), playerVideo = document.getElementById("playerVideo"), playerVideoWrapper = document.getElementById("playerVideoWrapper");
const playerControlsContainer = document.getElementById("playerControlsContainer"), playerProgressContainer = document.getElementById("playerProgressContainer"), playerProgressBar = document.getElementById("playerProgressBar"), playerProgressTouchArea = document.getElementById("playerProgressTouchArea");
const playerTimeDisplay = document.getElementById("playerTimeDisplay"), playerTimePreview = document.getElementById("playerTimePreview"), playerPreviewLine = document.getElementById("playerPreviewLine");
const playerMuteBtn = document.getElementById("playerMuteBtn"), playerFullscreenBtn = document.getElementById("playerFullscreenBtn"), playerStretchBtn = document.getElementById("playerStretchBtn");
const playerJumpForward = document.getElementById("playerJumpForward"), playerJumpBackward = document.getElementById("playerJumpBackward"), playerPulseEffect = document.getElementById("playerPulseEffect");
const body = document.body;

let ytPlayer = null, ytPlayerReady = false, ytDmIsPlaying = true, ytDmControlsVisible = false, ytDmFirstClick = true;
let ytDmCurrentTime = 0, ytDmDuration = 0, ytDmProgressInterval = null, ytDmHideControlsTimeout = null;

// Helpers
function formatTimeAgo(s) {
    const m = 60, h = 3600, d = 86400, w = 604800, mo = 2592e3, y = 31536e3;
    if (s < m) return "قبل ثانية";
    if (s < h) return `قبل ${Math.floor(s / m)} دقيقة`;
    if (s < d) return `قبل ${Math.floor(s / h)} ساعة`;
    if (s < w) return `قبل ${Math.floor(s / d)} يوم`;
    return "قبل فترة";
}
function formatTime(s) {
    if (isNaN(s) || s < 0) return "00:00";
    const m = Math.floor(s / 60), sec = Math.floor(s % 60);
    return `${m.toString().padStart(2, "0")}:${sec.toString().padStart(2, "0")}`;
}

let playerControlsTimeout = null;
function showControlsPlayer() {
    const controls = document.getElementById("playerControlsContainer");
    const progress = document.getElementById("playerProgressContainer");
    if (!controls || !progress) return;
    
    controls.classList.remove("hidden-controls");
    progress.classList.remove("hidden-controls");
    controls.style.opacity = "1";
    
    if (playerControlsTimeout) clearTimeout(playerControlsTimeout);
    
    const video = document.getElementById("playerVideo");
    try {
        if (video && !video.paused) {
            playerControlsTimeout = setTimeout(() => {
                controls.classList.add("hidden-controls");
                progress.classList.add("hidden-controls");
                controls.style.opacity = "0";
            }, 3000);
        }
    } catch (e) {
        console.error(e);
    }
}

function addVideoToHistory(videoId) {
    if (!watchHistory.includes(videoId)) {
        watchHistory.unshift(videoId);
    } else {
        watchHistory = watchHistory.filter(id => id !== videoId);
        watchHistory.unshift(videoId);
    }
    if (watchHistory.length > 100) {
        watchHistory = watchHistory.slice(0, 100);
    }
    localStorage.setItem("watchHistory", JSON.stringify(watchHistory));
    
    try {
        const video = allVideos.find(v => v.id === videoId);
        if (video) {
            userPreferences.watchedVideos = (userPreferences.watchedVideos || 0) + 1;
            if (!userPreferences.preferredCategories) userPreferences.preferredCategories = {};
            if (!userPreferences.preferredTitles) userPreferences.preferredTitles = {};
            if (video.categories) {
                video.categories.forEach(cat => {
                    userPreferences.preferredCategories[cat] = (userPreferences.preferredCategories[cat] || 0) + 1;
                });
            }
            userPreferences.preferredTitles[video.title] = (userPreferences.preferredTitles[video.title] || 0) + 1;
            localStorage.setItem("userPreferences", JSON.stringify(userPreferences));
        }
    } catch (e) {
        console.error("Error setting user preference in local storage:", e);
    }
}

// ===== FEATURE 2: AMBILIGHT BACKLIGHT DIRECT VIDEO CANVAS FLOW =====
let ambilightInterval = null;

function startAmbilight() {
    const video = document.getElementById('playerVideo');
    const canvas = document.getElementById('ambilightCanvas');
    if (!video || !canvas) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    
    if (ambilightInterval) clearInterval(ambilightInterval);
    ambilightInterval = setInterval(() => {
        if (video.paused || video.ended) return;
        try {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const data = imgData.data;
            let r = 0, g = 0, b = 0;
            for (let i = 0; i < data.length; i += 4) {
                r += data[i];
                g += data[i+1];
                b += data[i+2];
            }
            const count = data.length / 4;
            r = Math.round(r / count);
            g = Math.round(g / count);
            b = Math.round(b / count);
            
            // Set dynamic glowing page backdrop gradient smoothly
            const playerOverlay = document.getElementById('videoPlayer');
            if (playerOverlay) {
                playerOverlay.style.transition = 'background 0.5s ease';
                playerOverlay.style.background = `radial-gradient(circle at 50% 30%, rgba(${r}, ${g}, ${b}, 0.28) 0%, rgba(10, 13, 30, 0.98) 100%)`;
            }
        } catch (e) {
            // CORS stream fallback
        }
    }, 150);
}

function stopAmbilight() {
    if (ambilightInterval) {
        clearInterval(ambilightInterval);
        ambilightInterval = null;
    }
}

function updateAmbientFromThumbnail(url) {
    if (!url) return;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = url;
    img.onload = function() {
        try {
            const canvas = document.createElement('canvas');
            canvas.width = 10;
            canvas.height = 10;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, 10, 10);
            const data = ctx.getImageData(0, 0, 10, 10).data;
            let r = 0, g = 0, b = 0;
            for (let i = 0; i < data.length; i += 4) {
                r += data[i];
                g += data[i+1];
                b += data[i+2];
            }
            const count = data.length / 4;
            r = Math.min(255, Math.max(0, Math.round(r / count)));
            g = Math.min(255, Math.max(0, Math.round(g / count)));
            b = Math.min(255, Math.max(0, Math.round(b / count)));
            
            const playerOverlay = document.getElementById('videoPlayer');
            if (playerOverlay) {
                playerOverlay.style.transition = 'background 1.5s ease-in-out';
                playerOverlay.style.background = `radial-gradient(circle at 50% 30%, rgba(${r}, ${g}, ${b}, 0.22) 0%, #050716 80%)`;
            }
            
            const ambCanvas = document.getElementById('ambilightCanvas');
            if (ambCanvas) {
                const ambCtx = ambCanvas.getContext('2d');
                ambCtx.drawImage(img, 0, 0, ambCanvas.width, ambCanvas.height);
            }
        } catch (e) {
            applyDefaultAmbient();
        }
    };
    img.onerror = function() {
        applyDefaultAmbient();
    };
}

function applyDefaultAmbient() {
    const playerOverlay = document.getElementById('videoPlayer');
    if (playerOverlay) {
        playerOverlay.style.transition = 'background 1.5s ease';
        playerOverlay.style.background = 'radial-gradient(circle at 50% 30%, rgba(20, 25, 45, 0.98) 0%, #000 85%)';
    }
}

// Attach HTML5 visual events for Ambilight
if (playerVideo) {
    playerVideo.addEventListener('play', () => {
        showControlsPlayer();
        startAmbilight();
    });
    playerVideo.addEventListener('pause', () => {
        showControlsPlayer();
        stopAmbilight();
    });
}

// TMDB Sync logic
async function searchTMDB(q, t = "movie", y = null) {
    try {
        let u = `${TMDB_BASE_URL}/search/${t}?api_key=${TMDB_API_KEY}&language=ar&query=${encodeURIComponent(q)}`;
        if (y) u += `&year=${y}`;
        const r = await fetch(u);
        const d = await r.json();
        return d.results && d.results.length > 0 ? d.results[0] : null;
    } catch { return null; }
}
async function getTMDBMovieDetails(id) {
    try {
        const u = `${TMDB_BASE_URL}/movie/${id}?api_key=${TMDB_API_KEY}&language=ar&append_to_response=credits`, r = await fetch(u);
        const d = await r.json();
        return {
            id: d.id, title: d.title, rating: d.vote_average ? Math.round(d.vote_average * 10) / 10 : 0,
            poster: d.poster_path ? `${TMDB_IMAGE_BASE}${d.poster_path}` : null, backdrop: d.backdrop_path ? `${TMDB_IMAGE_ORIGINAL}${d.backdrop_path}` : null,
            description: d.overview || "", genres: d.genres ? d.genres.map(g => g.name) : [], runtime: d.runtime,
            director: d.credits?.crew?.find(p => p.job === "Director") || null,
            cast: d.credits?.cast?.slice(0, 8).map(a => ({ id: a.id, name: a.name, character: a.character, profile: a.profile_path ? `${TMDB_PROFILE_BASE}${a.profile_path}` : null })) || [],
            productionCompanies: d.production_companies?.map(c => ({ id: c.id, name: c.name })) || [], tagline: d.tagline || "", type: "movie"
        };
    } catch { return null; }
}
async function getTMDBTVDetails(id) {
    try {
        const u = `${TMDB_BASE_URL}/tv/${id}?api_key=${TMDB_API_KEY}&language=ar&append_to_response=credits`, r = await fetch(u);
        const d = await r.json();
        return {
            id: d.id, title: d.name, rating: d.vote_average ? Math.round(d.vote_average * 10) / 10 : 0,
            poster: d.poster_path ? `${TMDB_IMAGE_BASE}${d.poster_path}` : null, backdrop: d.backdrop_path ? `${TMDB_IMAGE_ORIGINAL}${d.backdrop_path}` : null,
            description: d.overview || "", genres: d.genres ? d.genres.map(g => g.name) : [], seasons: d.number_of_seasons,
            status: d.status === "Ended" ? "منتهي" : d.status === "Returning Series" ? "مستمر" : d.status,
            cast: d.credits?.cast?.slice(0, 8).map(a => ({ id: a.id, name: a.name, character: a.character, profile: a.profile_path ? `${TMDB_PROFILE_BASE}${a.profile_path}` : null })) || [],
            productionCompanies: d.production_companies?.map(c => ({ id: c.id, name: c.name })) || [], tagline: d.tagline || "", type: "tv"
        };
    } catch { return null; }
}

async function enrichMediaFromTMDB(item) {
    const ck = `${item.title}_${item.type}_${item.year || ""}`;
    if (tmdbCache.has(ck)) return { ...item, ...tmdbCache.get(ck) };
    const ct = item.title.replace(/\([^)]*\)/g, "").replace(/\[[^\]]*\]/g, "").trim(), tt = item.type === "movie" ? "movie" : "tv", y = parseInt(item.year) || null;
    const sr = await searchTMDB(ct, tt, y);
    if (!sr) return item;
    let td = tt === "movie" ? await getTMDBMovieDetails(sr.id) : await getTMDBTVDetails(sr.id);
    if (!td) return item;
    const en = { ...item };
    en.posterUrl = td.poster || en.posterUrl;
    en.backdrop = td.backdrop || null;
    en.description = td.description || en.description;
    en.rating = td.rating || en.rating;
    if (td.genres && td.genres.length > 0) en.genre = td.genres.join(", ");
    en.cast = td.cast || [];
    en.director = td.director?.name || "";
    en.productionCompanies = td.productionCompanies || [];
    tmdbCache.set(ck, en);
    return en;
}

// XML Feed Integration
window.handleFeed = function(j) {
    if (!j || !j.feed) { isFetching = false; hasMorePages = false; return; }
    const e = j.feed.entry || [];
    allFeedEntries = allFeedEntries.concat(e);
    if (e.length === MAX_FEED_RESULTS) {
        currentStartIndex += MAX_FEED_RESULTS;
        isFetching = false;
        fetchNextChunk();
    } else {
        isFetching = false;
        hasMorePages = false;
        processAllEntries();
    }
};

function fetchBlogVideos() {
    currentStartIndex = 1; allFeedEntries = []; allVideos = []; allMediaItems = []; isFetching = false; hasMorePages = true;
    document.getElementById("videoContainer").innerHTML = '<div class="loading"><div class="spinner"></div></div>';
    fetchNextChunk();
}

function fetchNextChunk() {
    if (isFetching || !hasMorePages) return;
    isFetching = true;
    const s = document.createElement("script");
    s.src = BLOGGER_FEED_URL + "?alt=json-in-script&callback=handleFeed&max-results=" + MAX_FEED_RESULTS + "&start-index=" + currentStartIndex;
    document.body.appendChild(s);
    s.onload = () => document.body.removeChild(s);
}

function detectMediaType(c) {
    return /--anime--/i.test(c) ? "anime" : /--drama--/i.test(c) ? "drama" : /--series--/i.test(c) ? "series" : /--movie--/i.test(c) ? "movie" : null;
}

function parseQualityLinks(content) {
    const cleanContent = content.replace(/--subtitle--[\s\S]*?--subtitle--/gi, '');
    const qualityMap = [];
    const rx = /#(\d{3,4}p)\|(https?:\/\/[^#\s"'<>][^\s"'<>]*?)(?=#\d{3,4}p\||$|\s)/gi;
    let m;
    while ((m = rx.exec(cleanContent)) !== null) {
        qualityMap.push({ label: m[1], url: m[2].trim() });
    }
    return qualityMap;
}

function getVideoUrlFromPart(p) {
    if (!p) return null;
    const ym = p.match(/https?:\/\/(?:www\.)?(?:youtube\.com\/watch\?(?:[^"'\s]*&)?v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/i);
    if (ym) return { url: "youtube:" + ym[1], isYT: true, ytId: ym[1] };
    const qm = p.match(/#\d{3,4}p\|(https?:\/\/[^\s|"'<>]+)/i);
    if (qm) return { url: qm[1].trim(), isYT: false, ytId: null };
    const vm = p.match(/(https?:\/\/[^\s"'<>|]+\.(mp4|m3u8|avi|webm)(?:\?[^\s"'<>|]*)?)/i);
    if (vm) return { url: vm[0], isYT: false, ytId: null };
    return null;
}

function extractSubtitleFromContent(rawContent) {
    if (!rawContent) return null;
    let decoded = rawContent.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"');
    decoded = decoded.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '');
    const m = decoded.match(/--subtitle--([\s\S]*?)--subtitle--/i);
    return m ? m[1].trim() : null;
}

function parseSrtOrVtt(rawText) {
    if (!rawText || rawText.trim().length < 5) return [];
    let text = rawText.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"');
    text = text.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    const timeRx = /(\d{1,2}:\d{2}:\d{2}[,\.]\d{3}|\d{1,2}:\d{2}[,\.]\d{3})\s*-->\s*(\d{1,2}:\d{2}:\d{2}[,\.]\d{3}|\d{1,2}:\d{2}[,\.]\d{3})/;
    const cues = [];
    const lines = text.split('\n');
    let i = 0;
    while (i < lines.length) {
        const line = lines[i].trim();
        if (!line || line === 'WEBVTT' || line.startsWith('NOTE') || /^\d+$/.test(line)) { i++; continue; }
        const tm = line.match(timeRx);
        if (tm) {
            const start = parseTimeSpec(tm[1]), end = parseTimeSpec(tm[2]); i++;
            const txtLines = [];
            while (i < lines.length) {
                const l = lines[i].trim();
                if (!l) break;
                if (l.match(timeRx)) break;
                txtLines.push(l.replace(/<[^>]+>/g, '')); i++;
            }
            cues.push({ start, end, text: txtLines.join('\n').trim() });
        } else { i++; }
    }
    return cues;
}
function parseTimeSpec(t) {
    const p = t.replace(',', '.').split(':');
    if (p.length === 3) return +p[0] * 3600 + +p[1] * 60 + parseFloat(p[2]);
    return +p[0] * 60 + parseFloat(p[1]);
}

function parseMediaEntry(id, title, content, cats, mType, diff) {
    const clean = content.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, " ");
    const poster = (content.match(/(https?:\/\/[^\s"'<>]+\.(jpg|jpeg|png|gif|webp))/i) || ["https://via.placeholder.com/200x300"])[0];
    const mainQualities = parseQualityLinks(content);
    let mainVD = null;
    if (mainQualities.length > 0) mainVD = { url: mainQualities[0].url, isYT: false, ytId: null };
    else {
        const allLinks = content.match(/https?:\/\/[^\s"'<>|]+/g) || [];
        for (const l of allLinks) {
            const vd = getVideoUrlFromPart(l);
            if (vd) { mainVD = vd; break; }
        }
    }
    let desc = "", rating = 0;
    const eps = [];
    if (["series", "anime", "drama"].includes(mType)) {
        const epRx = /--ep--([\s\S]*?)--ep--/gi;
        let em, en = 1;
        while ((em = epRx.exec(content)) !== null) {
            const epC = em[1].trim(), parts = epC.split("|").map(p => p.trim());
            const eT = `الحلقة ${en}`;
            let eVD = null;
            for (let i = 1; i < parts.length; i++) {
                if (!eVD) eVD = getVideoUrlFromPart(parts[i]); if (eVD) break;
            }
            if (eVD) {
                eps.push({ num: en, title: eT, videoUrl: eVD.url, isYouTube: eVD.isYT, ytVideoId: eVD.ytId, thumbnail: poster });
            }
            en++;
        }
    }
    return {
        id, title, seriesKey: title, type: mType, typeLabel: mType, posterUrl: poster, mainVideoUrl: mainVD?.url,
        isYouTube: mainVD?.isYT || false, ytVideoId: mainVD?.ytId, description: desc, rating, year: "", genre: "",
        categories: cats, episodes: eps, subtitle: extractSubtitleFromContent(content), published: formatTimeAgo(diff)
    };
}

async function processAllEntries() {
    allVideos = []; allMediaItems = []; const ep = [];
    allFeedEntries.forEach(e => {
        const id = e.id?.$t, title = e.title?.$t || "بدون عنوان";
        const pub = new Date(e.published?.$t || new Date()), diff = Math.floor((new Date() - pub) / 1000);
        const content = e.content?.$t || "", cats = e.category ? e.category.map(c => c.term).filter(t => t !== "blogger") : [];
        const mType = detectMediaType(content);
        if (mType && id) {
            const mi = parseMediaEntry(id, title, content, cats, mType, diff);
            if (mi) {
                allMediaItems.push(mi);
                ep.push(enrichMediaFromTMDB(mi).then(en => {
                    const idx = allMediaItems.findIndex(m => m.id === mi.id);
                    if (idx !== -1) allMediaItems[idx] = en;
                }));
            }
        } else if (id) {
            const vUrl = (content.match(/(https?:\/\/[^\s]+\.(mp4|m3u8|avi|webm)(?:\?[^\s"'<>|]*)?)/i) || [null])[0];
            const ytm = content.match(/https?:\/\/(?:www\.)?(?:youtube\.com\/watch\?(?:[^"'\s]*&)?v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/i);
            let iYT = false, yId = null, fUrl = vUrl;
            if (ytm) { iYT = true; yId = ytm[1]; fUrl = "youtube:" + yId; }
            if (fUrl || iYT) {
                allVideos.push({
                    id, title, categories: cats, videoUrl: fUrl, thumbnailUrl: iYT ? `https://img.youtube.com/vi/${yId}/hqdefault.jpg` : "https://via.placeholder.com/300x169",
                    published: formatTimeAgo(diff), isFavorite: favorites.includes(id), isYouTube: iYT, ytVideoId: yId, subtitle: extractSubtitleFromContent(content)
                });
            }
        }
    });
    await Promise.all(ep);
    allMediaItems.forEach(mi => {
        if (mi.type === "movie" && mi.mainVideoUrl) {
            allVideos.push({ id: mi.id + "_movie", title: mi.title, categories: mi.categories, videoUrl: mi.mainVideoUrl, thumbnailUrl: mi.posterUrl, published: mi.published, isFavorite: favorites.includes(mi.id + "_movie"), isYouTube: mi.isYouTube, ytVideoId: mi.ytVideoId, subtitle: mi.subtitle, _isMediaMovie: true, _mediaId: mi.id });
        } else if (mi.episodes.length > 0) {
            mi.episodes.forEach(ep2 => {
                allVideos.push({ id: mi.id + "_ep_" + ep2.num, title: `${mi.title} - ${ep2.title}`, categories: mi.categories, videoUrl: ep2.videoUrl, thumbnailUrl: ep2.thumbnail, published: mi.published, isFavorite: favorites.includes(mi.id + "_ep_" + ep2.num), isYouTube: ep2.isYouTube, ytVideoId: ep2.ytVideoId, subtitle: ep2.subtitle, _isMediaEpisode: true, _mediaId: mi.id, _epNum: ep2.num });
            });
        }
    });

    document.getElementById("videoContainer").innerHTML = ""; displayedVideos = 20;
    setupInfiniteScroll(); renderMediaSections();
    displayVideos(allVideos); setupCategories(allVideos);
}

function renderMediaSections() {
    const w = document.getElementById("mediaSectionsWrapper"); if (!w) return; w.innerHTML = "";
    if (allMediaItems.length === 0) return;
    const s = document.createElement("div"); s.className = "media-section";
    s.innerHTML = '<div class="media-section-header"><div class="media-section-title"><i class="fas fa-play-circle"></i> أفلام ومسلسلات</div><button class="media-section-more" id="mediaSectionMoreBtn">المزيد</button></div><div class="media-scroll-row" id="mediaRowAll"></div>';
    const r = s.querySelector("#mediaRowAll"); allMediaItems.slice(0, 15).forEach(i => r.appendChild(createMediaCard(i)));
    w.appendChild(s); document.getElementById("mediaSectionMoreBtn").addEventListener("click", openMediaListOverlay);
}

function createMediaCard(i) {
    const c = document.createElement("div"); c.className = "media-card"; c.onclick = e => openMediaInPlayer(i.id);
    c.innerHTML = `<img class="media-card-poster" src="${i.posterUrl}" alt="${i.title}" loading="lazy"><div class="media-card-overlay"><div class="media-card-title">${i.title}</div></div><div class="media-card-type-badge">${i.typeLabel}</div>`;
    return c;
}

function openMediaListOverlay() {
    const o = document.getElementById("mediaListOverlay"); o.classList.add("active");
    const rs = document.getElementById("mediaListRows"); rs.innerHTML = "";
    ["movie", "series", "anime", "drama"].forEach(t => {
        const it = allMediaItems.filter(m => m.type === t); if (it.length === 0) return;
        const sd = document.createElement("div"); sd.className = "media-list-row-section";
        sd.innerHTML = `<div class="media-list-row-title">${t}</div><div class="media-list-row-scroll" id="row-${t}"></div>`;
        const sr = sd.querySelector(`#row-${t}`);
        it.forEach(i => {
            const card = createMediaCard(i); card.onclick = () => { o.classList.remove("active"); openMediaInPlayer(i.id); };
            sr.appendChild(card);
        });
        rs.appendChild(sd);
    });
    document.getElementById("mediaListBack").onclick = () => o.classList.remove("active");
}

function openMediaInPlayer(mId) {
    const i = allMediaItems.find(m => m.id === mId); if (!i) return;
    currentMediaItem = i;
    let te = null, fU, fIY, fYI, fTh;
    if (i.episodes && i.episodes.length > 0) {
        te = i.episodes[0]; fU = te.videoUrl; fIY = te.isYouTube; fYI = te.ytVideoId; fTh = te.thumbnail;
    } else {
        fU = i.mainVideoUrl; fIY = i.isYouTube; fYI = i.ytVideoId; fTh = i.posterUrl;
    }
    if (!fU) return;
    const vId = te ? (i.id + "_ep_" + te.num) : (i.id + "_movie");
    const t = { id: vId, title: te ? `${i.title} - ${te.title}` : i.title, categories: i.categories || [], videoUrl: fU, thumbnailUrl: fTh, isFavorite: favorites.includes(vId), isYouTube: fIY || false, ytVideoId: fYI || null, subtitle: te ? te.subtitle : i.subtitle };
    if (!allVideos.find(v => v.id === t.id)) allVideos.push(t);
    playVideo(t.id); showMediaDetailInPlayer(i, te);
}

function showMediaDetailInPlayer(i, aE) {
    document.getElementById("mediaDetailSection").style.display = "block"; document.getElementById("relatedVideosSection").style.display = "none";
    document.getElementById("mediaDetailTitle").textContent = i.title;
    document.getElementById("mediaDetailHeroPosterImg").src = i.posterUrl;
    const mr = document.getElementById("mediaDetailMetaRow"); mr.innerHTML = `<span>${i.typeLabel}</span>`;
    const gr = document.getElementById("mediaDetailGenreRow"); gr.innerHTML = "";
    if (i.genre) i.genre.split(",").forEach(g => gr.innerHTML += `<span class="media-detail-genre-tag">${g}</span>`);
    document.getElementById("mediaDetailDesc").textContent = i.description || "لا يوجد قصة";
}

// Global play handler with Ambilight active integration
window.playVideo = function(videoId) {
    clearSubtitleTimers();
    const video = allVideos.find(v => v.id === videoId); if (!video) return;
    currentVideo = video;
    addVideoToHistory(videoId);
    playerOverlay.style.display = 'flex';
    document.body.classList.add('player-open');
    document.getElementById('playerTitle').textContent = video.title;
    
    // Stop any existing ambilight
    stopAmbilight();
    
    const wrapper = document.getElementById('playerVideoWrapper');
    if (video.isYouTube) {
        wrapper.classList.add('yt-dm-active');
        playerVideo.pause(); playerVideo.removeAttribute('src');
        const oldIframe = document.getElementById('ytDmIframe'); if (oldIframe) oldIframe.remove();
        const newIframe = document.createElement('iframe');
        newIframe.id = 'ytDmIframe'; newIframe.allow = 'autoplay; fullscreen'; newIframe.allowFullscreen = true;
        newIframe.style.cssText = 'width:100%;height:calc(100% + 120px);top:-60px;position:absolute;left:0;border:none;';
        document.getElementById('ytDmIframeWrapper').appendChild(newIframe);
        newIframe.src = `https://www.youtube.com/embed/${video.ytVideoId}?autoplay=1&enablejsapi=1&controls=0&modestbranding=1&playsinline=1`;
        
        // Dynamic lighting based on thumbnail
        updateAmbientFromThumbnail(video.thumbnailUrl);
    } else {
        wrapper.classList.remove('yt-dm-active');
        playerVideo.src = video.videoUrl; playerVideo.poster = video.thumbnailUrl; playerVideo.load();
        playerVideo.play().catch(() => {});
        
        // Sampling active frame ambilight
        startAmbilight();
    }
    loadSubtitleTrack(video.subtitle);
    if (window._updatePcaBar) window._updatePcaBar();
};

window.closeVideoPlayer = function() {
    stopAmbilight();
    const po = document.getElementById('videoPlayer'); if (po) po.style.background = '#000000';
    playerVideo.pause(); playerVideo.removeAttribute('src'); playerVideo.load();
    playerOverlay.style.display = 'none'; document.body.classList.remove('player-open');
    const iframe = document.getElementById('ytDmIframe'); if (iframe) iframe.src = '';
};

// Subtitles parsing and ticking loops
let currentSubtitleText = null, subtitleOffset = 0, subtitleVisible = true, subtitleActivateTimers = [], subCues = [], subRafId = null;
function clearSubtitleTimers() { subtitleActivateTimers.forEach(t => clearTimeout(t)); subtitleActivateTimers = []; cancelAnimationFrame(subRafId); }

function loadSubtitleTrack(subText) {
    clearSubtitleTimers(); subtitleOffset = 0; subtitleVisible = true; subCues = [];
    const overlay = document.getElementById('subOverlay'); if (overlay) overlay.style.display = 'none';
    if (!subText || subText.trim().length < 5) { currentSubtitleText = null; updateSubtitleBtn(false, false); return; }
    subCues = parseSrtOrVtt(subText);
    if (subCues.length === 0) { currentSubtitleText = null; updateSubtitleBtn(false, false); return; }
    currentSubtitleText = subText;
    updateSubtitleBtn(true, true);
    subOverlayLoop();
}

function subOverlayLoop() {
    const overlay = document.getElementById('subOverlay'), overlayText = document.getElementById('subOverlayText');
    if (!overlay || !overlayText) { subRafId = requestAnimationFrame(subOverlayLoop); return; }
    const t = playerVideo.currentTime + subtitleOffset;
    const cue = subCues.find(c => t >= c.start && t <= c.end);
    if (cue && subtitleVisible) {
        overlayText.innerHTML = cue.text.replace(/\n/g, '<br>'); overlay.style.display = 'block';
    } else { overlay.style.display = 'none'; }
    subRafId = requestAnimationFrame(subOverlayLoop);
}

function updateSubtitleBtn(has, active) {
    const btn = document.getElementById('playerSubtitleBtn'); if (!btn) return;
    btn.style.display = has ? 'flex' : 'none'; btn.classList.toggle('active', active);
}

// Filters & Navigation
function displayVideos(videos) {
    const container = document.getElementById('videoContainer'); if (!container) return; container.innerHTML = "";
    videos.forEach(video => {
        const div = document.createElement("div"); div.className = "video-card"; div.onclick = () => playVideo(video.id);
        div.innerHTML = `<div class="thumbnail"><img src="${video.thumbnailUrl}"><div class="play-icon"><i class="fas fa-play"></i></div></div><div class="video-info"><div class="video-title">${video.title}</div></div>`;
        container.appendChild(div);
    });
}
function setupCategories(videos) {
    const cc = document.getElementById('categories'); if (!cc) return; cc.innerHTML = '<button class="category-btn active" data-category="all">الكل</button>';
    const sc = new Set(); videos.forEach(v => v.categories.forEach(c => sc.add(c)));
    sc.forEach(c => {
        const btn = document.createElement('button'); btn.className = 'category-btn'; btn.textContent = c; btn.onclick = () => filterByCategory(c);
        cc.appendChild(btn);
    });
}
function filterByCategory(cat) {
    const f = cat === 'all' ? allVideos : allVideos.filter(v => v.categories.includes(cat));
    displayVideos(f);
}
function setupInfiniteScroll() {
    window.addEventListener('scroll', () => {
        if (isLoading) return;
        if (window.innerHeight + window.scrollY >= document.body.offsetHeight - 500 && displayedVideos < allVideos.length) {
            displayedVideos += 20; displayVideos(allVideos.slice(0, displayedVideos));
        }
    });
}

// Window actions exports
window.openSnsOverlay = () => document.getElementById('snsOverlay').classList.add('active');
window.closeSnsOverlay = () => document.getElementById('snsOverlay').classList.remove('active');
window.toggleFavorite = (e, id) => {
    e.stopPropagation(); const v = allVideos.find(x => x.id === id); if (!v) return;
    v.isFavorite = !v.isFavorite;
    favorites = v.isFavorite ? [...favorites, id] : favorites.filter(x => x !== id);
    localStorage.setItem('videoFavorites', JSON.stringify(favorites));
    document.getElementById('playerFavBtn')?.classList.toggle('active', v.isFavorite);
};

// Start initialization
document.addEventListener("DOMContentLoaded", () => {
    fetchBlogVideos();
    document.getElementById('closePlayer').onclick = window.closeVideoPlayer;
});
