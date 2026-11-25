#!/usr/bin/env bash
# Prepares the app's signing key on GitHub.
# - The key is stored in the project only in locked (encrypted) form:
#   android-signing/release.p12.enc. It is useless without the owner's
#   APP_SIGNING_PASSWORD secret, which only GitHub's build robot can read.
# - The first time (no locked key yet), a new key is made, locked and saved
#   back to the project, so every later version uses the same key.
# Writes the unlocked key to $RUNNER_TEMP (wiped after each build) and tells
# Gradle where it is. The password is passed to Gradle by the workflow itself.
set -euo pipefail

LOCKED="android-signing/release.p12.enc"
KEY="$RUNNER_TEMP/release.p12"

if [ -z "${APP_SIGNING_PASSWORD:-}" ]; then
  echo "::error title=Signing password missing::The APP_SIGNING_PASSWORD secret has not been added to the GitHub repository yet."
  exit 1
fi
if [ "${#APP_SIGNING_PASSWORD}" -lt 12 ]; then
  echo "::error title=Signing password too short::APP_SIGNING_PASSWORD should be at least 12 characters."
  exit 1
fi

lock_opts=(-aes-256-cbc -pbkdf2 -iter 600000 -md sha256)

if [ -f "$LOCKED" ]; then
  if ! openssl enc -d "${lock_opts[@]}" -in "$LOCKED" -out "$KEY" -pass env:APP_SIGNING_PASSWORD 2>/dev/null \
     || ! keytool -list -keystore "$KEY" -storetype PKCS12 -storepass:env APP_SIGNING_PASSWORD -alias qqreader >/dev/null 2>&1; then
    echo "::error title=Signing password does not match::APP_SIGNING_PASSWORD does not unlock the saved signing key. It must be the same password as when the key was first made."
    exit 1
  fi
  echo "Signing key unlocked."
else
  if [ "${GITHUB_REF:-}" != "refs/heads/main" ]; then
    echo "::error title=No signing key yet::The first signing key can only be made by a build of the main branch."
    exit 1
  fi
  echo "No signing key yet: making one (once only)."
  keytool -genkeypair -storetype PKCS12 -keystore "$KEY" -alias qqreader \
    -keyalg RSA -keysize 4096 -validity 36500 -dname "CN=QQ Reader" \
    -storepass:env APP_SIGNING_PASSWORD -keypass:env APP_SIGNING_PASSWORD >/dev/null
  mkdir -p android-signing
  openssl enc -e "${lock_opts[@]}" -salt -in "$KEY" -out "$LOCKED" -pass env:APP_SIGNING_PASSWORD
  git config user.name "github-actions[bot]"
  git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
  git add "$LOCKED"
  git commit -m "Add locked app signing key (made by the GitHub build)" >/dev/null
  git pull --rebase origin main
  git push origin HEAD:main
  echo "New signing key made, locked and saved to the project."
fi

chmod 600 "$KEY"
echo "QQ_KEYSTORE_FILE=$KEY" >> "$GITHUB_ENV"
