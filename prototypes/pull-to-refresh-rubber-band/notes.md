iOS Mail-style pull-to-refresh: log-dampened drag past the top, spring snap-back on release
2026-04-13 02:45 — initial log curve at k=0.75 was too stiff — dropped to 0.55 so the pull feels alive
2026-04-13 02:45 — max pull was 30% — felt clipped; bumped to 40% which lets you see the full stretch
2026-04-13 02:45 — spring b=6/s=12 overshoots too much on release; settled on b=8/s=14 for a clean single bounce
