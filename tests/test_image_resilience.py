"""
Comprehensive test suite for image serving resilience:
- Local file delivery with immutable caching
- HEAD request handling
- Multi-tier proxy fallback (jsDelivr -> GitHub Raw -> Statically)
- 404 handling on non-existent files
- Question image path validation
"""

import os
import pytest
from starlette.testclient import TestClient
from unittest.mock import AsyncMock, patch, MagicMock
from src.api.main import app

client = TestClient(app)


def test_serve_image_local_existing():
    """Test that existing local image is served with 200 OK and 1-year immutable caching."""
    # Find one actual image in data/images/original
    local_dir = os.path.abspath("data/images/original")
    if os.path.exists(local_dir):
        files = [f for f in os.listdir(local_dir) if f.endswith(".webp")]
        if files:
            test_file = files[0]
            resp = client.get(f"/images/{test_file}")
            assert resp.status_code == 200
            assert resp.headers.get("content-type") == "image/webp"
            assert "max-age=31536000" in resp.headers.get("cache-control", "")
            assert "immutable" in resp.headers.get("cache-control", "")


def test_serve_image_head_request():
    """Test that HEAD request returns 200 OK without failing with 405 Method Not Allowed."""
    local_dir = os.path.abspath("data/images/original")
    if os.path.exists(local_dir):
        files = [f for f in os.listdir(local_dir) if f.endswith(".webp")]
        if files:
            test_file = files[0]
            resp = client.head(f"/images/{test_file}")
            assert resp.status_code == 200
            assert resp.headers.get("content-type") == "image/webp"
            assert len(resp.content) == 0


def test_serve_image_remote_proxy_tier_a_jsdelivr():
    """Test serverless proxy fallback to Tier A (jsDelivr)."""
    fake_filename = "non_existent_locally_12345.webp"
    fake_content = b"FAKE_WEBP_IMAGE_BYTES"

    mock_resp = MagicMock()
    mock_resp.status_code = 200
    mock_resp.content = fake_content

    with patch("httpx.AsyncClient") as mock_client_cls:
        mock_client = AsyncMock()
        mock_client.get = AsyncMock(return_value=mock_resp)
        mock_client_cls.return_value.__aenter__.return_value = mock_client

        resp = client.get(f"/images/{fake_filename}")
        assert resp.status_code == 200
        assert resp.content == fake_content
        assert resp.headers.get("content-type") == "image/webp"
        assert resp.headers.get("x-proxy-source") == "cdn-jsdelivr"
        assert "max-age=31536000" in resp.headers.get("cache-control", "")


def test_serve_image_remote_proxy_tier_b_github_raw():
    """Test serverless proxy fallback to Tier B (GitHub Raw) when jsDelivr fails."""
    fake_filename = "non_existent_locally_67890.webp"
    fake_content = b"GITHUB_RAW_WEBP_BYTES"

    resp_fail = MagicMock(status_code=500, content=b"")
    resp_ok = MagicMock(status_code=200, content=fake_content)

    with patch("httpx.AsyncClient") as mock_client_cls:
        mock_client = AsyncMock()
        # First call (jsdelivr) fails, second call (github raw) succeeds
        mock_client.get = AsyncMock(side_effect=[resp_fail, resp_ok])
        mock_client_cls.return_value.__aenter__.return_value = mock_client

        resp = client.get(f"/images/{fake_filename}")
        assert resp.status_code == 200
        assert resp.content == fake_content
        assert resp.headers.get("x-proxy-source") == "github-raw"


def test_serve_image_404_when_all_fail():
    """Test that 404 is cleanly returned when all upstreams return non-200."""
    fake_filename = "completely_invalid_99999.webp"

    resp_fail = MagicMock(status_code=404, content=b"")

    with patch("httpx.AsyncClient") as mock_client_cls:
        mock_client = AsyncMock()
        mock_client.get = AsyncMock(return_value=resp_fail)
        mock_client_cls.return_value.__aenter__.return_value = mock_client

        resp = client.get(f"/images/{fake_filename}")
        assert resp.status_code == 404
