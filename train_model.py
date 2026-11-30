"""Train and compare the three baseline text classifiers."""
from pathlib import Path

import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, f1_score, precision_score, recall_score
from sklearn.model_selection import train_test_split
from sklearn.naive_bayes import MultinomialNB
from sklearn.pipeline import Pipeline
from sklearn.svm import LinearSVC

DATA_PATH = Path(__file__).parent / "data" / "emails.csv"


def build_models():
    return {
        "Logistic Regression": Pipeline([
            ("tfidf", TfidfVectorizer(stop_words="english", ngram_range=(1, 2), sublinear_tf=True)),
            ("model", LogisticRegression(max_iter=1000, class_weight="balanced", random_state=42)),
        ]),
        "Naive Bayes": Pipeline([
            ("tfidf", TfidfVectorizer(stop_words="english", ngram_range=(1, 2), sublinear_tf=True)),
            ("model", MultinomialNB(alpha=0.35)),
        ]),
        "Linear SVM": Pipeline([
            ("tfidf", TfidfVectorizer(stop_words="english", ngram_range=(1, 2), sublinear_tf=True)),
            ("model", LinearSVC(class_weight="balanced", random_state=42)),
        ]),
    }


def train_and_compare():
    data = pd.read_csv(DATA_PATH).dropna(subset=["text", "label"])
    x_train, x_test, y_train, y_test = train_test_split(
        data.text.astype(str), data.label.astype(str), test_size=0.25,
        random_state=42, stratify=data.label.astype(str),
    )
    models, scores = build_models(), {}
    for name, model in models.items():
        model.fit(x_train, y_train)
        predicted = model.predict(x_test)
        scores[name] = {
            "accuracy": round(accuracy_score(y_test, predicted) * 100, 1),
            "precision": round(precision_score(y_test, predicted, pos_label="spam", zero_division=0) * 100, 1),
            "recall": round(recall_score(y_test, predicted, pos_label="spam", zero_division=0) * 100, 1),
            "f1": round(f1_score(y_test, predicted, pos_label="spam", zero_division=0) * 100, 1),
        }
    best_name = max(scores, key=lambda name: (scores[name]["f1"], scores[name]["accuracy"]))
    # Refit selected model on all available samples after evaluation.
    best = models[best_name]
    best.fit(data.text.astype(str), data.label.astype(str))
    return best, scores, best_name

