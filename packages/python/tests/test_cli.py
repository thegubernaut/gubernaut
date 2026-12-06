"""The CLI names itself by the command that ran it.

Two scripts run the same entry point, `gubernaut-proxy` and the older `gcc-proxy`. Before
1.0.3 both printed "usage: gcc-proxy", so a user who typed `gubernaut-proxy --help` was shown
a name they had not typed.
"""

from __future__ import annotations

import sys

import pytest

from gcc_proxy.__main__ import main


@pytest.mark.parametrize(
    ("argv0", "expected"),
    [
        ("/usr/local/bin/gubernaut-proxy", "usage: gubernaut-proxy"),
        ("/usr/local/bin/gcc-proxy", "usage: gcc-proxy"),
        ("/site-packages/gcc_proxy/__main__.py", "usage: python -m gcc_proxy"),
    ],
)
def test_help_prints_the_name_that_was_typed(monkeypatch, capsys, argv0, expected):
    monkeypatch.setattr(sys, "argv", [argv0, "--help"])
    with pytest.raises(SystemExit) as exit_info:
        main()
    assert exit_info.value.code == 0
    out = capsys.readouterr().out
    assert out.startswith(expected), out.splitlines()[0]
    assert "chat completions" in out, "the help says which route it governs"
