#!/bin/bash

# 日本語フォントとロケールのセットアップ
echo "BEGIN: Japanese fonts and locale setup"
sudo apt-get update
sudo apt-get install -y \
    fonts-liberation \
    fonts-noto-cjk \
    fonts-ipafont-gothic \
    fonts-ipafont-mincho \
    locales

# 日本語ロケール生成
sudo locale-gen ja_JP.UTF-8

# APTキャッシュクリーンアップ
sudo rm -rf /var/lib/apt/lists/*
echo "END: Japanese fonts and locale setup"

# Git設定
echo "BEGIN: Git setup"
git config --local --bool push.autoSetupRemote true
echo "END: Git setup"

# cc-sdd導入
echo "BEGIN: cc-sdd setup"
yes | npx cc-sdd@latest --claude --lang ja
yes | npx cc-sdd@latest --claude-agent --lang ja
echo "END: cc-sdd setup"

# Codex
echo "BEGIN: Codex Setup"
npm i -g @openai/codex
# ホストと同期した認証情報ファイルをvscodeで読めるようにする
sudo chown -R vscode:vscode /home/vscode/.codex
echo "END: Codex Setup"

echo "Setup completed successfully!"