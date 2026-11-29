import json

from backend.repositories.ledger import ledger


def report():
    """Month-to-date collections and modeled Gemini spend; operator-only CLI."""
    from datetime import datetime, timezone

    beginning = (
        datetime.now(timezone.utc)
        .replace(day=1, hour=0, minute=0, second=0, microsecond=0)
        .timestamp()
    )
    usd = 0
    with ledger() as repo:
        receipts, events = repo.report_totals(beginning)
    for row in events:
        usage = json.loads(row or "{}")
        audio = sum(
            x.get("tokenCount", 0)
            for x in usage.get("promptTokensDetails", [])
            if x.get("modality") == "AUDIO"
        )
        usd += (
            (usage.get("promptTokenCount", 0) - audio) * 0.25
            + audio * 0.50
            + (
                usage.get("candidatesTokenCount", 0)
                + usage.get("thoughtsTokenCount", 0)
            )
            * 1.5
        ) / 1_000_000
    print(
        json.dumps(
            {
                "captured_receipts_inr_before_fees_tax_refunds": receipts,
                "attempts": len(events),
                "attempts_without_provider_token_data": sum(not row for row in events),
                "estimated_flash_lite_cost_usd_at_paid_rates": round(usd, 6),
                "target_allocations_on_receipts_before_adjustments_inr": {
                    k: round(receipts * v, 2)
                    for k, v in [
                        ("delivery", 0.25),
                        ("marketing", 0.25),
                        ("people", 0.1),
                        ("operating_profit", 0.4),
                    ]
                },
            },
            indent=2,
        )
    )
