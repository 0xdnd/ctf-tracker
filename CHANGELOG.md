# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [2.9.0] - 2026-12-17

### Added
- **Multi-tool recon intake parsers:** Automatic detection and import for `ffuf` JSON, `Feroxbuster` JSON-lines (`--json`) and CLI output, and `BloodHound` (`computers.json` / `domains.json`) with AD delegation/LAPS flags, prototype-pollution guards, and strict input bounds.
- **4-phase UI, Mobile & Motion Elevation:** 4-layer surface luminance hierarchy (`sunken < base < card < elevated`) across Obsidian, HTB, and OffSec themes in Dark and Light mode, gliding navigation rail indicators (`Sidebar` & mobile bottom nav), tap-to-inspect heatmap readout, masked credential toggles in Evidence Vault, and responsive phone cards.

### Changed
- **Performance & entry bundle optimization:** Deferred backup image storage (`imageBackupProvider`) out of the initial entry bundle into a lazy import and memoized machine search/filter haystacks with `WeakMap`.
- **Synced 2,194-machine catalog:** Integrated December HTB active/retired updates, Proving Grounds additions (`DotBank`), and dual-tier `PG-Play` transitions.

### Fixed
- **Security, downloads & desktop (Tauri v2) reliability:** Patched `dompurify`, unified exports onto deferred blob URL cleanup (`downloadBlob`), implemented per-window close-flush tracking across `main` and popout windows before Tauri exit, added silent clipboard fallback when external links fail to open, passed `Ctrl+P` through to native print when a report dialog is active, reset route scroll positions, and stripped the web manifest link from desktop builds.
- **IndexedDB & OffSec sync stability:** Closed leaked IndexedDB connections across error/abort/versionchange paths, isolated rolling snapshots per profile with full cleanup on deletion, guarded `IDBKeyRange`, skipped non-host OffSec `Grimoires` download packs, and deduplicated dual-tier OffSec `content_id` entries in `sync-pg`.

## [2.8.2] - 2026-12-04

### Fixed
- **PrivEsc triage now tells you how to escalate.** Each finding used to show only check and cleanup commands, so a `sudo -l` rule for vim gave no way forward. Every finding now starts with a "Next step (lab)" command you can copy, built from the exact path and sudo rule: fixed arguments open the allowed file and escape to a shell inside it, a wildcard (`*`) gets a variant with the escape flags slipped in, and run-as users, SUID binaries, capabilities, docker/lxd/disk groups, writable passwd/shadow/sudoers/cron files, `LD_PRELOAD`, NFS `no_root_squash` and `sudo ALL` are covered. Check and cleanup commands moved under a closed "Verify & fix" section.
- Searching the binary reference for "vim" now selects vim instead of nvim: exact names and paths such as `/usr/bin/vim.basic` rank first.
- **Cheatsheet commands corrected, and each says where to run it.** The SYN scan is a real SYN scan, ligolo-ng uses the v0.6 console steps, Chisel moved to port 8001 so it never collides with a web server on 8000, the NFS `no_root_squash`, `ssh -R`, tar wildcard and TTY steps name the machine each line runs on, and SMB transfers use a username because Windows refuses guest shares. Every snippet shows "Run on your machine" or "Run on target", and snippets saved in your profile now update to the corrected versions (stars are kept).
- **Pivoting commands on the attack graph work as copied.** SOCKS always uses 1080 instead of your listener port, ligolo-ng gets the full route setup plus a listener for catching shells from deeper hosts, Windows pivots get `chisel.exe`/`agent.exe`, proxychains tells you to replace Kali's default Tor line, parent-child trusts use `impacket-raiseChild` instead of placeholder SIDs, and NT hashes work for nxc, evil-winrm, secretsdump and BloodHound.
- **Methodology checklist: one copyable command per line.** Seventeen steps used to join two commands with "or" and several left `{PORT}`-style placeholders unfilled; every step now lists separate commands with their own Copy button and only placeholders the app fills in. New steps cover pivoting (ligolo-ng, Chisel, catching shells), Active Directory from Kali (user enumeration, password spraying, enumeration with one account), lateral movement and web checks. Machines you already finished stay at 100%.
- File transfers use their own web server port instead of your reverse-shell LPORT, the bash `/dev/tcp` download no longer saves HTTP headers into the file, and the ASPX payload is now a shell a plain nc listener can catch.
- Brought back to Google the pages that earned search clicks (GSC, last 3 months): `/oswe-like-machines/`, `/crto-like-machines/`, eight machine pages (Vaccine, Neighbour, Epoch, Base, Agent T, Pennyworth, Meow, Knife) and `/pentest-notes/05-windows-privesc-lolbas/`; `sitemap.xml` now lists 46 pages.
- Restored the home page title to "CTF Tracker + OSCP Exam Simulator for HTB, THM, PG & VulnHub | ZeroBox", the version that held the top result for "ctf tracker" until December 2, 2026, and pinned it in `check-seo`.
- Restored the `README.md` heading to "Free OSCP & CTF Tracker" so the GitHub repository keeps matching "ctf tracker" searches.
- Filtered `/machines/` `hubNameCell`, `#solved` table, cert-hub writeup notes, and indexable machine `related()` recommendations so indexable pages no longer link out to the 53 `noindex,follow` machine stubs.

### Changed
- **SEO & Site-Quality Consolidation (Round 2):** Marked the 21 zero-click `/techniques/<slug>/` subpages `noindex,follow` (keeping HTTP 200 and full commands/tables intact) while keeping `/techniques/` indexable, focusing `sitemap.xml` down to 38 core pages and updating `llms-full.txt` to point at `/techniques/`.
- Replaced verbatim repeated bullets across all 9 certification hubs (`*-machines/`) with certification-specific pacing and pitfall guidance, consolidated cert-hub technique chips to the `/techniques/` hub, and expanded indexable prose on `/machines/`, `/cheatsheet-library/`, and `/techniques/`.
- Strengthened internal linking from `/`, site footer, cert hubs, and guides to `/oscp-exam-scoring-and-time-budget/`, `/oscp-exam-simulator/`, `/oscp-points-calculator/`, `/oscp-vs-cpts/`, `/machines/htb-blue/`, and `/machines/htb-cap/` while keeping the homepage `<title>` and `<h1>` frozen.
- **Cert-hub de-templating:** Marked the low-traffic `/crto-like-machines/`, `/cwee-like-machines/`, and `/oswe-like-machines/` lists `noindex,follow` (still live at HTTP 200), removed them from `sitemap.xml` (38 to 35 pages), `llms.txt`, and links on indexable pages, dropped the identical "More ZeroBox pages" block from every cert hub, and rendered each machine's tags once.
- Limited the visible "By ... Updated" byline to long-form guides and machine writeups, and the About page now counts only published machine writeups.
- The 7 cheatsheet pages (`/cheatsheets/<topic>/`) now group their commands by purpose and explain when and why to use each group (for example, content discovery vs. virtual hosts on the web cheatsheet, or SSH forwarding vs. Chisel and Ligolo-ng on the pivoting cheatsheet). Command anchors, titles and descriptions are unchanged.
- Updated `oscp-exam-scoring-and-time-budget` to post-December 1, 2026 tense with deduplicated next steps and OffSec renewal citations, and featured the guide prominently in `README.md`.

## [2.8.1] - 2026-12-04

### Added
- Included the full `/privesc` page, machine PrivEsc tab, modal/sidebar/methodology hooks, and context-anchored binary reference links in the lockstep Web + Desktop release.

### Changed
- **SEO & Index Quality Consolidation:** Kept interactive workspace shells (`/tracker/`, `/methodology/`), paginated catalog slices (`/machines/page/2/`..`/22/`), short phase/note stubs, and unwritten machine pages live (HTTP 200) with `noindex,follow`, streamlining `sitemap.xml` from 153 to 59 high-value indexable pages.
- Differentiated the `/htb-progress-tracker/` guide (`HTB & OSCP Study Tracker vs Spreadsheets`) and homepage link anchor so `/` cleanly owns primary `"ctf tracker"` search intent.
- Consolidated GitHub entity links (`README.md` Creator badge → `https://ctftracker.com/about/`, repo description synced to 2,188 machines).

### Fixed
- Scoped `ItemList` structured data across `/machines/`, certification hubs, and technique hubs to indexable writeup pages and official platform room URLs only, and removed obsolete `<meta name="keywords">` from `index.html`.
- Aligned `TargetReconDropzone` paste-scan test matcher with the updated LinPEAS/WinPEAS/Nmap placeholder.

## [2.8.0] - 2026-12-01

### Added
- **PrivEsc & PEAS Paste Triage** across the whole app — dedicated `/privesc` page (Sidebar, Mobile Drawer, Session menu, `Ctrl+K`), a 5th **PrivEsc & PEAS** tab on every Machine Page (`/target/:id`), Machine Modal dropzone handoff, Methodology Phase 07 link, and Tactical Automation Hub — supporting offline **LinPEAS** (ANSI Red-on-Yellow 95% confidence + plain-text fallback), **WinPEAS**, `sudo -l`, SUID/SGID scans, `getcap -r /` capabilities, `whoami /all` token privileges, dangerous groups, internal listening ports, and exposed credential artifacts.
- **Full-Path Unix Binary Audit Reference** (434 indexed Unix binaries) with versioned binary normalization (`python3.11` → `python3`, `vim.basic` → `vim`), custom-path anomaly badges, POSIX/Windows path-safety checks, context-specific "Why Full Path Matters" explanations, verification commands, remediation guidance, and context-anchored external reference links.
- Writeup Studio **Guided Builder**, **Structured Finding Composer**, **Inline Timer Editor**, and **Kanban drag-and-drop** stage moves with touch-safe handle separation.

### Fixed
- Shortened home page `/` `<title>` (and matching OG/Twitter titles) to 58 characters while keeping **CTF Tracker** first to satisfy the Dec 1 SEO gate, and updated OSCP+ Dec 1 scaled-scoring copy to present tense.
- Fixed `public/sw.js` offline landing fallback order and true Stale-While-Revalidate behavior, hardened `scripts/postbuild.cjs` against `*.key`/`*.pem`/`.env.*` leakage, and removed duplicate re-exports in `src/types/index.ts`.

## [2.7.0] - 2026-11-30

### Added
- Preview-matched **Save as PDF / Print** and **HTML report** exports in Writeup Studio that preserve your active theme preset (`obsidian`, `htb`, `offsec`) and dark/light mode colors, rounded accent tables, dark code blocks, Obsidian callouts, wikilinks, RTL text, and embedded screenshots (Web + Desktop).
- Writeup Studio reporting toolkit: **CTF Walkthrough**, **OSCP / CPTS Exam**, and **Client Pentest Report** templates, 1-click structured **Finding** blocks, offline OPSEC-safe **AI Brief** copy bundles (flags & secrets redacted by default, preserving `zerobox-img://` links), drag-and-drop screenshots, selection-wrapping shortcuts (`Ctrl+B`/`E`/`K`/`S`), and clickable preview section jumps.
- Shared UI primitives (`CyberMultiSelect`, unified Markdown preview renderer) and modularized view/store internals across Attack Graph, Tracker, Evidence Vault, Writeup Studio, Operator Profile, Backup, and Exam Store.
- App-matched 5-tier difficulty badges, platform dots, topic icon tiles, blue phase/step badges, and a subtle top sky-blue ambient glow across the static marketing and reference pages.

### Changed
- Upgraded all landing page and exam simulator screenshots to native 3× Retina lossless WebP (`VP8L`) with Pareto variant pruning, accurate `1920px`/`1440px` responsive sizing, and refreshed `og.png` and PWA manifest screenshots.
- Isolated Tauri desktop frontend builds into `dist-tauri` and awaited webview flush acknowledgment before window destruction on close.
- Executive Report (`PentestReportModal`) now prioritizes and renders formatted `writeupMarkdown` (with resolved `zerobox-img://` screenshots) and prints cleanly across multiple pages without clipping or printing background modals.
- Modularized `ExamSimulatorPage`, `FilterDrawer`, `WriteupStudio`, and `ReconAutomationModal` into cohesive static sibling modules (`<= 800` lines each), centralized safe `localStorage` writes behind `safeLocalStorage` with an ESLint guard, and split pure unit tests into a faster Vitest `node` project.

### Fixed
- Fixed inline-code underscore corruption (e.g. `THM{I_AM_ADMIN999}`, `nmap_quick.txt`), wikilink ReDoS backtracking, dead code-block Copy buttons, and dark-mode print contrast in exported HTML reports.
- Prevented CTF flags (`THM{...}`, `HTB{...}`, `FLAG{...}`) from triggering unresolved amber placeholder chips in Writeup Studio preview while preserving command templates like `nikto_{TARGET_IP}.html`.
- Hardened `QuickAssignIpModal` Keep/Skip handling, Enter-key form activation, placeholder IP rejection, paused-timer preservation, and session target-IP cleanup across switches, deletes, resets, and profile changes.
- Hardened modal semantics, keyboard focus rings (`outline-none` controls), sub-11px micro-text readability, mobile layout density, delta storage quota resilience, service-worker offline error handling, and static-to-app bridge accessibility.
- Fixed `gen-release-manifest.cjs` to skip `## [Unreleased]` and prefer the matching `package.json` release section.

## [2.6.1] - 2026-11-24

### Fixed
- Unified target IP resolution across the header RHOST chip, Session popover, Target header badge, Checklist commands, Floating Payload Bar, Snippets, Reverse Shell Crafter, Methodology, Notes, and Command Palette so switching to an unassigned target never leaks a previous box's IP or raw catalog placeholder (`10.10.x.x`).
- Clicking an unset target chip in the Floating Payload Bar now opens Quick Assign IP for non-active machines while preserving Hack The Box ToS protections on active live boxes.

## [2.6.0] - 2026-11-24

### Added
- Target & AD credentials HUD (`DOMAIN`, `DC IP`, `USER`, `PASS`) in the Session popover with password reveal and Evidence Vault quick-fill.
- Update Ready & post-update What's New popups (Web + Desktop) highlighting short release notes and added, active, and retired catalog machines.
- Exam & Personal Pivot Attack Graph inside the Exam Simulator with custom internal hosts, linked credentials, and SVG / Obsidian Canvas export.
- Automatic archival of retired Hack The Box machines during weekly catalog sync so practice tracks never lose retired entries.

### Fixed
- Partial text selection restored across reverse-shell payloads, command blocks, and code views (`select-text` instead of `select-all`).
- Notes file explorer now expands cleanly with the resizable sidebar divider on `/notes/` and in the docked Notes workspace.
- Fixed stuck target detail modal when closing or switching into Assign IP, and resolved accessibility and mobile layout regressions across all themes.

## [2.5.6] - 2026-11-15

### Changed
- Faster tracker first load: static welcome card, deferred catalog loading, fewer layout shifts.
- Copy buttons on every code block, LHOST/LPORT fill fields on the reverse shells page.
- Paged machines list, dated guide hubs, per-page share images, opaque header on scroll.
- Consistent hover lift on cards and rows; visible card hover in light theme.
- External links in the desktop app open over https only.

### Fixed
- Solve counts and catalog totals derived from data instead of hard-coded numbers.
- Dead writeup links hidden; accessibility labels, skip links and focus on main content.

## [2.5.5] - 2026-11-10

### Added
- Cleaner first visit with a polished welcome and clearer search snippets.
- Internal links from top pages, a machines call to action, and OSCP points calculator structured data.
- Proving Grounds and VulnHub named on the home and tracker pages.

### Changed
- Page titles derive their year automatically.
- Machine pages without an owner writeup are no longer indexed.
- Unused components and a dependency were removed.

### Fixed
- Desktop: external links open in the system browser.

## [2.5.4] - 2026-11-08

### Added
- Obsidian-style field manual with notes tabs, Mermaid diagrams, and a full side panel.
- Opt-in desktop alerts for the exam timer and due reviews.
- Screenshots section in the README.

### Changed
- Clearer Methodology page.

## [2.5.3] - 2026-11-06

### Added
- Desktop: in-app update check and full version display.

## [2.5.2] - 2026-11-05

### Added
- First-run tour, OSCP points calculator, and pass card.

### Fixed
- Exam scoring correction.
- The tour no longer starts automatically on the OSCP calculator page.

## [2.5.1] - 2026-11-04

### Changed
- Desktop: refreshed updater signing key. Earlier installs need one manual update.

## [2.5.0] - 2026-11-04

### Added
- Desktop: automatic updates through GitHub Releases.
- Fresh first-visit experience, guide center, OffSec theme, and redesigned hub.
- Proving Grounds and VulnHub catalog entries.
- Machine summary strip and host loot panel.
- IP templating in notes.
- Security policy, code of conduct, and pull request template.

### Fixed
- Deleting a profile now removes all of its data.
- Follow-up fixes from the guide review.

## [2.4.1] - 2026-10-20

### Fixed
- Desktop build: Tauri Rust crates aligned with the npm packages.

## [2.4.0] - 2026-10-20

### Added
- Track progress, compact Tracks picker, multi-track URLs, and track-order sort in the tracker.
- Active / Retired availability filter.
- Vault-connected notes dock with side list and cheat tabs.
- Certification and track hubs, IppSec CPTS track, and Pro Labs guide.
- Platform badge beside OS and difficulty on all layouts.

### Changed
- Minimalist tracker toolbar; readiness moved to analytics.
- Exam targets are seeded from the catalog with corrected scoring.
- Settings menu trimmed; target page opens on engage; taller kanban.
- Faster page loads and clearer SEO titles and machine pages.

### Fixed
- Off-track machines stay last in track order.
- Tag popover no longer opens with the modal; neutral track clear button.

## [2.0.0] - 2026-09-24

### Added
- v2.0 master suite with tactical HUD and offensive forge.

### Changed
- Catalog pruned to 1,027 machines, keeping HTB Starting Point.
- SEO overhaul; AI feature removed.

[Unreleased]: https://github.com/0xdnd/ctf-tracker/compare/v2.4.1...HEAD
[2.4.1]: https://github.com/0xdnd/ctf-tracker/compare/v2.4.0...v2.4.1
[2.4.0]: https://github.com/0xdnd/ctf-tracker/compare/v2.0.0...v2.4.0
[2.0.0]: https://github.com/0xdnd/ctf-tracker/releases/tag/v2.0.0
