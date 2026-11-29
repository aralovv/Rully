# RULLY 2.0 — SAFE LEGACY CODE ELIMINATION & REPOSITORY CLEANUP
## FINAL ENGINEERING REPORT

> **Sana:** 2026-11-29  
> **Loyiha:** RULLY 2.0 (Telegram Mini App & Education Ecosystem)  
> **Holat:** Muvaffaqiyatli yakunlandi (SUCCESS / PRODUCTION READY)  
> **Git Checkpoint (Rollback Tag):** `rully-pre-cleanup-checkpoint-e807d33`  
> **Test Natijasi:** **222 / 222 PASSED (100% Yashil)**  
> **Frontend Clearance:** Playwright responsive & safe-area clearance: **PASSED (100%)**

---

## 1. IJROIY XULOSA (EXECUTIVE SUMMARY)

RULLY 2.0 arxitekturasini legacy (eski 1.0 versiya, prototip scraperlar, takroriy eksport fayllari va o‘lik kodlar)dan tozalash bo‘yicha keng qamrovli muhandislik amaliyoti to‘liq xavfsiz tarzda amalga oshirildi.

| Ko‘rsatkich | Boshlang‘ich holat | Yakuniy holat (RULLY 2.0) | O‘zgarish / Foyda |
| :--- | :--- | :--- | :--- |
| **O‘chirilgan legacy fayllar soni** | 32 ta o‘lik/takroriy fayl | 0 ta ortiqcha fayl | **32 ta fayl to‘liq yo‘qotildi** |
| **Bo‘shatilgan disk hajmi** | ~19.2 MB keraksiz og‘irlik | Toza repozitoriy | **~19.2 MB ortiqcha yuk olib tashlandi** |
| **Root papka tozaligi** | 7 ta ulkan dublikat fayl rootda | Eksportlar `data/` ichida izolyatsiya qilindi | Repozitoriy ildizi 100% professional holatga keltirildi |
| **O‘lik Python modullari (`src/`)** | 24 ta eskirgan skript/scraper | 0 ta o‘lik skript | Barcha faol xizmatlar toza va modulli |
| **Qonunchilik va belgilar yagona manbasi** | Tarqoq (`verification_engine.py`) | Yagona manba (`src/db/vmq172_law.py`) | Single Source of Truth arxitekturasi mustahkamlandi |
| **Pytest regressiya testlari** | 222 ta test | **222 ta test PASSED (0 ta xatolik)** | 100% funksional yaxlitlik kafolatlangan |
| **Frontend responsive / Safe Area** | 320px–768px test | Barcha o‘lchamlarda to‘liq clearance | 0 ta siljish, 0 ta overflow, to‘liq barqaror |

---

## 2. BOSQICHMA-BOSQICH TOZALANGAN RESURSLAR

### 2.1. 1-to‘plam: `src/` ichidagi 24 ta o‘lik Python skripti (Phase 1 Prototip & Scraperlar)
Ushbu fayllar loyihaning dastlabki kunlarida tashqi saytlardan ma'lumotlarni yig'ish (scraping), tekshirish va bir martalik prototiplash uchun ishlatilgan. RULLY 2.0 arxitekturasida barcha ma'lumotlar SQLite va Turso DB ga to‘liq import qilingan va jonli tizimda bu skriptlar umuman chaqirilmas edi.

1. `src/acquire_all.py` — Boshlang‘ich scraper orkestratori.
2. `src/audit_sources.py` — Eski manbalar auditi.
3. `src/cache_propdd.py` — ProPDD keshlovchi skript.
4. `src/compare_sources.py` — Manbalar solishtiruvchi skript.
5. `src/database.py` — Boshlang‘ich bir martalik SQLite skripti (RULLY 2.0 `src/db/connection.py` va repozitoriy qatlamidan foydalanadi).
6. `src/deduplication_engine.py` — Eski prototip dublikat detektori.
7. `src/deep_inspect.py` — Tekshiruv skripti.
8. `src/exporter.py` — Eski eksport skripti.
9. `src/extractors/propdd_extractor.py` — ProPDD saytidan ma'lumot sug‘urish extractor skripti.
10. `src/extractors/yesprava_extractor.py` — Yesprava saytidan ma'lumot sug‘urish extractor skripti.
11. `src/fix_category.py` — Bir martalik kategoriya to‘g‘rilash skripti.
12. `src/inspect_avtotestpdd.py` — Avtotestpdd saytini tahlil qiluvchi skript.
13. `src/inspect_js_bundles.py` — Tashqi JS fayllarni tahlil qilish skripti.
14. `src/inspect_osonprava.py` — Osonprava saytini tekshirish skripti.
15. `src/inspect_other_sites.py` — Boshqa saytlarni tekshirish skripti.
16. `src/inspect_propdd_data.py` — ProPDD fayllarini tahlil qilish skripti.
17. `src/inspect_yhq_biletlar.py` — YHQ biletlarini tahlil qilish skripti.
18. `src/inspect_yhq_page.py` — YHQ sahifalarini tahlil qilish skripti.
19. `src/migrate_miniapp_tables.py` — Bir martalik migratsiya qoldig‘i (`src/db/migrations/` mavjud).
20. `src/run_phase1_prototype.py` — Phase 1 prototip ishga tushiruvchisi.
21. `src/test_restricted_sources.py` — Tashqi manbalar ulanish testi.
22. `src/test_yesprava_api.py` — Tashqi API tekshiruv testi.
23. `src/unification_engine.py` — Eski prototip unifikatsiya mexanizmi.
24. `src/verification_engine.py` — Boshlang‘ich tekshiruv mexanizmi (Yo‘l belgilari xaritasi `src/db/vmq172_law.py` ga integratsiya qilindi).
25. `src/extractors/` — Bo‘sh qolgan papka xavfsiz o‘chirildi.

### 2.2. 2-to‘plam: Obsolete data & frontend qoldiqlari
1. `data/sources/propdd_data.js` (1.22 MB) — Eski qirqib olingan JS ma'lumotlar bloki.
2. `static/img/` — Bo‘sh papka (haqiqiy savol rasmlari `data/images/` va Vercel/CDN orqali xizmat qiladi).

### 2.3. 3-to‘plam: Repozitoriy ildizidagi 7 ta takroriy eksport fayli (~17.5 MB)
Ushbu 7 ta fayl repozitoriyning bosh sahifasida ortiqcha og‘irlik yaratayotgan edi. Ularning 100% aniq nusxalari `data/exports/` va `data/reports/` papkalarida mavjud:
1. `duplicate_report.csv` (105 KB) -> `data/reports/duplicate_report.csv`
2. `questions.csv` (1.47 MB) -> `data/exports/questions.csv`
3. `questions.json` (7.67 MB) -> `data/exports/questions.json`
4. `questions.xlsx` (6.29 MB) -> `data/exports/questions.xlsx`
5. `source_coverage_report.csv` (1 KB) -> `data/reports/source_coverage_report.csv`
6. `source_registry.json` (1.98 MB) -> `data/exports/source_registry.json`
7. `verification_report.csv` (1.57 MB) -> `data/reports/verification_report.csv`

---

## 3. ARXITEKTURAVIY HARMONIZATSIYA (SINGLE SOURCE OF TRUTH)

Tozalash chog‘ida aniqlangan yagona funksional bog‘liqlik:
* `tests/test_phase3_corpus_law_ai_editorial.py` testi rasmiy yo‘l belgilari xaritasini (`ROAD_SIGNS_CANONICAL`) qidirayotgan edi.
* Qoida №1 va №3 ga muvofiq, bu lug‘at `src/db/vmq172_law.py` (O‘zbekiston Respublikasi VMQ 172-son qarori yagona manbasi) ga rasmiy ravishda kiritildi:
  ```python
  # Canonical Road Signs Dictionary (Annex 1 & Annex 2)
  ROAD_SIGNS_CANONICAL: Dict[str, Tuple[str, str]] = get_road_signs_canonical_map()
  ```
* Natijada, sun'iy yo‘ldosh fayllarga ehtiyoj qolmadi va arxitektura yanada mustahkamlandi.

---

## 4. TEST VA REGRESSIYA NATIJALARI

### 4.1. Pytest Test Suite
Tozalashdan keyin barcha 28 ta test to‘plami to‘liq ishga tushirildi:
```
===================== 222 passed, 722 warnings in 55.56s ======================
```
**Xulosa:** 0 ta qulash, 0 ta buzilish, 100% muvaffaqiyatli test yakuni.

### 4.2. Playwright Responsive & Safe Area Clearance
Telegram Mini App viewport, fullscreen clearance va mobil ekran o‘lchamlari qayta tekshirildi:
* Default fullscreen rejimida topbar to‘g‘ri safe-area padding oladi (`headerPadTop: 96px`, `avatarTop: 107px`).
* Telegram yuqori tugmalari va tizim ikonkalari bilan sarlavha elementlari ustma-ust tushmaydi.
* Quiz Focus Mode rejimida `topbarTop: 110px`, `exitBtnTop: 121px` to‘liq xavfsiz masofada joylashadi.
* 320px dan 768px gacha bo‘lgan barcha o‘lchamlarda gorizontal overflow: 0.

---

## 5. FOYDALANUVCHILAR VA SAQLAB QOLINGAN AMALDAGI XUSUSIYATLAR (RULLY 2.0 BASELINE)

Tozalash operatsiyasi davomida RULLY 2.0 ning quyidagi barcha faol qismlari saqlab qolindi va himoyalandi:
1. **5 ta asosiy tab:** Asosiy (`#home`), Nazariya (`#tests`), Amaliyot (`#amaliy`), AI Ustoz (`#ai`), Profil (`#profile`).
2. **Nazariya moduli:** 67 ta bilet, 30 ta mavzu, 5-100 savolli konstruktor, Xatolar banki, SRS takrorlash, To‘liq sahifali Shpargalka.
3. **Amaliyot moduli:** 10 ta haydash o‘quv moduli, YIM jarima ballari hisoblagichi.
4. **Imtihon simulyatori:** Davlat imtihoni (20 savol / 20 daqiqa), Focus Mode Player, Batafsil natijalar va xatolar tahlili.
5. **Sun'iy intellekt:** AI Ustoz (Gemini 2.5 Flash), SSE streaming javoblar, Kontekstual savol tushuntirishlari.
6. **To‘lovlar va bot:** Humo kartalari orqali to‘lov, Telegram Stars invoice tizimi, MTProto worker, Telegram bot buyruqlari.
7. **Boshqaruv:** Admin panel (RBAC rollari, savollarni tahrirlash, sinhronizatsiya).

---

## 6. XAVFSIZLIK VA ROLLBACK REJASI

Agar kutilmagan holat yuzaga kelsa, butun repozitoriyni tozalashdan oldingi holatga qaytarish uchun maxsus Git checkpoint yaratilgan:
```bash
git checkout rully-pre-cleanup-checkpoint-e807d33
```
Mazkur teg tozalash operatsiyasidan oldingi barcha fayllarni 100% o‘z holida saqlaydi.

---

## 7. YAKUNIY XULOSA VA KEYINGI QADAM

RULLY 2.0 kod bazasi eskilik qoldiqlaridan to‘liq tozalandi, arxitektura barqarorlashtirildi, testlar 100% yashil holatga keltirildi. Loyiha ishlab chiqarishga (Production) chiqarish uchun to‘liq tayyor.
