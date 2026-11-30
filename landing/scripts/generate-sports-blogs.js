import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as cheerio from 'cheerio';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const ARTICLES_DIR = path.join(ROOT_DIR, 'content', 'articles');
const REGISTRY_PATH = path.join(ROOT_DIR, 'content', 'published-sports.json');

// Ensure content and articles directories exist
if (!fs.existsSync(ARTICLES_DIR)) {
  fs.mkdirSync(ARTICLES_DIR, { recursive: true });
}

// Load or initialize publication registry
function loadRegistry() {
  if (fs.existsSync(REGISTRY_PATH)) {
    try {
      return JSON.parse(fs.readFileSync(REGISTRY_PATH, 'utf-8'));
    } catch {
      return {};
    }
  }
  return {};
}

function saveRegistry(registry) {
  fs.writeFileSync(REGISTRY_PATH, JSON.stringify(registry, null, 2), 'utf-8');
}

// Convert string to safe filename slug
function slugify(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

// Decode common HTML entities from scraped competition names
function decodeHtmlEntities(text) {
  return text
    .replace(/&#x27;/gi, "'")
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

// Deterministic hash to vary article format per event
function hashString(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) - hash + str.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

// ---------------------------------------------------------------------------
// 1. Scrape Cricbuzz International Series (Excluding Past Months)
// ---------------------------------------------------------------------------
async function fetchCricketSeries() {
  console.log('🏏 Fetching international cricket series from Cricbuzz...');
  const res = await fetch('https://www.cricbuzz.com/cricket-schedule/series/international', {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
    }
  });

  if (!res.ok) {
    throw new Error(`Failed to fetch Cricbuzz: ${res.status} ${res.statusText}`);
  }

  const html = await res.text();
  const $ = cheerio.load(html);

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth(); // 0-indexed

  const seriesList = [];

  $('div.w-full.flex').each((_, el) => {
    const monthHeader = $(el).find('div[class*="capitalize"]').first().text().trim();
    if (!monthHeader) return;

    // Parse month (e.g. "october 2026")
    const parsedMonthDate = new Date(Date.parse(monthHeader + " 01"));
    if (isNaN(parsedMonthDate.getTime())) return;

    const seriesYear = parsedMonthDate.getFullYear();
    const seriesMonth = parsedMonthDate.getMonth();

    $(el).find('a[href*="/cricket-series/"]').each((_, a) => {
      const title = $(a).find('.text-ellipsis').first().text().trim();
      const dateRange = $(a).find('.text-cbTxtSec').first().text().trim();
      const href = $(a).attr('href') || '';

      const idMatch = href.match(/\/cricket-series\/(\d+)\//);
      const seriesId = idMatch ? idMatch[1] : slugify(title);

      // Check if series is still active or future
      // If the month header is in the past, verify if dateRange spills into current month
      const isPastMonth = seriesYear < currentYear || (seriesYear === currentYear && seriesMonth < currentMonth);
      if (isPastMonth) {
        // Double check date range (e.g. "Sep 24 - Oct 31")
        const endMonthMatch = dateRange.match(/-\s*([A-Za-z]+)\s*(\d+)?/);
        if (endMonthMatch) {
          const endMonthName = endMonthMatch[1];
          const endDate = new Date(Date.parse(`${endMonthName} 01, ${seriesYear}`));
          if (!isNaN(endDate.getTime())) {
            const endYear = endDate.getFullYear();
            const endMonth = endDate.getMonth();
            if (endYear < currentYear || (endYear === currentYear && endMonth < currentMonth)) {
              return; // Expired series in past
            }
          } else {
            return;
          }
        } else {
          return;
        }
      }

      if (title && !seriesList.some(s => s.id === seriesId)) {
        seriesList.push({
          sport: 'cricket',
          id: seriesId,
          title,
          month: monthHeader,
          dateRange,
          url: href.startsWith('http') ? href : `https://www.cricbuzz.com${href}`
        });
      }
    });
  });

  console.log(`✅ Found ${seriesList.length} active or upcoming cricket series.`);
  return seriesList;
}

// ---------------------------------------------------------------------------
// 2. Scrape ESPN Football Competitions
// ---------------------------------------------------------------------------
async function fetchFootballCompetitions() {
  console.log('⚽ Fetching football competitions from ESPN...');
  const res = await fetch('https://www.espn.in/football/competitions', {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36'
    }
  });

  if (!res.ok) {
    throw new Error(`Failed to fetch ESPN: ${res.status} ${res.statusText}`);
  }

  const html = await res.text();
  const regex = /href="(https:\/\/www\.espn\.in\/football\/league\/_\/name\/([^"]+))"[^>]*>[\s\S]*?<h2 class="[^"]*TeamLinks__Name[^"]*">([^<]+)<\/h2>/g;

  const competitions = [];
  let match;
  while ((match = regex.exec(html)) !== null) {
    const fullUrl = match[1];
    const leagueCode = match[2].trim();
    const name = decodeHtmlEntities(match[3].trim());

    if (name && !competitions.some(c => c.id === leagueCode)) {
      competitions.push({
        sport: 'football',
        id: leagueCode,
        title: name,
        url: fullUrl
      });
    }
  }

  console.log(`✅ Found ${competitions.length} football leagues and competitions.`);
  return competitions;
}

// ---------------------------------------------------------------------------
// 3. Dynamic Sport Context & Editorial Format Selection
// ---------------------------------------------------------------------------
function getSportContext(event) {
  const titleLower = event.title.toLowerCase();
  const isCricket = event.sport === 'cricket';

  if (isCricket) {
    let formatLabel = 'International Cricket Series';
    let actionPhrase = 'follow every over, wicket, and run chase';
    let stakesPhrase = 'Both sides test their squad depth and form across the series.';

    if (titleLower.includes('world cup') || titleLower.includes('qualifier')) {
      formatLabel = 'ICC Tournament / Qualifier';
      actionPhrase = 'track every group match, net run-rate swing, and knockout game';
      stakesPhrase = 'Points, net run rate, and qualification spots are on the line in every match.';
    } else if (titleLower.includes('t20')) {
      formatLabel = 'T20 International';
      actionPhrase = 'catch the powerplay overs, middle-overs wickets, and death-over finishes';
      stakesPhrase = 'Short-format 20-over matches leave little room for slow starts.';
    } else if (titleLower.includes('odi') || titleLower.includes('tri-')) {
      formatLabel = 'One-Day International (ODI)';
      actionPhrase = 'follow the 50-over innings, partnerships, and run chases';
      stakesPhrase = 'Each 50-over fixture tests batting pacing and bowling depth.';
    } else if (titleLower.includes('test')) {
      formatLabel = 'Test Cricket';
      actionPhrase = 'follow each session, new-ball spell, and fourth-innings chase';
      stakesPhrase = 'Five-day Test cricket rewards patience, session control, and bowling discipline.';
    }

    return {
      formatLabel,
      actionPhrase,
      stakesPhrase,
      southAsiaChannels: 'T Sports, Star Sports 1, Sony Sports Network',
      ukChannels: 'Sky Sports Cricket, TNT Sports',
      naChannels: 'Willow TV, ESPN+',
      menaChannels: 'Criclife, beIN Sports',
      image: '/uploads/cricket-background-picture_50KB.jpg'
    };
  }

  // Football context
  let formatLabel = 'Football Competition';
  let actionPhrase = 'follow every matchday, goal, and table shift';
  let stakesPhrase = 'Clubs compete for points, form, and silverware across the campaign.';

  if (titleLower.includes('champions') || titleLower.includes('europa') || titleLower.includes('conference') || titleLower.includes('libertadores')) {
    formatLabel = 'Continental Club Competition';
    actionPhrase = 'follow group-stage fixtures and two-legged knockout ties';
    stakesPhrase = 'Top clubs meet across home and away legs for a spot in the next round.';
  } else if (titleLower.includes('world cup') || titleLower.includes('qualifying') || titleLower.includes('nations') || titleLower.includes('copa') || titleLower.includes('euro')) {
    formatLabel = 'International Football';
    actionPhrase = 'follow national team fixtures, group standings, and qualifiers';
    stakesPhrase = 'National squads compete for tournament qualification and ranking points.';
  } else if (titleLower.includes('cup') || titleLower.includes('trophy')) {
    formatLabel = 'Knockout Cup Competition';
    actionPhrase = 'follow single-elimination ties, extra time, and penalty shootouts';
    stakesPhrase = 'Knockout rounds mean one bad half can end a cup run.';
  } else if (titleLower.includes('premier league') || titleLower.includes('laliga') || titleLower.includes('serie a') || titleLower.includes('bundesliga') || titleLower.includes('ligue 1') || titleLower.includes('mls')) {
    formatLabel = 'Top-Flight Domestic League';
    actionPhrase = 'follow weekly matchdays, title races, and top-four battles';
    stakesPhrase = 'Weekly league fixtures decide the title race, continental spots, and relegation.';
  }

  return {
    formatLabel,
    actionPhrase,
    stakesPhrase,
    southAsiaChannels: 'Sony Sports Network (Sony Ten 1 & 2), Star Sports Select HD, T Sports',
    ukChannels: 'Sky Sports Football, TNT Sports',
    naChannels: 'ESPN+, Peacock, Paramount+',
    menaChannels: 'beIN Sports 1 Premium, TOD',
    image: '/uploads/sports-event.jpg'
  };
}

const ARTICLE_FORMATS = [
  {
    id: 'broadcast-guide',
    name: 'Matchday & Broadcast Guide',
    titleTemplate: (name) => `How to Watch ${name} Live Stream: TV Channels, Schedule & HD Links on Dekho Prime`,
    llmAngle: 'Lead with regional TV broadcast channels and multi-server failover, then cover tournament stakes, quick setup on Web/APK, and 3 concise FAQs.'
  },
  {
    id: 'tournament-preview',
    name: 'Tournament Preview & Streaming Hub',
    titleTemplate: (name) => `${name} Live Streaming Guide: Fixtures, Key Storylines & Free HD Watch Options`,
    llmAngle: 'Open as an editorial tournament preview highlighting what makes this competition exciting, followed by schedule details, channel list, Dekho Prime features, and FAQs.'
  },
  {
    id: 'tv-streaming-guide',
    name: 'Big-Screen Android TV & Cord-Cutter Guide',
    titleTemplate: (name) => `Watch ${name} on Android TV, Firestick & Web Free in HD via Dekho Prime`,
    llmAngle: 'Focus on big-screen living-room streaming (Android TV, Google TV, Firestick, 0-9 remote channel dialing, BDIX low-buffer 1080p), then cover broadcast channels and schedule.'
  },
  {
    id: 'mobile-playbook',
    name: 'Mobile & On-the-Go Streaming Playbook',
    titleTemplate: (name) => `${name} Live on Mobile & Web: Kickoff Alerts, Arena Clash & Free HD Streams`,
    llmAngle: 'Highlight watching on the go via mobile browser or Android APK, Arena Clash live cards with BST kickoff countdowns, zero-drain match alerts, and regional broadcasters.'
  },
  {
    id: 'quick-start-faq',
    name: 'Quick-Start Hub & Matchday FAQ',
    titleTemplate: (name) => `${name} Live Stream FAQ: Where to Watch Free Online, Channels & App Setup`,
    llmAngle: 'Use a crisp, scannable layout with a quick-reference summary table, direct streaming steps (Web & APK), regional channel breakdown, and an expanded 4-question FAQ.'
  }
];

function pickArticleFormat(event) {
  const idx = hashString(`${event.sport}:${event.id}:${event.title}`) % ARTICLE_FORMATS.length;
  return ARTICLE_FORMATS[idx];
}

// ---------------------------------------------------------------------------
// 4. AI Article Content Generation (Gemini / OpenAI / Dynamic Fallback)
// ---------------------------------------------------------------------------
async function generateArticleWithLLM(event) {
  const geminiKey = process.env.GEMINI_API_KEY;
  const openaiKey = process.env.OPENAI_API_KEY;

  const today = new Date().toISOString().split('T')[0];
  const ctx = getSportContext(event);
  const format = pickArticleFormat(event);
  const generatedTitle = format.titleTemplate(event.title);

  const prompt = `You are a professional sports journalist and SEO content specialist for "Dekho Prime" (a premier live TV & sports streaming platform).
Write an engaging, SEO-optimized blog article in Markdown promoting Dekho Prime for the following sports competition:

Sport: ${event.sport.toUpperCase()} (${ctx.formatLabel})
Event Name: ${event.title}
Dates/Timing: ${event.dateRange || event.month || 'Current Season'}
Official Reference URL: ${event.url}
Editorial Angle (${format.name}): ${format.llmAngle}

Guidelines:
1. Include YAML frontmatter at the very top:
---
title: "${generatedTitle}"
description: "Stream ${event.title} live in HD on Dekho Prime. Get ${ctx.formatLabel.toLowerCase()} coverage, regional TV broadcast channels (${ctx.southAsiaChannels.split(',')[0]} & more), and Android / TV app links."
date: ${today}
author: Dekho Prime Sports Desk
lang: en
tags:
  - ${event.sport}
  - ${slugify(event.title)}
  - live-stream
  - sports
  - dekhoprime
image: ${ctx.image}
---

2. Writing & Structure Rules (Strict — No AI Slop):
- Write in clear, direct, journalistic prose. Short sentences, active voice, concrete facts.
- BANNED phrases & clichés: "gearing up", "flawless", "ultimate", "unforgettable", "unmissable", "thrilling", "delivers drama", "hit differently", "elevate", "seamless", "look no further", "crucial moments", "In today's...", "Whether you are... or...".
- Do NOT use exclamation-mark hype or filler transitions ("In this guide, we break down..."). Start directly with useful schedule, broadcast, or streaming facts.
- Follow the "${format.name}" structure: ${format.llmAngle}
- Cover regional TV broadcasters (${ctx.southAsiaChannels}, ${ctx.ukChannels}, ${ctx.naChannels}, ${ctx.menaChannels}).
- Mention only real Dekho Prime features:
    * Arena Clash live cards with BST kickoff countdowns and team badges.
    * Multi-server HUD switching (S1–S4 / BDIX) inside the player.
    * Android mobile APK + Android TV / Google TV APK with 0–9 direct remote channel dialing.
    * Zero-drain kickoff alerts in app settings.
- Include direct links to [Official Web App](https://dekhoprime.live) and [Dekho Prime Downloads](https://dekhoprime.live/downloads/).

Only return the Markdown content with frontmatter. No surrounding markdown backticks or commentary.`;

  // 1. Try Gemini
  if (geminiKey) {
    try {
      console.log(`🤖 Generating [${format.id}] article using Gemini for "${event.title}"...`);
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.75, maxOutputTokens: 2500 }
          })
        }
      );
      if (response.ok) {
        const data = await response.json();
        let text = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text) {
          text = text.replace(/^```markdown\n/, '').replace(/\n```$/, '').trim();
          return text;
        }
      }
    } catch (err) {
      console.warn(`Gemini API generation failed: ${err.message}. Trying OpenAI/fallback...`);
    }
  }

  // 2. Try OpenAI
  if (openaiKey) {
    try {
      console.log(`🤖 Generating [${format.id}] article using OpenAI for "${event.title}"...`);
      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${openaiKey}`
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          messages: [{ role: 'user', content: prompt }],
          temperature: 0.75
        })
      });
      if (response.ok) {
        const data = await response.json();
        let text = data.choices?.[0]?.message?.content;
        if (text) {
          text = text.replace(/^```markdown\n/, '').replace(/\n```$/, '').trim();
          return text;
        }
      }
    } catch (err) {
      console.warn(`OpenAI API generation failed: ${err.message}. Using built-in template...`);
    }
  }

  // 3. Fallback Built-in Dynamic SEO Template (Offline / Local test)
  console.log(`📝 Using dynamic [${format.id}] SEO template for "${event.title}"...`);
  return buildFallbackArticle(event, today, ctx, format);
}

function buildFallbackArticle(event, today, ctx = getSportContext(event), format = pickArticleFormat(event)) {
  const eventName = event.title;
  const timing = event.dateRange || event.month || 'Current Season';
  const title = format.titleTemplate(eventName);

  const descriptions = {
    'broadcast-guide': `TV channels, regional broadcasters (${ctx.southAsiaChannels.split(',')[0]} & more), and live stream links for ${eventName} (${timing}) on Dekho Prime.`,
    'tournament-preview': `${eventName} (${timing}) overview, schedule window, official broadcasters, and how to watch live on Web or Android TV.`,
    'tv-streaming-guide': `Stream ${eventName} on Android TV, Google TV, Firestick, or desktop browser. Includes 0–9 channel dialing setup and regional TV channels.`,
    'mobile-playbook': `Follow ${eventName} on mobile browser or Android APK with BST kickoff times, Arena Clash cards, and match alerts.`,
    'quick-start-faq': `Quick-start guide for ${eventName}: regional TV networks, Web/APK setup steps, server switching, and common questions.`
  };

  const frontmatter = `---
title: "${title}"
description: "${descriptions[format.id] || descriptions['broadcast-guide']}"
date: ${today}
author: Dekho Prime Sports Desk
lang: en
tags:
  - ${event.sport}
  - ${slugify(eventName)}
  - live-stream
  - sports
  - dekhoprime
image: ${ctx.image}
---`;

  const channelsBlock = `- **Bangladesh & South Asia:** ${ctx.southAsiaChannels}
- **United Kingdom & Europe:** ${ctx.ukChannels}
- **North America:** ${ctx.naChannels}
- **Middle East & North Africa:** ${ctx.menaChannels}`;

  const watchStepsBlock = `### Web Browser
1. Open [dekhoprime.live](https://dekhoprime.live).
2. Go to **Sports** or select **${eventName}** in **Arena Clash**.
3. Pick a channel feed. If one server stalls, switch servers from the player HUD.

### Android Mobile & Android TV
1. Download the **Mobile APK** or **Android TV APK** from [Dekho Prime Downloads](https://dekhoprime.live/downloads/).
2. Sign in with Google (or enter the 6-character code at \`dekhoprime.live/activate\` on TV) to sync favorites.`;

  const overviewBlock = `- **Sport:** ${event.sport.toUpperCase()} (${ctx.formatLabel})
- **Competition:** ${eventName}
- **Schedule Window:** ${timing}
- **Official Hub:** [${eventName} Coverage](${event.url})`;

  const faqStandard = `## Frequently Asked Questions

### Is ${eventName} free to watch on Dekho Prime?
Yes. Dekho Prime streams live sports channels without a paid subscription.

### Does it work on Android TV and Google TV?
Yes. Install the leanback APK from the [Downloads Page](https://dekhoprime.live/downloads/). It supports D-pad navigation and \`0–9\` direct remote channel dialing.

### How do I get match start alerts?
Enable ${event.sport} notifications in the Dekho Prime app settings to receive kickoff reminders.`;

  if (format.id === 'tournament-preview') {
    return `${frontmatter}

# ${eventName}: Fixtures, Broadcasters & Live Stream Guide

**${eventName}** runs during **${timing}** (${ctx.formatLabel}). ${ctx.stakesPhrase}

Use this page to check official regional TV channels and stream matches live on [Dekho Prime](https://dekhoprime.live) so you can ${ctx.actionPhrase}.

---

## Competition Snapshot

${overviewBlock}

---

## Official TV & Streaming Broadcasters

${channelsBlock}

Dekho Prime links these sports feeds with multi-server failover inside the player HUD.

---

## How to Watch

${watchStepsBlock}

---

${faqStandard}
`;
  }

  if (format.id === 'tv-streaming-guide') {
    return `${frontmatter}

# Watch ${eventName} on Android TV, Firestick & Web

You can stream **${eventName}** (${timing}) on a smart TV, Firestick, or desktop browser through **Dekho Prime**. ${ctx.stakesPhrase}

---

## TV & Player Controls

- **0–9 Remote Channel Dialing:** Press number keys (\`0–9\`) on your Android TV or Google TV remote to jump directly to a sports channel.
- **In-Player Server Switching:** Switch between BDIX and backup servers (\`S1–S4\`) inside the player HUD if a feed buffers.

---

## Setup Steps

${watchStepsBlock}

---

## ${eventName} Broadcasters by Region

${channelsBlock}

---

## Event Details

${overviewBlock}

---

${faqStandard}
`;
  }

  if (format.id === 'mobile-playbook') {
    return `${frontmatter}

# ${eventName} on Mobile & Web: Kickoff Times, Alerts & Live Streams

Follow **${eventName}** (${timing}) on your phone or tablet via [dekhoprime.live](https://dekhoprime.live) or the Android Mobile APK to ${ctx.actionPhrase}.

---

## Mobile Features

- **Arena Clash Cards:** Live match cards with team badges and localized BST kickoff times.
- **Match Alerts:** Enable ${event.sport} notifications in settings to get pinged before kickoff.
- **Multi-Server Player:** Switch backup streams directly from the player HUD on cellular or Wi-Fi.

---

## Quick Start

${watchStepsBlock}

---

## Official Broadcast Networks

${channelsBlock}

---

## Competition Details

${overviewBlock}

---

${faqStandard}
`;
  }

  if (format.id === 'quick-start-faq') {
    return `${frontmatter}

# ${eventName} Live Stream FAQ: Channels, Schedule & Setup

Reference guide for watching **${eventName}** (${timing}) on web, Android phones, and Android TV.

---

## Quick Reference

| Detail | Info |
| :--- | :--- |
| **Competition** | ${eventName} |
| **Category** | ${event.sport.toUpperCase()} — ${ctx.formatLabel} |
| **Schedule** | ${timing} |
| **Web App** | [dekhoprime.live](https://dekhoprime.live) |
| **APK Downloads** | [Mobile & Android TV APKs](https://dekhoprime.live/downloads/) |
| **Official Hub** | [${eventName}](${event.url}) |

---

## Regional TV Channels

${channelsBlock}

---

## Setup Steps

${watchStepsBlock}

---

## Frequently Asked Questions

### Is ${eventName} free on Dekho Prime?
Yes. Live sports channels on Dekho Prime are free with no subscription required.

### Which devices are supported?
Any modern web browser at [dekhoprime.live](https://dekhoprime.live), plus Android phones, tablets, Android TV, Google TV, and Firestick via the [Downloads Page](https://dekhoprime.live/downloads/).

### What should I do if a stream buffers?
Open the player HUD and switch to an alternate server (\`S1–S4\` or BDIX).

### How do I turn on kickoff reminders?
Enable ${event.sport} notifications in the Dekho Prime app settings.
`;
  }

  // Default: 'broadcast-guide'
  return `${frontmatter}

# How to Watch ${eventName} Live: TV Channels & Streaming

**${eventName}** takes place during **${timing}**. ${ctx.stakesPhrase} Here are the regional TV networks carrying the ${ctx.formatLabel} action and how to watch on [Dekho Prime](https://dekhoprime.live).

---

## Official TV Broadcast Channels

${channelsBlock}

Dekho Prime carries these sports channels with multi-server switching inside the player HUD.

---

## Competition Details

${overviewBlock}

---

## How to Watch on Dekho Prime

${watchStepsBlock}

---

${faqStandard}
`;
}

// ---------------------------------------------------------------------------
// 4. Main Pipeline Controller
// ---------------------------------------------------------------------------
async function main() {
  const args = process.argv.slice(2);
  const sportArg = args.find(a => a.startsWith('--sport='))?.split('=')[1] || 'all';
  const queryArg = args.find(a => a.startsWith('--query='))?.split('=')[1] || '';
  const limitArg = parseInt(args.find(a => a.startsWith('--limit='))?.split('=')[1] || '5', 10);
  const forceArg = args.includes('--force');

  console.log(`\n======================================================`);
  console.log(`🚀 Dekho Prime Sports Promo Blog Automation Generator`);
  console.log(`   Sport: ${sportArg} | Query: "${queryArg}" | Limit: ${limitArg} | Force: ${forceArg}`);
  console.log(`======================================================\n`);

  const registry = loadRegistry();
  const queue = [];

  const queryTerms = queryArg ? queryArg.toLowerCase().split(',').map(t => t.trim()).filter(Boolean) : [];

  function matchesQuery(item) {
    if (queryTerms.length === 0) return true;
    const target = `${item.title} ${item.id} ${item.sport}`.toLowerCase();
    return queryTerms.some(term => target.includes(term));
  }

  // 1. Gather Cricket
  if (sportArg === 'all' || sportArg === 'cricket') {
    try {
      const cricket = await fetchCricketSeries();
      for (const item of cricket) {
        if (!matchesQuery(item)) continue;
        const key = `cricket:${item.id}`;
        if (forceArg || !registry[key]) {
          queue.push({ ...item, key });
        }
      }
    } catch (err) {
      console.error(`❌ Error fetching cricket series:`, err.message);
    }
  }

  // 2. Gather Football
  if (sportArg === 'all' || sportArg === 'football') {
    try {
      const football = await fetchFootballCompetitions();
      for (const item of football) {
        if (!matchesQuery(item)) continue;
        const key = `football:${item.id}`;
        if (forceArg || !registry[key]) {
          queue.push({ ...item, key });
        }
      }
    } catch (err) {
      console.error(`❌ Error fetching football competitions:`, err.message);
    }
  }

  console.log(`\n📋 Total new eligible events to generate blogs for: ${queue.length}`);

  if (queue.length === 0) {
    console.log('✨ No new tournaments or series need articles at this time. Everything is up to date!\n');
    return;
  }

  // Pick top N from queue
  const itemsToProcess = queue.slice(0, limitArg);
  console.log(`Processing top ${itemsToProcess.length} items...\n`);

  let generatedCount = 0;

  for (const item of itemsToProcess) {
    const slug = `watch-${slugify(item.title)}-live-stream`;
    const filePath = path.join(ARTICLES_DIR, `${slug}.md`);

    console.log(`✍️ Generating blog for: [${item.sport.toUpperCase()}] ${item.title}...`);

    try {
      const articleContent = await generateArticleWithLLM(item);
      fs.writeFileSync(filePath, articleContent, 'utf-8');

      // Update registry
      registry[item.key] = {
        title: item.title,
        sport: item.sport,
        slug,
        generatedAt: new Date().toISOString()
      };
      saveRegistry(registry);

      console.log(`   ✅ Saved: ${filePath}`);
      generatedCount++;
    } catch (err) {
      console.error(`   ❌ Failed to generate for ${item.title}:`, err.message);
    }

    // Gentle delay between requests
    await new Promise(r => setTimeout(r, 1000));
  }

  console.log(`\n🎉 Successfully generated ${generatedCount} new promotional articles!`);
  console.log(`📄 Articles are ready in: landing/content/articles/`);
  console.log(`📦 Registry updated in: landing/content/published-sports.json\n`);
}

main().catch(err => {
  console.error('Fatal error during blog generation:', err);
  process.exit(1);
});
