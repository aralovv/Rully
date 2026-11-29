# RULLY 3.0 — AI USTOZ INTEGRATION & VIRAL RESULT SHARING
## PHASE 1: CHUQUR AUDIT VA ROOT CAUSE ANALYSIS (FORENSIC REPORT)

---

### 1. KIRISH VA AUDIT MAQSADI
Ushbu audit RULLY 3.0 platformasidagi ikkita strategik foydalanuvchi tajribasini (User Experience) mukammal darajaga ko'tarish uchun o'tkazildi:
1. **Saqlangan savollar orqali AI Ustozdan bevosita tushuntirish olish.**
2. **Test yakunlangandan keyin natijani do'stlar va Telegram Story orqali ulashish (Viral Growth).**

Audit read-only rejimda butun kod bazasi (`static/js/`, `static/css/`, `src/api/`, `src/ai/`, `src/db/repos/`, `tests/`) bo'yicha to'liq o'tkazildi.

---

### 2. SAQLANGAN SAVOLLAR AUDITI VA ROOT CAUSE TAHLILI

#### A. Mavjud Arxitektura va Komponentlar:
* **Saqlangan savollar saqlanishi:**
  - Ma'lumotlar bazasida `user_bookmarks` jadvali (`user_id`, `canonical_id`, `created_at`).
  - Backend API: `GET /api/bookmarks` va `POST /api/bookmarks/toggle`.
* **Frontendda ko'rsatish:**
  - `static/js/views/prepare.js` (lines 380-405): "Saqlangan savollar" ro'yxati har bir savol uchun `data-view-bookmark="CANON-ID"` atributi bilan render qilinadi.
  - Bosilganda `R.openQuestionDetailModal(canonical_id)` (`static/js/core/hud.js`, lines 272-408) chaqiriladi.
* **Savolni ochish va batafsil ko'rish oynasi:**
  - `question-detail-modal` (`static/index.html` lines 345-360) modal oynasi ishlatiladi.
  - Unda savol ID, kategoriyasi, rasm/chizma (`image_url`), savol matni, barcha variantlar (to'g'ri javob yashil rangda ajratilgan), huquqiy asos (provenance) va tushuntirish (`explanation`) ko'rsatiladi.
  - Modalning pastki qismida (`lines 360-371`) faqat ikkita tugma bor:
    1. `#qdm-toggle-bm-btn` ("Saqlangandan o'chirish" / "Saqlash")
    2. `[data-close-modal]` ("Yopish")

#### B. AI Ustozning Mavjud Implementatsiyasi:
* **Backend:**
  - `src/api/routes_ai.py` va `src/ai/gemini_service.py` allaqachon savol ID (`canonical_id`), rasm (`image_url`), savol matni va `question_context` ni qabul qila oladi.
  - `_get_db_ground_truth(canonical_id, ...)` funksiyasi rasmiy to'g'ri javob, huquqiy asos (VMQ 172 moddasi/bandi), rasmiy tushuntirish va vizual sahna pasportini (`image_scenes.json`) Gemini uchun yuqori darajada grounded tizim promptiga birlashtiradi.
  - Streaming (SSE) `/api/ai/chat/stream` va standart POST `/api/ai/chat` ishlab turibdi.
* **Frontend:**
  - `static/js/views/ai.js` da `R.openQuizAiDrawer(q, selectedKey, isCorrect)` funksiyasi mavjud bo'lib, u `#quiz-ai-drawer` (slide-over panel) ni ochadi va jonli SSE stream orqali tushuntirish oladi.
  - Biroq, `R.askAiAboutQuestion` (`ai.js` lines 254-274) faqat test jarayonida (`R.state.quiz && R.state.quiz.active`) ishlaydi; testdan tashqarida esa foydalanuvchini modal oynadan chiqarib yuborib, alohida `#ai` tabiga yo'naltiradi (`R.navigateTo('ai')`), bu esa foydalanuvchi joylashuvini yo'qotadi.

#### C. Root Cause (Nega AI Ustoz tugmasi yo'q edi?):
1. **Modal ichida UI tugmasining yo'qligi:** `R.openQuestionDetailModal` (`hud.js`) faqat savolni passiv ko'rish va o'chirish uchun yozilgan, unga AI Ustoz triggeri ulanmagan.
2. **Kontekstual Drawer faqat testga bog'lab qo'yilgan:** `#quiz-ai-drawer` elementi test ichida ishlashga mo'ljallangan deb hisoblangan, biroq u DOMning eng yuqori qatlamida joylashgan (`z-index: 95`) va `question-detail-modal` (`z-index: 80`) ustidan silliq ochila oladi.

#### D. Tavsiya Etilgan Optimal Yechim:
* `question-detail-modal` ichiga tushuntirish blokidan so'ng zamonaviy Obsidian uslubidagi **«AI Ustoz tushuntirishi»** interaktiv bloki va tugmasini (`#qdm-ai-explain-btn`) qo'shish.
* Tugma bosilganda modalni yopmasdan, uning ustidan `#quiz-ai-drawer` ni to'liq savol ma'lumotlari (`canonical_id`, `question_text`, `options`, `correct_option_key`, `explanation`, `image_url`) bilan birga ochish.
* Foydalanuvchi tushuntirishni o'qib, qo'shimcha savol bera oladi va drawerni yopganda yana o'sha saqlangan savol modalida qoladi. Zero-flicker, zero navigatsiya chalkashligi!

---

### 3. TEST NATIJALARI VA VIRAL ULASHISH (SHARING) AUDITI

#### A. Barcha Test Turlari Ro'yxati:
1. `EXAM` — Rasmiy Davlat Imtihoni (20 savol / 25 daqiqa, max 2 xato).
2. `BILET` — 67 ta rasmiy bilet (bilet raqami 1..67).
3. `CATEGORY` — Mavzular bo'yicha tayyorgarlik (41 ta mavzu).
4. `MISTAKES` — Xatolar banki bo'yicha mashq.
5. `SRS` — SuperMemo-2 interval takrorlash mashqi.
6. `ADAPTIVE` — Moslashuvchan zaif nuqtalar testi.
7. `CUSTOM` — Maxsus tuzilgan test.

#### B. Natijalar Oynasi (`R.renderResults`):
* `static/js/views/quiz.js` (lines 473-534) da joylashgan.
* Hozirda faqat uchta tugma mavjud:
  - `#res-review-btn` ("Xatolarni tahlil qilish")
  - `#res-retake-btn` ("Qayta yechish")
  - `#res-home-btn` ("Bosh sahifaga")
* **Ulashish tugmasi mutlaqo yo'q!** Foydalanuvchi o'zining ajoyib natijasini (masalan, 20/20) Telegram do'stlariga yubora olmaydi yoki Story qilib qo'ya olmaydi.

#### C. Telegram WebApp Sharing Imkoniyatlari va Cheklovlari:
1. **Telegram Direct Share (`t.me/share/url`):**
   - Barcha qurilmalarda (iOS, Android, Desktop, Web) 100% ishlaydi.
   - `Telegram.WebApp.openTelegramLink('https://t.me/share/url?url=...&text=...')` chaqirilganda, Telegram to'g'ridan-to'g'ri kontaktlar, guruhlar va kanallar ro'yxatini ochadi va matnni tayyorlab beradi.
2. **Telegram Story Sharing (`shareToStory`):**
   - Telegram Bot API 7.8 (Telegram v10.14+) da `Telegram.WebApp.shareToStory(media_url, params)` metodi qo'shilgan.
   - **Cheklov:** `media_url` parametri faqat ochiq HTTPS URL bo'lishi shart (lokal `data:` yoki `blob:` URL lar barcha Telegram mijozlarida ishlamaydi).
   - **Yechim:** Frontendda Canvas orqali yaratilgan 9:16 formatidagi professional natija kartochkasini serverga yuborib (`/api/share/upload-card`), vaqtinchalik public URL olish va uni `shareToStory` ga uzatish!
   - Agar foydalanuvchi brauzerda yoki eski Telegram versiyasida bo'lsa, avtomatik ravishda **«Rasmni yuklab olish»** (Download Image) va **«Nusxa olish»** imkoniyati taqdim etiladi.

#### D. Natija Kartochkasi Dizayni (Digital Cockpit & Obsidian):
* 9:16 format (720x1280 yoki 1080x1920 yuqori sifatli Canvas render).
* Fon: Obsidian qora/to'q ko'k gradient (`#090d16` -> `#0f172a`), radial neon nurlar.
* Yuqori qism: RULLY 3.0 brendi va foydalanuvchi ismi.
* Markaz: Neon Speedometer ko'rsatkichi, natija foizi (`95%`) va kasr (`19 / 20`), «Muvaffaqiyatli topshirildi» statusi.
* Ma'lumotlar bloki: To'g'ri javoblar, xatolar soni, sarflangan vaqt, test turi.
* Pastki qism: Rasmiy shior va `t.me/rullybot` havolasi.

---

### 4. XULOSA VA AMALGA OSHIRISH BOSQICHLARI

* **Phase 2:** Saqlangan savollar modalida AI Ustoz callout va tushuntirish integratsiyasi.
* **Phase 3:** Universal Result Sharing Engine va 9:16 Story Canvas Generator ishlab chiqish.
* **Phase 4:** Barcha test turlarini yagona sharing pipeline ga ulash.
* **Phase 5:** Backend `/api/share/upload-card` va `/api/share/card/{card_id}.png` xavfsiz endpointlarini yaratish ($0 xarajat, in-memory cache).
* **Phase 6:** To'liq testlash (222+ unit/integration testlar, Playwright, responsive tekshiruv).
* **Phase 7:** Yakuniy hisobot va production deploy.
