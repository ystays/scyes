import asyncio
from collections.abc import AsyncGenerator, Awaitable, Callable
from contextlib import aclosing
import logging
from typing import Any

from discord import Message
from discord.utils import escape_mentions
from langchain_core.messages import AIMessageChunk, BaseMessage

logger = logging.getLogger(__name__)

DISCORD_MESSAGE_LIMIT = 2000



async def render_agent_stream(
    message: Message | None,
    send_fn: Callable[[str], Awaitable[Message]],
    stream: AsyncGenerator[tuple[BaseMessage, dict[str, Any]]],
    *,
    timeout: float = 600,
) -> None:
    """Stream text into a Discord placeholder, replacing it even on failure."""
    buffer = ""
    chunk_count = 0
    notice: str | None = None

    async def publish(message: Message | None, content: str) -> Message:
        if message is None:
            return await send_fn(content)
        await message.edit(content=content)
        return message

    try:
        async with aclosing(stream), asyncio.timeout(timeout):
            async for token, _ in stream:
                if not isinstance(token, AIMessageChunk) or not (text := token.text):
                    continue

                buffer += text
                chunk_count += 1

                while len(buffer) > DISCORD_MESSAGE_LIMIT:
                    page = buffer[:DISCORD_MESSAGE_LIMIT]
                    if page.strip():
                        await publish(message, page)
                        message = None
                    buffer = buffer[DISCORD_MESSAGE_LIMIT:]

                if chunk_count % 2 == 0 and buffer.strip():
                    preview = buffer + "..." if len(buffer) <= DISCORD_MESSAGE_LIMIT - 3 else buffer
                    message = await publish(message, preview)
    except TimeoutError:
        logger.warning("Discord agent response timed out")
        notice = "The AI took too long to respond. Please try again."
    except Exception as error:
        logger.exception("Discord agent response failed")
        notice = "The AI couldn't finish responding. Please try again."
        # The agent may wrap the provider exception; its cause holds the diagnostic.
        current: BaseException | None = error
        seen: set[int] = set()
        while current is not None and id(current) not in seen:
            seen.add(id(current))
            diagnostic = getattr(current, "message", None)
            if isinstance(diagnostic, str) and diagnostic.strip():
                notice = escape_mentions(diagnostic.strip())
                if len(notice) > DISCORD_MESSAGE_LIMIT:
                    notice = notice[:DISCORD_MESSAGE_LIMIT - 1] + "…"
                break
            current = current.__cause__

    if not buffer.strip():
        if notice is not None or message is not None:
            await publish(message, notice or "The AI returned no text. Please try again.")
        return

    if notice is not None and len(buffer) + 2 + len(notice) <= DISCORD_MESSAGE_LIMIT:
        buffer = f"{buffer}\n\n{notice}"
        notice = None

    await publish(message, buffer[:DISCORD_MESSAGE_LIMIT])
    if notice is not None:
        await send_fn(notice)
