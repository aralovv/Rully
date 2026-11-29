# RULLY 3.0 — MASTER REVOLUTION
## PHASE 0: DEEP DISCOVERY & FORENSIC AUDIT REPORT

> **Sana:** 2026-11-29  
> **Loyiha:** RULLY 3.0 (O‘zbekiston Haydovchilik Imtihoni & EdTech Ekotizimi)  
> **Muallif:** Chief Product Architect, Principal UX Designer, Staff Software Engineer & EdTech Strategist  
> **Hujjat:** `RULLY_3_AUDIT_AND_TRANSFORMATION.md`  
> **Holat:** Rasmiy tahlil yakunlandi (Read-Only Audit Phase)

---

## 1. IJROIY XULOSA (EXECUTIVE SUMMARY)

RULLY 2.0 mustahkam texnik poydevorga (1,327 ta qonuniy tekshirilgan VMQ 408 savoli, 67 ta bilet, 41 ta mavzu, Telegram Stars va MTProto to‘lovlari, 0$ xarajatli arxitektura) ega bo‘lsa-da, **mahsulot, UX, o‘quv mexanizmlari va navigatsiya nuqtayi nazaridan jiddiy cheklovlarga va kognitiv yuklamaga duch kelgan**.

Hozirgi foydalanuvchi tajribasida:
1. **Bosh sahifada tanlov falaji (Choice Paralysis / Hick's Law buzilishi):** Foydalanuvchi kirishi bilan bir vaqtda spidometr, 25 daqiqalik davlat imtihoni tugmasi, kunlik maqsad kartasi, tavsiya banneri va 4 ta tezkor tugmaga duch keladi. Nima qilish kerakligi darhol tushunarsiz.
2. **Navigatsiyada funksiyalar qiymatining noto‘g‘ri taqsimlanishi:** Asosiy mahsulot bo‘lmagan "Amaliy" (faqat 10 ta o‘quv kartochkasi va jarima kalkulyatori) va kontekstdan uzilgan "AI Ustoz" bottom navigation’ning 5 ta asosiy o‘rnidan 2 tasini egallab yotibdi.
3. **Mavjud o‘quv vositalarining tarqoqligi va takrorlanishi:** Biletlar, Mavzular, Davlat imtihoni, Xatolar banki va Moslashuvchan testlar bir vaqtning o‘zida Bosh sahifa, Nazariya ichki menyusi va Dril bo‘limida takrorlanadi.
4. **Xatolar banki va SRS haqiqiy pedagogik tizim emas:** Foydalanuvchi xato qilgan savolni bir marta to‘g‘ri belgilasa (hatto tasodifan topsa ham), savol "o‘zlashtirildi" deb hisoblanadi. Bilimni uzoq muddatli xotiraga o‘tkazish zanjiri to‘liq ishlamaydi.
5. **Spidometr va tayyorgarlik ko‘rsatkichlarining noaniqligi:** Murakkab matematik formulalar (5 ta pillar, vaznlar) foydalanuvchiga shaffof emas; o‘quvchi o‘zining real imtihonga qanchalik tayyorligini sodda tilda tushunmaydi.

RULLY 3.0 ning vazifasi — bu texnik qoldiqlarni tozalash emas, balki **O‘zbekistonda haydovchilik guvohnomasini olishga tayyorlanayotgan har bir inson uchun eng sodda, qulay, qiziqarli va 100% natija beruvchi EdTech mahsulotini noldan qayta ixtiro qilishdir**.

---

## 2. KOD BAZASI VA RESURSLARNING FORENSIC INVENTARIZATSIYASI

### 2.1. Ma'lumotlar bazasi (`master_database.sqlite`) — 46 ta jadval
* **Tier 0 Qonuniy va Asl Savollar Bazasi (O‘zgarmas aktiv):**
  * `canonical_questions`: 1,327 ta tasdiqlangan savol (VMQ 408 / TIM).
  * `canonical_answers`: 4,349 ta rasmiy javob varianti.
  * `canonical_translations`: 3,981 ta uch tilli tarjima (`uz_latn`, `uz_cyrl`, `ru`).
  * `categories`: 41 ta YHQ toifasi.
  * `vmq_articles`: 567 ta VMQ 172 moddasi va yo‘l belgilari kanonik registri.
  * `images`: 1,447 ta yo‘l harakati sxemasi va fotosuratlari.
* **O‘quv jarayoni va Foydalanuvchi Sessiyalari:**
  * `telegram_users`: 3 ta jonli profil (Admin va test foydalanuvchilari).
  * `user_sessions`: 66 ta qayd etilgan test sessiyasi.
  * `session_answers`: Har bir savolga berilgan alohida javoblar jurnali.
  * `user_mistakes`: Foydalanuvchilarning faol va bartaraf etilgan xatolari.
  * `user_question_srs`: SM-2 spaced repetition progress ko‘rsatkichlari (`ease_factor`, `interval_days`).
  * `learning_streak`: Asia/Tashkent (UTC+5) bo‘yicha kunlik seriya va savollar hisobi.
  * `user_ticket_progress`: 67 ta bilet bo‘yicha foydalanuvchi natijalari.
  * `user_bookmarks`: Saqlangan savollar.
  * `user_completed_modules`: O‘zlashtirilgan amaliy modullar.
* **To‘lovlar va Monitizatsiya (O‘zgarmas model):**
  * `payment_stars_orders`, `payment_stars_charges`: Telegram Stars (XTR) to‘lovlari va schyotlari.
  * `payment_cards`, `payment_orders`, `payment_events`, `payment_transactions`, `unmatched_payments`: Humocardbot MTProto to‘lovlarini avtomatlashtirilgan solishtirish (reconciliation) tizimi.
  * `subscription_plans`, `user_subscriptions`: PRO tariflar va kirish huquqlari (entitlements).

### 2.2. Backend API Endpointlar Tahlili (`src/api/`)
* `routes_theory.py`: 20 dan ortiq endpoint (`/api/categories`, `/api/tickets`, `/api/questions/{id}`, `/api/session/start`, `/api/session/{id}/answer`, `/api/session/{id}/finish`, `/api/learning/analytics`, `/api/bookmarks`).
* `routes_ai.py`: `/api/ai/status`, `/api/ai/chat`, `/api/ai/chat/stream`, `/api/ai/history/clear` (Gemini 2.5 Flash bilan integratsiyalangan).
* `routes_payment.py` & `routes_stars.py`: Stars invoice yaratish, tekshirish, Humo kartasiga buyurtma olish va statusni tekshirish.
* `routes_practical.py`: Amaliy haydash modullari va jarima ballari hisobi.
* `routes_auth.py`: Telegram `initData` HMAC-SHA256 validatsiyasi va mehmon (guest) sessiyasi yaratish.

### 2.3. Frontend Tuzilishi (`static/`)
* `static/index.html`: Desktop sidebar, mobil header, 7 ta view container (`view-home`, `view-tests`, `view-amaliy`, `view-ai`, `view-profile`, `view-quiz`, `view-results`), 10 ta modal oyna va bitta pastki suzuvchi menyu (mobile dock).
* `static/js/views/`: `home.js`, `prepare.js`, `quiz.js`, `amaliy.js`, `ai.js`, `profile.js`, `reference.js`.
* `static/js/core/`: `state.js`, `api.js`, `theme.js`, `hud.js`.
* `static/css/rully.css`: 2,653 qatorli qalin CSS tizimi.

---

## 3. CHUQUR MAHSULOT VA UX MUAMMOLARI TAHLILI

### Muammo 1: Bosh sahifaning chalkashligi va birinchi qadam noaniqligi
* **Holat:** Yangi o‘rganuvchi RULLY ga kirganida ko‘radigan birinchi narsa — 0% ko‘rsatib turgan ulkan spidometr (readiness gauge), uning ostidagi 4 ta kichik indikator, "Davlat imtihoni (20 savol / 25 min)" degan agressiv qizil/ko‘k tugma, kunlik maqsad kartasi, tavsiya banneri va 4 ta action tile.
* **Kognitiv tahlil:** Yangi o‘quvchi hali bitta ham qoidani bilmaydi, lekin unga darhol 25 daqiqalik davlat imtihonini boshlash taklif qilinadi! Imtihonga bosgan o‘quvchi ketma-ket 3 ta xato qiladi va imtihondan yiqiladi. Natijada demotivatsiya va ilovani tark etish yuz beradi.
* **Yechim (RULLY 3.0):** Bosh sahifa darhol foydalanuvchining **hozirgi aniq qadamini** ko‘rsatishi kerak. Masalan:
  * Yangi foydalanuvchi uchun: 3 daqiqalik yengil diagnostika yoki "1-Biletni o‘rganishni boshlash".
  * O‘qiyotgan foydalanuvchi uchun: "Qolgan joyingizdan davom eting (Bilet #4, 12/20 savol)" yoki "Bugungi 6 ta takrorlash savoli".

### Muammo 2: 5 ta asosiy tabning samarasiz taqsimlanishi
Hozirgi navigatsiya:
1. `Asosiy` (Home)
2. `Nazariya` (Barcha testlar shu yerga tiqilgan)
3. `Amaliy` (Faqat 10 ta statik matnli kartochka)
4. `AI Ustoz` (Faqat bo‘sh chat ekrani)
5. `Profil` (Statistika, to‘lovlar, sozlamalar)

* **Zidiyat:** Mahsulotning 95% qiymati "Nazariya" tabining ichida 4 ta chuqur subtab (`tickets`, `topics`, `drill`, `cheatsheet`) orasida ko‘milib yotibdi. "Amaliy" esa deyarli bir marta o‘qiladigan ma'lumot bo‘lishiga qaramay, pastki eng qulay joyni egallagan. "AI Ustoz" esa savol kontekstidan uzilgan bo‘sh chat sifatida kam ishlatiladi.
* **Yechim (RULLY 3.0):** Yangi 4 yoki 3 ta asosiy yo‘nalishga ega toza navigatsiya:
  * **Asosiy (Bugun / O‘qish yo‘li):** Aniq kunlik maqsad, faol bilet, davom ettirish tugmasi, xatolar.
  * **Mashqlar (Katalog & Imtihon):** Biletlar (1–67), Mavzular (1–41), Davlat imtihoni simulyatori, Moslashuvchan test.
  * **Xatolarim (Intellektual tuzatish):** Xatolar banki, Spaced Repetition takrorlash, Zaif mavzular tahlili.
  * **Profil:** Real bilim darajasi, yutuqlar, obuna, sozlamalar, Amaliy qo‘llanma (ikkilamchi bo‘lim sifatida).
  *(AI Ustoz esa har bir test savolining tagida jonli tushuntiruvchi sifatida va test yakunida eng kuchli yordamchi bo‘lib xizmat qiladi).*

### Muammo 3: Takroriy va chalkash o‘quv oqimlari (Redundant Flow)
* Foydalanuvchi "Davlat imtihoni"ni quyidagi 4 xil joydan boshlashi mumkin:
  1. Bosh sahifadagi katta kartadan.
  2. Sidebar (desktop) dagi tugmadan.
  3. Nazariya -> Drill -> "Davlat imtihoni" kartasidan.
  4. Havola orqali (`#exam`).
* "Mavzular"ni Bosh sahifadagi "Mavzular" tile’dan ham, Nazariya ichidagi "Mavzular" subtabidan ham ochish mumkin.
* Bosh sahifadagi "Aqlli tavsiya" banneri ba'zan "Boshlang‘ich moslashuvchan test", ba'zan "Xatolarni ishlash", ba'zan "SRS" degan har xil nomlarni chiqaradi va foydalanuvchini chalg‘itadi.

### Muammo 4: Xatolar bankining passivligi (Pedagogical Inefficiency)
* Amaldagi tizimda noto‘g‘ri javob berilgan savollar `user_mistakes` jadvaliga tushadi.
* Foydalanuvchi "Xatolar" testini boshlaganida, unga yana o‘sha savollar ketma-ket beriladi.
* Agar foydalanuvchi javobni shunchaki taxmin qilib topsa, savol ro‘yxatdan o‘chib ketadi.
* Bu haqiqiy bilim emas. Yaxshi EdTech (Duolingo, Anki, RemNote) tamoyillariga ko‘ra, savol xotirada qolishi uchun u kamida 2-3 xil vaqt intervalida (masalan, ertaga, 3 kundan keyin, 1 haftadan keyin) muvaffaqiyatli topshirilishi kerak.

### Muammo 5: Statistikaning foydalanuvchiga hech narsa bermasligi
* Spidometr hozir 5 ta mezonni aralashtirib yagona ball (masalan, 42.6%) chiqaradi.
* Foydalanuvchi hayron: "Bu 42.6% nimani anglatadi? Men imtihondan o‘ta olamanmi yoki yo‘qmi?".
* Foydalanuvchiga kerak bo‘lgan haqiqiy statistika:
  1. **Qamrov:** 1,327 ta savoldan nechtasini ko‘rdim va bilaman? (masalan, 450 / 1,327).
  2. **Biletlar holati:** 67 ta biletdan nechtasini "A'lo" (18-20 ball) topshirdim?
  3. **Zaif mavzular:** Meni imtihonda yiqitishi mumkin bo‘lgan aniq 3 ta mavzu qaysi? (masalan, "Chorrahalar", "O‘zib ketish", "Yo‘l belgilari").
  4. **Haqiqiy imtihon ehtimoli:** Davlat imtihonidan bir urinishda o‘tish ehtimolim necha foiz?

---

## 4. O‘ZGARMAS CHEGARALAR VA 0$ XARAJAT AUDITI

| Cheklov | Joriy holat | RULLY 3.0 dagi xavfsiz integratsiya |
| :--- | :--- | :--- |
| **A. Savollar va izohlar aslligi** | 1,327 ta `canonical_questions` va 567 ta `vmq_articles` mavjud. | 100% aslicha saqlanadi. Faqat taqdim etish UX va filtrlar optimallashtiriladi. |
| **B. Telegram Stars va MTProto to‘lovlari** | `payment_stars_orders`, `matching_engine.py` to‘liq ishlayapti. | To‘lov sxemasi, webhook va billing oqimi 100% o‘z holida saqlanadi. Foydalanuvchi uchun to‘lov oynasi (Paywall modal) tushunarliroq qilinadi. |
| **C. 0$ Xarajatli infratuzilma** | Render Free Tier (Backend) + Vercel (Frontend) + Turso/SQLite (DB) + Gemini API Free Tier. | Bepul cheklovlar qat'iy saqlanadi: cold start muammosi optimallashtiriladi, Gemini API 5 RPM limitida tejamkor ishlatiladi. |

---

## 5. RULLY 3.0 MAHSULOTNING TRANSFORMATSIYA KO‘RSATMALARI (ACTION MATRIX)

| Yo‘nalish | RULLY 2.0 (Eski holat) | RULLY 3.0 (Yangi Master Transformatsiya) |
| :--- | :--- | :--- |
| **Bosh sahifa** | Murakkab spidometr, ko‘p tugmalar, tanlov qiyinligi | **Yagona fokusli Kunlik Darslik (Daily Learning Track):** Qayerda to‘xtagan bo‘lsa shu bilet/mavzu, kunlik maqsad, xatolar soni |
| **Navigatsiya** | 5 ta tab (Asosiy, Nazariya, Amaliy, AI, Profil) | **4 ta maqsadli tab:** Asosiy (Bugun), Nazariya (Bilet & Mavzular), Xatolar (Aqlli takrorlash), Profil (Statistika & Bilim) |
| **Biletlar (1–67)** | Statik qidiruv va ro‘yxat | **Interaktiv yo‘l xaritasi (Roadmap):** O‘rganilmagan, jarayonda, muvaffaqiyatli topshirilgan va qayta ishlash kerak bo‘lgan biletlar |
| **Mavzular (1–41)** | Oddiy foizli kartochkalar | **Bilim darajasi xaritasi (Mastery Matrix):** Har bir mavzuning zaif savollari, YHQ qonun moddasiga to‘g‘ridan-to‘g‘ri bog‘liqlik |
| **Xatolar Banki** | Oddiy xatolar ro‘yxati (bir martalik yechish) | **Aktiv o‘quv markazi (Active Mistake Lab):** Anki/SM-2 asosida takrorlash intervallari, "Nega xato qildim?" tahlili |
| **Moslashuvchan Test** | Tasodifiy algoritmik aralashma | **Haqiqiy imtihon simulyatori va Zaif mavzular bo‘yicha shaxsiy trenajyor** |
| **Statistika** | Murakkab 5-pillar formulasidagi spidometr | **Shaffof haydovchilik pasporti:** Aniq savollar qamrovi, zaif tomonlar, davlat imtihoniga tayyorlik prognozi |
| **Amaliyot** | Asosiy navigatsiyadagi ortiqcha tab | **Profil ichidagi maxsus qo‘llanma:** 10 ta haydash moduli va Jarima ballari kalkulyatori o‘z o‘rnida |
| **AI Ustoz** | Alohida bo‘sh chat | **Savol ichidagi jonli instruktor:** Har bir savol ostida bir bosishda tushuntiruvchi, xatolarni tahlil qiluvchi yo‘ldosh |

---

## 6. PHASE 0 XULOSASI VA KEYINGI BOSQICH

Forensic audit natijasida barcha muammolar, texnik bog‘liqliklar va o‘sish nuqtalari to‘liq xaritaga tushirildi. 
Qonuniy manbalar, to‘lovlar mexanizmi va 0$ infratuzilma daxlsiz saqlangan holda, mahsulot to‘liq **PHASE 1 — PRODUCT STRATEGY & UX RESEARCH** ga o‘tishga tayyor.
