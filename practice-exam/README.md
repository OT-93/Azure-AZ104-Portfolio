# AZ-104 Practice Exam — Offline Web App (PWA)

🇺🇸 An offline exam simulator that I use to prepare for the **Microsoft AZ-104 (Azure Administrator)** exam. It runs in any browser and can be installed on an iPhone from Safari like a normal app.
I built it **with the help of Claude**, Anthropic's AI assistant: I defined the requirements (exam format, question types, timer modes, answer balancing) and I use it every day for my study. The code and the question pool were generated with AI assistance, based on the official exam skills outline and Microsoft Learn.

🇯🇵 **Microsoft AZ-104（Azure Administrator）** 試験対策のために使っている、オフライン対応の模擬試験アプリです。ブラウザで動作し、iPhone では Safari から通常のアプリのようにホーム画面に追加できます。
Anthropic の AI アシスタント **Claude の支援を受けて** 作成しました。要件（試験形式、問題形式、タイマー、正解位置のバランス）は私が定義し、毎日の学習で使用しています。コードと問題は、公式のスキル概要と Microsoft Learn をもとに AI の支援で作成しました。

**Open the app / アプリを開く:** https://ot-93.github.io/Azure-AZ104-Portfolio/practice-exam/

---

## Screenshots

| Home | Exam | Explanation | Results |
| :---: | :---: | :---: | :---: |
| <img src="screenshots/1-home.jpg" width="200" alt="Home screen with exam modes"> | <img src="screenshots/2-exam.jpg" width="200" alt="Build-list question during a timed exam"> | <img src="screenshots/3-explanation.jpg" width="200" alt="Answer feedback with explanation"> | <img src="screenshots/4-results.jpg" width="200" alt="Scaled score and score by skill area"> |

---

## Features

🇺🇸

* **500 original questions**, split across the 5 skill areas by their official weights: identities and governance 122, storage 95, compute 122, networking 95, monitoring and backup 66
* **Exam-style question types**: multiple choice, multiple select, Yes/No statement series, problem/solution ("Does this meet the goal?"), build list (sequence), drag-and-drop matching, hot area (drop-downs inside commands and templates)
* **Timed simulation**: 100 minutes / 50 questions (real exam length), plus 60, 40 and 20 minute modes with fewer questions
* **Next / Back** navigation, **flag for review**, review screen, auto-submit when time runs out
* **Scaled score 1–1000** (700 to pass) with a breakdown by skill area; partial credit for multi-part questions
* **Practice by skill area** with instant feedback, explanations and links to Microsoft Learn, plus a "retry my mistakes" mode
* **Hidden lesson panel** under every question: tap it to open, word for word, the lesson from my study notes on that topic, with the summary images, inside the app (no new pages). Topics I have not studied yet say which learning path will cover them
* **Works offline** (service worker); progress is saved only on the device (no server, no account, no tracking)
* **Updates itself**: when a new version is online, the app reloads on the home screen; during an exam it shows an *Update* button instead, so an exam is never interrupted
* **Balanced answers**, checked by a build script: correct answer in A/B/C/D 25% each, Yes/No statements about 50/50, option lengths kept similar so the longest option is not a hint

🇯🇵

* 公式の配分に沿って 5 つのスキル分野に分けた **オリジナル問題 500 問**
* 本番と同じ **問題形式**：単一選択、複数選択、Yes/No、問題/解決策、並べ替え、ドラッグ＆ドロップ、ホットエリア
* **本番形式の時間制限**：100 分 / 50 問、および 60・40・20 分モード
* **前へ / 次へ**、見直しフラグ、見直し画面、時間切れで自動提出
* **スケールスコア 1〜1000**（合格 700）とスキル分野別の結果
* **分野別の練習モード**（即時フィードバック、解説、Microsoft Learn へのリンク）と間違えた問題の復習
* 各問題の下に **折りたたみ式のレッスン欄**：その分野の学習ノート（図解つき）をアプリ内でそのまま表示
* **オフライン動作**、データは端末内のみに保存
* **自動アップデート**：新しいバージョンはホーム画面で自動的に反映。試験中は「Update」ボタンを表示し、試験を中断しない
* 正解位置（A/B/C/D 各 25%）と選択肢の長さのバランスをスクリプトで確認

---

## Install on iPhone (offline) / iPhone へのインストール

🇺🇸

1. Open the app link above in **Safari**.
2. Tap **Share** → **Add to Home Screen** → **Add**.
3. Open it once from the Home Screen while online. After that it works in airplane mode.

🇯🇵

1. 上のリンクを **Safari** で開きます。
2. **共有** → **ホーム画面に追加** → **追加** をタップします。
3. オンラインの状態でホーム画面から一度開きます。その後は機内モードでも使えます。

---

## Notes / 注意事項

🇺🇸

* Not affiliated with or endorsed by Microsoft. The questions are **original**, written in the style of the exam from the public skills outline and Microsoft Learn documentation. **No exam dumps** were used.
* The score is an estimate: Microsoft does not publish how scaled scores are calculated.
* Azure changes often. If you find a wrong or outdated question, please open an issue.

🇯🇵

* Microsoft とは無関係です。問題はすべて公開されているスキル概要と Microsoft Learn をもとにした **オリジナル** で、試験の流出問題（dump）は使用していません。
* スコアは目安です。
* Azure は頻繁に更新されるため、誤りや古い内容があれば Issue でお知らせください。

---

## How it is built

* Plain HTML, CSS and JavaScript, with no frameworks and no dependencies. Nothing to install to run it.
* `index.html`, `app.js`, `styles.css`: the app
* `sw.js`, `manifest.webmanifest`, `icons/`: offline support and iPhone installation (PWA)
* `src-data/*.js`: the questions, one file per skill area (questions in English, explanations in Italian with English key terms)
* `tools/build.mjs`: validates every question, balances answer positions and writes `data/questions.js` plus a quality report ([tools/last-report.txt](tools/last-report.txt))
* `tools/lessons.mjs`: turns my study log (Markdown) into `data/lessons.js` and resizes its images into `lessons/img/`; `lessons/topics.json` links each lesson to the question topics
* `tools/sw.mjs`: refreshes the offline file list in `sw.js` (run automatically by the other tools), so installed copies update themselves
* `tools/bundle.mjs`: creates a single self-contained HTML file in `dist/` that also works when opened directly from disk

```bash
cd practice-exam
node tools/build.mjs     # after editing src-data/*.js
node tools/lessons.mjs path/to/AZ-104_study_log.md   # after a new lesson
node tools/bundle.mjs    # optional: single-file version
python3 -m http.server   # then open http://localhost:8000
```
