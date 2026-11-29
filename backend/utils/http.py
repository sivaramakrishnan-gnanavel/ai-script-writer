from fastapi import HTTPException


async def bounded_body(request, limit):
    data = bytearray()
    async for chunk in request.stream():
        data.extend(chunk)
        if len(data) > limit:
            raise HTTPException(413, "Upload exceeds the size limit")
    return bytes(data)
