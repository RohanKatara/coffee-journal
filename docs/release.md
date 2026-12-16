# Release verification

## Coffee workflow coverage

| Area | Coffee Journal |
| --- | --- |
| Bean details and recipes | Bean profile, roast level, recipe, notes, ratings, product link, zero point and post-peak grind |
| Inventory and restocks | Each receipt creates a physical bag with its own dates, original weight, price, correction and archive state |
| Freshness | Configurable resting and peak dates, a before-peak gap, default window for missing fields and a snapshot on new shots |
| Journal | Bag-linked shot, ratio, measurements, rating, notes and profile-level best shot |
| Collections | Regulars linked to profiles and wishlist entries that can become received beans |
| Account, order and food integrations | Local IndexedDB, manual receiving and stock derived from shots |
| Currency and transfers | Local display currency and complete versioned JSON export/restore |

## Rollback

Recommend exporting a backup before changing data format. This release uses IndexedDB database version 1 and backup format 1. Rebuilding and deploying an earlier compatible commit restores its application shell without replacing the journal. Keep the Pages hostname and subpath stable. The service worker fetches a fresh shell when it installs. It checks that the shell points to the new release assets before caching it, so a delayed CDN response cannot replace the working shell with a mismatched build. Applying an update activates the new cache and removes earlier app caches. No migration or production database credentials are needed.

## Device evidence

The Playwright projects exercise Chromium at desktop dimensions, Chromium with Pixel emulation, and WebKit with iPhone emulation. In Windows Chrome, a fresh test profile installed the PWA at the project subpath, launched it in standalone mode, logged a shot offline and reopened offline with 232 g remaining. Physical iPhone Home Screen and Android installation still require those devices.
