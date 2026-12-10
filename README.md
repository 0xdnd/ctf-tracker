<div align="center">

<img src="public/logo-zerobox.webp" alt="ZeroBox logo" width="120" />

# ZeroBox: Free OSCP & CTF Tracker for HTB, TryHackMe, Proving Grounds & VulnHub

### Track every HTB, TryHackMe, Proving Grounds & VulnHub box, from recon to root, in one free, offline, keyboard-driven dashboard.

**No signup. No backend. No tracking in the app. Just open it and start hacking.**

**Launch the [ZeroBox CTF Tracker at ctftracker.com](https://ctftracker.com/)**

<br />

[![Launch ZeroBox](https://img.shields.io/badge/%E2%96%B6%20%20LAUNCH%20ZEROBOX%20%E2%80%94%20FREE%20IN%20YOUR%20BROWSER-10B981?style=for-the-badge&labelColor=0B0F19)](https://ctftracker.com/)

[![GitHub Stars](https://img.shields.io/github/stars/0xdnd/ctf-tracker?style=for-the-badge&logo=github&color=F59E0B&labelColor=0B0F19)](https://github.com/0xdnd/ctf-tracker/stargazers)
[![Machines](https://img.shields.io/badge/Machines-2188-10B981?style=for-the-badge)](https://ctftracker.com/machines/)
[![Reverse Shells](https://img.shields.io/badge/Reverse_Shells-131-EF4444?style=for-the-badge)](https://ctftracker.com/revshells/)
[![Tests](https://img.shields.io/github/actions/workflow/status/0xdnd/ctf-tracker/ci.yml?branch=main&label=CI&style=for-the-badge&logo=vitest&logoColor=white)](https://github.com/0xdnd/ctf-tracker/actions)
[![License](https://img.shields.io/badge/License-Non--Commercial%20(ZNSL--1.0)-F59E0B?style=flat-square&logo=shield)](LICENSE)

<a href="https://ctftracker.com/"><img src=".github/assets/screenshot.png" alt="ZeroBox CTF tracker Kanban board tracking Hack The Box and TryHackMe machines" width="900" /></a>

**[Try it live](https://ctftracker.com/)** · **[Desktop app](https://github.com/0xdnd/ctf-tracker/releases/latest)** · **[Features](#features-ctf-tracker-oscp-exam-simulator--pentest-toolkit)** · **[Practice tracks & guides](#direct-links-practice-tracks-tools--guides)** · **[Run locally](#local-development--build)**

</div>

**[ZeroBox CTF Tracker](https://ctftracker.com/)** is a free, source-available CTF tracker for [Hack The Box](https://www.hackthebox.com/), [TryHackMe](https://tryhackme.com/), OffSec Proving Grounds and VulnHub. Use it to track your capture the flag (CTF) progress, plan which HTB machines and THM rooms to do next, keep your pentest notes and loot in one place, and prepare for OSCP, CPTS, CRTO, OSEP, CRTP, PNPT and OSWE. It runs offline in your browser at **[ctftracker.com](https://ctftracker.com/)** or as a native desktop app.

## Quick Start

1. **Use it in your browser:** open [ctftracker.com](https://ctftracker.com/). No account needed.
2. **Or install the desktop app:** download it from [GitHub Releases](https://github.com/0xdnd/ctf-tracker/releases/latest).
3. **Or run it locally:** `git clone https://github.com/0xdnd/ctf-tracker.git`, then `npm install` and `npm run dev` (details in [Local Development](#local-development--build)).

> **If ZeroBox saves you time, please [star the repo](https://github.com/0xdnd/ctf-tracker/stargazers).** It is the best way to help more people find it.


## Screenshots of the CTF Tracker

Captured from the built-in demo data.

| Tracker board | Machine detail |
| --- | --- |
| ![ZeroBox CTF tracker Kanban board for HTB and THM machines](docs/screenshots/tracker.webp) | ![Machine page with an OSCP methodology checklist](docs/screenshots/machine-detail.webp) |
| **Exam simulator** | **Notes** |
| ![OSCP exam simulator track picker](docs/screenshots/exam-simulator.webp) | ![Pentest notes with a recon checklist](docs/screenshots/notes.webp) |

---

## Why Use a CTF Tracker for OSCP Prep?

Grinding for **OSCP, CPTS, CRTO, OSEP, CRTP, PNPT or OSWE**? Your progress is probably scattered across browser tabs, a Notion page, a text file of creds and a cheatsheet you keep re-typing IPs into. ZeroBox puts it all in one place:

| Instead of... | ZeroBox gives you... |
|:---|:---|
| A messy spreadsheet of boxes | **2188 HTB, THM, PG & VulnHub machines** pre-loaded, on a Kanban board from *Backlog* to *Pwned* |
| Editing `10.10.x.x` in every command | A **dynamic cheatsheet**: set `LHOST`/`LPORT`/`TARGET_IP` once and every command updates |
| Googling "python reverse shell" again | **131 reverse shells** with matching listeners, one click to copy |
| Creds lost in random notes | A **loot vault** for every hash, key, flag and password you find |
| Scrolling a huge LinPEAS dump | A **PrivEsc triage page** that sorts findings by severity and gives you a command to try next |
| Wondering if you're exam-ready | A **24h exam simulator** with 7 tracks (OSCP, CPTS, CRTO, OSEP, CRTP, PNPT, OSWE) |

**100% private:** everything lives in your browser (LocalStorage + IndexedDB). Nothing is sent to a server.

---

## Features: CTF Tracker, OSCP Exam Simulator & Pentest Toolkit

### 1. HTB, TryHackMe, PG & VulnHub Machine Tracker
- **2188-machine catalog:** Active & retired HTB machines and Starting Point labs, THM CTF rooms, OffSec Proving Grounds and VulnHub boxes, plus custom targets, Pro Labs and exams.
- **Five stages per target:** Backlog, Active Recon, Foothold, Pwned, Completed.
- **Four views:** Kanban board, sortable table, card grid and an attack graph. Practice tracks show your progress and a next-machine shortcut for structured cert journeys (OSCP, CPTS, CRTO, OSEP, CRTP, PNPT, OSWE).
- **Target page:** per-machine notes, a methodology checklist, flags, user and root timers, and multi-host Nmap scan import.
- **Filters and search:** filter by platform, difficulty, OS, status and cert track. Search with `/` or `Ctrl+K` / `Cmd+K`, use filter words like `port:` and `os:` in the search box, or jump anywhere from the command palette.
- **Light and dark themes** with several presets.

### 2. Loot Vault & Hash Identifier
- Credentials, hashes, flags, keys and tokens from every target in one place.
- **Hash identifier** for common formats, with matching hashcat modes and John formats.
- Loot timeline, quick add, batch actions and an export drawer for reports.

### 3. Pentest Methodology, Cheatsheet & Reverse Shell Generator
- **Attack methodology:** a phase-by-phase tree with decision branches and playbooks.
- **Dynamic cheatsheet:** set `LHOST`, `LPORT` and `TARGET_IP` once and they are filled into every command.
- **Reverse shell generator:** 131 Linux and Windows payloads with matching listeners and one-click copy.
- **Payload helpers:** encode a payload for different shells and copy ready-made file transfer commands such as a Python web server.
- **Notes workspace:** an Obsidian-style note viewer with multiple docked tabs, stored in a private vault in your browser.

### 4. Privilege Escalation: LinPEAS & WinPEAS Triage
- **LinPEAS and WinPEAS parser:** at [ctftracker.com/privesc](https://ctftracker.com/privesc/), drop in LinPEAS or WinPEAS output, `sudo -l`, SUID `find` output, `getcap` output or `whoami /all`.
- **Sorted by severity:** findings are ranked and can be filtered by severity.
- **A next step for every finding:** each one leads with a copy-ready command to try in your lab, built from the exact path and sudo rule you pasted.
- **Unix binary reference for sudo, SUID and capabilities:** search a binary name or paste a full path (for example `/usr/local/bin/python3.11`) to see why it matters, how to check it, and a link to its GTFOBins page.
- **Try it first:** sample LinPEAS and WinPEAS buttons let you see the result without your own output.

### 5. CTF Writeup Editor & OSCP Report Template
- Side-by-side Markdown editor with live preview.
- Pentest report templates pre-filled with your target data, exportable as Markdown or HTML for Obsidian or GitBook.

### 6. OSCP Exam Simulator & Progress Analytics
- **Skill radar and readiness:** see where you are strong or weak, plus a 90-day activity heatmap.
- **24h exam simulator:** 7 exam tracks (OSCP, CPTS, CRTO, OSEP, CRTP, PNPT and OSWE), scoring, breaks, evidence proofs, and a live burn-down chart.

---

## Direct Links: Practice Tracks, Tools & Guides

| Category | Direct Links on ctftracker.com |
| :--- | :--- |
| **Practice Tracks** | [TJ Null OSCP List](https://ctftracker.com/tj-null-list/) · [OSCP-Like](https://ctftracker.com/oscp-like-machines/) · [CPTS-Like](https://ctftracker.com/cpts-like-machines/) · [IppSec CPTS](https://ctftracker.com/ippsec-cpts-machines/) · [Active Directory](https://ctftracker.com/active-directory-machines/) · [CRTO-Like](https://ctftracker.com/crto-like-machines/) · [OSEP-Like](https://ctftracker.com/osep-like-machines/) · [OSWE-Like](https://ctftracker.com/oswe-like-machines/) · [CWEE-Like](https://ctftracker.com/cwee-like-machines/) · [HTB Starting Point](https://ctftracker.com/htb-starting-point-machines/) · [HTB Pro Labs](https://ctftracker.com/htb-pro-labs-guide/) |
| **Interactive Tools** | [Machine Catalog](https://ctftracker.com/machines/) · [OSCP Points Calculator](https://ctftracker.com/oscp-points-calculator/) · [OSCP Exam Simulator](https://ctftracker.com/oscp-exam-simulator/) · [Reverse Shell Cheat Sheet](https://ctftracker.com/revshells/) · [Pentest Methodology](https://ctftracker.com/methodology-guide/) · [Cheatsheet Library](https://ctftracker.com/cheatsheet-library/) |
| **Exam Guides & Skills** | [OSCP+ Scoring & 24h Time Budget](https://ctftracker.com/oscp-exam-scoring-and-time-budget/) · [OSCP vs CPTS](https://ctftracker.com/oscp-vs-cpts/) · [HTB CPTS Exam Guide](https://ctftracker.com/cpts-exam-guide/) · [HTB vs TryHackMe](https://ctftracker.com/htb-vs-tryhackme/) · [OSCP Report Template](https://ctftracker.com/oscp-report-template/) · [Pentest Techniques Hub](https://ctftracker.com/techniques/) · [HTB Blue Writeup](https://ctftracker.com/machines/htb-blue/) · [HTB Cap Writeup](https://ctftracker.com/machines/htb-cap/) |

Planning your 24-hour exam? Start with the [OSCP+ Scoring & 24h Time Budget Guide](https://ctftracker.com/oscp-exam-scoring-and-time-budget/), check your flags in the [OSCP Points Calculator](https://ctftracker.com/oscp-points-calculator/), rehearse pacing in the [Exam Simulator](https://ctftracker.com/oscp-exam-simulator/), or compare [OSCP vs CPTS](https://ctftracker.com/oscp-vs-cpts/).

---

## Tech Stack

- **UI:** React 18 + TypeScript, built with Vite
- **Routing:** react-router 7
- **Styling:** Tailwind CSS
- **State:** Zustand
- **Desktop:** Tauri
- **Testing:** Vitest

---

## Contributing

Bug reports, ideas and pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first, then open an issue using the [bug report or feature request templates](https://github.com/0xdnd/ctf-tracker/issues/new/choose).

---

## Design & Principles
- **Calm tactical UI:** dark (zinc / graphite / OLED) and light themes, switchable presets, Inter for text and monospace for IPs, hashes and commands.
- **Accessible:** WCAG 2.1 AA contrast, visible focus states, keyboard navigation, and `prefers-reduced-motion` support.
- **Offline-first and private:** no backend and no accounts. All data stays in your browser (LocalStorage + IndexedDB).
- **Data portability:** one-click JSON backup and restore.
- **Audio cues:** synthesized alerts with no external audio files.

---

## Local Development & Build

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

### Desktop App (Tauri)
ZeroBox also ships as a native desktop app. With the [Tauri prerequisites](https://tauri.app/start/prerequisites/) installed:

```bash
npm run tauri:dev     # run the desktop app in development
npm run tauri:build   # build an installer
```

### Testing
```bash
npx tsc --noEmit   # type check
npm test           # unit & component tests (Vitest)
npm run test:e2e   # browser E2E crawl (Python + Playwright)
```

---

## FAQ: CTF Tracker & OSCP Prep

### What is a CTF tracker?
A CTF tracker is a tool for keeping track of the capture the flag challenges you have started and finished. ZeroBox tracks HTB machines and TryHackMe rooms through each stage, from recon to root, and stores your flags, credentials and notes with them.

### Is ZeroBox free?
Yes. It's free for personal and educational use, needs no account, and has no paywall. Open [ctftracker.com](https://ctftracker.com/) and start.

### Does it work offline? Where is my data stored?
Everything is stored locally in your browser (LocalStorage + IndexedDB). There is no backend and nothing is uploaded. You can export a JSON backup at any time.

### Which platforms does it cover?
561 retired Hack The Box machines, 20 active Hack The Box machines (name, OS, difficulty and link only), 559 TryHackMe CTF rooms, 340 OffSec Proving Grounds boxes and 708 VulnHub boxes. You can also add custom targets from any other platform or your own lab, and track your own exams as personal targets.

### Can I use it to prepare for OSCP or CPTS?
Yes. It includes a 24-hour exam simulator across 7 exam tracks (OSCP, CPTS, CRTO, OSEP, CRTP, PNPT and OSWE), a methodology checklist, and a cheatsheet that fills in your IPs and ports for you.

### Can I track the TJ Null OSCP list?
Yes. The [TJ Null OSCP list](https://ctftracker.com/tj-null-list/) is a practice track in the app, with your progress and a shortcut to the next machine. There are also tracks for [OSCP-like](https://ctftracker.com/oscp-like-machines/), [CPTS-like](https://ctftracker.com/cpts-like-machines/) and [Active Directory](https://ctftracker.com/active-directory-machines/) machines.

### How is it different from a Notion template or a spreadsheet?
The machines are already loaded, with platform, OS and difficulty. You move each one through stages from recon to root, and its flags, credentials, notes and timers stay attached to it. The cheatsheet and reverse shell generator fill in your own IPs and ports.

### Is ZeroBox open source?
It is source-available: you can read, build and run the code for personal and educational use under the [ZNSL 1.0 license](LICENSE). Commercial use and public re-hosting are not allowed.

### Does the PrivEsc page run commands on my target?
No. It only reads text you paste in. It never connects to a machine, and everything stays in your browser. The commands it suggests are for you to copy and run yourself, on lab machines you are allowed to test.

---

## Terms of Service & Acceptable Use

<details>
<summary><strong>How ZeroBox follows the Hack The Box and TryHackMe rules (click to expand)</strong></summary>

<br />

ZeroBox is built to respect the Terms of Service, Acceptable Use Policies and Community Guidelines of **Hack The Box (HTB)** and **TryHackMe (THM)**.

**Hack The Box (AUP §8.2 and §8.3)**
- **Active machines are metadata only.** HTB AUP §8.2 prohibits sharing solutions, write-ups, flags or hints for active content. Active machines appear only as name, OS, difficulty, release date (recorded in `src/data/activeMachines.json`) and a link to the official machine page. Every hint, solution, flag, tag and note is stripped from them, including anything typed in by the user. The active list is maintained by hand and may lag behind Hack The Box.
- **Retired machines stay in the catalog.** The 561 retired HTB machines are included; 142 of them (mostly retired since 2024) are listed by name, OS, difficulty and link only. HTB AUP §8.3 permits community walkthroughs, educational write-ups and streaming for retired content.
- **Pro Labs are metadata only.** Pro Lab presets hold only public metadata: lab name, host and flag counts, difficulty and the official link. No walkthroughs, flags or host details ship. Fortress and certification exam content is not bundled. Users add exams as personal targets that they name and fill in themselves.
- **No scrapers.** ZeroBox contains no scrapers, bots or crawlers aimed at HTB servers (HTB UA §6.1).

**TryHackMe (Terms of Use §3 and §5)**
- **Challenge rooms only.** 559 public community challenge rooms are indexed for individual tracking. Multiplayer and KoTH competition rooms are excluded.
- **No real flags in demo data.** The optional sample solves pack uses placeholder flags, not live challenge flags.
- **No scraping.** No automated data extraction tools are used against THM infrastructure.

**Private notes stay local**
- Course material, official academy modules (such as CPTS / HTB Academy) and private exam notes are never committed to the git repository or bundled into public builds.
- Imported notes and Obsidian vaults stay in your own browser's IndexedDB database (`zerobox_vault_db`).

**Independent project**
ZeroBox is an independent, source-available tracking and educational dashboard created by Daniel Dayan. It is **not affiliated with, endorsed by, sponsored by, or associated with Hack The Box Ltd or TryHackMe Ltd**. "Hack The Box", "HTB", "TryHackMe" and "THM" are trademarks or registered trademarks of their respective owners. Target metadata, room links and writeup links are referenced only for non-commercial educational tracking and study under fair use.

</details>

---

## License

ZeroBox is released under the **ZeroBox Source-Available Non-Commercial & Educational License (ZNSL 1.0)**.
Copyright © 2026 **Daniel Dayan** (`@0xdnd`). All Rights Reserved.

| What you want to do | Allowed? | Details |
|:---|:---:|:---|
| **Personal and educational use** | Yes | Inspect, clone, build and use ZeroBox locally for your own study, practice labs and CTF preparation. |
| **Commercial use** | No | You may not sell, rent, monetize, sub-license or charge fees for ZeroBox or any part of it. |
| **Public re-publishing or SaaS** | No | You may not host a public web instance, re-publish it, or distribute modified copies under your name without written consent. |
| **Course bundling or paid training** | No | You may not include ZeroBox in any paid course, bootcamp or commercial subscription service. |
| **Attribution** | Required | Any permitted educational mention must prominently credit **Daniel Dayan** ([0xdnd.github.io](https://0xdnd.github.io/)). |

For the full legal text, see the [**LICENSE**](LICENSE) file.

---

## Creator

**ZeroBox** is designed, built and maintained by **Daniel Dayan** ([@0xdnd](https://github.com/0xdnd)), a junior SOC analyst and penetration tester.

[![Creator](https://img.shields.io/badge/Creator-Daniel%20Dayan%20(@0xdnd)-10B981?style=flat-square&logo=github)](https://ctftracker.com/about/)
[![LinkedIn](https://img.shields.io/badge/LinkedIn-Daniel%20Dayan-0077B5?style=flat-square&logo=linkedin)](https://www.linkedin.com/in/daniel-dayan-a66322352/)
[![Buy Me a Coffee](https://img.shields.io/badge/Buy_Me_a_Coffee-Daniel%20Dayan-FFDD00?style=flat-square&logo=buy-me-a-coffee&logoColor=black)](https://buymeacoffee.com/0xdnd)

| Channel | Link |
|:---|:---|
| Portfolio | [0xdnd.github.io](https://0xdnd.github.io/) |
| LinkedIn | [Connect on LinkedIn](https://www.linkedin.com/in/daniel-dayan-a66322352/) |
| GitHub | [Follow @0xdnd](https://github.com/0xdnd) |
| Buy Me a Coffee | [Support the project](https://buymeacoffee.com/0xdnd) |
