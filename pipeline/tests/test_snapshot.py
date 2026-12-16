import pytest

from ascendant.ingest.snapshot import backfill, check_coverage


def _api(n: int) -> dict:
    return {"data": [{"slug": f"m{i}", "id": f"id-{i}"} for i in range(n)]}


def _board(n: int) -> dict:
    return {"models": [{"slug": f"m{i}", "id": f"id-{i}"} for i in range(n)]}


def test_full_coverage_passes():
    check_coverage(_api(704), _board(704))


def test_minor_gap_passes():
    check_coverage(_api(704), _board(700))


def test_partial_payload_fails():
    with pytest.raises(RuntimeError, match="273/704"):
        check_coverage(_api(704), _board(273))


def test_board_slugs_outside_api_do_not_count():
    board = {"models": [{"slug": f"x{i}"} for i in range(704)]}
    with pytest.raises(RuntimeError, match="0/704"):
        check_coverage(_api(704), board)


def test_empty_api_fails():
    with pytest.raises(RuntimeError, match="no models"):
        check_coverage(_api(0), _board(0))


def test_backfill_carries_missing_models_as_deprecated():
    api = _api(4)
    board = {"models": [{"slug": "m0", "id": "id-0", "deprecated": False}], "release_of": {}}
    prior = {"models": [{"slug": "m1", "id": "id-1", "deprecated": False, "modelCreatorColor": "#123456"},
                        {"slug": "m2", "deprecated": True}, {"slug": "gone", "id": "id-gone"}]}
    out = backfill(api, board, prior)
    assert out["carried"] == ["m1", "m2"]
    assert [m["slug"] for m in out["models"]] == ["m0", "m1", "m2"]
    assert all(m["deprecated"] for m in out["models"][1:])
    assert out["models"][1]["modelCreatorColor"] == "#123456"
    assert out["release_of"] == {}
    assert prior["models"][0]["deprecated"] is False  # prior left untouched


def test_backfill_prefers_page_objects_and_handles_no_prior():
    board = {"models": [{"slug": "m0", "id": "id-0", "deprecated": False}]}
    out = backfill(_api(1), board, {"models": [{"slug": "m0", "id": "id-0", "deprecated": True}]})
    assert out["carried"] == [] and out["models"][0]["deprecated"] is False
    assert backfill(_api(2), board, None)["carried"] == []


def test_backfill_clears_index_scale_fields_across_index_versions():
    api = _api(2)
    board = {"index_version": "5.0", "models": [{"slug": "m0", "id": "id-0"}]}
    prior = {"index_version": "4.0", "models": [
        {"slug": "m1", "id": "id-1", "intelligenceIndex": 48.1, "intelligenceIndexCostPerTask": 1.6,
         "intelligenceIndexIsEstimated": True, "shortName": "M1"}]}
    carried = backfill(api, board, prior)["models"][1]
    assert carried["intelligenceIndex"] is None and carried["intelligenceIndexCostPerTask"] is None
    assert carried["intelligenceIndexIsEstimated"] is False
    assert carried["shortName"] == "M1" and carried["deprecated"] is True


def test_backfill_uses_model_id_when_aa_reassigns_a_slug():
    api = {"data": [{"id": "new", "slug": "step-5"},
                    {"id": "preview", "slug": "step-5-preview"},
                    {"id": "different", "slug": "unrelated"}]}
    board = {"models": [{"id": "new", "slug": "step-5"}], "release_of": {"step-5": "step-5"}}
    prior = {"models": [{"id": "preview", "slug": "step-5"},
                        {"id": "old", "slug": "unrelated"}],
             "release_of": {"step-5": "step-5-preview"}}
    out = backfill(api, board, prior)
    assert [(m["id"], m["slug"]) for m in out["models"]] == [
        ("new", "step-5"), ("preview", "step-5-preview")]
    assert out["carried"] == ["step-5-preview"]
    assert out["release_of"] == {"step-5": "step-5", "step-5-preview": "step-5-preview"}


def test_backfill_clears_index_scale_fields_when_prior_has_no_version():
    board = {"index_version": "5.0", "models": []}
    prior = {"models": [{"slug": "m0", "id": "id-0", "intelligenceIndex": 30.0}]}
    assert backfill(_api(1), board, prior)["models"][0]["intelligenceIndex"] is None


def test_backfill_keeps_index_scale_fields_within_one_version():
    board = {"index_version": "5.0", "models": []}
    prior = {"index_version": "5.0", "models": [
        {"slug": "m0", "id": "id-0", "intelligenceIndex": 30.0, "intelligenceIndexCostPerTask": 2.0}]}
    carried = backfill(_api(1), board, prior)["models"][0]
    assert carried["intelligenceIndex"] == 30.0 and carried["intelligenceIndexCostPerTask"] == 2.0


def test_backfill_carries_prior_release_records_the_page_no_longer_gives():
    api = _api(2)
    board = {"models": [{"slug": "m0", "id": "id-0", "deprecated": False}],
             "releases": [{"slug": "r0", "name": "R0 renamed"}],
             "release_of": {"m0": "r0"}}
    prior = {"models": [{"slug": "m1", "id": "id-1", "release": {"slug": "r1"}}],
             "release_of": {"m1": "r1"},
             "releases": [{"slug": "r0", "name": "R0", "releaseDate": "2026-11-01"},
                          {"slug": "r1", "name": "R1", "releaseDate": "2026-10-01"},
                          {"slug": "gone", "name": "Gone", "releaseDate": "2025-01-01"}]}
    out = backfill(api, board, prior)
    assert out["releases"] == [
        {"slug": "gone", "name": "Gone", "releaseDate": "2025-01-01"},
        {"slug": "r0", "name": "R0 renamed", "releaseDate": "2026-11-01"},
        {"slug": "r1", "name": "R1", "releaseDate": "2026-10-01"},
    ]
