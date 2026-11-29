/**
 * RULLY 2.0 Core Reactive State & Localization / Escaping Helpers
 */
(function () {
  'use strict';

  const R = (window.RULLY = window.RULLY || {});

  R.state = {
    authPending: true,
    isGuest: false,
    isFullscreenRequested: null,
    isExternalWebBlocked: false,
    initData: '',
    lang: 'uz_latn',
    user: null,
    stats: null,
    streak: { current_streak: 0, daily_goal_questions: 20, today_questions_count: 0 },
    subscription: { is_pro: false, tier: 'free', days_left: 0 },
    freeTier: { has_access: true, remaining_exams: 2, allowed_exams: 2 },
    publicOverview: null,
    guestDiag: { questions: [], index: 0, answers: {}, checked: null },
    history: [],
    bookmarksCount: 0,
    categories: [],
    tickets: [],
    ticketsMeta: { total_tickets: 67, passed_tickets: 0, attempted_tickets: 0 },
    analytics: null,
    mistakesCount: 0,
    mistakesList: [],
    bookmarksList: [],
    modules: [],
    refSigns: null,
    refLaw: null,
    srsQueue: null,
    activeTab: 'home',
    prepareSubtab: 'tickets',
    refSubMode: 'signs',
    topicFilter: 'all',
    topicSearch: '',
    ticketFilter: 'all',
    signsGroupFilter: 'all',
    signsSearch: '',
    lawSubMode: 'chapters',
    lawSearch: '',
    cheatsheetSearch: '',
    quizAutoAdvance: false,
    reviewFilter: 'all',
    amaliySubtab: 'modules',
    customQuiz: {
      total_questions: 20,
      show_answer: true,
      show_explanation: true,
      time_limit_minutes: 0
    },
    quiz: {
      active: false,
      sessionId: null,
      sessionType: 'EXAM',
      ticketNumber: null,
      questions: [],
      currentIndex: 0,
      answers: {},
      timeRemaining: 25 * 60,
      timerInterval: null,
      startTime: null,
      questionShownAt: null,
      showAnswer: true,
      showExplanation: true,
      isSubmitting: false
    },
    ai: {
      history: [],
      loaded: false,
      sending: false,
      contextQuestion: null,
      usage: { current: 0, max: 100 }
    }
  };

  R.t = function t(key, params) {
    const dict = (window.I18N && window.I18N[R.state.lang]) || (window.I18N && window.I18N.uz_latn) || {};
    let str = dict[key];
    if (str === undefined || str === null) {
      str = (window.I18N && window.I18N.uz_latn && window.I18N.uz_latn[key]) || key;
    }
    if (params && typeof str === 'string') {
      Object.keys(params).forEach(function (k) {
        str = str.replace(new RegExp('\\{' + k + '\\}', 'g'), String(params[k]));
      });
    }
    return str;
  };

  R.escHtml = function escHtml(val) {
    if (val === undefined || val === null) return '';
    return String(val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  };

  R.safeUrl = function safeUrl(url) {
    const raw = String(url || '').trim();
    if (!raw) return '';
    if (raw.startsWith('/') && !raw.startsWith('//')) return raw;
    if (/^https?:\/\//i.test(raw) || /^tg:\/\//i.test(raw)) return raw;
    return '';
  };

  /**
   * Resilient multi-tier image fallback & auto-recovery engine:
   * Tier 0: Primary source (/images/xxx.webp)
   * Tier 1: jsDelivr High-Speed Edge CDN (Cloudflare/Fastly multi-CDN)
   * Tier 2: GitHub Raw upstream repository
   * Tier 3: Statically multi-CDN mirror
   * Tier 4: Cache-busting recovery retry
   * Tier 5: Interactive user-friendly reload button on network reconnection
   */
  R.handleImgError = function handleImgError(img) {
    if (!img || img.__handlingError) return;
    const step = Number(img.dataset.failoverStep || 0);
    const origSrc = img.dataset.origSrc || img.getAttribute('src') || '';
    if (!origSrc) return;

    const cleanUrl = origSrc.split('#')[0].split('?')[0];
    const filename = cleanUrl.split('/').pop();
    if (!filename || !filename.includes('.')) return;

    if (!img.dataset.origSrc) {
      img.dataset.origSrc = origSrc;
    }

    if (step === 0) {
      img.dataset.failoverStep = '1';
      img.src = 'https://cdn.jsdelivr.net/gh/aralovv/Rully@main/data/images/original/' + filename;
    } else if (step === 1) {
      img.dataset.failoverStep = '2';
      img.src = 'https://raw.githubusercontent.com/aralovv/Rully/main/data/images/original/' + filename;
    } else if (step === 2) {
      img.dataset.failoverStep = '3';
      img.src = 'https://cdn.statically.io/gh/aralovv/Rully/main/data/images/original/' + filename;
    } else if (step === 3) {
      img.dataset.failoverStep = '4';
      img.src = 'https://cdn.jsdelivr.net/gh/aralovv/Rully@main/data/images/original/' + filename + '?retry=' + Date.now();
    } else {
      img.__handlingError = true;
      img.style.display = 'none';
      const parent = img.parentElement;
      if (parent && !parent.querySelector('.img-retry-card')) {
        const retryCard = document.createElement('div');
        retryCard.className = 'img-retry-card';
        retryCard.style.cssText = 'display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:18px;text-align:center;cursor:pointer;color:var(--text-muted);font-size:12.5px;min-height:120px;';
        retryCard.innerHTML = '<span style="font-size:26px;">🔄</span><span style="font-weight:600;">' +
          R.escHtml(R.t('img_reload_prompt') || 'Rasm yuklanmadi. Qayta urinish uchun bosing') +
          '</span>';
        retryCard.addEventListener('click', function (e) {
          e.stopPropagation();
          retryCard.remove();
          img.__handlingError = false;
          img.dataset.failoverStep = '0';
          img.style.display = '';
          img.src = 'https://cdn.jsdelivr.net/gh/aralovv/Rully@main/data/images/original/' + filename + '?retry=' + Date.now();
        });
        parent.appendChild(retryCard);
      }
    }
  };

  R.handleImgLoad = function handleImgLoad(img) {
    if (!img) return;
    img.classList.add('img-loaded');
    const parent = img.parentElement;
    if (parent) {
      const retryCard = parent.querySelector('.img-retry-card');
      if (retryCard) retryCard.remove();
    }
  };

  R.safeRichHtml = function safeRichHtml(raw) {
    if (!raw) return '';
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(String(raw), 'text/html');
      const allowed = new Set(['B', 'STRONG', 'I', 'EM', 'CODE', 'BR', 'SPAN']);
      function walk(node) {
        if (node.nodeType === Node.TEXT_NODE) return R.escHtml(node.textContent || '');
        if (node.nodeType !== Node.ELEMENT_NODE) return '';
        const tag = node.tagName.toUpperCase();
        const inner = Array.from(node.childNodes).map(walk).join('');
        if (!allowed.has(tag)) return inner;
        if (tag === 'BR') return '<br>';
        const lower = tag.toLowerCase();
        return '<' + lower + '>' + inner + '</' + lower + '>';
      }
      return Array.from(doc.body.childNodes).map(walk).join('');
    } catch (e) {
      return R.escHtml(raw);
    }
  };

  R.loadLocaleJson = async function (lang) {
    const valid = R.normalizeLang(lang);
    try {
      const resp = await fetch('/static/i18n/' + valid + '.json?v=10.0.0');
      if (resp.ok) {
        const bundle = await resp.json();
        window.I18N = window.I18N || {};
        window.I18N[valid] = Object.assign({}, window.I18N[valid] || {}, bundle);
      }
    } catch (e) {}
  };

  R.icon = function icon(name, cls) {
    if (typeof window.renderIcon === 'function') {
      return window.renderIcon(name, ('r-svg ' + (cls || '')).trim());
    }
    return '';
  };

  R.fmtClock = function fmtClock(sec) {
    const s = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return String(m).padStart(2, '0') + ':' + String(r).padStart(2, '0');
  };

  R.normalizeLang = function normalizeLang(l) {
    if (l === 'ru' || l === 'uz_cyrl' || l === 'uz_latn') return l;
    return 'uz_latn';
  };
})();
