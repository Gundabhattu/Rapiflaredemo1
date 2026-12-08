"""Vercel ASGI entry point for the Rapidflare demo."""
import json

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse

from app import Catalog, ROOT

app = FastAPI(docs_url=None, redoc_url=None)
catalog = Catalog(ROOT / "catalog.xlsx")


@app.exception_handler(HTTPException)
async def http_error(request: Request, exc: HTTPException):
    return JSONResponse(
        {"error": exc.detail},
        status_code=exc.status_code,
        headers=exc.headers,
    )


@app.get("/", include_in_schema=False)
def home():
    return FileResponse(ROOT / "web" / "index.html")


@app.get("/style.css", include_in_schema=False)
def stylesheet():
    return FileResponse(ROOT / "web" / "style.css", media_type="text/css")


@app.get("/app.js", include_in_schema=False)
def frontend_script():
    return FileResponse(ROOT / "web" / "app.js", media_type="text/javascript")


@app.get("/api/catalog")
def get_catalog():
    return catalog.data()


@app.post("/api/ask")
async def ask(request: Request):
    content_length = request.headers.get("content-length")
    if content_length is not None:
        try:
            declared_size = int(content_length)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail="Invalid request size.") from exc
        if declared_size <= 0 or declared_size > 20000:
            raise HTTPException(status_code=400, detail="Invalid request size.")

    raw_body = await request.body()
    if not 0 < len(raw_body) <= 20000:
        raise HTTPException(status_code=400, detail="Invalid request size.")
    try:
        body = json.loads(raw_body)
    except (json.JSONDecodeError, UnicodeDecodeError) as exc:
        raise HTTPException(status_code=400, detail="Invalid JSON request body.") from exc
    if not isinstance(body, dict):
        raise HTTPException(status_code=400, detail="Invalid question or context.")

    question = body.get("question", "")
    context = body.get("context", [])
    if (
        not isinstance(question, str)
        or len(question) > 2000
        or not isinstance(context, list)
        or any(not isinstance(item, str) for item in context)
    ):
        raise HTTPException(status_code=400, detail="Invalid question or context.")
    try:
        return catalog.ask(question, body.get("ai") is True, context)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/{path:path}", include_in_schema=False)
def not_found(path: str):
    raise HTTPException(status_code=404, detail="Not found")
