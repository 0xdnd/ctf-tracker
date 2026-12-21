# סטטיסטיקות קטלוג המכונות של ZeroBox

> נכון לתאריך **2026-12-21**. הקובץ נוצר אוטומטית על ידי `npm run stats:catalog` (scripts/catalog-stats.mjs) מתוך הנתונים שב-`src/data`; אין לערוך אותו ידנית.

## תקציר

| מדד | מספר |
| --- | --- |
| סה"כ מכונות ויעדים בודדים בקטלוג | **2195** |
| מתוכן מכונות אתגר טהורות (Pure CTF Challenges) | **2195** (584 HTB + 559 THM + 344 PG + 708 VulnHub) |
| מתוכן מעבדות מודרכות ושותפים (Guided Labs) | 0 (הוסרו כליל מהקטלוג) |
| Hack The Box (HTB) | 584 |
| מתוכן מפורשות (Retired) | 564 |
| מתוכן פעילות (Active), מטא-דאטה בלבד | 20 |
| TryHackMe (THM) | 559 |
| Proving Grounds (PG) | 344 |
| VulnHub | 708 |
| מעבדות ארגוניות מוגדרות מראש (HTB Pro Labs) | **10** מעבדות (170 שרתים, 280 דגלים) |

הקטלוג המובנה כולל 2,195 יעדי אתגר טהורים (איחוד של `src/data/machinesCatalog.ts`, `src/data/activeMachines.json` ו-`src/data/catalogSources`), ובנוסף 10 תבניות מוכנות מראש למעבדות ה-Pro Labs של Hack The Box (Dante, Zephyr, Offshore וכו').

## Hack The Box: פעילות, מפורשות ושורות מטא-דאטה

| קבוצה | מספר | הסבר |
| --- | --- | --- |
| מפורשות עם רשומה מלאה | 419 | תגיות, רמז, תקציר רשמי וקישור ל-writeup, כפי שמותר לתוכן מפורש (HTB AUP §8.3) |
| מפורשות, מטא-דאטה בלבד | 145 | שם, מערכת הפעלה, רמת קושי וקישור לדף המכונה בלבד |
| פעילות | 20 | שם, מערכת הפעלה, רמת קושי, תאריך שחרור וקישור בלבד (HTB AUP §8.2) |
| **סה"כ HTB** | **584** |  |

מתוך 419 הרשומות המלאות, 22 הן מעבדות Starting Point (מעבדות ההיכרות של HTB).

שורות המטא-דאטה של מכונות מפורשות נוספו כדי שהקטלוג יכלול את כל המכונות שפרשו עד היום. תאריך הפרישה אינו נשמר בקטלוג, ולכן אין כאן פילוח לפי שנת פרישה.

## פילוח לפי רמת קושי

| רמת קושי | HTB מפורשות (Retired) | HTB פעילות (Active) | THM | סה"כ |
| --- | --- | --- | --- | --- |
| Very Easy | 22 | 0 | 1 | 23 |
| Easy | 165 | 6 | 198 | 369 |
| Medium | 192 | 6 | 251 | 449 |
| Hard | 119 | 4 | 99 | 222 |
| Insane | 66 | 4 | 10 | 80 |
| **סה"כ** | **564** | **20** | **559** | **1143** |

## פילוח לפי מערכת הפעלה

| מערכת הפעלה | HTB מפורשות (Retired) | HTB פעילות (Active) | THM | סה"כ |
| --- | --- | --- | --- | --- |
| Linux | 386 | 10 | 522 | 918 |
| Windows | 166 | 10 | 35 | 211 |
| BSD | 10 | 0 | 0 | 10 |
| Other | 1 | 0 | 1 | 2 |
| Android | 1 | 0 | 0 | 1 |
| macOS | 0 | 0 | 1 | 1 |
| **סה"כ** | **564** | **20** | **559** | **1143** |

## המכונות הפעילות ב-HTB (20)

הרשימה מתעדכנת תקופתית ב-`src/data/activeMachines.json` ומכילה את מאגר 20 המכונות הפעילות ב-HTB (ראו את השדה `note` בקובץ לפרטי תאימות AUP §8.2).

| מכונה | רמת קושי | מערכת הפעלה | תאריך שחרור |
| --- | --- | --- | --- |
| FailStation | Medium | Linux | 2026-12-19 |
| Darkness | Easy | Windows | 2026-12-12 |
| Spindle | Easy | Linux | 2026-12-05 |
| Handler | Insane | Windows | 2026-11-21 |
| RedEye | Hard | Windows | 2026-11-14 |
| Unclaimed | Medium | Windows | 2026-11-07 |
| Takeoff | Hard | Linux | 2026-10-31 |
| DutyBound | Medium | Linux | 2026-10-24 |
| Autopilot | Insane | Windows | 2026-10-17 |
| Stream | Medium | Linux | 2026-10-10 |
| Touch | Easy | Windows | 2026-10-03 |
| Layover | Medium | Linux | 2026-09-26 |
| Management | Easy | Linux | 2026-09-12 |
| TrustFall | Insane | Windows | 2026-09-11 |
| Scaffold | Hard | Windows | 2026-09-05 |
| BlockSynergy | Insane | Linux | 2026-08-29 |
| DanglingTree | Medium | Windows | 2026-08-08 |
| Cohort | Easy | Linux | 2026-08-01 |
| DarkZeroReturns | Hard | Windows | 2026-07-25 |
| Paperwork | Easy | Linux | 2026-07-11 |

## מסלולי תרגול

מספר המכונות בכל מסלול, מחושב על הקטלוג כולו. מכונה פעילה לעולם אינה נכללת במסלול שמבוסס על רשימה (הכנה להסמכה או רשימה אוצרת); מסלולי רמת קושי, מערכת הפעלה וטכניקה הם מסננים בלבד ועשויים לכלול גם מכונות פעילות.

| מזהה | שם המסלול | קטגוריה | HTB | THM | סה"כ |
| --- | --- | --- | --- | --- | --- |
| `tjnull-oscp` | TJ_Null's OSCP NetSec Preparation | certification | 70 | 29 | **99** |
| `osep` | OSEP Evasion & Lateral Movement Preparation | certification | 27 | 0 | **27** |
| `oswe` | OSWE Web Exploitation & Code Review Preparation | certification | 23 | 0 | **23** |
| `cpts-path` | Certified Penetration Testing Specialist (CPTS) | certification | 49 | 1 | **50** |
| `ippsec-cpts` | Unofficial IppSec CPTS Preparation Track | certification | 44 | 0 | **44** |
| `cwee-web` | HTB CWEE & CWES Advanced Web Exploitation | certification | 76 | 6 | **82** |
| `popular-classics` | Community Classics & Hall of Fame | curated | 40 | 13 | **53** |
| `ippsec-vault` | IppSec Video Walkthrough Masterclass | curated | 449 | 0 | **449** |
| `crto-ad` | Active Directory & Red Team Warfare (CRTO) | certification | 80 | 6 | **86** |
| `web-master` | Web Exploitation Master Pathway | technique | 56 | 31 | **87** |
| `linux-privesc` | Linux Privilege Escalation Intensive | technique | 8 | 29 | **37** |
| `windows-privesc` | Windows & Enterprise PrivEsc Domination | technique | 178 | 61 | **239** |
| `beginner-essentials` | Fast Track: Easy Footholds & Essentials | level | 193 | 199 | **392** |
| `insane-hardcore` | Hardcore & Insane Challenge Track | level | 193 | 109 | **302** |

רשימות השמות של המסלולים נשמרות ב-`src/data/trackSources/` (שמות בלבד, עם תאריך ומקור):

| קובץ | תוכן | שמות | נכון ל | מקור |
| --- | --- | --- | --- | --- |
| `offsec-oscp.json` | רשימת OSCP+ (PEN-200 2023+) של 0xdf | 70 | 2026-10-29 | https://0xdf.gitlab.io/cheatsheets/offsec |
| `offsec-osep.json` | רשימת OSEP של 0xdf | 27 | 2026-10-29 | https://0xdf.gitlab.io/cheatsheets/offsec |
| `offsec-oswe.json` | רשימת OSWE של 0xdf | 23 | 2026-10-29 | https://0xdf.gitlab.io/cheatsheets/offsec |
| `htb-active-directory.json` | מכונות Active Directory ב-HTB | 84 | 2026-10-29 | https://github.com/seriotonctf/HackTheBox-AD-Machines |
| `ippsec-videos.json` | מכונות HTB עם סרטון של IppSec | 449 | 2026-10-29 | https://github.com/IppSec/ippsec.github.io (dataset.json) |

## מעבדות ארגוניות (HTB Pro Labs Presets)

מעבדות ארגוניות פעילות של Hack The Box הזמינות כתבניות מובנות ב-ZeroBox (מטא-דאטה והיקף בלבד, ללא פתרונות או הדלפות, בהתאם ל-HTB AUP §8.2):

| מעבדה | רמת קושי | שרתים | דגלים | הסמכות מקבילות |
| --- | --- | --- | --- | --- |
| [Genesis](https://app.hackthebox.com/pro-labs/Genesis) | Easy | 6 | 13 | CPTS |
| [Dante](https://app.hackthebox.com/pro-labs/Dante) | Medium | 14 | 27 | CPTS, OSCP, CRTO |
| [Zephyr](https://app.hackthebox.com/pro-labs/Zephyr) | Hard | 18 | 32 | CRTO, CPTS, OSCP |
| [Offshore](https://app.hackthebox.com/pro-labs/Offshore) | Hard | 18 | 38 | CRTO, OSCP, CRTP |
| [RastaLabs](https://app.hackthebox.com/pro-labs/RastaLabs) | Hard | 19 | 26 | CRTP, CRTO |
| [Cybernetics](https://app.hackthebox.com/pro-labs/Cybernetics) | Insane | 27 | 40 | OSEP, CRTO |
| [AptLabs](https://app.hackthebox.com/pro-labs/AptLabs) | Insane | 21 | 35 | OSEP |
| [Halcyon](https://app.hackthebox.com/pro-labs/Halcyon) | Hard | 15 | 20 | CPTS, CRTO |
| [Mayhem](https://app.hackthebox.com/pro-labs/Mayhem) | Hard | 16 | 25 | CPTS, OSCP |
| [Blizzard](https://app.hackthebox.com/pro-labs/Blizzard) | Insane | 16 | 24 | OSEP, CRTO |

## מקורות

- **0xdf hacks stuff** (https://0xdf.gitlab.io/): מערכת הפעלה ורמת קושי של מכונות HTB המפורשות שנוספו כמטא-דאטה, ורשימות OSCP / OSEP / OSWE (https://0xdf.gitlab.io/cheatsheets/offsec).
- **IppSec** (https://github.com/IppSec/ippsec.github.io, הקובץ dataset.json): המכונות שיש להן סרטון הדרכה.
- **seriotonctf/HackTheBox-AD-Machines** (https://github.com/seriotonctf/HackTheBox-AD-Machines): מכונות Active Directory.
- **מפת האתר של TryHackMe** (https://tryhackme.com/sitemaps/rooms.xml): חדרי THM.
- **צילומי מסך של לשונית Active ב-HTB** שסיפק המשתמש (2026-12-21): רשימת המכונות הפעילות.
- **Hack The Box Pro Labs Directory** (https://app.hackthebox.com/pro-labs): שמות מעבדות, מספר שרתים, דגלים וקישורים רשמיים.

## הערת תנאי שימוש

- **מכונות פעילות ו-Pro Labs:** מוצגים כמטא-דאטה והיקף בלבד (שם, מערכת הפעלה, רמת קושי, תאריך שחרור, היקף שרתים/דגלים וקישור לדף הרשמי). אין רמזים, פתרונות, דגלים, תגיות פנימיות או הערות (HTB AUP §8.2). התוכנה פועלת באופן מקומי מלא ללא טלמטריה.
- **מכונות מפורשות:** HTB AUP §8.3 מתיר הדרכות ו-writeups קהילתיים לתוכן מפורש.
- **מבחנים ומעבדות פרטיות:** המשתמש יכול ליצור מטרות אישיות משלו לפי הצורך.
