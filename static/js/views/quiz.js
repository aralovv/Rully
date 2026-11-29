/**
 * RULLY 2.0 Focus Quiz / Exam Player, Results & Post-Session Review
 */
(function () {
  'use strict';

  const R = (window.RULLY = window.RULLY || {});

  let autoAdvanceTimer = null;

  function clearAutoAdvance() {
    if (autoAdvanceTimer) {
      clearTimeout(autoAdvanceTimer);
      autoAdvanceTimer = null;
    }
  }

  function clearQuizTimer() {
    clearAutoAdvance();
    if (R.state.quiz.timerInterval) {
      clearInterval(R.state.quiz.timerInterval);
      R.state.quiz.timerInterval = null;
    }
  }

  function saveQuizDraft() {
    const qz = R.state.quiz;
    if (!qz || !qz.active || !qz.sessionId) return;
    try {
      sessionStorage.setItem('rully_quiz_draft', JSON.stringify({
        sessionId: qz.sessionId,
        sessionType: qz.sessionType,
        ticketNumber: qz.ticketNumber,
        questions: qz.questions,
        currentIndex: qz.currentIndex,
        answers: qz.answers,
        timeRemaining: qz.timeRemaining,
        showAnswer: qz.showAnswer,
        showExplanation: qz.showExplanation,
        savedAt: Date.now()
      }));
    } catch (e) {}
  }

  function clearQuizDraft() {
    try { sessionStorage.removeItem('rully_quiz_draft'); } catch (e) {}
  }

  R.getSavedQuizDraft = function () {
    try {
      const raw = sessionStorage.getItem('rully_quiz_draft');
      if (!raw) return null;
      const d = JSON.parse(raw);
      if (!d || !d.sessionId || !Array.isArray(d.questions) || !d.questions.length) return null;
      if (Date.now() - Number(d.savedAt || 0) > 6 * 3600 * 1000) return null;
      return d;
    } catch (e) { return null; }
  };

  R.discardSavedQuizDraft = function () {
    clearQuizDraft();
    R.renderHome();
  };

  R.resumeSavedQuizSession = function () {
    const d = R.getSavedQuizDraft();
    if (!d) return;
    clearQuizTimer();
    R.state.quiz = {
      active: true,
      sessionId: d.sessionId,
      sessionType: d.sessionType,
      ticketNumber: d.ticketNumber || null,
      questions: d.questions,
      currentIndex: Math.min(d.currentIndex || 0, d.questions.length - 1),
      answers: d.answers || {},
      timeRemaining: Number(d.timeRemaining || 0),
      timerInterval: null,
      startTime: Date.now(),
      questionShownAt: Date.now(),
      showAnswer: d.showAnswer !== false,
      showExplanation: d.showExplanation !== false,
      isSubmitting: false
    };
    document.body.classList.add('focus-mode');
    R.showViewContainer('view-quiz');
    R.renderQuizQuestion();
    R.syncTelegramBackButton();
    if (R.state.quiz.timeRemaining > 0) {
      R.state.quiz.timerInterval = setInterval(function () {
        if (!R.state.quiz.active) { clearQuizTimer(); return; }
        R.state.quiz.timeRemaining -= 1;
        const clockEl = document.getElementById('quiz-clock-val');
        if (clockEl) clockEl.textContent = R.fmtClock(R.state.quiz.timeRemaining);
        if (R.state.quiz.timeRemaining <= 0) {
          clearQuizTimer();
          R.finishSession(true);
        }
      }, 1000);
    }
  };

  R.startSession = async function (opts) {
    if (R.state.isGuest) {
      R.openGuestSyncModal();
      return;
    }
    const payload = {
      session_type: opts.session_type || 'EXAM',
      category_id: opts.category_id !== undefined ? opts.category_id : null,
      ticket_number: opts.ticket_number !== undefined ? opts.ticket_number : null,
      total_questions: opts.total_questions || 20,
      offset: opts.offset || 0,
      time_limit_seconds: opts.time_limit_seconds !== undefined ? opts.time_limit_seconds : (opts.session_type === 'EXAM' ? 25 * 60 : 0),
      show_answer: opts.show_answer !== undefined ? opts.show_answer : true,
      show_explanation: opts.show_explanation !== undefined ? opts.show_explanation : true,
      language: R.state.lang
    };

    try {
      R.haptic('light');
      const data = await R.api('/api/session/start', { method: 'POST', body: payload });
      clearQuizTimer();

      R.state.quiz = {
        active: true,
        sessionId: data.session_id,
        sessionType: data.session_type,
        ticketNumber: opts.ticket_number || null,
        questions: data.questions || [],
        currentIndex: 0,
        answers: {},
        timeRemaining: data.time_limit_seconds || 0,
        timerInterval: null,
        startTime: Date.now(),
        questionShownAt: Date.now(),
        showAnswer: data.show_answer !== false,
        showExplanation: data.show_explanation !== false,
        isSubmitting: false
      };

      document.body.classList.add('focus-mode');
      R.showViewContainer('view-quiz');
      saveQuizDraft();
      R.renderQuizQuestion();
      R.syncTelegramBackButton();

      if (R.state.quiz.timeRemaining > 0) {
        R.state.quiz.timerInterval = setInterval(function () {
          if (!R.state.quiz.active) { clearQuizTimer(); return; }
          R.state.quiz.timeRemaining -= 1;
          const clockEl = document.getElementById('quiz-clock-val');
          if (clockEl) clockEl.textContent = R.fmtClock(R.state.quiz.timeRemaining);
          if (R.state.quiz.timeRemaining <= 0) {
            clearQuizTimer();
            R.finishSession(true);
          }
        }, 1000);
      }
    } catch (err) {
      if (err.status === 403 && String(err.detail).includes('SUBSCRIPTION_REQUIRED')) {
        R.openPaywallModal();
      } else {
        R.showToast(err.detail || err.message || R.t('ai_generic_error'));
      }
    }
  };

  R.confirmAbortQuiz = async function () {
    const ok = await R.confirmDialog(R.t('confirm_finish_title'), R.t('confirm_finish_text'), R.t('btn_confirm'));
    if (ok) {
      await R.finishSession(true);
    }
  };

  R.renderQuizQuestion = function () {
    const root = document.getElementById('view-quiz');
    const qz = R.state.quiz;
    if (!root || !qz.active || !qz.questions.length) return;

    const q = qz.questions[qz.currentIndex];
    const ans = qz.answers[q.canonical_id];
    const mistakesUsed = Object.values(qz.answers).filter(function (a) { return a && !a.is_correct; }).length;
    const isExam = qz.sessionType === 'EXAM';

    let modeLabel = qz.sessionType;
    if (isExam) modeLabel = R.t('hero_title');
    else if (qz.sessionType === 'BILET') modeLabel = R.t('ticket_label', { n: qz.ticketNumber || '' });
    else if (qz.sessionType === 'SRS') modeLabel = R.t('srs_mode_title');
    else if (qz.sessionType === 'ADAPTIVE') modeLabel = R.t('adaptive_title');
    else if (qz.sessionType === 'MISTAKES') modeLabel = R.t('card_mistakes_title');
    else if (q.category_name) modeLabel = q.category_name;

    const stepperHtml = qz.questions.map(function (item, idx) {
      const a = qz.answers[item.canonical_id];
      let cls = idx === qz.currentIndex ? 'current' : '';
      if (a) cls += (isExam && !qz.showAnswer) ? ' current' : (a.is_correct ? ' correct' : ' incorrect');
      return '<button type="button" class="q-step-dot ' + cls + '" data-q-jump="' + idx + '">' + (idx + 1) + '</button>';
    }).join('');

    const mistakeDotsHtml = isExam
      ? '<div class="mistake-dots" title="Max 2 mistakes">' +
        [0, 1, 2].map(function (i) { return '<span class="m-dot ' + (i < mistakesUsed ? 'used' : '') + '"></span>'; }).join('') +
        '</div>'
      : '';

    const optionsHtml = (q.options || []).map(function (opt) {
      let cls = '';
      if (ans) {
        if (ans.selected_key === opt.option_key) {
          cls = (isExam || !qz.showAnswer)
            ? (ans.is_correct ? 'is-correct' : 'is-wrong')
            : (ans.is_correct ? 'is-correct' : 'is-wrong');
        } else if (qz.showAnswer && ans.correct_key === opt.option_key) {
          cls = 'is-correct';
        }
      }
      return '<button type="button" class="option-btn ' + cls + '" data-opt-key="' + R.escHtml(opt.option_key) + '"' + (ans ? ' disabled' : '') + '>' +
        '<span class="option-key-badge">' + R.escHtml(opt.option_key) + '</span>' +
        '<span class="option-text">' + R.escHtml(opt.text) + '</span>' +
        '</button>';
    }).join('');

    let feedbackHtml = '';
    if (ans && (!isExam || qz.showExplanation)) {
      const cls = ans.is_correct ? 'correct' : 'wrong';
      const provHtml = typeof R.renderProvenanceBadge === 'function' ? R.renderProvenanceBadge(ans, q.canonical_id) : '';
      let srsFeedbackHtml = '';
      if (ans.srs && qz.showAnswer) {
        const iv = Number(ans.srs.interval_days || 0);
        const srsTxt = iv <= 0 ? R.t('srs_next_now') : R.t('srs_next_days', { d: iv });
        const srsPillCls = iv <= 0 ? 'badge-amber' : 'badge-emerald';
        const showRateButtons = Boolean(ans.srs && qz.showAnswer);
        srsFeedbackHtml =
          '<div class="srs-meta-row">' +
          '  <span class="badge-pill ' + srsPillCls + ' font-mono">' + R.escHtml(srsTxt) + ' • EF ' + Number(ans.srs.ease_factor || 2.5).toFixed(2) + '</span>' +
          (showRateButtons
            ? '<div class="srs-rating-row">' +
              '  <button type="button" class="filter-chip ' + (ans.srs.last_quality === 1 ? 'active' : '') + '" data-srs-rate="1">' + R.escHtml(R.t('srs_rate_again')) + '</button>' +
              '  <button type="button" class="filter-chip ' + (ans.srs.last_quality === 3 ? 'active' : '') + '" data-srs-rate="3">' + R.escHtml(R.t('srs_rate_hard')) + '</button>' +
              '  <button type="button" class="filter-chip ' + (ans.srs.last_quality === 4 ? 'active' : '') + '" data-srs-rate="4">' + R.escHtml(R.t('srs_rate_good')) + '</button>' +
              '  <button type="button" class="filter-chip ' + (ans.srs.last_quality === 5 ? 'active' : '') + '" data-srs-rate="5">' + R.escHtml(R.t('srs_rate_easy')) + '</button>' +
              '</div>'
            : '') +
          '</div>';
      }
      feedbackHtml =
        '<div class="feedback-panel ' + cls + '">' +
        '  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">' +
        '    <span class="badge-pill ' + (ans.is_correct ? 'badge-emerald' : 'badge-rose') + '">' +
        R.icon(ans.is_correct ? 'checkCircle' : 'xCircle', 'xs') + ' ' +
        R.escHtml(ans.is_correct ? R.t('correct_badge') : R.t('wrong_badge')) +
        '    </span>' +
        '  </div>' +
        srsFeedbackHtml +
        provHtml +
        (ans.explanation ? '<p style="font-size:13px;line-height:1.5;color:var(--text-primary);">' + R.escHtml(ans.explanation) + '</p>' : '') +
        '  <div>' +
        '    <button type="button" class="btn btn-sm btn-secondary" id="btn-quiz-ask-ai">' + R.icon('sparkles', 'xs') + ' ' + R.escHtml(R.t('btn_ask_ai_question')) + '</button>' +
        '  </div>' +
        '</div>';
    }

    const autoNextPill = (!isExam && qz.showAnswer)
      ? '<button type="button" class="filter-chip ' + (R.state.quizAutoAdvance ? 'active' : '') + '" id="quiz-autonext-btn" aria-pressed="' + Boolean(R.state.quizAutoAdvance) + '">' + R.icon('zap', 'xs') + ' <span>' + R.escHtml(R.t('quiz_auto_next')) + '</span></button>'
      : '';

    const isLast = qz.currentIndex >= qz.questions.length - 1;

    root.innerHTML =
      '<div class="quiz-topbar">' +
      '  <button type="button" class="btn btn-sm btn-secondary" id="quiz-exit-btn">' + R.icon('arrowLeft', 'sm') + '<span>' + R.escHtml(R.t('btn_finish_test')) + '</span></button>' +
      '  <div class="quiz-status-group">' +
      '    <span class="badge-pill badge-neutral font-mono">' + (qz.currentIndex + 1) + ' / ' + qz.questions.length + '</span>' +
      mistakeDotsHtml +
      autoNextPill +
      (qz.timeRemaining > 0 ? '<span class="badge-pill badge-primary font-mono" id="quiz-clock-val">' + R.fmtClock(qz.timeRemaining) + '</span>' : '') +
      '    <button type="button" class="icon-pill-btn" id="quiz-bm-btn" aria-label="Bookmark">' +
      R.icon(q.is_bookmarked ? 'bookmarkFill' : 'bookmark', 'sm') +
      '    </button>' +
      '  </div>' +
      '</div>' +
      '<div class="quiz-stepper">' + stepperHtml + '</div>' +
      '<article class="surface-card quiz-stage-card">' +
      '  <div style="font-size:11.5px;font-weight:700;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.03em;">' + R.escHtml(modeLabel) + '</div>' +
      (q.image_url
        ? '<div class="quiz-media-frame" id="quiz-media-zoom"><img src="' + R.escHtml(q.image_url) + '" alt="Traffic sign or intersection" onerror="R.handleImgError(this)" onload="R.handleImgLoad(this)"><span class="media-zoom-btn">' + R.icon('zoomIn', 'sm') + '</span></div>'
        : '') +
      '  <h2 class="quiz-question-text">' + R.escHtml(q.question_text) + '</h2>' +
      '  <div class="options-stack">' + optionsHtml + '</div>' +
      feedbackHtml +
      '</article>' +
      '<div class="quiz-footer-nav">' +
      '  <button type="button" class="btn btn-secondary" id="quiz-prev-btn"' + (qz.currentIndex === 0 ? ' disabled' : '') + '>' + R.icon('chevronLeft', 'sm') + '<span>' + R.escHtml(R.t('btn_prev')) + '</span></button>' +
      (isLast
        ? '<button type="button" class="btn btn-emerald" id="quiz-finish-btn">' + R.escHtml(R.t('btn_finish_quiz')) + ' ' + R.icon('check', 'sm') + '</button>'
        : '<button type="button" class="btn btn-primary" id="quiz-next-btn"><span>' + R.escHtml(R.t('btn_next')) + '</span> ' + R.icon('chevronRight', 'sm') + '</button>') +
      '</div>';

    document.getElementById('quiz-exit-btn')?.addEventListener('click', R.confirmAbortQuiz);
    document.getElementById('quiz-prev-btn')?.addEventListener('click', function () {
      clearAutoAdvance();
      if (qz.currentIndex > 0) { qz.currentIndex -= 1; qz.questionShownAt = Date.now(); R.renderQuizQuestion(); }
    });
    document.getElementById('quiz-next-btn')?.addEventListener('click', function () {
      clearAutoAdvance();
      if (qz.currentIndex < qz.questions.length - 1) { qz.currentIndex += 1; qz.questionShownAt = Date.now(); R.renderQuizQuestion(); }
    });
    document.getElementById('quiz-autonext-btn')?.addEventListener('click', function () {
      R.state.quizAutoAdvance = !R.state.quizAutoAdvance;
      R.haptic('light');
      R.renderQuizQuestion();
    });
    root.querySelectorAll('[data-open-law-ch]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        clearAutoAdvance();
        if (typeof R.openLawModal === 'function') {
          const ch = Number(btn.dataset.openLawCh);
          R.openLawModal(ch || null);
        }
      });
    });
    document.getElementById('quiz-finish-btn')?.addEventListener('click', function () { R.finishSession(false); });
    document.getElementById('quiz-media-zoom')?.addEventListener('click', function () {
      R.openLightbox(q.image_url, q.question_text);
    });
    document.getElementById('btn-quiz-ask-ai')?.addEventListener('click', function () {
      clearAutoAdvance();
      R.askAiAboutQuestion(q, ans.selected_key, ans.is_correct);
    });

    document.getElementById('quiz-bm-btn')?.addEventListener('click', async function () {
      try {
        const res = await R.api('/api/bookmarks/toggle', { method: 'POST', body: { canonical_id: q.canonical_id } });
        q.is_bookmarked = Boolean(res.is_bookmarked);
        R.haptic('light');
        R.renderQuizQuestion();
      } catch (e) {}
    });

    root.querySelectorAll('[data-q-jump]').forEach(function (dot) {
      dot.addEventListener('click', function () {
        qz.currentIndex = Number(dot.dataset.qJump);
        qz.questionShownAt = Date.now();
        R.renderQuizQuestion();
      });
    });

    // Intelligent background image preloader (0-latency instant transitions)
    if (qz.questions && qz.questions.length) {
      for (let offset = 1; offset <= 2; offset++) {
        const nextQ = qz.questions[qz.currentIndex + offset];
        if (nextQ && nextQ.image_url) {
          const preImg = new Image();
          preImg.onerror = function () {
            const cleanUrl = nextQ.image_url.split('#')[0].split('?')[0];
            const fn = cleanUrl.split('/').pop();
            if (fn && fn.includes('.')) {
              new Image().src = 'https://cdn.jsdelivr.net/gh/aralovv/Rully@main/data/images/original/' + fn;
            }
          };
          preImg.src = nextQ.image_url;
        }
      }
    }

    root.querySelectorAll('[data-srs-rate]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        const qualityVal = Number(btn.dataset.srsRate);
        try {
          clearAutoAdvance();
          const upd = await R.api('/api/srs/review', {
            method: 'POST',
            body: { canonical_id: q.canonical_id, quality: qualityVal, recalibrate: true }
          });
          if (upd && upd.srs && ans) {
            ans.srs = upd.srs;
            R.haptic('light');
            saveQuizDraft();
            R.renderQuizQuestion();
          }
        } catch (e) {}
      });
    });

    root.querySelectorAll('[data-opt-key]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        R.submitQuizAnswer(btn.dataset.optKey);
      });
    });
  };

  R.submitQuizAnswer = async function (selectedKey) {
    const qz = R.state.quiz;
    if (!qz.active || qz.isSubmitting) return;
    const q = qz.questions[qz.currentIndex];
    if (!q || qz.answers[q.canonical_id]) return;

    qz.isSubmitting = true;
    const responseTimeMs = Math.max(0, Date.now() - (qz.questionShownAt || Date.now()));
    try {
      const res = await R.api('/api/session/answer', {
        method: 'POST',
        body: {
          session_id: qz.sessionId,
          canonical_id: q.canonical_id,
          selected_key: selectedKey,
          language: R.state.lang,
          response_time_ms: responseTimeMs
        }
      });
      qz.answers[q.canonical_id] = res;
      saveQuizDraft();
      if (res.streak) R.state.streak = Object.assign(R.state.streak || {}, res.streak);
      R.haptic(res.is_correct ? 'success' : 'error');

      if (res.is_exam_terminated) {
        qz.isSubmitting = false;
        R.renderQuizQuestion();
        R.showToast(R.t('quiz_3rd_mistake_pause'), 3000);
        setTimeout(function () {
          if (R.state.quiz.sessionId === qz.sessionId) {
            R.finishSession(true);
          }
        }, 2800);
        return;
      }
      qz.isSubmitting = false;
      R.renderQuizQuestion();

      if (res.is_correct && qz.sessionType !== 'EXAM' && qz.showAnswer && R.state.quizAutoAdvance && qz.currentIndex < qz.questions.length - 1) {
        clearAutoAdvance();
        autoAdvanceTimer = setTimeout(function () {
          if (R.state.quiz.active && R.state.quiz.currentIndex < R.state.quiz.questions.length - 1) {
            R.state.quiz.currentIndex += 1;
            R.state.quiz.questionShownAt = Date.now();
            R.renderQuizQuestion();
          }
        }, 900);
      }
    } catch (err) {
      qz.isSubmitting = false;
      R.showToast(err.detail || err.message || R.t('ai_generic_error'));
    }
  };

  R.finishSession = async function (skipConfirm) {
    const qz = R.state.quiz;
    if (!qz.sessionId) {
      document.body.classList.remove('focus-mode');
      R.navigateTo(R.state.activeTab || 'home');
      return;
    }

    if (!skipConfirm) {
      const answeredCount = Object.keys(qz.answers).length;
      if (answeredCount < qz.questions.length) {
        const ok = await R.confirmDialog(R.t('confirm_finish_title'), R.t('confirm_finish_text'), R.t('btn_confirm'));
        if (!ok) return;
      }
    }

    clearQuizTimer();
    clearQuizDraft();
    const elapsed = Math.round((Date.now() - (qz.startTime || Date.now())) / 1000);
    qz.active = false;
    document.body.classList.remove('focus-mode');

    try {
      const fin = await R.api('/api/session/finish', {
        method: 'POST',
        body: { session_id: qz.sessionId, time_elapsed_seconds: elapsed }
      });
      R.state.tickets = []; // Force fresh ticket mastery badge next load
      R.state.analytics = null;
      R.state.srsQueue = null;
      R.state.bookmarksLoaded = false;
      if (typeof R.bootRefresh === 'function') {
        await R.bootRefresh();
      } else {
        await R.refreshProfileSnapshot();
        R.loadAnalyticsAsync();
      }
      const catName = qz.categoryName || (qz.questions && qz.questions[0] && qz.questions[0].category_name) || null;
      R.renderResults(fin, qz.ticketNumber, catName);
    } catch (err) {
      R.showToast(err.message || R.t('ai_generic_error'));
      R.navigateTo('home');
    }
  };

  R.renderResults = function (fin, ticketNum, catName) {
    const root = document.getElementById('view-results');
    if (!root) return;
    R.showViewContainer('view-results');
    R.syncTelegramBackButton();

    const passed = Boolean(fin.passed);
    const pct = Number(fin.percentage || 0);
    const elapsed = Number(fin.time_elapsed_seconds || 0);
    const mins = Math.floor(elapsed / 60);
    const secs = Math.floor(elapsed % 60);

    let title = passed ? R.t('res_passed_title') : R.t('res_failed_title');
    let subtitle = passed ? R.t('res_passed_subtitle') : R.t('res_failed_subtitle');
    if (fin.terminated_reason === 'MAX_MISTAKES_EXCEEDED') {
      subtitle = R.t('res_failed_mistakes_limit');
    } else if (fin.session_type !== 'EXAM') {
      title = pct >= 85 ? R.t('res_custom_great_title') : R.t('res_custom_complete_title');
      subtitle = passed ? R.t('res_practice_passed_subtitle') : R.t('res_practice_failed_subtitle');
    }

    const bd = fin.category_breakdown || {};
    const breakdownHtml = Object.keys(bd).map(function (cat) {
      const b = bd[cat];
      const catPct = b.total > 0 ? Math.round((b.correct / b.total) * 100) : 0;
      return '<div style="margin-bottom:8px;">' +
        '<div style="display:flex;justify-content:space-between;font-size:12.5px;margin-bottom:4px;"><span>' + R.escHtml(cat) + '</span><span class="font-mono">' + b.correct + '/' + b.total + ' (' + catPct + '%)</span></div>' +
        '<div class="progress-track"><div class="progress-fill ' + (catPct >= 80 ? 'emerald' : 'amber') + '" style="width:' + catPct + '%"></div></div>' +
        '</div>';
    }).join('');

    root.innerHTML =
      '<section class="surface-card" style="text-align:center;margin-bottom:14px;">' +
      '  <div class="badge-pill ' + (passed ? 'badge-emerald' : 'badge-rose') + '" style="margin-bottom:10px;">' +
      R.icon(passed ? 'trophy' : 'xCircle', 'sm') + ' ' + R.escHtml(title) +
      '  </div>' +
      '  <div class="font-mono" style="font-size:38px;font-weight:800;line-height:1.1;margin-bottom:6px;">' + fin.correct_count + ' / ' + fin.total_questions + ' <span style="font-size:20px;color:var(--text-muted);">(' + pct.toFixed(0) + '%)</span></div>' +
      '  <p style="font-size:13.5px;color:var(--text-secondary);max-width:440px;margin:0 auto 14px;">' + R.escHtml(subtitle) + '</p>' +
      '  <div class="kpi-strip" style="margin-bottom:14px;">' +
      '    <div class="kpi-tile"><span class="kpi-value font-mono text-emerald">' + fin.correct_count + '</span><span class="kpi-label">' + R.escHtml(R.t('lbl_correct')) + '</span></div>' +
      '    <div class="kpi-tile"><span class="kpi-value font-mono text-rose">' + fin.incorrect_count + '</span><span class="kpi-label">' + R.escHtml(R.t('lbl_incorrect')) + '</span></div>' +
      '    <div class="kpi-tile"><span class="kpi-value font-mono">' + (fin.unanswered_count || 0) + '</span><span class="kpi-label">' + R.escHtml(R.t('lbl_unanswered')) + '</span></div>' +
      '    <div class="kpi-tile"><span class="kpi-value font-mono">' + mins + ':' + String(secs).padStart(2, '0') + '</span><span class="kpi-label">' + R.escHtml(R.t('lbl_time')) + '</span></div>' +
      '  </div>' +
      '  <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;">' +
      '    <button type="button" class="btn btn-primary" id="res-share-btn" style="background:linear-gradient(135deg, #10b981 0%, #059669 100%);color:#fff;border:none;font-weight:700;display:inline-flex;align-items:center;gap:6px;box-shadow:0 4px 14px rgba(16,185,129,0.35);">' + R.icon('share', 'sm') + '<span>' + R.escHtml(R.t('btn_share_result') || 'Natijani ulashish') + '</span></button>' +
      '    <button type="button" class="btn btn-secondary" id="res-review-btn">' + R.icon('eye', 'sm') + '<span>' + R.escHtml(R.t('review_btn')) + '</span></button>' +
      '    <button type="button" class="btn btn-secondary" id="res-retake-btn">' + R.icon('rotateCcw', 'sm') + '<span>' + R.escHtml(R.t('btn_retake')) + '</span></button>' +
      '    <button type="button" class="btn btn-ghost" id="res-home-btn">' + R.escHtml(R.t('btn_back_home')) + '</button>' +
      '  </div>' +
      '</section>' +
      (breakdownHtml ? '<section class="surface-card"><h3 class="section-heading"><span>' + R.escHtml(R.t('res_category_breakdown')) + '</span></h3>' + breakdownHtml + '</section>' : '');

    document.getElementById('res-share-btn')?.addEventListener('click', function () {
      R.openResultShareModal(fin, ticketNum, catName);
    });
    document.getElementById('res-review-btn')?.addEventListener('click', function () {
      R.openSessionReviewModal(fin.session_id);
    });
    document.getElementById('res-retake-btn')?.addEventListener('click', function () {
      R.startSession({ session_type: fin.session_type, ticket_number: ticketNum, category_id: fin.category_id });
    });
    document.getElementById('res-home-btn')?.addEventListener('click', function () {
      R.navigateTo('home');
    });
  };

  R.openSessionReviewModal = async function (sessionId) {
    const body = document.getElementById('session-review-body');
    if (!body) return;
    body.innerHTML = '<div class="skeleton-block" style="height:120px;"></div>';
    R.openModal('session-review-modal');

    try {
      const data = await R.api('/api/session/' + encodeURIComponent(sessionId) + '/review?lang=' + R.state.lang);
      const allItems = data.items || [];
      R.state.reviewFilter = 'all';

      function renderReviewList() {
        const filter = R.state.reviewFilter || 'all';
        const wrongCount = allItems.filter(function (x) { return x.is_correct === false; }).length;
        const shown = filter === 'mistakes' ? allItems.filter(function (x) { return x.is_correct === false; }) : allItems;

        const filterBar =
          '<div class="filter-chip-row" style="margin-bottom:4px;">' +
          '  <button type="button" class="filter-chip ' + (filter === 'all' ? 'active' : '') + '" data-rev-filter="all">' + R.escHtml(R.t('filter_all')) + ' (' + allItems.length + ')</button>' +
          '  <button type="button" class="filter-chip ' + (filter === 'mistakes' ? 'active' : '') + '" data-rev-filter="mistakes">' + R.escHtml(R.t('review_filter_mistakes')) + ' (' + wrongCount + ')</button>' +
          '</div>';

        const listHtml = !shown.length
          ? '<div class="surface-card empty-state-box"><strong>' + R.escHtml(R.t('mistakes_zero_title')) + '</strong></div>'
          : shown.map(function (it) {
              const tag = it.selected_key === null
                ? '<span class="badge-pill badge-neutral">' + R.escHtml(R.t('review_skipped_tag')) + '</span>'
                : (it.is_correct
                  ? '<span class="badge-pill badge-emerald">' + R.escHtml(R.t('review_correct_tag')) + '</span>'
                  : '<span class="badge-pill badge-rose">' + R.escHtml(R.t('review_wrong_tag')) + '</span>');
              const provHtml = typeof R.renderProvenanceBadge === 'function' ? R.renderProvenanceBadge(it, it.canonical_id) : '';

              return '<div class="surface-card">' +
                '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:8px;">' +
                '  <span class="font-mono" style="font-weight:700;font-size:12.5px;">#' + it.index + ' • ' + R.escHtml(it.category_name || '') + '</span>' +
                tag +
                '</div>' +
                (it.image_url ? '<div class="quiz-media-frame" style="margin-bottom:8px;min-height:120px;max-height:190px;"><img src="' + R.escHtml(it.image_url) + '" alt="" loading="lazy" onerror="R.handleImgError(this)" onload="R.handleImgLoad(this)"></div>' : '') +
                '<p style="font-weight:700;font-size:13.5px;margin-bottom:8px;">' + R.escHtml(it.question_text) + '</p>' +
                '<div style="font-size:12.5px;color:var(--text-secondary);margin-bottom:6px;">' +
                (it.selected_key ? R.escHtml(R.t('ticket_in_progress')) + ': <b>' + R.escHtml(it.selected_key) + '</b> • ' : '') +
                R.escHtml(R.t('saved_correct_answer_label')) + ' <b style="color:var(--color-emerald);">' + R.escHtml(it.correct_option_key) + ' — ' + R.escHtml(it.correct_answer_text || '') + '</b>' +
                '</div>' +
                provHtml +
                (it.explanation ? '<p style="font-size:12px;color:var(--text-muted);margin-bottom:8px;">' + R.escHtml(it.explanation) + '</p>' : '') +
                '<button type="button" class="btn btn-sm btn-secondary" data-rev-ai="' + it.index + '">' + R.icon('sparkles', 'xs') + ' ' + R.escHtml(R.t('btn_ask_ai_question')) + '</button>' +
                '</div>';
            }).join('');

        body.innerHTML = filterBar + listHtml;

        body.querySelectorAll('[data-rev-filter]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            R.state.reviewFilter = btn.dataset.revFilter;
            renderReviewList();
          });
        });

        body.querySelectorAll('[data-open-law-ch]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            R.closeModal('session-review-modal');
            if (typeof R.openLawModal === 'function') {
              R.openLawModal(Number(btn.dataset.openLawCh) || null);
            }
          });
        });

        body.querySelectorAll('[data-rev-ai]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            const item = allItems.find(function (x) { return String(x.index) === btn.dataset.revAi; });
            if (item) {
              R.closeModal('session-review-modal');
              R.askAiAboutQuestion(item, item.selected_key, item.is_correct);
            }
          });
        });
      }

      renderReviewList();
    } catch (err) {
      body.innerHTML = '<p style="color:var(--color-rose);">' + R.escHtml(err.message) + '</p>';
    }
  };

  // ==============================================================================
  // Universal Result Sharing & Story Canvas Generator Engine
  // ==============================================================================
  function roundRect(ctx, x, y, width, height, radius, fill, stroke) {
    if (typeof radius === 'number') {
      radius = { tl: radius, tr: radius, br: radius, bl: radius };
    }
    ctx.beginPath();
    ctx.moveTo(x + radius.tl, y);
    ctx.lineTo(x + width - radius.tr, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + radius.tr);
    ctx.lineTo(x + width, y + height - radius.br);
    ctx.quadraticCurveTo(x + width, y + height, x + width - radius.br, y + height);
    ctx.lineTo(x + radius.bl, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - radius.bl);
    ctx.lineTo(x, y + radius.tl);
    ctx.quadraticCurveTo(x, y, x + radius.tl, y);
    ctx.closePath();
    if (fill) ctx.fill();
    if (stroke) ctx.stroke();
  }

  function downloadCanvasImage(canvas, filename) {
    try {
      const link = document.createElement('a');
      link.download = filename || 'rully_natija.png';
      link.href = canvas.toDataURL('image/png');
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (e) {}
  }

  function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
    const words = String(text || '').split(' ');
    let line = '';
    let curY = y;
    for (let n = 0; n < words.length; n++) {
      const testLine = line + words[n] + ' ';
      const metrics = ctx.measureText(testLine);
      if (metrics.width > maxWidth && n > 0) {
        ctx.fillText(line.trim(), x, curY);
        line = words[n] + ' ';
        curY += lineHeight;
      } else {
        line = testLine;
      }
    }
    ctx.fillText(line.trim(), x, curY);
  }

  R.getTestModeLabel = function (type, ticketNum, catName) {
    const rawType = String(type || '').toUpperCase().trim();

    // Check if type itself contains ticket number or if ticketNum is provided
    let num = ticketNum;
    if (!num) {
      const match = rawType.match(/\d+/);
      if (match) num = match[0];
    }

    if (rawType === 'BILET' || rawType.startsWith('TICKET') || (num && (rawType.includes('BILET') || rawType.includes('TICKET')))) {
      return num ? num + '-bilet' : (R.t('tab_tickets') || 'Bilet');
    }

    if (rawType === 'EXAM' || rawType === 'OFFICIAL' || rawType.includes('EXAM')) {
      return 'Rasmiy Davlat Imtihoni';
    }

    if (rawType === 'MISTAKES' || rawType.includes('MISTAKE') || rawType.includes('XATO')) {
      return 'Xatolar ustida ishlash';
    }

    if (rawType === 'CATEGORY' || rawType === 'TOPIC' || catName) {
      if (catName && typeof catName === 'string' && catName.trim()) {
        const cleanCat = catName.trim();
        if (!cleanCat.startsWith('CAT_') && !cleanCat.startsWith('VMQ_') && cleanCat !== '0') {
          return 'Mavzuli: ' + cleanCat;
        }
      }
      return 'Mavzuli test';
    }

    if (rawType === 'ADAPTIVE' || rawType.includes('ADAPT')) {
      return 'Moslashuvchan mashq';
    }

    if (rawType === 'SRS' || rawType.includes('SRS')) {
      return 'Xotira mashqi (SRS)';
    }

    if (num && !rawType.includes('CUSTOM')) {
      return num + '-bilet';
    }

    return 'Aralash test';
  };

  R.getSafeUserName = function () {
    const u = R.state.user || {};
    if (u.first_name && u.first_name.trim()) return u.first_name.trim();
    if (u.username && u.username.trim()) return '@' + u.username.trim();
    return 'RULLY Talabgori';
  };

  function generateShareText(data) {
    const trophy = data.passed ? '🏆' : '🎯';
    const statusLine = data.passed ? '✅ Imtihon muvaffaqiyatli topshirildi!' : '🔄 Qayta tayyorgarlik jarayonida';
    const mins = Math.floor(data.timeElapsedSeconds / 60);
    const secs = Math.floor(data.timeElapsedSeconds % 60);
    const timeStr = mins + ':' + String(secs).padStart(2, '0');

    return (
      '🚗 RULLY — AVTOTEST NATIJASI\n\n' +
      trophy + ' ' + data.userName + ' testni yakunladi!\n\n' +
      '📌 Test turi: ' + data.modeLabel + '\n' +
      '📊 Natija: ' + data.score + ' / ' + data.total + ' (' + data.percentage.toFixed(0) + '%)\n' +
      '✅ To‘g‘ri javoblar: ' + data.score + ' ta\n' +
      '❌ Xatolar: ' + data.incorrect + ' ta\n' +
      '⏱ Sarflangan vaqt: ' + timeStr + '\n' +
      statusLine + '\n\n' +
      'Sen ham o‘z bilimingni sinab ko‘r! 🚗\n' +
      data.shareLink
    );
  }

  /**
   * Smooth 3D Marketing Result Card Generator (Viral Instagram/Telegram Story)
   * Resolution: 1080 x 1920 (9:16 Full HD Master)
   * Telegram Story safe zones: top 180px and bottom 220px strictly honored.
   * Aesthetic: Smooth glassmorphism, 3D golden trophy / speedster, zero bureaucratic text.
   */
function draw3DCircleBadge(ctx, cx, cy, r, gradColors, iconSymbol, iconColor) {
    ctx.save();
    ctx.shadowColor = gradColors[0];
    ctx.shadowBlur = 10;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 3;

    const grad = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    grad.addColorStop(0, gradColors[0]);
    grad.addColorStop(1, gradColors[1]);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.font = '800 ' + Math.round(r * 1.1) + 'px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = iconColor || '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(iconSymbol, cx, cy + 1);
    ctx.restore();
  }

  function draw3DStar(ctx, x, y, r, innerColor, outerColor) {
    ctx.save();
    const grad = ctx.createRadialGradient(x, y, 1, x, y, r);
    grad.addColorStop(0, innerColor);
    grad.addColorStop(0.5, outerColor);
    grad.addColorStop(1, 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = grad;

    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const angle = (i * Math.PI) / 2;
      ctx.lineTo(x + Math.cos(angle) * r, y + Math.sin(angle) * r);
      const midAngle = angle + Math.PI / 4;
      ctx.lineTo(x + Math.cos(midAngle) * (r * 0.28), y + Math.sin(midAngle) * (r * 0.28));
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function draw3DTrophy(ctx, cx, cy, scale) {
    ctx.save();
    // 1. Ambient Gold Radiance
    const glow = ctx.createRadialGradient(cx, cy, 10 * scale, cx, cy, 180 * scale);
    glow.addColorStop(0, 'rgba(251, 191, 36, 0.45)');
    glow.addColorStop(0.5, 'rgba(245, 158, 11, 0.15)');
    glow.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, 180 * scale, 0, Math.PI * 2);
    ctx.fill();

    // 2. Pedestal / Base
    const baseGrad = ctx.createLinearGradient(cx - 70 * scale, cy + 90 * scale, cx + 70 * scale, cy + 130 * scale);
    baseGrad.addColorStop(0, '#78350F');
    baseGrad.addColorStop(0.3, '#D97706');
    baseGrad.addColorStop(0.5, '#FDE68A');
    baseGrad.addColorStop(0.7, '#D97706');
    baseGrad.addColorStop(1, '#451A03');
    ctx.fillStyle = baseGrad;

    roundRect(ctx, cx - 70 * scale, cy + 95 * scale, 140 * scale, 26 * scale, 8 * scale, true, false);
    roundRect(ctx, cx - 50 * scale, cy + 78 * scale, 100 * scale, 20 * scale, 5 * scale, true, false);

    // Stem
    const stemGrad = ctx.createLinearGradient(cx - 15 * scale, cy + 50 * scale, cx + 15 * scale, cy + 82 * scale);
    stemGrad.addColorStop(0, '#B45309');
    stemGrad.addColorStop(0.5, '#FCD34D');
    stemGrad.addColorStop(1, '#78350F');
    ctx.fillStyle = stemGrad;
    ctx.beginPath();
    ctx.moveTo(cx - 14 * scale, cy + 50 * scale);
    ctx.lineTo(cx + 14 * scale, cy + 50 * scale);
    ctx.lineTo(cx + 20 * scale, cy + 80 * scale);
    ctx.lineTo(cx - 20 * scale, cy + 80 * scale);
    ctx.closePath();
    ctx.fill();

    // 3. Handles (Left & Right 3D sculpted ears)
    ctx.lineWidth = 14 * scale;
    ctx.strokeStyle = '#F59E0B';
    ctx.beginPath();
    ctx.moveTo(cx - 45 * scale, cy - 25 * scale);
    ctx.bezierCurveTo(cx - 100 * scale, cy - 35 * scale, cx - 110 * scale, cy + 25 * scale, cx - 35 * scale, cy + 35 * scale);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx + 45 * scale, cy - 25 * scale);
    ctx.bezierCurveTo(cx + 100 * scale, cy - 35 * scale, cx + 110 * scale, cy + 25 * scale, cx + 35 * scale, cy + 35 * scale);
    ctx.stroke();

    // Handle specular highlights
    ctx.lineWidth = 3 * scale;
    ctx.strokeStyle = '#FEF3C7';
    ctx.beginPath();
    ctx.arc(cx - 68 * scale, cy + 2 * scale, 22 * scale, Math.PI * 0.7, Math.PI * 1.3);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx + 68 * scale, cy + 2 * scale, 22 * scale, -Math.PI * 0.3, Math.PI * 0.3);
    ctx.stroke();

    // 4. Cup Main Body (Chalice)
    const cupGrad = ctx.createLinearGradient(cx - 65 * scale, cy - 50 * scale, cx + 65 * scale, cy + 50 * scale);
    cupGrad.addColorStop(0, '#D97706');
    cupGrad.addColorStop(0.18, '#F59E0B');
    cupGrad.addColorStop(0.42, '#FFFBEB'); // Specular highlight sheen
    cupGrad.addColorStop(0.68, '#F59E0B');
    cupGrad.addColorStop(1, '#92400E');
    ctx.fillStyle = cupGrad;

    ctx.beginPath();
    ctx.moveTo(cx - 65 * scale, cy - 40 * scale);
    ctx.bezierCurveTo(cx - 65 * scale, cy + 35 * scale, cx - 32 * scale, cy + 55 * scale, cx, cy + 55 * scale);
    ctx.bezierCurveTo(cx + 32 * scale, cy + 55 * scale, cx + 65 * scale, cy + 35 * scale, cx + 65 * scale, cy - 40 * scale);
    ctx.closePath();
    ctx.fill();

    // Cup Rim (Top Ellipse)
    const rimGrad = ctx.createLinearGradient(cx - 65 * scale, cy - 40 * scale, cx + 65 * scale, cy - 40 * scale);
    rimGrad.addColorStop(0, '#B45309');
    rimGrad.addColorStop(0.5, '#FFFBEB');
    rimGrad.addColorStop(1, '#92400E');
    ctx.fillStyle = rimGrad;
    ctx.beginPath();
    ctx.ellipse(cx, cy - 40 * scale, 65 * scale, 15 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Cup Inner Shadow Opening
    ctx.fillStyle = '#78350F';
    ctx.beginPath();
    ctx.ellipse(cx, cy - 40 * scale, 56 * scale, 11 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    // 5. 3D Star Badge on the Cup
    draw3DStar(ctx, cx, cy - 2 * scale, 22 * scale, '#FFFFFF', '#FDE68A');

    // 6. Sparkles / Floating 3D Stars
    draw3DStar(ctx, cx - 120 * scale, cy - 55 * scale, 16 * scale, '#FFFFFF', '#FCD34D');
    draw3DStar(ctx, cx + 125 * scale, cy - 25 * scale, 18 * scale, '#FFFFFF', '#FCD34D');
    draw3DStar(ctx, cx - 85 * scale, cy + 65 * scale, 11 * scale, '#FFFFFF', '#FEF3C7');
    draw3DStar(ctx, cx + 95 * scale, cy + 72 * scale, 12 * scale, '#FFFFFF', '#FEF3C7');

    ctx.restore();
  }

  function draw3DSportsCar(ctx, cx, cy, scale) {
    ctx.save();
    // Ambient Speed Glow & Underglow
    const underglow = ctx.createRadialGradient(cx, cy + 30 * scale, 20 * scale, cx, cy + 30 * scale, 150 * scale);
    underglow.addColorStop(0, 'rgba(56, 189, 248, 0.55)');
    underglow.addColorStop(0.5, 'rgba(14, 165, 233, 0.15)');
    underglow.addColorStop(1, 'rgba(14, 165, 233, 0)');
    ctx.fillStyle = underglow;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 34 * scale, 130 * scale, 28 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Speed Lines behind car
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = 2 * scale;
    ctx.beginPath();
    ctx.moveTo(cx - 150 * scale, cy + 10 * scale); ctx.lineTo(cx - 85 * scale, cy + 10 * scale);
    ctx.moveTo(cx - 170 * scale, cy + 22 * scale); ctx.lineTo(cx - 95 * scale, cy + 22 * scale);
    ctx.moveTo(cx - 130 * scale, cy - 2 * scale); ctx.lineTo(cx - 75 * scale, cy - 2 * scale);
    ctx.stroke();

    // Sleek Aerodynamic Car Body
    const carGrad = ctx.createLinearGradient(cx - 110 * scale, cy - 30 * scale, cx + 110 * scale, cy + 35 * scale);
    carGrad.addColorStop(0, '#0369A1');
    carGrad.addColorStop(0.2, '#0EA5E9');
    carGrad.addColorStop(0.45, '#E0F2FE'); // Metallic sheen highlight
    carGrad.addColorStop(0.7, '#0284C7');
    carGrad.addColorStop(1, '#0C4A6E');
    ctx.fillStyle = carGrad;

    ctx.beginPath();
    ctx.moveTo(cx - 105 * scale, cy + 28 * scale);
    ctx.bezierCurveTo(cx - 115 * scale, cy + 22 * scale, cx - 110 * scale, cy + 8 * scale, cx - 80 * scale, cy + 4 * scale);
    ctx.bezierCurveTo(cx - 55 * scale, cy + 4 * scale, cx - 40 * scale, cy - 26 * scale, cx + 10 * scale, cy - 26 * scale);
    ctx.bezierCurveTo(cx + 55 * scale, cy - 26 * scale, cx + 78 * scale, cy + 4 * scale, cx + 110 * scale, cy + 12 * scale);
    ctx.bezierCurveTo(cx + 122 * scale, cy + 18 * scale, cx + 118 * scale, cy + 28 * scale, cx + 105 * scale, cy + 28 * scale);
    ctx.closePath();
    ctx.fill();

    // Windshield Glass with Gloss Reflection
    const glassGrad = ctx.createLinearGradient(cx - 35 * scale, cy - 24 * scale, cx + 45 * scale, cy + 4 * scale);
    glassGrad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
    glassGrad.addColorStop(0.4, 'rgba(56, 189, 248, 0.7)');
    glassGrad.addColorStop(1, 'rgba(12, 74, 110, 0.9)');
    ctx.fillStyle = glassGrad;
    ctx.beginPath();
    ctx.moveTo(cx - 35 * scale, cy + 3 * scale);
    ctx.lineTo(cx - 24 * scale, cy - 20 * scale);
    ctx.lineTo(cx + 25 * scale, cy - 20 * scale);
    ctx.lineTo(cx + 58 * scale, cy + 3 * scale);
    ctx.closePath();
    ctx.fill();

    // Wheels with Neon Alloy Rims
    function drawWheel(wx, wy) {
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(wx, wy, 20 * scale, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 3.5 * scale;
      ctx.beginPath();
      ctx.arc(wx, wy, 15 * scale, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#E0F2FE';
      ctx.beginPath();
      ctx.arc(wx, wy, 5 * scale, 0, Math.PI * 2);
      ctx.fill();
    }

    drawWheel(cx - 65 * scale, cy + 28 * scale);
    drawWheel(cx + 70 * scale, cy + 28 * scale);

    // Glowing Laser Headlight
    ctx.fillStyle = '#FDE047';
    ctx.shadowColor = '#FDE047';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.ellipse(cx + 108 * scale, cy + 16 * scale, 9 * scale, 5 * scale, 0.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  R.generateShareCardCanvas = function (data) {
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1920;
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;

    const pct = Math.max(0, Math.min(100, Number(data.percentage || 0)));
    const isPassed = Boolean(data.passed);
    const isHigh = pct >= 90 || isPassed;

    // 1. Deep Midnight Base Background
    const bgGrad = ctx.createLinearGradient(0, 0, 1080, 1920);
    bgGrad.addColorStop(0, '#070A12');
    bgGrad.addColorStop(0.5, '#0B1120');
    bgGrad.addColorStop(1, '#05070D');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 1080, 1920);

    // 2. Multi-Layer Atmospheric 3D Glow Orbs
    const orb1 = ctx.createRadialGradient(980, 250, 20, 980, 250, 450);
    orb1.addColorStop(0, 'rgba(99, 102, 241, 0.28)');
    orb1.addColorStop(1, 'rgba(99, 102, 241, 0)');
    ctx.fillStyle = orb1;
    ctx.beginPath();
    ctx.arc(980, 250, 450, 0, Math.PI * 2);
    ctx.fill();

    const orb2 = ctx.createRadialGradient(200, 700, 20, 200, 700, 500);
    orb2.addColorStop(0, isHigh ? 'rgba(16, 185, 129, 0.25)' : 'rgba(56, 189, 248, 0.25)');
    orb2.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = orb2;
    ctx.beginPath();
    ctx.arc(200, 700, 500, 0, Math.PI * 2);
    ctx.fill();

    // 3. Central Master Glass Container (Clean 44px radius)
    const cardX = 60;
    const cardY = 210;
    const cardW = 960;
    const cardH = 1460;

    const glassGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
    glassGrad.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
    glassGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.03)');
    glassGrad.addColorStop(1, 'rgba(15, 23, 42, 0.70)');
    ctx.fillStyle = glassGrad;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, cardX, cardY, cardW, cardH, 44, true, true);

    // 4. Header Bar
    // Brand Mark
    ctx.fillStyle = '#10B981';
    ctx.shadowColor = '#10B981';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(110, 275, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;

    ctx.font = '800 32px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('RULLY', 128, 275);

    // Clean Mode Pill Badge
    const modeText = String(data.modeLabel || 'Aralash test');
    ctx.font = '700 18px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    const pillW = ctx.measureText(modeText).width + 36;
    const pillX = cardX + cardW - 50 - pillW;
    const pillY = 255;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
    ctx.lineWidth = 1;
    roundRect(ctx, pillX, pillY, pillW, 40, 20, true, true);

    ctx.fillStyle = '#38BDF8';
    ctx.textAlign = 'center';
    ctx.fillText(modeText, pillX + pillW / 2, pillY + 20);

    // 5. Candidate Name with 3D Verified Badge
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 42px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#F8FAFC';
    const nameStr = String(data.userName || 'Foydalanuvchi');
    const nameW = ctx.measureText(nameStr).width;
    ctx.fillText(nameStr, 540 - 18, 360);
    // Draw 3D Verified Badge
    draw3DCircleBadge(ctx, 540 + nameW / 2 + 6, 360, 14, ['#0284C7', '#0369A1'], '✓', '#FFFFFF');

    // 6. 3D Visual Centerpiece
    if (isHigh) {
      draw3DTrophy(ctx, 540, 600, 1.35);
    } else {
      draw3DSportsCar(ctx, 540, 600, 1.4);
    }

    // 7. Giant Score & Status Badge
    const pctStr = pct.toFixed(0) + '%';
    ctx.font = '900 130px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(pctStr, 540, 830);

    // Status Badge Pill
    let statusBadge = '🏆 A‘LO NATIJA — IMTIHON TOPSHIRILDI!';
    if (pct >= 100) {
      statusBadge = '★ MUKAMMAL NATIJA — 100% TAYYOR!';
    } else if (pct < 70) {
      statusBadge = '🎯 MASHQ QILINDI — DAVOM ETAMIZ!';
    } else if (pct < 90) {
      statusBadge = '⚡ YAXSHI NATIJA — OZ QOLDI!';
    }

    ctx.font = '800 20px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    const badgeW = ctx.measureText(statusBadge).width + 48;
    const badgeX = 540 - badgeW / 2;
    const badgeY = 965;
    const bGrad = ctx.createLinearGradient(badgeX, badgeY, badgeX + badgeW, badgeY + 48);
    bGrad.addColorStop(0, isHigh ? 'rgba(16, 185, 129, 0.25)' : 'rgba(56, 189, 248, 0.25)');
    bGrad.addColorStop(1, isHigh ? 'rgba(5, 150, 105, 0.35)' : 'rgba(14, 165, 233, 0.35)');
    ctx.fillStyle = bGrad;
    ctx.strokeStyle = isHigh ? '#10B981' : '#38BDF8';
    ctx.lineWidth = 1.5;
    roundRect(ctx, badgeX, badgeY, badgeW, 48, 24, true, true);

    ctx.fillStyle = isHigh ? '#34D399' : '#7DD3FC';
    ctx.fillText(statusBadge, 540, badgeY + 14);

    // 8. 3 Floating Glass Metric Cards (Width: 270px each)
    const mins = Math.floor(Number(data.timeElapsedSeconds || 0) / 60);
    const secs = Math.floor(Number(data.timeElapsedSeconds || 0) % 60);
    const timeStr = mins + ':' + String(secs).padStart(2, '0');

    const cardMetrics = [
      { badgeColors: ['#10B981', '#059669'], icon: '✓', val: (data.score || 0) + ' ta', label: 'To‘g‘ri javob', color: '#10B981' },
      { badgeColors: data.incorrect > 0 ? ['#F43F5E', '#BE123C'] : ['#64748B', '#475569'], icon: '✕', val: (data.incorrect || 0) + ' ta', label: 'Xatolar', color: data.incorrect > 0 ? '#F43F5E' : '#94A3B8' },
      { badgeColors: ['#0284C7', '#0369A1'], icon: '⏱', val: timeStr, label: 'Sarflangan vaqt', color: '#38BDF8' }
    ];
    const mY = 1060;
    const mW = 270;
    const mH = 145;
    const gap = 25;
    const startX = cardX + (cardW - (mW * 3 + gap * 2)) / 2;

    cardMetrics.forEach(function (m, idx) {
      const mx = startX + idx * (mW + gap);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
      ctx.lineWidth = 1;
      roundRect(ctx, mx, mY, mW, mH, 24, true, true);

      // Draw crisp 3D vector circle badge instead of dim emoji
      draw3DCircleBadge(ctx, mx + mW / 2, mY + 34, 16, m.badgeColors, m.icon, '#FFFFFF');

      ctx.font = '800 32px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
      ctx.fillStyle = m.color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(m.val, mx + mW / 2, mY + 64);

      ctx.font = '600 14px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
      ctx.fillStyle = '#94A3B8';
      ctx.fillText(m.label, mx + mW / 2, mY + 106);
    });

    // 9. Smooth Progress Capsule
    const barX = cardX + 50;
    const barY = 1245;
    const barW = cardW - 100;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    roundRect(ctx, barX, barY, barW, 12, 6, true, false);

    const fillW = Math.max(0, Math.min(barW, (pct / 100) * barW));
    if (fillW > 0) {
      const fillGrad = ctx.createLinearGradient(barX, barY, barX + fillW, barY);
      fillGrad.addColorStop(0, '#10B981');
      fillGrad.addColorStop(1, '#38BDF8');
      ctx.fillStyle = fillGrad;
      roundRect(ctx, barX, barY, fillW, 12, 6, true, false);
    }

    // 10. High-Converting Viral Marketing Container
    const ctaY = 1295;
    const ctaH = 330;
    const ctaGrad = ctx.createLinearGradient(cardX + 40, ctaY, cardX + cardW - 40, ctaY + ctaH);
    ctaGrad.addColorStop(0, 'rgba(15, 23, 42, 0.85)');
    ctaGrad.addColorStop(1, 'rgba(8, 12, 22, 0.95)');
    ctx.fillStyle = ctaGrad;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, cardX + 40, ctaY, cardW - 80, ctaH, 32, true, true);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = '800 28px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('Sen ham o‘z bilimingni sinab ko‘r! 🚗', 540, ctaY + 45);

    ctx.font = '500 18px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#94A3B8';
    ctx.fillText('67 ta rasmiy bilet, mavzular va bepul AI Ustoz', 540, ctaY + 95);

    // Glowing Viral Action Button
    const btnW = 540;
    const btnH = 68;
    const btnX = 540 - btnW / 2;
    const btnY = ctaY + 160;
    const btnGrad = ctx.createLinearGradient(btnX, btnY, btnX + btnW, btnY);
    btnGrad.addColorStop(0, '#10B981');
    btnGrad.addColorStop(0.5, '#059669');
    btnGrad.addColorStop(1, '#0284C7');
    ctx.fillStyle = btnGrad;
    roundRect(ctx, btnX, btnY, btnW, btnH, 34, true, false);

    ctx.font = '800 24px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('👉 Telegram: @rully_uz_bot', 540, btnY + 22);

    return canvas;
  };


  R.openResultShareModal = async function (fin, ticketNum, catName) {
    const modal = document.getElementById('result-share-modal');
    const body = document.getElementById('result-share-modal-body');
    if (!modal || !body) return;

    const modeLabel = R.getTestModeLabel(fin.session_type, ticketNum || fin.ticket_number, catName || fin.category_name);

    const data = {
      sessionId: fin.session_id,
      sessionType: fin.session_type,
      modeLabel: modeLabel,
      score: Number(fin.correct_count || 0),
      total: Number(fin.total_questions || 0),
      incorrect: Number(fin.incorrect_count || 0),
      unanswered: Number(fin.unanswered_count || 0),
      percentage: Number(fin.percentage || 0),
      passed: Boolean(fin.passed),
      timeElapsedSeconds: Number(fin.time_elapsed_seconds || 0),
      userName: R.getSafeUserName(),
      dateStr: new Date().toLocaleDateString('uz-UZ'),
      shareLink: 'https://t.me/rully_uz_bot?start=res_' + encodeURIComponent(fin.session_id || 'exam')
    };

    body.innerHTML =
      '<div style="text-align:center;padding:6px 0;">' +
      '  <div id="share-card-container" style="position:relative;margin-bottom:14px;border-radius:14px;overflow:hidden;box-shadow:0 8px 24px rgba(0,0,0,0.45);">' +
      '    <div class="skeleton-block" style="height:260px;width:100%;border-radius:14px;"></div>' +
      '  </div>' +
      '  <div style="display:flex;flex-direction:column;gap:8px;">' +
      '    <button type="button" class="btn btn-primary" id="share-story-action-btn" style="background:linear-gradient(135deg, #a855f7 0%, #6366f1 100%);color:#fff;border:none;font-weight:700;display:flex;align-items:center;justify-content:center;gap:8px;padding:12px;font-size:14px;box-shadow:0 4px 14px rgba(168,85,247,0.35);cursor:pointer;">' +
      '      ' + R.icon('sparkles', 'sm') + ' <span>' + R.escHtml(R.t('share_btn_story') || 'Telegram Story ga ulashish') + '</span>' +
      '    </button>' +
      '    <button type="button" class="btn btn-primary" id="share-tg-action-btn" style="background:linear-gradient(135deg, #0ea5e9 0%, #0284c7 100%);color:#fff;border:none;font-weight:700;display:flex;align-items:center;justify-content:center;gap:8px;padding:12px;font-size:14px;box-shadow:0 4px 14px rgba(14,165,233,0.35);cursor:pointer;">' +
      '      ' + R.icon('send', 'sm') + ' <span>' + R.escHtml(R.t('share_btn_telegram') || 'Do‘stlarga yuborish') + '</span>' +
      '    </button>' +
      '    <div style="display:flex;gap:8px;">' +
      '      <button type="button" class="btn btn-secondary" id="share-download-action-btn" style="flex:1;display:flex;align-items:center;justify-content:center;gap:6px;font-size:12.5px;padding:10px;cursor:pointer;">' +
      '        ' + R.icon('download', 'xs') + ' <span>' + R.escHtml(R.t('share_btn_download') || 'Rasmni yuklab olish') + '</span>' +
      '      </button>' +
      '      <button type="button" class="btn btn-secondary" id="share-copy-action-btn" style="flex:1;display:flex;align-items:center;justify-content:center;gap:6px;font-size:12.5px;padding:10px;cursor:pointer;">' +
      '        ' + R.icon('copy', 'xs') + ' <span>' + R.escHtml(R.t('share_btn_copy') || 'Nusxa olish') + '</span>' +
      '      </button>' +
      '    </div>' +
      '  </div>' +
      '</div>';

    R.openModal('result-share-modal');

    // Generate Canvas offscreen and insert as responsive image preview
    const canvas = R.generateShareCardCanvas(data);
    const dataUrl = canvas.toDataURL('image/png');
    const container = body.querySelector('#share-card-container');
    if (container) {
      container.innerHTML = '<img src="' + dataUrl + '" alt="RULLY Result Card" style="width:100%;max-height:340px;object-fit:contain;display:block;margin:0 auto;border-radius:12px;">';
    }

    // Button 1: Telegram Story
    const storyBtn = body.querySelector('#share-story-action-btn');
    if (storyBtn) {
      storyBtn.addEventListener('click', async function () {
        const origText = storyBtn.innerHTML;
        storyBtn.innerHTML = '<span>' + R.escHtml(R.t('share_generating_card') || 'Tayyorlanmoqda...') + '</span>';
        storyBtn.disabled = true;

        try {
          const tg = window.Telegram && window.Telegram.WebApp;
          const uploadRes = await R.api('/api/share/upload-card', {
            method: 'POST',
            body: {
              session_id: data.sessionId,
              image_data: dataUrl,
              format: 'story_9_16'
            }
          });

          if (uploadRes && uploadRes.ok && uploadRes.image_url) {
            const publicImageUrl = window.location.origin + uploadRes.image_url;
            if (tg && typeof tg.shareToStory === 'function' && tg.isVersionAtLeast && tg.isVersionAtLeast('7.8')) {
              tg.shareToStory(publicImageUrl, {
                text: '🚗 RULLY 3.0 bilan haydovchilik imtihoniga tayyorlandim! Natijam: ' + data.score + '/' + data.total + ' (' + data.percentage.toFixed(0) + '%)',
                widget_link: {
                  url: data.shareLink,
                  name: 'RULLY da sinash'
                }
              });
              R.closeModal('result-share-modal');
            } else {
              downloadCanvasImage(canvas, 'rully_story_' + (data.sessionId || 'result') + '.png');
              R.showToast(R.t('share_story_not_supported') || 'Rasm yuklab olindi! Story ga joylashingiz mumkin.');
            }
          } else {
            downloadCanvasImage(canvas, 'rully_story_' + (data.sessionId || 'result') + '.png');
            R.showToast(R.t('share_toast_downloaded') || 'Natija kartochkasi yuklab olindi!');
          }
        } catch (e) {
          downloadCanvasImage(canvas, 'rully_story_' + (data.sessionId || 'result') + '.png');
          R.showToast(R.t('share_toast_downloaded') || 'Natija kartochkasi yuklab olindi!');
        } finally {
          storyBtn.innerHTML = origText;
          storyBtn.disabled = false;
        }
      });
    }

    // Button 2: Direct Telegram Share
    const tgBtn = body.querySelector('#share-tg-action-btn');
    if (tgBtn) {
      tgBtn.addEventListener('click', function () {
        const text = generateShareText(data);
        const url = 'https://t.me/share/url?url=' + encodeURIComponent(data.shareLink) + '&text=' + encodeURIComponent(text);
        const tg = window.Telegram && window.Telegram.WebApp;
        if (tg && typeof tg.openTelegramLink === 'function') {
          tg.openTelegramLink(url);
        } else if (tg && typeof tg.openLink === 'function') {
          tg.openLink(url);
        } else {
          window.open(url, '_blank');
        }
      });
    }

    // Button 3: Download Image
    const downBtn = body.querySelector('#share-download-action-btn');
    if (downBtn) {
      downBtn.addEventListener('click', function () {
        downloadCanvasImage(canvas, 'rully_natija_' + (data.sessionId || 'result') + '.png');
        R.showToast(R.t('share_toast_downloaded') || 'Natija kartochkasi yuklab olindi!');
      });
    }

    // Button 4: Copy Text
    const copyBtn = body.querySelector('#share-copy-action-btn');
    if (copyBtn) {
      copyBtn.addEventListener('click', async function () {
        const text = generateShareText(data);
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(text);
          } else {
            const ta = document.createElement('textarea');
            ta.value = text;
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            document.body.removeChild(ta);
          }
          R.showToast(R.t('share_toast_copied') || 'Natija matni xotiraga nusxalandi!');
        } catch (e) {
          R.showToast(R.t('share_toast_copied') || 'Nusxa olindi!');
        }
      });
    }
  };
})();
