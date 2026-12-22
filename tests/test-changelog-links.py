#!/usr/bin/env python3
"""scripts/check-changelog-links.py accepts only new changelog entries that
link a pull request, issue or commit at their end."""
import os
from pathlib import Path
import subprocess
import tempfile
import unittest

SCRIPT = Path(__file__).resolve().parents[1] / "scripts/check-changelog-links.py"
PR = "https://github.com/OpenCCU/OpenCCU-Base/pull/1"
ISSUE = "https://github.com/OpenCCU/OpenCCU/issues/2"
COMMIT = "https://github.com/OpenCCU/OpenCCU-Base/commit/0123456789abcdef"

OLD = f"""# rfd ChangeLog

## 2.7.0 (2026-11-01)

* fix an old bug ([#1]({PR}), @a).
* an old entry without a link. (@a)
"""


class ChangelogLinksTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.repo = Path(self.tmp.name)
        env = {"GIT_AUTHOR_NAME": "t", "GIT_AUTHOR_EMAIL": "t@t",
               "GIT_COMMITTER_NAME": "t", "GIT_COMMITTER_EMAIL": "t@t"}
        self.env = {**os.environ, **env}
        self.git("init", "-q")
        self.commit({"src/rfd/CHANGELOG.md": OLD})
        self.base = self.git("rev-parse", "HEAD").strip()

    def tearDown(self):
        self.tmp.cleanup()

    def git(self, *args):
        return subprocess.run(["git", *args], cwd=self.repo, env=self.env,
                              check=True, capture_output=True, text=True).stdout

    def commit(self, files):
        for name, text in files.items():
            path = self.repo / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(text)
        self.git("add", "-A")
        self.git("commit", "-q", "-m", "change")

    def check(self):
        return subprocess.run(["python3", str(SCRIPT), self.base], cwd=self.repo,
                              capture_output=True, text=True)

    def sections(self):
        return subprocess.run(
            ["python3", str(SCRIPT.with_name("changelog-sections.py")),
             self.base, "HEAD"], cwd=self.repo, check=True,
            capture_output=True, text=True).stdout

    def add_unreleased(self, entry):
        head, rest = OLD.split("## 2.7.0", 1)
        self.commit({"src/rfd/CHANGELOG.md":
                     f"{head}## Unreleased\n\n{entry}\n\n## 2.7.0{rest}"})

    def test_entries_with_a_link_pass(self):
        for refs in (f"([#3]({PR}), fixes [#2]({ISSUE}), @a)",
                     f"(cf. [OpenCCU/OpenCCU#2]({ISSUE}))",
                     f"([0123456]({COMMIT}), @a)"):
            with self.subTest(refs=refs):
                self.git("reset", "-q", "--hard", self.base)
                self.add_unreleased(f"* fix a new bug.\n  {refs}")
                result = self.check()
                self.assertEqual(result.returncode, 0, result.stdout)

    def test_entries_without_a_link_fail(self):
        for refs in ("(@a)", "", f"(e.g. see [this]({PR}/files)) and more"):
            with self.subTest(refs=refs):
                self.git("reset", "-q", "--hard", self.base)
                self.add_unreleased(f"* fix a new bug. {refs}".rstrip())
                result = self.check()
                self.assertEqual(result.returncode, 1, result.stdout)
                self.assertIn("src/rfd/CHANGELOG.md (Unreleased)", result.stdout)
                self.assertIn("fix a new bug", result.stdout)

    def test_old_entries_and_new_authors_are_not_checked(self):
        # adding an author or renaming the section keeps an entry known
        self.commit({"src/rfd/CHANGELOG.md":
                     OLD.replace("@a).", "@a, @b).")
                        .replace("link. (@a)", "link. (@a, @b)")
                        .replace("2.7.0 (2026-11-01)", "2.7.0 (2026-11-02)")})
        result = self.check()
        self.assertEqual(result.returncode, 0, result.stdout)

    def test_changed_links_keep_an_entry_known(self):
        # e.g. a link added later or the links to ReGaHss pull requests
        self.commit({"src/rfd/CHANGELOG.md":
                     OLD.replace(f"([#1]({PR}), @a).", "(cf. [x](https://x.org))")
                        .replace("link. (@a)", f"link ([#2]({ISSUE}), @a).")})
        self.assertEqual(self.sections(), "")

    def test_text_changed_behind_the_beginning_keeps_an_entry_known(self):
        text = OLD.replace("fix an old bug (", "fix an old bug. It is gone (")
        self.commit({"src/rfd/CHANGELOG.md": text})
        self.assertEqual(self.sections(), "")
        # the same beginning with another link is another change
        self.commit({"src/rfd/CHANGELOG.md": text.replace(PR, PR + "2")
                                                 .replace("It is", "All")})
        self.assertIn("All gone", self.sections())

    def test_a_link_shared_in_the_text_does_not_hide_a_new_entry(self):
        entry = ("* improve the page. Fix {}, see [manual](https://x.org/m) "
                 "([#{}](https://github.com/OpenCCU/OpenCCU-Base/pull/{}), @a).\n")
        path = "src/rfd/CHANGELOG.md"
        self.commit({path: OLD + entry.format("labels", 10, 10)})
        self.base = self.git("rev-parse", "HEAD").strip()
        self.commit({path: OLD + entry.format("labels", 10, 10)
                     + entry.format("keys", 11, 11)})
        self.assertIn("Fix keys", self.sections())

    def test_authors_named_in_the_text_do_not_hide_a_change(self):
        path = "src/rfd/CHANGELOG.md"
        self.commit({path: OLD + "* fix a crash (see @a).\n"})
        self.base = self.git("rev-parse", "HEAD").strip()
        self.commit({path: OLD + "* fix a crash (see @a; it now waits).\n"})
        self.assertIn("it now waits", self.sections())

    def test_a_removed_link_is_found_by_the_check(self):
        self.commit({"src/rfd/CHANGELOG.md": OLD.replace(f"([#1]({PR}), @a)", "(@a)")})
        self.assertEqual(self.sections(), "")
        self.assertIn("fix an old bug", self.check().stdout)

    def test_reworded_and_plain_parentheses_are_new(self):
        self.commit({"src/rfd/CHANGELOG.md":
                     OLD.replace("fix an old bug", "fix a very old bug")
                        .replace("a link. (@a)", "a link (or two). (@a)")})
        text = self.sections()
        self.assertIn("a very old bug", text)
        self.assertIn("(or two)", text)

    def test_new_changelog_checks_only_recent_sections(self):
        self.commit({"src/hs485d/CHANGELOG.md":
                     "# hs485d ChangeLog\n\n## Unreleased\n\n* new entry. (@a)\n\n"
                     "## 1.0.0 (2001-01-01)\n\n* ancient entry. (@a)\n"})
        result = self.check()
        self.assertEqual(result.returncode, 1, result.stdout)
        self.assertIn("new entry", result.stdout)
        self.assertNotIn("ancient entry", result.stdout)


if __name__ == "__main__":
    unittest.main()
