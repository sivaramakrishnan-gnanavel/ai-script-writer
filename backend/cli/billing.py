import json

from fastapi import HTTPException

from backend.cli.report import report
from backend.core.config import load_environment
from backend.services.accounts import invite
from backend.services.billing import PAID_PLANS, reconcile_payments


def main():
    load_environment()
    import argparse

    parser = argparse.ArgumentParser()
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("invite")
    commands.add_parser("report")
    reconcile = commands.add_parser(
        "reconcile-payments",
        help="Apply or list verified, unmatched Razorpay payments.",
    )
    reconcile.add_argument("--subscription")
    reconcile.add_argument(
        "--account", help="Movie Labs account to link after verifying ownership"
    )
    reconcile.add_argument("--plan", choices=PAID_PLANS)
    args = parser.parse_args()
    if args.command == "invite":
        print(invite())
    elif args.command == "report":
        report()
    else:
        if (args.account or args.plan) and not (
            args.subscription and args.account and args.plan
        ):
            reconcile.error("linking requires --subscription, --account and --plan")
        try:
            result = reconcile_payments(args.subscription, args.account, args.plan)
        except HTTPException as error:
            reconcile.error(error.detail)
        print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
