# Mail Sentinel — Spam & Phishing Detector

A learning project that classifies email as spam or legitimate, explains risk signals, compares Logistic Regression, Multinomial Naive Bayes and Linear SVM, and keeps a local analysis history. The interface supports dark/light themes, pasted text, `.txt`/`.eml` files, and email screenshots (OCR).

## Run locally

```bash
python -m venv .venv
# Windows: .venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
python app.py
```

Open http://127.0.0.1:5000. The model trains from the included educational dataset at startup. The data is small and partly templated: accuracy figures are for demonstration and are not a production benchmark. Replace `data/emails.csv` with a representative, licensed, labeled dataset before relying on results.

## Features

- Paste text, upload `.txt`/`.eml`, or upload an email image. Image OCR runs in the browser with Tesseract.js; review the recognized text before analysis.
- Spam probability, risk level, classification rationale, suspicious term highlighting, URL/phishing checks, and sender checks.
- Compare the three models on a held-out test split with accuracy, precision, recall, and F1.
- Local dashboard statistics, recent history, CSV export, clear-history control, responsive layout, and saved dark/light theme.
- Email content is processed locally by the Flask app and history is stored in the browser. No email is sent to a third party by the app; OCR library loading uses a public CDN.

## Deploy to GitHub Pages

This is a Flask application, so GitHub Pages cannot run its Python backend. Deploy the full project to a Python host such as Render or Railway, and use GitHub for the source repository. A `render.yaml` is included for Render's blueprint deploy flow. Push this folder to your repository, then connect the repository to Render.

## Project layout

```text
app.py                 Flask API and model inference
train_model.py         Dataset loading and model evaluation
data/emails.csv        Small educational sample dataset
templates/index.html   Dashboard and analyzer
static/app.css         Responsive dark/light interface
static/app.js          Upload/OCR, charts, analysis and history UI
requirements.txt       Python dependencies
render.yaml            Render web service configuration
```

## Privacy and limitations

Do not use this educational demo to make security decisions. A model can miss attacks or flag legitimate mail. Avoid uploading sensitive email to a public deployment. The app keeps its history in local browser storage; uploaded files are parsed in memory and are not saved to disk.

