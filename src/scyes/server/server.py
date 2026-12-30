"""FastAPI server"""

from pathlib import Path
from typing import Any

from fastapi import FastAPI, Request
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
import uvicorn
from scyes.llm.langchain_agent import ainvoke_agent
from scyes.llm.adk_agent import ainvoke_adk_agent

import logging

logging.basicConfig(level=logging.INFO)

app = FastAPI(title="scyes Agent API")
_STATIC_DIR = Path(__file__).parent / "static"

if (_STATIC_DIR / "assets").is_dir():
    app.mount("/assets", StaticFiles(directory=_STATIC_DIR / "assets"), name="assets")


@app.get("/")
async def root():
    """Serve the chat UI when the frontend has been built."""
    index = _STATIC_DIR / "index.html"
    if index.is_file():
        return FileResponse(index)
    return {"message": "scyes agent API", "status": "running"}

@app.get("/api/health")
async def health_check():
    """Health check endpoint."""
    return {"status": "healthy", "service": "api_server"}


class InvokeRequest(BaseModel):
    input: str

@app.post("/agent/invoke")
async def invoke(request: InvokeRequest) -> Any:
    output = await ainvoke_agent(request.input)
    return {"output": output}


@app.post("/adk-agent/invoke")
async def invoke_adk(request: InvokeRequest) -> Any:
    output = await ainvoke_adk_agent(request.input)
    return {"output": output}


@app.post("/pydantic-agent/invoke")
async def invoke_pydantic(http_request: Request, request: InvokeRequest) -> Any:
    output = await http_request.app.state.deep_agent.ainvoke(request.input)
    return {"output": output}


@app.post("/pydantic-agent/stream")
async def stream_pydantic(http_request: Request, request: InvokeRequest):
    async def generate():
        async for chunk in http_request.app.state.deep_agent.astream(request.input):
            yield chunk
    return StreamingResponse(generate(), media_type="text/plain")


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8000)
