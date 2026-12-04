<div align="center">

<img src="public/logo-zerobox.webp" alt="ZeroBox logo" width="120" />

# ⚡ ZeroBox — Offline CTF & OSCP Study Workspace for HTB, TryHackMe, Proving Grounds & VulnHub

### Track every HTB, TryHackMe, Proving Grounds & VulnHub box, from recon to root, in one free, offline, keyboard-driven dashboard.

**Launch the [ZeroBox CTF Tracker at ctftracker.com](https://ctftracker.com/)**

**No signup. No backend. No tracking in the app. Just open it and start hacking.**

<br />

[![Launch ZeroBox](https://img.shields.io/badge/%E2%96%B6%20%20LAUNCH%20ZEROBOX%20%E2%80%94%20FREE%20IN%20YOUR%20BROWSER-10B981?style=for-the-badge&labelColor=0B0F19)](https://ctftracker.com/)

[![GitHub Stars](https://img.shields.io/github/stars/0xdnd/ctf-tracker?style=for-the-badge&logo=github&color=F59E0B&labelColor=0B0F19)](https://github.com/0xdnd/ctf-tracker/stargazers)
[![Machines](https://img.shields.io/badge/Machines-2188-10B981?style=for-the-badge)](https://ctftracker.com/machines/)
[![Reverse Shells](https://img.shields.io/badge/Reverse_Shells-131-EF4444?style=for-the-badge)](https://ctftracker.com/revshells/)
[![Tests](https://img.shields.io/github/actions/workflow/status/0xdnd/ctf-tracker/ci.yml?branch=main&label=CI&style=for-the-badge&logo=vitest&logoColor=white)](https://github.com/0xdnd/ctf-tracker/actions)
[![Live at ctftracker.com](https://img.shields.io/badge/Live_at-ctftracker.com-10B981?style=flat-square&logo=cloudflare)](https://ctftracker.com/)
[![Creator](https://img.shields.io/badge/Creator-Daniel%20Dayan%20(@0xdnd)-10B981?style=flat-square&logo=github)](https://ctftracker.com/about/)
[![LinkedIn](https://img.shields.io/badge/LinkedIn-Daniel%20Dayan-0077B5?style=flat-square&logo=linkedin)](https://www.linkedin.com/in/daniel-dayan-a66322352/)
[![Buy Me a Coffee](https://img.shields.io/badge/Buy_Me_a_Coffee-Daniel%20Dayan-FFDD00?style=flat-square&logo=buy-me-a-coffee&logoColor=black)](https://buymeacoffee.com/0xdnd)
[![License](https://img.shields.io/badge/License-Non--Commercial%20(ZNSL--1.0)-F59E0B?style=flat-square&logo=shield)](LICENSE)

<a href="https://ctftracker.com/"><img src=".github/assets/screenshot.png" alt="ZeroBox Kanban board tracking HTB and THM machines" width="900" /></a>

**[🚀 Try it live](https://ctftracker.com/)** · **[📊 OSCP+ Scoring & 24h Time Budget](https://ctftracker.com/oscp-exam-scoring-and-time-budget/)** · **[💻 Desktop App (Releases)](https://github.com/0xdnd/ctf-tracker/releases/latest)** · **[🧭 Practice Tracks](#-direct-links-practice-tracks-tools--guides)** · **[✨ Features](#-core-modules)** · **[🛠️ Run locally](#️-local-development--build)**

</div>

> 📘 **Featured OSCP+ Resource:** Planning your 24-hour exam? Read the **[OSCP+ Scoring (100–500) & 24h Time Budget Guide](https://ctftracker.com/oscp-exam-scoring-and-time-budget/)**, check your flags in the **[OSCP Points Calculator](https://ctftracker.com/oscp-points-calculator/)**, rehearse pacing in the **[7-Track Exam Simulator](https://ctftracker.com/oscp-exam-simulator/)**, or compare **[OSCP vs CPTS](https://ctftracker.com/oscp-vs-cpts/)**.

## Screenshots

Captured from the built-in demo data.

| Tracker board | Machine detail |
| --- | --- |
| ![Kanban tracker board](docs/screenshots/tracker.webp) | ![Machine detail with checklist](docs/screenshots/machine-detail.webp) |
| **Exam simulator** | **Notes** |
| ![Exam simulator ruleset picker](docs/screenshots/exam-simulator.webp) | ![Notes view with a recon checklist](docs/screenshots/notes.webp) |


---

**[ZeroBox CTF Tracker](https://ctftracker.com/)** is a free, source-available CTF tracker for [Hack The Box](https://www.hackthebox.com/), [TryHackMe](https://tryhackme.com/), OffSec Proving Grounds and VulnHub. Use it to track your capture the flag (CTF) progress, plan which HTB machines and THM rooms to do next, keep your pentest notes and loot in one place, and prepare for OSCP, CPTS, CRTO, OSEP, CRTP, PNPT and OSWE. It runs offline in your browser at **[ctftracker.com](https://ctftracker.com/)** or as a native desktop app.

---

## 🤔 Why ZeroBox?

Grinding for **OSCP, CPTS, CRTO, OSEP, CRTP, PNPT or OSWE**? Your progress is probably scattered across browser tabs, a Notion page, a text file of creds and a cheatsheet you keep re-typing IPs into. ZeroBox puts it all in one place:

| Instead of… | ZeroBox gives you… |
|:---|:---|
| 📋 A messy spreadsheet of boxes | **2188 HTB, THM, PG & VulnHub machines** pre-loaded, on a Kanban board from *Backlog* to *Pwned* |
| 🔁 Editing `10.10.x.x` in every command | A **dynamic cheatsheet** — set `LHOST`/`LPORT`/`TARGET_IP` once, every command updates |
| 🐚 Googling "python reverse shell" again | **131 reverse shells** with matching listeners, one click to copy |
| 🔑 Creds lost in random notes | A **loot vault** for every hash, key, flag and password you find |
| 😰 Wondering if you're exam-ready | A **24h exam simulator** with 7 tracks (OSCP, CPTS, CRTO, OSEP, CRTP, PNPT, OSWE) |

> 🔒 **100% private:** everything lives in your browser (LocalStorage + IndexedDB). Nothing is ever sent anywhere.

> ⭐ **If ZeroBox saves you time, please [star the repo](https://github.com/0xdnd/ctf-tracker/stargazers)** — it's the best way to help more hackers find it!

---

## 🧭 Direct Links: Practice Tracks, Tools & Guides

| Category | Direct Links on ctftracker.com |
| :--- | :--- |
| **Practice Tracks** | [TJ Null OSCP List](https://ctftracker.com/tj-null-list/) · [OSCP-Like](https://ctftracker.com/oscp-like-machines/) · [CPTS-Like](https://ctftracker.com/cpts-like-machines/) · [IppSec CPTS](https://ctftracker.com/ippsec-cpts-machines/) · [Active Directory](https://ctftracker.com/active-directory-machines/) · [CRTO-Like](https://ctftracker.com/crto-like-machines/) · [OSEP-Like](https://ctftracker.com/osep-like-machines/) · [OSWE-Like](https://ctftracker.com/oswe-like-machines/) · [CWEE-Like](https://ctftracker.com/cwee-like-machines/) · [HTB Starting Point](https://ctftracker.com/htb-starting-point-machines/) · [HTB Pro Labs](https://ctftracker.com/htb-pro-labs-guide/) |
| **Interactive Tools** | [Machine Catalog](https://ctftracker.com/machines/) · [OSCP Points Calculator](https://ctftracker.com/oscp-points-calculator/) · [OSCP Exam Simulator](https://ctftracker.com/oscp-exam-simulator/) · [Reverse Shell Cheat Sheet](https://ctftracker.com/revshells/) · [Pentest Methodology](https://ctftracker.com/methodology-guide/) · [Cheatsheet Library](https://ctftracker.com/cheatsheet-library/) |
| **Exam Guides & Skills** | [OSCP+ Scoring & 24h Time Budget](https://ctftracker.com/oscp-exam-scoring-and-time-budget/) · [OSCP vs CPTS](https://ctftracker.com/oscp-vs-cpts/) · [HTB CPTS Exam Guide](https://ctftracker.com/cpts-exam-guide/) · [HTB vs TryHackMe](https://ctftracker.com/htb-vs-tryhackme/) · [OSCP Report Template](https://ctftracker.com/oscp-report-template/) · [Pentest Techniques Hub](https://ctftracker.com/techniques/) · [HTB Blue Writeup](https://ctftracker.com/machines/htb-blue/) · [HTB Cap Writeup](https://ctftracker.com/machines/htb-cap/) |

---

## 🚀 Core Modules

### 1. 🛡️ Lab & Machine Tracker
- **2188-machine catalog:** Active & retired HTB machines and Starting Point labs, THM CTF rooms, OffSec Proving Grounds and VulnHub boxes, plus custom targets, Pro Labs and exams.
- **Unified Tactical HUD:** Streamlined `UnifiedHeader` with instant Day/Night theme toggles, slide-out `FilterDrawer` with MITRE ATT&CK tagging, and `SnippetsDrawer` for lightning-fast command lookups.
- **5-stage attack lifecycle:** `Target Backlog` → `Active Recon` → `Foothold Obtained` → `System Pwned` → `Completed & Logged`.
- **Four views & pathways:** Kanban board, dense sortable table, card grid, attack **graph view** with edge pivot inspector, and a practice-track chip row with progress and a next-machine shortcut for structured cert journeys (OSCP, CPTS, CRTO, OSEP, CRTP, PNPT, OSWE).
- **Target dossier:** Per-machine detail page with multi-host Nmap/scan import, methodology checklist, flags, and user/root timers.
- **Fast search:** `/` or `Ctrl+K` / `Cmd+K`, plus syntax DSL search (`syntaxSearchUtils`) and a global command palette.

### 2. 🗝️ Evidence & Loot Vault
- Credentials, hashes, flags, keys and tokens collected across every target in one place.
- Automatic hash type identification (`hashIdentifier`) across 20+ hash formats.
- Loot timeline, quick add, batch operations, and an export drawer for reports.

### 3. 🧭 Methodology & Field Manual
- **Attack methodology:** Phase-by-phase tree with decision branches and playbooks.
- **Dynamic cheatsheet:** Set `LHOST`, `LPORT`, `TARGET_IP` once and they are injected into every command.
- **Reverse shell builder & modal:** 131 Linux and Windows payloads (`RevShellModal`) with matching listeners and one-click copy.
- **Offensive Forge Utilities:** Multi-host scan parsing, payload encoding, and transfer server presets (`offensiveForgeUtils`, `multiHostScanParser`).
- **Notes workspace:** Obsidian-style note viewer with multi-tab docked notes and an IndexedDB-backed private vault.

### 4. 📝 Writeup Studio & Reports
- Dual-pane Markdown editor with live preview.
- Pentest report templates pre-filled with target data, exportable via `reportCompilerUtils` as `.md` or formatted HTML for Obsidian or GitBook.

### 5. 📊 Analytics & ⏱️ Exam Simulator
- **Skill radar & readiness analytics:** Real-time telemetry (`readinessAnalytics`) across Web, AD, Linux/Windows PrivEsc, Pivoting, and a **90-day activity heatmap**.
- **24h exam simulator:** 7 exam tracks (OSCP, CPTS, CRTO, OSEP, CRTP, PNPT and OSWE), scoring, breaks, evidence proofs, and a live burn-down chart.

---

## 🧱 Tech Stack

- **UI:** React 18 + TypeScript, built with Vite
- **Routing:** react-router 7
- **Styling:** Tailwind CSS
- **State:** Zustand
- **Desktop:** Tauri
- **Testing:** Vitest

---

## 🤝 Contributing

Bug reports, ideas and pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first, then open an issue using the [bug report or feature request templates](https://github.com/0xdnd/ctf-tracker/issues/new/choose).

---

## 🎨 Design & Principles
- **Refined tactical UI:** calm dark (zinc / graphite / OLED) and light themes, switchable presets, Inter for text and monospace for IPs, hashes and commands.
- **Accessible:** WCAG 2.1 AA contrast, visible focus states, keyboard navigation, and `prefers-reduced-motion` support.
- **Offline-first & private:** zero backend and no outbound network requests. All data stays in your browser (LocalStorage + IndexedDB).
- **Data portability:** one-click JSON backup and restore.
- **Audio cues:** synthesized alerts with no external audio files.

---

## 🛠️ Local Development & Build

### Prerequisites
- Node.js 22.12+ (tested on Node.js 24)
- npm 9+

```bash
# Clone the repository
git clone https://github.com/0xdnd/ctf-tracker.git
cd ctf-tracker

# Install dependencies
npm install

# Start local development server
npm run dev

# Build production bundle
npm run build

# Preview production build locally
npm run preview
```

> **Windows shortcut:** after `npm install`, double-click `START-TRACKER.bat` to start the dev server and open the tracker in your browser. On macOS/Linux, use the npm commands above.

### 🖥️ Desktop App (Tauri)
ZeroBox also ships as a native desktop app. With the [Tauri prerequisites](https://tauri.app/start/prerequisites/) installed:

```bash
npm run tauri:dev     # run the desktop app in development
npm run tauri:build   # build an installer
```

### ✅ Testing
```bash
npx tsc --noEmit   # type check
npm test           # unit & component tests (Vitest)
npm run test:e2e   # browser E2E crawl (Python + Playwright)
```

---

## ❓ FAQ

**What is a CTF tracker?**
A CTF tracker is a tool for keeping track of the capture the flag challenges you have started and finished. ZeroBox tracks HTB machines and TryHackMe rooms through each stage, from recon to root, and stores your flags, credentials and notes with them.

**Is ZeroBox free?**
Yes. It's free for personal and educational use, needs no account, and has no paywall. Open [ctftracker.com](https://ctftracker.com/) and start.

**Does it work offline? Where is my data stored?**
Everything is stored locally in your browser (LocalStorage + IndexedDB). There is no backend and nothing is uploaded. You can export a JSON backup at any time.

**Which platforms does it cover?**
561 retired Hack The Box machines, 20 active Hack The Box machines (name, OS, difficulty and link only), 559 TryHackMe CTF rooms, 340 OffSec Proving Grounds boxes and 708 VulnHub boxes. You can also add custom targets from any other platform or your own lab, and track your own exams as personal targets.

**Can I use it to prepare for OSCP or CPTS?**
Yes. It includes a 24-hour exam simulator across 7 exam tracks (OSCP, CPTS, CRTO, OSEP, CRTP, PNPT and OSWE), a methodology checklist, and a cheatsheet that fills in your IPs and ports for you.

---

## 👨‍💻 Creator

**ZeroBox** is designed, engineered, and maintained by **Daniel Dayan** ([@0xdnd](https://github.com/0xdnd)) — junior SOC analyst and penetration tester.

<div align="center">

| Channel | Identifier | Link |
|:---|:---|:---|
| 🌐 **Official Portfolio** | `Daniel Dayan Security & Research` | [**0xdnd.github.io**](https://0xdnd.github.io/) |
| 💼 **LinkedIn Profile** | `daniel-dayan-a66322352` | [**Connect on LinkedIn**](https://www.linkedin.com/in/daniel-dayan-a66322352/) |
| 💻 **GitHub Repositories** | `@0xdnd` | [**Follow on GitHub**](https://github.com/0xdnd) |
| ☕ **Buy Me a Coffee** | `0xdnd` | [**Support on Buy Me a Coffee**](https://buymeacoffee.com/0xdnd) |

</div>

---

## 📜 Terms of Service (ToS) & Acceptable Use Policy (AUP) Compliance

ZeroBox is engineered to strictly uphold the Terms of Service, Acceptable Use Policies, and Community Guidelines of **Hack The Box (HTB)** and **TryHackMe (THM)**:

### 1. 🛡️ Hack The Box Acceptable Use Policy (§8.2 & §8.3)
- **Zero Active Content Disclosure:** In strict accordance with HTB AUP §8.2 (*"Sharing solutions, write-ups, flags, or hints for active content is strictly prohibited"*), active machines appear only as metadata-only entries: name, OS, difficulty, release date (recorded in `src/data/activeMachines.json`) and a link to the official machine page. Every hint, solution, flag, tag and note is stripped from them, including anything typed in by the user. The active list is maintained by hand and may lag behind Hack The Box.
- **Retired Content:** The 561 retired HTB machines stay in the catalog; 142 of them (mostly retired since 2024) are listed by name, OS, difficulty and link only. HTB AUP §8.3 explicitly permits community walkthroughs, educational write-ups, and streaming for content that has been retired.
- **Pro Labs Are Metadata Only:** Pro Lab presets include only public metadata (lab name, host and flag counts, difficulty, official link). No walkthroughs, flags or host details ship. Fortress and certification exam content is not bundled; users add exams as personal targets that they name and fill in themselves.
- **Anti-Scraping / No-Crawling:** ZeroBox contains zero scrapers, bots, or automated crawlers targeting HTB servers (HTB UA §6.1).

### 2. 🎯 TryHackMe Terms of Use (§3 & §5)
- **Practice Challenge Rooms Only:** 559 public community challenge rooms are indexed for individual tracking (multiplayer/KoTH competition rooms excluded).
- **Zero Raw Flag Dumping:** Solved milestones in Daniel Dayan's verified roster utilize synthetic educational tokens (e.g., `THM{flag_captured_daniel_dayan}`) rather than raw live challenge flags.
- **Zero Data Harvesting:** No automated data extraction or scraping tools are used against THM infrastructure.

### 3. 🔒 Zero-Leakage Private Notes & Vault Architecture
- **Proprietary Course Materials Excluded:** Course material, official academy modules (such as CPTS / HTB Academy), and private exam notes are **never** committed into the git repository or bundled into public build artifacts.
- **100% In-Browser IndexedDB Sandbox:** All imported field notes and obsidian vaults operate in-memory and inside the user's private client-side IndexedDB database (`zerobox_vault_db`).

### 4. ⚖️ Independent Project & Trademark Disclaimer
ZeroBox is an independent source-available tracking and educational dashboard created by Daniel Dayan. ZeroBox is **not affiliated with, endorsed by, sponsored by, or associated with Hack The Box Ltd or TryHackMe Ltd**. "Hack The Box", "HTB", "TryHackMe", and "THM" are trademarks or registered trademarks of their respective owners. All target metadata, room links, and writeup hyperlinks are referenced solely for non-commercial educational tracking and study under fair use.

---

## ⚖️ License & Intellectual Property Protection

ZeroBox is released under the **ZeroBox Source-Available Non-Commercial & Educational License (ZNSL 1.0)**.  
Copyright © 2026 **Daniel Dayan** (`@0xdnd`). All Rights Reserved.

### Summary of Terms:

| Permission / Restriction | Status | Details |
|:---|:---:|:---|
| **Personal & Educational Use** | ✅ **ALLOWED** | You may inspect, clone, build, and use ZeroBox locally for individual study, practice labs, and CTF preparation. |
| **Commercial Exploitation** | ❌ **FORBIDDEN** | You may **NOT** sell, rent, monetize, sub-license, or charge fees for this platform or any portion thereof. |
| **Public Re-Publishing / SaaS** | ❌ **FORBIDDEN** | You may **NOT** host a public web instance, re-publish, or distribute modified copies under your name without written consent. |
| **Course Bundling / Paid Training** | ❌ **FORBIDDEN** | You may **NOT** include ZeroBox in any paid course, bootcamp, or commercial subscription service. |
| **Attribution Requirement** | ⚠️ **MANDATORY** | All permitted educational mentions or references must prominently cite **Daniel Dayan** ([0xdnd.github.io](https://0xdnd.github.io/)). |

For the full legal text, see the official [**LICENSE**](LICENSE) file.


