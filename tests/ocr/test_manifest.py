"""The batch manifest: one CSV row per file (beta).

The OCR is stubbed throughout, as in `test_batch.py`'s quality-gate tests:
what is under test is what the row says about each outcome, not whether an
engine reads the page.
"""

from __future__ import annotations

import csv
import json
from pathlib import Path

import pytest

from tetrak_ocr import auto_local, batch, cli, outputs, qa_score, telemetry
from tetrak_ocr.backends import armenian
from tetrak_ocr.batch import main as run_batch
from tetrak_ocr.layout import Transcript
from tetrak_ocr.manifest import COLUMNS, Manifest, ManifestError
from tetrak_ocr.qa_score import LowQualityError


def _rows(path: Path) -> list[dict[str, str]]:
    with path.open(newline="", encoding="utf-8") as handle:
        return list(csv.DictReader(handle))


@pytest.fixture
def manifest_path(working_dirs) -> Path:
    """Where `--manifest` writes by default: beside scans/, in the workspace."""
    return working_dirs["scans"].parent / "manifest.csv"


@pytest.fixture
def reads(monkeypatch):
    """Make every file read as *text*, or raise *error*."""

    def _reads(text: str = "A clean transcript", error: Exception | None = None):
        def ocr(path):
            if error is not None:
                raise error
            return text

        monkeypatch.setattr(batch, "build_ocr_fn", lambda *a, **k: ocr)

    return _reads


def _gate(monkeypatch, score: float) -> None:
    monkeypatch.setattr(qa_score, "combined_score", lambda _text: score)
    monkeypatch.setattr(qa_score, "is_available", lambda: True)


class TestOffByDefault:
    def test_no_manifest_unless_asked_for(self, working_dirs, manifest_path, reads):
        (working_dirs["scans"] / "page.png").touch()
        reads()

        assert run_batch(["--no-telemetry"]) == 0

        assert not manifest_path.exists()


class TestRows:
    def test_a_processed_file(self, working_dirs, manifest_path, reads):
        (working_dirs["scans"] / "page.png").touch()
        reads("Matinees Wednesday, Saturday\nand Sunday")

        assert run_batch(["--manifest", "--no-telemetry"]) == 0

        (row,) = _rows(manifest_path)
        assert row["file"] == "page.png"
        assert row["status"] == "processed"
        assert row["backend"] == row["engine"] == "tesseract"
        assert row["quality"] == ""
        assert row["quality_gate"] == "off"
        assert row["transcript"] == "Matinees Wednesday, Saturday\nand Sunday"
        assert row["location"] == "processed/page.png"
        assert row["tetrak_version"]
        assert row["finished_at"].endswith("+00:00")

    def test_the_outputs_are_listed(self, working_dirs, manifest_path, reads):
        (working_dirs["scans"] / "page.png").touch()
        reads()

        run_batch(["--manifest", "--no-telemetry", "--format", "markdown,text"])

        (row,) = _rows(manifest_path)
        assert row["outputs"] == "processed/page.md;processed/page.txt"

    def test_a_scored_file_that_passes(self, working_dirs, manifest_path, reads, monkeypatch):
        (working_dirs["scans"] / "page.png").touch()
        reads()
        _gate(monkeypatch, 0.4321)

        run_batch(["--manifest", "--no-telemetry", "--quality-gate"])

        (row,) = _rows(manifest_path)
        assert (row["status"], row["quality"], row["quality_gate"]) == (
            "processed",
            "0.4321",
            "passed",
        )

    def test_a_triaged_file_has_no_transcript(
        self, working_dirs, manifest_path, reads, monkeypatch
    ):
        """Importing the manifest must never import a reading the gate rejected."""
        (working_dirs["scans"] / "faint.png").touch()
        reads("unreadable smudge")
        _gate(monkeypatch, 0.01)

        assert run_batch(["--manifest", "--no-telemetry", "--quality-gate"]) == 0

        (row,) = _rows(manifest_path)
        assert row["status"] == "triage"
        assert row["quality"] == "0.0100"
        assert row["quality_gate"] == "failed"
        assert row["transcript"] == ""
        assert row["location"] == "triage/faint.png"
        assert row["outputs"] == "triage/faint.md"
        assert "below threshold" in row["note"]

    def test_a_transcript_the_gate_cannot_judge(
        self, working_dirs, manifest_path, reads, monkeypatch
    ):
        (working_dirs["scans"] / "page.png").touch()
        reads("Հայկական Սովետական Հանրագիտարան")
        _gate(monkeypatch, 0.0)

        run_batch(["--manifest", "--no-telemetry", "--quality-gate"])

        (row,) = _rows(manifest_path)
        assert (row["status"], row["quality_gate"]) == ("processed", "skipped")
        assert row["transcript"] == "Հայկական Սովետական Հանրագիտարան"

    def test_a_failed_file(self, working_dirs, manifest_path, reads):
        (working_dirs["scans"] / "broken.png").touch()
        reads(error=RuntimeError("engine fell over"))

        assert run_batch(["--manifest", "--no-telemetry"]) == 1

        (row,) = _rows(manifest_path)
        assert row["status"] == "error"
        assert row["location"] == "scans/broken.png"
        assert row["note"] == "RuntimeError: engine fell over"


class TestAutoLocal:
    """auto-local's choice of engine, which its transcript alone cannot carry."""

    def test_the_winning_engine_is_named(self, working_dirs, manifest_path, monkeypatch):
        (working_dirs["scans"] / "page.png").touch()

        def ocr(path):
            auto_local.last_choice = {"engine": "vision", "quality": 0.2187}
            return "Grauman's Chinese"

        monkeypatch.setattr(batch, "build_ocr_fn", lambda *a, **k: ocr)

        run_batch(["--backend", "auto-local", "--manifest", "--no-telemetry"])

        (row,) = _rows(manifest_path)
        assert (row["backend"], row["engine"]) == ("auto-local", "vision")
        assert (row["quality"], row["quality_gate"]) == ("0.2187", "passed")

    def test_a_winner_the_gate_could_not_judge(self, working_dirs, manifest_path, monkeypatch):
        """auto-local skips its gate for a transcript outside the Latin script,
        and the manifest must say so rather than claiming the gate passed."""
        (working_dirs["scans"] / "page.png").touch()

        def ocr(path):
            auto_local.last_choice = {
                "engine": "vision",
                "quality": None,
                "quality_gate": "skipped",
            }
            return "Կիկոսի մահը"

        monkeypatch.setattr(batch, "build_ocr_fn", lambda *a, **k: ocr)

        run_batch(["--backend", "auto-local", "--manifest", "--no-telemetry"])

        (row,) = _rows(manifest_path)
        assert (row["status"], row["engine"]) == ("processed", "vision")
        assert (row["quality"], row["quality_gate"]) == ("", "skipped")
        assert row["transcript"] == "Կիկոսի մահը"

    def test_a_file_no_engine_could_read(self, working_dirs, manifest_path, monkeypatch):
        (working_dirs["scans"] / "ruined.jpg").touch()

        def ocr(path):
            auto_local.last_choice = {"engine": "vision", "quality": 0.0724}
            raise LowQualityError(
                "Best transcript (vision, score=0.0724) is below threshold 0.1000",
                scores={"vision": 0.0724, "easyocr": 0.0},
                transcripts={"vision": "ISIDE FACTS", "easyocr": ""},
            )

        monkeypatch.setattr(batch, "build_ocr_fn", lambda *a, **k: ocr)

        run_batch(["--backend", "auto-local", "--manifest", "--no-telemetry"])

        (row,) = _rows(manifest_path)
        assert (row["status"], row["engine"], row["quality"]) == ("triage", "vision", "0.0724")
        assert row["quality_gate"] == "failed"
        assert row["transcript"] == ""


MODEL = "v8@03f3f1d30b14b80bf3a04a72699be056b0113fd3"


def _events(log: Path, event: str) -> list[dict]:
    lines = log.read_text(encoding="utf-8").splitlines()
    return [record for record in map(json.loads, lines) if record["event"] == event]


class TestModelVersion:
    """Which model read the page, for the one engine whose weights are
    versioned apart from Tetrak. Recorded beside the transcript, in the row
    and in the run log, and never written into it."""

    @pytest.fixture(autouse=True)
    def armenian_installed(self, monkeypatch):
        """Let `--backend easyocr-hy` past the registry on a machine without
        the extra; every read is stubbed, so nothing of the library is used."""
        monkeypatch.setattr(armenian, "_IMPORT_OK", True)

    def test_an_easyocr_hy_row_names_its_weights(self, working_dirs, manifest_path, reads):
        (working_dirs["scans"] / "page.png").touch()
        reads(Transcript("Կիկոսի մահը", model_version=MODEL))

        run_batch(["--backend", "easyocr-hy", "--manifest", "--no-telemetry"])

        (row,) = _rows(manifest_path)
        assert (row["engine"], row["model_version"]) == ("easyocr-hy", MODEL)
        assert row["transcript"] == "Կիկոսի մահը"

    def test_an_engine_without_one_leaves_it_empty(self, working_dirs, manifest_path, reads):
        (working_dirs["scans"] / "page.png").touch()
        reads("A clean transcript")

        run_batch(["--manifest", "--no-telemetry"])

        (row,) = _rows(manifest_path)
        assert (row["engine"], row["model_version"]) == ("tesseract", "")

    def test_it_is_not_written_into_the_sidecar(self, working_dirs, manifest_path, reads):
        """A sidecar is indexed as text, so the version stays out of it."""
        (working_dirs["scans"] / "page.png").touch()
        reads(Transcript("Կիկոսի մահը", model_version=MODEL))

        run_batch(["--backend", "easyocr-hy", "--manifest", "--no-telemetry", "--format", "text"])

        sidecar = (working_dirs["processed"] / "page.txt").read_text(encoding="utf-8")
        assert "v8" not in sidecar

    def test_a_file_the_gate_rejects_still_names_it(
        self, working_dirs, manifest_path, reads, monkeypatch
    ):
        (working_dirs["scans"] / "faint.png").touch()
        reads(Transcript("unreadable smudge", model_version=MODEL))
        _gate(monkeypatch, 0.01)

        run_batch(["--backend", "easyocr-hy", "--manifest", "--no-telemetry", "--quality-gate"])

        (row,) = _rows(manifest_path)
        assert (row["status"], row["model_version"]) == ("triage", MODEL)

    def test_auto_local_passes_the_winners_through(self, working_dirs, manifest_path, monkeypatch):
        (working_dirs["scans"] / "page.png").touch()

        def ocr(path):
            auto_local.last_choice = {
                "engine": "easyocr-hy",
                "quality": None,
                "quality_gate": "skipped",
            }
            return Transcript("Կիկոսի մահը", model_version=MODEL)

        monkeypatch.setattr(batch, "build_ocr_fn", lambda *a, **k: ocr)

        run_batch(["--backend", "auto-local", "--manifest", "--no-telemetry"])

        (row,) = _rows(manifest_path)
        assert (row["backend"], row["engine"]) == ("auto-local", "easyocr-hy")
        assert row["model_version"] == MODEL

    def test_auto_local_names_it_for_a_winner_it_rejected(
        self, working_dirs, manifest_path, monkeypatch
    ):
        """The rejected transcripts are in the error, each as its engine returned it."""
        (working_dirs["scans"] / "ruined.jpg").touch()

        def ocr(path):
            auto_local.last_choice = {"engine": "easyocr-hy", "quality": 0.0724}
            raise LowQualityError(
                "Best transcript (easyocr-hy, score=0.0724) is below threshold 0.1000",
                scores={"easyocr-hy": 0.0724, "vision": 0.0},
                transcripts={
                    "easyocr-hy": Transcript("ISIDE FACTS", model_version=MODEL),
                    "vision": "",
                },
            )

        monkeypatch.setattr(batch, "build_ocr_fn", lambda *a, **k: ocr)

        run_batch(["--backend", "auto-local", "--manifest", "--no-telemetry"])

        (row,) = _rows(manifest_path)
        assert (row["status"], row["engine"]) == ("triage", "easyocr-hy")
        assert row["model_version"] == MODEL

    def test_a_document_read_page_by_page_names_it_once(
        self, working_dirs, manifest_path, reads, monkeypatch
    ):
        """Joining the pages makes a plain string, so the version has to be
        taken off them first, as the spans are."""
        (working_dirs["scans"] / "book.tif").touch()
        reads()
        monkeypatch.setattr(
            telemetry, "describe_file", lambda path: {"file": path.name, "pages": 2}
        )
        monkeypatch.setattr(
            batch,
            "transcribe_per_page",
            lambda path, ocr: [Transcript("մեկ", model_version=MODEL), Transcript("երկու")],
        )
        monkeypatch.setattr(
            outputs, "write", lambda name, source, text, directory, **options: directory / "x.pdf"
        )

        run_batch(["--backend", "easyocr-hy", "--manifest", "--no-telemetry", "--format", "pdf"])

        (row,) = _rows(manifest_path)
        assert (row["status"], row["model_version"]) == ("processed", MODEL)
        assert row["transcript"] == "մեկ\n\nերկու"

    def test_the_run_log_carries_the_same_value(self, working_dirs, manifest_path, reads, tmp_path):
        (working_dirs["scans"] / "page.png").touch()
        reads(Transcript("Կիկոսի մահը", model_version=MODEL))
        log = tmp_path / "telemetry.jsonl"

        run_batch(["--backend", "easyocr-hy", "--manifest", "--telemetry", str(log)])

        (row,) = _rows(manifest_path)
        (finish,) = _events(log, "file_finish")
        assert finish["model_version"] == row["model_version"] == MODEL

    def test_the_run_log_says_nothing_for_an_engine_without_one(
        self, working_dirs, reads, tmp_path
    ):
        (working_dirs["scans"] / "page.png").touch()
        reads("A clean transcript")
        log = tmp_path / "telemetry.jsonl"

        run_batch(["--telemetry", str(log)])

        (finish,) = _events(log, "file_finish")
        assert "model_version" not in finish

    def test_the_run_log_names_it_for_a_triaged_file(
        self, working_dirs, reads, monkeypatch, tmp_path
    ):
        (working_dirs["scans"] / "faint.png").touch()
        reads(Transcript("unreadable smudge", model_version=MODEL))
        _gate(monkeypatch, 0.01)
        log = tmp_path / "telemetry.jsonl"

        run_batch(["--backend", "easyocr-hy", "--quality-gate", "--telemetry", str(log)])

        (finish,) = _events(log, "file_finish")
        assert (finish["outcome"], finish["model_version"]) == ("triaged", MODEL)

    def test_a_file_read_but_not_written_names_it_in_both(
        self, working_dirs, manifest_path, reads, monkeypatch, tmp_path
    ):
        """The page was read before the writer failed, so the row and the
        event agree on which model read it."""
        (working_dirs["scans"] / "page.png").touch()
        reads(Transcript("Կիկոսի մահը", model_version=MODEL))

        def fails(name, source, text, directory, **options):
            raise OSError("disk full")

        monkeypatch.setattr(outputs, "write", fails)
        log = tmp_path / "telemetry.jsonl"

        assert run_batch(["--backend", "easyocr-hy", "--manifest", "--telemetry", str(log)]) == 1

        (row,) = _rows(manifest_path)
        (finish,) = _events(log, "file_finish")
        assert (row["status"], finish["outcome"], finish["stage"]) == ("error", "error", "output")
        assert finish["model_version"] == row["model_version"] == MODEL


class TestTheFile:
    def test_it_is_appended_to_across_runs(self, working_dirs, manifest_path, reads):
        reads()
        for name in ("one.png", "two.png"):
            (working_dirs["scans"] / name).touch()
            run_batch(["--manifest", "--no-telemetry"])

        assert [row["file"] for row in _rows(manifest_path)] == ["one.png", "two.png"]
        assert manifest_path.read_text(encoding="utf-8").count("file,status,") == 1

    def test_the_header_is_the_columns(self, working_dirs, manifest_path, reads):
        (working_dirs["scans"] / "page.png").touch()
        reads()

        run_batch(["--manifest", "--no-telemetry"])

        with manifest_path.open(newline="", encoding="utf-8") as handle:
            assert tuple(next(csv.reader(handle))) == COLUMNS

    def test_a_path_can_be_named(self, working_dirs, tmp_path, reads):
        (working_dirs["scans"] / "page.png").touch()
        reads()
        elsewhere = tmp_path / "reports" / "june.csv"

        run_batch(["--manifest", str(elsewhere), "--no-telemetry"])

        assert [row["file"] for row in _rows(elsewhere)] == ["page.png"]

    def test_a_different_header_is_refused_before_anything_moves(
        self, working_dirs, manifest_path, reads
    ):
        (working_dirs["scans"] / "page.png").touch()
        reads()
        manifest_path.write_text("filename,text\nold.png,hello\n", encoding="utf-8")

        assert run_batch(["--manifest", "--no-telemetry"]) == 1

        assert (working_dirs["scans"] / "page.png").exists()
        assert manifest_path.read_text(encoding="utf-8") == "filename,text\nold.png,hello\n"

    def test_the_run_is_the_telemetry_run(self, working_dirs, manifest_path, reads, tmp_path):
        (working_dirs["scans"] / "page.png").touch()
        reads()
        log = tmp_path / "telemetry.jsonl"

        run_batch(["--manifest", "--telemetry", str(log)])

        (row,) = _rows(manifest_path)
        assert row["run"] and row["run"] in log.read_text(encoding="utf-8")

    def test_an_unknown_column_is_a_bug(self, tmp_path):
        with pytest.raises(ValueError, match="not manifest columns"):
            Manifest(tmp_path / "m.csv").write(file="a.png", colour="red")

    def test_check_passes_a_new_or_empty_file(self, tmp_path):
        Manifest(tmp_path / "absent.csv").check()
        (tmp_path / "empty.csv").touch()
        Manifest(tmp_path / "empty.csv").check()

    def test_check_refuses_another_header(self, tmp_path):
        (tmp_path / "m.csv").write_text("a,b\n", encoding="utf-8")
        with pytest.raises(ManifestError):
            Manifest(tmp_path / "m.csv").check()


class TestTheCommandLine:
    def test_batch_forwards_the_flag(self, working_dirs, manifest_path, reads):
        (working_dirs["scans"] / "page.png").touch()
        reads()

        assert cli.main(["batch", "--manifest", "--no-telemetry"]) == 0

        assert [row["file"] for row in _rows(manifest_path)] == ["page.png"]

    def test_batch_forwards_a_path(self, working_dirs, tmp_path, reads):
        (working_dirs["scans"] / "page.png").touch()
        reads()

        assert cli.main(["batch", "--manifest", str(tmp_path / "m.csv"), "--no-telemetry"]) == 0

        assert (tmp_path / "m.csv").exists()
