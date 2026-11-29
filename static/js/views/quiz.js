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
      R.renderResults(fin, qz.ticketNumber);
    } catch (err) {
      R.showToast(err.message || R.t('ai_generic_error'));
      R.navigateTo('home');
    }
  };

  R.renderResults = function (fin, ticketNum) {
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
      R.openResultShareModal(fin, ticketNum);
    });
    document.getElementById('res-review-btn')?.addEventListener('click', function () {
      R.openSessionReviewModal(fin.session_id);
    });
    document.getElementById('res-retake-btn')?.addEventListener('click', function () {
      R.startSession({ session_type: fin.session_type, ticket_number: ticketNum });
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

  R.getTestModeLabel = function (type, ticketNum, catName) {
    if (type === 'BILET') return (R.t('tab_tickets') || 'Bilet') + ' #' + (ticketNum || 1);
    if (type === 'EXAM') return R.t('cockpit_live_badge') || 'Davlat Imtihoni';
    if (type === 'CATEGORY') return catName || R.t('tab_topics') || 'Mavzuli test';
    if (type === 'MISTAKES') return R.t('tile_mistakes_title') || 'Xatolar Banki';
    if (type === 'SRS') return 'SuperMemo-2 Mashq';
    if (type === 'ADAPTIVE') return R.t('adaptive_title') || 'Moslashuvchan Test';
    return R.t('quiz_custom_title') || 'Aralash Test';
  };

  R.getSafeUserName = function () {
    const u = R.state.user || {};
    if (u.first_name && u.first_name.trim()) return u.first_name.trim();
    if (u.username && u.username.trim()) return '@' + u.username.trim();
    return 'RULLY Foydalanuvchisi';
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
      'Sen ham o‘z bilimingni sinab ko‘r! 🚀\n' +
      data.shareLink
    );
  }

  R.generateShareCardCanvas = function (data) {
    const canvas = document.createElement('canvas');
    canvas.width = 720;
    canvas.height = 1280;
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;

    // Background gradient: Obsidian luxury
    const bgGrad = ctx.createLinearGradient(0, 0, 0, 1280);
    bgGrad.addColorStop(0, '#080c14');
    bgGrad.addColorStop(0.5, '#0b1120');
    bgGrad.addColorStop(1, '#0f172a');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 720, 1280);

    const isPassed = Boolean(data.passed);
    const accentColor = isPassed ? '#10b981' : '#38bdf8';

    // Center radial cyber glow
    const centerGlow = ctx.createRadialGradient(360, 480, 20, 360, 480, 280);
    centerGlow.addColorStop(0, isPassed ? 'rgba(16,185,129,0.2)' : 'rgba(56,189,248,0.2)');
    centerGlow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = centerGlow;
    ctx.fillRect(0, 200, 720, 600);

    // Top Brand Header
    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, 40, 48, 640, 72, 16, true, true);

    ctx.font = 'bold 26px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = accentColor;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('RULLY 3.0', 64, 84);

    ctx.font = '600 13px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('HAYDOVCHILIK IMTIHONI', 208, 84);

    ctx.textAlign = 'right';
    ctx.font = '13px monospace';
    ctx.fillStyle = '#64748b';
    ctx.fillText(data.dateStr || '', 656, 84);
    ctx.restore();

    // User Announcement Card
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = 'bold 30px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(data.userName, 360, 156);

    ctx.font = '500 17px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(data.modeLabel + ' testini yakunladi', 360, 196);
    ctx.restore();

    // Digital Cockpit Speedometer Gauge (Center)
    const cx = 360;
    const cy = 440;
    const radius = 155;
    const startAngle = (150 * Math.PI) / 180;
    const endAngle = (390 * Math.PI) / 180;
    const totalArc = endAngle - startAngle;

    // Track Arc
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, startAngle, endAngle, false);
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 22;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Progress Arc
    const pct = Math.max(0, Math.min(100, Number(data.percentage || 0)));
    const progressEnd = startAngle + totalArc * (pct / 100);
    if (pct > 0) {
      const arcGrad = ctx.createLinearGradient(cx - radius, cy, cx + radius, cy);
      if (isPassed) {
        arcGrad.addColorStop(0, '#10b981');
        arcGrad.addColorStop(1, '#34d399');
      } else {
        arcGrad.addColorStop(0, '#0ea5e9');
        arcGrad.addColorStop(1, '#38bdf8');
      }
      ctx.beginPath();
      ctx.arc(cx, cy, radius, startAngle, progressEnd, false);
      ctx.strokeStyle = arcGrad;
      ctx.lineWidth = 22;
      ctx.lineCap = 'round';
      ctx.stroke();
    }

    // Gauge Center Text
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 78px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(pct.toFixed(0) + '%', cx, cy - 14);

    ctx.font = '700 24px monospace';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(data.score + ' / ' + data.total, cx, cy + 46);
    ctx.restore();

    // Status Pill Badge below Gauge
    ctx.save();
    const pillY = 640;
    const pillW = 380;
    const pillH = 46;
    const pillX = cx - pillW / 2;
    ctx.fillStyle = isPassed ? 'rgba(16,185,129,0.16)' : 'rgba(56,189,248,0.16)';
    ctx.strokeStyle = isPassed ? '#10b981' : '#38bdf8';
    ctx.lineWidth = 1.5;
    roundRect(ctx, pillX, pillY, pillW, pillH, 23, true, true);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 16px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = isPassed ? '#34d399' : '#7dd3fc';
    ctx.fillText(isPassed ? '✓ IMTIHON TOPSHIRILDI' : '● TEST TUGALLANDI', cx, pillY + pillH / 2);
    ctx.restore();

    // HUD Metrics 2x2 Grid (4 tiles)
    const gridY = 720;
    const tileW = 308;
    const tileH = 100;
    const col1X = 40;
    const col2X = 372;
    const row1Y = gridY;
    const row2Y = gridY + 116;

    const mins = Math.floor(data.timeElapsedSeconds / 60);
    const secs = Math.floor(data.timeElapsedSeconds % 60);
    const timeStr = mins + ':' + String(secs).padStart(2, '0');

    const tiles = [
      { x: col1X, y: row1Y, label: 'TO‘G‘RI JAVOBLAR', val: data.score + ' ta', color: '#10b981' },
      { x: col2X, y: row1Y, label: 'XATOLAR', val: data.incorrect + ' ta', color: '#f43f5e' },
      { x: col1X, y: row2Y, label: 'SARFLANGAN VAQT', val: timeStr, color: '#38bdf8' },
      { x: col2X, y: row2Y, label: 'TEST TURI', val: data.modeLabel, color: '#a855f7' }
    ];

    tiles.forEach(function (tile) {
      ctx.save();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = 1;
      roundRect(ctx, tile.x, tile.y, tileW, tileH, 16, true, true);

      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.font = '700 12px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = '#64748b';
      ctx.fillText(tile.label, tile.x + 20, tile.y + 18);

      ctx.font = 'bold 28px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = tile.color;
      ctx.fillText(tile.val, tile.x + 20, tile.y + 42);
      ctx.restore();
    });

    // Viral Footer Box
    ctx.save();
    const footY = 990;
    const footW = 640;
    const footH = 180;
    const footX = 40;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.6)';
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.2)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, footX, footY, footW, footH, 20, true, true);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = '600 14px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('O‘zbekiston Davlat YHXX Nazariy Imtihoniga Mukammal Tayyorgarlik', 360, footY + 24);

    ctx.font = '800 22px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('Sen ham o‘z bilimingni sinab ko‘r! 🚀', 360, footY + 54);

    // QR / Link Button Banner
    const btnW = 340;
    const btnH = 46;
    const btnX = 360 - btnW / 2;
    const btnY = footY + 104;
    ctx.fillStyle = accentColor;
    roundRect(ctx, btnX, btnY, btnW, btnH, 23, true, false);

    ctx.font = 'bold 17px monospace';
    ctx.fillStyle = '#090d16';
    ctx.textBaseline = 'middle';
    ctx.fillText('👉 t.me/rullybot', 360, btnY + btnH / 2);
    ctx.restore();

    return canvas;
  };

  R.openResultShareModal = async function (fin, ticketNum) {
    const modal = document.getElementById('result-share-modal');
    const body = document.getElementById('result-share-modal-body');
    if (!modal || !body) return;

    const data = {
      sessionId: fin.session_id,
      sessionType: fin.session_type,
      modeLabel: R.getTestModeLabel(fin.session_type, ticketNum),
      score: Number(fin.correct_count || 0),
      total: Number(fin.total_questions || 0),
      incorrect: Number(fin.incorrect_count || 0),
      unanswered: Number(fin.unanswered_count || 0),
      percentage: Number(fin.percentage || 0),
      passed: Boolean(fin.passed),
      timeElapsedSeconds: Number(fin.time_elapsed_seconds || 0),
      userName: R.getSafeUserName(),
      dateStr: new Date().toLocaleDateString('uz-UZ'),
      shareLink: 'https://t.me/rullybot?start=res_' + encodeURIComponent(fin.session_id || 'exam')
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
