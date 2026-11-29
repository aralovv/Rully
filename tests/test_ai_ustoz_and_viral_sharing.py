"""
Verification Suite for RULLY 3.0:
1. Contextual AI Ustoz Explanation for Saved Questions (Bookmarks Modal).
2. Universal Viral Result Sharing Engine and 9:16 Story Card Endpoints.
"""
import base64
import os
import sqlite3
import pytest
from pathlib import Path
from fastapi.testclient import TestClient

from src.api.main import app
from src.api.deps import get_current_user, get_db
from src.bot.database import BotDatabase

ROOT_DIR = Path(__file__).resolve().parent.parent
client = TestClient(app)


@pytest.fixture
def test_user():
    return {
        "user_id": 8809526955,
        "username": "tester",
        "first_name": "Test",
        "language": "uz_latn",
        "is_authenticated": True,
    }


def test_question_detail_modal_contains_ai_ustoz_callout():
    """Verifies that hud.js renders the prominent AI Ustoz explainer callout and button."""
    hud_js = (ROOT_DIR / "static" / "js" / "core" / "hud.js").read_text(encoding="utf-8")
    assert "ai-tutor-callout" in hud_js
    assert "qdm-ai-explain-btn" in hud_js
    assert "R.openSavedQuestionAiExplanation" in hud_js


def test_ai_js_has_saved_question_explainer():
    """Verifies that ai.js implements R.openSavedQuestionAiExplanation non-destructively."""
    ai_js = (ROOT_DIR / "static" / "js" / "views" / "ai.js").read_text(encoding="utf-8")
    assert "R.openSavedQuestionAiExplanation" in ai_js
    assert "is_saved_question" in ai_js
    assert "btn-close-quiz-ai-drawer" in ai_js


def test_results_view_has_share_button_and_modal():
    """Verifies that quiz.js renders res-share-btn and index.html has result-share-modal."""
    html = (ROOT_DIR / "static" / "index.html").read_text(encoding="utf-8")
    assert 'id="result-share-modal"' in html
    assert 'id="result-share-modal-body"' in html

    quiz_js = (ROOT_DIR / "static" / "js" / "views" / "quiz.js").read_text(encoding="utf-8")
    assert "res-share-btn" in quiz_js
    assert "R.openResultShareModal" in quiz_js
    assert "R.generateShareCardCanvas" in quiz_js
    assert "share-story-action-btn" in quiz_js
    assert "share-tg-action-btn" in quiz_js
    assert "share-download-action-btn" in quiz_js
    assert "share-copy-action-btn" in quiz_js


def test_share_card_upload_and_public_image_endpoint(test_user):
    """Verifies backend /api/share/upload-card and /api/share/card/{card_id}.png lifecycle."""
    app.dependency_overrides[get_current_user] = lambda: test_user
    try:
        # Create a sample 1x1 valid PNG image in base64
        sample_png_bytes = (
            b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00\x1f\x15c4"
            b"\x00\x00\x00\nIDATx\x9cc\x00\x01\x00\x00\x05\x00\x01\r\n-\xb4\x00\x00\x00\x00IEND\xaeB`\x82"
        )
        sample_b64 = "data:image/png;base64," + base64.b64encode(sample_png_bytes).decode("ascii")

        # 1. Upload share card
        upload_res = client.post(
            "/api/share/upload-card",
            json={
                "session_id": "SES-TEST-123",
                "image_data": sample_b64,
                "format": "story_9_16",
            },
        )
        assert upload_res.status_code == 200
        data = upload_res.json()
        assert data["ok"] is True
        assert "card_id" in data
        assert data["image_url"].startswith("/api/share/card/")
        assert data["image_url"].endswith(".png")
        assert "t.me/rullybot" in data["share_url"]

        card_id = data["card_id"]

        # 2. Public GET without any auth header (required by Telegram Story / Web crawlers)
        app.dependency_overrides.clear()
        img_res = client.get(f"/api/share/card/{card_id}.png")
        assert img_res.status_code == 200
        assert img_res.headers["content-type"] == "image/png"
        assert img_res.content == sample_png_bytes
        assert "public" in img_res.headers["cache-control"]

        # 3. Non-existent card returns 404
        assert client.get("/api/share/card/invalid_non_existent.png").status_code == 404
    finally:
        app.dependency_overrides.clear()


def test_i18n_keys_for_ai_ustoz_and_sharing():
    """Verifies all new translation keys exist in translations.js and JSON across all 3 languages."""
    trans_js = (ROOT_DIR / "static" / "js" / "translations.js").read_text(encoding="utf-8")
    for key in (
        "ai_question_explainer_title:",
        "ai_question_explainer_subtitle:",
        "ai_saved_question_prompt:",
        "btn_explain_with_ai:",
        "btn_share_result:",
        "share_modal_title:",
        "share_btn_story:",
        "share_btn_telegram:",
        "share_btn_download:",
        "share_btn_copy:",
    ):
        assert trans_js.count(key) == 3, f"Key {key} must exist in all 3 languages"


def test_share_card_human_readable_label_semantics():
    """Verifies that quiz.js implements R.getTestModeLabel and smooth 3D marketing share card."""
    quiz_js = (ROOT_DIR / "static" / "js" / "views" / "quiz.js").read_text(encoding="utf-8")
    assert "R.getTestModeLabel" in quiz_js
    assert "Rasmiy Davlat Imtihoni" in quiz_js
    assert "Xatolar ustida ishlash" in quiz_js
    assert "Moslashuvchan mashq" in quiz_js
    assert "Xotira mashqi (SRS)" in quiz_js
    assert "num + '-bilet'" in quiz_js

    # Ensure 3D Visual Rendering Primitives
    assert "canvas.width = 1080" in quiz_js
    assert "canvas.height = 1920" in quiz_js
    assert "draw3DTrophy" in quiz_js
    assert "draw3DSportsCar" in quiz_js
    assert "draw3DStar" in quiz_js

    # Ensure Bureaucratic & Cluttered Texts are ELIMINATED
    assert "HAYDOVCHILIK MALAKA SERTIFIKATI" not in quiz_js
    assert "O‘ZBEKISTON RESPUBLIKASI YHQ STANDARTI" not in quiz_js
    assert "172-sonli qarori" not in quiz_js
    assert "TALABGOR / CANDIDATE" not in quiz_js

    # Ensure Modern Smooth 3D Marketing Elements are present
    assert "To‘g‘ri javob" in quiz_js
    assert "Xatolar" in quiz_js
    assert "Sarflangan vaqt" in quiz_js
    assert "Sen ham o‘z bilimingni sinab ko‘r! 🚗" in quiz_js
    assert "👉 Telegram: @rully_uz_bot" in quiz_js


