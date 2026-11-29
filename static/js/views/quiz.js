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
   * Premium Editorial Automotive Result Card Generator (Atelier Gran Turismo)
   * Resolution: 1080 x 1920 (9:16 Story format, razor-sharp 2K master)
   * Telegram Story safe zones: top 180px and bottom 220px strictly honored.
   */
  R.generateShareCardCanvas = function (data) {
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1920;
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;

    const pct = Math.max(0, Math.min(100, Number(data.percentage || 0)));
    const isPassed = Boolean(data.passed);

    // Dynamic automotive motivational palette & copy
    let statusBadge = '● TAYYORGARLIK BOSQICHI';
    let statusHeadline = 'Xatolar ustida ishlash vaqti!';
    let statusSub = 'Zaif mavzularni AI Ustoz bilan tahlil qiling va qayta sinang.';
    let primaryAccent = '#F59E0B'; // Amber
    let secondaryAccent = '#FBBF24';
    let glowColor = 'rgba(245, 158, 11, 0.08)';

    if (pct >= 100) {
      statusBadge = '★ MUKAMMAL NATIJA';
      statusHeadline = 'Davlat imtihoniga 100% tayyorsiz!';
      statusSub = 'Barcha savol va murakkab chorrahalar xatosiz topshirildi.';
      primaryAccent = '#10B981'; // Emerald
      secondaryAccent = '#34D399';
      glowColor = 'rgba(16, 185, 129, 0.12)';
    } else if (pct >= 90 || isPassed) {
      statusBadge = '✓ IMTIHON TALABIGA JAVOB BERADI';
      statusHeadline = 'A’lo darajadagi bilim va ishonch!';
      statusSub = 'Rasmiy davlat imtihonidan birinchi urinishdayoq o‘tishga tayyorsiz.';
      primaryAccent = '#10B981'; // Emerald
      secondaryAccent = '#34D399';
      glowColor = 'rgba(16, 185, 129, 0.10)';
    } else if (pct >= 75) {
      statusBadge = '⚡ YAXSHI TAYYORGARLIK';
      statusHeadline = 'Yaxshi natija, marraga oz qoldi!';
      statusSub = 'Bir nechta zaif mavzuni mustahkamlab, imtihonga kiring.';
      primaryAccent = '#0EA5E9'; // Electric Sky
      secondaryAccent = '#38BDF8';
      glowColor = 'rgba(14, 165, 233, 0.08)';
    }

    // 1. Base Automotive Obsidian Canvas Gradient
    const bgGrad = ctx.createLinearGradient(0, 0, 0, 1920);
    bgGrad.addColorStop(0, '#06080D');
    bgGrad.addColorStop(0.35, '#0B0F19');
    bgGrad.addColorStop(0.7, '#070A11');
    bgGrad.addColorStop(1, '#040609');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 1080, 1920);

    // 2. Subtle Radial Vignette Glow behind Performance Hero
    const radialGlow = ctx.createRadialGradient(400, 700, 50, 400, 700, 550);
    radialGlow.addColorStop(0, glowColor);
    radialGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = radialGlow;
    ctx.fillRect(0, 300, 1080, 800);

    // 3. Technical CAD Grid Cues & Alignment Brackets (Subtle 0.025 Opacity)
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
    ctx.lineWidth = 1;
    for (let gx = 120; gx < 1080; gx += 120) {
      ctx.beginPath();
      ctx.moveTo(gx, 180);
      ctx.lineTo(gx, 1720);
      ctx.stroke();
    }
    for (let gy = 200; gy < 1720; gy += 140) {
      ctx.beginPath();
      ctx.moveTo(60, gy);
      ctx.lineTo(1020, gy);
      ctx.stroke();
    }

    // Corner Alignment Brackets [ ]
    const bracketSize = 18;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1.5;
    // Top-Left (60, 200)
    ctx.beginPath();
    ctx.moveTo(60, 200 + bracketSize); ctx.lineTo(60, 200); ctx.lineTo(60 + bracketSize, 200);
    ctx.stroke();
    // Top-Right (1020, 200)
    ctx.beginPath();
    ctx.moveTo(1020 - bracketSize, 200); ctx.lineTo(1020, 200); ctx.lineTo(1020, 200 + bracketSize);
    ctx.stroke();
    // Bottom-Left (60, 1680)
    ctx.beginPath();
    ctx.moveTo(60, 1680 - bracketSize); ctx.lineTo(60, 1680); ctx.lineTo(60 + bracketSize, 1680);
    ctx.stroke();
    // Bottom-Right (1020, 1680)
    ctx.beginPath();
    ctx.moveTo(1020 - bracketSize, 1680); ctx.lineTo(1020, 1680); ctx.lineTo(1020, 1680 - bracketSize);
    ctx.stroke();
    ctx.restore();

    // 4. Header Bar (Safe zone starts below y=180)
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(60, 280);
    ctx.lineTo(1020, 280);
    ctx.stroke();

    // Brand Wordmark Left
    ctx.fillStyle = primaryAccent;
    ctx.beginPath();
    ctx.arc(80, 240, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = '800 28px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('RULLY', 96, 240);

    ctx.font = '700 16px "JetBrains Mono", monospace';
    ctx.fillStyle = primaryAccent;
    ctx.fillText('3.0', 198, 240);

    // Right Header Tag
    ctx.textAlign = 'right';
    ctx.font = '700 12px "JetBrains Mono", monospace';
    ctx.fillStyle = '#94A3B8';
    ctx.fillText('HAYDOVCHILIK MALAKA SERTIFIKATI', 1010, 232);

    ctx.font = '500 11px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#475569';
    ctx.fillText('O‘ZBEKISTON YHQ & DAVLAT IMTIHONI', 1010, 252);
    ctx.restore();

    // 5. Candidate Identity & Test Card (y = 310 to y = 470)
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    ctx.font = '700 12px "JetBrains Mono", monospace';
    ctx.fillStyle = '#64748B';
    ctx.fillText('TALABGOR / CANDIDATE', 70, 316);

    ctx.font = '800 44px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#F8FAFC';
    ctx.fillText(data.userName || 'Foydalanuvchi', 70, 342);

    // Clean Human-Readable Test Pill Badge
    const testModeText = String(data.modeLabel || 'Aralash test');
    ctx.font = '700 15px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    const tagWidth = ctx.measureText(testModeText).width + 32;
    const tagHeight = 34;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 1;
    roundRect(ctx, 70, 406, tagWidth, tagHeight, 8, true, true);

    ctx.fillStyle = '#E2E8F0';
    ctx.textBaseline = 'middle';
    ctx.fillText(testModeText, 86, 406 + tagHeight / 2);

    // Date & Time Stamp on the right
    ctx.textAlign = 'right';
    ctx.font = '600 14px "JetBrains Mono", monospace';
    ctx.fillStyle = '#94A3B8';
    ctx.fillText(data.dateStr || new Date().toLocaleDateString('uz-UZ'), 1010, 350);

    ctx.font = '500 12px "JetBrains Mono", monospace';
    ctx.fillStyle = '#475569';
    ctx.fillText('ID: ' + (data.sessionId ? data.sessionId.slice(0, 10) : 'EXAM-OK'), 1010, 374);
    ctx.restore();

    // 6. HERO: Monolithic Percentage & Performance Box (y = 480 to y = 830)
    ctx.save();
    const heroY = 480;
    const heroW = 960;
    const heroH = 340;
    const heroX = 60;

    ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, heroX, heroY, heroW, heroH, 24, true, true);

    // Giant Numerals Left
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = '900 170px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(pct.toFixed(0) + '%', heroX + 40, heroY + 45);

    // Fraction tag below / beside percentage
    ctx.font = '700 24px "JetBrains Mono", monospace';
    ctx.fillStyle = '#94A3B8';
    ctx.fillText(data.score + ' / ' + data.total + ' SAVOL', heroX + 48, heroY + 245);

    // Right Side: Motivational Callout
    const rightColX = heroX + 490;

    // Status Pill
    ctx.font = '800 13px "JetBrains Mono", monospace';
    const pillText = statusBadge;
    const statusPillW = ctx.measureText(pillText).width + 28;
    const statusPillH = 34;
    ctx.fillStyle = isPassed ? 'rgba(16, 185, 129, 0.16)' : 'rgba(245, 158, 11, 0.16)';
    ctx.strokeStyle = primaryAccent;
    ctx.lineWidth = 1.5;
    roundRect(ctx, rightColX, heroY + 45, statusPillW, statusPillH, 8, true, true);

    ctx.fillStyle = secondaryAccent;
    ctx.textBaseline = 'middle';
    ctx.fillText(pillText, rightColX + 14, heroY + 45 + statusPillH / 2);

    // Headline
    ctx.textBaseline = 'top';
    ctx.font = '800 24px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#F8FAFC';
    wrapText(ctx, statusHeadline, rightColX, heroY + 98, 420, 32);

    // Subtext
    ctx.font = '500 15px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#94A3B8';
    wrapText(ctx, statusSub, rightColX, heroY + 172, 420, 22);
    ctx.restore();

    // 7. PRECISION HORIZONTAL TELEMETRY STRIP (y = 850 to y = 1100)
    ctx.save();
    const teleY = 850;
    const teleW = 960;
    const teleH = 240;
    const teleX = 60;

    ctx.fillStyle = 'rgba(11, 17, 32, 0.65)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, teleX, teleY, teleW, teleH, 24, true, true);

    // Proportional Segmented Progress Track
    const barX = teleX + 36;
    const barY = teleY + 34;
    const barW = teleW - 72; // 888px
    const barH = 12;

    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    roundRect(ctx, barX, barY, barW, barH, 6, true, false);

    const totalQ = Math.max(1, Number(data.total || 1));
    const correctW = Math.max(0, (Number(data.score || 0) / totalQ) * barW);
    const incorrectW = Math.max(0, (Number(data.incorrect || 0) / totalQ) * barW);

    if (correctW > 0) {
      ctx.fillStyle = '#10B981';
      roundRect(ctx, barX, barY, correctW, barH, { tl: 6, bl: 6, tr: incorrectW === 0 ? 6 : 0, br: incorrectW === 0 ? 6 : 0 }, true, false);
    }
    if (incorrectW > 0) {
      ctx.fillStyle = '#F43F5E';
      roundRect(ctx, barX + correctW, barY, incorrectW, barH, { tl: correctW === 0 ? 6 : 0, bl: correctW === 0 ? 6 : 0, tr: 6, br: 6 }, true, false);
    }

    // Official Passing Mark Indicator (90% Line)
    const passMarkerX = barX + barW * 0.9;
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(passMarkerX, barY - 4);
    ctx.lineTo(passMarkerX, barY + barH + 4);
    ctx.stroke();

    ctx.font = '700 10px "JetBrains Mono", monospace';
    ctx.fillStyle = '#94A3B8';
    ctx.textAlign = 'center';
    ctx.fillText('90% O‘TISH CHEGARASI', passMarkerX, barY + barH + 18);

    // 4 Editorial Telemetry Columns
    const mins = Math.floor(data.timeElapsedSeconds / 60);
    const secs = Math.floor(data.timeElapsedSeconds % 60);
    const timeStr = mins + ':' + String(secs).padStart(2, '0');

    const colWidth = barW / 4;
    const colY = teleY + 95;

    const metrics = [
      { label: 'TO‘G‘RI JAVOBLAR', val: data.score + ' ta', color: '#10B981' },
      { label: 'XATOLAR', val: data.incorrect + ' ta', color: data.incorrect > 0 ? '#F43F5E' : '#64748B' },
      { label: 'SARFLANGAN VAQT', val: timeStr, color: '#F8FAFC' },
      { label: 'ANIQLIK DARAJASI', val: pct.toFixed(0) + '%', color: primaryAccent }
    ];

    metrics.forEach(function (m, idx) {
      const cx = barX + idx * colWidth;

      if (idx > 0) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx, colY);
        ctx.lineTo(cx, colY + 95);
        ctx.stroke();
      }

      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.fillStyle = '#64748B';
      ctx.fillText(m.label, cx + 22, colY + 12);

      ctx.font = '800 34px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
      ctx.fillStyle = m.color;
      ctx.fillText(m.val, cx + 22, colY + 38);
    });
    ctx.restore();

    // 8. ACCREDITATION & OFFICIAL LAW REFERENCE (y = 1115 to y = 1300)
    ctx.save();
    const accY = 1115;
    const accW = 960;
    const accH = 170;
    const accX = 60;

    ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.lineWidth = 1;
    roundRect(ctx, accX, accY, accW, accH, 20, true, true);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.beginPath();
    ctx.arc(accX + 50, accY + 85, 26, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = '22px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🛡️', accX + 50, accY + 86);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = '800 15px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#CBD5E1';
    ctx.fillText('O‘ZBEKISTON RESPUBLIKASI YHQ STANDARTI', accX + 96, accY + 38);

    ctx.font = '500 13px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#94A3B8';
    wrapText(ctx, 'O‘zbekiston Respublikasi Vazirlar Mahkamasining 172-sonli qarori hamda DYHXX malaka imtihonlari mezonlari asosida ishlab chiqilgan.', accX + 96, accY + 68, 760, 20);

    ctx.font = '700 11px "JetBrains Mono", monospace';
    ctx.fillStyle = '#10B981';
    ctx.fillText('✓ 1 327 TA RASMIY KANONIK SAVOL', accX + 96, accY + 124);
    ctx.restore();

    // 9. VIRAL BRAND MARKETING & STORY CALL-TO-ACTION (y = 1315 to y = 1630)
    ctx.save();
    const ctaY = 1315;
    const ctaW = 960;
    const ctaH = 300;
    const ctaX = 60;

    const ctaGrad = ctx.createLinearGradient(ctaX, ctaY, ctaX + ctaW, ctaY + ctaH);
    ctaGrad.addColorStop(0, 'rgba(15, 23, 42, 0.85)');
    ctaGrad.addColorStop(1, 'rgba(6, 10, 18, 0.95)');
    ctx.fillStyle = ctaGrad;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, ctaX, ctaY, ctaW, ctaH, 28, true, true);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';

    ctx.font = '800 13px "JetBrains Mono", monospace';
    ctx.fillStyle = '#38BDF8';
    ctx.fillText('SEN HAM HAYDOVCHILIK IMTIHONIGA TAYYORLAN!', 540, ctaY + 36);

    ctx.font = '800 30px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('Bilimingizni hoziroq sinab ko‘ring 🚗', 540, ctaY + 68);

    ctx.font = '500 15px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#94A3B8';
    ctx.fillText('67 ta rasmiy bilet, barcha mavzular va sun’iy intellekt AI Ustoz', 540, ctaY + 116);

    // Official Bot Handle Pill Button
    const botPillW = 460;
    const botPillH = 58;
    const botPillX = 540 - botPillW / 2;
    const botPillY = ctaY + 168;

    const btnGrad = ctx.createLinearGradient(botPillX, botPillY, botPillX + botPillW, botPillY);
    btnGrad.addColorStop(0, '#10B981');
    btnGrad.addColorStop(1, '#059669');
    ctx.fillStyle = btnGrad;
    roundRect(ctx, botPillX, botPillY, botPillW, botPillH, 29, true, false);

    ctx.font = '800 20px "JetBrains Mono", monospace';
    ctx.fillStyle = '#060B12';
    ctx.textBaseline = 'middle';
    ctx.fillText('👉 Telegram: @rully_uz_bot', 540, botPillY + botPillH / 2);

    ctx.font = '600 12px "JetBrains Mono", monospace';
    ctx.fillStyle = '#64748B';
    ctx.fillText('MUTLAQO BEPUL VA 24/7 ISHLAYDI', 540, ctaY + 252);
    ctx.restore();

    // 10. Bottom Micro-Brand Stamp (Safe zone above y=1700)
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '600 11px "JetBrains Mono", monospace';
    ctx.fillStyle = '#475569';
    ctx.fillText('RULLY DIGITAL AUTOMOTIVE EDTECH • VERSION 3.0 • WWW.RULLY.UZ', 540, 1665);
    ctx.restore();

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
