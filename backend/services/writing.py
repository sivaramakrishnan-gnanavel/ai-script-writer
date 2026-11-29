import hashlib
import json
import math
import time
from collections.abc import Callable

from fastapi import HTTPException

from backend.repositories.ledger import TranslationResult, ledger
from backend.schemas import AIInput
from backend.services import billing


def cached_translation(request_id: str):
    with ledger() as repo:
        row = repo.session.get(TranslationResult, (billing.member.get(), request_id))
        return {"result": json.loads(row.response) if row and row.response else None}


def run_ai(data: AIInput, generate: Callable[[str], dict]):
    if data.action == "translate" and data.request_id:
        return translate_once(data, generate)
    return charged_response(data, generate)


def charged_response(data: AIInput, generate: Callable[[str], dict]):
    metric = "pages" if data.action == "translate" else "edits"
    units = max(1, math.ceil(len(data.text.split()) / 250)) if metric == "pages" else 1
    with billing.charge(data.action, metric, units, data.project):
        return generate_response(data, generate)


def translate_once(data: AIInput, generate: Callable[[str], dict]):
    """Retain paid translations across lost responses and interrupted UI batches."""
    account = billing.member.get()
    fingerprint = hashlib.sha256(
        data.model_dump_json(exclude={"request_id"}).encode()
    ).hexdigest()
    key = (account, data.request_id)
    with ledger(write=True) as repo:
        previous = repo.session.get(TranslationResult, key)
        if previous:
            if previous.fingerprint != fingerprint:
                raise HTTPException(409, "Translation request ID has different input.")
            if previous.response is not None:
                return json.loads(previous.response)
            if previous.started > time.time() - 900:
                raise HTTPException(
                    409, "Translation is already running. Retry shortly."
                )
            previous.started = int(time.time())
        else:
            repo.session.add(
                TranslationResult(
                    account=account,
                    request_id=data.request_id,
                    fingerprint=fingerprint,
                    started=int(time.time()),
                )
            )
    try:
        # Cache and usage completion commit together before sending a response.
        units = max(1, math.ceil(len(data.text.split()) / 250))

        def complete(repo):
            repo.session.get(TranslationResult, key).response = json.dumps(result)

        with billing.charge(
            data.action, "pages", units, data.project, complete=complete
        ):
            result = generate_response(data, generate)
        return result
    except Exception:
        with ledger(write=True) as repo:
            row = repo.session.get(TranslationResult, key)
            if row and row.response is None:
                repo.session.delete(row)
        raise


def generate_response(data: AIInput, generate: Callable[[str], dict]):
    contracts = {
        "chat": 'Answer the question. Return {"text":"answer"}.',
        "improve": 'Polish the selected passage. Return {"suggestions":["alternative 1","alternative 2"]}.',
        "fix": 'Correct grammar and spelling while preserving meaning. Return {"suggestions":["corrected passage"]}.',
        "shorten": 'Make the passage concise without cutting essential meaning. Return {"suggestions":["shorter passage"]}.',
        "recommend": 'Offer three distinct alternative phrasings. Return {"suggestions":["one","two","three"]}.',
        "complete": 'Suggest three short continuations at the caret, grounded in narration and preceding text. Return {"options":[[{"k":"act","text":"..."}]]}. Each option is an array of blocks. k must be slug, act, char or dlg.',
        "generate": 'Format the narration into the requested document. Return {"blocks":[{"k":"act","text":"..."}]}. k must be slug, act, char or dlg. Do not invent source facts.',
        "translate": 'Translate the supplied blocks, preserving each k and order. Return {"blocks":[{"k":"act","text":"..."}]}.',
        "insights": 'Extract characters, locations, props and scenes explicitly present in the draft. Return {"chars":[],"locs":[],"props":[],"scenes":[]}.',
    }
    result = generate(contracts[data.action] + "\nInput: " + data.model_dump_json())
    if data.action == "chat":
        if not isinstance(result.get("text"), str) or not result["text"].strip():
            raise HTTPException(502, "Invalid AI answer")
    elif data.action == "insights":
        if not all(
            isinstance(result.get(key), list)
            for key in ("chars", "locs", "props", "scenes")
        ):
            raise HTTPException(502, "Invalid script insights")
    elif data.action in ["improve", "fix", "shorten", "recommend"]:
        values = result.get("suggestions")
        if (
            not isinstance(values, list)
            or not values
            or not all(isinstance(x, str) and x.strip() for x in values)
        ):
            raise HTTPException(502, "Invalid AI suggestions")
    elif data.action in ["generate", "translate", "complete"]:
        groups = (
            result.get("options")
            if data.action == "complete"
            else [result.get("blocks")]
        )
        if not isinstance(groups, list) or not groups:
            raise HTTPException(502, "Invalid generated document")
        for group in groups:
            if (
                not isinstance(group, list)
                or not group
                or not all(
                    isinstance(b, dict)
                    and b.get("k") in ["slug", "act", "char", "dlg"]
                    and isinstance(b.get("text"), str)
                    for b in group
                )
            ):
                raise HTTPException(502, "Invalid generated blocks")
    return result
