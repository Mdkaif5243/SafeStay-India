from __future__ import annotations

import json
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np

ROOT_DIR = Path(__file__).resolve().parents[2]
BENCH_DIR = ROOT_DIR / "docs" / "benchmarks"
JSON_PATH = BENCH_DIR / "gas_benchmark.json"
OUT_PNG = BENCH_DIR / "gas_benchmark.png"


def main() -> None:
    data = json.loads(JSON_PATH.read_text(encoding="utf-8"))
    ops = data["operations"]
    comp = data["comparison"]

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(12.2, 5.2), dpi=300)

    # Panel 1: Zero-PII SafeStay Hash vs. Naive Raw PII
    labels_p1 = [
        "SafeStayRegistry\n(keccak256 Hash | 0B PII)",
        "NaivePIIRegistry\n(Raw KYC | ~295B PII)",
    ]
    gas_p1 = [
        ops["anchor_credential_safestay_avg"]["gas"],
        ops["anchor_credential_naive_pii_avg"]["gas"],
    ]
    colors_p1 = ["#10B981", "#EF4444"]

    bars1 = ax1.bar(labels_p1, gas_p1, color=colors_p1, width=0.52, edgecolor="white")
    for bar, val in zip(bars1, gas_p1):
        ax1.text(
            bar.get_x() + bar.get_width() / 2.0,
            val + 9000,
            f"{val:,} gas",
            ha="center",
            va="bottom",
            fontsize=10,
            fontweight="bold",
        )

    ax1.annotate(
        f"-{comp['gas_reduction_percent']:.2f}% Gas Saved\n(10k tourists: Rs.{comp['cost_for_10000_tourists_safestay_inr']:,.0f} vs Rs.{comp['cost_for_10000_tourists_naive_pii_inr']:,.0f})",
        xy=(0, gas_p1[0]),
        xytext=(0.15, gas_p1[1] * 0.72),
        fontsize=9.2,
        fontweight="bold",
        color="#065F46",
        bbox=dict(boxstyle="round,pad=0.45", facecolor="#D1FAE5", edgecolor="#10B981", lw=1.2),
        arrowprops=dict(arrowstyle="->", color="#059669", lw=1.6),
    )

    ax1.set_ylabel("EVM Gas Used per Tourist", fontsize=10.5, fontweight="bold")
    ax1.set_title("On-Chain Credential Anchoring: Zero-PII vs. Raw PII", fontsize=11, fontweight="bold", pad=12)
    ax1.set_ylim(0, max(gas_p1) * 1.18)
    ax1.grid(axis="y", linestyle="--", alpha=0.4)

    # Panel 2: SafeStayRegistry Full Lifecycle Gas Breakdown
    lifecycle_labels = [
        "registerIssuer()",
        "anchorCredential()",
        "revokeCredential()",
        "revokeIssuer()",
        "verify() [view]",
    ]
    lifecycle_gas = [
        ops["register_issuer"]["gas"],
        ops["anchor_credential_safestay_avg"]["gas"],
        ops["revoke_credential"]["gas"],
        ops["revoke_issuer"]["gas"],
        0,
    ]
    colors_p2 = ["#2563EB", "#10B981", "#F59E0B", "#8B5CF6", "#6B7280"]

    y_pos = np.arange(len(lifecycle_labels))
    bars2 = ax2.barh(y_pos, lifecycle_gas, color=colors_p2, height=0.55, edgecolor="white")
    for bar, val in zip(bars2, lifecycle_gas):
        label_txt = "0 gas (free RPC call)" if val == 0 else f"{val:,} gas"
        ax2.text(
            val + 2500,
            bar.get_y() + bar.get_height() / 2.0,
            label_txt,
            va="center",
            ha="left",
            fontsize=9.5,
            fontweight="bold",
        )

    ax2.set_yticks(y_pos)
    ax2.set_yticklabels(lifecycle_labels, fontsize=9.8, fontweight="bold")
    ax2.invert_yaxis()
    ax2.set_xlabel("EVM Gas Units (Lower is Better)", fontsize=10.5, fontweight="bold")
    ax2.set_title("SafeStayRegistry Lifecycle Gas Profile", fontsize=11, fontweight="bold", pad=12)
    ax2.set_xlim(0, max(lifecycle_gas) * 1.38)
    ax2.grid(axis="x", linestyle="--", alpha=0.4)

    fig.suptitle(
        "SafeStay India — Smart Contract Gas & DPDP Zero-PII Efficiency Benchmark",
        fontsize=12.5,
        fontweight="bold",
        y=1.02,
    )
    plt.tight_layout()
    plt.savefig(OUT_PNG, bbox_inches="tight")
    plt.close()
    print(f"[DONE] Saved gas chart to: {OUT_PNG}")


if __name__ == "__main__":
    main()