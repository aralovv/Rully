# RULLY 3.0 — MASTER PRODUCT STRATEGY & BLUEPRINT
## PHASE 1: PRODUCT STRATEGY, UX RESEARCH & INFORMATION ARCHITECTURE

> **Sana:** 2026-11-29  
> **Loyiha:** RULLY 3.0 (Telegram Mini App & Education Ecosystem)  
> **Muallif:** Chief Product Architect, Principal UX Designer, Staff Software Engineer & EdTech Strategist  
> **Hujjat:** `RULLY_3_PRODUCT_BLUEPRINT.md`  
> **Holat:** Rasmiy tasdiqlangan arxitektura konsepsiyasi

---

## 1. MAHSULOTNING STRATEGIK MISSIYASI VA MAQSADLI AUDITORIYA

### 1.1. Asosiy Missiya
RULLY 3.0 — bu oddiy savol-javob boti yoki quruq testlar to‘plami emas. Bu O‘zbekistonda haydovchilik guvohnomasiga tayyorlanayotgan har bir inson uchun **Yo‘l Harakati Qoidalarini (YHQ, VMQ 172 va VMQ 408) oson tushunish, bilimlarni uzoq muddatli xotirada mustahkamlash va davlat imtihonidan birinchi urinishda 100% muvaffaqiyatli o‘tishni kafolatlovchi zamonaviy EdTech platformasi**.

### 1.2. Maqsadli Auditoriya Portreti (User Persona)
* **Kim:** 18–35 yoshdagi, birinchi marta haydovchilik guvohnomasini olayotgan yoki eskirgan qoidalarni yangilayotgan fuqarolar.
* **Qurilma:** 98% Telegram Mini App (iOS va Android), mobil ekranlar (360px–430px).
* **Vaqt cheklovi:** Kuniga 15–30 daqiqa (yo‘lda, tushlikda, kechqurun).
* **Asosiy qo‘rquv va to‘siqlar:**
  1. Davlat imtihonida qiyin chorrahalar yoki chalkash belgilardan yiqilish.
  2. Imtihondan o‘ta olmaslik natijasida vaqt va qayta to‘lov xarajatlari.
  3. Qoidalarning quruq yuridik tilda yozilgani va tushunarsizligi.
  4. Qaysi mavzularda bilim zaif ekanligini bilmaslik.

---

## 2. RULLY 3.0 MAHSULOT TAMOYILLARI (CORE PRINCIPLES)

1. **Prinsip 1: Zéro Kognitiv Yuklama (Zero Cognitive Friction)**
   Foydalanuvchi ilovaga kirishi bilan nima qilish kerakligini bir soniyada tushunadi. 5 xil chalg‘ituvchi tugma emas, bitta aniq "Keyingi qadam" harakati.
2. **Prinsip 2: Shunchaki Yechish emas, Tushunish (Comprehension Over Guesswork)**
   Noto‘g‘ri javob berilganda shunchaki qizil rang emas, qonuniy sababi va vizual belgisi ko‘rsatiladi. AI Ustoz har bir savol ostida jonli repetitor vazifasini bajaradi.
3. **Prinsip 3: Shaffof va Rostgo‘y Statistika (Transparent Progress)**
   Mavhum foizlar o‘rniga aniq ko‘rsatkichlar: "67 ta biletdan 15 tasi topshirildi (22%)", "Zaif mavzular: Chorrahalar", "Imtihondan o‘tish ehtimoli: 85%".
4. **Prinsip 4: Intellektual Xatolar Laboratoriyasi (Active Mistake Lab)**
   Xato qilingan savollar shunchaki o‘chib ketmaydi. Ular SM-2 oraliq takrorlash (Spaced Repetition) algoritmi orqali 2-3 marta muvaffaqiyatli mustahkamlangandan keyingina "o‘zlashtirildi" deb hisoblanadi.
5. **Prinsip 5: 0$ Xarajatli Barqaror Infratuzilma**
   Barcha o‘quv mexanizmlari, keshlar va tahlillar bepul bulutli resurslar (Render Free, Vercel, SQLite/Turso, Gemini Free API) chegarasida 100% ishonchli ishlaydi.

---

## 3. YANGI INFORMATION ARCHITECTURE (IA) VA 4 TALIK NAVIGATSIYA

Eski tizimda 5 ta tab bo‘lib, amaliyot va bo‘sh AI chati asosiy joyni band qilgan edi.  
RULLY 3.0 da navigatsiya **foydalanuvchining o‘rganish psixologiyasi bo‘yicha 4 ta aniq ustunga ajratiladi**:

```
=============================================================================
                      RULLY 3.0 NAVIGATION MODEL
=============================================================================
 [ 1. BUGUN ]       [ 2. O‘RGANISH ]     [ 3. AMALIYOT & SINOV ]   [ 4. PROFIL ]
  (Home/Daily)       (Bilet & Mavzular)   (Imtihon & Xatolar)       (Stats & Kabinet)
-----------------------------------------------------------------------------
• Qolgan joydan     • 67 ta Rasmiy bilet • Davlat Imtihoni         • Bilim pasporti
  davom ettirish    • 41 ta YHQ mavzusi    (20 savol / 25 min)     • Zaif mavzular
• Kunlik maqsad &   • O‘rganish yo‘li    • Xatolar Laboratoriyasi  • RULLY PRO (Stars/Humo)
  streak               (Roadmap)           (Active Mistake Lab)    • Saqlangan savollar
• Xatolar signali   • Shpargalka (Belgi  • Moslashuvchan Test      • Amaliy Haydash (10 mod)
• Tezkor imtihon      va Qoidalar)         (Adaptive Drill)        • Jarima Kalkulyatori
  tayyorgarligi                          • Konstruktor (5-100)     • Sozlamalar (Til/Mavzu)
=============================================================================
```

### Nima uchun aynan shu arxitektura tanlandi?
1. **Amaliyot o‘quv modullari o‘z joyiga ko‘chirildi:** Amaliyot nazariy imtihon mahsulotining asosiy qismi emas. U Profil ichida maxsus haydash qo‘llanmasi va Jarima kalkulyatori sifatida mukammal xizmat qiladi.
2. **AI Ustoz kontekstga ulandi:** AI Ustozni alohida bo‘sh tabda saqlash o‘rniga, u har bir test savolining tagida, test yakunidagi xatolar tahlilida va Profil ichidagi tezkor repetitor sifatida ishlaydi.
3. **Xatolar va Imtihon markazi alohida ajratildi:** O‘quvchilar bilet yechgandan keyin xatolarini tuzatish va davlat imtihonini topshirish uchun alohida mustaqil maydonga ega bo‘ladilar.

---

## 4. ASOSIY EKRANLAR VA UX KONSEPSIYASI

### 4.1. 1-Ekran: BUGUN (Bosh sahifa)
* **Yuqori qism (Header):** Foydalanuvchi avatari, ismi, kunlik streak (alanga belgisi bilan), til va mavzu tugmalari.
* **Fokus Karta (Primary Action Card):**
  * Foydalanuvchi qayerda to‘xtagan bo‘lsa, o‘sha bilet ko‘rinadi:  
    *Masalan: "Bilet #5 — 14 / 20 savol yechildi"*  
    *Katta tugma: "O‘qishni davom ettirish →"*
* **Kunlik Maqsad (Daily Goal):**
  * Yengil chiziqli progress: "14 / 20 savol bugun yechildi (70%)".
* **Imtihonga Tayyorgarlik Holati (Readiness Index):**
  * Spidometr o‘rniga toza va tushunarli indikator:  
    *"Davlat imtihoniga tayyorgarlik: 68% (O‘rtacha)"*  
    *3 ta asosiy ko‘rsatkich: Qamrov (420/1327) • Biletlar (12/67) • Aniqlik (84%)*.
* **Xatolar Laboratoriyasi ogohlantirishi:**  
  *Agar yangi xatolar bo‘lsa: "Sizda 8 ta tuzatilmagan xato bor. Ularni takrorlash tavsiya etiladi."*

### 4.2. 2-Ekran: O‘RGANISH (Nazariya, Biletlar va Mavzular)
* **Segmentli tanlov:** `[Biletlar (67)]` | `[Mavzular (41)]` | `[Shpargalka]`.
* **Biletlar ro‘yxati (Visual Roadmap):**
  * Har bir bilet aniq rangli holatda:
    * Yashil: Muvaffaqiyatli topshirilgan (18–20 ball, 90%+).
    * Sariq: Jarayonda yoki qayta ishlash kerak (10–17 ball).
    * Neytral: Hali boshlanmagan.
  * Qidiruv va filtrlar: "Barchasi", "O‘rganilmagan", "Topshirilgan".
* **Mavzular ro‘yxati (Topic Mastery):**
  * 41 ta mavzu bo‘yicha o‘zlashtirish foizi va faol xatolar soni.
* **Shpargalka:**
  * Yo‘l belgilari (Ogohlantiruvchi, Imtiyoz, Taquvchi, Buyuruvchi va h.k.) va YHQ qonun moddalari rasmlari bilan.

### 4.3. 3-Ekran: AMALIYOT & SINOV (Imtihon va Xatolar)
* **1-blok: Davlat Imtihoni Simulyatori (Davlat standarti):**
  * 20 ta tasodifiy savol, 25 daqiqa vaqt, ko‘pi bilan 2 ta xatoga ruxsat.
  * Real imtihon muhiti (javoblar darhol ochilmaydi, faqat yakunda to‘liq tahlil).
* **2-blok: Xatolar Laboratoriyasi (Active Mistake Lab):**
  * Foydalanuvchi xato qilgan savollarni o‘rganish, sababini tushunish va SM-2 oraliq takrorlash bilan mustahkamlash.
* **3-blok: Moslashuvchan Mashq (Adaptive Drill):**
  * Tizim avtomatik ravishda o‘quvchining zaif mavzulari va ko‘rilmagan savollaridan moslashtirilgan test tuzib beradi.
* **4-blok: Maxsus Konstruktor:**
  * Savollar sonini (5 dan 100 gacha) va kerakli mavzuni mustaqil tanlash.

### 4.4. 4-Ekran: KABINET (Profil, Statistika va Amaliyot)
* **O‘quvchi pasporti:**
  * Jami yechilgan savollar, umumiy aniqlik, eng zaif 3 ta mavzu.
* **RULLY PRO:**
  * Telegram Stars (XTR) yoki Humo kartasi orqali obunani faollashtirish.
* **Saqlangan savollar:**
  * Foydalanuvchi belgilab qo‘ygan savollar ro‘yxati.
* **Amaliy Haydash Qo‘llanmasi:**
  * 10 ta o‘quv moduli (Estakada, Parallel to‘xtash, Burilishlar va h.k.) va YIM Jarima ballari hisoblagichi.

---

## 5. FEATURE PRIORITIZATION (MOSCOW MATRITSA)

| Prioritet | Funksiyalar | Sabab |
| :--- | :--- | :--- |
| **Must Have (P0)** | 1. Yangi 4-tabli toza navigatsiya.<br>2. Bosh sahifadagi yagona fokusli darslik kartasi.<br>3. 67 ta biletning vizual yo‘l xaritasi.<br>4. Qayta ishlangan Xatolar Laboratoriyasi (SM-2 oraliq mustahkamlash).<br>5. Rasmiy Davlat Imtihoni simulyatori.<br>6. Telegram Stars va MTProto to‘lovlarining 100% ishonchliligi. | Mahsulotning yuragi va foydalanuvchining imtihondan o‘tishi uchun eng zarur qismlar. |
| **Should Have (P1)** | 1. Shaffof Tayyorgarlik Indeksi (spidometr o‘rniga).<br>2. Mavzular bo‘yicha bilim darajasi xaritasi.<br>3. Savol ostidagi jonli AI Ustoz tugmasi.<br>4. Saqlangan savollar (Bookmarks). | O‘rganish samaradorligini va konversiyani 2 barobar oshiruvchi funksiyalar. |
| **Could Have (P2)** | 1. Maxsus test konstruktori (10–100 savol).<br>2. YIM Jarima ballari kalkulyatori (Profil ichida).<br>3. 10 ta amaliy haydash moduli. | Foydali qo‘shimcha imkoniyatlar. |
| **Won't Have (P3)** | 1. 5-tabli chalg‘ituvchi navigatsiya.<br>2. Bosh sahifadagi ulkan spidometr va 4 xil takroriy tugmalar.<br>3. Alohida bo‘sh AI chat oynasi.<br>4. Soxta va asossiz gamifikatsiya. | Foydalanuvchini chalg‘ituvchi va qiymati past elementlar butunlay olib tashlanadi. |

---

## 6. PHASE 1 XULOSASI VA KEYINGI QADAM

Strategik reja va arxitektura to‘liq shakllantirildi.  
Keyingi qadam: **PHASE 2 — ARCHITECTURE & ENGINEERING DESIGN** (Ma'lumotlar bazasi sxemasini optimallashtirish, yangi API shartnomalari, event tracking va xavfsiz migratsiya strategiyasini ishlab chiqish).
