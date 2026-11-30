export const siteConfig = {
  name: "Dekho Prime",
  tagline: "Free Live TV, Sports, Movies & Shows",
  description: "Official portal for Dekho Prime — stream 1000+ Live TV channels, live cricket & sports, movies, and TV shows online in HD. Download Android mobile and Android TV apps.",
  siteUrl: process.env.SITE_URL || "https://dplive.pages.dev",
  blogBaseUrl: process.env.BLOG_URL || "https://dplive.pages.dev",
  author: "Dekho Prime Team",
  twitterHandle: "@dekhoprime",
  fbAppId: "1636364628119609",
  googleSiteVerification: "j32TdHhf2XF0EB5R6uWoHhQI78YGMhqRsXyEffqX8pw",
  defaultOgImage: "/uploads/dekho-prime-og-1200x630.webp",
  logoUrl: "/uploads/dekho-prime-icon-header-128.webp",
  horizontalLogo: "/uploads/dekho-prime-horizontal-logo.webp",
  horizontalLogoPng: "/uploads/dekho-prime-horizontal-logo.png",
  icon192: "/uploads/dekho-prime-icon-192.webp",
  icon512: "/uploads/dekho-prime-512x512.webp",

  // Minimalist Color Palette (Max 3 Color Types)
  // 1. Accent: Dekho Prime Crimson Red (#ea383e)
  // 2. Dark Background: Obsidian Black (#09090b / #121215)
  // 3. Text & Borders: Clean Silver & White (#f4f4f5 / #a1a1aa / #27272a)
  colors: {
    accent: "#ea383e",
    accentHover: "#f04e54",
    bgDark: "#09090b",
    bgCard: "#121215",
    border: "#27272a",
    textPrimary: "#f4f4f5",
    textMuted: "#a1a1aa",
  },

  // Key External & Internal Links
  links: {
    webApp: "https://dekhoprime.live",
    mobileApk: "https://github.com/imShakil/bdix/releases/latest/download/dekho-prime-mobile.apk",
    tvApk: "https://github.com/imShakil/bdix/releases/latest/download/dekho-prime-tv.apk",
    apkPure: "https://apkpure.com/p/com.imshakil.bdiptv",
    githubRepo: "https://github.com/imShakil/bdix",
    githubReleases: "https://github.com/imShakil/bdix/releases",
    githubIssues: "https://github.com/imShakil/bdix/issues",
    telegram: "https://t.me/dekhoprime",
    telegramGroup: "https://t.me/+DBjA_AdCuoY1MTQ9",
    facebook: "https://fb.com/dekhoprime.live",
    instagram: "https://instagram.com/dekhoprime.live",
    email: "mailto:hello@dekhoprime.live",
    m3uPlaylistBlog: "https://blog.dekhoprime.live/search/label/IPTV",
  },

  nav: [
    { label: "Home", href: "/" },
    { label: "Web App", href: "https://dekhoprime.live", external: true },
    { label: "Downloads", href: "/downloads/" },
    { label: "Changelog", href: "/changelog/" },
    { label: "Articles & Blog", href: "/article/" }
  ],

  latestRelease: {
    version: "v4.4.2",
    releaseDate: "October 28, 2026",
    status: "Latest Stable Release",
    changelog: [
      {
        platform: "Android TV / Google TV",
        tag: "TV",
        items: [
          "Direct Remote Channel Dialing: Press number keys (0–9) on your TV remote to instantly jump to any live TV channel with an on-screen preview HUD.",
          "Instant BDIX Streaming: Automatic high-speed BDIX FTP linking across movies, series, Asian dramas, and search results.",
          "Enhanced Player UI: Streamlined playback controls with a dedicated quick-close button and smoother TV D-Pad navigation.",
          "Multi-Server Switching: Easily switch between BDIX and web embed servers directly inside the video player HUD.",
          "Asian Drama Hub: Improved category navigation and direct FTP streaming for Asian dramas and movies.",
          "Community QR Codes: Convenient on-screen QR codes in TV Settings to quickly join Telegram and Facebook communities."
        ]
      },
      {
        platform: "Android Mobile",
        tag: "Mobile",
        items: [
          "Package & Stability Updates: Updated mobile APK (`dekho-prime-mobile-v4.4.2.apk`) with refreshed links, configs, and category ordering.",
          "BDIX Direct Playback: Automatic direct BDIX stream resolution and luminous BDIX badges on supported media cards."
        ]
      },
      {
        platform: "Web & Core",
        tag: "Web",
        items: [
          "Mobile Browser Optimization: Improved responsive layout, player HUD, and touch ergonomics on mobile web browsers.",
          "Live Category Ordering: Updated live TV category order and backend configuration links for faster channel discovery."
        ]
      }
    ]
  },

  features: [
    {
      icon: "tv",
      title: "1000+ Free Live Channels",
      description: "Stream Bangladeshi channels, 24/7 news, kids entertainment, music, and international channels with multi-server failover."
    },
    {
      icon: "trophy",
      title: "Live Sports Center",
      description: "Never miss a match. Real-time fixtures, kickoff times, team emblems, and direct channel links for Cricket, Football & Mega Tournaments."
    },
    {
      icon: "film",
      title: "Movies, Shows & Anime",
      description: "Vast library of movies, drama series, and Japanese anime streamed seamlessly directly in-browser or on our apps."
    },
    {
      icon: "devices",
      title: "Cross-Platform Ecosystem",
      description: "Dedicated touch app for Android phones and leanback D-pad optimized app for Android TV, Google TV, and Firestick."
    },
    {
      icon: "cloud",
      title: "Cloud Sync Watch History",
      description: "Sign in with Google once. Your favorite channels, bookmarked shows, and watch progress sync automatically across all your devices."
    },
    {
      icon: "bolt",
      title: "Ultra Lightweight & Super Fast",
      description: "Zero bloat, instant stream buffering, BDIX-friendly speeds, and built-in Bengali and English language localization."
    }
  ]
};
