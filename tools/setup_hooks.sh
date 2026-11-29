#!/usr/bin/env bash
# One-time: enable the auto version-bump hook in this clone
git config core.hooksPath .githooks && echo "hooks enabled (.githooks/pre-commit)"
