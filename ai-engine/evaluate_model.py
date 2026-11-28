from __future__ import annotations

import json
import sys
import time
from pathlib import Path
from typing import Dict, Tuple

import matplotlib
matplotlib.use("Agg")  # Headless rendering for clean PNG export
import matplotlib.pyplot as plt
import numpy as np
from sklearn.metrics import (
    auc,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
    roc_curve,
)
from sklearn.neighbors import LocalOutlierFactor
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import OneClassSVM

AI_DIR = Path(__file__).resolve().parent
ROOT_DIR = AI_DIR.parent
OUT_DIR = ROOT_DIR / "docs" / "benchmarks"
if str(AI_DIR) not in sys.path:
    sys.path.insert(0, str(AI_DIR))

from model import TrajectoryAnomalyModel, _generate_synthetic_training_data


def generate_unseen_test_set(seed: int = 2026) -> Tuple[np.ndarray, np.ndarray, np.ndarray]:
    """
    Generate an unseen held-out test set (distinct from training seed=42)
    covering normal trajectories and 4 realistic tourist anomaly scenarios.
    Returns: (X_test, y_true [0=normal, 1=anomaly], categories)
    """
    rng = np.random.default_rng(seed)

    # 1) Normal tourist pings (1,000 samples)
    n_normal = 1000
    normal_X = np.column_stack([
        np.clip(rng.exponential(scale=55.0, size=n_normal), 0.0, 320.0),
        np.clip(rng.normal(loc=2.8, scale=2.2, size=n_normal), 0.3, 16.0),
        np.clip(rng.exponential(scale=3.5, size=n_normal), 0.0, 14.0),
        rng.choice([0.0, 1.0], size=n_normal, p=[0.97, 0.03]),
        rng.choice([0.0, 1.0], size=n_normal, p=[0.88, 0.12]),
    ])

    # 2) Route deviation anomalies (>550m off safe corridor)
    n_dev = 80
    anom_dev = np.column_stack([
        rng.uniform(550.0, 3500.0, size=n_dev),
        rng.uniform(0.5, 12.0, size=n_dev),
        rng.uniform(0.0, 15.0, size=n_dev),
        rng.choice([0.0, 1.0], size=n_dev, p=[0.7, 0.3]),
        rng.choice([0.0, 1.0], size=n_dev, p=[0.5, 0.5]),
    ])

    # 3) Prolonged remote / nighttime inactivity (>=22m stationary)
    n_stat = 80
    anom_stat = np.column_stack([
        rng.uniform(120.0, 1200.0, size=n_stat),
        rng.uniform(0.0, 0.15, size=n_stat),
        rng.uniform(22.0, 120.0, size=n_stat),
        rng.choice([0.0, 1.0, 2.0], size=n_stat, p=[0.4, 0.4, 0.2]),
        rng.choice([0.0, 1.0], size=n_stat, p=[0.25, 0.75]),
    ])

    # 4) High-risk / restricted zone intrusion or erratic speed spikes
    n_zone = 80
    anom_zone = np.column_stack([
        rng.uniform(200.0, 2000.0, size=n_zone),
        rng.choice([0.2, 42.0], size=n_zone, p=[0.6, 0.4]) + rng.uniform(0.0, 15.0, size=n_zone),
        rng.uniform(0.0, 40.0, size=n_zone),
        rng.choice([1.0, 2.0], size=n_zone, p=[0.45, 0.55]),
        rng.choice([0.0, 1.0], size=n_zone, p=[0.4, 0.6]),
    ])

    # 5) Subtle multi-factor compound anomalies (each single feature stays
    #    just below rigid static thresholds, testing multivariate ML strength)
    n_compound = 60
    anom_compound = np.column_stack([
        rng.uniform(360.0, 490.0, size=n_compound),   # < 500m rule threshold
        rng.uniform(0.02, 0.25, size=n_compound),     # abnormally slow/stalled
        rng.uniform(15.0, 19.5, size=n_compound),     # < 20m rule threshold
        np.ones(n_compound),                          # moderate risk zone (level 1)
        np.ones(n_compound),                          # nighttime
    ])

    X_test = np.vstack([normal_X, anom_dev, anom_stat, anom_zone, anom_compound])
    y_true = np.concatenate([
        np.zeros(n_normal, dtype=int),
        np.ones(n_dev + n_stat + n_zone + n_compound, dtype=int),
    ])
    categories = np.concatenate([
        np.full(n_normal, "Normal"),
        np.full(n_dev, "Route Deviation"),
        np.full(n_stat, "Prolonged Inactivity"),
        np.full(n_zone, "High-Risk Zone / Speed"),
        np.full(n_compound, "Subtle Multi-Factor"),
    ])
    return X_test, y_true, categories


def rule_based_predict(X: np.ndarray) -> Tuple[np.ndarray, np.ndarray]:
    """Static threshold baseline representing naive if/else geofence rules."""
    route_dev = X[:, 0]
    speed = X[:, 1]
    stat_min = X[:, 2]
    zone_risk = X[:, 3]

    is_anom = (
        (route_dev > 500.0)
        | (stat_min >= 20.0)
        | (zone_risk >= 2.0)
        | (speed > 30.0)
    )
    # Heuristic continuous risk score for comparison
    score = np.clip(
        0.35 * (route_dev / 500.0)
        + 0.35 * (stat_min / 20.0)
        + 0.20 * (zone_risk / 2.0)
        + 0.10 * (speed / 30.0),
        0.0,
        2.0,
    )
    return is_anom.astype(int), score


def measure_latency_ms(predict_fn, X_sample: np.ndarray, runs: int = 200) -> float:
    """Measure average real-time inference latency (ms per single GPS ping)."""
    single = X_sample[:1]
    # Warm-up
    for _ in range(5):
        predict_fn(single)
    t0 = time.perf_counter()
    for i in range(runs):
        predict_fn(X_sample[i % len(X_sample) : (i % len(X_sample)) + 1])
    elapsed_ms = (time.perf_counter() - t0) * 1000.0 / runs
    return round(elapsed_ms, 3)


def evaluate_predictions(
    y_true: np.ndarray,
    y_pred: np.ndarray,
    y_score: np.ndarray,
    categories: np.ndarray,
    latency_ms: float,
) -> Dict:
    cm = confusion_matrix(y_true, y_pred)
    tn, fp, fn, tp = cm.ravel()
    fpr_val = fp / (fp + tn) if (fp + tn) else 0.0

    cat_recall = {}
    for cat in ["Route Deviation", "Prolonged Inactivity", "High-Risk Zone / Speed", "Subtle Multi-Factor"]:
        mask = categories == cat
        cat_recall[cat] = round(float(np.mean(y_pred[mask] == 1)), 4)

    return {
        "precision": round(float(precision_score(y_true, y_pred, zero_division=0)), 4),
        "recall": round(float(recall_score(y_true, y_pred, zero_division=0)), 4),
        "f1_score": round(float(f1_score(y_true, y_pred, zero_division=0)), 4),
        "roc_auc": round(float(roc_auc_score(y_true, y_score)), 4),
        "false_positive_rate": round(float(fpr_val), 4),
        "latency_ms_per_ping": latency_ms,
        "confusion_matrix": {"tn": int(tn), "fp": int(fp), "fn": int(fn), "tp": int(tp)},
        "category_recall": cat_recall,
    }


def plot_model_comparison(results: Dict[str, Dict], out_path: Path) -> None:
    models = list(results.keys())
    metrics = ["precision", "recall", "f1_score", "roc_auc"]
    labels = ["Precision", "Recall", "F1-Score", "ROC-AUC"]
    colors = ["#2563EB", "#10B981", "#F59E0B", "#7C3AED"]

    x = np.arange(len(models))
    width = 0.19

    fig, ax = plt.subplots(figsize=(10.5, 5.8), dpi=300)
    for idx, (m_key, m_label, color) in enumerate(zip(metrics, labels, colors)):
        vals = [results[m][m_key] * 100.0 for m in models]
        bars = ax.bar(x + (idx - 1.5) * width, vals, width, label=m_label, color=color, edgecolor="white")
        for bar, val in zip(bars, vals):
            ax.text(
                bar.get_x() + bar.get_width() / 2.0,
                bar.get_height() + 1.0,
                f"{val:.1f}%",
                ha="center",
                va="bottom",
                fontsize=7.5,
                fontweight="bold",
            )

    ax.set_ylabel("Score (%)", fontsize=11, fontweight="bold")
    ax.set_title("SafeStay India — Tourist Anomaly Detection Model Benchmark (Unseen Test Set, N=1,300)", fontsize=12, fontweight="bold", pad=14)
    ax.set_xticks(x)
    ax.set_xticklabels(models, fontsize=10, fontweight="bold")
    ax.set_ylim(0, 112)
    ax.grid(axis="y", linestyle="--", alpha=0.4)
    ax.legend(loc="upper center", bbox_to_anchor=(0.5, -0.10), ncol=4, frameon=False, fontsize=10)
    plt.tight_layout()
    plt.savefig(out_path, bbox_inches="tight")
    plt.close()


def plot_confusion_matrices(results: Dict[str, Dict], out_path: Path) -> None:
    fig, axes = plt.subplots(1, 2, figsize=(10.5, 4.6), dpi=300)
    pair = ["Static Rule-Based", "SafeStay IsolationForest"]

    for ax, name in zip(axes, pair):
        c = results[name]["confusion_matrix"]
        mat = np.array([[c["tn"], c["fp"]], [c["fn"], c["tp"]]])
        ax.imshow(mat, cmap="Blues", aspect="auto")

        total = mat.sum()
        cell_labels = [["TN", "FP"], ["FN", "TP"]]
        for i in range(2):
            for j in range(2):
                val = mat[i, j]
                pct = val / total * 100.0
                color = "white" if val > mat.max() * 0.55 else "#111827"
                ax.text(
                    j,
                    i,
                    f"{cell_labels[i][j]}: {val}\n({pct:.1f}%)",
                    ha="center",
                    va="center",
                    color=color,
                    fontsize=11,
                    fontweight="bold",
                )

        ax.set_xticks([0, 1])
        ax.set_yticks([0, 1])
        ax.set_xticklabels(["Predicted Normal", "Predicted Anomaly"], fontsize=9.5)
        ax.set_yticklabels(["Actual Normal", "Actual Anomaly"], fontsize=9.5)
        ax.set_title(f"{name}\nF1 = {results[name]['f1_score']*100:.1f}% | Recall = {results[name]['recall']*100:.1f}%", fontsize=10.5, fontweight="bold", pad=10)

    fig.suptitle("Confusion Matrix Comparison: Naive Rules vs. SafeStay IsolationForest", fontsize=12.5, fontweight="bold", y=1.02)
    plt.tight_layout()
    plt.savefig(out_path, bbox_inches="tight")
    plt.close()


def plot_roc_curves(roc_data: Dict[str, Tuple[np.ndarray, np.ndarray, float]], out_path: Path) -> None:
    fig, ax = plt.subplots(figsize=(7.5, 5.8), dpi=300)
    palette = {
        "SafeStay IsolationForest": ("#2563EB", "-", 2.6),
        "One-Class SVM (RBF)": ("#10B981", "--", 2.0),
        "Local Outlier Factor": ("#F59E0B", "-.", 2.0),
        "Static Rule-Based": ("#EF4444", ":", 2.0),
    }

    for name, (fpr, tpr, roc_auc) in roc_data.items():
        color, style, lw = palette[name]
        ax.plot(fpr, tpr, color=color, linestyle=style, linewidth=lw, label=f"{name} (AUC = {roc_auc:.4f})")

    ax.plot([0, 1], [0, 1], color="#9CA3AF", linestyle="--", linewidth=1.2, label="Random Chance (AUC = 0.5000)")
    ax.set_xlabel("False Positive Rate (FPR)", fontsize=11, fontweight="bold")
    ax.set_ylabel("True Positive Rate (Recall)", fontsize=11, fontweight="bold")
    ax.set_title("ROC Curve Comparison — SafeStay India AI Engine", fontsize=12, fontweight="bold", pad=12)
    ax.grid(True, linestyle="--", alpha=0.4)
    ax.legend(loc="lower right", fontsize=9.5, frameon=True)
    plt.tight_layout()
    plt.savefig(out_path, bbox_inches="tight")
    plt.close()


def plot_score_distribution(y_true: np.ndarray, iforest_probs: np.ndarray, out_path: Path) -> None:
    fig, ax = plt.subplots(figsize=(8.8, 4.8), dpi=300)
    norm_scores = iforest_probs[y_true == 0]
    anom_scores = iforest_probs[y_true == 1]

    bins = np.linspace(0.0, 1.0, 32)
    ax.hist(norm_scores, bins=bins, alpha=0.65, color="#10B981", label=f"Normal Pings (n={len(norm_scores)})", density=True)
    ax.hist(anom_scores, bins=bins, alpha=0.65, color="#EF4444", label=f"Anomalous Pings (n={len(anom_scores)})", density=True)
    ax.axvline(0.50, color="#111827", linestyle="--", linewidth=2.0, label="Decision Boundary (Score = 0.50)")

    ax.set_xlabel("Normalized Anomaly Probability — 1 / (1 + exp(6 * decision))", fontsize=10.5, fontweight="bold")
    ax.set_ylabel("Probability Density", fontsize=10.5, fontweight="bold")
    ax.set_title("SafeStay IsolationForest — Anomaly Score Separation (Normal vs. Threat Pings)", fontsize=11.5, fontweight="bold", pad=12)
    ax.grid(axis="y", linestyle="--", alpha=0.4)
    ax.legend(loc="upper center", fontsize=9.5, frameon=True)
    plt.tight_layout()
    plt.savefig(out_path, bbox_inches="tight")
    plt.close()


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    print("[SafeStay Benchmark] Loading training data & unseen held-out test set (N=1,300)...")

    X_train = _generate_synthetic_training_data(seed=42)
    X_test, y_true, categories = generate_unseen_test_set(seed=2026)

    # 1) Deployed SafeStay IsolationForest model (directly from model.py)
    safestay_model = TrajectoryAnomalyModel()
    iforest_pipe = safestay_model.pipeline
    iforest_decisions = iforest_pipe.decision_function(X_test)
    iforest_probs = 1.0 / (1.0 + np.exp(np.clip(6.0 * iforest_decisions, -50.0, 50.0)))
    iforest_pred = (iforest_pipe.predict(X_test) == -1).astype(int)
    iforest_lat = measure_latency_ms(iforest_pipe.predict, X_test)

    # 2) One-Class SVM comparator (trained on same X_train)
    ocsvm_pipe = Pipeline([
        ("scaler", StandardScaler()),
        ("ocsvm", OneClassSVM(kernel="rbf", nu=0.11, gamma="scale")),
    ])
    ocsvm_pipe.fit(X_train)
    ocsvm_score = -ocsvm_pipe.decision_function(X_test)
    ocsvm_pred = (ocsvm_pipe.predict(X_test) == -1).astype(int)
    ocsvm_lat = measure_latency_ms(ocsvm_pipe.predict, X_test)

    # 3) Local Outlier Factor comparator (novelty detection mode)
    lof_pipe = Pipeline([
        ("scaler", StandardScaler()),
        ("lof", LocalOutlierFactor(n_neighbors=25, contamination=0.11, novelty=True)),
    ])
    lof_pipe.fit(X_train)
    lof_score = -lof_pipe.decision_function(X_test)
    lof_pred = (lof_pipe.predict(X_test) == -1).astype(int)
    lof_lat = measure_latency_ms(lof_pipe.predict, X_test)

    # 4) Static Rule-Based Baseline
    rule_pred, rule_score = rule_based_predict(X_test)
    rule_lat = measure_latency_ms(lambda arr: rule_based_predict(arr)[0], X_test)

    results = {
        "Static Rule-Based": evaluate_predictions(y_true, rule_pred, rule_score, categories, rule_lat),
        "One-Class SVM (RBF)": evaluate_predictions(y_true, ocsvm_pred, ocsvm_score, categories, ocsvm_lat),
        "Local Outlier Factor": evaluate_predictions(y_true, lof_pred, lof_score, categories, lof_lat),
        "SafeStay IsolationForest": evaluate_predictions(y_true, iforest_pred, iforest_probs, categories, iforest_lat),
    }

    roc_data = {}
    for name, scores in [
        ("SafeStay IsolationForest", iforest_probs),
        ("One-Class SVM (RBF)", ocsvm_score),
        ("Local Outlier Factor", lof_score),
        ("Static Rule-Based", rule_score),
    ]:
        fpr, tpr, _ = roc_curve(y_true, scores)
        roc_data[name] = (fpr, tpr, auc(fpr, tpr))

    # Generate high-resolution report charts
    plot_model_comparison(results, OUT_DIR / "model_comparison.png")
    plot_confusion_matrices(results, OUT_DIR / "confusion_matrix.png")
    plot_roc_curves(roc_data, OUT_DIR / "roc_curves.png")
    plot_score_distribution(y_true, iforest_probs, OUT_DIR / "score_distribution.png")

    summary_path = OUT_DIR / "benchmark_summary.json"
    summary_path.write_text(json.dumps(results, indent=2), encoding="utf-8")

    # Print clean CLI table
    print("\n" + "=" * 88)
    print(f"{'Model':<26} | {'Prec':>6} | {'Recall':>6} | {'F1':>6} | {'AUC':>6} | {'FPR':>6} | {'Latency':>9}")
    print("-" * 88)
    for name, m in results.items():
        print(
            f"{name:<26} | "
            f"{m['precision']*100:>5.1f}% | "
            f"{m['recall']*100:>5.1f}% | "
            f"{m['f1_score']*100:>5.1f}% | "
            f"{m['roc_auc']*100:>5.1f}% | "
            f"{m['false_positive_rate']*100:>5.1f}% | "
            f"{m['latency_ms_per_ping']:>6.2f} ms"
        )
    print("=" * 88)

    print("\nDetection Recall by Anomaly Scenario (Rule-Based vs. SafeStay IsolationForest):")
    for cat in ["Route Deviation", "Prolonged Inactivity", "High-Risk Zone / Speed", "Subtle Multi-Factor"]:
        r_rule = results["Static Rule-Based"]["category_recall"][cat] * 100
        r_iso = results["SafeStay IsolationForest"]["category_recall"][cat] * 100
        print(f"  - {cat:<24}: Rule-Based = {r_rule:5.1f}%  |  SafeStay IsolationForest = {r_iso:5.1f}%")

    print(f"\n[DONE] Saved 4 charts + JSON report to: {OUT_DIR}")


if __name__ == "__main__":
    main()