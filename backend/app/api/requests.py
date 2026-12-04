import json

from fastapi import Request

from app.services.errors import InvalidRequestError


async def parse_json_object(request: Request) -> dict:
    try:
        raw = (await request.body()).decode("utf-8")
        payload = json.loads(raw)
    except Exception:
        raise InvalidRequestError("Request body is not valid JSON.", {})
    if not isinstance(payload, dict):
        raise InvalidRequestError("Request body must be a JSON object.", {})
    return payload
