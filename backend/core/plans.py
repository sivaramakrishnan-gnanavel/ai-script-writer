METRICS = ("projects", "minutes", "photos", "edits", "pages")
PLANS = {
    name: dict(price=price, **dict(zip(METRICS, limits)))
    for name, price, limits in [
        ("trial", 0, (1, 5, 3, 10, 1)),
        ("creator", 599, (3, 60, 30, 100, 10)),
        ("pro", 2499, (10, 300, 150, 500, 60)),
    ]
}
