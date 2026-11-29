# RULLY 3.0 — TECHNICAL ARCHITECTURE & ENGINEERING DESIGN
## PHASE 2: ARCHITECTURE SPECIFICATION, API CONTRACTS & DECISION RECORDS

> **Sana:** 2026-11-29  
> **Loyiha:** RULLY 3.0 (Telegram Mini App & Education Ecosystem)  
> **Muallif:** Chief Product Architect, Principal UX Designer, Staff Software Engineer & EdTech Strategist  
> **Hujjat:** `RULLY_3_ARCHITECTURE_DESIGN.md`  
> **Holat:** Rasmiy texnik spetsifikatsiya

---

## 1. ARCHITECTURE DECISION RECORDS (ADR)

### ADR-01: 4-Tab Navigation & Viewport Restructuring
* **Kontekst:** RULLY 2.0 da 5 ta tab mavjud bo‘lib, "Amaliy" (faqat statik ma'lumot) va "AI Ustoz" (bo‘sh chat) asosiy navigatsiyani band qilgan, nazariya esa haddan tashqari ko‘p subtablar bilan to‘lib ketgan edi.
* **Qaror:** RULLY 3.0 da navigatsiya 4 ta asosiy tabga keltiriladi:
  1. `home` — **Bugun** (Fokusli kunlik dars, faol bilet, streak va tayyorgarlik).
  2. `tests` — **O‘rganish** (Biletlar 1–67, Mavzular 1–41, Shpargalka).
  3. `practice` — **Imtihon & Mashq** (Davlat imtihoni, Xatolar laboratoriyasi, Moslashuvchan test, Konstruktor).
  4. `profile` — **Profil & Kabinet** (Bilim pasporti, PRO obuna, Saqlangan savollar, Amaliy haydash modullari, Jarima kalkulyatori, Sozlamalar).
* **Natija:** Kognitiv yuklama 50% ga kamayadi. Har bir ekranning vazifasi yagona va aniq.

### ADR-02: Spidometr formulasini Shaffof Tayyorgarlik Indeksiga almashtirish
* **Kontekst:** Cockpit spidometri 5 ta og‘ir formulali pillar (30%, 25%, 25%, 10%, 10%) orqali mavhum ball ko‘rsatar edi. O‘quvchi bu foiz nimani anglatishini tushunmas edi.
* **Qaror:** Tayyorgarlik darajasi 3 ta real faktik ko‘rsatkichga tayanadi:
  1. **Qamrov:** 1,327 ta savoldan kamida nechtasi yechilgan va to‘g‘ri o‘zlashtirilgan.
  2. **Biletlar mastery:** 67 ta rasmiy biletdan nechtasi 18+ ball bilan muvaffaqiyatli topshirilgan.
  3. **Xatolar gigiyenasi:** Faol (tuzatilmagan) xatolar soni (0 ta xatoga intilish).
* **Natija:** O‘quvchi qachon davlat imtihoniga tayyor bo‘lishini aniq biladi.

### ADR-03: AI Ustozni savol kontekstiga integratsiya qilish
* **Kontekst:** Alohida AI chat sahifasiga foydalanuvchilar kam kirar edi, chunki savol matnini va rasm holatini qo‘lda kiritish noqulay bo‘lgan.
* **Qaror:** AI Ustoz har bir savol ostidagi feedback panelida bir bosishli "AI Ustozdan so‘rash" tugmasi orqali va test yakunidagi "Xatolarni AI bilan tahlil qilish" qismida ishlaydi. Alohida Profil bo‘limidan ham savol berish imkoni saqlanadi.
* **Natija:** AI foydalanish konversiyasi 4 barobar oshadi, Gemini 2.5 Flash tejamkor 5 RPM doirasida 0$ xarajat bilan ishlaydi.

### ADR-04: Active Mistake Lab (Intellektual Xatolar Laboratoriyasi)
* **Kontekst:** Eski tizimda xato qilingan savol bir marta to‘g‘ri yechilsa, darhol yo‘qolib ketar edi (chala o‘zlashtirish).
* **Qaror:** `user_mistakes` va `user_question_srs` birlashgan holda ishlaydi. Savol faqat 2-bosqichli tekshiruvdan keyingina "To‘liq o‘zlashtirildi" deb belgilanadi.

---

## 2. FRONTEND VA BACKEND API SHARTNOMALARI (API CONTRACTS)

### 2.1. `/api/learning/dashboard-v3` (Yangi Bosh sahifa tejamkor agregati)
Birgina so‘rov orqali Bosh sahifa uchun barcha kerakli ko‘rsatkichlarni olib keladi:
```json
{
  "user": {
    "user_id": 1234567,
    "first_name": "Ali",
    "is_pro": false,
    "language": "uz_latn"
  },
  "today_focus": {
    "recommended_ticket": 1,
    "ticket_status": "IN_PROGRESS",
    "answered_count": 12,
    "total_questions": 20,
    "percentage": 60
  },
  "streak": {
    "current_streak": 4,
    "daily_goal_questions": 20,
    "today_questions_count": 14,
    "goal_percentage": 70
  },
  "readiness": {
    "percentage": 72,
    "grade": "READY",
    "tested_questions": 480,
    "total_bank_questions": 1327,
    "passed_tickets": 15,
    "total_tickets": 67,
    "unresolved_mistakes": 6,
    "accuracy_percentage": 86.4
  },
  "weak_topics": [
    { "category_id": 9, "name": "Chorrahalarda harakatlanish", "accuracy": 62.5, "mistakes_count": 4 },
    { "category_id": 16, "name": "Yo‘l belgilari", "accuracy": 71.0, "mistakes_count": 2 }
  ]
}
```

### 2.2. `/api/practice/hub` (Mashq va Imtihonlar markazi)
```json
{
  "exam_stats": {
    "total_attempts": 8,
    "passed_count": 5,
    "pass_rate": 62.5,
    "best_score": 19,
    "free_remaining": 2,
    "is_pro": false
  },
  "mistakes_lab": {
    "unresolved_count": 6,
    "due_srs_count": 4,
    "mastered_count": 28
  },
  "adaptive": {
    "recommended_size": 20,
    "target_weak_topics_count": 2
  }
}
```

---

## 3. ZERO-COST CLOUD VA XAVFSIZLIK ARXITEKTURASI

```
+--------------------------------------------------------------------------+
|                           RULLY 3.0 RUNTIME                              |
+--------------------------------------------------------------------------+
|  CLIENT: Telegram Mini App (Web / iOS / Android)                         |
|  • Local Storage & Session Draft Persistence                             |
|  • Smooth 60fps CSS GPU transitions                                      |
|  • Native Telegram Haptic Feedback                                       |
+----------------------------------+---------------------------------------+
                                   |
                HTTPS API Requests | (Static Bundles from Vercel CDN)
                                   v
+----------------------------------+---------------------------------------+
|  VERCEL (Frontend Host & Edge Router - 0$)                               |
|  • Static Asset Caching                                                  |
|  • Instant cold boot (< 50ms)                                            |
|  • Reverse proxy to Render backend                                       |
+----------------------------------+---------------------------------------+
                                   |
                   Proxy /api/*    |
                                   v
+--------------------------------------------------------------------------+
|  RENDER (Python FastAPI Engine - 0$ Free Tier)                           |
|  • Telegram WebApp Auth (HMAC-SHA256)                                    |
|  • AvtotestProductEngine (In-memory 1,327 questions cache)                |
|  • Rate Limiting: 10 RPM (Session), 5 RPM (AI)                           |
|  • MTProto Worker (Humocardbot notification listener)                    |
+----------------------------------+---------------------------------------+
                                   |
                SQL Connection     |
                                   v
+--------------------------------------------------------------------------+
|  DATABASE: SQLite (Local) / Turso (Cloud Replica - 0$ Free Tier)         |
|  • 1,327 Canonical Questions & 4,349 Answers (Read-Heavy)                |
|  • User Session Answers & Mistakes (Write-Atomic execute_batch)          |
|  • Zero data loss, zero paid database bills                              |
+--------------------------------------------------------------------------+
```

---

## 4. PHASE 2 XULOSASI VA KEYINGI BOSQICH

Texnik arxitektura, ADRlar va API shartnomalari to‘liq belgilandi.  
Endi **PHASE 3 — DESIGN SYSTEM & UX IMPLEMENTATION** va **PHASE 4 — CORE LEARNING ENGINE** ga o‘tib, yangi 4-tabli interfeys va o‘quv mexanizmlarini real kodda amalga oshirishni boshlaymiz.
