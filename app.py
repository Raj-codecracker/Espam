import re
from email import policy
from email.parser import BytesParser
from pathlib import Path

from flask import Flask, jsonify, render_template, request

from train_model import train_and_compare

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 2 * 1024 * 1024
MODEL, MODEL_SCORES, MODEL_NAME = train_and_compare()

KEYWORDS = {
    "urgent": "Urgent or high-pressure language",
    "act now": "Urgent call to action",
    "limited time": "Time-limited offer",
    "claim your": "Prize or reward claim language",
    "winner": "Prize or winner language",
    "won": "Prize or winner language",
    "free": "Unsolicited free offer",
    "guaranteed": "Unrealistic guarantee",
    "verify": "Request to verify account details",
    "password": "Credential-related language",
    "bank account": "Financial account request",
    "credit card": "Payment card request",
    "click here": "Direct link call to action",
    "risk free": "Unrealistic risk-free claim",
    "investment": "Unsolicited investment offer",
    "cash prize": "Cash prize language",
    "suspended": "Account threat language",
    "expires today": "Urgency or expiry language",
}
URL_RE = re.compile(r"(?:https?://|www\.)[^\s<>\"']+", re.I)
SUSPICIOUS_TLDS = (".ru", ".tk", ".top", ".xyz", ".click", ".zip")
SENDER_RE = re.compile(r"(?:from:\s*)?(?:[\w.+-]+@)?([\w.-]+\.[a-z]{2,})", re.I)


def analyze_signals(text, sender=""):
    lower = text.lower()
    hits = [{"term": term, "reason": reason} for term, reason in KEYWORDS.items() if term in lower]
    urls = URL_RE.findall(text)
    phishing = []
    for url in urls:
        domain = re.sub(r"^https?://", "", url, flags=re.I).split("/")[0].lower()
        if domain.startswith("www."):
            domain = domain[4:]
        if any(domain.endswith(tld) for tld in SUSPICIOUS_TLDS):
            phishing.append(f"Link uses an unusual domain ending: {domain}")
        if re.search(r"\d{5,}|-{2,}|secure|verify|login|account", domain):
            phishing.append(f"Link domain deserves review: {domain}")
    sender_match = SENDER_RE.search(sender)
    sender_domain = sender_match.group(1).lower() if sender_match else ""
    sender_flags = []
    if sender and not sender_match:
        sender_flags.append("Sender address could not be parsed")
    if sender_domain and any(sender_domain.endswith(tld) for tld in SUSPICIOUS_TLDS):
        sender_flags.append(f"Sender uses an unusual domain ending: {sender_domain}")
    if sender_domain and re.search(r"\d{5,}|-{2,}", sender_domain):
        sender_flags.append("Sender domain contains an unusual numeric or hyphen pattern")
    risk = min(100, len(hits) * 10 + len(urls) * 8 + len(phishing) * 18 + len(sender_flags) * 15)
    reasons = list(dict.fromkeys([h["reason"] for h in hits] + phishing + sender_flags))
    if not reasons:
        reasons = ["No obvious high-risk language or link patterns found"]
    return {"keywords": hits, "urls": urls, "phishing": phishing, "sender_flags": sender_flags,
            "risk_score": risk, "risk_level": "High" if risk >= 55 else "Medium" if risk >= 25 else "Low",
            "reasons": reasons}


def parse_upload(file):
    filename = (file.filename or "").lower()
    raw = file.read()
    if filename.endswith(".eml"):
        message = BytesParser(policy=policy.default).parsebytes(raw)
        parts = [f"Subject: {message.get('subject', '')}", f"From: {message.get('from', '')}"]
        body = message.get_body(preferencelist=("plain",))
        if body:
            try:
                parts.append(body.get_content())
            except (LookupError, UnicodeError):
                parts.append(body.get_payload(decode=True).decode("utf-8", errors="replace"))
        return "\n".join(str(part) for part in parts if part)
    return raw.decode("utf-8-sig", errors="replace")


@app.get("/")
def index():
    return render_template("index.html")


@app.get("/api/metrics")
def metrics():
    return jsonify({"models": MODEL_SCORES, "selected_model": MODEL_NAME,
                    "dataset_size": 100, "dataset_note": "Small educational sample; results are illustrative."})


@app.post("/api/analyze")
def analyze():
    text = request.form.get("text", "").strip()
    sender = request.form.get("sender", "").strip()
    uploaded = request.files.get("file")
    if uploaded and uploaded.filename:
        if not uploaded.filename.lower().endswith((".txt", ".eml")):
            return jsonify({"error": "Upload a .txt or .eml email. For screenshots, use the image OCR upload in the browser."}), 400
        text = parse_upload(uploaded).strip()
    if len(text) < 8:
        return jsonify({"error": "Add at least a few words of email content before analyzing."}), 400
    text = text[:30000]
    probability = None
    if hasattr(MODEL.named_steps["model"], "predict_proba"):
        probabilities = MODEL.predict_proba([text])[0]
        classes = list(MODEL.classes_)
        probability = float(probabilities[classes.index("spam")])
    else:
        decision = float(MODEL.decision_function([text])[0])
        probability = 1 / (1 + __import__("math").exp(-max(-30, min(30, decision))))
    label = "spam" if probability >= 0.5 else "ham"
    signals = analyze_signals(text, sender)
    # Combine model probability with transparent rule signals into a bounded risk score.
    rule_probability = signals["risk_score"] / 100
    risk_score = round(min(100, 0.78 * probability * 100 + 0.22 * signals["risk_score"]))
    if label == "ham" and signals["risk_score"] >= 55:
        signals["reasons"].append("Rule-based indicators found; review the message even though the model leans legitimate")
    return jsonify({"classification": "SPAM" if label == "spam" else "NOT SPAM",
                    "spam_probability": round(probability * 100, 1), "risk_score": risk_score,
                    "risk_level": "High" if risk_score >= 65 else "Medium" if risk_score >= 35 else "Low",
                    "model": MODEL_NAME, "signals": signals,
                    "explanation": "; ".join(signals["reasons"]), "text": text,
                    "sender": sender, "word_count": len(text.split()), "url_count": len(signals["urls"])})


@app.errorhandler(413)
def too_large(_error):
    return jsonify({"error": "That upload is too large. Maximum size is 2 MB."}), 413


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(__import__("os").environ.get("PORT", 5000)), debug=False)

