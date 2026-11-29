/**
 * RULLY 2.0 Profile, Milestones, Topic Analytics, Theme/Lang, Billing & Reference Modals
 */
(function () {
  'use strict';

  const R = (window.RULLY = window.RULLY || {});
  let invoicePollTimer = null;
  let invoiceTickTimer = null;

  R.stopInvoicePolling = function () {
    if (invoicePollTimer) { clearInterval(invoicePollTimer); invoicePollTimer = null; }
    if (invoiceTickTimer) { clearInterval(invoiceTickTimer); invoiceTickTimer = null; }
  };

  function copyWithToast(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(function () {});
    }
    R.haptic('light');
    R.showToast(text);
  }

  R.openPaywallModal = async function () {
    const body = document.getElementById('paywall-modal-body');
    if (!body) return;
    body.innerHTML = '<div class="skeleton-block" style="height:120px;"></div>';
    R.openModal('paywall-modal');

    let plans = [
      { id: 'pro_14', name: R.t('sub_plan_14_title'), duration_days: 14, price_formatted: R.t('sub_plan_14_price'), stars_price: 78, daily: R.t('sub_plan_14_daily') },
      { id: 'pro_30', name: R.t('sub_plan_30_title'), duration_days: 30, price_formatted: R.t('sub_plan_30_price'), stars_price: 139, daily: R.t('sub_plan_30_daily'), popular: true }
    ];
    try {
      const res = await R.api('/api/subscription/plans');
      if (Array.isArray(res.plans) && res.plans.length) {
        plans = res.plans.map(function (p) {
          const stars = Number(p.stars_price || Math.max(1, Math.round(Number(p.price_uzs || p.base_price_uzs || 0) / 180)));
          return Object.assign({}, p, { stars_price: stars, popular: String(p.id).includes('30') });
        });
      }
    } catch (e) {}

    body.innerHTML =
      '<p style="font-size:13px;color:var(--text-secondary);">' + R.escHtml(R.t('sub_paywall_subtitle')) + '</p>' +
      '<div class="list-stack">' +
      '  <div class="surface-card" style="padding:12px 14px;display:flex;flex-direction:column;gap:6px;font-size:12.5px;">' +
      '    <div>' + R.icon('checkCircle', 'xs') + ' ' + R.escHtml(R.t('sub_feature_exam')) + '</div>' +
      '    <div>' + R.icon('checkCircle', 'xs') + ' ' + R.escHtml(R.t('sub_feature_ai')) + '</div>' +
      '    <div>' + R.icon('checkCircle', 'xs') + ' ' + R.escHtml(R.t('sub_feature_mistakes')) + '</div>' +
      '    <div>' + R.icon('checkCircle', 'xs') + ' ' + R.escHtml(R.t('sub_feature_cheatsheet')) + '</div>' +
      '  </div>' +
      plans.map(function (pl) {
        const uzsLabel = pl.price_formatted || (pl.base_price_uzs + ' so‘m');
        const starsVal = Number(pl.stars_price || 78);
        const starsBtnLabel = R.t('sub_btn_stars').replace('{stars}', String(starsVal));
        const cardBtnLabel = R.t('sub_btn_card').replace('{price}', uzsLabel);
        return '<div class="surface-card" style="' + (pl.popular ? 'border-color:var(--color-primary);' : '') + '">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">' +
          '  <div style="min-width:0;"><strong>' + R.escHtml(pl.name) + '</strong>' + (pl.popular ? ' <span class="badge-pill badge-primary">' + R.escHtml(R.t('sub_popular_badge')) + '</span>' : '') + '</div>' +
          '  <div style="text-align:right;flex-shrink:0;white-space:nowrap;">' +
          '    <strong class="font-mono" style="color:var(--color-amber);display:block;font-size:13px;">⭐ ' + starsVal + ' XTR</strong>' +
          '    <span class="font-mono" style="color:var(--text-muted);font-size:11.5px;">' + R.escHtml(uzsLabel) + '</span>' +
          '  </div>' +
          '</div>' +
          '<div style="display:flex;flex-direction:column;gap:6px;">' +
          '  <button type="button" class="btn ' + (pl.popular ? 'btn-primary' : 'btn-secondary') + ' btn-block btn-sm" data-buy-stars="' + R.escHtml(pl.id) + '">⭐ ' + R.escHtml(starsBtnLabel) + '</button>' +
          '  <button type="button" class="btn btn-secondary btn-block btn-sm" data-buy-plan="' + R.escHtml(pl.id) + '">💳 ' + R.escHtml(cardBtnLabel) + '</button>' +
          '</div>' +
          '<div style="font-size:11px;color:var(--text-muted);margin-top:6px;text-align:center;">⚡ ' + R.escHtml(R.t('sub_stars_instant_badge')) + '</div>' +
          '</div>';
      }).join('') +
      '</div>';

    body.querySelectorAll('[data-buy-stars]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        R.payWithTelegramStars(btn.dataset.buyStars);
      });
    });

    body.querySelectorAll('[data-buy-plan]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        R.createPaymentOrder(btn.dataset.buyPlan);
      });
    });
  };

  async function waitUntilStarsPaid(orderId, maxAttempts) {
    const attempts = maxAttempts || 12;
    for (let i = 0; i < attempts; i++) {
      try {
        const st = await R.api('/api/payment/stars/' + encodeURIComponent(orderId) + '/status');
        if (st && st.is_paid) {
          R.closeModal('paywall-modal');
          R.haptic('success');
          R.showToast(R.t('sub_success_msg'), 4000);
          await R.refreshProfileSnapshot();
          return true;
        }
        if (st && (st.is_expired || st.status === 'FAILED')) return false;
      } catch (e) {}
      await new Promise(function (resolve) { setTimeout(resolve, 900); });
    }
    return false;
  }

  R.payWithTelegramStars = async function (planId) {
    try {
      const res = await R.api('/api/payment/stars/invoice', {
        method: 'POST',
        body: { plan_id: planId }
      });
      if (!res || !res.invoice_url) throw new Error(R.t('sub_stars_failed'));
      const invoiceUrl = R.safeUrl ? R.safeUrl(res.invoice_url) : res.invoice_url;
      if (!invoiceUrl) throw new Error(R.t('sub_stars_failed'));

      const tg = window.Telegram && window.Telegram.WebApp;
      const canNativeInvoice = Boolean(
        tg &&
        typeof tg.openInvoice === 'function' &&
        (typeof tg.isVersionAtLeast !== 'function' || tg.isVersionAtLeast('6.1'))
      );
      if (canNativeInvoice) {
        tg.openInvoice(invoiceUrl, async function (status) {
          if (status === 'paid') {
            const ok = await waitUntilStarsPaid(res.order_id, 15);
            if (!ok) {
              R.closeModal('paywall-modal');
              R.haptic('success');
              R.showToast(R.t('sub_success_msg'), 4000);
              await R.refreshProfileSnapshot();
            }
          } else if (status === 'cancelled') {
            R.showToast(R.t('sub_stars_cancelled'));
          } else if (status === 'failed') {
            R.showToast(R.t('sub_stars_failed'));
          } else if (status === 'pending') {
            R.showToast(R.t('sub_stars_pending'));
            waitUntilStarsPaid(res.order_id, 20);
          }
        });
      } else {
        window.open(invoiceUrl, '_blank', 'noopener,noreferrer');
        R.showToast(R.t('sub_stars_pending'), 4000);
        waitUntilStarsPaid(res.order_id, 25);
      }
    } catch (err) {
      R.showToast(err.detail || err.message || R.t('sub_stars_failed'));
    }
  };

  R.createPaymentOrder = async function (planId) {
    try {
      const res = await R.api('/api/payment/orders/create', { method: 'POST', body: { plan_id: planId } });
      const ord = res.order;
      if (!ord) throw new Error('Order failed');
      R.closeModal('paywall-modal');

      const elPlan = document.getElementById('inv-plan-name');
      const elHolder = document.getElementById('inv-cardholder-name');
      const elCard = document.getElementById('inv-card-number');
      const elAmount = document.getElementById('inv-total-amount');
      const elRef = document.getElementById('inv-order-ref');
      const elTimer = document.getElementById('invoice-countdown-timer');

      if (elPlan) elPlan.textContent = ord.plan_name || planId;
      if (elHolder) elHolder.textContent = ord.cardholder_name || 'KARTA EGASI';
      const rawCard = ord.card_number_raw || ord.card_number_masked || '•••• •••• •••• ••••';
      if (elCard) elCard.textContent = rawCard;
      const amtFmt = String(ord.final_amount_uzs || 0).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
      if (elAmount) elAmount.textContent = amtFmt;
      if (elRef) elRef.textContent = ord.order_id;

      let rem = Number(ord.remaining_seconds || 900);
      if (elTimer) elTimer.textContent = R.fmtClock(rem);

      R.stopInvoicePolling();
      invoiceTickTimer = setInterval(function () {
        rem = Math.max(0, rem - 1);
        if (elTimer) elTimer.textContent = R.fmtClock(rem);
        if (rem <= 0) R.stopInvoicePolling();
      }, 1000);

      invoicePollTimer = setInterval(async function () {
        try {
          const st = await R.api('/api/payment/orders/' + encodeURIComponent(ord.order_id) + '/status');
          if (st.is_paid) {
            R.stopInvoicePolling();
            R.closeModal('invoice-modal');
            R.haptic('success');
            R.showToast(R.t('sub_success_msg'), 4000);
            await R.refreshProfileSnapshot();
          } else if (st.is_expired) {
            R.stopInvoicePolling();
            R.closeModal('invoice-modal');
          }
        } catch (e) {}
      }, 4500);

      document.getElementById('btn-copy-card')?.addEventListener('click', function () {
        copyWithToast(rawCard.replace(/\s+/g, ''));
      });
      document.getElementById('btn-copy-amount')?.addEventListener('click', function () {
        copyWithToast(String(ord.final_amount_uzs || 0));
      });

      R.openModal('invoice-modal');
    } catch (err) {
      R.showToast(err.detail || err.message || R.t('ai_generic_error'));
    }
  };

  R.openCheatsheetModal = function () {
    // Shpargalka now renders inline inside Nazariya (#tests/cheatsheet), using R.safeRichHtml
    R.state.prepareSubtab = 'cheatsheet';
    if (window.history && window.history.replaceState) {
      window.history.replaceState(null, '', '#tests/cheatsheet');
    }
    R.navigateTo('tests');
  };

  R.openInfoModal = function (mode) {
    const titleEl = document.getElementById('info-modal-title');
    const bodyEl = document.getElementById('info-modal-body');
    if (!bodyEl) return;

    if (mode === 'changelog') {
      if (titleEl) titleEl.textContent = R.t('changelog_modal_title');
      bodyEl.innerHTML =
        '<div class="surface-card">' +
        '  <span class="badge-pill badge-emerald">RULLY 3.0</span>' +
        '  <ul style="padding-left:18px;margin-top:8px;font-size:13px;line-height:1.6;">' +
        '    <li>RULLY 3.0: Yagona fokusli kunlik ta’lim va shaffof tayyorgarlik indeksi</li>' +
        '    <li>Active Mistake Lab: SM-2 oraliq takrorlashga asoslangan intellektual xatolar laboratoriyasi</li>' +
        '    <li>67 ta rasmiy biletlar (#01–#67) barcha 1 327 ta savol bo‘yicha vizual yo‘l xaritasi</li>' +
        '    <li>41 ta YHQ toifasi bo‘yicha bilim darajasi va zaif mavzular tahlili</li>' +
        '    <li>Savol ichidagi kontekstli AI Ustoz (Gemini 2.5 Flash) va jonli repetitor</li>' +
        '    <li>Rasmiy Davlat Imtihoni 25 daqiqalik simulyatori (2 ta xato limiti bilan)</li>' +
        '  </ul>' +
        '</div>';
    } else {
      if (titleEl) titleEl.textContent = R.t('rules_modal_title');
      const lang = R.state.lang || 'uz_latn';
      let rulesHtml = '';

      if (lang === 'ru') {
        rulesHtml =
          '<div style="display:flex;flex-direction:column;gap:10px;font-size:12.5px;line-height:1.6;color:var(--text-secondary);">' +
          '  <div class="surface-card" style="padding:13px 15px;">' +
          '    <div style="font-weight:700;color:var(--text-primary);font-size:13.5px;margin-bottom:6px;display:flex;align-items:center;gap:6px;">' +
          '      <span class="badge-pill badge-primary" style="font-size:10px;padding:2px 6px;">1</span> <span>Назначение и правовой статус</span>' +
          '    </div>' +
          '    <p style="margin:0 0 6px;">RULLY 3.0 — независимая интерактивная образовательная платформа для эффективной подготовки кандидатов в водители к теоретическому экзамену на получение водительского удостоверения в Республике Узбекистан.</p>' +
          '    <p style="margin:0 0 6px;">Все материалы и тесты составлены на основе действующих Правил дорожного движения (ПКМ РУз №172 от 12.04.2022 г.) и квалификационных стандартов СБДД МВД РУз (ПКМ №408).</p>' +
          '    <p style="margin:0;font-size:11.5px;color:var(--text-muted);"><strong style="color:var(--text-secondary);">Отказ от ответственности:</strong> RULLY является самостоятельным технологическим образовательным сервисом, не представляет государственные органы и не уполномочен выдавать водительские права. Официальный прием экзаменов осуществляется исключительно государственными центрами СБДД.</p>' +
          '  </div>' +
          '  <div class="surface-card" style="padding:13px 15px;">' +
          '    <div style="font-weight:700;color:var(--text-primary);font-size:13.5px;margin-bottom:6px;display:flex;align-items:center;gap:6px;">' +
          '      <span class="badge-pill badge-primary" style="font-size:10px;padding:2px 6px;">2</span> <span>Учетная запись и безопасность</span>' +
          '    </div>' +
          '    <p style="margin:0 0 6px;">Авторизация на платформе осуществляется через персональный профиль Telegram (Telegram WebApp ID). Личный прогресс, история тестов, статистика ошибок и PRO-подписка жестко привязаны к вашему Telegram ID.</p>' +
          '    <p style="margin:0;">Пользователь несет единоличную ответственность за безопасность своего устройства и Telegram-сессии. Передача доступа или совместное использование аккаунта не допускается.</p>' +
          '  </div>' +
          '  <div class="surface-card" style="padding:13px 15px;">' +
          '    <div style="font-weight:700;color:var(--text-primary);font-size:13.5px;margin-bottom:6px;display:flex;align-items:center;gap:6px;">' +
          '      <span class="badge-pill badge-primary" style="font-size:10px;padding:2px 6px;">3</span> <span>Условия доступа и PRO-подписка</span>' +
          '    </div>' +
          '    <p style="margin:0 0 6px;"><strong>Бесплатный режим (Freemium):</strong> Каждому учащемуся доступно 2 бесплатные полные симуляции экзамена и ознакомительный пул билетов для тестирования платформы.</p>' +
          '    <p style="margin:0 0 6px;"><strong>PRO-подписка:</strong> Предоставляет полный неограниченный доступ ко всем 67 билетам (1 327 вопросов), неограниченным экзаменам, персональному AI-репетитору, Конструктору тестов (до 100 вопросов), аналитике слабых категорий и интерактивной Шпаргалке.</p>' +
          '    <p style="margin:0;color:var(--text-muted);font-size:11.5px;">Автоматические регулярные списания (автоплатежи) отсутствуют: продление подписки всегда осуществляется исключительно по инициативе пользователя.</p>' +
          '  </div>' +
          '  <div class="surface-card" style="padding:13px 15px;">' +
          '    <div style="font-weight:700;color:var(--text-primary);font-size:13.5px;margin-bottom:6px;display:flex;align-items:center;gap:6px;">' +
          '      <span class="badge-pill badge-primary" style="font-size:10px;padding:2px 6px;">4</span> <span>Оплата, активация и возврат</span>' +
          '    </div>' +
          '    <p style="margin:0 0 6px;">Платежи осуществляются через национальные банковские карты (Humo с автоматической сверкой за 1–3 секунды) или Telegram Stars.</p>' +
          '    <p style="margin:0 0 6px;">Подписка активируется мгновенно после подтверждения транзакции. В случае межбанковской задержки пользователь может отправить чек в службу заботы (<a href="https://t.me/rully_uz_bot" target="_blank" rel="noopener" style="color:var(--brand-primary);text-decoration:underline;">@rully_uz_bot</a>) для ручной верификации.</p>' +
          '    <p style="margin:0;font-size:11.5px;color:var(--text-muted);">Возврат средств за фактически активированные цифровые образовательные услуги не предусмотрен.</p>' +
          '  </div>' +
          '  <div class="surface-card" style="padding:13px 15px;">' +
          '    <div style="font-weight:700;color:var(--text-primary);font-size:13.5px;margin-bottom:6px;display:flex;align-items:center;gap:6px;">' +
          '      <span class="badge-pill badge-primary" style="font-size:10px;padding:2px 6px;">5</span> <span>Правила добросовестного использования</span>' +
          '    </div>' +
          '    <p style="margin:0 0 6px;">Все материалы, интерактивные схемы, комментарии AI и программный код являются интеллектуальной собственностью платформы RULLY. Доступ предоставляется исключительно для личного некоммерческого обучения.</p>' +
          '    <p style="margin:0;">Парсинг, автоматизированное скачивание вопросов с помощью ботов или скриптов, а также попытки взлома строго запрещены. Нарушители блокируются без права на возврат средств.</p>' +
          '  </div>' +
          '  <div class="surface-card" style="padding:13px 15px;">' +
          '    <div style="font-weight:700;color:var(--text-primary);font-size:13.5px;margin-bottom:6px;display:flex;align-items:center;gap:6px;">' +
          '      <span class="badge-pill badge-primary" style="font-size:10px;padding:2px 6px;">6</span> <span>Служба заботы и поддержка</span>' +
          '    </div>' +
          '    <p style="margin:0;">По всем техническим вопросам, предложениям или проблемам с оплатой обращайтесь в наш официальный Telegram-бот: <a href="https://t.me/rully_uz_bot" target="_blank" rel="noopener" style="color:var(--brand-primary);font-weight:600;text-decoration:underline;">@rully_uz_bot</a>.</p>' +
          '  </div>' +
          '</div>';
      } else if (lang === 'uz_cyrl') {
        rulesHtml =
          '<div style="display:flex;flex-direction:column;gap:10px;font-size:12.5px;line-height:1.6;color:var(--text-secondary);">' +
          '  <div class="surface-card" style="padding:13px 15px;">' +
          '    <div style="font-weight:700;color:var(--text-primary);font-size:13.5px;margin-bottom:6px;display:flex;align-items:center;gap:6px;">' +
          '      <span class="badge-pill badge-primary" style="font-size:10px;padding:2px 6px;">1</span> <span>Платформанинг мақсади ва ҳуқуқий мақоми</span>' +
          '    </div>' +
          '    <p style="margin:0 0 6px;">RULLY 3.0 — Ўзбекистон Республикасида ҳайдовчилик гувоҳномасини олишга тайёрланаётган номзодлар учун мўлжалланган мустақил интерактив таълим платформасидир.</p>' +
          '    <p style="margin:0 0 6px;">Ўқув материаллари, тест саволлари ва изоҳлар Ўзбекистон Республикаси Вазирлар Маҳкамасининг 2022 йил 12 апрелдаги 172-сон қарори билан тасдиқланган Йўл Ҳаракати Қоидалари (ЙҲҚ) ҳамда ДЙҲХХ ВМҚ №408 малака имтиҳон стандартлари асосида тизимлаштирилган.</p>' +
          '    <p style="margin:0;font-size:11.5px;color:var(--text-muted);"><strong style="color:var(--text-secondary);">Масъулият чегараси:</strong> RULLY мустақил технологик таълим маҳсулоти бўлиб, Ўзбекистон Республикаси ИИВ ДЙҲХХ ёки бошқа давлат органлари билан маъмурий алоқага эга эмас ҳамда гувоҳнома бериш ваколатига эга эмас. Расмий имтиҳонлар фақат ваколатли давлат имтиҳон марказларида ўтказилади.</p>' +
          '  </div>' +
          '  <div class="surface-card" style="padding:13px 15px;">' +
          '    <div style="font-weight:700;color:var(--text-primary);font-size:13.5px;margin-bottom:6px;display:flex;align-items:center;gap:6px;">' +
          '      <span class="badge-pill badge-primary" style="font-size:10px;padding:2px 6px;">2</span> <span>Фойдаланувчи ҳисоби ва хавфсизлик</span>' +
          '    </div>' +
          '    <p style="margin:0 0 6px;">Платформага кириш фойдаланувчининг шахсий Telegram аккаунти (Telegram WebApp ID) орқали амалга оширилади. Шахсий прогресс, хатолар таҳлили ва PRO обуна фақат шу Telegram ID га бириктирилади.</p>' +
          '    <p style="margin:0;">Фойдаланувчи ўз қурилмаси ва Telegram сессияси хавфсизлиги учун шахсан жавобгардир. Ҳисобни бошқа шахсларга бериш ёки бўлишиш тавсия этилмайди.</p>' +
          '  </div>' +
          '  <div class="surface-card" style="padding:13px 15px;">' +
          '    <div style="font-weight:700;color:var(--text-primary);font-size:13.5px;margin-bottom:6px;display:flex;align-items:center;gap:6px;">' +
          '      <span class="badge-pill badge-primary" style="font-size:10px;padding:2px 6px;">3</span> <span>Хизмат турлари ва PRO обуна шартлари</span>' +
          '    </div>' +
          '    <p style="margin:0 0 6px;"><strong>Бепул режим (Freemium):</strong> Ҳар бир ўқувчига платформа билан танишиш учун 2 та тўлиқ бепул имтиҳон симуляцияси ва чекланган билетлар пули тақдим этилади.</p>' +
          '    <p style="margin:0 0 6px;"><strong>PRO обуна имтиёзлари:</strong> Барча 67 та билет (1 327 та савол), чексиз ДЙҲХХ имтиҳони, шахсий AI Устоз, 100 тагача саволли Тест Конструктори, Шпаргалка ва Заиф мавзулар таҳлилига тўлиқ чекланмаган кириш очилади.</p>' +
          '    <p style="margin:0;color:var(--text-muted);font-size:11.5px;">Автоматик яширин тўловлар (авто-списание) мавжуд эмас: обунани узайтириш фақат фойдаланувчининг шахсий қарори билан қўлда амалга оширилади.</p>' +
          '  </div>' +
          '  <div class="surface-card" style="padding:13px 15px;">' +
          '    <div style="font-weight:700;color:var(--text-primary);font-size:13.5px;margin-bottom:6px;display:flex;align-items:center;gap:6px;">' +
          '      <span class="badge-pill badge-primary" style="font-size:10px;padding:2px 6px;">4</span> <span>Тўловлар, фаоллашув ва қайтариш қоидалари</span>' +
          '    </div>' +
          '    <p style="margin:0 0 6px;">Тўловлар миллий банк карталари (Humo карта ўтказмаси орқали 1–3 сонияда автоматик солиштирув) ва Telegram Stars орқали хавфсиз қабул қилинади.</p>' +
          '    <p style="margin:0 0 6px;">Тўлов тасдиқланиши биланоқ PRO обуна зудлик билан ёқилади. Банк тармоғидаги узилишлар сабабли кечикиш кузатилса, фойдаланувчи тўлов чекини қўллаб-қувватлаш ботига (<a href="https://t.me/rully_uz_bot" target="_blank" rel="noopener" style="color:var(--brand-primary);text-decoration:underline;">@rully_uz_bot</a>) юбориши мумкин.</p>' +
          '    <p style="margin:0;font-size:11.5px;color:var(--text-muted);">Фаоллаштирилган ва фойдаланилган рақамли таълим хизматлари учун маблағ қайтарилмайди.</p>' +
          '  </div>' +
          '  <div class="surface-card" style="padding:13px 15px;">' +
          '    <div style="font-weight:700;color:var(--text-primary);font-size:13.5px;margin-bottom:6px;display:flex;align-items:center;gap:6px;">' +
          '      <span class="badge-pill badge-primary" style="font-size:10px;padding:2px 6px;">5</span> <span>Ҳалол фойдаланиш ва интеллектуал мулк</span>' +
          '    </div>' +
          '    <p style="margin:0 0 6px;">Интерфейс дизайни, дастурий код, AI Устоз шарҳлари ва махсус тайёрланган материаллар RULLY платформасининг интеллектуал мулки ҳисобланади. Хизмат фақат шахсий, нотижорий таълим мақсадида тақдим этилади.</p>' +
          '    <p style="margin:0;">Тизим маълумотларини ботлар, скриптлар ёки парсерлар ёрдамида автоматик кўчириб олиш, хакерлик ҳужумлари ёки серверларга ортиқча юклама келтириб чиқариш қатъиян ман этилади. Қоидабузарлар тўлов қайтарилмасдан блокланади.</p>' +
          '  </div>' +
          '  <div class="surface-card" style="padding:13px 15px;">' +
          '    <div style="font-weight:700;color:var(--text-primary);font-size:13.5px;margin-bottom:6px;display:flex;align-items:center;gap:6px;">' +
          '      <span class="badge-pill badge-primary" style="font-size:10px;padding:2px 6px;">6</span> <span>Қўллаб-қувватлаш ва алоқа</span>' +
          '    </div>' +
          '    <p style="margin:0;">Барча техник саволлар, тўлов бўйича мурожаатлар ёки таклифлар учун расмий Telegram ботимизга мурожаат қилинг: <a href="https://t.me/rully_uz_bot" target="_blank" rel="noopener" style="color:var(--brand-primary);font-weight:600;text-decoration:underline;">@rully_uz_bot</a>.</p>' +
          '  </div>' +
          '</div>';
      } else {
        // uz_latn (default)
        rulesHtml =
          '<div style="display:flex;flex-direction:column;gap:10px;font-size:12.5px;line-height:1.6;color:var(--text-secondary);">' +
          '  <div class="surface-card" style="padding:13px 15px;">' +
          '    <div style="font-weight:700;color:var(--text-primary);font-size:13.5px;margin-bottom:6px;display:flex;align-items:center;gap:6px;">' +
          '      <span class="badge-pill badge-primary" style="font-size:10px;padding:2px 6px;">1</span> <span>Platformaning maqsadi va huquqiy maqomi</span>' +
          '    </div>' +
          '    <p style="margin:0 0 6px;">RULLY 3.0 — O‘zbekiston Respublikasida haydovchilik guvohnomasini olishga tayyorlanayotgan nomzodlar uchun mo‘ljallangan mustaqil interaktiv ta’lim platformasidir.</p>' +
          '    <p style="margin:0 0 6px;">Barcha o‘quv materiallari, test savollari va tushuntirishlar O‘zbekiston Respublikasi Vazirlar Mahkamasining 2022-yil 12-apreldagi 172-son qarori bilan tasdiqlangan Yo‘l Harakati Qoidalari (YHQ) hamda DYHXX VMQ №408 imtihon standartlari asosida tizimlashtirilgan.</p>' +
          '    <p style="margin:0;font-size:11.5px;color:var(--text-muted);"><strong style="color:var(--text-secondary);">Mas’uliyat chegarasi:</strong> RULLY mustaqil texnologik ta’limiy xizmat hisoblanadi, O‘zbekiston Respublikasi IIV DYHXX yoki boshqa davlat organlari bilan bevosita ma’muriy aloqaga ega emas va davlat nomidan guvohnoma berish vakolatiga ega emas. Rasmiy imtihonlar faqat vakolatli davlat imtihon markazlarida o‘tkaziladi.</p>' +
          '  </div>' +
          '  <div class="surface-card" style="padding:13px 15px;">' +
          '    <div style="font-weight:700;color:var(--text-primary);font-size:13.5px;margin-bottom:6px;display:flex;align-items:center;gap:6px;">' +
          '      <span class="badge-pill badge-primary" style="font-size:10px;padding:2px 6px;">2</span> <span>Foydalanuvchi hisobi va xavfsizlik</span>' +
          '    </div>' +
          '    <p style="margin:0 0 6px;">Platformada avtorizatsiya foydalanuvchining shaxsiy Telegram hisobi (Telegram WebApp ID) orqali amalga oshiriladi. Shaxsiy o‘rganish statistikasi, xatolar banki va PRO obuna faqat shu Telegram akkauntiga biriktiriladi.</p>' +
          '    <p style="margin:0;">Foydalanuvchi o‘z qurilmasi va Telegram sessiyasi xavfsizligi uchun shaxsan javobgardir. Hisob ma’lumotlarini uchinchi shaxslarga berish yoki akkauntdan birgalikda foydalanish tavsiya etilmaydi.</p>' +
          '  </div>' +
          '  <div class="surface-card" style="padding:13px 15px;">' +
          '    <div style="font-weight:700;color:var(--text-primary);font-size:13.5px;margin-bottom:6px;display:flex;align-items:center;gap:6px;">' +
          '      <span class="badge-pill badge-primary" style="font-size:10px;padding:2px 6px;">3</span> <span>Xizmat turlari va PRO obuna shartlari</span>' +
          '    </div>' +
          '    <p style="margin:0 0 6px;"><strong>Bepul rejim (Freemium):</strong> Yangi o‘quvchilarga platforma imkoniyatlari bilan tanishish uchun 2 ta bepul to‘liq imtihon simulyatsiyasi hamda cheklangan biletlar bazasi beriladi.</p>' +
          '    <p style="margin:0 0 6px;"><strong>PRO obuna imtiyozlari:</strong> Barcha 67 ta rasmiy bilet (1 327 ta savol), cheksiz DYHXX imtihonlari, AI Ustoz bilan har bir xatoni tahlil qilish, 100 tagacha savolli Test Konstruktori, Shpargalka va Zaif mavzular tahliliga to‘liq cheklovsiz kirish imkonini beradi.</p>' +
          '    <p style="margin:0;color:var(--text-muted);font-size:11.5px;">Avtomatik to‘lov yechib olish (avto-spisanie) mavjud emas: obunani uzaytirish faqat foydalanuvchining o‘z xohishi bilan qo‘lda amalga oshiriladi.</p>' +
          '  </div>' +
          '  <div class="surface-card" style="padding:13px 15px;">' +
          '    <div style="font-weight:700;color:var(--text-primary);font-size:13.5px;margin-bottom:6px;display:flex;align-items:center;gap:6px;">' +
          '      <span class="badge-pill badge-primary" style="font-size:10px;padding:2px 6px;">4</span> <span>To‘lovlar, faollashuv va qaytarish qoidalari</span>' +
          '    </div>' +
          '    <p style="margin:0 0 6px;">To‘lovlar milliy kartalar (Humo karta o‘tkazmasi orqali 1–3 soniyalik avtomatik identifikatsiya) hamda Telegram Stars orqali xavfsiz qabul qilinadi.</p>' +
          '    <p style="margin:0 0 6px;">To‘lov tasdiqlangach PRO obuna zudlik bilan avtomatik yoqiladi. Tarmoqdagi uzilishlar sababli kechikish bo‘lsa, foydalanuvchi to‘lov chekini qo‘llab-quvvatlash botiga (<a href="https://t.me/rully_uz_bot" target="_blank" rel="noopener" style="color:var(--brand-primary);text-decoration:underline;">@rully_uz_bot</a>) yuborishi mumkin.</p>' +
          '    <p style="margin:0;font-size:11.5px;color:var(--text-muted);">Faollashtirilgan va foydalanilgan raqamli ta’lim xizmatlari uchun mablag‘ qaytarilmaydi.</p>' +
          '  </div>' +
          '  <div class="surface-card" style="padding:13px 15px;">' +
          '    <div style="font-weight:700;color:var(--text-primary);font-size:13.5px;margin-bottom:6px;display:flex;align-items:center;gap:6px;">' +
          '      <span class="badge-pill badge-primary" style="font-size:10px;padding:2px 6px;">5</span> <span>Halol foydalanish va intellektual mulk</span>' +
          '    </div>' +
          '    <p style="margin:0 0 6px;">Ilova dizayni, dasturiy kodi, savollar tahlili, AI Ustoz tushuntirishlari va materiallar RULLY platformasining intellektual mulki hisoblanadi. Xizmat faqat shaxsiy ta’lim olish maqsadida taqdim etiladi.</p>' +
          '    <p style="margin:0;">Tizim ma’lumotlarini botlar yoki skriptlar orqali ko‘chirib olish (parsing), platformaga hujumlar uyushtirish yoki serverga asossiz yuklama berish qat’iyan man etiladi. Qoidabuzarlar to‘lov qaytarilmasdan bloklanadi.</p>' +
          '  </div>' +
          '  <div class="surface-card" style="padding:13px 15px;">' +
          '    <div style="font-weight:700;color:var(--text-primary);font-size:13.5px;margin-bottom:6px;display:flex;align-items:center;gap:6px;">' +
          '      <span class="badge-pill badge-primary" style="font-size:10px;padding:2px 6px;">6</span> <span>Bog‘lanish va qo‘llab-quvvatlash</span>' +
          '    </div>' +
          '    <p style="margin:0;">Barcha texnik savollar, takliflar yoki to‘lovlar bo‘yicha rasmiy botimizga murojaat qiling: <a href="https://t.me/rully_uz_bot" target="_blank" rel="noopener" style="color:var(--brand-primary);font-weight:600;text-decoration:underline;">@rully_uz_bot</a>.</p>' +
          '  </div>' +
          '</div>';
      }

      bodyEl.innerHTML = rulesHtml;
    }
    R.openModal('info-modal');
  };

  R.renderProfile = function () {
    const root = document.getElementById('view-profile');
    if (!root) return;

    if (R.state.isGuest) {
      root.innerHTML =
        '<section class="surface-card" style="margin-bottom:14px;">' +
        '  <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">' +
        '    <div><strong>' + R.escHtml(R.t('guest_hero_badge')) + '</strong><p style="font-size:12.5px;color:var(--text-secondary);margin-top:3px;">' + R.escHtml(R.t('web_gate_desc')) + '</p></div>' +
        '    <a href="https://t.me/rully_uz_bot" target="_blank" rel="noopener" class="btn btn-primary btn-sm">' + R.icon('telegram', 'xs') + '<span>' + R.escHtml(R.t('guest_sync_tg')) + '</span></a>' +
        '  </div>' +
        '</section>' +
        '<section class="surface-card" style="margin-bottom:14px;display:flex;flex-direction:column;gap:14px;">' +
        '  <div>' +
        '    <div style="font-size:13px;font-weight:700;margin-bottom:6px;">' + R.escHtml(R.t('theme_title')) + '</div>' +
        '    <div class="seg-pills" style="grid-template-columns:repeat(3,1fr);">' +
        '      <button type="button" class="seg-pill ' + (R.theme.pref === 'auto' ? 'active' : '') + '" data-theme-opt="auto">' + R.escHtml(R.t('theme_auto')) + '</button>' +
        '      <button type="button" class="seg-pill ' + (R.theme.pref === 'light' ? 'active' : '') + '" data-theme-opt="light">' + R.escHtml(R.t('theme_light')) + '</button>' +
        '      <button type="button" class="seg-pill ' + (R.theme.pref === 'dark' ? 'active' : '') + '" data-theme-opt="dark">' + R.escHtml(R.t('theme_dark')) + '</button>' +
        '    </div>' +
        '  </div>' +
        '  <div>' +
        '    <div style="font-size:13px;font-weight:700;margin-bottom:6px;">' + R.escHtml(R.t('language_select_title')) + '</div>' +
        '    <div class="seg-pills" style="grid-template-columns:repeat(3,1fr);">' +
        '      <button type="button" class="seg-pill ' + (R.state.lang === 'uz_latn' ? 'active' : '') + '" data-lang-opt="uz_latn">O‘zbekcha</button>' +
        '      <button type="button" class="seg-pill ' + (R.state.lang === 'uz_cyrl' ? 'active' : '') + '" data-lang-opt="uz_cyrl">Ўзбекча</button>' +
        '      <button type="button" class="seg-pill ' + (R.state.lang === 'ru' ? 'active' : '') + '" data-lang-opt="ru">Русский</button>' +
        '    </div>' +
        '  </div>' +
        '</section>';
      root.querySelectorAll('[data-theme-opt]').forEach(function (btn) {
        btn.addEventListener('click', function () { R.theme.apply(btn.dataset.themeOpt); R.renderProfile(); });
      });
      root.querySelectorAll('[data-lang-opt]').forEach(function (btn) {
        btn.addEventListener('click', function () { R.changeLanguage(btn.dataset.langOpt); });
      });
      return;
    }

    const u = R.state.user || {};
    const sub = R.state.subscription || {};
    const stats = R.state.stats || {};
    const streak = R.state.streak || { daily_goal_questions: 20 };
    const analytics = R.state.analytics || {};
    const history = R.state.history || [];
    const displayName = [u.first_name, u.last_name].filter(Boolean).join(' ') || u.username || 'RULLY Driver';
    const initials = (displayName[0] || 'R').toUpperCase();

    const milestoneMap = {
      first_steps: R.t('milestone_first_steps'),
      streak_3: R.t('milestone_streak_3'),
      exam_passer: R.t('milestone_exam_passer'),
      mistake_slayer: R.t('milestone_mistake_slayer'),
      ticket_finisher: R.t('milestone_ticket_finisher'),
      practical_pro: R.t('milestone_practical_pro'),
      memory_master: R.t('milestone_memory_master')
    };
    const srsSum = analytics.srs_summary || stats.srs_summary || null;

    const milestonesHtml = (analytics.milestones || []).map(function (ms) {
      return '<div class="milestone-card ' + (ms.unlocked ? 'unlocked' : '') + '">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;">' +
        '  <span class="r-icon sm">' + R.icon(ms.unlocked ? 'award' : 'target', 'sm') + '</span>' +
        '  <span class="font-mono" style="font-size:11px;font-weight:700;">' + ms.progress + '/' + ms.target + '</span>' +
        '</div>' +
        '<div style="font-size:12px;font-weight:700;">' + R.escHtml(milestoneMap[ms.id] || ms.id) + '</div>' +
        '</div>';
    }).join('');

    const weakCatsHtml = (analytics.weak_categories || [])
      .filter(function (c) { return Number(c.attempts != null ? c.attempts : (c.total_attempts || 0)) > 0 && Number(c.accuracy_pct || 0) < 80; })
      .slice(0, 3)
      .map(function (c) {
        return '<button type="button" class="data-row-card card-interactive" data-prof-weak-cat="' + c.category_id + '" style="width:100%;margin-top:4px;padding:8px 10px;">' +
          '<span style="font-size:12.5px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + R.escHtml(c.name) + '</span>' +
          '<span class="badge-pill badge-rose font-mono">' + Math.round(c.accuracy_pct || 0) + '%</span>' +
          '</button>';
      }).join('');

    root.innerHTML =
      '<section class="surface-card" style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:14px;">' +
      '  <div style="display:flex;align-items:center;gap:12px;">' +
      '    <div class="avatar-circle" style="width:48px;height:48px;font-size:18px;">' + initials + '</div>' +
      '    <div>' +
      '      <div style="font-family:var(--font-display);font-size:17px;font-weight:800;">' + R.escHtml(displayName) + '</div>' +
      '      <div style="font-size:12px;color:var(--text-muted);">ID: ' + R.escHtml(u.user_id || '-') + (u.username ? ' • @' + R.escHtml(u.username) : '') + '</div>' +
      '    </div>' +
      '  </div>' +
      '  <span class="badge-pill ' + (sub.is_pro ? 'badge-emerald' : 'badge-neutral') + '">' + R.escHtml(sub.is_pro ? R.t('sub_tier_pro') : R.t('sub_tier_free')) + '</span>' +
      '</section>' +

      '<section class="surface-card" style="margin-bottom:14px;' + (sub.is_pro ? 'border-color:rgba(16,185,129,0.4);' : 'border-color:var(--color-primary-border);') + '">' +
      '  <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">' +
      '    <div><strong>' + R.escHtml(R.t('sub_title')) + '</strong><p style="font-size:12.5px;color:var(--text-secondary);margin-top:3px;">' +
      R.escHtml(sub.is_pro ? R.t('sub_pro_active_desc', { date: (sub.expires_at || '').slice(0, 10), days: sub.days_left || 0 }) : R.t('sub_free_desc')) +
      '    </p></div>' +
      '    <button type="button" class="btn btn-primary btn-sm" id="prof-upgrade-btn">' + R.escHtml(sub.is_pro ? R.t('sub_btn_extend') : R.t('sub_btn_activate')) + '</button>' +
      '  </div>' +
      '</section>' +

      (analytics.total_bank_questions
        ? '<section class="surface-card" style="margin-bottom:14px;">' +
          '  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;"><strong>' + R.escHtml(R.t('analytics_coverage_label')) + '</strong><span class="font-mono" style="font-weight:700;">' + (analytics.unique_answered || 0) + ' / ' + analytics.total_bank_questions + ' (' + (analytics.overall_coverage_pct || 0) + '%)</span></div>' +
          '  <div class="progress-track" style="margin-bottom:10px;"><div class="progress-fill" style="width:' + Math.min(100, analytics.overall_coverage_pct || 0) + '%"></div></div>' +
          (srsSum && srsSum.tracked_count > 0
            ? '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 0;border-top:1px solid var(--border-hairline);margin-bottom:6px;">' +
              '  <div style="font-size:12px;"><b>' + R.escHtml(R.t('srs_mode_title')) + ':</b> ' + (srsSum.mastered_count || 0) + ' ' + R.escHtml(R.t('srs_mastered_lbl')) + ' • ' + Number(srsSum.retention_rate || 0).toFixed(0) + '%</div>' +
              ((srsSum.due_now_count || 0) > 0
                ? '<button type="button" class="btn btn-sm btn-primary" id="prof-start-srs-btn">' + R.escHtml(R.t('srs_due_badge', { n: srsSum.due_now_count })) + '</button>'
                : '<span class="badge-pill badge-emerald font-mono">' + R.escHtml(R.t('srs_mastered_lbl')) + '</span>') +
              '</div>'
            : '') +
          (weakCatsHtml ? '<div style="font-size:12px;font-weight:700;color:var(--text-muted);margin-bottom:4px;">' + R.escHtml(R.t('analytics_weak_title')) + '</div>' + weakCatsHtml : '') +
          '</section>'
        : '') +

      (milestonesHtml
        ? '<div class="section-heading"><span>' + R.escHtml(R.t('milestones_title')) + '</span></div>' +
          '<div class="milestones-grid" style="margin-bottom:14px;">' + milestonesHtml + '</div>'
        : '') +

      '<section class="surface-card" style="margin-bottom:14px;display:flex;flex-direction:column;gap:14px;">' +
      '  <div>' +
      '    <div style="font-size:13px;font-weight:700;margin-bottom:6px;">' + R.escHtml(R.t('theme_title')) + '</div>' +
      '    <div class="seg-pills" style="grid-template-columns:repeat(3,1fr);">' +
      '      <button type="button" class="seg-pill ' + (R.theme.pref === 'auto' ? 'active' : '') + '" data-theme-opt="auto">' + R.escHtml(R.t('theme_auto')) + '</button>' +
      '      <button type="button" class="seg-pill ' + (R.theme.pref === 'light' ? 'active' : '') + '" data-theme-opt="light">' + R.escHtml(R.t('theme_light')) + '</button>' +
      '      <button type="button" class="seg-pill ' + (R.theme.pref === 'dark' ? 'active' : '') + '" data-theme-opt="dark">' + R.escHtml(R.t('theme_dark')) + '</button>' +
      '    </div>' +
      '  </div>' +
      '  <div>' +
      '    <div style="font-size:13px;font-weight:700;margin-bottom:6px;">' + R.escHtml(R.t('language_select_title')) + '</div>' +
      '    <div class="seg-pills" style="grid-template-columns:repeat(3,1fr);">' +
      '      <button type="button" class="seg-pill ' + (R.state.lang === 'uz_latn' ? 'active' : '') + '" data-lang-opt="uz_latn">O‘zbekcha</button>' +
      '      <button type="button" class="seg-pill ' + (R.state.lang === 'uz_cyrl' ? 'active' : '') + '" data-lang-opt="uz_cyrl">Ўзбекча</button>' +
      '      <button type="button" class="seg-pill ' + (R.state.lang === 'ru' ? 'active' : '') + '" data-lang-opt="ru">Русский</button>' +
      '    </div>' +
      '  </div>' +
      '  <div>' +
      '    <div style="font-size:13px;font-weight:700;margin-bottom:6px;">' + R.escHtml(R.t('daily_goal_label')) + '</div>' +
      '    <div class="seg-pills">' +
      [10, 20, 30, 50].map(function (g) {
        return '<button type="button" class="seg-pill ' + (Number(streak.daily_goal_questions || 20) === g ? 'active' : '') + '" data-prof-goal="' + g + '">' + g + '</button>';
      }).join('') +
      '    </div>' +
      '  </div>' +
      '</section>' +

      '<div class="section-heading"><span>' + R.escHtml(R.t('history_section_title')) + '</span></div>' +
      '<div class="list-stack" style="margin-bottom:14px;">' +
      (!history.length
        ? '<div class="surface-card" style="font-size:13px;color:var(--text-muted);">' + R.escHtml(R.t('history_empty')) + '</div>'
        : history.map(function (h) {
            return '<div class="data-row-card">' +
              '  <div>' +
              '    <div style="font-weight:700;font-size:13.5px;">' + h.correct_count + ' / ' + h.total_questions + ' <span class="font-mono">(' + Math.round(h.percentage) + '%)</span></div>' +
              '    <div style="font-size:11.5px;color:var(--text-muted);">' + R.escHtml((h.created_at || '').slice(0, 10)) + ' • ' + (h.passed ? R.escHtml(R.t('status_passed')) : R.escHtml(R.t('status_failed'))) + '</div>' +
              '  </div>' +
              '  <button type="button" class="btn btn-sm btn-secondary" data-review-sid="' + R.escHtml(h.session_id) + '">' + R.icon('eye', 'xs') + '<span>' + R.escHtml(R.t('review_btn')) + '</span></button>' +
              '</div>';
          }).join('')) +
      '</div>' +

      '<div class="list-stack">' +
      '  <button type="button" class="data-row-card card-interactive" id="prof-cheatsheet-btn" style="width:100%;">' +
      '    <span style="font-weight:600;">' + R.escHtml(R.t('card_cheatsheet_title')) + '</span>' + R.icon('chevronRight', 'sm') +
      '  </button>' +
      '  <button type="button" class="data-row-card card-interactive" id="prof-rules-btn" style="width:100%;">' +
      '    <span style="font-weight:600;">' + R.escHtml(R.t('rules_tile_title')) + '</span>' + R.icon('chevronRight', 'sm') +
      '  </button>' +
      '  <button type="button" class="data-row-card card-interactive" id="prof-changelog-btn" style="width:100%;">' +
      '    <span style="font-weight:600;">RULLY 3.0</span>' + R.icon('chevronRight', 'sm') +
      '  </button>' +
      '</div>';

    document.getElementById('prof-upgrade-btn')?.addEventListener('click', R.openPaywallModal);
    document.getElementById('prof-start-srs-btn')?.addEventListener('click', function () {
      R.startSession({ session_type: 'SRS', total_questions: 20 });
    });
    document.getElementById('prof-cheatsheet-btn')?.addEventListener('click', R.openCheatsheetModal);
    document.getElementById('prof-rules-btn')?.addEventListener('click', function () {
      R.openInfoModal('rules');
    });
    document.getElementById('prof-changelog-btn')?.addEventListener('click', function () { R.openInfoModal('changelog'); });

    root.querySelectorAll('[data-prof-weak-cat]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        R.startSession({ session_type: 'CATEGORY', category_id: Number(btn.dataset.profWeakCat), total_questions: 20 });
      });
    });

    root.querySelectorAll('[data-theme-opt]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        R.theme.apply(btn.dataset.themeOpt);
        R.renderProfile();
      });
    });

    root.querySelectorAll('[data-lang-opt]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        R.changeLanguage(btn.dataset.langOpt);
      });
    });

    root.querySelectorAll('[data-prof-goal]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        const g = Number(btn.dataset.profGoal);
        const res = await R.api('/api/user/daily-goal', { method: 'POST', body: { daily_goal: g } });
        R.state.streak.daily_goal_questions = res.daily_goal_questions || g;
        R.showToast(R.t('daily_goal_label') + ': ' + g);
        R.renderProfile();
        R.syncShellUI();
      });
    });

    root.querySelectorAll('[data-review-sid]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        R.openSessionReviewModal(btn.dataset.reviewSid);
      });
    });
  };
})();
